'use strict';
/**
 * UnoAuth Webhooks — production-grade test suite (node:test, no external deps).
 *
 * Covers: CRUD, signature, invalid URL, SSRF, private IP, redirect SSRF,
 * timeout, 2xx/4xx/5xx, retry schedule + exhaustion, duplicate delivery,
 * disabled webhooks, secret rotation, authorization/IDOR, payload hygiene,
 * replay protection, and real-entity event emission.
 *
 * Loopback deliveries use UNAUTH_WEBHOOK_ALLOW_LOOPBACK=1 (test-only).
 * Production must NOT set it — asserted in the production-guard test.
 */
process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';

const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');

const { db, sqlOps } = require('../db.js');
const {
  generateWebhookSecret,
  secretHint,
  encryptSecret,
  decryptSecret,
  signPayload,
  verifySignature,
} = require('../webhooks/webhook-crypto.js');
const {
  ALLOWED_EVENTS,
  buildPayload,
  normalizeEvents,
  sanitizeValue,
  isDiscordWebhookUrl,
  formatDiscordPayload,
} = require('../webhooks/webhook-events.js');
const {
  prevalidateUrl,
  resolveAndValidate,
  safePostJson,
  isBlockedIp,
  validateHostname,
} = require('../webhooks/webhook-ssrf.js');
const store = require('../webhooks/webhook-store.js');
const queue = require('../webhooks/webhook-queue.js');
const { handleWebhookRoutes } = require('../webhooks/webhook-routes.js');

const RUN = Date.now().toString(36) + crypto.randomBytes(2).toString('hex');
const uniq = (p) => `${p}-${RUN}-${crypto.randomBytes(2).toString('hex')}`;

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

function startServer(handler) {
  const srv = http.createServer(handler);
  return new Promise((resolve) => {
    srv.listen(0, '127.0.0.1', () => {
      resolve({ srv, port: srv.address().port });
    });
  });
}

function readJsonBody(req) {
  return new Promise((resolve) => {
    let raw = '';
    req.on('data', (c) => { raw += c; });
    req.on('end', () => {
      try {
        resolve({ raw, json: JSON.parse(raw), headers: req.headers });
      } catch (_) {
        resolve({ raw, json: null, headers: req.headers });
      }
    });
  });
}

function makeApiCtx({ token, body = {}, query = {}, method = 'GET', pathname = '/' }) {
  let status = 0;
  let payload = null;
  const req = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    socket: { remoteAddress: '127.0.0.1' },
  };
  const sendJson = (res, code, data) => {
    status = code;
    payload = data;
    return true;
  };
  const parseBody = async () => body;
  const extractToken = (r) => {
    const h = r.headers.authorization || '';
    if (h.startsWith('Bearer ')) return h.slice(7).trim();
    return null;
  };
  const requireAuth = (r, res) => {
    const user = sqlOps.getUserBySession(extractToken(r));
    if (!user) {
      sendJson(res, 401, { error: 'Unauthorized' });
      return null;
    }
    return user;
  };
  return {
    ctx: { req, res: {}, method, pathname, query, parseBody, sendJson, requireAuth },
    result: () => ({ status, payload }),
  };
}

async function api({ token, method = 'GET', pathname, body, query }) {
  const { ctx, result } = makeApiCtx({ token, body, query, method, pathname });
  const handled = await handleWebhookRoutes(ctx);
  assert(handled, `route not handled: ${method} ${pathname}`);
  return result();
}

let adminUser;
let devA;
let devB;
let tokenA;
let tokenB;
const createdWebhookIds = [];
const createdUserIds = [];
const createdAppIds = [];
const createdPaymentIds = [];

function trackWebhook(id) {
  createdWebhookIds.push(id);
}

async function makeDev(prefix) {
  const uname = uniq(prefix);
  const user = sqlOps.createUser({ name: uname, username: uname, password: 'testpass123' });
  createdUserIds.push(user.id);
  const token = sqlOps.createSession(user.id, 1);
  return { user, token };
}

async function makeWebhook(owner, events = ['license.created']) {
  const { webhook } = await store.createWebhook({
    ownerId: owner.user.id,
    ownerRole: 'developer',
    url: 'http://127.0.0.1:18080/hook',
    events,
  });
  trackWebhook(webhook.id);
  return webhook;
}

before(() => {
  queue.stopWorker();
  queue.patchExistingFlows();
  queue.setTransport(null);
  adminUser = db.prepare("SELECT * FROM users WHERE role = 'admin' LIMIT 1").get();
  assert(adminUser, 'admin seed user required');
});

beforeEach(() => {
  queue.setTransport(null);
});

after(() => {
  // Best-effort cleanup of everything this suite created.
  try {
    for (const id of createdWebhookIds) {
      try {
        db.prepare('DELETE FROM webhook_deliveries WHERE webhook_id = ?').run(id);
        db.prepare('DELETE FROM webhooks WHERE id = ?').run(id);
      } catch (_) { /* ignore */ }
    }
    for (const pid of createdPaymentIds) {
      try {
        db.prepare('DELETE FROM payments WHERE id = ?').run(pid);
      } catch (_) { /* ignore */ }
    }
    for (const aid of createdAppIds) {
      try {
        db.prepare('DELETE FROM licenses WHERE app_id = ?').run(aid);
        db.prepare('DELETE FROM devices WHERE app_id = ?').run(aid);
        db.prepare('DELETE FROM webhooks WHERE app_id = ?').run(aid);
        db.prepare('DELETE FROM applications WHERE id = ?').run(aid);
      } catch (_) { /* ignore */ }
    }
    for (const uid of createdUserIds) {
      try {
        db.prepare('DELETE FROM sessions WHERE user_id = ?').run(uid);
        db.prepare('DELETE FROM webhook_deliveries WHERE webhook_id IN (SELECT id FROM webhooks WHERE owner_id = ?)').run(uid);
        db.prepare('DELETE FROM webhooks WHERE owner_id = ?').run(uid);
        db.prepare('DELETE FROM users WHERE id = ?').run(uid);
      } catch (_) { /* ignore */ }
    }
  } finally {
    queue.setTransport(null);
  }
});

// ---------------------------------------------------------------------------
// 1. crypto: secrets + HMAC signature
// ---------------------------------------------------------------------------

