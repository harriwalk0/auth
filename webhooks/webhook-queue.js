'use strict';
/**
 * UnoAuth Webhooks — async delivery queue with exponential backoff.
 *
 * Reliability model: AT-LEAST-ONCE. The queue never promises exactly-once:
 * a delivery may be POSTed more than once (crash between POST and DB commit,
 * retry after timeout, concurrent worker race resolved to a single winner but
 * with a best-effort network). Every delivery carries a stable idempotency
 * key so receivers can deduplicate safely:
 *   - `X-UnoAuth-Delivery: dlv_...` header (stable across ALL retries),
 *   - `payload.id` === delivery id (stable across ALL retries).
 * Receivers MUST treat (delivery id) as the dedup key.
 *
 * - enqueue*() only writes rows (sub-millisecond SQLite inserts); it NEVER
 *   performs network I/O, so API requests are never blocked by delivery.
 * - Fan-out inserts for one event are wrapped in a single SQLite transaction
 *   (IMMEDIATE), so a crash cannot leave a partial fan-out: either all
 *   deliveries for the event exist, or none do.
 * - A background worker (interval + immediate kick) performs the actual POSTs.
 * - Retry schedule: 1m -> 5m -> 15m -> 1h -> 6h -> 24h, max 7 attempts total.
 * - Delivery states: pending -> processing -> delivered
 *                                    \-> retrying -> processing -> ...
 *                                    \-> failed (exhausted) / cancelled (admin).
 *   All transitions are atomic single-statement UPDATEs guarded by
 *   WHERE status IN (...), so two workers racing on one row have exactly
 *   one winner (the loser's UPDATE affects 0 rows).
 * - Crash safety: a delivery stays in `processing` while the network POST is
 *   in flight. If the process dies, `recoverStuckDeliveries()` (run on boot
 *   and periodically) requeues stale `processing` rows back to
 *   pending/retrying. Pending/retrying rows therefore always resume after
 *   restart — no event is lost.
 * - Disabled webhooks / unsubscribed events: deliveries are cancelled, not sent.
 */

const crypto = require('node:crypto');
const { db, sqlOps } = require('../db.js');
const { buildPayload, isDiscordWebhookUrl, formatDiscordPayload } = require('./webhook-events.js');
const { decryptSecret, signPayload } = require('./webhook-crypto.js');
const { safePostJson, DEFAULT_TIMEOUT_MS } = require('./webhook-ssrf.js');
const { getWebhookRowForDelivery, toPublicDelivery, canAccess } = require('./webhook-store.js');

const RETRY_DELAYS_SEC = [60, 300, 900, 3600, 21600, 86400]; // after attempts 1..6
const MAX_ATTEMPTS = RETRY_DELAYS_SEC.length + 1; // 7
const WORKER_INTERVAL_MS = 15000;
const DELIVERY_TIMEOUT_MS = DEFAULT_TIMEOUT_MS;
// A `processing` row older than this is considered stuck (worker died mid-POST)
// and becomes eligible for recovery. Must be >> DELIVERY_TIMEOUT_MS (10s).
const STUCK_PROCESSING_MS = 2 * 60 * 1000; // 2 minutes
// How often the worker sweeps stale `processing` rows (in addition to boot).
const STUCK_SWEEP_INTERVAL_MS = 60 * 1000; // 1 minute

// Canonical delivery states. `cancelled` is terminal for admin actions
// (webhook disabled / event unsubscribed / webhook deleted has its own path).
// Legacy aliases from older releases: 'success' -> 'delivered',
// 'in_progress' -> 'processing'. They are migrated in db.js on boot and
// normalized on read, but the worker only ever WRITES the canonical set.
const DELIVERY_STATES = Object.freeze([
  'pending',
  'processing',
  'delivered',
  'retrying',
  'failed',
  'cancelled',
]);
const TERMINAL_STATES = Object.freeze(['delivered', 'failed', 'cancelled']);
// Allowed transitions (from -> [to...]). Enforced by transitionDelivery()
// via atomic WHERE status IN (...) guards. Manual retry (failed/delivered/
// retrying/cancelled -> pending) is an explicit operator action.
const DELIVERY_TRANSITIONS = Object.freeze({
  pending: ['processing', 'cancelled'],
  processing: ['delivered', 'retrying', 'failed', 'cancelled', 'pending'],
  retrying: ['processing', 'cancelled'],
  delivered: ['pending'],
  failed: ['pending'],
  cancelled: ['pending'],
});

let workerTimer = null;
let stuckSweepTimer = null;
let workerRunning = false;
let activeWorkers = 0; // concurrent processDueDeliveries invocations in flight
let shuttingDown = false;
const inFlight = new Set(); // delivery ids currently being attempted in this process
const ownedClaims = new Set(); // ids claimed (processing) by this process since boot

// Injectable transport for tests: (url, rawBody, headers, opts) => result.
let transport = null;

function setTransport(fn) {
  transport = fn;
}

function nowIso() {
  return new Date().toISOString();
}

