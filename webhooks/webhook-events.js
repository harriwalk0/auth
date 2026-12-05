'use strict';
/**
 * UnoAuth Webhooks — unified event system.
 *
 * Event <-> real entity mapping (no fictitious entities):
 *   user.*    <-> users table      (register / profile update / admin update / admin delete / login / logout)
 *   session.* <-> sessions table   (createSession / deleteSession, admin revoke)
 *   license.* <-> licenses table   (create / extend==updated / revoke / expired on activate/verify)
 *   order.*   <-> payments table   (payments = orders/billing records; helpers createPayment/updatePaymentStatus)
 *
 * Payload envelope (stable):
 *   { id, event, created_at, data }
 * Sensitive fields are stripped and never leave the server.
 */

const crypto = require('node:crypto');

// Single source of truth for subscribed events.
const ALLOWED_EVENTS = Object.freeze([
  'user.created',
  'user.updated',
  'user.deleted',
  'user.login',
  'user.logout',
  'session.created',
  'session.revoked',
  'license.created',
  'license.updated',
  'license.revoked',
  'license.expired',
  'order.created',
  'order.paid',
  'order.refunded',
]);

const EVENT_ENTITY = Object.freeze({
  'user.created': 'user',
  'user.updated': 'user',
  'user.deleted': 'user',
  'user.login': 'user',
  'user.logout': 'user',
  'session.created': 'session',
  'session.revoked': 'session',
  'license.created': 'license',
  'license.updated': 'license',
  'license.revoked': 'license',
  'license.expired': 'license',
  'order.created': 'order',
  'order.paid': 'order',
  'order.refunded': 'order',
});

// Keys (case-insensitive substring) that must NEVER appear in webhook payloads.
const SENSITIVE_KEY_FRAGMENTS = [
  'password',
  'passwd',
  'pwd',
  'password_hash',
  'salt',
  'pepper',
  'secret',
  'api_secret',
  'api_key',
  'apikey',
  'secret_key',
  'private_key',
  'session_token',
  'refresh_token',
  'access_token',
  'auth_token',
  'authorization',
  'id_token',
  'bearer',
  'jwt',
  'cookie',
  'credit_card',
  'card_number',
  'cvv',
  'cvc',
];

function isSensitiveKey(key) {
  const k = String(key).toLowerCase();
  // `license key` / `key` (license.key) is the product payload — must be delivered.
  // Only strip when the key looks like an auth/API secret, not a license identifier.
  if (k === 'key' || k === 'licensekey' || k === 'license_key' || k === 'license') return false;
  return SENSITIVE_KEY_FRAGMENTS.some((frag) => k.includes(frag));
}

function sanitizeValue(value, depth = 0) {
  if (depth > 10) return '[depth-limited]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) return value.map((v) => sanitizeValue(v, depth + 1));
  if (typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      // Short token prefixes are safe correlation handles (set explicitly above).
      if (k === 'token_prefix') {
        out[k] = v;
        continue;
      }
      // Bare bearer/session tokens must never leave the server.
      if (k.toLowerCase() === 'token') continue;
      if (isSensitiveKey(k)) continue;
      // Never leak full session bearer tokens: keep only a short prefix for correlation.
      if ((k === 'token' || k === 'session_id' || k === 'sessionId') && typeof v === 'string' && v.length > 12) {
        out[k] = `${v.slice(0, 8)}...`;
        continue;
      }
      out[k] = sanitizeValue(v, depth + 1);
    }
    return out;
  }
  return '[unserializable]';
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, salt, ...rest } = user || {};
  void password_hash;
  void salt;
  return sanitizeValue(rest);
}

function sanitizeSession(session) {
  if (!session) return null;
  // session = { token?, user_id, created_at, expires_at, ... }
  const safe = { ...(session || {}) };
  if (typeof safe.token === 'string' && safe.token.length > 12) {
    safe.token_prefix = safe.token.slice(0, 8);
    delete safe.token;
  }
  return sanitizeValue(safe);
}

