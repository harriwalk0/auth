'use strict';

/**
 * UnoAuth Client Cryptographic SDK Helper
 *
 * Standalone client module for protected software, CLI and automated tests:
 * - Generates client RSA keypairs
 * - Encrypts payloads with Server RSA Public Key (RSA-OAEP + AES-256-GCM)
 * - Digitally signs client requests with Client RSA Private Key (RSA-SHA256)
 * - Verifies Server RSA Digital Signatures on responses to prevent MITM tampering
 * - Solves server challenge-response tasks
 *
 * Zero external dependencies (node:crypto native).
 */

const crypto = require('node:crypto');
const {
  encryptPayload,
  decryptPayload,
  decryptWithSessionKey,
  signData,
  verifySignature,
  computeChallengeAnswer
} = require('./rsa-payload.js');

/**
 * Generates an RSA-2048 keypair for a client application or device
 * @returns {object} { publicKey, privateKey } in PEM format
 */
function generateClientKeypair() {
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

  return { publicKey, privateKey };
}

/**
 * Packs and signs a secure client payload envelope for transmission to UnoAuth server.
 *
 * @param {object} params
 * @param {object} params.payload - raw payload data (e.g. { key, hwid, appSlug, os, ... })
 * @param {string} params.serverPublicKeyPem - server's RSA public key PEM
 * @param {string} params.clientPrivateKeyPem - client's RSA private key PEM for signing
 * @param {string} params.clientPublicKeyPem - client's RSA public key PEM for server to verify
 * @param {string} [params.challengeId] - optional server challenge ID
 * @param {string} [params.challengeAnswer] - optional computed challenge response
 * @param {string} [params.nonce] - optional custom nonce (generated if omitted)
 * @param {number} [params.timestamp] - optional custom timestamp in seconds (now if omitted)
 * @returns {object} complete secure request envelope
 */
function createSecureRequestEnvelope({
  payload,
  serverPublicKeyPem,
  clientPrivateKeyPem,
  clientPublicKeyPem,
  challengeId = null,
  challengeToken = null,
  challengeAnswer = null,
  nonce = null,
  timestamp = null
}) {
  if (!serverPublicKeyPem) {
    throw new Error('serverPublicKeyPem is required to encrypt the envelope');
  }
  if (!clientPrivateKeyPem || !clientPublicKeyPem) {
    throw new Error('clientPrivateKeyPem and clientPublicKeyPem are required for signing');
  }

  const ts = timestamp !== null && timestamp !== undefined
    ? timestamp
    : Math.floor(Date.now() / 1000);
  const n = nonce || crypto.randomBytes(16).toString('hex');

  const activeChallenge = challengeToken || challengeId;

  // Inject challenge parameters into payload if provided
  const mergedPayload = { ...payload };
  if (activeChallenge) {
    mergedPayload.challengeId = activeChallenge;
    mergedPayload.challengeToken = activeChallenge;
  }
  if (challengeAnswer) {
    mergedPayload.challengeAnswer = challengeAnswer;
  }

  // Hybrid RSA-OAEP + AES-GCM encryption
  const encrypted = encryptPayload(serverPublicKeyPem, mergedPayload);

  // Digital signature over timestamp.nonce.ciphertext
  const signedData = `${ts}.${n}.${encrypted.ciphertext}`;
  const signature = signData(clientPrivateKeyPem, signedData);

  const envelope = {
    isEncrypted: true,
    version: '1.0',
    timestamp: ts,
    nonce: n,
    clientPublicKey: clientPublicKeyPem,
    encryptedKey: encrypted.encryptedKey,
    iv: encrypted.iv,
    tag: encrypted.tag,
    ciphertext: encrypted.ciphertext,
    signature
  };

  if (activeChallenge) {
    envelope.challengeId = activeChallenge;
    envelope.challengeToken = activeChallenge;
  }
  if (challengeAnswer) {
    envelope.challengeAnswer = challengeAnswer;
  }

  return envelope;
}

/**
 * Unpacks and verifies a secure response from the server.
 * Ensures the response is authentic, signed by the server, and un-tampered.
 *
 * @param {object} params
 * @param {object} params.envelope - response envelope from server
 * @param {string} params.clientPrivateKeyPem - client's RSA private key to decrypt
 * @param {string} params.serverPublicKeyPem - server's RSA public key to verify signature
 * @returns {object} decrypted payload
 */
function unpackSecureResponseEnvelope(arg1, arg2, arg3) {
  let envelope, clientPrivateKeyPem, serverPublicKeyPem, sessionKey;
  if (arg1 && typeof arg1 === 'object' && (arg1.envelope || arg1.clientPrivateKeyPem)) {
    envelope = arg1.envelope || arg1;
    clientPrivateKeyPem = arg1.clientPrivateKeyPem;
    serverPublicKeyPem = arg1.serverPublicKeyPem;
    sessionKey = arg1.sessionKey || null;
  } else {
    envelope = arg1;
    clientPrivateKeyPem = arg2;
    serverPublicKeyPem = arg3;
    sessionKey = null;
  }
  if (!envelope || !envelope.isEncrypted) {
    throw new Error('Server response is not an encrypted envelope');
  }
  if (!serverPublicKeyPem) {
    throw new Error('serverPublicKeyPem is required to verify the authenticity of the server response');
  }

  // 1. Verify server's RSA signature
  const signedContent = `${envelope.timestamp}.${envelope.nonce}.${envelope.ciphertext}`;
  const isSigValid = verifySignature(serverPublicKeyPem, signedContent, envelope.signature);
  if (!isSigValid) {
    throw new Error('[MITM Detection] Server signature invalid! The response was tampered with or intercepted by a third party.');
  }

  // 2. Decrypt response payload
  let decrypted;
  if (envelope.encryptedKey && clientPrivateKeyPem) {
    decrypted = decryptPayload(clientPrivateKeyPem, {
      encryptedKey: envelope.encryptedKey,
      iv: envelope.iv,
      tag: envelope.tag || envelope.authTag,
      ciphertext: envelope.ciphertext
    });
  } else if (sessionKey) {
    decrypted = decryptWithSessionKey(sessionKey, {
      ciphertext: envelope.ciphertext,
      iv: envelope.iv,
      authTag: envelope.authTag || envelope.tag,
      tag: envelope.tag || envelope.authTag
    });
  } else {
    decrypted = decryptPayload(clientPrivateKeyPem, {
      encryptedKey: envelope.encryptedKey,
      iv: envelope.iv,
      tag: envelope.tag || envelope.authTag,
      ciphertext: envelope.ciphertext
    });
  }

  return decrypted;
}

/**
 * Solves a server challenge
 * @param {object} challenge - { challengeId, challengeToken }
 * @param {object} context - { key, hwid, appSlug }
 * @returns {string} computed hex answer
 */
function solveChallenge(challenge, context) {
  if (!challenge || !challenge.challengeToken) {
    throw new Error('Invalid challenge object: challengeToken missing');
  }
  return computeChallengeAnswer(challenge.challengeToken, context);
}

module.exports = {
  generateClientKeypair,
  createSecureRequestEnvelope,
  unpackSecureResponseEnvelope,
  solveChallenge
};