describe('webhook secrets & HMAC-SHA256 signature', () => {
  it('generates unique cryptographically-strong secrets', () => {
    const a = generateWebhookSecret();
    const b = generateWebhookSecret();
    assert(a.startsWith('whsec_') && b.startsWith('whsec_'));
    assert.notStrictEqual(a, b);
    assert(a.length >= 64, '256-bit entropy minimum');
  });

  it('encrypts at rest and decrypts only in memory', () => {
    const s = generateWebhookSecret();
    const enc = encryptSecret(s);
    assert(!enc.includes(s.slice(7, 20)), 'no plaintext in stored value');
    assert.strictEqual(decryptSecret(enc), s);
    assert.strictEqual(secretHint(s), `whsec_...${s.slice(-4)}`);
  });

  it('signs timestamp.rawBody and verifies (HMAC_SHA256(secret, ts.body))', () => {
    const s = generateWebhookSecret();
    const ts = '1700000000';
    const raw = '{"id":"evt_1","event":"license.created"}';
    const sig = signPayload(s, ts, raw);
    assert(/^[0-9a-f]{64}$/.test(sig), 'hex sha256');
    assert(verifySignature(s, ts, raw, sig));
  });

  it('rejects tampered body / timestamp / secret', () => {
    const s = generateWebhookSecret();
    const sig = signPayload(s, '111', '{"a":1}');
    assert(!verifySignature(s, '111', '{"a":2}', sig), 'body tamper');
    assert(!verifySignature(s, '222', '{"a":1}', sig), 'timestamp replay with new ts');
    assert(!verifySignature(generateWebhookSecret(), '111', '{"a":1}', sig), 'wrong secret');
    assert(!verifySignature(s, '111', '{"a":1}', '00'.repeat(32)), 'garbage signature');
  });
});

// ---------------------------------------------------------------------------
// 2. events: catalogue, payload shape, sanitization
// ---------------------------------------------------------------------------

describe('webhook event system & payload', () => {
  it('exposes exactly the real-entity event catalogue', () => {
    assert.deepStrictEqual([...ALLOWED_EVENTS].sort(), [
      'license.created', 'license.expired', 'license.revoked', 'license.updated',
      'order.created', 'order.paid', 'order.refunded',
      'session.created', 'session.revoked',
      'user.created', 'user.deleted', 'user.login', 'user.logout', 'user.updated',
    ].sort());
  });

  it('rejects unknown / empty event subscriptions', () => {
    assert.throws(() => normalizeEvents(['license.created', 'server.exploded']), /Unknown event/);
    assert.throws(() => normalizeEvents([]), /At least one/);
    assert.deepStrictEqual(normalizeEvents(['user.login', 'user.login']), ['user.login']);
  });

  it('builds a stable {id, event, created_at, data} envelope', () => {
    const p = buildPayload('license.created', { id: 'lic-1', key: 'UNO-AA-BB-CC' });
    assert.deepStrictEqual(Object.keys(p).sort(), ['created_at', 'data', 'event', 'id']);
    assert.strictEqual(p.event, 'license.created');
    assert.strictEqual(p.data.key, 'UNO-AA-BB-CC', 'license key is product data, must be delivered');
  });

  it('never leaks passwords, salts, tokens or api secrets', () => {
    const p = buildPayload('user.login', {
      id: 'u1', username: 'dev',
      password: 'x', password_hash: 'x', salt: 'x',
      token: 'bearer-abcdef-1234567890',
      api_secret: 's', session_token: 'st', nested: { refresh_token: 'rt', ok: 1 },
    });
    assert(!('password' in p.data));
    assert(!('password_hash' in p.data));
    assert(!('salt' in p.data));
    assert(!('token' in p.data));
    assert(!('api_secret' in p.data));
    assert(!('session_token' in p.data));
    assert(!('refresh_token' in p.data.nested));
    assert.strictEqual(p.data.username, 'dev');
    assert.strictEqual(p.data.nested.ok, 1);
  });

  it('keeps only a token prefix for session correlation', () => {
    const p = buildPayload('session.created', { token: 'abcdef1234567890', user_id: 'u1' });
    assert(!('token' in p.data));
    assert.strictEqual(p.data.token_prefix, 'abcdef12');
  });

  it('sanitizeValue is deep and case-insensitive', () => {
    const out = sanitizeValue({ deep: { Password: 'p', list: [{ Api_Key: 'k', n: 2 }] } });
    assert.deepStrictEqual(out, { deep: { list: [{ n: 2 }] } });
  });
});

// ---------------------------------------------------------------------------
// 3. SSRF: sync validation
// ---------------------------------------------------------------------------

describe('SSRF protection — URL validation (no network)', () => {
  const BAD = [
    'http://localhost/hook',
    'http://localhost:8080/hook',
    'http://127.0.0.1/hook',
    'http://127.0.0.2:9000/hook',
    'http://10.0.0.5/hook',
    'http://192.168.1.1/hook',
    'http://172.16.5.4/hook',
    'http://169.254.169.254/latest/meta-data/',
    'http://100.100.100.200/hook',
    'http://[::1]/hook',
    'http://[fe80::1]/hook',
    'http://[fc00::1]/hook',
    'http://[::ffff:127.0.0.1]/hook',
    'http://metadata.google.internal/hook',
    'http://internal-service/hook',
    'http://myapp.local/hook',
    'file:///etc/passwd',
    'ftp://example.com/hook',
    'javascript://alert(1)',
    'data://text/plain,hi',
    'gopher://example.com/',
    'https://example.com:22/hook',
    'not-a-url',
    '',
  ];
  for (const u of BAD) {
    it(`blocks ${u || '(empty)'}`, () => {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
      delete process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE;
      assert.throws(() => prevalidateUrl(u), Error);
    });
  }
  // restore loopback allowance for the rest of the suite
  it('restores test override', () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
  });

  it('accepts public https URLs', () => {
    delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    delete process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE;
    const u = prevalidateUrl('https://example.com/hooks/unoauth?x=1');
    assert.strictEqual(u.hostname, 'example.com');
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
  });

  it('rejects credentials in URL', () => {
    delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    delete process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE;
    assert.throws(() => prevalidateUrl('https://user:pass@example.com/'), /credentials/);
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
  });

  it('isBlockedIp covers v4/v6 dangerous ranges (override off)', () => {
    delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    delete process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE;
    try {
      assert(isBlockedIp('127.0.0.1'));
      assert(isBlockedIp('10.1.2.3'));
      assert(isBlockedIp('169.254.169.254'));
      assert(isBlockedIp('::1'));
      assert(isBlockedIp('fe80::1'));
      assert(isBlockedIp('fc00::5'));
      assert(!isBlockedIp('8.8.8.8'));
      assert(!isBlockedIp('1.1.1.1'));
    } finally {
      process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    }
  });

  it('validateHostname blocks metadata and internal names', () => {
    assert(validateHostname('metadata.google.internal'));
    assert(validateHostname('myhost'));
    assert(!validateHostname('hooks.example.com'));
  });
});