/** Map legacy statuses to the canonical set (read-path safety net). */
function normalizeStatus(status) {
  if (status === 'success') return 'delivered';
  if (status === 'in_progress') return 'processing';
  return status;
}

function isTerminalStatus(status) {
  return TERMINAL_STATES.includes(normalizeStatus(status));
}

/**
 * Run fn() inside a SQLite IMMEDIATE transaction. Either all writes commit
 * or none do (atomic fan-out). Re-entrant calls are NOT supported — internal
 * helpers that need to join an outer transaction must not call this.
 */
function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn();
    db.exec('COMMIT');
    return result;
  } catch (e) {
    try {
      db.exec('ROLLBACK');
    } catch (_) { /* ignore */ }
    throw e;
  }
}

/**
 * Atomic state transition: UPDATE ... WHERE id = ? AND status IN (from...).
 * Returns true when this worker won the race (exactly one row changed),
 * false when the row is in another state (lost race / already handled).
 * Terminal states are never overwritten except via explicit `forceFrom=null`
 * manual-retry path which still guards against `processing`.
 */
function transitionDelivery(id, to, { from = null, patch = {}, force = false } = {}) {
  if (!DELIVERY_STATES.includes(to)) throw new Error(`Unknown delivery state: ${to}`);
  const ts = nowIso();
  const sets = ['status = ?', 'updated_at = ?'];
  const vals = [to, ts];
  for (const [k, v] of Object.entries(patch)) {
    sets.push(`${k} = ?`);
    vals.push(v);
  }
  let sql = `UPDATE webhook_deliveries SET ${sets.join(', ')} WHERE id = ?`;
  const args = [...vals, id];
  if (!force) {
    // Default guard: only transition from states that legally lead to `to`
    // (reverse mapping of DELIVERY_TRANSITIONS). Callers may narrow it with
    // `from` (e.g. claim: from pending/retrying only).
    const legalFrom = Object.entries(DELIVERY_TRANSITIONS)
      .filter(([, tos]) => tos.includes(to))
      .map(([f]) => f);
    const guardFrom = from || legalFrom;
    sql += ` AND status IN (${guardFrom.map(() => '?').join(',')})`;
    args.push(...guardFrom);
  }
  const res = db.prepare(sql).run(...args);
  return res.changes > 0;
}

function newDeliveryId() {
  return `dlv_${crypto.randomBytes(12).toString('hex')}`;
}

function nextRetryAt(attemptCount) {
  // attemptCount = attempts already made (1-based after increment).
  const idx = attemptCount - 1; // 0-based into RETRY_DELAYS_SEC
  if (idx < 0 || idx >= RETRY_DELAYS_SEC.length) return null; // exhausted
  return new Date(Date.now() + RETRY_DELAYS_SEC[idx] * 1000).toISOString();
}

/**
 * Find enabled webhooks subscribed to `event`, scoped to owner/app when given.
 * scope.platform === true targets platform (admin-owned) webhooks — used for
 * account-lifecycle events (user.created / user.deleted) that have no stable
 * owner scope at emit time.
 */
function findTargets(event, scope = {}) {
  const { ownerId = null, appId = null, creatorId = null, platform = false } = scope;
  let rows = [];

  if (platform) {
    const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
    if (admins.length > 0) {
      const placeholders = admins.map(() => '?').join(',');
      rows = db.prepare(`
        SELECT * FROM webhooks
        WHERE enabled = 1 AND owner_id IN (${placeholders})
      `).all(...admins.map((a) => a.id));
    }
  } else {
    const targetOwnerIds = new Set();
    if (ownerId) targetOwnerIds.add(ownerId);
    if (creatorId) targetOwnerIds.add(creatorId);

    if (appId) {
      try {
        const app = db.prepare('SELECT owner_id FROM applications WHERE id = ?').get(appId);
        if (app && app.owner_id) {
          targetOwnerIds.add(app.owner_id);
        }
      } catch (_) {}
    }

    // Platform administrators monitor all apps & events — any admin webhook configured
    // for this event (globally or for this appId) receives the event.
    try {
      const admins = db.prepare("SELECT id FROM users WHERE role = 'admin'").all();
      for (const a of admins) {
        targetOwnerIds.add(a.id);
      }
    } catch (_) {}

    if (targetOwnerIds.size > 0) {
      const placeholders = Array.from(targetOwnerIds).map(() => '?').join(',');
      const params = Array.from(targetOwnerIds);
      if (appId) {
        rows = db.prepare(`
          SELECT * FROM webhooks
          WHERE enabled = 1
            AND owner_id IN (${placeholders})
            AND (app_id IS NULL OR app_id = ?)
        `).all(...params, appId);
      } else {
        rows = db.prepare(`
          SELECT * FROM webhooks
          WHERE enabled = 1
            AND owner_id IN (${placeholders})
        `).all(...params);
      }
    } else if (appId) {
      rows = db.prepare(`
        SELECT * FROM webhooks
        WHERE enabled = 1 AND (app_id IS NULL OR app_id = ?)
      `).all(appId);
    } else {
      rows = db.prepare('SELECT * FROM webhooks WHERE enabled = 1').all();
    }
  }

  // Deduplicate rows by id
  const seen = new Set();
  const uniqueRows = [];
  for (const r of rows) {
    if (!seen.has(r.id)) {
      seen.add(r.id);
      uniqueRows.push(r);
    }
  }

  return uniqueRows.filter((r) => {
    try {
      const evts = JSON.parse(r.events || '[]');
      return Array.isArray(evts) && evts.includes(event);
    } catch (_) {
      return false;
    }
  });
}

