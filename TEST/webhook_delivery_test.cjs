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
    VALUES (?, ?, ?, 'x', 'y', 'developer', 'Без подписки', '', ?)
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

    console.log('--- [1] Состояния и атомарные переходы ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: 'ok' }));
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);
      assert.ok(dlvId.startsWith('dlv_'), 'delivery id должен быть idempotency-friendly (dlv_...)');

      // claim: первый выигрывает, второй проигрывает (защита от двух worker'ов)
      assert.strictEqual(queue.claimDelivery(dlvId), true, 'первый claim побеждает');
      assert.strictEqual(queue.claimDelivery(dlvId), false, 'второй claim проигрывает');
      assert.strictEqual(getDelivery(dlvId).status, 'processing', 'статус processing после claim');

      // transitionDelivery: легальный переход проходит, нелегальный — нет
      assert.strictEqual(
        queue.transitionDelivery(dlvId, 'delivered', { from: ['pending'], patch: { attempt_count: 1 } }),
        false,
        'processing -> delivered с guard from=[pending] не должен проходить'
      );
      assert.strictEqual(
        queue.transitionDelivery(dlvId, 'delivered', { from: ['processing'], patch: { attempt_count: 1, delivered_at: nowIso() } }),
        true,
        'processing -> delivered атомарно проходит'
      );
      assert.strictEqual(
        queue.transitionDelivery(dlvId, 'retrying', { from: ['processing'], patch: { attempt_count: 2 } }),
        false,
        'терминальный delivered нельзя перезаписать в retrying'
      );
      // manual retry: delivered -> pending разрешён оператору
      const retried = queue.retryDelivery(dlvId, owner, 'developer');
      assert.strictEqual(retried.status, 'pending', 'ручной retry возвращает в pending');
      console.log('✓ claim single-winner + атомарные переходы работают');
    }

    console.log('--- [2] Атомарный fan-out + idempotency ключи ---');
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
      assert.strictEqual(out.length, 2, 'одно событие -> две delivery (по числу подписок)');
      assert.notStrictEqual(out[0], out[1], 'delivery id уникальны');
      for (const d of out) {
        const row = getDelivery(d);
        assert.strictEqual(row.status, 'pending', 'новая delivery всегда pending');
        const payload = JSON.parse(row.payload);
        assert.strictEqual(payload.id, d, 'payload.id === delivery id (стабильный idempotency key)');
      }
      const settled = await settleMine(out);
      assert.ok(settled.every((r) => r.status === 'delivered'), 'обе delivery доставлены');
      const mySeen = seen.filter((s) => {
        try {
          return out.includes(JSON.parse(s.rawBody).id);
        } catch (_) {
          return false;
        }
      });
      assert.strictEqual(mySeen.length, 2, 'обе delivery доставлены (по одной POST на каждую)');
      for (const s of mySeen) {
        const body = JSON.parse(s.rawBody);
        assert.strictEqual(s.headers['X-UnoAuth-Delivery'], body.id, 'заголовок X-UnoAuth-Delivery === payload.id');
        assert.ok(out.includes(body.id), 'idempotency key соответствует созданной delivery');
      }
      console.log('✓ fan-out атомарен, delivery id стабилен (header + payload)');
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

      // Гоняем до permanent failure (чужие строки и фоновые kick могут
      // подгонять очередь — цикл доводит именно нашу delivery до failed).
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
      assert.strictEqual(fin.status, 'failed', 'после исчерпания попыток — permanent failure');
      assert.strictEqual(fin.attempt_count, queue.MAX_ATTEMPTS, `ровно MAX_ATTEMPTS (${queue.MAX_ATTEMPTS}) попыток`);
      assert.strictEqual(fin.next_retry_at, null, 'у failed нет next_retry_at');
      assert.match(fin.last_error, /exhausted after/, 'last_error объясняет исчерпание');
      const mine = myPosts.filter((id) => id === dlvId);
      assert.strictEqual(mine.length, queue.MAX_ATTEMPTS, 'каждая попытка — один POST с тем же delivery id');
      assert.strictEqual(new Set(myPosts.filter((id) => id === dlvId)).size, 1, 'все retry с ОДНИМ id (дедупликация у получателя)');

      // Backoff растёт: проверяем nextRetryAt напрямую.
      const delays = [];
      for (let a = 1; a <= 6; a += 1) {
        const t = new Date(queue.nextRetryAt(a)).getTime() - Date.now();
        delays.push(t);
      }
      for (let i = 1; i < delays.length; i += 1) {
        assert.ok(delays[i] >= delays[i - 1], 'backoff монотонно растёт (exponential)');
      }
      assert.strictEqual(queue.nextRetryAt(queue.MAX_ATTEMPTS), null, 'после MAX попыток расписания нет');
      console.log(`✓ retry/backoff/maxAttempts/permanent-failure ок (моих POST: ${mine.length})`);
    }

    console.log('--- [4] Crash/restart: stuck processing продолжает работу ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: 'ok' }));
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);

      // Симулируем падение: worker сделал claim и умер до POST.
      assert.strictEqual(queue.claimDelivery(dlvId), true);
      assert.strictEqual(getDelivery(dlvId).status, 'processing');
      // Свежая processing-строка НЕ должна подбираться recovery (ещё не stuck).
      const before = getDelivery(dlvId).status;
      queue.recoverStuckDeliveries(60 * 60 * 1000);
      assert.strictEqual(getDelivery(dlvId).status, before, 'свежий processing не трогаем');
      // ...а после "перезапуска" (порог пройден) — requeue в pending/retrying.
      const requeued = queue.recoverStuckDeliveries(0);
      assert.ok(requeued >= 1, 'stuck processing requeued после restart');
      const afterRecover = getDelivery(dlvId);
      assert.ok(['pending', 'retrying'].includes(afterRecover.status), 'stuck вернулся в очередь');

      // Очередь продолжает работу: доставка завершается.
      const settled = await settleMine([dlvId]);
      assert.strictEqual(settled[0].status, 'delivered', 'pending/retry переживают restart и доставляются');
      assert.ok(settled[0].delivered_at, 'delivered_at проставлен');
      console.log('✓ recovery после restart работает, события не теряются');
    }

    console.log('--- [5] Concurrent workers: одна delivery — один POST ---');
    {
      const owner = makeUser();
      ids.users.push(owner);
      const wh = makeWebhook(owner);
      ids.webhooks.push(wh.id);
      const [dlvId] = queue.enqueueEvent('user.updated', { id: owner }, { ownerId: owner });
      ids.deliveries.push(dlvId);
      // Считаем строго наши POST по id заголовка (чужие due-строки игнорируем).
      let mine = 0;
      queue.setTransport(async (url, rawBody, headers) => {
        if (headers['X-UnoAuth-Delivery'] === dlvId) mine += 1;
        await sleep(150); // широкое окно гонки
        return { ok: true, statusCode: 200, bodyPreview: 'ok' };
      });

      // 5 параллельных worker'ов + фоновые kick: победитель ровно один.
      await Promise.all([
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
        queue.processDueDeliveries(100),
      ]);
      // Добиваем, если наша строка не попала в батч из-за чужих due-строк.
      const settled = await settleMine([dlvId]);
      assert.strictEqual(mine, 1, `ровно один POST при 5 concurrent workers (получено ${mine})`);
      assert.strictEqual(settled[0].status, 'delivered');
      assert.strictEqual(settled[0].attempt_count, 1, 'без дублирующих попыток');
      console.log('✓ concurrent workers защищены атомарным claim');
    }

    console.log('--- [6] Duplicate guard: повторный attempt не шлёт дважды ---');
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
      assert.strictEqual(posts, 1, 'in-process дубликат не уходит в сеть');
      console.log('✓ duplicate deliveries подавлены (inFlight + atomic transition)');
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
      // Либо worker успел доставить до drain-timeout, либо shutdown requeue'нул
      // owned processing обратно в очередь — в обоих случаях событие НЕ потеряно.
      assert.ok(['delivered', 'pending', 'retrying'].includes(fin.status), `после shutdown событие живо (${fin.status})`);
      assert.strictEqual(shut.inFlight, 0, 'in-flight drained');
      // Если requeue произошёл — очередь снова доводит до delivered.
      if (fin.status !== 'delivered') {
        queue.setTransport(async () => ({ ok: true, statusCode: 200, bodyPreview: 'ok' }));
        const settled = await settleMine([dlvId]);
        assert.strictEqual(settled[0].status, 'delivered');
      }
      console.log('✓ graceful shutdown без потери событий');
    }

    console.log('\n======================================================');
    console.log(' ВСЕ ТЕСТЫ WEBHOOK RELIABILITY УСПЕШНО ПРОЙДЕНЫ! ');
    console.log(' AT-LEAST-ONCE: без потерь, с дедупликацией по delivery id. ');
    console.log('======================================================\n');
  } finally {
    cleanup(ids);
  }
}

runTests().catch((err) => {
  console.error('ТЕСТ НЕ ПРОЙДЕН:', err);
  process.exit(1);
});