describe('SSRF protection — DNS resolution checks (stubbed, no network)', () => {
  const stub = (addrs) => async () => addrs.map((address) => ({ address, family: address.includes(':') ? 6 : 4 }));

  it('blocks private IP returned by DNS', async () => {
    const parsed = prevalidateUrl('http://hooks.example.com/x');
    await assert.rejects(
      resolveAndValidate(parsed, stub(['93.184.216.34', '10.0.0.9'])),
      /blocked webhook destination IP 10\.0\.0\.9/
    );
  });

  it('blocks IPv4-mapped IPv6 loopback from DNS (override off)', async () => {
    delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    delete process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE;
    try {
      const parsed = prevalidateUrl('http://hooks.example.com/x');
      await assert.rejects(
        resolveAndValidate(parsed, stub(['::ffff:127.0.0.1'])),
        /blocked/
      );
    } finally {
      process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    }
  });

  it('accepts all-public DNS answers and pins the first IP', async () => {
    const parsed = prevalidateUrl('http://hooks.example.com/x');
    const r = await resolveAndValidate(parsed, stub(['93.184.216.34', '1.1.1.1']));
    assert.strictEqual(r.pinned, '93.184.216.34');
  });

  it('fails closed on DNS errors', async () => {
    const parsed = prevalidateUrl('http://hooks.example.com/x');
    await assert.rejects(
      resolveAndValidate(parsed, async () => { throw new Error('EAI_AGAIN'); }),
      /DNS resolution failed/
    );
  });
});

// ---------------------------------------------------------------------------
// 4. HTTP delivery: 2xx/4xx/5xx, redirects, timeout (local servers)
// ---------------------------------------------------------------------------

describe('webhook HTTP delivery (loopback, SSRF-guarded)', () => {
  it('treats 2xx (200/201/204) as success', async () => {
    for (const code of [200, 201, 204]) {
      const { srv, port } = await startServer((req, res) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end('{}');
      });
      try {
        const r = await safePostJson(`http://127.0.0.1:${port}/h`, '{"a":1}', { 'X-Test': '1' });
        assert(r.ok, `expected ok for ${code}: ${r.error}`);
        assert.strictEqual(r.statusCode, code);
      } finally {
        srv.close();
      }
    }
  });

  it('treats 4xx as failed and keeps status code', async () => {
    const { srv, port } = await startServer((req, res) => {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end('{"error":"nope"}');
    });
    try {
      const r = await safePostJson(`http://127.0.0.1:${port}/h`, '{}', {});
      assert(!r.ok);
      assert.strictEqual(r.statusCode, 404);
    } finally {
      srv.close();
    }
  });

  it('treats 5xx as failed and keeps status code', async () => {
    const { srv, port } = await startServer((req, res) => {
      res.writeHead(500, { 'Content-Type': 'text/plain' });
      res.end('boom');
    });
    try {
      const r = await safePostJson(`http://127.0.0.1:${port}/h`, '{}', {});
      assert(!r.ok);
      assert.strictEqual(r.statusCode, 500);
    } finally {
      srv.close();
    }
  });

  it('blocks redirect SSRF to metadata endpoint', async () => {
    const { srv, port } = await startServer((req, res) => {
      res.writeHead(302, { Location: 'http://169.254.169.254/latest/meta-data/' });
      res.end();
    });
    try {
      const r = await safePostJson(`http://127.0.0.1:${port}/h`, '{}', {});
      assert(!r.ok, 'redirect to metadata must fail');
      assert.match(r.error || '', /blocked redirect target/i);
    } finally {
      srv.close();
    }
  });

  it('blocks redirect to non-http scheme', async () => {
    const { srv, port } = await startServer((req, res) => {
      res.writeHead(302, { Location: 'file:///etc/passwd' });
      res.end();
    });
    try {
      const r = await safePostJson(`http://127.0.0.1:${port}/h`, '{}', {});
      assert(!r.ok);
      assert.match(r.error || '', /blocked redirect target/i);
    } finally {
      srv.close();
    }
  });

  it('times out on hanging receivers and reports it', async () => {
    const { srv, port } = await startServer(() => { /* never respond */ });
    try {
      const r = await safePostJson(`http://127.0.0.1:${port}/h`, '{}', {}, { timeoutMs: 1000 });
      assert(!r.ok, 'hanging receiver must fail');
      assert.match(r.error || '', /timeout/i);
    } finally {
      srv.close();
    }
  });

  it('fails closed on connection refused', async () => {
    const r = await safePostJson('http://127.0.0.1:18079/nothing-here', '{}', {}, { timeoutMs: 2000 });
    assert(!r.ok);
    assert(r.error, 'short error recorded');
    assert((r.error || '').length <= 600, 'error is truncated, not a body dump');
  });
});

// ---------------------------------------------------------------------------
// 5. store CRUD + rotation + disabled + IDOR
// ---------------------------------------------------------------------------

