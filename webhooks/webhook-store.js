'use strict';
/**
 * UnoAuth Webhooks — persistent store (SQLite) with strict owner isolation.
 *
 * Every read/mutation is scoped: admin sees all, developers see only their own
 * rows (owner_id). Foreign IDs resolve to "not found" (404) — no existence leak,
 * no IDOR.
 */

const crypto = require('node:crypto');
const { db, sqlOps } = require('../db.js');
const { normalizeEvents } = require('./webhook-events.js');
const { generateWebhookSecret, secretHint, encryptSecret } = require('./webhook-crypto.js');
const { prevalidateUrl, resolveAndValidate } = require('./webhook-ssrf.js');

function nowIso() {
  return new Date().toISOString();
}

function newId(prefix) {
  return `${prefix}-${crypto.randomBytes(8).toString('hex')}`;
}

function parseEvents(row) {
  try {
    const v = JSON.parse(row.events || '[]');
    return Array.isArray(v) ? v : [];
  } catch (_) {
    return [];
  }
}

/** Public shape: never includes secret material, only a hint. */
function toPublic(row) {
  if (!row) return null;
  return {
    id: row.id,
    owner_id: row.owner_id,
    app_id: row.app_id || null,
    url: row.url,
    secret_hint: row.secret_hint,
    enabled: row.enabled === 1,
    events: parseEvents(row),
    created_at: row.created_at,
    updated_at: row.updated_at,
    last_delivery_at: row.last_delivery_at || null,
    last_success_at: row.last_success_at || null,
    failure_count: row.failure_count || 0,
  };
}

function canAccess(row, userId, role) {
  if (!row) return false;
  if (role === 'admin') return true;
  return row.owner_id === userId;
}

function getRowById(id) {
  if (!id || typeof id !== 'string') return null;
  return db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id) || null;
}

function assertAppAccess(appId, userId, role) {
  if (!appId) return;
  // Reuses the same ownership rules as the rest of the API (owner/reseller/admin).
  const app = sqlOps.getApplicationById
    ? sqlOps.getApplicationById(appId, role === 'admin' ? null : userId, role)
    : db.prepare('SELECT * FROM applications WHERE id = ?').get(appId);
  if (!app) {
    const err = new Error('Application not found or access denied');
    err.code = 'APP_NOT_FOUND';
    throw err;
  }
}

async function validateUrlForStore(url) {
  if (!url || typeof url !== 'string') {
    const err = new Error('webhook url is required');
    err.code = 'INVALID_URL';
    throw err;
  }
  const trimmed = url.trim();
  let parsed;
  try {
    parsed = prevalidateUrl(trimmed);
  } catch (e) {
    const err = new Error(e.message || 'invalid webhook url');
    err.code = 'INVALID_URL';
    throw err;
  }
  // DNS-level check at write time: fail fast on private/internal destinations.
  try {
    await resolveAndValidate(parsed);
  } catch (e) {
    const err = new Error(e.message || 'webhook url destination blocked');
    err.code = 'URL_BLOCKED';
    throw err;
  }
  return parsed.toString();
}

async function createWebhook({ ownerId, ownerRole = 'developer', url, events, appId = null, enabled = true }) {
  if (!ownerId) throw new Error('ownerId required');
  const cleanUrl = await validateUrlForStore(url);
  const cleanEvents = normalizeEvents(events);
  if (appId) assertAppAccess(appId, ownerId, ownerRole);
  const secret = generateWebhookSecret();
  const id = newId('wh');
  const ts = nowIso();
  db.prepare(`
    INSERT INTO webhooks (id, owner_id, app_id, url, secret_enc, secret_hint, enabled, events, created_at, updated_at, last_delivery_at, last_success_at, failure_count)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 0)
  `).run(id, ownerId, appId || null, cleanUrl, encryptSecret(secret), secretHint(secret), enabled ? 1 : 0, JSON.stringify(cleanEvents), ts, ts);
  return { webhook: toPublic(getRowById(id)), secret };
}

function listWebhooks(userId, role) {
  let rows;
  if (role === 'admin') {
    rows = db.prepare('SELECT * FROM webhooks ORDER BY created_at DESC').all();
  } else {
    rows = db.prepare('SELECT * FROM webhooks WHERE owner_id = ? ORDER BY created_at DESC').all(userId);
  }
  return rows.map(toPublic);
}

function getWebhook(id, userId, role) {
  const row = getRowById(id);
  if (!canAccess(row, userId, role)) return null;
  return toPublic(row);
}

/** Internal: raw row for the delivery worker (includes secret_enc). */
function getWebhookRowForDelivery(id) {
  return getRowById(id);
}

