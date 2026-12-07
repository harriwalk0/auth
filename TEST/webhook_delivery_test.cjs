'use strict';
/**
 * UnoAuth Webhooks — reliability audit tests (AT-LEAST-ONCE).
 *
 * Covers:
 *  1. Delivery states + atomic transitions (pending/processing/delivered/
 *     retrying/failed, single-winner claim).
 *  2. Atomic fan-out (one event -> N deliveries, payload.id === delivery id).
 *  3. Retry scheduling, exponential backoff, max attempts, permanent failure.
 *  4. Idempotency: stable delivery id across retries (header + payload).
 *  5. Crash/restart: stale `processing` rows are requeued and delivered.
 *  6. Concurrent workers: N parallel sweeps -> exactly ONE POST per delivery.
 *  7. Graceful shutdown: in-flight work settles, owned rows requeued.
 *
 * Isolation: the dev DB may contain foreign due rows, so every assertion is
 * scoped to the test's own delivery ids (transport records the
 * X-UnoAuth-Delivery header of each POST) and sweeps use a wide limit with
 * settle loops instead of assuming global queue order.
 *
 * Run: node TEST/webhook_delivery_test.cjs
 * Uses the real SQLite file with isolated `twh-*` rows + full cleanup.
 */

const assert = require('node:assert');
const crypto = require('node:crypto');

const { db } = require('../db.js');
const queue = require('../webhooks/webhook-queue.js');
const { generateWebhookSecret, encryptSecret } = require('../webhooks/webhook-crypto.js');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (p) => `${p}-${crypto.randomBytes(4).toString('hex')}`;
const nowIso = () => new Date().toISOString();
const TERMINAL = new Set(['delivered', 'failed', 'cancelled']);

function makeUser() {
  const id = rand('usr-test-wh');
  const uname = `test_wh_${crypto.randomBytes(4).toString('hex')}`;
  db.prepare(`
    INSERT INTO users (id, name, username, password_hash, salt, role, plan, company, created_at)
    VALUES (?, ?, ?, 'x', 'y', 'developer', 'No subscription', '', ?)
  `).run(id, uname, uname, nowIso());
  return id;
}

function makeWebhook(ownerId, events = ['user.updated']) {
  const id = rand('twh');
  const secret = generateWebhookSecret();
  const ts = nowIso();
  db.prepare(`
    INSERT INTO webhooks (id, owner_id, app_id, url, secret_enc, secret_hint, enabled, events, created_at, updated_at, last_delivery_at, last_success_at, failure_count)
    VALUES (?, ?, NULL, ?, ?, 'hint', 1, ?, ?, ?, NULL, NULL, 0)
  `).run(id, ownerId, 'http://127.0.0.1:9/unused-hook', encryptSecret(secret), JSON.stringify(events), ts, ts);
  return { id, secret };
}

function getDelivery(id) {
  return db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(id);
}

function forceDue(id) {
  db.prepare(`UPDATE webhook_deliveries SET status = 'retrying', next_retry_at = ? WHERE id = ?`)
    .run(new Date(Date.now() - 1000).toISOString(), id);
}

/** Sweep until MY ids are terminal (foreign rows may be swept too — fine). */
async function settleMine(myIds, timeoutMs = 20000) {
  const deadline = Date.now() + timeoutMs;
  let rows = [];
  for (;;) {
    rows = myIds.map(getDelivery).filter(Boolean);
    if (rows.length === myIds.length && rows.every((r) => TERMINAL.has(r.status))) return rows;
    if (Date.now() > deadline) return rows;
    // eslint-disable-next-line no-await-in-loop
    await queue.processDueDeliveries(100);
    // eslint-disable-next-line no-await-in-loop
    await sleep(25);
  }
}

function cleanup(ids) {
  try {
    for (const d of ids.deliveries || []) {
      db.prepare('DELETE FROM webhook_deliveries WHERE id = ?').run(d);
    }
    for (const w of ids.webhooks || []) {
      try {
        db.prepare('DELETE FROM webhook_deliveries WHERE webhook_id = ?').run(w);
      } catch (_) { /* ignore */ }
      db.prepare('DELETE FROM webhooks WHERE id = ?').run(w);
    }
    for (const u of ids.users || []) {
      db.prepare('DELETE FROM users WHERE id = ?').run(u);
    }
  } catch (_) { /* best-effort */ }
  try {
    queue.setTransport(null);
  } catch (_) { /* ignore */ }
  try {
    queue.stopWorker();
  } catch (_) { /* ignore */ }
}