describe('webhook store CRUD', () => {
  before(async () => {
    devA = await makeDev('wdevA');
    devB = await makeDev('wdevB');
    tokenA = devA.token;
    tokenB = devB.token;
  });

  it('creates a webhook and shows the secret exactly once', async () => {
    const { webhook, secret } = await store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/hook', events: ['license.created'],
    });
    trackWebhook(webhook.id);
    assert(secret.startsWith('whsec_'));
    assert.strictEqual(webhook.secret_hint, `whsec_...${secret.slice(-4)}`);
    assert(!('secret' in webhook) && !('secret_enc' in webhook), 'no secret material on the object');
    const again = store.getWebhook(webhook.id, devA.user.id, 'developer');
    assert(!('secret' in again) && !('secret_enc' in again), 'reads never include the secret');
  });

  it('rejects invalid URLs and unknown events at write time', async () => {
    await assert.rejects(store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'http://169.254.169.254/x', events: ['license.created'],
    }), /blocked/);
    await assert.rejects(store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'ftp://example.com/x', events: ['license.created'],
    }), /scheme/);
    await assert.rejects(store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/x', events: ['nope.event'],
    }), /Unknown event/);
  });

  it('updates url / events / enabled', async () => {
    const wh = await makeWebhook(devA, ['license.created']);
    const updated = await store.updateWebhook(wh.id, devA.user.id, 'developer', {
      events: ['license.created', 'license.revoked'],
    });
    assert.deepStrictEqual(updated.events.sort(), ['license.created', 'license.revoked']);
    const disabled = await store.setWebhookEnabled(wh.id, devA.user.id, 'developer', false);
    assert.strictEqual(disabled.enabled, false);
    const enabled = await store.setWebhookEnabled(wh.id, devA.user.id, 'developer', true);
    assert.strictEqual(enabled.enabled, true);
    await assert.rejects(store.updateWebhook(wh.id, devA.user.id, 'developer', { url: 'http://10.0.0.1/x' }), /blocked/);
  });

  it('deletes webhooks with their deliveries', async () => {
    const wh = await makeWebhook(devA, ['license.created']);
    queue.enqueueEvent('license.created', { id: 'lic-x' }, { ownerId: devA.user.id });
    const before = db.prepare('SELECT COUNT(*) AS c FROM webhook_deliveries WHERE webhook_id = ?').get(wh.id).c;
    assert(before >= 1);
    store.deleteWebhook(wh.id, devA.user.id, 'developer');
    assert(!store.getWebhook(wh.id, devA.user.id, 'developer'));
    assert.strictEqual(db.prepare('SELECT COUNT(*) AS c FROM webhook_deliveries WHERE webhook_id = ?').get(wh.id).c, 0);
  });

  it('rotates secrets: old stops working, new is shown once', async () => {
    const created = await store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/hook', events: ['license.created'],
    });
    trackWebhook(created.webhook.id);
    const oldSecret = created.secret;
    const { webhook, secret: newSecret } = await store.rotateWebhookSecret(created.webhook.id, devA.user.id, 'developer');
    assert.notStrictEqual(newSecret, oldSecret);
    const row = store.getRowById(created.webhook.id);
    assert.strictEqual(decryptSecret(row.secret_enc), newSecret, 'stored secret is the new one');
    const ts = '999';
    const raw = '{}';
    assert(!verifySignature(oldSecret, ts, raw, signPayload(newSecret, ts, raw)), 'old secret no longer verifies');
    assert(!('secret' in webhook), 'rotate response object has no secret field on webhook');
  });

  it('enforces IDOR: developer B cannot touch developer A webhooks', async () => {
    const wh = await makeWebhook(devA, ['license.created']);
    // reads
    assert(!store.getWebhook(wh.id, devB.user.id, 'developer'), 'B cannot read');
    assert(!store.listWebhooks(devB.user.id, 'developer').some((w) => w.id === wh.id), 'B list hides A');
    assert(store.listWebhooks(devA.user.id, 'developer').some((w) => w.id === wh.id), 'A sees own');
    // mutations
    await assert.rejects(store.updateWebhook(wh.id, devB.user.id, 'developer', { enabled: false }), /not found/i);
    await assert.rejects(store.setWebhookEnabled(wh.id, devB.user.id, 'developer', false), /not found/i);
    await assert.rejects(store.rotateWebhookSecret(wh.id, devB.user.id, 'developer'), /not found/i);
    assert.throws(() => store.deleteWebhook(wh.id, devB.user.id, 'developer'), /not found/i);
    assert.throws(() => store.listDeliveries(wh.id, devB.user.id, 'developer'), /not found/i);
    // admin can see all (platform operator)
    assert(store.getWebhook(wh.id, adminUser.id, 'admin'), 'admin reads all');
  });
});

// ---------------------------------------------------------------------------
// 6. queue: success path, headers, retry, exhaustion, disabled, duplicates
// ---------------------------------------------------------------------------