async function updateWebhook(id, userId, role, patch = {}) {
  const row = getRowById(id);
  if (!canAccess(row, userId, role)) {
    const err = new Error('Webhook not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const next = {
    url: row.url,
    events: parseEvents(row),
    app_id: row.app_id,
    enabled: row.enabled,
  };
  if (patch.url !== undefined) next.url = await validateUrlForStore(patch.url);
  if (patch.events !== undefined) next.events = normalizeEvents(patch.events);
  if (patch.app_id !== undefined) {
    if (patch.app_id) assertAppAccess(patch.app_id, row.owner_id, role);
    next.app_id = patch.app_id || null;
  }
  if (patch.enabled !== undefined) next.enabled = patch.enabled ? 1 : 0;
  db.prepare('UPDATE webhooks SET url = ?, events = ?, app_id = ?, enabled = ?, updated_at = ? WHERE id = ?')
    .run(next.url, JSON.stringify(next.events), next.app_id, next.enabled, nowIso(), id);
  return toPublic(getRowById(id));
}

function deleteWebhook(id, userId, role) {
  const row = getRowById(id);
  if (!canAccess(row, userId, role)) {
    const err = new Error('Webhook not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  db.prepare('DELETE FROM webhook_deliveries WHERE webhook_id = ?').run(id);
  db.prepare('DELETE FROM webhooks WHERE id = ?').run(id);
  return { success: true, id };
}

function setWebhookEnabled(id, userId, role, enabled) {
  return updateWebhook(id, userId, role, { enabled: !!enabled });
}

async function rotateWebhookSecret(id, userId, role) {
  const row = getRowById(id);
  if (!canAccess(row, userId, role)) {
    const err = new Error('Webhook not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  // Old secret is replaced atomically; it stops working immediately.
  const secret = generateWebhookSecret();
  db.prepare('UPDATE webhooks SET secret_enc = ?, secret_hint = ?, updated_at = ? WHERE id = ?')
    .run(encryptSecret(secret), secretHint(secret), nowIso(), id);
  return { webhook: toPublic(getRowById(id)), secret };
}

// ---------------------------------------------------------------------------
// Deliveries
// ---------------------------------------------------------------------------

function toPublicDelivery(row) {
  if (!row) return null;
  let payload = null;
  try {
    payload = JSON.parse(row.payload);
  } catch (_) {
    payload = null;
  }
  // Normalize legacy statuses for API consumers (DB migration covers stored
  // rows; this covers in-flight rows written before the migration ran).
  const status = row.status === 'success' ? 'delivered' : row.status === 'in_progress' ? 'processing' : row.status;
  return {
    id: row.id,
    webhook_id: row.webhook_id,
    event: row.event,
    status,
    attempt_count: row.attempt_count,
    next_retry_at: row.next_retry_at || null,
    last_status_code: row.last_status_code === null || row.last_status_code === undefined ? null : row.last_status_code,
    last_error: row.last_error || null,
    response_preview: row.response_body_preview || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
    delivered_at: row.delivered_at || null,
    payload,
  };
}

function listDeliveries(webhookId, userId, role, limit = 50) {
  const row = getRowById(webhookId);
  if (!canAccess(row, userId, role)) {
    const err = new Error('Webhook not found');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const n = Math.min(Math.max(parseInt(limit, 10) || 50, 1), 200);
  return db.prepare('SELECT * FROM webhook_deliveries WHERE webhook_id = ? ORDER BY created_at DESC LIMIT ?')
    .all(webhookId, n)
    .map(toPublicDelivery);
}

function getDeliveryById(deliveryId) {
  return db.prepare('SELECT * FROM webhook_deliveries WHERE id = ?').get(deliveryId) || null;
}

/** Owner-scoped single delivery read (IDOR-safe: foreign ids look missing). */
function getDelivery(deliveryId, userId, role) {
  const del = getDeliveryById(deliveryId);
  if (!del) return null;
  const parent = getRowById(del.webhook_id);
  if (!canAccess(parent, userId, role)) return null;
  return toPublicDelivery(del);
}

function getDelivery(deliveryId, userId, role) {
  const delivery = getDeliveryById(deliveryId);
  if (!delivery) return null;
  const webhook = getRowById(delivery.webhook_id);
  if (!canAccess(webhook, userId, role)) return null;
  return toPublicDelivery(delivery);
}

module.exports = {
  toPublic,
  toPublicDelivery,
  canAccess,
  getRowById,
  createWebhook,
  listWebhooks,
  getWebhook,
  getWebhookRowForDelivery,
  updateWebhook,
  deleteWebhook,
  setWebhookEnabled,
  rotateWebhookSecret,
  listDeliveries,
  getDeliveryById,
  getDelivery,
  validateUrlForStore,
};