/**
 * Insert delivery rows for already-resolved targets. Caller MUST hold a
 * transaction when atomicity with other writes is required (see
 * enqueueEvent / recordPayment). The delivery id IS the idempotency key:
 * it is generated once here, embedded into payload.id, sent as
 * X-UnoAuth-Delivery, and reused unchanged on every retry so receivers can
 * deduplicate safely (AT-LEAST-ONCE, never exactly-once).
 */
function insertDeliveriesForTargets(targets, event, data, ts) {
  const insert = db.prepare(`
    INSERT INTO webhook_deliveries (id, webhook_id, event, payload, status, attempt_count, next_retry_at, last_status_code, last_error, response_body_preview, created_at, updated_at, delivered_at)
    VALUES (?, ?, ?, ?, 'pending', 0, ?, NULL, NULL, NULL, ?, ?, NULL)
  `);
  const ids = [];
  for (const wh of targets) {
    const deliveryId = newDeliveryId();
    const payload = buildPayload(event, data, deliveryId);
    insert.run(deliveryId, wh.id, event, JSON.stringify(payload), ts, ts, ts);
    ids.push(deliveryId);
  }
  return ids;
}

/**
 * Enqueue one delivery per matching webhook. Synchronous DB writes only.
 * The whole fan-out is ONE transaction: a crash mid-loop cannot leave a
 * partial set of deliveries (atomic creation of event + deliveries).
 * Returns the created delivery ids.
 */
function enqueueEvent(event, data, scope = {}) {
  const targets = findTargets(event, scope);
  if (targets.length === 0) return [];
  const ts = nowIso();
  const ids = withTransaction(() => insertDeliveriesForTargets(targets, event, data, ts));
  if (ids.length > 0) kickWorker();
  return ids;
}

/**
 * Direct enqueue for a specific webhook (used for test deliveries and targeted pings).
 * Bypasses event filters and enabled flags so operators can test webhooks in any state.
 */
function enqueueDeliveryForWebhook(webhookOrId, event, data) {
  let wh = typeof webhookOrId === 'object' && webhookOrId !== null ? webhookOrId : null;
  if (!wh) {
    wh = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(webhookOrId);
  }
  if (!wh) return null;
  const deliveryId = newDeliveryId();
  const payload = buildPayload(event, data, deliveryId);
  const ts = nowIso();
  db.prepare(`
    INSERT INTO webhook_deliveries (id, webhook_id, event, payload, status, attempt_count, next_retry_at, last_status_code, last_error, response_body_preview, created_at, updated_at, delivered_at)
    VALUES (?, ?, ?, ?, 'pending', 0, ?, NULL, NULL, NULL, ?, ?, NULL)
  `).run(deliveryId, wh.id, event, JSON.stringify(payload), ts, ts, ts);
  kickWorker();
  return deliveryId;
}

/** Emit without ever throwing or blocking the caller. */
function emitWebhookEvent(event, data, scope = {}) {
  try {
    return enqueueEvent(event, data, scope);
  } catch (e) {
    // Never break the main request path because of webhooks.
    try {
      sqlOps.incrementTelemetry('webhook_failures');
    } catch (_) { /* ignore */ }
    return [];
  }
}

function kickWorker() {
  if (shuttingDown) return;
  // Overlapping runs are safe: claimDelivery() is the atomic arbiter, so a
  // kick while a sweep is in flight simply finds nothing to claim.
  setImmediate(() => {
    processDueDeliveries().catch(() => {});
  });
}