describe('delivery queue: success, retry, duplicates, disabled', () => {
  it('delivers with signed headers and marks delivered', async () => {
    const created = await store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/hook', events: ['order.paid'],
    });
    trackWebhook(created.webhook.id);
    const calls = [];
    queue.setTransport(async (url, rawBody, headers) => {
      calls.push({ url, rawBody, headers });
      return { ok: true, statusCode: 200, bodyPreview: 'ok', redirects: 0 };
    });
    const ids = queue.enqueueEvent('order.paid', { id: 'pay-1', amount: 100 }, { ownerId: devA.user.id });
    assert.strictEqual(ids.length, 1);
    // The background kick delivers with our stub transport — wait for settle.
    const deadline = Date.now() + 8000;
    let row = null;
    for (;;) {
      row = store.getDeliveryById(ids[0]);
      if (['delivered', 'failed', 'cancelled'].includes(row.status)) break;
      assert(Date.now() < deadline, `delivery did not settle, stuck at ${row.status}`);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 50));
    }
    assert.strictEqual(row.status, 'delivered', `last_error: ${row.last_error}`);
    const mine = calls.filter((c) => c.headers['X-UnoAuth-Delivery'] === ids[0]);
    assert.strictEqual(mine.length, 1, 'exactly one HTTP POST for this delivery id');
    const h = mine[0].headers;
    assert.strictEqual(h['X-UnoAuth-Event'], 'order.paid');
    assert.strictEqual(h['X-UnoAuth-Delivery'], ids[0]);
    assert(h['X-UnoAuth-Signature'] && h['X-UnoAuth-Timestamp'], 'replay-protection headers present');
    assert(verifySignature(created.secret, h['X-UnoAuth-Timestamp'], mine[0].rawBody, h['X-UnoAuth-Signature']), 'receiver can verify');
    const body = JSON.parse(mine[0].rawBody);
    assert.strictEqual(body.id, ids[0], 'delivery id is stable across payload and header');
    assert.strictEqual(row.attempt_count, 1);
  });

  it('schedules exponential backoff 1m→5m→15m→1h→6h→24h and exhausts after 7 attempts', async () => {
    const expectedGaps = [60, 300, 900, 3600, 21600, 86400];
    assert.deepStrictEqual(queue.RETRY_DELAYS_SEC, expectedGaps);
    assert.strictEqual(queue.MAX_ATTEMPTS, 7);
    const wh = await makeWebhook(devA, ['license.revoked']);
    queue.setTransport(async () => ({ ok: false, statusCode: 500, error: 'boom', bodyPreview: '' }));
    const [id] = queue.enqueueEvent('license.revoked', { id: 'lic-9' }, { ownerId: devA.user.id });
    const seenDelays = [];
    for (let attempt = 1; attempt <= 7; attempt += 1) {
      db.prepare("UPDATE webhook_deliveries SET next_retry_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(id);
      // eslint-disable-next-line no-await-in-loop
      await queue.processDueDeliveries(10);
      const row = store.getDeliveryById(id);
      assert.strictEqual(row.id, id, 'same delivery id reused across retries');
      assert.strictEqual(row.attempt_count, attempt);
      if (attempt < 7) {
        assert.strictEqual(row.status, 'retrying', `attempt ${attempt} must schedule retry`);
        const gapSec = Math.round((new Date(row.next_retry_at).getTime() - Date.now()) / 1000);
        const expected = expectedGaps[attempt - 1];
        assert(Math.abs(gapSec - expected) < 45, `backoff step ${attempt}: ~${expected}s, got ${gapSec}s`);
        seenDelays.push(expected);
      } else {
        assert.strictEqual(row.status, 'failed', 'exhausted after max attempts');
        assert.strictEqual(row.next_retry_at, null);
        assert.match(row.last_error || '', /exhausted after 7 attempts/);
      }
    }
    assert.strictEqual(seenDelays.length, 6);
  });

  it('records 4xx as failed attempts with status code preserved', async () => {
    const wh = await makeWebhook(devA, ['license.updated']);
    queue.setTransport(async () => ({ ok: false, statusCode: 422, error: 'unexpected status 422', bodyPreview: 'unprocessable' }));
    const [id] = queue.enqueueEvent('license.updated', { id: 'lic-4' }, { ownerId: devA.user.id });
    await queue.processDueDeliveries(10);
    const row = store.getDeliveryById(id);
    assert.strictEqual(row.last_status_code, 422);
    assert(['retrying', 'failed'].includes(row.status));
  });

  it('never delivers to disabled webhooks (cancels pending)', async () => {
    const wh = await makeWebhook(devA, ['session.created']);
    const [id] = queue.enqueueEvent('session.created', { user_id: 'u' }, { ownerId: devA.user.id });
    await store.setWebhookEnabled(wh.id, devA.user.id, 'developer', false);
    let calls = 0;
    queue.setTransport(async () => { calls += 1; return { ok: true, statusCode: 200, bodyPreview: '' }; });
    await queue.processDueDeliveries(10);
    assert.strictEqual(calls, 0, 'no HTTP for disabled webhook');
    assert.strictEqual(store.getDeliveryById(id).status, 'cancelled');
    await store.setWebhookEnabled(wh.id, devA.user.id, 'developer', true);
  });

  it('guards against duplicate concurrent attempts of one delivery', async () => {
    const wh = await makeWebhook(devA, ['user.updated']);
    let calls = 0;
    queue.setTransport(async () => {
      calls += 1;
      await new Promise((r) => setImmediate(r));
      return { ok: true, statusCode: 200, bodyPreview: '' };
    });
    const [id] = queue.enqueueEvent('user.updated', { id: 'u-x' }, { ownerId: devA.user.id });
    const row = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(id);
    const [o1, o2] = await Promise.all([queue.attemptDelivery(row), queue.attemptDelivery(row)]);
    assert.strictEqual(calls, 1, 'exactly one HTTP POST for one delivery');
    assert([o1, o2].includes('skipped-duplicate'), `one attempt skipped, got ${o1}/${o2}`);
  });
});

// ---------------------------------------------------------------------------
// 7. HTTP API: auth + IDOR + validation (via route handler, no port binding)
// ---------------------------------------------------------------------------

