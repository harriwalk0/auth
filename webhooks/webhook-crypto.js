'use strict';
/**
 * UnoAuth Webhooks — secret generation, encrypted storage, HMAC-SHA256 signing.
 *
 * Security model:
 * - Secret is generated with crypto.randomBytes (256-bit) and shown to the user
 *   ONLY once (create / rotate response). Never logged, never returned on reads.
 * - At rest the secret is stored ENCRYPTED (AES-256-GCM) with a key derived
 *   from the server pepper (settings UNAUTH_PEPPER / env). Raw secret is only
 *   decrypted in-memory at delivery time.
 * - Signing: HMAC_SHA256(secret, timestamp + "." + rawBody), hex digest.
 */

const crypto = require('node:crypto');

const SECRET_PREFIX = 'whsec_';
const SECRET_BYTES = 32; // 256-bit

function getPepper() {
  // Prefer env, fall back to DB settings lazily to avoid circular require at load.
  if (process.env.UNAUTH_PEPPER && process.env.UNAUTH_PEPPER.length >= 16) {
    return process.env.UNAUTH_PEPPER;
  }
  try {
    // eslint-disable-next-line global-require
    const { sqlOps } = require('../db.js');
    const s = sqlOps.getSettings ? sqlOps.getSettings() : {};
    if (s && s.UNAUTH_PEPPER && String(s.UNAUTH_PEPPER).length >= 16) {
      return String(s.UNAUTH_PEPPER);
    }
  } catch (_) {
    // ignore — use fallback below
  }
  return 'unoauth-fallback-pepper-change-in-prod-32ch!!';
}

function getEncKey() {
  // 32-byte key for AES-256-GCM
  return crypto.createHash('sha256').update(String(getPepper()), 'utf8').digest();
}

function generateWebhookSecret() {
  return SECRET_PREFIX + crypto.randomBytes(SECRET_BYTES).toString('hex');
}

function secretHint(secret) {
  if (!secret || typeof secret !== 'string') return '****';
  const clean = secret.startsWith(SECRET_PREFIX) ? secret.slice(SECRET_PREFIX.length) : secret;
  if (clean.length < 8) return '****';
  return `${SECRET_PREFIX}...${clean.slice(-4)}`;
}

function encryptSecret(plaintext) {
  if (!plaintext || typeof plaintext !== 'string') throw new Error('Secret required for encryption');
  const key = getEncKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString('hex')}:${tag.toString('hex')}:${enc.toString('hex')}`;
}

function decryptSecret(stored) {
  if (!stored || typeof stored !== 'string') throw new Error('Stored secret missing');
  // Back-compat: very old rows stored plaintext secrets (pre-migration).
  // They are migrated on read; support decrypt-or-passthrough for migration path.
  if (stored.startsWith(SECRET_PREFIX)) return stored;
  const parts = stored.split(':');
  if (parts.length !== 3) throw new Error('Malformed encrypted secret');
  const [ivHex, tagHex, dataHex] = parts;
  const key = getEncKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return dec.toString('utf8');
}

/**
 * Build HMAC-SHA256 signature over "timestamp.rawBody".
 * @param {string} secret - raw webhook secret (whsec_...)
 * @param {string} timestamp - unix seconds as string
 * @param {string} rawBody - exact JSON bytes that will be sent
 * @returns {string} hex digest
 */
function signPayload(secret, timestamp, rawBody) {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`, 'utf8').digest('hex');
}

function verifySignature(secret, timestamp, rawBody, signatureHex) {
  if (!secret || !timestamp || !rawBody || !signatureHex) return false;
  try {
    const expected = signPayload(secret, timestamp, rawBody);
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(String(signatureHex).trim(), 'hex');
    if (a.length !== b.length) return false;
    return crypto.timingSafeEqual(a, b);
  } catch (_) {
    return false;
  }
}

/**
 * Verify webhook signature with replay protection (timestamp tolerance window).
 * @param {string} secret - raw webhook secret
 * @param {string|number} timestamp - unix seconds
 * @param {string} rawBody - raw JSON payload
 * @param {string} signatureHex - received hex signature
 * @param {number} [toleranceSeconds=300] - maximum allowed clock skew / age in seconds (default 5 min)
 * @returns {boolean}
 */
function verifyWebhookSignature(secret, timestamp, rawBody, signatureHex, toleranceSeconds = 300) {
  if (!secret || !timestamp || !rawBody || !signatureHex) return false;
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum)) return false;
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - tsNum) > toleranceSeconds) {
    return false; // Expired or future timestamp (replay attack prevention)
  }
  return verifySignature(secret, String(timestamp), rawBody, signatureHex);
}

module.exports = {
  SECRET_PREFIX,
  generateWebhookSecret,
  secretHint,
  encryptSecret,
  decryptSecret,
  signPayload,
  verifySignature,
  verifyWebhookSignature,
};