async function runTests() {
  const ids = { users: [], webhooks: [], deliveries: [] };
  try {
    queue.stopWorker();

    console.log('--- [1] States and atomic transitions ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: 'ok' }));
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);
      assert.ok(dlvId.startsWith('dlv_'), 'delivery id must be idempotency-friendly (dlv_...)');

      // claim: first wins, second loses (protection against two workers)
      assert.strictEqual(queue.claimDelivery(dlvId), true, 'first claim wins');
      assert.strictEqual(queue.claimDelivery(dlvId), false, 'second claim loses');
      assert.strictEqual(getDelivery(dlvId).status, 'processing', 'status processing after claim');

      // transitionDelivery: legal transition passes, illegal — none
      assert.strictEqual(
        queue.transitionDelivery(dlvId, 'delivered', { from: ['pending'], patch: { attempt_count: 1 } }),
        false,
        'processing -> delivered with guard from=[pending] must not pass'
      );
      assert.strictEqual(
        queue.transitionDelivery(dlvId, 'delivered', { from: ['processing'], patch: { attempt_count: 1, delivered_at: nowIso() } }),
        true,
        'processing -> delivered passes atomically'
      );
      assert.strictEqual(
        queue.transitionDelivery(dlvId, 'retrying', { from: ['processing'], patch: { attempt_count: 2 } }),
        false,
        'terminal delivered cannot be overwritten to retrying'
      );
      // manual retry: delivered -> pending allowed for the operator
      const retried = queue.retryDelivery(dlvId, owner, 'developer');
      assert.strictEqual(retried.status, 'pending', 'manual retry returns it to pending');
      console.log('✓ claim single-winner + atomic transitions work');
    }

    console.log('--- [2] Atomic fan-out + idempotency keys ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh1 = makeWebhook(owner);
      const wh2 = makeWebhook(owner);
      ids.webhooks.push(wh1.id, wh2.id);
      const seen = [];
      queue.setTransport(async (url, rawBody, headers) => {
        seen.push({ url, rawBody, headers });
        return { ok: true, statusCode: 200, bodyPreview: 'ok' };
      });
      const out = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(...out);
      assert.strictEqual(out.length, 2, 'one event -> two deliveries (one per subscription)');
      assert.notStrictEqual(out[0], out[1], 'delivery id are unique');
      for (const d of out) {
        const row = getDelivery(d);
        assert.strictEqual(row.status, 'pending', 'a new delivery is always pending');
        const payload = JSON.parse(row.payload);
        assert.strictEqual(payload.id, d, 'payload.id === delivery id (stable idempotency key)'
      }
      const settled = await settleMine(out);
      assert.ok(settled.every((r) => r.status === 'delivered'), 'both deliveries delivered');
      const mySeen = seen.filter((s) => {
        try {
          return out.includes(JSON.parse(s.rawBody).id);
        } catch (_) {
          return false;
        }
      });
      assert.strictEqual(mySeen.length, 2, 'both deliveries delivered (one POST each)');
      for (const s of mySeen) {
        const body = JSON.parse(s.rawBody);
        assert.strictEqual(s.headers['X-UnoAuth-Delivery'], body.id, 'X-UnoAuth-Delivery header === payload.id');
        assert.ok(out.includes(body.id), 'idempotency key matches the created delivery');
      }
      console.log('✓ fan-out atomic, delivery id stable (header + payload)');
    }

    console.log('--- [3] Retry, backoff, max attempts, permanent failure ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      const myPosts = [];
      queue.setTransport(async (url, rawBody, headers) => {
        if (headers['X-UnoAuth-Delivery']) myPosts.push(headers['X-UnoAuth-Delivery']);
        return { ok: false, statusCode: 500, error: 'boom-500', bodyPreview: 'err' };
      });
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);

      // Run until permanent failure (foreign rows and background kicks may
      // shift the queue — the loop drives exactly our delivery to failed).
      const deadline = Date.now() + 30000;
      for (let i = 0; i < queue.MAX_ATTEMPTS + 5; i += 1) {
        const row = getDelivery(dlvId);
        if (!row || row.status === 'failed') break;
        if (row.status === 'retrying') forceDue(dlvId);
        if (Date.now() > deadline) break;
        // eslint-disable-next-line no-await-in-loop
        await queue.processDueDeliveries(100);
        // eslint-disable-next-line no-await-in-loop
        await sleep(25);
      }
      const fin = getDelivery(dlvId);
      assert.strictEqual(fin.status, 'failed', 'after the attempts are exhausted — permanent failure');
      assert.strictEqual(fin.attempt_count, queue.MAX_ATTEMPTS, `exactly MAX_ATTEMPTS (${queue.MAX_ATTEMPTS}) attempts`);
      assert.strictEqual(fin.next_retry_at, null, 'failed has no next_retry_at');
      assert.match(fin.last_error, /exhausted after/, 'last_error explains the exhaustion');
      const mine = myPosts.filter((id) => id === dlvId);
      assert.strictEqual(mine.length, queue.MAX_ATTEMPTS, 'each attempt — one POST with the same delivery id');
      assert.strictEqual(new Set(myPosts.filter((id) => id === dlvId)).size, 1, 'all retries with ONE id (deduplication at the receiver)');

      // Backoff grows: we check nextRetryAt directly.
      const delays = [];
      for (let a = 1; a <= 6; a += 1) {
        const t = new Date(queue.nextRetryAt(a)).getTime() - Date.now();
        delays.push(t);
      }
      for (let i = 1; i < delays.length; i += 1) {
        assert.ok(delays[i] >= delays[i - 1], 'backoff grows monotonically (exponential)');
      }
      assert.strictEqual(queue.nextRetryAt(queue.MAX_ATTEMPTS), null, 'after MAX attempts there is no schedule');
      console.log(`✓ retry/backoff/maxAttempts/permanent-failure ok (my POSTs: ${mine.length})`);
    }

    console.log('--- [4] Crash/restart: stuck processing keeps running ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: 'ok' }));
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);

      // Simulate a crash: the worker claimed and died before POST.
      assert.strictEqual(queue.claimDelivery(dlvId), true);
      assert.strictEqual(getDelivery(dlvId).status, 'processing');
      // A fresh processing row must NOT be picked up by recovery (it is not stuck yet).
      const before = getDelivery(dlvId).status;
      queue.recoverStuckDeliveries(60 * 60 * 1000);
      assert.strictEqual(getDelivery(dlvId).status, before, 'we leave fresh processing alone');
      // ...and after the "restart" (threshold passed) — requeue back to pending/retrying.
      const requeued = queue.recoverStuckDeliveries(0);
      assert.ok(requeued >= 1, 'stuck processing requeued after restart');
      const afterRecover = getDelivery(dlvId);
      assert.ok(['pending', 'retrying'].includes(afterRecover.status), 'stuck returned to the queue');

      // The queue keeps running: the delivery completes.
      const settled = await settleMine([dlvId]);
      assert.strictEqual(settled[0].status, 'delivered', 'pending/retry survive a restart and are delivered');
      assert.ok(settled[0].delivered_at, 'delivered_at stamped in');
      console.log('✓ recovery works after restart, events are not lost');
    }

    console.log('--- [5] Concurrent workers: one delivery — one POST ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);
      // We count strictly our own POSTs by header id (foreign due rows are ignored).
      let mine = 0;
      queue.setTransport(async (url, rawBody, headers) => {
        if (headers['X-UnoAuth-Delivery'] === dlvId) mine += 1;
        await sleep(150); // wide race window
        return { ok: true, statusCode: 200, bodyPreview: 'ok' };
      });

      // 5 parallel workers + background kicks: exactly one winner.
      await Promise.all([
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
      ]);
      // We push again if our row missed the batch because of foreign due rows.
      const settled = await settleMine([dlvId]);
      assert.strictEqual(mine, 1, `exactly one POST with 5 concurrent workers (received ${mine})`);
      assert.strictEqual(settled[0].status, 'delivered');
      assert.strictEqual(settled[0].attempt_count, 1, 'with no duplicate attempts');
      console.log('✓ concurrent workers protected by an atomic claim');
    }

    console.log('--- [6] Duplicate guard: a repeated attempt does not send twice ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      let posts = 0;
      queue.setTransport(async () => {
        posts += 1;
        await sleep(100);
        return { ok: true, statusCode: 200, bodyPreview: 'ok' };
      });
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);
      assert.strictEqual(queue.claimDelivery(dlvId), true);
      const fresh = getDelivery(dlvId);
      const [r1, r2] = await Promise.all([
        queue.attemptDelivery({ ...fresh }),
        queue.attemptDelivery({ ...fresh }),
      ]);
      assert.ok(['delivered', 'skipped-duplicate', 'conflict-already-handled'].includes(r1));
      assert.ok(['delivered', 'skipped-duplicate', 'conflict-already-handled'].includes(r2));
      assert.strictEqual(posts, 1, 'in-process the duplicate does not go out to the network');
      console.log('✓ duplicate deliveries suppressed (inFlight + atomic transition)');
    }

    console.log('--- [7] Graceful shutdown: drain + requeue owned ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      queue.setTransport(async () => {
        await sleep(300);
        return { ok: true, statusCode: 200, bodyPreview: 'ok' };
      });
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);
      const p = queue.processDueDeliveries(100);
      const shut = await queue.shutdownWorker(5000);
      await p;
      const fin = getDelivery(dlvId);
      // Either the worker delivered before the drain timeout, or shutdown requeued it
      // owned processing back into the queue — in both cases the event is NOT lost.
      assert.ok(['delivered', 'pending', 'retrying'].includes(fin.status), `after shutdown the event is alive (${fin.status})`);
      assert.strictEqual(shut.inFlight, 0, 'in-flight drained');
      // If a requeue happened — the queue drives it to delivered again.
      if (fin.status !== 'delivered') {
        queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: 'ok' }));
        const settled = await settleMine([dlvId]);
        assert.strictEqual(settled[0].status, 'delivered');
      }
      console.log('✓ graceful shutdown without losing events');
    }

    console.log('\n======================================================');
    console.log(' ALL WEBHOOK RELIABILITY TESTS PASSED SUCCESSFULLY! ');
    console.log(' AT-LEAST-ONCE: lossless, with deduplication by delivery id. ');
    console.log('======================================================\n');
  } finally {
    cleanup(ids);
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