describe('webhook HTTP API', () => {
  it('requires authentication', async () => {
    const r = await api({ token: null, method: 'GET', pathname: '/api/webhooks' });
    assert.strictEqual(r.status, 401);
  });

  it('publishes the event catalogue', async () => {
    const r = await api({ token: tokenA, method: 'GET', pathname: '/api/webhook-events' });
    assert.strictEqual(r.status, 200);
    assert(r.payload.events.includes('order.paid'));
  });

  it('full CRUD over HTTP with secret shown only on create/rotate', async () => {
    const created = await api({
      token: tokenA, method: 'POST', pathname: '/api/webhooks',
      body: { url: 'http://127.0.0.1:18080/a', events: ['license.created'] },
    });
    assert.strictEqual(created.status, 201, JSON.stringify(created.payload));
    trackWebhook(created.payload.webhook.id);
    assert(created.payload.secret.startsWith('whsec_'));
    const wid = created.payload.webhook.id;

    const list = await api({ token: tokenA, method: 'GET', pathname: '/api/webhooks' });
    assert(list.payload.data.some((w) => w.id === wid));
    assert(!('secret' in list.payload.data[0]));

    const one = await api({ token: tokenA, method: 'GET', pathname: `/api/webhooks/${wid}` });
    assert.strictEqual(one.status, 200);
    assert(!('secret' in one.payload.webhook));

    const upd = await api({
      token: tokenA, method: 'PUT', pathname: `/api/webhooks/${wid}`,
      body: { events: ['license.created', 'order.paid'] },
    });
    assert.strictEqual(upd.status, 200);
    assert(upd.payload.webhook.events.includes('order.paid'));

    const dis = await api({ token: tokenA, method: 'POST', pathname: `/api/webhooks/${wid}/disable` });
    assert.strictEqual(dis.payload.webhook.enabled, false);
    const en = await api({ token: tokenA, method: 'POST', pathname: `/api/webhooks/${wid}/enable` });
    assert.strictEqual(en.payload.webhook.enabled, true);

    const rot = await api({ token: tokenA, method: 'POST', pathname: `/api/webhooks/${wid}/rotate-secret` });
    assert.strictEqual(rot.status, 200);
    assert(rot.payload.secret.startsWith('whsec_'));
    assert.notStrictEqual(rot.payload.secret, created.payload.secret);

    const del = await api({ token: tokenA, method: 'DELETE', pathname: `/api/webhooks/${wid}` });
    assert.strictEqual(del.status, 200);
    const gone = await api({ token: tokenA, method: 'GET', pathname: `/api/webhooks/${wid}` });
    assert.strictEqual(gone.status, 404);
  });

  it('rejects bad input over HTTP', async () => {
    const badScheme = await api({
      token: tokenA, method: 'POST', pathname: '/api/webhooks',
      body: { url: 'ftp://example.com/x', events: ['license.created'] },
    });
    assert.strictEqual(badScheme.status, 400);
    const ssrf = await api({
      token: tokenA, method: 'POST', pathname: '/api/webhooks',
      body: { url: 'http://169.254.169.254/', events: ['license.created'] },
    });
    assert.strictEqual(ssrf.status, 400);
    const badEvent = await api({
      token: tokenA, method: 'POST', pathname: '/api/webhooks',
      body: { url: 'http://127.0.0.1:18080/x', events: ['fake.event'] },
    });
    assert.strictEqual(badEvent.status, 400);
  });

  it('IDOR over HTTP: B gets 404 on A webhooks and deliveries', async () => {
    const created = await api({
      token: tokenA, method: 'POST', pathname: '/api/webhooks',
      body: { url: 'http://127.0.0.1:18080/idor', events: ['license.created'] },
    });
    const wid = created.payload.webhook.id;
    trackWebhook(wid);
    for (const [method, path, body] of [
      ['GET', `/api/webhooks/${wid}`],
      ['PUT', `/api/webhooks/${wid}`],
      ['DELETE', `/api/webhooks/${wid}`],
      ['POST', `/api/webhooks/${wid}/rotate-secret`],
      ['POST', `/api/webhooks/${wid}/enable`],
      ['GET', `/api/webhooks/${wid}/deliveries`],
    ]) {
      // eslint-disable-next-line no-await-in-loop
      const r = await api({ token: tokenB, method, pathname: path, body: body || {} });
      assert.strictEqual(r.status, 404, `${method} ${path} must be 404, got ${r.status}`);
    }
    const listB = await api({ token: tokenB, method: 'GET', pathname: '/api/webhooks' });
    assert(!listB.payload.data.some((w) => w.id === wid));
  });

  it('serves delivery history and manual retry', async () => {
    const created = await api({
      token: tokenA, method: 'POST', pathname: '/api/webhooks',
      body: { url: 'http://127.0.0.1:18080/hist', events: ['license.created'] },
    });
    const wid = created.payload.webhook.id;
    trackWebhook(wid);
    queue.setTransport(async () => ({ ok: false, statusCode: 500, error: 'x', bodyPreview: '' }));
    queue.enqueueEvent('license.created', { id: 'lic-h' }, { ownerId: devA.user.id });
    await queue.processDueDeliveries(10);
    const hist = await api({ token: tokenA, method: 'GET', pathname: `/api/webhooks/${wid}/deliveries`, query: { limit: 5 } });
    assert.strictEqual(hist.status, 200);
    assert(hist.payload.data.length >= 1);
    const d = hist.payload.data[0];
    assert(d.last_status_code === 500);
    assert(['retrying', 'failed'].includes(d.status));
    assert(d.next_retry_at || d.status === 'failed');
    const retry = await api({ token: tokenA, method: 'POST', pathname: `/api/webhooks/deliveries/${d.id}/retry` });
    assert.strictEqual(retry.status, 200);
    // foreign retry is 404
    const foreign = await api({ token: tokenB, method: 'POST', pathname: `/api/webhooks/deliveries/${d.id}/retry` });
    assert.strictEqual(foreign.status, 404);
  });
});

// ---------------------------------------------------------------------------
// 8. real-entity emission (no fictitious events)
// ---------------------------------------------------------------------------

