/**
 * UnoAuth — Google reCAPTCHA Verification & Security Test Suite
 * 
 * Tests:
 * 1. Missing captcha token -> rejection (400 Bad Request)
 * 2. Invalid captcha token -> rejection from Google API
 * 3. Valid captcha token (Mock & Live Google API) -> successful verification
 * 4. Replay attack defense -> reusing token rejected
 * 5. Google verification API timeout / network error handling
 * 6. Hostname verification (allowed vs mismatched hostname)
 * 7. Public config endpoint -> exposes site key, NEVER secret key
 * 8. End-to-end Auth Endpoints Protection:
 *    - POST /api/auth/register with valid captcha -> 201 Created
 *    - POST /api/auth/register without captcha -> 400 Bad Request
 *    - POST /api/auth/login with valid captcha -> 200 OK + JWT session
 *    - POST /api/auth/login without captcha -> 400 Bad Request
 * 9. Authorized endpoints (GET /api/auth/me, GET /api/licenses, etc.) DO NOT require captcha
 */

const assert = require('node:assert');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { 
  verifyRecaptcha, 
  getRecaptchaPublicConfig, 
  resetReplayCache, 
  DEFAULT_SITE_KEY 
} = require('../recaptcha.js');
const { sqlOps } = require('../db.js');

const GOOGLE_OFFICIAL_TEST_SECRET = '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe';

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

