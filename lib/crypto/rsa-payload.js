'use strict';

/**
 * UnoAuth RSA Cryptographic & Anti-Tamper Protocol Engine
 *
 * Implements:
 * - Persistent or auto-generated Server RSA-2048/4096 keypair
 * - Hybrid RSA-OAEP (SHA-256) + AES-256-GCM envelope encryption & decryption
 * - RSA-SHA256 digital signatures with PKCS#1 v1.5 / PSS
 * - Anti-Replay Guard: Sliding-window Nonce Cache & Timestamp drift validation
 * - Challenge-Response Handshake: One-time cryptographically bound challenge tokens
 * - Strict tampering / substitution detection & audit event generation
 *
 * Zero external npm dependencies (node:crypto native).
 */

const crypto = require('node:crypto');

// ---------------------------------------------------------------------------
// Canonical JSON serialization (ensures deterministic byte sequence for signing)
// ---------------------------------------------------------------------------
function canonicalJson(obj) {
  if (obj === null || typeof obj !== 'object') {
    return JSON.stringify(obj);
  }
  if (Array.isArray(obj)) {
    return '[' + obj.map(canonicalJson).join(',') + ']';
  }
  const sortedKeys = Object.keys(obj).sort();
  const pairs = sortedKeys.map(key => {
    return JSON.stringify(key) + ':' + canonicalJson(obj[key]);
  });
  return '{' + pairs.join(',') + '}';
}

// ---------------------------------------------------------------------------
// Server Keypair Management
// ---------------------------------------------------------------------------
let serverKeyPair = null;

function initServerKeyPair() {
  if (serverKeyPair) return serverKeyPair;

  // 1. Check environment variables
  if (process.env.UNAUTH_RSA_PRIVATE_KEY && process.env.UNAUTH_RSA_PUBLIC_KEY) {
    serverKeyPair = {
      publicKey: process.env.UNAUTH_RSA_PUBLIC_KEY.trim(),
      privateKey: process.env.UNAUTH_RSA_PRIVATE_KEY.trim()
    };
    return serverKeyPair;
  }

  // 2. Check DB settings table if available
  try {
    const { sqlOps } = require('../../db.js');
    if (sqlOps && typeof sqlOps.getSettings === 'function') {
      const s = sqlOps.getSettings(true); // unmasked
      if (s && s.RSA_SERVER_PRIVATE_KEY && s.RSA_SERVER_PUBLIC_KEY) {
        serverKeyPair = {
          publicKey: s.RSA_SERVER_PUBLIC_KEY.trim(),
          privateKey: s.RSA_SERVER_PRIVATE_KEY.trim()
        };
        return serverKeyPair;
      }
    }
  } catch (_) {}

  // 3. Auto-generate fresh RSA-2048 keypair
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: {
      type: 'spki',
      format: 'pem'
    },
    privateKeyEncoding: {
      type: 'pkcs8',
      format: 'pem'
    }
  });

  serverKeyPair = { publicKey, privateKey };

  // Best-effort persist in DB
  try {
    const { sqlOps } = require('../../db.js');
    if (sqlOps && typeof sqlOps.updateSettings === 'function') {
      sqlOps.updateSettings({
        RSA_SERVER_PUBLIC_KEY: publicKey,
        RSA_SERVER_PRIVATE_KEY: privateKey
      });
    }
  } catch (_) {}

  return serverKeyPair;
}

function getServerPublicKey() {
  const kp = initServerKeyPair();
  return kp.publicKey;
}

function getServerPrivateKey() {
  const kp = initServerKeyPair();
  return kp.privateKey;
}

function setServerKeyPair(publicKeyPem, privateKeyPem) {
  serverKeyPair = {
    publicKey: publicKeyPem.trim(),
    privateKey: privateKeyPem.trim()
  };
}

// ---------------------------------------------------------------------------
// Hybrid RSA-OAEP + AES-256-GCM Envelope Encryption
// ---------------------------------------------------------------------------

/**
 * Encrypt a JavaScript object / string using recipient's RSA Public Key
 * @param {string} recipientPublicKeyPem
 * @param {object|string} payload
 * @returns {object} { encryptedKey, iv, tag, ciphertext }
 */