function sanitizeLog(str) {
  if (typeof str !== 'string') return '';
  // Strip control characters (including \r and \n) to prevent log injection
  return str.replace(/[\r\n\x00-\x1f\x7f-\x9f]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Atomic claim: pending/retrying (and due) -> processing.
 * Exactly one worker wins the race; losers get `false` and must skip.
 * The winner records the id in ownedClaims so graceful shutdown and crash
 * recovery can distinguish "claimed by this process" from stale rows.
 */
function claimDelivery(id) {
  const ts = nowIso();
  const res = db.prepare(`
    UPDATE webhook_deliveries
    SET status = 'processing', updated_at = ?
    WHERE id = ? AND status IN ('pending', 'retrying') AND (next_retry_at IS NULL OR next_retry_at <= ?)
  `).run(ts, id, ts);
  if (res.changes > 0) {
    ownedClaims.add(id);
    return true;
  }
  return false;
}

function getDueDeliveries(limit = 20) {
  return db.prepare(`
    SELECT * FROM webhook_deliveries
    WHERE status IN ('pending', 'retrying') AND (next_retry_at IS NULL OR next_retry_at <= ?)
    ORDER BY created_at ASC LIMIT ?
  `).all(nowIso(), limit);
}

function countStuckProcessing(stuckAfterMs = STUCK_PROCESSING_MS) {
  const cutoff = new Date(Date.now() - stuckAfterMs).toISOString();
  const row = db.prepare(`
    SELECT COUNT(*) AS c FROM webhook_deliveries
    WHERE status IN ('processing', 'in_progress') AND updated_at <= ?
  `).get(cutoff);
  return row ? row.c : 0;
}

/**
 * Recovery after restart/crash: requeue stale `processing` rows.
 * - attempt_count === 0 -> 'pending' (never actually attempted)
 * - attempt_count > 0   -> 'retrying' with next_retry_at = now (immediate)
 * Legacy 'in_progress' rows are treated identically.
 * Returns the number of requeued deliveries.
 */
function recoverStuckDeliveries(stuckAfterMs = STUCK_PROCESSING_MS) {
  const cutoff = new Date(Date.now() - stuckAfterMs).toISOString();
  const ts = nowIso();
  // Normalize legacy status first so the state machine stays canonical.
  try {
    db.prepare(`UPDATE webhook_deliveries SET status = 'processing', updated_at = ? WHERE status = 'in_progress'`).run(ts);
  } catch (_) { /* ignore */ }
  try {
    db.prepare(`UPDATE webhook_deliveries SET status = 'delivered', updated_at = ? WHERE status = 'success'`).run(ts);
  } catch (_) { /* ignore */ }
  const resRetry = db.prepare(`
    UPDATE webhook_deliveries
    SET status = 'retrying', next_retry_at = ?, updated_at = ?
    WHERE status = 'processing' AND updated_at <= ? AND attempt_count > 0
  `).run(ts, ts, cutoff);
  const resPending = db.prepare(`
    UPDATE webhook_deliveries
    SET status = 'pending', next_retry_at = ?, updated_at = ?
    WHERE status = 'processing' AND updated_at <= ? AND (attempt_count IS NULL OR attempt_count <= 0)
  `).run(ts, ts, cutoff);
  const n = (resRetry.changes || 0) + (resPending.changes || 0);
  if (n > 0) kickWorker();
  return n;
}

/**
 * Requeue rows claimed by THIS process (graceful-shutdown path). Unlike
 * recoverStuckDeliveries() this does not wait for STUCK_PROCESSING_MS:
 * owned `processing` rows are known to have no live worker after shutdown.
 */
function requeueOwnedProcessing() {
  const ts = nowIso();
  let n = 0;
  for (const id of [...ownedClaims]) {
    try {
      const row = db.prepare('SELECT status, attempt_count FROM webhook_deliveries WHERE id = ?').get(id);
      if (!row || (row.status !== 'processing' && row.status !== 'in_progress')) {
        ownedClaims.delete(id);
        continue;
      }
      const to = (row.attempt_count || 0) > 0 ? 'retrying' : 'pending';
      db.prepare(`UPDATE webhook_deliveries SET status = ?, next_retry_at = ?, updated_at = ? WHERE id = ? AND status IN ('processing', 'in_progress')`)
        .run(to, ts, ts, id);
      n += 1;
    } catch (_) { /* ignore */ }
    ownedClaims.delete(id);
  }
  return n;
}

async function postDelivery(url, rawBody, headers) {
  const run = transport
    ? transport(url, rawBody, headers, { timeoutMs: DELIVERY_TIMEOUT_MS })
    : safePostJson(url, rawBody, headers, { timeoutMs: DELIVERY_TIMEOUT_MS });
  // Delivery timeout is a hard ceiling even for injected transports (tests
  // may simulate hangs). safePostJson enforces its own timeout; this race
  // guarantees the worker can never hang forever on one delivery.
  const timeout = new Promise((resolve) => {
    setTimeout(() => {
      resolve({ ok: false, statusCode: 0, error: `webhook delivery timeout after ${DELIVERY_TIMEOUT_MS}ms` });
    }, DELIVERY_TIMEOUT_MS + 2000).unref?.();
  });
  return Promise.race([Promise.resolve(run), timeout]);
}

async function attemptDelivery(delivery) {
  // Caller must have claimed the row (status === 'processing'). Rows that
  // are already terminal are never touched — AT-LEAST-ONCE without
  // double-delivery from a stale worker.
  if (isTerminalStatus(delivery.status) && normalizeStatus(delivery.status) !== 'retrying') {
    if (['delivered', 'success', 'failed', 'cancelled'].includes(delivery.status)) {
      return `skipped-terminal-${normalizeStatus(delivery.status)}`;
    }
  }
  if (inFlight.has(delivery.id)) return 'skipped-duplicate'; // replay/dup guard
  inFlight.add(delivery.id);
  try {
    const wh = getWebhookRowForDelivery(delivery.webhook_id);
    if (!wh) {
      transitionDelivery(delivery.id, 'failed', {
        from: ['processing', 'pending', 'retrying'],
        patch: { last_error: 'webhook deleted', last_status_code: null },
      });
      return 'failed-webhook-gone';
    }
    if (wh.enabled !== 1) {
      // Disabled webhooks must not receive traffic (spec: disabled webhook test).
      transitionDelivery(delivery.id, 'cancelled', {
        from: ['processing', 'pending', 'retrying'],
        patch: { last_error: 'webhook disabled' },
      });
      return 'cancelled-disabled';
    }
    let subscribed = false;
    try {
      subscribed = JSON.parse(wh.events || '[]').includes(delivery.event);
    } catch (_) { subscribed = false; }
    if (!subscribed) {
      transitionDelivery(delivery.id, 'cancelled', {
        from: ['processing', 'pending', 'retrying'],
        patch: { last_error: 'event unsubscribed' },
      });
      return 'cancelled-unsubscribed';
    }

    let secret;
    try {
      secret = decryptSecret(wh.secret_enc);
    } catch (e) {
      transitionDelivery(delivery.id, 'failed', {
        from: ['processing', 'pending', 'retrying'],
        patch: { last_error: 'secret decrypt failed' },
      });
      return 'failed-secret';
    }

    const payloadObj = JSON.parse(delivery.payload);
    // Idempotency: payload.id and X-UnoAuth-Delivery are the SAME stable
    // delivery id on every retry — receivers deduplicate on it.
    let rawBody;
    if (isDiscordWebhookUrl(wh.url)) {
      rawBody = JSON.stringify(formatDiscordPayload(delivery.event, payloadObj, delivery.id));
    } else {
      rawBody = JSON.stringify(payloadObj);
    }
    const timestamp = Math.floor(Date.now() / 1000).toString();
    const signature = signPayload(secret, timestamp, rawBody);
    const headers = {
      'User-Agent': 'UnoAuth-Webhooks/1.0 (+https://unoauth.su)',
      'X-UnoAuth-Event': delivery.event,
      'X-UnoAuth-Delivery': delivery.id,
      'X-UnoAuth-Signature': signature,
      'X-UnoAuth-Timestamp': timestamp,
    };

    // eslint-disable-next-line no-await-in-loop
    const result = await postDelivery(wh.url, rawBody, headers);
    const attempt = (delivery.attempt_count || 0) + 1;

    if (result && result.ok) {
      const cleanPreview = sanitizeLog(result.bodyPreview || '').slice(0, 500);
      const ts = nowIso();
      // Atomic processing -> delivered. If another worker already moved the
      // row (lost race), changes === 0 and we report the conflict instead of
      // double-counting the delivery as success twice.
      const moved = transitionDelivery(delivery.id, 'delivered', {
        from: ['processing'],
        patch: {
          attempt_count: attempt,
          last_status_code: result.statusCode,
          last_error: null,
          response_body_preview: cleanPreview,
          delivered_at: ts,
          next_retry_at: null,
        },
      });
      if (!moved) return 'conflict-already-handled';
      db.prepare('UPDATE webhooks SET last_delivery_at = ?, last_success_at = ?, updated_at = ? WHERE id = ?')
        .run(ts, ts, ts, wh.id);
      return 'delivered';
    }

    // Failed: schedule retry or exhaust (permanent failure).
    const statusCode = result && typeof result.statusCode === 'number' ? result.statusCode : 0;
    const errText = sanitizeLog((result && result.error) || `unexpected status ${statusCode}`).slice(0, 500);
    const preview = sanitizeLog((result && result.bodyPreview) || '').slice(0, 500);
    if (attempt >= MAX_ATTEMPTS) {
      transitionDelivery(delivery.id, 'failed', {
        from: ['processing'],
        patch: {
          attempt_count: attempt,
          last_status_code: statusCode,
          last_error: `exhausted after ${attempt} attempts: ${errText}`,
          response_body_preview: preview,
          next_retry_at: null,
        },
      });
    } else {
      transitionDelivery(delivery.id, 'retrying', {
        from: ['processing'],
        patch: {
          attempt_count: attempt,
          last_status_code: statusCode,
          last_error: errText,
          response_body_preview: preview,
          next_retry_at: nextRetryAt(attempt),
        },
      });
    }
    db.prepare('UPDATE webhooks SET last_delivery_at = ?, failure_count = failure_count + 1, updated_at = ? WHERE id = ?')
      .run(nowIso(), nowIso(), wh.id);
    try {
      sqlOps.incrementTelemetry('webhook_failures');
    } catch (_) { /* ignore */ }
    return attempt >= MAX_ATTEMPTS ? 'failed-exhausted' : 'retrying';
  } finally {
    inFlight.delete(delivery.id);
    // Keep ownedClaims entry until shutdown/recovery decides; a finished
    // delivery no longer has status='processing' so requeue is a no-op.
  }
}

/**
 * Process due deliveries. CONCURRENCY-SAFE: multiple overlapping invocations
 * (two workers, kick + interval, tests) may run at once — claimDelivery()
 * is the atomic arbiter and exactly one worker wins each row.
 */
async function processDueDeliveries(limit = 20) {
  if (shuttingDown) return [];
  activeWorkers += 1;
  const outcomes = [];
  try {
    const due = getDueDeliveries(limit);
    for (const d of due) {
      if (shuttingDown) break;
      if (inFlight.has(d.id)) continue;
      // Atomic CAS claim: only one worker/thread gets to process this delivery
      const claimed = claimDelivery(d.id);
      if (!claimed) continue;

      const fresh = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(d.id);
      if (!fresh) continue;
      if (normalizeStatus(fresh.status) !== 'processing') continue;

      // eslint-disable-next-line no-await-in-loop
      const outcome = await attemptDelivery(fresh);
      outcomes.push({ id: d.id, outcome });
    }
  } finally {
    activeWorkers -= 1;
  }
  return outcomes;
}

function retryDelivery(deliveryId, userId, role) {
  const delivery = db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId);
  if (!delivery) {
    const err = new Error('Delivery not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const wh = getWebhookRowForDelivery(delivery.webhook_id);
  if (!canAccess(wh, userId, role)) {
    const err = new Error('Delivery not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const st = normalizeStatus(delivery.status);
  if (st === 'processing' || delivery.status === 'in_progress') {
    const err = new Error('Delivery is currently in progress');
    err.code = 'CONFLICT';
    throw err;
  }
  const ts = nowIso();
  // Manual operator retry from any non-processing state (delivered / failed /
  // retrying / cancelled / pending). Guard excludes processing so an active
  // POST can never be stolen mid-flight.
  const res = db.prepare(`
    UPDATE webhook_deliveries
    SET status = 'pending', attempt_count = 0, next_retry_at = ?, updated_at = ?, last_error = NULL
    WHERE id = ? AND status != 'processing' AND status != 'in_progress'
  `).run(ts, ts, deliveryId);
  if (res.changes === 0) {
    const err = new Error('Delivery is currently in progress');
    err.code = 'CONFLICT';
    throw err;
  }
  kickWorker();
  return toPublicDelivery(db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId));
}

function startWorker() {
  if (workerTimer) return workerTimer;
  shuttingDown = false;
  // Crash/restart recovery FIRST: pending/retrying rows are already durable,
  // but stale `processing` rows from a killed process must be requeued before
  // the first sweep, otherwise they sit stuck until the next periodic sweep.
  try {
    recoverStuckDeliveries();
  } catch (_) { /* never break boot */ }
  workerTimer = setInterval(() => {
    try {
      // Opportunistic stuck sweep (cheap COUNT-gated inside recovery).
      if (countStuckProcessing() > 0) recoverStuckDeliveries();
    } catch (_) { /* ignore */ }
    processDueDeliveries().catch(() => {});
  }, WORKER_INTERVAL_MS);
  if (workerTimer.unref) workerTimer.unref();
  stuckSweepTimer = setInterval(() => {
    try {
      recoverStuckDeliveries();
    } catch (_) { /* ignore */ }
  }, STUCK_SWEEP_INTERVAL_MS);
  if (stuckSweepTimer.unref) stuckSweepTimer.unref();
  // Initial sweep shortly after boot.
  setTimeout(() => {
    processDueDeliveries().catch(() => {});
  }, 2000).unref?.();
  return workerTimer;
}

/**
 * Stop the background timers only (pause the scheduler). Manual
 * processDueDeliveries()/attemptDelivery() calls keep working — same as the
 * historic behaviour. Used by tests and by shutdownWorker() before draining.
 */
function stopWorker() {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
  if (stuckSweepTimer) {
    clearInterval(stuckSweepTimer);
    stuckSweepTimer = null;
  }
}

/**
 * Graceful shutdown: stop timers, wait for in-flight attempts to settle
 * (bounded by timeoutMs), then requeue any still-`processing` rows owned by
 * this process so a restart picks them up immediately instead of waiting
 * for STUCK_PROCESSING_MS. Never loses events: rows stay durable in SQLite.
 */
async function shutdownWorker(timeoutMs = 10000) {
  stopWorker();
  // Drain phase: no NEW work is claimed while in-flight POSTs settle.
  shuttingDown = true;
  const deadline = Date.now() + timeoutMs;
  while ((activeWorkers > 0 || inFlight.size > 0) && Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise((r) => setTimeout(r, 50));
  }
  try {
    requeueOwnedProcessing();
  } catch (_) { /* ignore */ }
  shuttingDown = false;
  return { activeWorkers, inFlight: inFlight.size };
}

function isWorkerShuttingDown() {
  return shuttingDown;
}

// ---------------------------------------------------------------------------
// Runtime patching of existing sqlOps flows (additive — no existing logic edited)
// ---------------------------------------------------------------------------

let patched = false;

function ownerScopeForApp(appId, creatorId = null) {
  const scope = appId ? { appId } : {};
  if (creatorId) scope.creatorId = creatorId;
  if (!appId) return scope;
  try {
    const app = db.prepare('SELECT id, owner_id FROM applications WHERE id = ?').get(appId);
    if (app && app.owner_id) scope.ownerId = app.owner_id;
    return scope;
  } catch (_) {
    return scope;
  }
}

function safeEmit(event, data, scope) {
  try {
    emitWebhookEvent(event, data, scope);
  } catch (_) { /* never break main flow */ }
}

function patchExistingFlows() {
  if (patched) return;
  patched = true;

  const wrap = (name, { before = null, after = null } = {}) => {
    const orig = sqlOps[name];
    if (typeof orig !== 'function') return;
    sqlOps[name] = function (...args) {
      let ctx = null;
      if (before) {
        try {
          ctx = before(args);
        } catch (_) {
          ctx = null;
        }
      }
      let result;
      let threw = null;
      try {
        result = orig.apply(this, args);
      } catch (e) {
        threw = e;
        // license.expired is signalled via thrown errors in activate/verify flows.
        try {
          if (after) after(null, args, e, ctx);
        } catch (_) { /* ignore */ }
        throw e;
      }
      try {
        if (after) after(result, args, null, ctx);
      } catch (_) { /* ignore */ }
      return result;
    };
  };

  // user.created — register + admin create.
  // Own scope (usually empty — account just created) + platform scope (admins).
  wrap('createUser', {
    after: (user) => {
      if (user && user.id) {
        safeEmit('user.created', { ...user }, { ownerId: user.id });
        safeEmit('user.created', { ...user }, { platform: true });
      }
    },
  });

  // session.created — any session issuance
  wrap('createSession', {
    after: (token, args) => {
      try {
        const userId = args && args[0];
        if (token && userId) {
          safeEmit('session.created', { user_id: userId, created_at: nowIso() }, { ownerId: userId });
        }
      } catch (_) { /* ignore */ }
    },
  });

  // session.revoked — capture owner BEFORE the row is gone (post-delete lookup
  // would lose tenant scope and leak across owners).
  // (The logout route emits user.logout explicitly with full context.)
  wrap('deleteSession', {
    before: (args) => {
      try {
        const token = args && args[0];
        if (!token) return null;
        return db.prepare('SELECT user_id FROM sessions WHERE token = ?').get(token) || null;
      } catch (_) {
        return null;
      }
    },
    after: (_res, args, _err, ctx) => {
      try {
        const token = args && args[0];
        if (token && ctx && ctx.user_id) {
          safeEmit(
            'session.revoked',
            { token_prefix: String(token).slice(0, 8), user_id: ctx.user_id },
            { ownerId: ctx.user_id }
          );
        }
      } catch (_) { /* ignore */ }
    },
  });

  // user.login — successful password authentication
  wrap('authenticateUser', {
    after: (user) => {
      if (user && user.id) safeEmit('user.login', { ...user }, { ownerId: user.id });
    },
  });

  // user.updated — profile + admin updates
  wrap('updateUserProfile', {
    after: (updated) => {
      if (updated && updated.id) safeEmit('user.updated', { ...updated }, { ownerId: updated.id });
    },
  });
  wrap('updateUserByAdmin', {
    after: (updated) => {
      if (updated && updated.id) safeEmit('user.updated', { ...updated }, { ownerId: updated.id });
    },
  });

  // user.deleted — platform scope only: the owner's own webhooks are removed
  // by FK cascade together with the user, so delivery to them is impossible;
  // admins are the meaningful recipients (CRM/audit cleanup).
  wrap('deleteUser', {
    after: (_res, args) => {
      const id = args && args[0];
      if (id) safeEmit('user.deleted', { id }, { platform: true });
    },
  });

  // license.created
  wrap('createLicense', {
    after: (created, args) => {
      const lic = created && (created.license || created);
      const creatorUserId = args && args[0] && (args[0].userId || args[0].user_id);
      if (lic && lic.id) safeEmit('license.created', { ...lic }, ownerScopeForApp(lic.app_id, creatorUserId));
    },
  });

  // license.created — bulk creation
  wrap('createBulkLicenses', {
    after: (result, args) => {
      const creatorUserId = args && args[0] && (args[0].userId || args[0].user_id);
      const appId = args && args[0] && (args[0].appId || args[0].app_id);
      const lics = result && (result.licenses || []);
      const scope = ownerScopeForApp(appId, creatorUserId);
      const limit = Math.min(lics.length, 50);
      for (let i = 0; i < limit; i++) {
        const lic = lics[i];
        if (lic && (lic.id || lic.key)) {
          safeEmit('license.created', { ...lic, app_id: appId }, scope);
        }
      }
    },
  });

  // license.updated — extension
  wrap('extendLicense', {
    after: (extended, args) => {
      const lic = extended && (extended.license || extended);
      const actorUserId = args && (args[2] || (args[0] && args[0].userId));
      if (lic && lic.id) safeEmit('license.updated', { ...lic }, ownerScopeForApp(lic.app_id, actorUserId));
    },
  });

  // license.revoked
  wrap('revokeLicense', {
    after: (revoked, args) => {
      const lic = revoked && (revoked.license || revoked);
      const actorUserId = args && (args[1] || (args[0] && args[0].userId));
      if (lic && lic.id) safeEmit('license.revoked', { ...lic }, ownerScopeForApp(lic.app_id, actorUserId));
    },
  });

  const emitExpired = (key) => {
    try {
      let lic = null;
      if (key) {
        lic = db.prepare('SELECT * FROM licenses WHERE key = ? OR id = ?').get(key, key);
      }
      if (lic) safeEmit('license.expired', { ...lic }, ownerScopeForApp(lic.app_id));
    } catch (_) { /* ignore */ }
  };

  // license.expired — activate/verify throw with expiry wording after marking expired.
  const expiredRe = /expired|overdue|expir/i;
  wrap('activateLicense', {
    after: (_res, args, err) => {
      if (err && expiredRe.test(err.message || '')) emitExpired(args && args[0] && args[0].key);
    },
  });
  wrap('verifyLicense', {
    after: (_res, args, err) => {
      if (err && expiredRe.test(err.message || '')) emitExpired(args && args[0] && args[0].key);
    },
  });
}

// --- order.* helpers (payments table IS the order entity; no fake tables) ---

function recordPayment({ customerId = null, customerName, amount, currency = 'USD', status = 'pending', paymentMethod = null, plan = null, ownerId = null }) {
  if (!customerName) throw new Error('customerName required');
  if (!(amount >= 0)) throw new Error('amount must be >= 0');
  const id = `pay-${crypto.randomBytes(6).toString('hex')}`;
  const date = nowIso();
  // Atomic: payment row + all webhook deliveries commit together. A crash
  // cannot create a payment without its order.* deliveries or vice versa.
  const payment = withTransaction(() => {
    db.prepare(`
      INSERT INTO payments (id, customer_id, customer_name, amount, currency, status, payment_method, plan, date, invoice_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)
    `).run(id, customerId, customerName, amount, currency, status, paymentMethod, plan, date);
    const row = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
    const scope = ownerId ? { ownerId } : {};
    insertDeliveriesForTargets(findTargets('order.created', scope), 'order.created', { ...row }, nowIso());
    if (status === 'completed' || status === 'succeeded' || status === 'paid') {
      insertDeliveriesForTargets(findTargets('order.paid', scope), 'order.paid', { ...row }, nowIso());
    }
    if (status === 'refunded') {
      insertDeliveriesForTargets(findTargets('order.refunded', scope), 'order.refunded', { ...row }, nowIso());
    }
    return row;
  });
  kickWorker();
  return payment;
}

function updatePaymentStatus(id, status, ownerId = null) {
  const scope = ownerId ? { ownerId } : {};
  // Atomic: status update + deliveries commit together.
  const payment = withTransaction(() => {
    const cur = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
    if (!cur) throw new Error('Payment not found');
    db.prepare('UPDATE payments SET status = ? WHERE id = ?').run(status, id);
    const row = db.prepare('SELECT * FROM payments WHERE id = ?').get(id);
    if (status === 'completed' || status === 'succeeded' || status === 'paid') {
      insertDeliveriesForTargets(findTargets('order.paid', scope), 'order.paid', { ...row }, nowIso());
    } else if (status === 'refunded') {
      insertDeliveriesForTargets(findTargets('order.refunded', scope), 'order.refunded', { ...row }, nowIso());
    }
    return row;
  });
  kickWorker();
  return payment;
}

module.exports = {
  RETRY_DELAYS_SEC,
  MAX_ATTEMPTS,
  WORKER_INTERVAL_MS,
  DELIVERY_TIMEOUT_MS,
  STUCK_PROCESSING_MS,
  DELIVERY_STATES,
  TERMINAL_STATES,
  DELIVERY_TRANSITIONS,
  enqueueEvent,
  enqueueDeliveryForWebhook,
  emitWebhookEvent,
  processDueDeliveries,
  getDueDeliveries,
  attemptDelivery,
  claimDelivery,
  retryDelivery,
  transitionDelivery,
  normalizeStatus,
  isTerminalStatus,
  recoverStuckDeliveries,
  countStuckProcessing,
  requeueOwnedProcessing,
  sanitizeLog,
  startWorker,
  stopWorker,
  shutdownWorker,
  isWorkerShuttingDown,
  kickWorker,
  patchExistingFlows,
  findTargets,
  nextRetryAt,
  newDeliveryId,
  recordPayment,
  updatePaymentStatus,
  setTransport,
  _inFlight: inFlight,
  _ownedClaims: ownedClaims,
};
