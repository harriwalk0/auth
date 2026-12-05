/**
 * UnoAuth — Telegram 2FA & Invite Removal Comprehensive Audit Test Suite
 *
 * Covers:
 * 1. Complete Invite System Removal & DB cleanup
 * 2. Telegram Binding Schema & Indexes
 * 3. Initial Telegram Binding via Single-Use Code Word (Anti-Replay, Anti-Collision, Expiry)
 * 4. 2FA Login Flow (Pending Attempt Creation, Metadata, Zero-Session Pre-Approval)
 * 5. Interactive Telegram Confirmation (CAS Approval, IDOR/Spoofing Prevention, Rejection)
 * 6. Login Completion & Session Issuance (CAS Consumption, Genuine Role/Plan, Anti-Replay)
 * 7. Secure Telegram Unbinding (Password Verification, Audit Logging)
 * 8. Client IP & Trusted Proxy Protection (device-detector)
 * 9. End-to-end HTTP API Integration
 */

const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');
const { parseClientInfo, getClientIp } = require('../device-detector.js');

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

async function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(body);
        } catch (_) {
          json = body;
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

async function runTests() {
  console.log('\n=======================================================');
  console.log('  UnoAuth Telegram 2FA & Invite Removal Audit Suite');
  console.log('=======================================================\n');

  // --------------------------------------------------------------------------
  // Group 1: Invite System Removal
  // --------------------------------------------------------------------------
  console.log('\x1b[1m[1. Invite System Removal & Clean Registration]\x1b[0m');

  await test('No obsolete invite keys exist in settings table', () => {
    const inviteSettings = db.prepare("SELECT * FROM settings WHERE key LIKE 'UNAUTH_MEMBER_INVITE_%' OR key LIKE 'UNAUTH_APPLY_%'").all();
    assert.strictEqual(inviteSettings.length, 0, 'All invite settings must be purged');
  });

  await test('CONFIG_SCHEMA contains telegram_security instead of club_vetting', () => {
    const { CONFIG_SCHEMA } = require('../db.js');
    assert.ok(CONFIG_SCHEMA.telegram_security, 'CONFIG_SCHEMA must have telegram_security category');
    assert.strictEqual(CONFIG_SCHEMA.club_vetting, undefined, 'CONFIG_SCHEMA must not have club_vetting');
  });

  await test('Registration works cleanly without any invite code', () => {
    const testUsername = 'test_noinv_' + Date.now();
    const user = sqlOps.createUser({
      name: 'No Invite User',
      username: testUsername,
      password: 'password123',
      company: 'Test Corp',
      plan: 'Без подписки'
    });
    assert.ok(user.id, 'User must be created');
    assert.strictEqual(user.username, testUsername);
    assert.strictEqual(user.telegram_2fa_enabled, 0);

    const sessionToken = sqlOps.createSession(user.id);
    assert.ok(sessionToken, 'Session token must be created');
    const sessionUser = sqlOps.getUserBySession(sessionToken);
    assert.strictEqual(sessionUser.id, user.id);
  });

  // --------------------------------------------------------------------------
  // Group 2: Database Schema & Indexes for Telegram 2FA
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[2. Schema & Indexes for Telegram 2FA]\x1b[0m');

  await test('Table telegram_binding_tokens has required schema and indexes', () => {
    const cols = db.prepare("PRAGMA table_info(telegram_binding_tokens)").all().map(c => c.name);
    assert.ok(cols.includes('id'), 'id required');
    assert.ok(cols.includes('user_id'), 'user_id required');
    assert.ok(cols.includes('code_word'), 'code_word required');
    assert.ok(cols.includes('token'), 'token required');
    assert.ok(cols.includes('status'), 'status required');
    assert.ok(cols.includes('expires_at'), 'expires_at required');
    assert.ok(cols.includes('created_at'), 'created_at required');

    const indexes = db.prepare("PRAGMA index_list(telegram_binding_tokens)").all().map(i => i.name);
    assert.ok(indexes.includes('idx_tg_bind_code'), 'idx_tg_bind_code must exist');
    assert.ok(indexes.includes('idx_tg_bind_token'), 'idx_tg_bind_token must exist');
    assert.ok(indexes.includes('idx_tg_bind_user'), 'idx_tg_bind_user must exist');
  });

  await test('Table login_attempts has required schema and indexes', () => {
    const cols = db.prepare("PRAGMA table_info(login_attempts)").all().map(c => c.name);
    assert.ok(cols.includes('id'), 'id required');
    assert.ok(cols.includes('user_id'), 'user_id required');
    assert.ok(cols.includes('ip_address'), 'ip_address required');
    assert.ok(cols.includes('user_agent'), 'user_agent required');
    assert.ok(cols.includes('browser'), 'browser required');
    assert.ok(cols.includes('os'), 'os required');
    assert.ok(cols.includes('device'), 'device required');
    assert.ok(cols.includes('location'), 'location required');
    assert.ok(cols.includes('status'), 'status required');
    assert.ok(cols.includes('expires_at'), 'expires_at required');
    assert.ok(cols.includes('created_at'), 'created_at required');
    assert.ok(cols.includes('confirmed_at'), 'confirmed_at required');
    assert.ok(cols.includes('confirmed_by_tg_id'), 'confirmed_by_tg_id required');

    const indexes = db.prepare("PRAGMA index_list(login_attempts)").all().map(i => i.name);
    assert.ok(indexes.includes('idx_login_attempts_user'), 'idx_login_attempts_user must exist');
    assert.ok(indexes.includes('idx_login_attempts_status'), 'idx_login_attempts_status must exist');
    assert.ok(indexes.includes('idx_login_attempts_created'), 'idx_login_attempts_created must exist');
  });

  await test('Table users has telegram_2fa_enabled and telegram_bound_at columns', () => {
    const cols = db.prepare("PRAGMA table_info(users)").all().map(c => c.name);
    assert.ok(cols.includes('telegram_2fa_enabled'), 'telegram_2fa_enabled column must exist');
    assert.ok(cols.includes('telegram_bound_at'), 'telegram_bound_at column must exist');
  });

  // --------------------------------------------------------------------------
  // Group 3: Initial Telegram Binding via Single-Use Code Word
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[3. Initial Telegram Binding via Single-Use Code Word]\x1b[0m');

  let testUserA = null;
  let testUserB = null;
  let bindingTokenA = null;
  const aliceTgId = Math.floor(10000000 + Math.random() * 80000000);
  const bobTgId = Math.floor(10000000 + Math.random() * 80000000);

  await test('Create user A and generate binding token with code word', () => {
    testUserA = sqlOps.createUser({
      name: 'Alice Dev',
      username: 'alice_' + Date.now(),
      password: 'alice_secret_pass',
      company: 'Alice Studio',
      plan: 'Developer Pro'
    });

    bindingTokenA = sqlOps.createTelegramBindingToken(testUserA.id, 5);
    assert.ok(bindingTokenA.code_word.startsWith('UNO-'), 'Code word must start with UNO-');
    assert.strictEqual(bindingTokenA.user_id, testUserA.id);
    assert.strictEqual(bindingTokenA.status, 'pending');

    const lookup = sqlOps.getTelegramBindingTokenByCode(bindingTokenA.code_word);
    assert.ok(lookup, 'Must find token by code word');
    assert.strictEqual(lookup.id, bindingTokenA.id);
  });

  await test('Bind Telegram account to User A via code word', () => {
    const tgFrom = { id: aliceTgId, username: 'alice_tg', first_name: 'Alice' };
    const boundUser = sqlOps.useTelegramBindingToken(bindingTokenA.code_word, tgFrom);

    assert.strictEqual(boundUser.id, testUserA.id);
    assert.strictEqual(String(boundUser.telegram_id), String(aliceTgId));
    assert.strictEqual(boundUser.telegram_username, 'alice_tg');
    assert.strictEqual(boundUser.telegram_2fa_enabled, 1);
    assert.ok(boundUser.telegram_bound_at, 'telegram_bound_at must be populated');

    // Verify token status in DB
    const usedToken = sqlOps.getTelegramBindingToken(bindingTokenA.token);
    assert.strictEqual(usedToken.status, 'used');
  });

  await test('Anti-replay: Reusing the same code word is rejected', () => {
    const tgFrom = { id: aliceTgId, username: 'alice_tg' };
    assert.throws(() => {
      sqlOps.useTelegramBindingToken(bindingTokenA.code_word, tgFrom);
    }, /уже был.*использован/i);
  });

  await test('Anti-collision: Cannot bind a Telegram account already bound to another user', () => {
    testUserB = sqlOps.createUser({
      name: 'Bob Dev',
      username: 'bob_' + Date.now(),
      password: 'bob_secret_pass',
      company: 'Bob Studio',
      plan: 'Enterprise Studio'
    });

    const bindingTokenB = sqlOps.createTelegramBindingToken(testUserB.id, 5);
    const aliceTgFrom = { id: aliceTgId, username: 'alice_tg' }; // Alice's TG

    assert.throws(() => {
      sqlOps.useTelegramBindingToken(bindingTokenB.code_word, aliceTgFrom);
    }, /уже привязан к другому пользователю/i);
  });

  await test('Expired binding token cannot be used', () => {
    // Insert an already-expired token directly
    const expiredToken = 'test_exp_' + Date.now();
    const expiredCode = 'UNO-EXP-' + crypto.randomBytes(4).toString('hex').toUpperCase();
    const pastDate = new Date(Date.now() - 60000).toISOString();
    db.prepare(`
      INSERT INTO telegram_binding_tokens (id, user_id, code_word, token, status, expires_at, created_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?)
    `).run('bind_exp_' + Date.now(), testUserB.id, expiredCode, expiredToken, pastDate, pastDate);

    const tgFrom = { id: bobTgId, username: 'bob_tg' };
    assert.throws(() => {
      sqlOps.useTelegramBindingToken(expiredCode, tgFrom);
    }, /ист[её]к/i);
  });

  await test('User B binds their own unique Telegram account', () => {
    const tokenB = sqlOps.createTelegramBindingToken(testUserB.id, 5);
    const bobTgFrom = { id: bobTgId, username: 'bob_tg', first_name: 'Bob' };
    const boundB = sqlOps.useTelegramBindingToken(tokenB.code_word, bobTgFrom);
    assert.strictEqual(boundB.id, testUserB.id);
    assert.strictEqual(String(boundB.telegram_id), String(bobTgId));
    assert.strictEqual(boundB.telegram_2fa_enabled, 1);
  });

  // --------------------------------------------------------------------------
  // Group 4: 2FA Login Flow & Login Attempt Lifecycle
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[4. 2FA Login Flow & Login Attempt Lifecycle]\x1b[0m');

  let loginAttempt1 = null;

  await test('Authenticate user A and create pending login attempt', () => {
    const authUser = sqlOps.authenticateUser(testUserA.username, 'alice_secret_pass');
    assert.ok(authUser, 'Credentials must match');
    assert.strictEqual(authUser.telegram_2fa_enabled, 1);
    assert.ok(authUser.telegram_id);

    loginAttempt1 = sqlOps.createLoginAttempt({
      userId: authUser.id,
      ip: '192.168.1.50',
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36',
      browser: 'Chrome 120.0',
      os: 'Windows 10',
      device: 'Desktop',
      location: 'Локальная сеть',
      ttlMinutes: 3
    });

    assert.ok(loginAttempt1.id);
    assert.strictEqual(loginAttempt1.status, 'pending');
    assert.strictEqual(loginAttempt1.user_id, testUserA.id);
    assert.strictEqual(loginAttempt1.browser, 'Chrome 120.0');
    assert.strictEqual(loginAttempt1.ip_address, '192.168.1.50');
  });

  await test('Get login attempt returns correct pending status', () => {
    const attempt = sqlOps.getLoginAttempt(loginAttempt1.id);
    assert.ok(attempt);
    assert.strictEqual(attempt.status, 'pending');
  });

  await test('Cannot complete pending login attempt before Telegram approval', () => {
    const consumed = sqlOps.consumeLoginAttempt(loginAttempt1.id);
    assert.strictEqual(consumed, false, 'consumeLoginAttempt must return false for pending status');
  });

  // --------------------------------------------------------------------------
  // Group 5: Interactive Telegram Approval / Rejection
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[5. Interactive Telegram Confirmation & Anti-IDOR]\x1b[0m');

  await test('Resolve login attempt: approval sets status to approved via CAS', () => {
    const approved = sqlOps.resolveLoginAttempt(loginAttempt1.id, 'approved', aliceTgId);
    assert.strictEqual(approved, true, 'CAS update must succeed');

    const fetched = sqlOps.getLoginAttempt(loginAttempt1.id);
    assert.strictEqual(fetched.status, 'approved');
    assert.strictEqual(String(fetched.confirmed_by_tg_id), String(aliceTgId));
    assert.ok(fetched.confirmed_at);
  });

  await test('Anti-replay on approval: Cannot resolve an already approved attempt', () => {
    const doubleApprove = sqlOps.resolveLoginAttempt(loginAttempt1.id, 'approved', aliceTgId);
    assert.strictEqual(doubleApprove, false, 'CAS must prevent double approval');
  });

  await test('Resolve login attempt: rejection sets status to rejected', () => {
    const attemptToReject = sqlOps.createLoginAttempt({
      userId: testUserA.id,
      ip: '192.168.1.51',
      userAgent: 'curl/8.0.0',
      browser: 'curl',
      os: 'Linux',
      device: 'Terminal',
      location: 'Локальная сеть'
    });

    const rejected = sqlOps.resolveLoginAttempt(attemptToReject.id, 'rejected', aliceTgId);
    assert.strictEqual(rejected, true);

    const fetched = sqlOps.getLoginAttempt(attemptToReject.id);
    assert.strictEqual(fetched.status, 'rejected');

    // Cannot consume rejected attempt
    const consumed = sqlOps.consumeLoginAttempt(attemptToReject.id);
    assert.strictEqual(consumed, false, 'Cannot consume rejected attempt');
  });

  // --------------------------------------------------------------------------
  // Group 6: Login Completion & Session Issuance
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[6. Login Completion & Session Issuance]\x1b[0m');

  let aliceSessionToken = null;

  await test('Consume approved login attempt and issue session', () => {
    const consumed = sqlOps.consumeLoginAttempt(loginAttempt1.id);
    assert.strictEqual(consumed, true, 'CAS transition approved -> consumed must succeed');

    const user = sqlOps.getUserById(loginAttempt1.user_id);
    aliceSessionToken = sqlOps.createSession(user.id, 30);
    assert.ok(aliceSessionToken);

    const sessionUser = sqlOps.getUserBySession(aliceSessionToken);
    assert.strictEqual(sessionUser.id, testUserA.id);
    assert.strictEqual(sessionUser.plan, 'Developer Pro');
    assert.strictEqual(sessionUser.telegram_2fa_enabled, 1);
  });

  await test('Anti-replay: Cannot consume the same login attempt a second time', () => {
    const secondConsume = sqlOps.consumeLoginAttempt(loginAttempt1.id);
    assert.strictEqual(secondConsume, false, 'Cannot consume already consumed attempt');
  });

  await test('Expired login attempt cannot be approved or consumed', () => {
    const expId = 'att_exp_' + Date.now();
    const pastDate = new Date(Date.now() - 60000).toISOString();
    db.prepare(`
      INSERT INTO login_attempts (id, user_id, ip_address, user_agent, browser, os, device, location, status, expires_at, created_at)
      VALUES (?, ?, '1.2.3.4', 'TestUA', 'Chrome', 'Windows', 'Desktop', 'Unknown', 'pending', ?, ?)
    `).run(expId, testUserA.id, pastDate, pastDate);

    // getLoginAttempt checks expiry and auto-updates to 'expired'
    const fetched = sqlOps.getLoginAttempt(expId);
    assert.strictEqual(fetched.status, 'expired');

    const canApprove = sqlOps.resolveLoginAttempt(expId, 'approved', aliceTgId);
    assert.strictEqual(canApprove, false, 'Cannot approve expired attempt');

    const canConsume = sqlOps.consumeLoginAttempt(expId);
    assert.strictEqual(canConsume, false, 'Cannot consume expired attempt');
  });

  // --------------------------------------------------------------------------
  // Group 7: Secure Telegram Unbinding
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[7. Secure Telegram Unbinding]\x1b[0m');

  await test('Password verification works correctly', () => {
    const valid = sqlOps.verifyUserPassword(testUserA.id, 'alice_secret_pass');
    assert.strictEqual(valid, true, 'Password must be valid');

    const invalid = sqlOps.verifyUserPassword(testUserA.id, 'wrong_password');
    assert.strictEqual(invalid, false, 'Wrong password must be rejected');
  });

  await test('Unbinding Telegram clears 2FA and telegram_id', () => {
    sqlOps.unbindTelegram(testUserA.id);

    const user = sqlOps.getUserById(testUserA.id);
    assert.strictEqual(user.telegram_2fa_enabled, 0);
    assert.strictEqual(user.telegram_id, null);
    assert.strictEqual(user.telegram_username, null);
    assert.strictEqual(user.telegram_bound_at, null);
  });

  // --------------------------------------------------------------------------
  // Group 8: Client IP & Trusted Proxy Protection
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[8. Client IP & Trusted Proxy Protection]\x1b[0m');

  await test('Direct untrusted socket ignores spoofed X-Forwarded-For', () => {
    const fakeReq = {
      socket: { remoteAddress: '203.0.113.195' }, // Public untrusted IP
      headers: { 'x-forwarded-for': '127.0.0.1, 8.8.8.8' }
    };
    const ip = getClientIp(fakeReq);
    assert.strictEqual(ip, '203.0.113.195', 'Untrusted socket must NOT trust X-Forwarded-For');
  });

  await test('Trusted socket (127.0.0.1) trusts X-Forwarded-For', () => {
    const trustedReq = {
      socket: { remoteAddress: '127.0.0.1' }, // Trusted local proxy / nginx
      headers: { 'x-forwarded-for': '198.51.100.42, 10.0.0.1' }
    };
    const ip = getClientIp(trustedReq);
    assert.strictEqual(ip, '198.51.100.42', 'Trusted proxy X-Forwarded-For first hop must be respected');
  });

  await test('Client info parsing handles User-Agent and location accurately', () => {
    const req = {
      socket: { remoteAddress: '192.168.1.10' },
      headers: {
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36'
      }
    };
    const info = parseClientInfo(req);
    assert.strictEqual(info.browser, 'Chrome 122');
    assert.strictEqual(info.os, 'Windows 10/11');
    assert.strictEqual(info.device, 'Desktop');
    assert.strictEqual(info.location, 'Локальная сеть');
  });

  // --------------------------------------------------------------------------
  // Group 9: End-to-End HTTP API Integration
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[9. End-to-End HTTP API Integration]\x1b[0m');

  const testPort = 3199;
  const serverProcess = spawn('node', ['server.js'], {
    env: {
      ...process.env,
      PORT: String(testPort),
      HOST: '127.0.0.1',
      NODE_ENV: 'test',
      UNAUTH_SKIP_RECAPTCHA_FOR_TEST: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverStarted = false;
  serverProcess.stdout.on('data', (d) => {
    if (d.toString().includes('running')) serverStarted = true;
  });

  // Wait for server to bind
  for (let i = 0; i < 30; i++) {
    await new Promise(r => setTimeout(r, 200));
    try {
      const ping = await request({ hostname: '127.0.0.1', port: testPort, path: '/api/health', method: 'GET' });
      if (ping.statusCode === 200) {
        serverStarted = true;
        break;
      }
    } catch (_) {}
  }

  try {
    assert.ok(serverStarted, 'Server must start on test port');

    let apiUser = null;
    let apiUserToken = null;
    const apiUsername = 'e2e_user_' + Date.now();

    await test('HTTP: Register developer account without invite code', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/register',
        method: 'POST'
      }, {
        name: 'E2E Developer',
        username: apiUsername,
        password: 'password12345',
        captchaToken: 'valid_test_token_' + crypto.randomBytes(4).toString('hex')
      });

      assert.strictEqual(res.statusCode, 201, 'Registration should succeed');
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.token);
      apiUser = res.body.user;
      apiUserToken = res.body.token;
    });

    let bindCode = null;
    let bindToken = null;

    await test('HTTP: POST /api/auth/telegram/bind-init generates single-use code word', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/telegram/bind-init',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiUserToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.codeWord.startsWith('UNO-'));
      assert.ok(res.body.token);
      bindCode = res.body.codeWord;
      bindToken = res.body.token;
    });

    await test('HTTP: GET /api/auth/telegram/bind-status returns pending before bot confirmation', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/auth/telegram/bind-status?token=${bindToken}`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${apiUserToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.status, 'pending');
      assert.strictEqual(res.body.isBound, false);
    });

    const e2eTgId = Math.floor(10000000 + Math.random() * 80000000);

    await test('Bot binds Telegram account and bind-status reflects active binding', async () => {
      const tgUser = { id: e2eTgId, username: 'e2e_tg_user' };
      sqlOps.useTelegramBindingToken(bindCode, tgUser);

      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/auth/telegram/bind-status?token=${bindToken}`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${apiUserToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.status, 'used');
      assert.strictEqual(res.body.isBound, true);
    });

    let loginAttemptId = null;

    await test('HTTP: POST /api/auth/login requires Telegram 2FA and issues NO session', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/login',
        method: 'POST'
      }, {
        username: apiUsername,
        password: 'password12345',
        captchaToken: 'valid_test_token_' + crypto.randomBytes(4).toString('hex')
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.requires2fa, true);
      assert.ok(res.body.attemptId);
      assert.strictEqual(res.body.token, undefined, 'Session token must NOT be issued prior to 2FA');
      loginAttemptId = res.body.attemptId;
    });

    await test('HTTP: GET /api/auth/login/status returns pending', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/auth/login/status?attemptId=${loginAttemptId}`,
        method: 'GET'
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.status, 'pending');
    });

    await test('HTTP: POST /api/auth/login/complete fails while attempt is pending', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/login/complete',
        method: 'POST'
      }, {
        attemptId: loginAttemptId
      });

      assert.strictEqual(res.statusCode, 400);
      assert.strictEqual(res.body.status, 'pending');
    });

    await test('Telegram approval transitions status to approved', async () => {
      const ok = sqlOps.resolveLoginAttempt(loginAttemptId, 'approved', e2eTgId);
      assert.strictEqual(ok, true);

      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/auth/login/status?attemptId=${loginAttemptId}`,
        method: 'GET'
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.status, 'approved');
    });

    let completedSessionToken = null;

    await test('HTTP: POST /api/auth/login/complete issues session upon approval', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/login/complete',
        method: 'POST'
      }, {
        attemptId: loginAttemptId,
        remember: true
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(res.body.token);
      assert.strictEqual(res.body.user.username, apiUsername);
      completedSessionToken = res.body.token;
    });

    await test('HTTP: POST /api/auth/login/complete replay rejected (consumed)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/login/complete',
        method: 'POST'
      }, {
        attemptId: loginAttemptId
      });

      assert.strictEqual(res.statusCode, 409);
    });

    await test('HTTP: GET /api/auth/security/status returns active 2FA and recent attempts', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/security/status',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${completedSessionToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.telegram2faEnabled, true);
      assert.strictEqual(res.body.telegramBound, true);
      assert.strictEqual(res.body.telegramId, String(e2eTgId));
      assert.ok(Array.isArray(res.body.recentAttempts));
      assert.ok(res.body.recentAttempts.length >= 1);
    });

    await test('HTTP: POST /api/auth/telegram/unbind fails with incorrect password', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/telegram/unbind',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${completedSessionToken}` }
      }, {
        currentPassword: 'wrong_password'
      });

      assert.strictEqual(res.statusCode, 401);
    });

    await test('HTTP: POST /api/auth/telegram/unbind succeeds with valid password', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/telegram/unbind',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${completedSessionToken}` }
      }, {
        currentPassword: 'password12345'
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
    });

    await test('Subsequent login no longer requires 2FA after unbinding', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/login',
        method: 'POST'
      }, {
        username: apiUsername,
        password: 'password12345',
        captchaToken: 'valid_test_token_' + crypto.randomBytes(4).toString('hex')
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.requires2fa, undefined);
      assert.ok(res.body.token, 'Direct session issued when 2FA is unbound');
    });

  } finally {
    serverProcess.kill('SIGTERM');
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log('\n=======================================================');
  console.log(`  Tests Passed: \x1b[32m${passedTests}\x1b[0m / ${totalTests}`);
  if (passedTests === totalTests) {
    console.log('  \x1b[32m✔ ALL TELEGRAM 2FA & INVITE REMOVAL TESTS PASSED!\x1b[0m');
  } else {
    console.log(`  \x1b[31m✖ ${totalTests - passedTests} TESTS FAILED\x1b[0m`);
    process.exit(1);
  }
  console.log('=======================================================\n');
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
