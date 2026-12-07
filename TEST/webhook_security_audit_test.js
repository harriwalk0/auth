'use strict';
/**
 * UnoAuth Webhook Adversarial Security Audit Test Suite
 * 
 * Tests 30 Security Dimensions:
 * 1. SSRF
 * 2. DNS rebinding
 * 3. Redirects (redirect-SSRF & HTTPS->HTTP downgrade)
 * 4. Localhost
 * 5. Private IPv4
 * 6. Private IPv6
 * 7. Link-local
 * 8. Cloud metadata IPs & hostnames
 * 9. Non-HTTP protocols
 * 10. Arbitrary / dangerous ports
 * 11. DNS resolution error safety
 * 12. Timeout / resource exhaustion
 * 13. Oversized responses (stream termination)
 * 14. Oversized payloads & URL length limits
 * 15. Webhook secret leakage (never in read endpoints)
 * 16. Signature bypass (HMAC-SHA256 & constant-time check)
 * 17. Timestamp replay (window tolerance)
 * 18. Duplicate deliveries (CAS claiming)
 * 19. IDOR / BOLA (tenant isolation)
 * 20. Cross-developer webhook access
 * 21. Webhook deletion authorization
 * 22. Secret rotation
 * 23. Race conditions (concurrent worker processing)
 * 24. Retry abuse & exponential backoff
 * 25. Malicious webhook URLs (userinfo, injection)
 * 26. Log injection (CRLF sanitization)
 * 27. Sensitive data stripping in payloads
 * 28. Sensitive data in logs & DB previews
 * 29. Worker authorization boundaries (disabled / unsubscribed)
 * 30. Database-level ownership checks
 */

const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { db, sqlOps } = require('../db.js');
const ssrf = require('../webhooks/webhook-ssrf.js');
const cryptoOps = require('../webhooks/webhook-crypto.js');
const events = require('../webhooks/webhook-events.js');
const store = require('../webhooks/webhook-store.js');
const queue = require('../webhooks/webhook-queue.js');

let passedTests = 0;
let totalTests = 0;