function encryptPayload(recipientPublicKeyPem, payload) {
  if (!recipientPublicKeyPem) {
    throw new Error('Открытый ключ RSA получателя обязателен для шифрования');
  }

  const rawJson = typeof payload === 'string' ? payload : canonicalJson(payload);
  const rawBytes = Buffer.from(rawJson, 'utf8');

  // Generate ephemeral 256-bit AES key & 96-bit IV
  const sessionKey = crypto.randomBytes(32);
  const iv = crypto.randomBytes(12);

  // Encrypt payload with AES-256-GCM
  const cipher = crypto.createCipheriv('aes-256-gcm', sessionKey, iv);
  const ciphertext = Buffer.concat([cipher.update(rawBytes), cipher.final()]);
  const tag = cipher.getAuthTag();

  // Encrypt session key with Recipient's RSA Public Key (OAEP with SHA-256)
  const encryptedKey = crypto.publicEncrypt(
    {
      key: recipientPublicKeyPem,
      padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
      oaepHash: 'sha256'
    },
    sessionKey
  );

  return {
    encryptedKey: encryptedKey.toString('base64'),
    iv: iv.toString('hex'),
    tag: tag.toString('hex'),
    ciphertext: ciphertext.toString('base64')
  };
}

/**
 * Decrypt a hybrid RSA-OAEP + AES-256-GCM envelope
 * @param {string} recipientPrivateKeyPem
 * @param {object} envelope - { encryptedKey, iv, tag, ciphertext }
 * @returns {object} parsed decrypted JSON object
 */