function sanitizeLicense(license) {
  if (!license) return null;
  return sanitizeValue(license);
}

function sanitizeOrder(payment) {
  if (!payment) return null;
  // payments table has no card PAN/CVV columns, but sanitize defensively anyway.
  return sanitizeValue(payment);
}

function sanitizeDataForEvent(event, data) {
  const entity = EVENT_ENTITY[event];
  if (!entity) return sanitizeValue(data);
  if (entity === 'user') return sanitizeUser(data);
  if (entity === 'session') return sanitizeSession(data);
  if (entity === 'license') {
    const lic = data && data.license ? data.license : data;
    return sanitizeLicense(lic);
  }
  if (entity === 'order') {
    const order = data && (data.payment || data.order) ? (data.payment || data.order) : data;
    return sanitizeOrder(order);
  }
  return sanitizeValue(data);
}

/**
 * Build the stable webhook envelope.
 * @param {string} event - one of ALLOWED_EVENTS
 * @param {unknown} data - raw entity data (will be sanitized)
 * @param {string} [deliveryId] - reuse for retries; generated if omitted
 */
function buildPayload(event, data, deliveryId) {
  if (!ALLOWED_EVENTS.includes(event)) throw new Error(`Unsupported webhook event: ${event}`);
  return {
    id: deliveryId || `evt_${crypto.randomBytes(12).toString('hex')}`,
    event,
    created_at: new Date().toISOString(),
    data: sanitizeDataForEvent(event, data),
  };
}

function normalizeEvents(input) {
  if (input === undefined || input === null) throw new Error('subscribed events required');
  const arr = Array.isArray(input) ? input : [input];
  const cleaned = [...new Set(arr.map((e) => String(e).trim()).filter(Boolean))];
  if (cleaned.length === 0) throw new Error('At least one subscribed event is required');
  const unknown = cleaned.filter((e) => !ALLOWED_EVENTS.includes(e));
  if (unknown.length > 0) throw new Error(`Unknown event(s): ${unknown.join(', ')}`);
  return cleaned;
}

function isDiscordWebhookUrl(url) {
  if (!url || typeof url !== 'string') return false;
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase();
    const isDiscordHost =
      host === 'discord.com' ||
      host === 'discordapp.com' ||
      host.endsWith('.discord.com') ||
      host.endsWith('.discordapp.com');
    return isDiscordHost && /^\/api\/webhooks\/\d+\/[a-zA-Z0-9_.-]+/i.test(u.pathname);
  } catch (_) {
    return false;
  }
}

