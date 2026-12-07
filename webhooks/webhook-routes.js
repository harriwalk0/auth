'use strict';
/**
 * UnoAuth Webhooks — HTTP route handlers (mounted from server.js).
 *
 * All handlers enforce owner isolation: non-admin callers only ever see or
 * mutate their own webhooks. Foreign IDs answer 404 (no existence oracle).
 * Secrets are returned ONLY in create / rotate responses, never on reads.
 */

const { ALLOWED_EVENTS } = require('./webhook-events.js');
const store = require('./webhook-store.js');
const { rateLimiter } = require('../rate-limiter.js');

function mapStoreError(res, sendJson, err) {
  const code = err && err.code;
  if (code === 'NOT_FOUND' || code === 'APP_NOT_FOUND') {
    return sendJson(res, 404, { error: 'Webhook not found' });
  }
  if (code === 'INVALID_URL' || code === 'URL_BLOCKED') {
    return sendJson(res, 400, { error: err.message || 'Invalid webhook URL' });
  }
  if (code === 'CONFLICT') {
    return sendJson(res, 409, { error: err.message || 'Conflict' });
  }
  if (err && /event/i.test(err.message || '')) {
    return sendJson(res, 400, { error: err.message });
  }
  return sendJson(res, 400, { error: (err && err.message) || 'Bad request' });
}

function matchId(pathname, suffix = '') {
  // Matches /api/webhooks/:id[/suffix], id without slashes.
  const m = pathname.match(/^\/api\/webhooks\/([^\/]+)(?:\/(.+))?$/);
  if (!m) return null;
  if (suffix) {
    if (m[2] !== suffix) return null;
  } else if (m[2]) {
    return null;
  }
  return decodeURIComponent(m[1]);
}

/**
 * @param {object} ctx - { req, res, method, pathname, query, parseBody, sendJson, requireAuth }
 * @returns {Promise<boolean>} true when the request was handled.
 */