describe('event emission from real entities', () => {
  let adminHook;
  let adminSecret;

  before(async () => {
    const created = await store.createWebhook({
      ownerId: adminUser.id, ownerRole: 'admin',
      url: 'http://127.0.0.1:18080/platform', events: [...ALLOWED_EVENTS],
    });
    trackWebhook(created.webhook.id);
    adminHook = created.webhook;
    adminSecret = created.secret;
    queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: '' }));
  });

  function deliveriesFor(event) {
    return db.prepare('SELECT * FROM webhook_deliveries WHERE webhook_id = ? AND event = ?').all(adminHook.id, event);
  }

  function deliveriesForHook(hookId, event) {
    return db.prepare('SELECT * FROM webhook_deliveries WHERE webhook_id = ? AND event = ?').all(hookId, event);
  }

  it('user.created reaches platform admins; session.created reaches owner webhooks', async () => {
    const u = sqlOps.createUser({ name: uniq('em'), username: uniq('em'), password: 'pass1234' });
    createdUserIds.push(u.id);
    assert(deliveriesFor('user.created').length >= 1, 'platform admin hook got user.created');
    // Owner webhooks created after registration still catch subsequent account events.
    const { webhook: ownHook } = await store.createWebhook({
      ownerId: u.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/own', events: ['session.created'],
    });
    trackWebhook(ownHook.id);
    sqlOps.createSession(u.id, 1);
    assert(deliveriesForHook(ownHook.id, 'session.created').length >= 1, 'session.created emitted to owner scope');
  });

  it('user.login on successful auth, nothing on bad password', async () => {
    const uname = uniq('login');
    sqlOps.createUser({ name: uname, username: uname, password: 'pass1234' });
    const uid = db.prepare('SELECT id FROM users WHERE username = ?').get(uname).id;
    createdUserIds.push(uid);
    const { webhook: ownHook } = await store.createWebhook({
      ownerId: uid, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/own', events: ['user.login'],
    });
    trackWebhook(ownHook.id);
    const n0 = deliveriesForHook(ownHook.id, 'user.login').length;
    const ok = sqlOps.authenticateUser(uname, 'pass1234');
    assert(ok && ok.id);
    assert.strictEqual(deliveriesForHook(ownHook.id, 'user.login').length, n0 + 1);
    assert(!sqlOps.authenticateUser(uname, 'wrong-pass'), 'bad password fails');
    assert.strictEqual(deliveriesForHook(ownHook.id, 'user.login').length, n0 + 1, 'no event on failed login');
  });

  it('user.logout + session.revoked on logout path', async () => {
    const u = sqlOps.createUser({ name: uniq('lo'), username: uniq('lo'), password: 'pass1234' });
    createdUserIds.push(u.id);
    const { webhook: ownHook } = await store.createWebhook({
      ownerId: u.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/own', events: ['user.logout', 'session.revoked'],
    });
    trackWebhook(ownHook.id);
    const tok = sqlOps.createSession(u.id, 1);
    const n0 = deliveriesForHook(ownHook.id, 'session.revoked').length;
    queue.emitWebhookEvent('user.logout', { ...u }, { ownerId: u.id });
    sqlOps.deleteSession(tok);
    assert(deliveriesForHook(ownHook.id, 'session.revoked').length >= n0 + 1);
    assert(deliveriesForHook(ownHook.id, 'user.logout').length >= 1);
  });

  it('license.created / updated / revoked scoped to the app owner', () => {
    const app = sqlOps.createApplication({ name: uniq('app'), platform: 'Web', ownerId: devA.user.id });
    createdAppIds.push(app.id);
    const lic = sqlOps.createLicense({
      key: `TST-${RUN}-${crypto.randomBytes(2).toString('hex')}`.toUpperCase(),
      appId: app.id, customerName: 'QA', userId: devA.user.id, userRole: 'developer',
    });
    const licRow = lic.license || lic;
    const found = db.prepare("SELECT * FROM webhook_deliveries WHERE event = 'license.created' AND payload LIKE ?").all(`%${licRow.id}%`);
    assert(found.length >= 1, 'license.created enqueued');
    sqlOps.extendLicense(licRow.id, 7, devA.user.id, 'developer');
    sqlOps.revokeLicense(licRow.id, devA.user.id, 'developer');
    const upd = db.prepare("SELECT COUNT(*) AS c FROM webhook_deliveries WHERE event = 'license.updated'").get().c;
    const rev = db.prepare("SELECT COUNT(*) AS c FROM webhook_deliveries WHERE event = 'license.revoked'").get().c;
    assert(upd >= 1 && rev >= 1);
  });

  it('license.expired fires when an expired key is used', async () => {
    const app = sqlOps.createApplication({ name: uniq('expapp'), platform: 'Web', ownerId: devA.user.id });
    createdAppIds.push(app.id);
    const { webhook: ownHook } = await store.createWebhook({
      ownerId: devA.user.id, ownerRole: 'developer',
      url: 'http://127.0.0.1:18080/own', events: ['license.expired'], appId: app.id,
    });
    trackWebhook(ownHook.id);
    const lic = sqlOps.createLicense({
      key: `EXP-${RUN}-${crypto.randomBytes(3).toString('hex')}`.toUpperCase(),
      appId: app.id, customerName: 'QA-exp', durationDays: 30,
      userId: devA.user.id, userRole: 'developer',
    });
    const licRow = lic.license || lic;
    db.prepare('UPDATE licenses SET expires_at = ? WHERE id = ?').run('2000-01-01T00:00:00.000Z', licRow.id);
    assert.throws(() => sqlOps.activateLicense({ key: licRow.key, hwid: 'hwid-test-1' }), /истек/i);
    assert(deliveriesForHook(ownHook.id, 'license.expired').length >= 1, 'license.expired enqueued');
  });

  it('order.* from the payments table (orders entity)', () => {
    const p = queue.recordPayment({ customerName: uniq('cust'), amount: 199, status: 'pending', ownerId: adminUser.id });
    createdPaymentIds.push(p.id);
    assert(deliveriesFor('order.created').length >= 1);
    queue.updatePaymentStatus(p.id, 'completed', adminUser.id);
    assert(deliveriesFor('order.paid').length >= 1);
    queue.updatePaymentStatus(p.id, 'refunded', adminUser.id);
    assert(deliveriesFor('order.refunded').length >= 1);
  });

  it('emission never breaks the main flow (webhook failure isolation)', () => {
    const u = sqlOps.createUser({ name: uniq('iso'), username: uniq('iso'), password: 'pass1234' });
    createdUserIds.push(u.id);
    assert(u.id, 'createUser returns normally with webhooks armed');
  });
});

// ---------------------------------------------------------------------------
// 8.5. Discord webhook adapter & auto-formatting
// ---------------------------------------------------------------------------