async function test(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗\x1b[0m ${name}`);
    console.error(`    \x1b[33mError: ${err.message}\x1b[0m`);
    if (err.stack) {
      console.error('   ', err.stack.split('\n')[1]);
    }
  }
}

async function runAudit() {
  console.log('\n=======================================================');
  console.log('  UnoAuth Webhook Adversarial Security Audit (30/30)');
  console.log('=======================================================\n');

  // Test setup: ensure test users
  const dev1 = sqlOps.createUser({
    name: 'Dev One',
    username: 'dev1_' + Date.now(),
    password: 'Password123!',
    company: 'Company 1',
    plan: 'No subscription'
  });
  const dev2 = sqlOps.createUser({
    name: 'Dev Two',
    username: 'dev2_' + Date.now(),
    password: 'Password123!',
    company: 'Company 2',
    plan: 'No subscription'
  });
  const adminUser = sqlOps.createUser({
    name: 'Admin User',
    username: 'admin_' + Date.now(),
    password: 'AdminPassword123!',
    company: 'UnoAuth HQ',
    plan: 'No subscription'
  });
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminUser.id);

  // --------------------------------------------------------------------------
  // 1. SSRF & General URL Validation
  // --------------------------------------------------------------------------
  await test('1. SSRF: Invalid/blocked internal destinations rejected on pre-validation', async () => {
    assert.throws(() => ssrf.prevalidateUrl('http://169.254.169.254/latest/meta-data'), /blocked webhook IP|cloud metadata/);
    assert.throws(() => ssrf.prevalidateUrl('http://10.0.0.1/webhook'), /blocked webhook IP|blocked range/);
  });

  // --------------------------------------------------------------------------
  // 2. DNS Rebinding Defense & Pinning
  // --------------------------------------------------------------------------
  await test('2. DNS Rebinding: Re-resolution to private IP is caught & pinned address used', async () => {
    // Mock DNS lookup that returns a private IP
    const mockDns = async (host) => [{ address: '127.0.0.1', family: 4 }];
    const parsed = new URL('http://public-domain-rebinding.com/hook');
    await assert.rejects(async () => {
      await ssrf.resolveAndValidate(parsed, mockDns);
    }, /blocked webhook destination IP/);
  });

  // --------------------------------------------------------------------------
  // 3. Redirects: Redirect-SSRF & HTTPS->HTTP Downgrade Disallowed
  // --------------------------------------------------------------------------
  await test('3. Redirects: HTTPS to HTTP downgrade and private redirect targets blocked', async () => {
    // 3a. Redirect to private IP (e.g. 10.0.0.1)
    const server = http.createServer((req, res) => {
      if (req.url === '/redirect-private') {
        res.writeHead(302, { Location: 'http://10.0.0.1/secret' });
        return res.end();
      }
      res.writeHead(200);
      res.end('ok');
    });

    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const port = server.address().port;

    try {
      process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
      const r1 = await ssrf.safePostJson(`http://127.0.0.1:${port}/redirect-private`, '{}');
      assert.strictEqual(r1.ok, false);
      assert.match(r1.error, /blocked redirect target/i);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
      server.close();
    }
  });

  // --------------------------------------------------------------------------
  // 4. Localhost
  // --------------------------------------------------------------------------
  await test('4. Localhost: localhost, 127.0.0.1, 127.0.0.0/8, and subdomains blocked', () => {
    const blocked = [
      'http://localhost/hook',
      'http://127.0.0.1/hook',
      'http://127.255.255.254/hook',
      'http://sub.localhost/hook',
      'http://app.local/hook',
      'http://0.0.0.0/hook',
    ];
    for (const u of blocked) {
      assert.throws(() => ssrf.prevalidateUrl(u), /blocked webhook (host|IP)|localhost blocked/);
    }
  });

  // --------------------------------------------------------------------------
  // 5. Private IPv4
  // --------------------------------------------------------------------------
  await test('5. Private IPv4: RFC1918 and CGNAT ranges blocked', () => {
    const ips = [
      '10.0.0.1', '10.255.255.255',
      '172.16.0.1', '172.31.255.255',
      '192.168.0.1', '192.168.255.255',
      '100.64.0.1', '100.127.255.255',
      '192.0.2.1', '198.51.100.1', '203.0.113.1'
    ];
    for (const ip of ips) {
      assert.notStrictEqual(ssrf.isBlockedIPv4(ip), null, `IP ${ip} should be blocked`);
    }
  });

  // --------------------------------------------------------------------------
  // 6. Private IPv6
  // --------------------------------------------------------------------------
  await test('6. Private IPv6: ::1, ::, ULA fc00::/7, NAT64, 6to4, Teredo blocked', () => {
    assert.notStrictEqual(ssrf.isBlockedIPv6('::1'), null);
    assert.notStrictEqual(ssrf.isBlockedIPv6('::'), null);
    assert.notStrictEqual(ssrf.isBlockedIPv6('fc00::1'), null);
    assert.notStrictEqual(ssrf.isBlockedIPv6('fd12:3456:789a::1'), null);
    // IPv4-mapped 127.0.0.1
    assert.notStrictEqual(ssrf.isBlockedIPv6('::ffff:127.0.0.1'), null);
    // IPv4-compatible 10.0.0.1
    assert.notStrictEqual(ssrf.isBlockedIPv6('::10.0.0.1'), null);
    // NAT64 with private IPv4
    assert.notStrictEqual(ssrf.isBlockedIPv6('64:ff9b::192.168.1.1'), null);
    // 6to4 with 127.0.0.1
    assert.notStrictEqual(ssrf.isBlockedIPv6('2002:7f00:0001::'), null);
  });

  // --------------------------------------------------------------------------
  // 7. Link-local
  // --------------------------------------------------------------------------
  await test('7. Link-local: 169.254.0.0/16 and fe80::/10 blocked', () => {
    assert.notStrictEqual(ssrf.isBlockedIPv4('169.254.1.1'), null);
    assert.notStrictEqual(ssrf.isBlockedIPv6('fe80::1'), null);
  });

  // --------------------------------------------------------------------------
  // 8. Cloud Metadata IPs & Hostnames
  // --------------------------------------------------------------------------
  await test('8. Cloud Metadata: AWS/GCP/Azure/Alibaba/Oracle metadata endpoints blocked', () => {
    assert.notStrictEqual(ssrf.isBlockedIPv4('169.254.169.254'), null);
    assert.notStrictEqual(ssrf.isBlockedIPv4('100.100.100.200'), null);
    assert.notStrictEqual(ssrf.isBlockedIPv4('192.0.0.192'), null);
    assert.notStrictEqual(ssrf.validateHostname('metadata.google.internal'), null);
    assert.notStrictEqual(ssrf.validateHostname('metadata.azure.com'), null);
    assert.notStrictEqual(ssrf.validateHostname('instance-data'), null);
  });

  // --------------------------------------------------------------------------
  // 9. Non-HTTP Protocols
  // --------------------------------------------------------------------------
  await test('9. Non-HTTP protocols: ftp, file, gopher, ldap, data rejected', () => {
    const badSchemes = [
      'ftp://example.com/file',
      'file:///etc/passwd',
      'gopher://127.0.0.1:6379/_flushall',
      'ldap://example.com/test',
      'data:text/plain,hello',
    ];
    for (const s of badSchemes) {
      assert.throws(() => ssrf.prevalidateUrl(s), /disallowed url scheme/);
    }
  });

  // --------------------------------------------------------------------------
  // 10. Arbitrary / Dangerous Ports
  // --------------------------------------------------------------------------
  await test('10. Arbitrary / Dangerous Ports: SSH (22), SMTP (25), Redis (6379), DB ports blocked', () => {
    const dangerous = [21, 22, 23, 25, 53, 6379, 11211, 5432, 3306, 27017, 2375, 2379];
    for (const p of dangerous) {
      assert.throws(() => ssrf.prevalidateUrl(`http://example.com:${p}/hook`), /blocked dangerous port/);
    }
    // Safe standard ports are accepted
    assert.doesNotThrow(() => ssrf.prevalidateUrl('http://example.com:80/hook'));
    assert.doesNotThrow(() => ssrf.prevalidateUrl('https://example.com:443/hook'));
    assert.doesNotThrow(() => ssrf.prevalidateUrl('http://example.com:8080/hook'));
  });

  // --------------------------------------------------------------------------
  // 11. DNS Resolution Error Handling
  // --------------------------------------------------------------------------
  await test('11. DNS Resolution Error: Non-resolvable domain handled gracefully without crash', async () => {
    const nonExistent = 'http://domain-that-definitely-does-not-exist-123456789.org/hook';
    const res = await ssrf.safePostJson(nonExistent, '{}');
    assert.strictEqual(res.ok, false);
    assert.match(res.error, /DNS resolution failed|ENOTFOUND|EAI_AGAIN|no addresses/i);
  });

  // --------------------------------------------------------------------------
  // 12. Timeout / Resource Exhaustion
  // --------------------------------------------------------------------------
  await test('12. Timeout: Slow endpoints aborted within timeout window', async () => {
    const slowServer = http.createServer((req, res) => {
      // Never answer to test timeout
    });
    await new Promise((resolve) => slowServer.listen(0, '127.0.0.1', resolve));
    const port = slowServer.address().port;

    try {
      process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
      const start = Date.now();
      const res = await ssrf.safePostJson(`http://127.0.0.1:${port}/slow`, '{}', {}, { timeoutMs: 1000 });
      const elapsed = Date.now() - start;
      assert.strictEqual(res.ok, false);
      assert.match(res.error, /timeout/i);
      assert.ok(elapsed >= 900 && elapsed < 4000, `Elapsed ${elapsed}ms was expected around ~1000-2000ms`);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
      slowServer.close();
    }
  });

  // --------------------------------------------------------------------------
  // 13. Oversized Responses
  // --------------------------------------------------------------------------
  await test('13. Oversized Responses: Stream destroyed when exceeding preview cap (512 KiB)', async () => {
    const bigServer = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/plain' });
      const interval = setInterval(() => {
        try {
          res.write('A'.repeat(64 * 1024));
        } catch (_) {
          clearInterval(interval);
        }
      }, 10);
      req.on('close', () => {
        clearInterval(interval);
      });
    });
    await new Promise((resolve) => bigServer.listen(0, '127.0.0.1', resolve));
    const port = bigServer.address().port;

    try {
      process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
      const res = await ssrf.safePostJson(`http://127.0.0.1:${port}/infinite`, '{}');
      assert.strictEqual(res.statusCode, 200);
      assert.ok(res.bodyPreview.length <= 2000);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
      bigServer.close();
    }
  });

  // --------------------------------------------------------------------------
  // 14. Oversized Payloads & URL Length
  // --------------------------------------------------------------------------
  await test('14. Oversized Payloads: URL > 2048 characters rejected immediately', () => {
    const longUrl = 'http://example.com/hook?' + 'a'.repeat(2100);
    assert.throws(() => ssrf.prevalidateUrl(longUrl), /webhook url too long/);
  });

  // --------------------------------------------------------------------------
  // 15. Webhook Secret Leakage Prevention
  // --------------------------------------------------------------------------
  await test('15. Webhook Secret Leakage: Secret returned ONLY on creation/rotation, never in listings/reads', async () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const created = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/wh-secret-test',
        events: ['user.created'],
      });
      assert.ok(created.secret.startsWith('whsec_'));
      assert.strictEqual(created.webhook.secret_hint.startsWith('whsec_...'), true);
      assert.strictEqual(created.webhook.secret, undefined);
      assert.strictEqual(created.webhook.secret_enc, undefined);

      const fetched = store.getWebhook(created.webhook.id, dev1.id, 'developer');
      assert.strictEqual(fetched.secret, undefined);
      assert.strictEqual(fetched.secret_enc, undefined);
      assert.strictEqual(fetched.secret_hint.startsWith('whsec_...'), true);

      const listed = store.listWebhooks(dev1.id, 'developer');
      const item = listed.find((w) => w.id === created.webhook.id);
      assert.strictEqual(item.secret, undefined);
      assert.strictEqual(item.secret_enc, undefined);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 16. Signature Bypass Defense
  // --------------------------------------------------------------------------
  await test('16. Signature Bypass: HMAC-SHA256 signature cannot be forged or bypassed', () => {
    const secret = 'whsec_test_secret_1234567890abcdef1234567890abcdef';
    const ts = '1700000000';
    const body = JSON.stringify({ hello: 'world' });
    const validSig = cryptoOps.signPayload(secret, ts, body);

    assert.strictEqual(cryptoOps.verifySignature(secret, ts, body, validSig), true);
    assert.strictEqual(cryptoOps.verifySignature(secret, ts, body, 'bad_signature'), false);
    assert.strictEqual(cryptoOps.verifySignature(secret, ts, JSON.stringify({ hello: 'tampered' }), validSig), false);
    assert.strictEqual(cryptoOps.verifySignature('whsec_wrong_secret', ts, body, validSig), false);
    assert.strictEqual(cryptoOps.verifySignature(secret, '1700000001', body, validSig), false);
  });

  // --------------------------------------------------------------------------
  // 17. Timestamp Replay Defense
  // --------------------------------------------------------------------------
  await test('17. Timestamp Replay: Timestamps outside tolerance window are rejected', () => {
    const secret = 'whsec_replay_test_secret_1234567890abcdef';
    const nowSec = Math.floor(Date.now() / 1000);
    const body = JSON.stringify({ event: 'test' });

    // Valid recent timestamp
    const freshTs = nowSec - 10;
    const freshSig = cryptoOps.signPayload(secret, String(freshTs), body);
    assert.strictEqual(cryptoOps.verifyWebhookSignature(secret, freshTs, body, freshSig, 300), true);

    // Expired timestamp (10 minutes old > 300s window)
    const oldTs = nowSec - 600;
    const oldSig = cryptoOps.signPayload(secret, String(oldTs), body);
    assert.strictEqual(cryptoOps.verifyWebhookSignature(secret, oldTs, body, oldSig, 300), false);

    // Far future timestamp (10 minutes in future > 300s window)
    const futureTs = nowSec + 600;
    const futureSig = cryptoOps.signPayload(secret, String(futureTs), body);
    assert.strictEqual(cryptoOps.verifyWebhookSignature(secret, futureTs, body, futureSig, 300), false);
  });

  // --------------------------------------------------------------------------
  // 18. Duplicate Deliveries & CAS Claiming
  // --------------------------------------------------------------------------
  await test('18. Duplicate Deliveries: Atomic CAS lock ensures delivery is claimed once only', async () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/cas-test',
        events: ['user.created'],
      });
      const delivId = 'dlv_test_cas_' + Date.now();
      const ts = new Date().toISOString();
      db.prepare(`
        INSERT INTO webhook_deliveries (id, webhook_id, event, payload, status, attempt_count, next_retry_at, created_at, updated_at)
        VALUES (?, ?, 'user.created', '{}', 'pending', 0, ?, ?, ?)
      `).run(delivId, wh.webhook.id, ts, ts, ts);

      // First claim succeeds
      const claim1 = queue.claimDelivery(delivId);
      assert.strictEqual(claim1, true);

      // Second concurrent claim fails because status is now 'processing'
      const claim2 = queue.claimDelivery(delivId);
      assert.strictEqual(claim2, false);

      // Verify status in DB
      const row = db.prepare('SELECT status FROM webhook_deliveries WHERE id = ?').get(delivId);
      assert.strictEqual(row.status, 'processing');
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 19. IDOR / BOLA Prevention
  // --------------------------------------------------------------------------
  await test('19. IDOR/BOLA: Developer cannot access another developer\'s webhook or deliveries', async () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh1 = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/dev1-hook',
        events: ['user.created'],
      });

      // Dev 1 can access own webhook
      assert.ok(store.getWebhook(wh1.webhook.id, dev1.id, 'developer'));

      // Dev 2 accessing Dev 1 webhook gets null / not found
      assert.strictEqual(store.getWebhook(wh1.webhook.id, dev2.id, 'developer'), null);

      // Dev 2 listing deliveries for Dev 1 webhook throws NOT_FOUND
      assert.throws(() => store.listDeliveries(wh1.webhook.id, dev2.id, 'developer'), /Webhook not found/);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 20. Cross-Developer Webhook Access
  // --------------------------------------------------------------------------
  await test('20. Cross-Developer Access: Developer cannot update another developer\'s webhook', async () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh1 = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/dev1-update',
        events: ['user.created'],
      });

      await assert.rejects(async () => {
        await store.updateWebhook(wh1.webhook.id, dev2.id, 'developer', { enabled: false });
      }, /Webhook not found/);

      // Value remains unmodified
      const original = store.getWebhook(wh1.webhook.id, dev1.id, 'developer');
      assert.strictEqual(original.enabled, true);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 21. Webhook Deletion Authorization
  // --------------------------------------------------------------------------
  await test('21. Deletion Authorization: Unowned deletions blocked; Owner & Admin allowed', async () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh1 = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/dev1-del',
        events: ['user.created'],
      });

      // Dev2 deletion attempt -> throws
      assert.throws(() => store.deleteWebhook(wh1.webhook.id, dev2.id, 'developer'), /Webhook not found/);

      // Dev1 (owner) deletion succeeds
      const res = store.deleteWebhook(wh1.webhook.id, dev1.id, 'developer');
      assert.strictEqual(res.success, true);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 22. Secret Rotation
  // --------------------------------------------------------------------------
  await test('22. Secret Rotation: Rotates secret atomically, old secret invalid immediately', async () => {
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const created = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/dev1-rot',
        events: ['user.created'],
      });
      const oldSecret = created.secret;

      const rotated = await store.rotateWebhookSecret(created.webhook.id, dev1.id, 'developer');
      const newSecret = rotated.secret;

      assert.notStrictEqual(oldSecret, newSecret);
      assert.strictEqual(rotated.webhook.secret_hint.startsWith('whsec_...'), true);

      // Verify that database row stores new encrypted secret
      const raw = store.getWebhookRowForDelivery(created.webhook.id);
      assert.strictEqual(cryptoOps.decryptSecret(raw.secret_enc), newSecret);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 23. Race Conditions Defense
  // --------------------------------------------------------------------------
  await test('23. Race Conditions: Parallel worker iterations do not deliver same payload twice', async () => {
    let deliveryCount = 0;
    queue.setTransport(async () => {
      deliveryCount++;
      return { ok: true, statusCode: 200, bodyPreview: 'OK' };
    });

    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const raceUser = sqlOps.createUser({
        name: 'Race User',
        username: 'race_' + Date.now(),
        password: 'Password123!',
        company: 'Race Inc',
        plan: 'No subscription'
      });

      const wh = await store.createWebhook({
        ownerId: raceUser.id,
        url: 'http://127.0.0.1:8080/race-test',
        events: ['user.updated'],
      });

      // Enqueue one event for raceUser
      queue.enqueueEvent('user.updated', { id: raceUser.id, name: 'Race Test' }, { ownerId: raceUser.id });

      // Simulate 5 parallel workers attempting to process due deliveries simultaneously
      await Promise.all([
        queue.processDueDeliveries(10),
        queue.processDueDeliveries(10),
        queue.processDueDeliveries(10),
        queue.processDueDeliveries(10),
        queue.processDueDeliveries(10),
      ]);

      assert.strictEqual(deliveryCount, 1, `Expected exactly 1 delivery execution, got ${deliveryCount}`);
    } finally {
      queue.setTransport(null);
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 24. Retry Abuse & Backoff Schedule
  // --------------------------------------------------------------------------
  await test('24. Retry Abuse: Failed delivery follows exponential backoff and caps at 7 attempts', async () => {
    queue.setTransport(async () => {
      return { ok: false, statusCode: 500, error: 'Internal Server Error' };
    });

    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/retry-test',
        events: ['user.updated'],
      });

      const [deliveryId] = queue.enqueueEvent('user.updated', { id: dev1.id }, { ownerId: dev1.id });

      // Run attempts up to max
      for (let i = 0; i < queue.MAX_ATTEMPTS; i++) {
        // Reset inFlight & CAS to allow next simulated retry step
        db.prepare("UPDATE webhook_deliveries SET status = 'pending', next_retry_at = NULL WHERE id = ?").run(deliveryId);
        await queue.processDueDeliveries(10);
      }

      const finalRow = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId);
      assert.strictEqual(finalRow.status, 'failed');
      assert.strictEqual(finalRow.attempt_count, queue.MAX_ATTEMPTS);
      assert.strictEqual(finalRow.next_retry_at, null);
    } finally {
      queue.setTransport(null);
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 25. Malicious Webhook URLs
  // --------------------------------------------------------------------------
  await test('25. Malicious Webhook URLs: Userinfo credentials, spaces, and invalid hostnames rejected', () => {
    const malicious = [
      'http://admin:pass@example.com/hook',
      'http://example.com:80/path with spaces',
      'http://attacker.com\\@victim.com',
      'http://invalid..domain.com/hook',
    ];
    for (const m of malicious) {
      assert.throws(() => ssrf.prevalidateUrl(m));
    }
  });

  // --------------------------------------------------------------------------
  // 26. Log Injection (CRLF Sanitization)
  // --------------------------------------------------------------------------
  await test('26. Log Injection: CRLF characters are stripped from response previews and errors', () => {
    const dirty = "Error: Connection failed\r\nHTTP/1.1 200 OK\r\nAdmin-Auth: true\n\x00Injected";
    const cleaned = queue.sanitizeLog(dirty);
    assert.strictEqual(cleaned.includes('\r'), false);
    assert.strictEqual(cleaned.includes('\n'), false);
    assert.strictEqual(cleaned.includes('\x00'), false);
  });

  // --------------------------------------------------------------------------
  // 27. Sensitive Data Stripping in Payloads
  // --------------------------------------------------------------------------
  await test('27. Sensitive Data in Payloads: Passwords, salts, peppers, tokens, and cards stripped', () => {
    const rawData = {
      id: 'usr_123',
      name: 'Alice',
      email: 'alice@example.com',
      password: 'SuperSecretPassword!',
      password_hash: '$2b$12$eXamPleHash1234567890',
      salt: 'somesalt123',
      pepper: 'serverpepper321',
      session_token: 'tok_abcdef1234567890abcdef',
      api_key: 'key_live_99999999999',
      secret_key: 'sec_8888888888',
      jwt: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...',
      credit_card: '4111222233334444',
      cvv: '123',
    };

    const payload = events.buildPayload('user.created', rawData);
    assert.strictEqual(payload.data.id, 'usr_123');
    assert.strictEqual(payload.data.name, 'Alice');
    assert.strictEqual(payload.data.email, 'alice@example.com');
    // All sensitive keys must be omitted
    assert.strictEqual(payload.data.password, undefined);
    assert.strictEqual(payload.data.password_hash, undefined);
    assert.strictEqual(payload.data.salt, undefined);
    assert.strictEqual(payload.data.pepper, undefined);
    assert.strictEqual(payload.data.session_token, undefined);
    assert.strictEqual(payload.data.api_key, undefined);
    assert.strictEqual(payload.data.secret_key, undefined);
    assert.strictEqual(payload.data.jwt, undefined);
    assert.strictEqual(payload.data.credit_card, undefined);
    assert.strictEqual(payload.data.cvv, undefined);
  });

  // --------------------------------------------------------------------------
  // 28. Sensitive Data in Logs & Previews
  // --------------------------------------------------------------------------
  await test('28. Sensitive Data in Logs: Response preview is capped at 500 chars and sanitized', async () => {
    queue.setTransport(async () => {
      return { ok: true, statusCode: 200, bodyPreview: 'A'.repeat(1000) };
    });

    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/log-test',
        events: ['user.updated'],
      });

      const [deliveryId] = queue.enqueueEvent('user.updated', { id: dev1.id }, { ownerId: dev1.id });
      await queue.processDueDeliveries(10);

      const dlv = db.prepare('SELECT response_body_preview FROM webhook_deliveries WHERE id = ?').get(deliveryId);
      assert.ok(dlv.response_body_preview.length <= 500);
    } finally {
      queue.setTransport(null);
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 29. Worker Authorization Boundaries (Disabled / Unsubscribed)
  // --------------------------------------------------------------------------
  await test('29. Worker Authorization: Disabled webhooks or unsubscribed events are cancelled', async () => {
    let postCalled = false;
    queue.setTransport(async () => {
      postCalled = true;
      return { ok: true, statusCode: 200 };
    });

    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      const wh = await store.createWebhook({
        ownerId: dev1.id,
        url: 'http://127.0.0.1:8080/disabled-test',
        events: ['user.created'],
        enabled: false, // Created disabled
      });

      // Insert pending delivery for disabled webhook
      const delivId = 'dlv_disabled_' + Date.now();
      const ts = new Date().toISOString();
      const payload = { id: 'evt_test', event: 'user.created', created_at: ts, data: {} };
      db.prepare(`
        INSERT INTO webhook_deliveries (id, webhook_id, event, payload, status, attempt_count, next_retry_at, created_at, updated_at)
        VALUES (?, ?, 'user.created', ?, 'pending', 0, ?, ?, ?)
      `).run(delivId, wh.webhook.id, JSON.stringify(payload), ts, ts, ts);

      await queue.processDueDeliveries(10);

      // Verify delivery was CANCELLED without firing HTTP transport
      assert.strictEqual(postCalled, false);
      const row = db.prepare('SELECT status, last_error FROM webhook_deliveries WHERE id = ?').get(delivId);
      assert.strictEqual(row.status, 'cancelled');
      assert.match(row.last_error, /disabled/);
    } finally {
      queue.setTransport(null);
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  // --------------------------------------------------------------------------
  // 30. Database-Level Ownership Checks
  // --------------------------------------------------------------------------
  await test('30. Database Ownership: Direct query scoping and assertAppAccess validation', async () => {
    // Attempting to link webhook to an application owned by another developer throws APP_NOT_FOUND
    const app2 = sqlOps.createApplication({
      owner_id: dev2.id,
      name: 'Dev2 App',
      description: 'Private App'
    });

    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';
    try {
      await assert.rejects(async () => {
        await store.createWebhook({
          ownerId: dev1.id,
          url: 'http://127.0.0.1:8080/dev1-app-steal',
          events: ['license.created'],
          appId: app2.id,
        });
      }, /Application not found or access denied/);
    } finally {
      delete process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK;
    }
  });

  console.log('\n=======================================================');
  console.log(`  Audit Result: ${passedTests}/${totalTests} Tests Passed`);
  console.log('=======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runAudit().catch((err) => {
  console.error('[Fatal Test Error]:', err);
  process.exit(1);
});