async function handleWebhookRoutes(ctx) {
  const { req, res, method, pathname, query, parseBody, sendJson, requireAuth, getPlanLimits } = ctx;

  const enforcePlan = (user) => {
    if (!getPlanLimits || !user) return true;
    const limits = getPlanLimits(user.plan, user.role);
    if (!limits || !limits.features || !limits.features.webhooks) {
      sendJson(res, 403, { error: `The "Webhooks" section is unavailable on the "${user.plan || 'No subscription'}"` });
      return false;
    }
    return true;
  };

  // Public catalogue of subscribed events (auth required to avoid recon).
  if (method === 'GET' && pathname === '/api/webhook-events') {
    const currentUser = requireAuth(req, res, 'webhooks:read');
    if (!currentUser) return true;
    return sendJson(res, 200, { events: ALLOWED_EVENTS }), true;
  }

  if (pathname === '/api/webhooks' && method === 'GET') {
    const currentUser = requireAuth(req, res, 'webhooks:read');
    if (!currentUser) return true;
    if (!enforcePlan(currentUser)) return true;
    const data = store.listWebhooks(currentUser.id, currentUser.role);
    return sendJson(res, 200, { data, total: data.length }), true;
  }

  if (pathname === '/api/webhooks' && method === 'POST') {
    const currentUser = requireAuth(req, res, 'webhooks:write');
    if (!currentUser) return true;
    if (!enforcePlan(currentUser)) return true;
    const rl = rateLimiter.check(`webhook_create:${currentUser.id}`, 30, 60);
    if (rl.limited) {
      return sendJson(res, 429, { error: `Too many webhook requests. Retry in ${rl.resetInSeconds}s.` }), true;
    }
    let body;
    try {
      body = await parseBody(req);
    } catch (e) {
      return sendJson(res, 400, { error: e.message }), true;
    }
    try {
      const { webhook, secret } = await store.createWebhook({
        ownerId: currentUser.id,
        ownerRole: currentUser.role,
        url: body.url,
        events: body.events,
        appId: body.app_id || body.appId || null,
        enabled: body.enabled !== undefined ? !!body.enabled : true,
      });
      try {
        const { sqlOps } = require('../db.js');
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username || 'Developer',
          actorRole: currentUser.role || 'developer',
          targetType: 'webhook',
          targetId: webhook.id,
          action: 'webhook.created',
          details: `Webhook endpoint created for ${webhook.url} [events: ${webhook.events.join(', ')}]`,
          ip: (req.socket && req.socket.remoteAddress) || '127.0.0.1',
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: { app_id: webhook.app_id, events: webhook.events, url: webhook.url }
        });
      } catch (_) { /* audit is best-effort */ }
      // Secret is shown ONCE — the caller must store it now.
      return sendJson(res, 201, { webhook, secret }), true;
    } catch (err) {
      return mapStoreError(res, sendJson, err), true;
    }
  }

  // Sub-resource routes first (more specific).
  const idEnable = matchId(pathname, 'enable');
  const idDisable = matchId(pathname, 'disable');
  const idRotate = matchId(pathname, 'rotate-secret');
  const idDeliveries = matchId(pathname, 'deliveries');

  if (idDeliveries && method === 'GET') {
    const currentUser = requireAuth(req, res, 'webhooks:read');
    if (!currentUser) return true;
    if (!enforcePlan(currentUser)) return true;
    try {
      const items = store.listDeliveries(idDeliveries, currentUser.id, currentUser.role, query.limit);
      return sendJson(res, 200, { data: items, total: items.length }), true;
    } catch (err) {
      return mapStoreError(res, sendJson, err), true;
    }
  }

  if ((idEnable || idDisable) && method === 'POST') {
    const currentUser = requireAuth(req, res, 'webhooks:write');
    if (!currentUser) return true;
    if (!enforcePlan(currentUser)) return true;
    try {
      const webhook = await store.setWebhookEnabled(
        idEnable || idDisable, currentUser.id, currentUser.role, !!idEnable
      );
      try {
        const { sqlOps } = require('../db.js');
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username || 'Developer',
          actorRole: currentUser.role || 'developer',
          targetType: 'webhook',
          targetId: webhook.id,
          action: idEnable ? 'webhook.enabled' : 'webhook.disabled',
          details: `Webhook ${webhook.id} ${idEnable ? 'enabled' : 'disabled'}`,
          ip: (req.socket && req.socket.remoteAddress) || '127.0.0.1',
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: { url: webhook.url, enabled: !!idEnable }
        });
      } catch (_) {}
      return sendJson(res, 200, { webhook }), true;
    } catch (err) {
      return mapStoreError(res, sendJson, err), true;
    }
  }

  if (idRotate && method === 'POST') {
    const currentUser = requireAuth(req, res, 'webhooks:write');
    if (!currentUser) return true;
    if (!enforcePlan(currentUser)) return true;
    const rl = rateLimiter.check(`webhook_rotate:${currentUser.id}`, 10, 60);
    if (rl.limited) {
      return sendJson(res, 429, { error: `Too many rotation requests. Retry in ${rl.resetInSeconds}s.` }), true;
    }
    try {
      // Old secret stops working immediately upon rotation.
      const { webhook, secret } = await store.rotateWebhookSecret(idRotate, currentUser.id, currentUser.role);
      try {
        const { sqlOps } = require('../db.js');
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username || 'Developer',
          actorRole: currentUser.role || 'developer',
          targetType: 'webhook',
          targetId: webhook.id,
          action: 'webhook.secret_rotated',
          details: `Webhook secret key ${webhook.id} rotated`,
          ip: (req.socket && req.socket.remoteAddress) || '127.0.0.1',
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: { url: webhook.url, secret_hint: webhook.secret_hint }
        });
      } catch (_) { /* audit is best-effort */ }
      return sendJson(res, 200, { webhook, secret }), true;
    } catch (err) {
      return mapStoreError(res, sendJson, err), true;
    }
  }

  const idTest = matchId(pathname, 'test');
  if (idTest && method === 'POST') {
    const currentUser = requireAuth(req, res, 'webhooks:write');
    if (!currentUser) return true;
    if (!enforcePlan(currentUser)) return true;
    const rl = rateLimiter.check(`webhook_test:${currentUser.id}`, 10, 60);
    if (rl.limited) {
      return sendJson(res, 429, { error: `Too many test requests. Retry in ${rl.resetInSeconds}s.` }), true;
    }
    const wh = store.getWebhook(idTest, currentUser.id, currentUser.role);
    if (!wh) return sendJson(res, 404, { error: 'Webhook not found' }), true;
    const queue = require('./webhook-queue.js');
    const evt = wh.events && wh.events.length > 0 ? wh.events[0] : 'user.updated';
    const deliveryId = queue.enqueueDeliveryForWebhook(wh.id, evt, {
      test: true,
      message: 'Test delivery from UnoAuth',
      triggered_by: currentUser.username || currentUser.name || 'User',
      timestamp: new Date().toISOString(),
    });
    return sendJson(res, 200, { success: true, message: 'Test webhook enqueued', delivery_ids: deliveryId ? [deliveryId] : [] }), true;
  }

  // Delivery-specific routes: /api/webhooks/deliveries/:id and /api/webhooks/deliveries/:id/retry
  const deliveryMatch = pathname.match(/^\/api\/webhooks\/deliveries\/([^\/]+)(?:\/(.+))?$/);
  if (deliveryMatch) {
    const deliveryId = decodeURIComponent(deliveryMatch[1]);
    const subAction = deliveryMatch[2];

    if (!subAction && method === 'GET') {
      const currentUser = requireAuth(req, res, 'webhooks:read');
      if (!currentUser) return true;
      if (!enforcePlan(currentUser)) return true;
      const delivery = store.getDelivery(deliveryId, currentUser.id, currentUser.role);
      if (!delivery) return sendJson(res, 404, { error: 'Delivery not found' }), true;
      return sendJson(res, 200, { delivery }), true;
    }

    if (subAction === 'retry' && method === 'POST') {
      const currentUser = requireAuth(req, res, 'webhooks:write');
      if (!currentUser) return true;
      if (!enforcePlan(currentUser)) return true;
      const rl = rateLimiter.check(`webhook_retry:${currentUser.id}`, 20, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many retry requests. Retry in ${rl.resetInSeconds}s.` }), true;
      }
      const queue = require('./webhook-queue.js');
      try {
        const retried = queue.retryDelivery(deliveryId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, delivery: retried }), true;
      } catch (err) {
        return mapStoreError(res, sendJson, err), true;
      }
    }
  }

  const singleId = matchId(pathname);
  if (singleId) {
    if (method === 'GET') {
      const currentUser = requireAuth(req, res, 'webhooks:read');
      if (!currentUser) return true;
      if (!enforcePlan(currentUser)) return true;
      const webhook = store.getWebhook(singleId, currentUser.id, currentUser.role);
      if (!webhook) return sendJson(res, 404, { error: 'Webhook not found' }), true;
      return sendJson(res, 200, { webhook }), true;
    }
    if (method === 'PUT') {
      const currentUser = requireAuth(req, res, 'webhooks:write');
      if (!currentUser) return true;
      if (!enforcePlan(currentUser)) return true;
      let body;
      try {
        body = await parseBody(req);
      } catch (e) {
        return sendJson(res, 400, { error: e.message }), true;
      }
      try {
        const patch = {};
        if (body.url !== undefined) patch.url = body.url;
        if (body.events !== undefined) patch.events = body.events;
        if (body.app_id !== undefined) patch.app_id = body.app_id;
        if (body.appId !== undefined) patch.app_id = body.appId;
        if (body.enabled !== undefined) patch.enabled = !!body.enabled;
        const webhook = await store.updateWebhook(singleId, currentUser.id, currentUser.role, patch);
        try {
          const { sqlOps } = require('../db.js');
          sqlOps.addAuditLog({
            actorId: currentUser.id,
            actorName: currentUser.name || currentUser.username || 'Developer',
            actorRole: currentUser.role || 'developer',
            targetType: 'webhook',
            targetId: webhook.id,
            action: 'webhook.updated',
            details: `Webhook updated ${webhook.id}`,
            ip: (req.socket && req.socket.remoteAddress) || '127.0.0.1',
            userAgent: req.headers['user-agent'] || 'Unknown',
            metadata: { url: webhook.url, events: webhook.events, enabled: webhook.enabled }
          });
        } catch (_) {}
        return sendJson(res, 200, { webhook }), true;
      } catch (err) {
        return mapStoreError(res, sendJson, err), true;
      }
    }
    if (method === 'DELETE') {
      const currentUser = requireAuth(req, res, 'webhooks:write');
      if (!currentUser) return true;
      if (!enforcePlan(currentUser)) return true;
      try {
        const targetWh = store.getWebhook(singleId, currentUser.id, currentUser.role);
        const result = store.deleteWebhook(singleId, currentUser.id, currentUser.role);
        try {
          const { sqlOps } = require('../db.js');
          sqlOps.addAuditLog({
            actorId: currentUser.id,
            actorName: currentUser.name || currentUser.username || 'Developer',
            actorRole: currentUser.role || 'developer',
            targetType: 'webhook',
            targetId: singleId,
            action: 'webhook.deleted',
            details: `Webhook deleted ${singleId} (${targetWh ? targetWh.url : ''})`,
            ip: (req.socket && req.socket.remoteAddress) || '127.0.0.1',
            userAgent: req.headers['user-agent'] || 'Unknown',
            metadata: { url: targetWh ? targetWh.url : null }
          });
        } catch (_) {}
        return sendJson(res, 200, result), true;
      } catch (err) {
        return mapStoreError(res, sendJson, err), true;
      }
    }
  }

  return false;
}

module.exports = { handleWebhookRoutes };