function formatDiscordPayload(event, payloadObj, deliveryId) {
  const data = (payloadObj && payloadObj.data) || {};
  const isTest = Boolean(data.test);
  let title = `⚡ UnoAuth: ${event}`;
  let description = '';
  let color = 0x2997ff; // UnoAuth Blue
  const fields = [];

  const addField = (name, value, inline = true) => {
    if (value !== undefined && value !== null && value !== '') {
      fields.push({
        name: String(name).slice(0, 256),
        value: String(value).slice(0, 1024),
        inline: Boolean(inline),
      });
    }
  };

  if (isTest) {
    title = '🔔 UnoAuth Webhook • Тестовое уведомление';
    description = data.message || 'Тестовая доставка успешно отправлена и получена!';
    color = 0x2997ff;
    if (data.triggered_by) addField('Инициатор', data.triggered_by, true);
    if (data.timestamp) addField('Время события', new Date(data.timestamp).toLocaleString('ru-RU'), true);
  } else if (event.startsWith('license.')) {
    const key = data.key || data.id || 'N/A';
    if (event === 'license.created') {
      title = '🔑 Новая лицензия создана';
      color = 0x22c55e; // Green
    } else if (event === 'license.updated') {
      title = '🔄 Лицензия продлена / обновлена';
      color = 0x3b82f6; // Blue
    } else if (event === 'license.revoked') {
      title = '🚫 Лицензия отозвана';
      color = 0xef4444; // Red
    } else if (event === 'license.expired') {
      title = '⏳ Лицензия истекла';
      color = 0xf59e0b; // Amber
    }
    addField('Ключ', `\`${key}\``, false);
    if (data.plan) addField('План / Тариф', data.plan, true);
    if (data.appName || data.app_id) addField('Приложение', data.appName || data.app_id, true);
    if (data.customer_name) addField('Клиент', data.customer_name, true);
    if (data.duration_days) addField('Срок (дней)', String(data.duration_days), true);
    if (data.expires_at) addField('Истекает', new Date(data.expires_at).toLocaleString('ru-RU'), true);
  } else if (event.startsWith('order.')) {
    if (event === 'order.paid') {
      title = '💰 Заказ успешно оплачен!';
      color = 0x10b981; // Emerald
    } else if (event === 'order.refunded') {
      title = '↩️ Оформлен возврат по заказу';
      color = 0xef4444; // Red
    } else {
      title = '🛒 Создан новый заказ';
      color = 0x3b82f6; // Blue
    }
    if (data.amount !== undefined) addField('Сумма', `${data.amount} ${data.currency || 'USD'}`, true);
    if (data.plan) addField('Тариф', data.plan, true);
    if (data.customer_name || data.customer_id) addField('Покупатель', data.customer_name || data.customer_id, true);
    if (data.payment_method) addField('Метод оплаты', data.payment_method, true);
    if (data.status) addField('Статус', data.status, true);
  } else if (event.startsWith('user.')) {
    if (event === 'user.created') {
      title = '👤 Зарегистрирован новый пользователь';
      color = 0xa855f7; // Purple
    } else if (event === 'user.login') {
      title = '🔐 Вход пользователя в систему';
      color = 0x0ea5e9; // Sky
    } else if (event === 'user.logout') {
      title = '🚪 Выход пользователя';
      color = 0x6b7280; // Gray
    } else if (event === 'user.deleted') {
      title = '🗑️ Пользователь удален';
      color = 0xef4444; // Red
    } else {
      title = '👤 Профиль пользователя обновлен';
      color = 0x3b82f6; // Blue
    }
    addField('Пользователь', data.username || data.name || data.id || 'N/A', true);
    if (data.role) addField('Роль', data.role, true);
    if (data.email) addField('Email', data.email, true);
  } else if (event.startsWith('session.')) {
    title = event === 'session.created' ? '📱 Новая активная сессия' : '🛑 Сессия пользователя завершена';
    color = 0x6366f1; // Indigo
    if (data.user_id) addField('Пользователь', data.user_id, true);
    if (data.token_prefix) addField('Префикс сессии', `\`${data.token_prefix}...\``, true);
  } else {
    description = `Событие: **${event}**`;
    for (const [k, v] of Object.entries(data)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        addField(k, String(v), true);
      }
    }
  }

  const embed = {
    title,
    color,
    fields: fields.length > 0 ? fields : undefined,
    footer: {
      text: `UnoAuth • Доставка: ${deliveryId || (payloadObj && payloadObj.id) || 'dlv'}`,
      icon_url: 'https://unoauth.su/assets/icon.png',
    },
    timestamp: (payloadObj && payloadObj.created_at) || new Date().toISOString(),
  };
  if (description) embed.description = description;

  return {
    username: 'UnoAuth Webhooks',
    avatar_url: 'https://unoauth.su/assets/logo.png',
    embeds: [embed],
  };
}

module.exports = {
  ALLOWED_EVENTS,
  EVENT_ENTITY,
  SENSITIVE_KEY_FRAGMENTS,
  isSensitiveKey,
  sanitizeValue,
  sanitizeUser,
  sanitizeSession,
  sanitizeLicense,
  sanitizeOrder,
  sanitizeDataForEvent,
  buildPayload,
  normalizeEvents,
  isDiscordWebhookUrl,
  formatDiscordPayload,
};