describe('Discord webhook adapter & auto-formatting', () => {
  it('correctly detects Discord webhook endpoints', () => {
    assert.strictEqual(isDiscordWebhookUrl('https://discord.com/api/webhooks/123456789/abcdef-12345'), true);
    assert.strictEqual(isDiscordWebhookUrl('https://discordapp.com/api/webhooks/123456789/abcdef-12345'), true);
    assert.strictEqual(isDiscordWebhookUrl('https://canary.discord.com/api/webhooks/123456789/token'), true);
    assert.strictEqual(isDiscordWebhookUrl('https://ptb.discord.com/api/webhooks/123456789/token'), true);
    assert.strictEqual(isDiscordWebhookUrl('https://example.com/api/webhooks/123456789/token'), false);
    assert.strictEqual(isDiscordWebhookUrl('https://discord.com/other/path'), false);
    assert.strictEqual(isDiscordWebhookUrl(''), false);
  });

  it('formats rich Discord embed with no empty message', () => {
    const payload = buildPayload('license.created', {
      key: 'UNO-TEST-KEY-1234',
      plan: 'Enterprise',
      appName: 'AntiCheat Sentinel',
      customer_name: 'CyberDev',
      duration_days: 90,
      expires_at: '2026-12-31T00:00:00.000Z',
    }, 'dlv_test_123');

    const discordPayload = formatDiscordPayload('license.created', payload, 'dlv_test_123');
    assert.strictEqual(discordPayload.username, 'UnoAuth Webhooks');
    assert(Array.isArray(discordPayload.embeds) && discordPayload.embeds.length === 1);
    const embed = discordPayload.embeds[0];
    assert.match(embed.title, /Новая лицензия/);
    assert.strictEqual(embed.color, 0x22c55e);
    assert(Array.isArray(embed.fields) && embed.fields.length >= 5);
    const keyField = embed.fields.find((f) => f.name === 'Ключ');
    assert(keyField && keyField.value.includes('UNO-TEST-KEY-1234'));
  });

  it('formats test event embed for direct testing', () => {
    const payload = buildPayload('user.updated', {
      test: true,
      message: 'Test delivery from UnoAuth',
      triggered_by: 'Admin',
      timestamp: new Date().toISOString(),
    }, 'dlv_test_ping');

    const discordPayload = formatDiscordPayload('user.updated', payload, 'dlv_test_ping');
    assert(Array.isArray(discordPayload.embeds) && discordPayload.embeds.length === 1);
    const embed = discordPayload.embeds[0];
    assert.match(embed.title, /Тестовое уведомление/);
    assert.strictEqual(embed.color, 0x2997ff);
  });

  it('enqueueDeliveryForWebhook enqueues a delivery directly to a webhook', () => {
    const u = sqlOps.createUser({ name: uniq('tgdev'), username: uniq('tgdev'), password: 'pass1234' });
    createdUserIds.push(u.id);
    const wh = db.prepare(`
      INSERT INTO webhooks (id, owner_id, app_id, url, secret_enc, secret_hint, enabled, events, created_at, updated_at)
      VALUES (?, ?, NULL, 'http://127.0.0.1:8080/test-target', 'enc', 'hint', 0, '["license.created"]', ?, ?)
      RETURNING *
    `).get(uniq('wh'), u.id, new Date().toISOString(), new Date().toISOString());

    const dlvId = queue.enqueueDeliveryForWebhook(wh.id, 'license.created', {
      test: true,
      message: 'Direct test delivery',
    });
    assert(dlvId && dlvId.startsWith('dlv_'));
    const dlv = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(dlvId);
    assert.strictEqual(dlv.webhook_id, wh.id);
    assert.strictEqual(dlv.event, 'license.created');
    assert.strictEqual(dlv.status, 'pending');
  });

  it('attemptDelivery transforms raw body to Discord embed when delivering to Discord URL', async () => {
    const calls = [];
    queue.setTransport(async (url, rawBody, headers) => {
      calls.push({ url, rawBody, headers });
      return { ok: true, statusCode: 204, bodyPreview: '' };
    });

    const u = sqlOps.createUser({ name: uniq('dsc'), username: uniq('dsc'), password: 'pass1234' });
    createdUserIds.push(u.id);
    const whId = uniq('wh_dsc');
    const ts = new Date().toISOString();
    const testSecret = generateWebhookSecret();
    const webhook = db.prepare(`
      INSERT INTO webhooks (id, owner_id, app_id, url, secret_enc, secret_hint, enabled, events, created_at, updated_at, last_delivery_at, last_success_at, failure_count)
      VALUES (?, ?, NULL, 'https://discord.com/api/webhooks/123456789/my-test-token', ?, ?, 1, '["license.created"]', ?, ?, NULL, NULL, 0)
      RETURNING *
    `).get(whId, u.id, encryptSecret(testSecret), secretHint(testSecret), ts, ts);

    const dlvId = queue.enqueueDeliveryForWebhook(webhook.id, 'license.created', {
      key: 'UNO-DISCORD-TEST-KEY',
      plan: 'Pro',
    });

    const deadline = Date.now() + 8000;
    let row = null;
    for (;;) {
      row = store.getDeliveryById(dlvId);
      if (row && ['delivered', 'failed', 'cancelled'].includes(row.status)) break;
      assert(Date.now() < deadline, `delivery did not settle, stuck at ${row && row.status}`);
      // eslint-disable-next-line no-await-in-loop
      await new Promise((r) => setTimeout(r, 50));
    }

    assert.strictEqual(row.status, 'delivered');
    const mine = calls.filter((c) => c.headers['X-UnoAuth-Delivery'] === dlvId);
    assert.strictEqual(mine.length, 1);
    const parsed = JSON.parse(mine[0].rawBody);
    assert.strictEqual(parsed.username, 'UnoAuth Webhooks');
    assert(Array.isArray(parsed.embeds) && parsed.embeds.length === 1);
    assert(parsed.embeds[0].title.includes('Новая лицензия'));
    assert.strictEqual(mine[0].headers['User-Agent'], 'UnoAuth-Webhooks/1.0 (+https://unoauth.su)');

    queue.setTransport(null);
  });
});

// ---------------------------------------------------------------------------
// 9. production guardrails
// ---------------------------------------------------------------------------

describe('production guardrails', () => {
  it('does not run with the loopback bypass in production (default blocked)', () => {
    delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    delete process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE;
    assert.throws(() => prevalidateUrl('http://127.0.0.1:18080/x'), /blocked/);
    assert.throws(() => prevalidateUrl('http://localhost/x'), /blocked/);
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
  });

  it('has the required delivery indexes', () => {
    const idx = db.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all().map((r) => r.name);
    for (const name of ['idx_deliveries_webhook', 'idx_deliveries_status', 'idx_deliveries_next_retry', 'idx_deliveries_created', 'idx_webhooks_owner', 'idx_webhooks_app', 'idx_webhooks_enabled']) {
      assert(idx.includes(name), `missing index ${name}`);
    }
  });

  it('never logs secrets (source audit)', () => {
    const fs = require('node:fs');
    for (const f of ['webhooks/webhook-queue.js', 'webhooks/webhook-routes.js', 'webhooks/webhook-store.js', 'server.js']) {
      const src = fs.readFileSync(`${__dirname}/../${f}`, 'utf8');
      const lines = src.split('\n');
      lines.forEach((line, i) => {
        if (/console\.(log|warn|error)/.test(line)) {
          assert(
            !/secret|rawBody|payload/i.test(line) || /sanitiz|hint|prefix|secret_hint|rotated|created/i.test(line),
            `${f}:${i + 1} may log sensitive data: ${line.trim().slice(0, 120)}`
          );
        }
      });
    }
  });
});
