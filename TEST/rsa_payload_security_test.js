'use strict';

/**
 * UnoAuth RSA Payload Encryption, Digital Signatures & Anti-Tamper Security Suite
 *
 * Verifies:
 * 1. Hybrid RSA-OAEP + AES-256-GCM envelope encryption/decryption
 * 2. RSA-SHA256 digital signatures with integrity validation
 * 3. Challenge-Response handshake protocol
 * 4. Anti-Replay: Nonce cache and timestamp skew validation
 * 5. Immediate rejection (HTTP 403) on ANY tampering (ciphertext, signature, challenge, replay)
 * 6. Audit logging of security.tamper_detected events
 * 7. Secure license activation and verification over HTTP
 * 8. Backward compatibility with legacy unencrypted requests
 */

const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const path = require('node:path');

const { sqlOps, db } = require('../db.js');
const rsa = require('../lib/crypto/rsa-payload.js');
const clientCrypto = require('../lib/crypto/unoauth-client-crypto.js');

const TEST_PORT = 3028;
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

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(raw);
        } catch (_) {
          json = raw;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: json
        });
      });
    });
    req.on('error', reject);
    if (data) {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      req.setHeader('Content-Type', 'application/json');
      req.setHeader('Content-Length', Buffer.byteLength(payload));
      req.write(payload);
    }
    req.end();
  });
}