function decryptPayload(recipientPrivateKeyPem, envelope) {
  if (!recipientPrivateKeyPem) {
    throw new Error('Закрытый ключ RSA получателя обязателен для расшифровки');
  }
  if (!envelope || !envelope.encryptedKey || !envelope.iv || !envelope.tag || !envelope.ciphertext) {
    throw new Error('Некорректный формат зашифрованного конверта (отсутствуют обязательные поля)');
  }

  // 1. Decrypt session key using RSA Private Key
  let sessionKey;
  try {
    const encKeyBuf = Buffer.from(envelope.encryptedKey, 'base64');
    sessionKey = crypto.privateDecrypt(
      {
        key: recipientPrivateKeyPem,
        padding: crypto.constants.RSA_PKCS1_OAEP_PADDING,
        oaepHash: 'sha256'
      },
      encKeyBuf
    );
  } catch (err) {
    throw new Error(`Ошибка расшифровки ключа сессии RSA: ${err.message}`);
  }

  // 2. Decrypt ciphertext using AES-256-GCM and verify Auth Tag
  try {
    const iv = Buffer.from(envelope.iv, 'hex');
    const tag = Buffer.from(envelope.tag, 'hex');
    const ciphertext = Buffer.from(envelope.ciphertext, 'base64');

    const decipher = crypto.createDecipheriv('aes-256-gcm', sessionKey, iv);
    decipher.setAuthTag(tag);

    const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    const jsonStr = decrypted.toString('utf8');
    return JSON.parse(jsonStr);
  } catch (err) {
    throw new Error(`Ошибка расшифровки полезной нагрузки (нарушена целостность / подмена данных): ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// RSA Digital Signatures
// ---------------------------------------------------------------------------

/**
 * Sign data using RSA Private Key (RSA-SHA256)
 * @param {string} privateKeyPem
 * @param {string|object} data
 * @returns {string} base64 signature
 */
function signData(privateKeyPem, data) {
  if (!privateKeyPem) throw new Error('Закрытый ключ обязателен для подписи');
  const content = typeof data === 'string' ? data : canonicalJson(data);

  const sign = crypto.createSign('RSA-SHA256');
  sign.update(content, 'utf8');
  return sign.sign(privateKeyPem, 'base64');
}

/**
 * Verify RSA-SHA256 signature
 * @param {string} publicKeyPem
 * @param {string|object} data
 * @param {string} signatureBase64
 * @returns {boolean}
 */
function verifySignature(publicKeyPem, data, signatureBase64) {
  if (!publicKeyPem || !signatureBase64) return false;
  try {
    const content = typeof data === 'string' ? data : canonicalJson(data);
    const verify = crypto.createVerify('RSA-SHA256');
    verify.update(content, 'utf8');
    return verify.verify(publicKeyPem, signatureBase64, 'base64');
  } catch (_) {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Anti-Replay Guard: Nonce Sliding Cache & Timestamp Skew Validation
// ---------------------------------------------------------------------------
const seenNonces = new Map(); // nonce -> expiryMs
const NONCE_TTL_MS = 300 * 1000; // 300 seconds (5 minutes) as specified in pentest protocol

function cleanupNonces() {
  const now = Date.now();
  for (const [nonce, expiry] of seenNonces.entries()) {
    if (now > expiry) {
      seenNonces.delete(nonce);
    }
  }
}

const nonceTimer = setInterval(cleanupNonces, 60 * 1000);
if (nonceTimer.unref) nonceTimer.unref();

function resetReplayCache() {
  seenNonces.clear();
}

/**
 * Validates timestamp drift and ensures nonce has not been replayed.
 * @param {object} param0 { nonce, timestamp, maxSkewSeconds = 180 }
 * @returns {object} { valid: boolean, error?: string, reason?: string }
 */
function checkReplay({ nonce, timestamp, maxSkewSeconds = 180 }) {
  if (timestamp === undefined || timestamp === null) {
    return {
      valid: false,
      error: 'TIMESTAMP_EXPIRED',
      reason: 'Отсутствует временная метка (timestamp) в запросе'
    };
  }

  const tsNum = typeof timestamp === 'number' ? timestamp : parseInt(timestamp, 10);
  if (isNaN(tsNum)) {
    return {
      valid: false,
      error: 'TIMESTAMP_EXPIRED',
      reason: 'Некорректный формат временной метки (timestamp)'
    };
  }

  // Support both unix seconds and milliseconds
  const reqTimeMs = tsNum > 10000000000 ? tsNum : tsNum * 1000;
  const nowMs = Date.now();
  const skewSeconds = Math.abs(nowMs - reqTimeMs) / 1000;

  if (skewSeconds > maxSkewSeconds) {
    return {
      valid: false,
      error: 'TIMESTAMP_EXPIRED',
      reason: `Слишком сильное расхождение времени (дрейф: ${Math.round(skewSeconds)}с, максимум: ${maxSkewSeconds}с)`
    };
  }

  if (!nonce || typeof nonce !== 'string' || nonce.trim().length < 8) {
    return {
      valid: false,
      error: 'NONCE_REPLAYED',
      reason: 'Отсутствует или некорректен одноразовый номер запроса (nonce)'
    };
  }

  const cleanNonce = nonce.trim();
  if (seenNonces.has(cleanNonce)) {
    return {
      valid: false,
      error: 'NONCE_REPLAYED',
      reason: 'Обнаружена атака повторного воспроизведения: nonce уже был использован ранее'
    };
  }

  seenNonces.set(cleanNonce, nowMs + NONCE_TTL_MS);
  return { valid: true };
}

// ---------------------------------------------------------------------------
// Symmetric Session Key Derivation & AES-256-GCM
// ---------------------------------------------------------------------------

/**
 * Derives a 32-byte AES session key from an application secret and a challenge token.
 * Uses HMAC-SHA256.
 *
 * @param {string} appSecret
 * @param {string} challengeToken
 * @returns {Buffer} 32-byte key
 */
function deriveSessionKey(appSecret, challengeToken) {
  if (!appSecret || !challengeToken) {
    throw new Error('appSecret и challengeToken обязательны для деривации сессионного ключа');
  }
  return crypto.createHmac('sha256', String(appSecret)).update(String(challengeToken)).digest();
}

/**
 * Encrypt payload using symmetric AES-256-GCM with session key
 * @param {Buffer|string} sessionKey
 * @param {object|string} payload
 * @returns {object} { iv, authTag, tag, ciphertext }
 */
function encryptWithSessionKey(sessionKey, payload) {
  const keyBuf = Buffer.isBuffer(sessionKey) ? sessionKey : Buffer.from(sessionKey, 'hex');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const plaintext = typeof payload === 'string' ? payload : canonicalJson(payload);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    tag: authTag.toString('hex'),
    ciphertext: ciphertext.toString('base64')
  };
}

/**
 * Decrypt AES-256-GCM ciphertext using session key
 * @param {Buffer|string} sessionKey
 * @param {object} param1 { ciphertext, iv, authTag, tag }
 * @returns {object} parsed JSON payload
 */
function decryptWithSessionKey(sessionKey, { ciphertext, iv, authTag, tag }) {
  const actualTag = authTag || tag;
  if (!ciphertext || !iv || !actualTag) {
    throw new Error('Отсутствуют обязательные крипто-поля (ciphertext, iv, authTag)');
  }
  const keyBuf = Buffer.isBuffer(sessionKey) ? sessionKey : Buffer.from(sessionKey, 'hex');
  const ivBuf = Buffer.from(iv, 'hex');
  const tagBuf = Buffer.from(actualTag, 'hex');
  const ctBuf = Buffer.from(ciphertext, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', keyBuf, ivBuf);
  decipher.setAuthTag(tagBuf);
  const decrypted = Buffer.concat([decipher.update(ctBuf), decipher.final()]);
  return JSON.parse(decrypted.toString('utf8'));
}

// ---------------------------------------------------------------------------
// Challenge-Response Handshake Manager
// ---------------------------------------------------------------------------
const activeChallenges = new Map(); // token / id -> challenge record
const CHALLENGE_DEFAULT_TTL_SEC = 120; // 120 seconds (2 minutes) as specified in pentest protocol

function cleanupChallenges() {
  const now = Date.now();
  for (const [id, c] of activeChallenges.entries()) {
    if (now > c.expiresAt) {
      activeChallenges.delete(id);
    }
  }
}

const challengeTimer = setInterval(cleanupChallenges, 15 * 1000);
if (challengeTimer.unref) challengeTimer.unref();

function resetChallengeStore() {
  activeChallenges.clear();
}

/**
 * Creates an ephemeral cryptographic challenge for a client.
 * @param {object} [options]
 * @returns {object} { challengeId, challengeToken, expiresAt, challengeExpiresAt, serverPublicKey, serverPubKey, timestamp }
 */
function createChallenge(options = {}) {
  const ttlSec = options.ttlSeconds || CHALLENGE_DEFAULT_TTL_SEC;
  const challengeId = `ch_${Date.now().toString(36)}_${crypto.randomBytes(8).toString('hex')}`;
  const challengeToken = crypto.randomBytes(32).toString('hex');
  const now = Date.now();
  const expiresAt = now + (ttlSec * 1000);

  const challengeRecord = {
    id: challengeId,
    token: challengeToken,
    createdAt: now,
    expiresAt,
    consumed: false,
    appId: options.appId || null,
    ownerId: options.ownerId || null,
    hwid: options.hwid || null,
    nonce: options.nonce || null,
    appSecret: options.appSecret || null,
    context: options.context || {}
  };

  activeChallenges.set(challengeId, challengeRecord);
  activeChallenges.set(challengeToken, challengeRecord);

  return {
    challengeId,
    challengeToken,
    expiresAt: new Date(expiresAt).toISOString(),
    challengeExpiresAt: new Date(expiresAt).toISOString(),
    serverPublicKey: getServerPublicKey(),
    serverPubKey: getServerPublicKey(),
    timestamp: Math.floor(now / 1000)
  };
}

/**
 * Fetches an active, unconsumed challenge record.
 * @param {string} challengeTokenOrId
 * @returns {object|null}
 */
function getChallengeRecord(challengeTokenOrId) {
  if (!challengeTokenOrId) return null;
  const record = activeChallenges.get(challengeTokenOrId);
  if (!record) return null;
  if (Date.now() > record.expiresAt || record.consumed) {
    activeChallenges.delete(record.id);
    activeChallenges.delete(record.token);
    return null;
  }
  return record;
}

/**
 * Standard deterministic calculation for challenge response
 */
function computeChallengeAnswer(challengeToken, { key, hwid, appSlug, appId }) {
  if (!challengeToken) return '';
  const message = `${key || ''}:${hwid || ''}:${appSlug || appId || ''}`;
  return crypto.createHmac('sha256', challengeToken).update(message, 'utf8').digest('hex');
}

/**
 * Verifies and consumes a challenge response. Single-use (Anti-Replay).
 * @param {string} challengeTokenOrId
 * @param {string} receivedAnswer
 * @param {object} verificationContext { key, hwid, appSlug, appId }
 * @returns {object} { valid: boolean, error?: string, reason?: string, record?: object }
 */
function verifyAndConsumeChallenge(challengeTokenOrId, receivedAnswer, verificationContext = {}) {
  if (!challengeTokenOrId) {
    return {
      valid: false,
      error: 'CHALLENGE_EXPIRED_OR_NOT_FOUND',
      reason: 'Идентификатор испытания (challengeToken / challengeId) отсутствует'
    };
  }

  const record = activeChallenges.get(challengeTokenOrId);
  if (!record) {
    return {
      valid: false,
      error: 'CHALLENGE_EXPIRED_OR_NOT_FOUND',
      reason: 'Challenge-токен просрочен, уже использован или не найден'
    };
  }

  if (Date.now() > record.expiresAt) {
    activeChallenges.delete(record.id);
    activeChallenges.delete(record.token);
    return {
      valid: false,
      error: 'CHALLENGE_EXPIRED_OR_NOT_FOUND',
      reason: 'Срок действия challenge-токена истек (живёт 120с)'
    };
  }

  if (record.consumed) {
    activeChallenges.delete(record.id);
    activeChallenges.delete(record.token);
    return {
      valid: false,
      error: 'CHALLENGE_EXPIRED_OR_NOT_FOUND',
      reason: 'Challenge-токен уже был использован (попытка повторного использования)'
    };
  }

  // Mark consumed immediately to defeat concurrent replay
  record.consumed = true;
  activeChallenges.delete(record.id);
  activeChallenges.delete(record.token);

  if (receivedAnswer !== undefined && receivedAnswer !== null) {
    const expectedAnswer = computeChallengeAnswer(record.token, verificationContext);
    if (!receivedAnswer || typeof receivedAnswer !== 'string') {
      return {
        valid: false,
        error: 'CHALLENGE_FAILED',
        reason: 'Ответ на challenge отсутствует или имеет неверный формат'
      };
    }

    // Timing-safe comparison
    try {
      const a = Buffer.from(receivedAnswer.trim(), 'hex');
      const b = Buffer.from(expectedAnswer, 'hex');

      if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return {
          valid: false,
          error: 'CHALLENGE_FAILED',
          reason: 'Неверный ответ на challenge: обнаружено несоответствие или подмена данных'
        };
      }
    } catch (_) {
      return {
        valid: false,
        error: 'CHALLENGE_FAILED',
        reason: 'Неверный ответ на challenge: ошибка формата'
      };
    }
  }

  return { valid: true, record };
}

// ---------------------------------------------------------------------------
// Full Envelope Unpacker and Comprehensive Verification
// ---------------------------------------------------------------------------

/**
 * Verifies the envelope's cryptographic signature, replay properties,
 * decrypts the payload, and optionally verifies challenge answers.
 *
 * If ANY check fails or tampering is detected, returns { success: false, statusCode: 403, error, reason }.
 *
 * @param {object} envelope
 * @param {object} [options]
 * @returns {object} { success: boolean, payload?: object, clientPublicKey?: string, error?: string, reason?: string, statusCode?: number }
 */
function verifyAndUnpackEnvelope(envelope, options = {}) {
  const maxSkewSeconds = options.maxSkewSeconds || 180;
  const serverPrivKey = options.serverPrivateKey || getServerPrivateKey();

  if (!envelope || typeof envelope !== 'object') {
    return {
      success: false,
      statusCode: 403,
      error: 'CIPHERTEXT_TAMPERED',
      reason: 'Полезная нагрузка должна быть корректным JSON-объектом'
    };
  }

  // 1. Check Anti-Replay (timestamp & nonce)
  const replayRes = checkReplay({
    nonce: envelope.nonce,
    timestamp: envelope.timestamp,
    maxSkewSeconds
  });
  if (!replayRes.valid) {
    return {
      success: false,
      statusCode: 403,
      error: replayRes.error,
      reason: replayRes.reason
    };
  }

  // 2. Validate Client Public Key
  const clientPublicKey = envelope.clientPublicKey || envelope.clientPubKey;
  if (!clientPublicKey || typeof clientPublicKey !== 'string' || !clientPublicKey.includes('BEGIN PUBLIC KEY')) {
    return {
      success: false,
      statusCode: 403,
      error: 'INVALID_CLIENT_KEY',
      reason: 'В запросе отсутствует валидный открытый ключ RSA клиента (clientPublicKey / clientPubKey)'
    };
  }

  try {
    const parsedKey = crypto.createPublicKey(clientPublicKey);
    if (parsedKey.asymmetricKeyType !== 'rsa') {
      return {
        success: false,
        statusCode: 403,
        error: 'INVALID_CLIENT_KEY',
        reason: 'Открытый ключ клиента не является ключом RSA'
      };
    }
  } catch (_) {
    return {
      success: false,
      statusCode: 403,
      error: 'INVALID_CLIENT_KEY',
      reason: 'Невалидный или поврежденный открытый ключ RSA клиента'
    };
  }

  // 3. Verify RSA Digital Signature
  if (!envelope.signature || typeof envelope.signature !== 'string') {
    return {
      success: false,
      statusCode: 403,
      error: 'SIGNATURE_INVALID',
      reason: 'Цифровая подпись RSA отсутствует в запросе'
    };
  }

  const signedContent1 = `${envelope.timestamp}.${envelope.nonce}.${envelope.ciphertext}`;
  const tagVal = envelope.tag || envelope.authTag || '';
  const ivVal = envelope.iv || '';
  const hashContent = `${envelope.ciphertext}${ivVal}${tagVal}${envelope.timestamp}${envelope.nonce}`;
  const signedContent2 = crypto.createHash('sha256').update(hashContent, 'utf8').digest('hex');

  const isSigValid = verifySignature(clientPublicKey, signedContent1, envelope.signature) ||
                     verifySignature(clientPublicKey, signedContent2, envelope.signature) ||
                     verifySignature(clientPublicKey, hashContent, envelope.signature);

  if (!isSigValid) {
    return {
      success: false,
      statusCode: 403,
      error: 'SIGNATURE_INVALID',
      reason: 'Недействительная цифровая подпись RSA: обнаружена модификация или подмена данных полезной нагрузки'
    };
  }

  // 4. Resolve session key or decrypt hybrid payload
  let payload;
  const challengeToken = envelope.challengeToken || envelope.sessionId || options.challengeToken;
  let challengeRecord = null;

  if (challengeToken) {
    const chRes = verifyAndConsumeChallenge(challengeToken, envelope.challengeAnswer, {
      key: envelope.key,
      hwid: envelope.hwid,
      appId: envelope.appId || options.appId,
      appSlug: envelope.appSlug || options.appSlug
    });
    if (!chRes.valid) {
      return {
        success: false,
        statusCode: 403,
        error: chRes.error,
        reason: chRes.reason
      };
    }
    challengeRecord = chRes.record;
  } else if (options.requireChallenge) {
    return {
      success: false,
      statusCode: 403,
      error: 'CHALLENGE_EXPIRED_OR_NOT_FOUND',
      reason: 'Challenge-токен обязателен для выполнения защищенного запроса'
    };
  }

  // Decryption step
  try {
    if (options.sessionKey) {
      payload = decryptWithSessionKey(options.sessionKey, {
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        authTag: envelope.authTag || envelope.tag
      });
    } else if (challengeRecord && challengeRecord.appSecret) {
      const derivedKey = deriveSessionKey(challengeRecord.appSecret, challengeRecord.token);
      payload = decryptWithSessionKey(derivedKey, {
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        authTag: envelope.authTag || envelope.tag
      });
    } else if (options.appSecret && challengeToken) {
      const derivedKey = deriveSessionKey(options.appSecret, challengeToken);
      payload = decryptWithSessionKey(derivedKey, {
        ciphertext: envelope.ciphertext,
        iv: envelope.iv,
        authTag: envelope.authTag || envelope.tag
      });
    } else if (envelope.encryptedKey) {
      payload = decryptPayload(serverPrivKey, {
        encryptedKey: envelope.encryptedKey,
        iv: envelope.iv,
        tag: envelope.tag || envelope.authTag,
        ciphertext: envelope.ciphertext
      });
    } else {
      return {
        success: false,
        statusCode: 403,
        error: 'CIPHERTEXT_TAMPERED',
        reason: 'Отсутствуют необходимые ключи для расшифровки полезной нагрузки'
      };
    }
  } catch (err) {
    return {
      success: false,
      statusCode: 403,
      error: 'CIPHERTEXT_TAMPERED',
      reason: `Сбой расшифровки полезной нагрузки (нарушена целостность шифротекста или аутентификационного тега): ${err.message}`
    };
  }

  // 5. If challenge response was inside the decrypted payload, verify it
  if (envelope.challengeId || payload.challengeId) {
    const chId = envelope.challengeId || payload.challengeId;
    const chAnswer = envelope.challengeAnswer || payload.challengeAnswer;
    const chRes = verifyAndConsumeChallenge(chId, chAnswer, {
      key: payload.key,
      hwid: payload.hwid,
      appSlug: payload.appSlug,
      appId: payload.appId
    });
    if (!chRes.valid) {
      return {
        success: false,
        statusCode: 403,
        error: chRes.error,
        reason: chRes.reason
      };
    }
  }

  return {
    success: true,
    payload,
    clientPublicKey,
    timestamp: envelope.timestamp,
    nonce: envelope.nonce,
    challengeRecord
  };
}

/**
 * Creates a signed and encrypted response from the server back to the client using Hybrid RSA.
 * @param {string} clientPublicKeyPem
 * @param {object} responseData
 * @param {string} [serverPrivateKeyPem]
 * @returns {object} secure response envelope
 */
function packSecureResponse(clientPublicKeyPem, responseData, serverPrivateKeyPem = null) {
  const serverKey = serverPrivateKeyPem || getServerPrivateKey();
  const timestamp = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(16).toString('hex');

  // Encrypt response with client's RSA public key
  const encrypted = encryptPayload(clientPublicKeyPem, responseData);

  // Sign with server's RSA private key
  const signedContent = `${timestamp}.${nonce}.${encrypted.ciphertext}`;
  const signature = signData(serverKey, signedContent);

  return {
    isEncrypted: true,
    version: '1.0',
    timestamp,
    nonce,
    encryptedKey: encrypted.encryptedKey,
    iv: encrypted.iv,
    authTag: encrypted.tag,
    tag: encrypted.tag,
    ciphertext: encrypted.ciphertext,
    signature,
    serverPublicKey: getServerPublicKey()
  };
}

/**
 * Creates a signed and encrypted response from the server back to the client using the symmetric session key.
 * @param {object} params
 * @param {Buffer|string} params.sessionKey
 * @param {object} params.responseData
 * @param {string} [params.serverPrivateKeyPem]
 * @returns {object} secure response envelope
 */
function packSessionResponse({ sessionKey, responseData, serverPrivateKeyPem = null }) {
  const serverKey = serverPrivateKeyPem || getServerPrivateKey();
  const timestamp = Math.floor(Date.now() / 1000);
  const nonce = crypto.randomBytes(16).toString('hex');

  const enc = encryptWithSessionKey(sessionKey, responseData);
  const signedContent = `${timestamp}.${nonce}.${enc.ciphertext}`;
  const signature = signData(serverKey, signedContent);

  return {
    isEncrypted: true,
    version: '1.0',
    timestamp,
    nonce,
    iv: enc.iv,
    authTag: enc.authTag,
    tag: enc.authTag,
    ciphertext: enc.ciphertext,
    signature,
    serverPublicKey: getServerPublicKey()
  };
}

module.exports = {
  canonicalJson,
  initServerKeyPair,
  getServerPublicKey,
  getServerPrivateKey,
  setServerKeyPair,
  encryptPayload,
  decryptPayload,
  deriveSessionKey,
  encryptWithSessionKey,
  decryptWithSessionKey,
  signData,
  verifySignature,
  checkReplay,
  resetReplayCache,
  createChallenge,
  getChallengeRecord,
  computeChallengeAnswer,
  verifyAndConsumeChallenge,
  resetChallengeStore,
  verifyAndUnpackEnvelope,
  packSecureResponse,
  packSessionResponse
};