async function runTests() {
  console.log('\n=======================================================');
  console.log('  UnoAuth Google reCAPTCHA Security Test Suite');
  console.log('=======================================================\n');

  // --------------------------------------------------------------------------
  // Group 1: Unit Tests for verifyRecaptcha & Error Mapping
  // --------------------------------------------------------------------------
  console.log('\x1b[1m[1. Module Unit Tests & Error Code Mapping]\x1b[0m');

  resetReplayCache();

  await test('Missing captcha token is rejected with user-friendly error', async () => {
    const res1 = await verifyRecaptcha('', null, { secretKey: 'dummy_secret' });
    assert.strictEqual(res1.success, false);
    assert.strictEqual(res1.errorCode, 'missing-input-response');
    assert.ok(res1.error.includes('отсутствует токен капчи') || res1.error.includes('подтвердите'));

    const res2 = await verifyRecaptcha(null, null, { secretKey: 'dummy_secret' });
    assert.strictEqual(res2.success, false);

    const res3 = await verifyRecaptcha('   ', null, { secretKey: 'dummy_secret' });
    assert.strictEqual(res3.success, false);
  });

  await test('Missing secret key returns configuration error', async () => {
    const savedEnv = process.env.RECAPTCHA_SECRET_KEY;
    const savedUnauth = process.env.UNAUTH_RECAPTCHA_SECRET_KEY;
    delete process.env.RECAPTCHA_SECRET_KEY;
    delete process.env.UNAUTH_RECAPTCHA_SECRET_KEY;

    const res = await verifyRecaptcha('token123', null, { secretKey: null });
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.errorCode, 'missing-input-secret');

    // Restore
    if (savedEnv) process.env.RECAPTCHA_SECRET_KEY = savedEnv;
    if (savedUnauth) process.env.UNAUTH_RECAPTCHA_SECRET_KEY = savedUnauth;
  });

  await test('Valid captcha token succeeds via mock Google endpoint', async () => {
    const mockFetch = async (url, opts) => {
      assert.strictEqual(url, 'https://www.google.com/recaptcha/api/siteverify');
      assert.strictEqual(opts.method, 'POST');
      assert.ok(opts.body.includes('secret=test_secret_123'));
      assert.ok(opts.body.includes('response=valid_token_xyz'));

      return {
        ok: true,
        status: 200,
        json: async () => ({
          success: true,
          challenge_ts: '2026-09-20T00:00:00Z',
          hostname: 'localhost'
        })
      };
    };

    const res = await verifyRecaptcha('valid_token_xyz', null, {
      secretKey: 'test_secret_123',
      fetchImpl: mockFetch
    });

    assert.strictEqual(res.success, true);
    assert.strictEqual(res.hostname, 'localhost');
  });

  await test('Live Google verification endpoint accepts official Google test credentials', async () => {
    const liveRes = await verifyRecaptcha('live_test_token_' + Date.now(), null, {
      secretKey: GOOGLE_OFFICIAL_TEST_SECRET
    });

    assert.strictEqual(liveRes.success, true);
    assert.strictEqual(liveRes.hostname, 'testkey.google.com');
  });

  await test('Replay protection rejects token used multiple times', async () => {
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({ success: true, challenge_ts: '2026-09-20T00:00:00Z', hostname: 'localhost' })
    });

    const uniqueToken = 'single_use_token_' + Date.now();

    // First use: success
    const res1 = await verifyRecaptcha(uniqueToken, null, {
      secretKey: 'test_secret_123',
      fetchImpl: mockFetch
    });
    assert.strictEqual(res1.success, true);

    // Second use: must be blocked by replay defense
    const res2 = await verifyRecaptcha(uniqueToken, null, {
      secretKey: 'test_secret_123',
      fetchImpl: mockFetch
    });
    assert.strictEqual(res2.success, false);
    assert.strictEqual(res2.errorCode, 'timeout-or-duplicate');
  });

  await test('Invalid captcha token returns Google error message', async () => {
    const mockFetch = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: false,
        'error-codes': ['invalid-input-response']
      })
    });

    const res = await verifyRecaptcha('invalid_client_token', null, {
      secretKey: 'test_secret_123',
      fetchImpl: mockFetch
    });

    assert.strictEqual(res.success, false);
    assert.strictEqual(res.errorCode, 'invalid-input-response');
    assert.ok(res.error.includes('Недействительный токен капчи'));
  });

  await test('Google timeout or network abort is safely handled without throwing', async () => {
    const mockFetchTimeout = async () => {
      const err = new Error('The operation was aborted');
      err.name = 'AbortError';
      throw err;
    };

    const res = await verifyRecaptcha('some_token', null, {
      secretKey: 'test_secret_123',
      fetchImpl: mockFetchTimeout
    });

    assert.strictEqual(res.success, false);
    assert.strictEqual(res.errorCode, 'timeout');
    assert.ok(res.error.includes('Превышено время ожидания'));
  });

  await test('Hostname validation verifies expected hostname matches', async () => {
    const mockFetchHost = async () => ({
      ok: true,
      status: 200,
      json: async () => ({
        success: true,
        challenge_ts: '2026-09-20T00:00:00Z',
        hostname: 'malicious-phishing-domain.com'
      })
    });

    const res = await verifyRecaptcha('domain_token_1', null, {
      secretKey: 'test_secret_123',
      allowedHostnames: ['localhost', 'auth.unoauth.dev'],
      fetchImpl: mockFetchHost
    });

    assert.strictEqual(res.success, false);
    assert.strictEqual(res.errorCode, 'invalid-hostname');
  });

  // --------------------------------------------------------------------------
  // Group 2: Public Configuration & Security Integrity
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[2. Public Configuration Security]\x1b[0m');

  await test('getRecaptchaPublicConfig returns siteKey and enabled status', () => {
    const config = getRecaptchaPublicConfig();
    assert.ok(config.siteKey);
    assert.strictEqual(typeof config.enabled, 'boolean');
    // Ensure secretKey is NEVER in the public config
    assert.strictEqual(config.secretKey, undefined);
    assert.strictEqual(config.RECAPTCHA_SECRET_KEY, undefined);
  });

  // --------------------------------------------------------------------------
  // Group 3: HTTP Server Integration Tests
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[3. Server Endpoints & Protected vs Authorized Routes]\x1b[0m');

  const TEST_PORT = 3199;
  let serverProcess = null;

  // Start test server configured with Google official test keys
  await new Promise((resolve, reject) => {
    let started = false;
    serverProcess = spawn(process.execPath, ['server.js'], {
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        NODE_ENV: 'test',
        RECAPTCHA_SITE_KEY: DEFAULT_SITE_KEY,
        RECAPTCHA_SECRET_KEY: GOOGLE_OFFICIAL_TEST_SECRET
      },
      stdio: 'pipe'
    });

    serverProcess.stdout.on('data', (d) => {
      const str = d.toString();
      if (str.includes('UnoAuth Enterprise SQL Server is running') || str.includes(String(TEST_PORT))) {
        if (!started) {
          started = true;
          resolve();
        }
      }
    });

    serverProcess.stderr.on('data', () => {});
    serverProcess.on('error', reject);

    setTimeout(() => {
      if (!started) resolve();
    }, 3000);
  });

  const baseUrl = `http://127.0.0.1:${TEST_PORT}`;

  try {

    await test('GET /api/public/config exposes site key without secrets', async () => {
      const res = await fetch(`${baseUrl}/api/public/config`);
      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.recaptcha);
      assert.strictEqual(data.recaptcha.siteKey, DEFAULT_SITE_KEY);
      assert.strictEqual(data.recaptcha.secretKey, undefined);
      assert.strictEqual(JSON.stringify(data).includes(GOOGLE_OFFICIAL_TEST_SECRET), false, 'Secret key must never leak');
    });

    await test('POST /api/auth/login without captchaToken is rejected (400)', async () => {
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: 'admin',
          password: 'UnoAuth2026!'
        })
      });

      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.strictEqual(data.errorCode, 'missing-input-response');
    });

    await test('POST /api/auth/register without captchaToken is rejected (400)', async () => {
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Bot Attacker',
          username: 'bot_attacker',
          password: 'password123'
        })
      });

      assert.strictEqual(res.status, 400);
      const data = await res.json();
      assert.strictEqual(data.success, false);
      assert.strictEqual(data.errorCode, 'missing-input-response');
    });

    const testUsername = `recaptcha_dev_${Date.now()}`;
    const testUserPass = 'SecuredPassword2026!';

    await test('POST /api/auth/register with valid captchaToken creates user (201)', async () => {
      const validCaptchaToken = `valid_reg_token_${Date.now()}`;
      const res = await fetch(`${baseUrl}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'reCAPTCHA Verified Dev',
          username: testUsername,
          password: testUserPass,
          captchaToken: validCaptchaToken
        })
      });

      assert.strictEqual(res.status, 201);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.user);
      assert.strictEqual(data.user.username, testUsername);
      assert.ok(data.token);
    });

    await test('POST /api/auth/login with valid captchaToken logs in user (200)', async () => {
      const validCaptchaToken = `valid_login_token_${Date.now()}`;
      const res = await fetch(`${baseUrl}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: testUsername,
          password: testUserPass,
          captchaToken: validCaptchaToken
        })
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.strictEqual(data.success, true);
      assert.ok(data.user);
      assert.strictEqual(data.user.username, testUsername);
      assert.ok(data.token);
    });

    // Create session token directly in database to test authorized endpoints
    const adminUser = sqlOps.getUserById ? sqlOps.getUserById('usr-admin-01') : { id: 'usr-admin-01' };
    const sessionToken = sqlOps.createSession('usr-admin-01', 1);

    await test('Authorized endpoint GET /api/auth/me does NOT require captcha', async () => {
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { 'Authorization': `Bearer ${sessionToken}` }
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.ok(data.user);
      assert.strictEqual(data.user.id, 'usr-admin-01');
    });

    await test('Authorized endpoint GET /api/licenses does NOT require captcha', async () => {
      const res = await fetch(`${baseUrl}/api/licenses`, {
        headers: { 'Authorization': `Bearer ${sessionToken}` }
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data.data));
    });

    await test('Authorized endpoint GET /api/applications does NOT require captcha', async () => {
      const res = await fetch(`${baseUrl}/api/applications`, {
        headers: { 'Authorization': `Bearer ${sessionToken}` }
      });

      assert.strictEqual(res.status, 200);
      const data = await res.json();
      assert.ok(Array.isArray(data.data));
    });

  } finally {
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
    }
  }

  console.log('\n=======================================================');
  console.log(`  reCAPTCHA Tests Completed: ${passedTests}/${totalTests} Passed`);
  console.log('=======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal Test Runner Error:', err);
  process.exit(1);
});