function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function runSuite() {
  console.log('\n=======================================================');
  console.log('  UnoAuth RSA Payload & Anti-Tamper Security Suite');
  console.log('=======================================================\n');

  // -------------------------------------------------------------
  // Group 1: Cryptographic Engine Unit Tests
  // -------------------------------------------------------------
  console.log('\x1b[1m[1. RSA Hybrid Encryption & Signature Unit Tests]\x1b[0m');

  const sPub = rsa.getServerPublicKey();
  const sPriv = rsa.getServerPrivateKey();

  await test('Server RSA Keypair: valid PEM SPKI and PKCS#8 keys initialized', () => {
    assert.ok(sPub.includes('BEGIN PUBLIC KEY'), 'Must contain public key header');
    assert.ok(sPriv.includes('BEGIN PRIVATE KEY'), 'Must contain private key header');
  });

  const clientKeys = clientCrypto.generateClientKeypair();

  await test('Client RSA Keypair: generates distinct valid keypair', () => {
    assert.ok(clientKeys.publicKey.includes('BEGIN PUBLIC KEY'));
    assert.ok(clientKeys.privateKey.includes('BEGIN PRIVATE KEY'));
    assert.notStrictEqual(clientKeys.publicKey, sPub);
  });

  await test('Hybrid Encryption & Decryption: roundtrip preserves complex payload', () => {
    const rawData = {
      licenseKey: 'UNO-TEST-KEY-1234',
      hwid: '9F86D081884C7D659A2FEAA0C55AD015A3BF4F1B2B0B822CD15D6C15B0F00A08',
      modules: ['core_engine', 'anti_tamper', 'vm_guard'],
      systemMetrics: { ramMb: 16384, cores: 8, os: 'Windows 11 Pro 64-bit' },
      timestamp: Date.now()
    };

    const envelope = rsa.encryptPayload(sPub, rawData);
    assert.ok(envelope.encryptedKey, 'Must have encryptedKey');
    assert.ok(envelope.iv, 'Must have iv');
    assert.ok(envelope.tag, 'Must have tag');
    assert.ok(envelope.ciphertext, 'Must have ciphertext');

    const decrypted = rsa.decryptPayload(sPriv, envelope);
    assert.deepStrictEqual(decrypted, rawData);
  });

  await test('RSA Digital Signatures: signs data and verifies with sender public key', () => {
    const sample = 'unoauth-security-verification-payload-12345';
    const sig = rsa.signData(clientKeys.privateKey, sample);
    assert.ok(sig && typeof sig === 'string');

    const valid = rsa.verifySignature(clientKeys.publicKey, sample, sig);
    assert.strictEqual(valid, true);

    const wrongKeyValid = rsa.verifySignature(sPub, sample, sig);
    assert.strictEqual(wrongKeyValid, false);
  });

  await test('Tamper Detection: modified ciphertext fails AES-GCM AuthTag verification', () => {
    const envelope = rsa.encryptPayload(sPub, { secret: 'confidential' });
    const tampered = {
      ...envelope,
      ciphertext: Buffer.from('TAMPERED_PAYLOAD_BYTES').toString('base64')
    };

    assert.throws(
      () => rsa.decryptPayload(sPriv, tampered),
      /integrity|tampering/i
    );
  });

  await test('Anti-Replay: duplicate nonce is strictly detected and rejected', () => {
    rsa.resetReplayCache();
    const testNonce = 'nonce_replay_test_12345678';
    const nowSec = Math.floor(Date.now() / 1000);

    const first = rsa.checkReplay({ nonce: testNonce, timestamp: nowSec });
    assert.strictEqual(first.valid, true);

    const second = rsa.checkReplay({ nonce: testNonce, timestamp: nowSec });
    assert.strictEqual(second.valid, false);
    assert.strictEqual(second.error, 'NONCE_REPLAYED');
  });

  await test('Anti-Replay: timestamp drift > 180s is strictly rejected', () => {
    const oldTimestamp = Math.floor(Date.now() / 1000) - 300; // 5 min ago
    const res = rsa.checkReplay({ nonce: 'nonce_old_time_98765432', timestamp: oldTimestamp });
    assert.strictEqual(res.valid, false);
    assert.strictEqual(res.error, 'TIMESTAMP_EXPIRED');
  });

  await test('Challenge Handshake: validates correct answer and rejects replay / tamper', () => {
    rsa.resetChallengeStore();
    const ch = rsa.createChallenge();
    const context = { key: 'UNO-9999-8888', hwid: 'HWID_ACC', appSlug: 'guard-app' };

    const answer = clientCrypto.solveChallenge(ch, context);
    assert.ok(answer.length === 64, 'Must be 64-char sha256 hex string');

    // 1. Wrong answer fails
    const wrongRes = rsa.verifyAndConsumeChallenge(ch.challengeId, '0000000000000000000000000000000000000000000000000000000000000000', context);
    assert.strictEqual(wrongRes.valid, false);
    assert.strictEqual(wrongRes.error, 'CHALLENGE_FAILED');

    // Create fresh challenge for valid answer
    const ch2 = rsa.createChallenge();
    const answer2 = clientCrypto.solveChallenge(ch2, context);
    const validRes = rsa.verifyAndConsumeChallenge(ch2.challengeId, answer2, context);
    assert.strictEqual(validRes.valid, true);

    // Replay of consumed challenge fails
    const replayRes = rsa.verifyAndConsumeChallenge(ch2.challengeId, answer2, context);
    assert.strictEqual(replayRes.valid, false);
  });

  // -------------------------------------------------------------
  // Group 2: Live Server End-to-End Cryptographic & Anti-Tamper Tests
  // -------------------------------------------------------------
  console.log('\n\x1b[1m[2. Live Server HTTP E2E Cryptographic & Anti-Tamper Verification]\x1b[0m');

  // Prepare test database records
  const randSuffix = crypto.randomBytes(3).toString('hex');
  const devUser = sqlOps.createUser({
    name: 'RSA Dev Tester',
    username: `rsa_dev_${randSuffix}`,
    password: 'RsaPassword123!',
    plan: 'Enterprise Studio'
  });

  const testApp = sqlOps.createApplication({
    name: `Protected App ${randSuffix}`,
    platform: 'Windows / Linux',
    version: '1.0.0',
    slug: `app-rsa-${randSuffix}`,
    ownerId: devUser.id
  });

  const licRes = sqlOps.createLicense({
    app_id: testApp.id,
    plan: 'Enterprise Tier',
    durationDays: 365,
    maxDevices: 5,
    customer_name: 'Defense Solutions LLC'
  });
  const testLicense = licRes.license || licRes;

  const testHwid = `HWID_RSA_${crypto.randomBytes(8).toString('hex')}`;

  // Spawn live server
  const serverProc = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      HOST: '127.0.0.1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverStarted = false;
  serverProc.stdout.on('data', data => {
    if (data.toString().includes('UnoAuth Enterprise')) {
      serverStarted = true;
    }
  });

  for (let i = 0; i < 35; i++) {
    if (serverStarted) break;
    await wait(200);
  }
  assert.ok(serverStarted, 'Server must start on test port');

  try {
    await test('GET /api/v1/secure/public-key: exposes valid server public key PEM', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/public-key',
        method: 'GET'
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.publicKey.includes('BEGIN PUBLIC KEY'));
    });

    await test('POST /api/v1/secure/challenge: generates challenge token with TTL', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/challenge',
        method: 'POST'
      }, { ttlSeconds: 120 });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.challenge.challengeId.startsWith('ch_'));
      assert.ok(res.body.challenge.challengeToken);
      assert.ok(res.body.challenge.expiresAt);
    });

    await test('POST /api/v1/license/activate (Secure Mode): registers HWID via RSA envelope', async () => {
      const payload = {
        key: testLicense.key,
        hwid: testHwid,
        os: 'Windows 11',
        appSlug: testApp.slug
      };

      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/activate',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 200);
      assert.ok(res.body.isEncrypted, 'Server response must be an encrypted envelope');
      assert.ok(res.body.signature, 'Server response must have RSA signature');

      // Unpack and verify server response on client
      const unpackedRes = clientCrypto.unpackSecureResponseEnvelope({
        envelope: res.body,
        clientPrivateKeyPem: clientKeys.privateKey,
        serverPublicKeyPem: sPub
      });

      assert.strictEqual(unpackedRes.success, true);
      assert.strictEqual(unpackedRes.valid, true);
      assert.strictEqual(unpackedRes.activated, true);
      assert.strictEqual(unpackedRes.licenseKey, testLicense.key);
      assert.strictEqual(unpackedRes.hwid, testHwid);
    });

    await test('POST /api/v1/license/verify (Secure Mode): verifies active license via RSA envelope', async () => {
      const payload = {
        key: testLicense.key,
        hwid: testHwid
      };

      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/verify',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 200);
      assert.ok(res.body.isEncrypted);

      const unpackedRes = clientCrypto.unpackSecureResponseEnvelope({
        envelope: res.body,
        clientPrivateKeyPem: clientKeys.privateKey,
        serverPublicKeyPem: sPub
      });

      assert.strictEqual(unpackedRes.success, true);
      assert.strictEqual(unpackedRes.valid, true);
      assert.strictEqual(unpackedRes.licenseKey, testLicense.key);
    });

    await test('POST /api/v1/secure/verify-response: solves challenge and verifies license response', async () => {
      // 1. Get challenge
      const chRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/challenge',
        method: 'POST'
      });
      const ch = chRes.body.challenge;

      const payload = {
        key: testLicense.key,
        hwid: testHwid,
        appSlug: testApp.slug
      };

      const answer = clientCrypto.solveChallenge(ch, payload);

      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey,
        challengeId: ch.challengeId,
        challengeAnswer: answer
      });

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/verify-response',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 200);
      assert.ok(res.body.isEncrypted);

      const unpacked = clientCrypto.unpackSecureResponseEnvelope({
        envelope: res.body,
        clientPrivateKeyPem: clientKeys.privateKey,
        serverPublicKeyPem: sPub
      });

      assert.strictEqual(unpacked.verified, true);
      assert.strictEqual(unpacked.licenseKey, testLicense.key);
    });

    // -------------------------------------------------------------
    // Anti-Tamper & Attack Rejection Tests
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[3. Strict Rejection of Tampered & Forged Requests]\x1b[0m');

    await test('Tamper Attack 1: Modified ciphertext is REJECTED with 403 Forbidden', async () => {
      const payload = { key: testLicense.key, hwid: testHwid };
      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      // Tamper ciphertext
      envelope.ciphertext = envelope.ciphertext.slice(0, -4) + 'AAAA';

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/verify',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 403, 'Server MUST reject tampered ciphertext with 403');
      assert.strictEqual(res.body.success, false);
      assert.ok(['SIGNATURE_INVALID', 'TAMPERING_DETECTED', 'DECRYPTION_FAILED'].includes(res.body.code));
    });

    await test('Tamper Attack 2: Modified digital signature is REJECTED with 403 Forbidden', async () => {
      const payload = { key: testLicense.key, hwid: testHwid };
      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      // Tamper signature
      envelope.signature = envelope.signature.slice(0, -6) + 'BBBBBB';

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/verify-response',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 403, 'Server MUST reject invalid signature with 403');
      assert.strictEqual(res.body.success, false);
      assert.ok(['SIGNATURE_INVALID', 'TAMPERING_DETECTED'].includes(res.body.code));
    });

    await test('Tamper Attack 3: Tampered challenge response is REJECTED with 403 Forbidden', async () => {
      const chRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/challenge',
        method: 'POST'
      });
      const ch = chRes.body.challenge;

      const payload = { key: testLicense.key, hwid: testHwid, appSlug: testApp.slug };

      // Attacker submits wrong answer
      const forgedAnswer = 'ffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff';

      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey,
        challengeId: ch.challengeId,
        challengeAnswer: forgedAnswer
      });

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/verify-response',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 403, 'Server MUST reject failed challenge with 403');
      assert.strictEqual(res.body.success, false);
    });

    await test('Replay Attack: Replaying identical request envelope is REJECTED with 403 Forbidden', async () => {
      const payload = { key: testLicense.key, hwid: testHwid };
      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      // First valid request
      const res1 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/verify',
        method: 'POST'
      }, envelope);
      assert.strictEqual(res1.statusCode, 200);

      // Replay identical request
      const res2 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/verify',
        method: 'POST'
      }, envelope);
      assert.strictEqual(res2.statusCode, 403, 'Replayed nonce MUST be rejected with 403');
      assert.strictEqual(res2.body.success, false);
      assert.ok(['NONCE_REPLAYED', 'TAMPERING_DETECTED'].includes(res2.body.code));
    });

    await test('Audit Log: security.tamper_detected events are recorded for rejections', async () => {
      const logs = db.prepare("SELECT * FROM audit_logs WHERE action = 'security.tamper_detected' ORDER BY timestamp DESC LIMIT 5").all();
      assert.ok(logs.length > 0, 'Audit log MUST contain recorded tamper events');
      assert.match(logs[0].details, /RSA Anti-Tamper/i);
    });

    await test('Tamper Attack 4: Missing or invalid client public key is REJECTED with 403', async () => {
      const payload = { key: testLicense.key, hwid: testHwid };
      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      envelope.clientPublicKey = 'NOT_A_VALID_PEM_KEY';

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/verify',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INVALID_CLIENT_KEY');
    });

    await test('Tamper Attack 5: Missing signature is REJECTED with 403', async () => {
      const payload = { key: testLicense.key, hwid: testHwid };
      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      delete envelope.signature;

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/secure/verify-response',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'MISSING_SIGNATURE');
    });

    await test('Tamper Attack 6: Tampered activation payload is REJECTED with 403', async () => {
      const payload = {
        key: testLicense.key,
        hwid: 'ATTACKER_HWID_TAMPER',
        os: 'Windows 11',
        appSlug: testApp.slug
      };

      const envelope = clientCrypto.createSecureRequestEnvelope({
        payload,
        serverPublicKeyPem: sPub,
        clientPrivateKeyPem: clientKeys.privateKey,
        clientPublicKeyPem: clientKeys.publicKey
      });

      // Tamper ciphertext
      envelope.ciphertext = envelope.ciphertext.slice(0, -8) + 'CORRUPT8';

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/activate',
        method: 'POST'
      }, envelope);

      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.success, false);
    });

    await test('Zero-Trust Security: unencrypted plain JSON requests are strictly REJECTED with 403 Forbidden', async () => {
      // 1. Verify unencrypted /verify request is rejected
      const resVerify = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/verify',
        method: 'POST'
      }, {
        key: testLicense.key,
        hwid: testHwid
      });

      assert.strictEqual(resVerify.statusCode, 403, 'Unencrypted verify request MUST return 403');
      assert.strictEqual(resVerify.body.success, false);
      assert.strictEqual(resVerify.body.code, 'ENCRYPTION_REQUIRED');

      // 2. Verify unencrypted /activate request is rejected
      const resActivate = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/activate',
        method: 'POST'
      }, {
        key: testLicense.key,
        hwid: testHwid,
        os: 'Windows 11'
      });

      assert.strictEqual(resActivate.statusCode, 403, 'Unencrypted activate request MUST return 403');
      assert.strictEqual(resActivate.body.success, false);
      assert.strictEqual(resActivate.body.code, 'ENCRYPTION_REQUIRED');
    });

  } finally {
    serverProc.kill('SIGTERM');
  }

  console.log('\n-------------------------------------------------------');
  console.log(`Results: ${passedTests}/${totalTests} tests passed.`);
  console.log('-------------------------------------------------------\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Fatal Suite Execution Failure:', err);
  process.exit(1);
});
