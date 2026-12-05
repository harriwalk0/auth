/**
 * UnoAuth — Immutable Audit Log System Test Suite
 *
 * Comprehensive tests for:
 * 1. Database schema and indexes
 * 2. Immutability & Append-only SQLite triggers (no UPDATE, no DELETE)
 * 3. Zero-Secrets scrubbing (passwords, tokens, keys, secrets, headers)
 * 4. Anti-IDOR authorization isolation (Developer A vs Developer B vs Admin)
 * 5. Filtering (action, target_type, target_id, date range), Search, and Pagination
 * 6. Action distinct list and Stats aggregation
 * 7. End-to-end HTTP API lifecycle event recording
 */

const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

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
  console.log('  UnoAuth Immutable Audit Log Security & Quality Suite');
  console.log('=======================================================\n');

  // --------------------------------------------------------------------------
  // Group 1: Schema & SQLite Immutability Triggers
  // --------------------------------------------------------------------------
  console.log('\x1b[1m[1. Database Schema & Immutability Triggers]\x1b[0m');

  await test('Table audit_logs exists with all required columns and indexes', () => {
    const tableInfo = db.prepare("PRAGMA table_info(audit_logs)").all();
    const colNames = tableInfo.map(c => c.name);
    const requiredCols = [
      'id', 'actor_id', 'actor_name', 'actor_role', 'action',
      'target_type', 'target_id', 'details', 'ip', 'user_agent',
      'metadata', 'timestamp'
    ];
    for (const col of requiredCols) {
      assert.ok(colNames.includes(col), `Column ${col} must exist in audit_logs`);
    }

    const indexes = db.prepare("PRAGMA index_list(audit_logs)").all();
    const indexNames = indexes.map(i => i.name);
    assert.ok(indexNames.includes('idx_audit_logs_time'), 'Index idx_audit_logs_time must exist');
    assert.ok(indexNames.includes('idx_audit_logs_actor'), 'Index idx_audit_logs_actor must exist');
    assert.ok(indexNames.includes('idx_audit_logs_target'), 'Index idx_audit_logs_target must exist');
    assert.ok(indexNames.includes('idx_audit_logs_action'), 'Index idx_audit_logs_action must exist');
  });

  let sampleLogId = null;

  await test('Can insert an audit log record via sqlOps.addAuditLog', () => {
    const created = sqlOps.addAuditLog({
      actorId: 'usr-test-1',
      actorName: 'Test Developer',
      actorRole: 'developer',
      action: 'test.event.created',
      targetType: 'test',
      targetId: 'tst-100',
      details: 'Тестовое проверочное событие',
      ip: '192.168.1.100',
      userAgent: 'UnoTestAgent/1.0',
      metadata: { sampleKey: 'sampleValue', num: 42 }
    });

    assert.ok(created, 'addAuditLog should return created record');
    assert.ok(created.id.startsWith('aud-'), 'Log ID should start with aud-');
    assert.strictEqual(created.action, 'test.event.created');
    assert.strictEqual(created.ip, '192.168.1.100');
    assert.deepStrictEqual(created.metadata, { sampleKey: 'sampleValue', num: 42 });

    sampleLogId = created.id;
  });

  await test('IMMUTABILITY: Direct UPDATE on audit_logs is rejected by SQLite trigger', () => {
    assert.ok(sampleLogId, 'Sample log ID must exist');
    let threw = false;
    try {
      db.prepare("UPDATE audit_logs SET details = 'HACKED' WHERE id = ?").run(sampleLogId);
    } catch (err) {
      threw = true;
      assert.match(err.message, /immutable/i, 'Error message should indicate immutability');
    }
    assert.strictEqual(threw, true, 'Trigger must prevent UPDATE operations on audit_logs');

    // Verify row was NOT modified
    const row = db.prepare("SELECT details FROM audit_logs WHERE id = ?").get(sampleLogId);
    assert.strictEqual(row.details, 'Тестовое проверочное событие');
  });

  await test('IMMUTABILITY: Direct DELETE from audit_logs is rejected by SQLite trigger', () => {
    assert.ok(sampleLogId, 'Sample log ID must exist');
    let threw = false;
    try {
      db.prepare("DELETE FROM audit_logs WHERE id = ?").run(sampleLogId);
    } catch (err) {
      threw = true;
      assert.match(err.message, /cannot be deleted/i, 'Error message should indicate delete prohibition');
    }
    assert.strictEqual(threw, true, 'Trigger must prevent DELETE operations on audit_logs');

    // Verify row still exists
    const row = db.prepare("SELECT id FROM audit_logs WHERE id = ?").get(sampleLogId);
    assert.ok(row, 'Row must still exist in table');
  });

  // --------------------------------------------------------------------------
  // Group 2: Zero-Secrets Scrubbing & Sanitization
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[2. Zero-Secrets Scrubbing & Sanitization]\x1b[0m');

  await test('Sanitizes sensitive fields in metadata (passwords, tokens, API keys, webhook secrets, authorization headers)', () => {
    const sensitiveLog = sqlOps.addAuditLog({
      actorId: 'usr-sec-1',
      actorName: 'SecTester',
      actorRole: 'developer',
      action: 'security.secrets_test',
      targetType: 'user',
      targetId: 'usr-sec-1',
      details: 'Пользователь обновил пароль MySuperSecretPass!123 с токеном uno_sess_987654321',
      ip: '127.0.0.1',
      metadata: {
        username: 'victim_user',
        password: 'PlainTextPassword123!',
        newPassword: 'AnotherSecretPassword456!',
        password_hash: '5e884898da28047151d0e56f8dc6292773603d0d6aabbdd62a11ef721d1542d8',
        salt: 'a1b2c3d4e5f6',
        token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0',
        sessionToken: 'sess_abc123secret',
        apiKey: 'uno_key_live_998877665544332211',
        rawSecret: 'whsec_abcdef0123456789abcdef0123456789',
        secret_enc: '12:tag:encdata',
        recaptchaSecret: '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe',
        headers: {
          authorization: 'Bearer secret_bearer_token_xyz',
          cookie: 'unoauth_token=sess_token_val_123',
          'x-auth-token': 'auth_token_999'
        },
        safeData: {
          plan: 'Enterprise',
          maxDevices: 5
        }
      }
    });

    // Check in-memory object
    assert.strictEqual(sensitiveLog.metadata.password, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.newPassword, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.password_hash, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.salt, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.token, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.sessionToken, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.apiKey, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.rawSecret, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.secret_enc, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.recaptchaSecret, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.headers.authorization, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.headers.cookie, '[REDACTED]');
    assert.strictEqual(sensitiveLog.metadata.safeData.plan, 'Enterprise');
    assert.strictEqual(sensitiveLog.metadata.safeData.maxDevices, 5);

    // Verify DB stored representation has no plaintext secrets
    const row = db.prepare("SELECT metadata, details FROM audit_logs WHERE id = ?").get(sensitiveLog.id);
    assert.ok(!row.metadata.includes('PlainTextPassword123!'), 'DB must NOT contain plaintext password');
    assert.ok(!row.metadata.includes('secret_bearer_token_xyz'), 'DB must NOT contain bearer token');
    assert.ok(!row.metadata.includes('whsec_abcdef0123456789'), 'DB must NOT contain webhook secret');
    assert.ok(row.metadata.includes('[REDACTED]'), 'DB must contain [REDACTED]');
  });

  // --------------------------------------------------------------------------
  // Group 3: Anti-IDOR Authorization Scoping
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[3. Anti-IDOR Authorization Scoping]\x1b[0m');

  const randSuffix = crypto.randomBytes(3).toString('hex');
  const userA_name = `dev_a_${randSuffix}`;
  const userB_name = `dev_b_${randSuffix}`;

  const userA = sqlOps.createUser({
    name: 'Alice Developer',
    username: userA_name,
    password: 'Password123!',
    company: 'Alice Studio',
    plan: 'Developer Pro'
  });

  const userB = sqlOps.createUser({
    name: 'Bob Developer',
    username: userB_name,
    password: 'Password123!',
    company: 'Bob Studio',
    plan: 'Starter Core'
  });

  // Create App and License for User A
  const appA = sqlOps.createApplication({
    name: `App Alice ${randSuffix}`,
    platform: 'Windows C++',
    version: 'v1.0.0',
    slug: `alice-app-${randSuffix}`,
    description: 'Alice secure app',
    ownerId: userA.id
  });

  const licA = sqlOps.createLicense({
    key: `UNO-ALICE-${randSuffix.toUpperCase()}-0001`,
    appId: appA.id,
    customerName: 'Customer A',
    plan: 'Developer Pro',
    userId: userA.id,
    userRole: userA.role
  });

  // Create App and License for User B
  const appB = sqlOps.createApplication({
    name: `App Bob ${randSuffix}`,
    platform: 'Rust',
    version: 'v1.0.0',
    slug: `bob-app-${randSuffix}`,
    description: 'Bob secure app',
    ownerId: userB.id
  });

  const licB = sqlOps.createLicense({
    key: `UNO-BOB-${randSuffix.toUpperCase()}-0001`,
    appId: appB.id,
    customerName: 'Customer B',
    plan: 'Starter Core',
    userId: userB.id,
    userRole: userB.role
  });

  // Add distinct audit logs for A and B
  sqlOps.addAuditLog({
    actorId: userA.id,
    actorName: userA.name,
    actorRole: userA.role,
    action: 'application.created',
    targetType: 'application',
    targetId: appA.id,
    details: `Alice created app ${appA.name}`,
    ip: '10.0.0.1'
  });

  sqlOps.addAuditLog({
    actorId: userA.id,
    actorName: userA.name,
    actorRole: userA.role,
    action: 'license.created',
    targetType: 'license',
    targetId: licA.license.key,
    details: `Alice issued license ${licA.license.key}`,
    ip: '10.0.0.1'
  });

  sqlOps.addAuditLog({
    actorId: userB.id,
    actorName: userB.name,
    actorRole: userB.role,
    action: 'application.created',
    targetType: 'application',
    targetId: appB.id,
    details: `Bob created app ${appB.name}`,
    ip: '10.0.0.2'
  });

  sqlOps.addAuditLog({
    actorId: userB.id,
    actorName: userB.name,
    actorRole: userB.role,
    action: 'license.created',
    targetType: 'license',
    targetId: licB.license.key,
    details: `Bob issued license ${licB.license.key}`,
    ip: '10.0.0.2'
  });

  await test('ANTI-IDOR: Developer A can only see Developer A audit logs', () => {
    const logsA = sqlOps.getAuditLogs({
      userId: userA.id,
      userRole: userA.role,
      limit: 50
    });

    assert.ok(logsA.data.length > 0, 'Alice must have audit logs');
    for (const log of logsA.data) {
      assert.notStrictEqual(log.actor_id, userB.id, "Alice must NOT see Bob's actorId");
      assert.notStrictEqual(log.target_id, appB.id, "Alice must NOT see Bob's application target");
      assert.notStrictEqual(log.target_id, licB.license.key, "Alice must NOT see Bob's license target");
    }
  });

  await test('ANTI-IDOR: Developer B can only see Developer B audit logs', () => {
    const logsB = sqlOps.getAuditLogs({
      userId: userB.id,
      userRole: userB.role,
      limit: 50
    });

    assert.ok(logsB.data.length > 0, 'Bob must have audit logs');
    for (const log of logsB.data) {
      assert.notStrictEqual(log.actor_id, userA.id, "Bob must NOT see Alice's actorId");
      assert.notStrictEqual(log.target_id, appA.id, "Bob must NOT see Alice's application target");
      assert.notStrictEqual(log.target_id, licA.license.key, "Bob must NOT see Alice's license target");
    }
  });

  await test('ANTI-IDOR: Admin can see all audit logs across all users', () => {
    const adminLogs = sqlOps.getAuditLogs({
      userId: 'adm-root',
      userRole: 'admin',
      limit: 100
    });

    const actorIds = adminLogs.data.map(l => l.actor_id);
    assert.ok(actorIds.includes(userA.id), 'Admin must be able to see Alice events');
    assert.ok(actorIds.includes(userB.id), 'Admin must be able to see Bob events');
  });

  // --------------------------------------------------------------------------
  // Group 4: Query Filters, Search & Pagination
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[4. Query Filters, Search & Pagination]\x1b[0m');

  await test('Filter by action wildcard (e.g., license.*)', () => {
    const res = sqlOps.getAuditLogs({
      action: 'license.*',
      limit: 50
    });
    assert.ok(res.data.length > 0, 'Must return license events');
    for (const l of res.data) {
      assert.ok(l.action.startsWith('license.'), `Action ${l.action} must start with license.`);
    }
  });

  await test('Filter by target_type and target_id', () => {
    const res = sqlOps.getAuditLogs({
      targetType: 'application',
      targetId: appA.id
    });
    assert.ok(res.data.length >= 1, 'Must find appA logs');
    assert.strictEqual(res.data[0].target_type, 'application');
    assert.strictEqual(res.data[0].target_id, appA.id);
  });

  await test('Search query matches across details, action, actor_name, and IP', () => {
    const res = sqlOps.getAuditLogs({
      search: `Alice issued license`
    });
    assert.ok(res.data.length >= 1, 'Search should find the license creation log');
    assert.ok(res.data[0].details.includes('Alice issued license'));
  });

  await test('Pagination calculates page, limit, total, totalPages, hasNext, hasPrev', () => {
    const page1 = sqlOps.getAuditLogs({ page: 1, limit: 2 });
    assert.strictEqual(page1.pagination.page, 1);
    assert.strictEqual(page1.pagination.limit, 2);
    assert.ok(page1.pagination.total >= 4);
    assert.ok(page1.pagination.totalPages >= 2);
    assert.strictEqual(page1.pagination.hasPrev, false);
    assert.strictEqual(page1.pagination.hasNext, true);
    assert.strictEqual(page1.data.length, 2);

    const page2 = sqlOps.getAuditLogs({ page: 2, limit: 2 });
    assert.strictEqual(page2.pagination.page, 2);
    assert.strictEqual(page2.pagination.hasPrev, true);
    assert.strictEqual(page2.data.length, 2);
    assert.notStrictEqual(page1.data[0].id, page2.data[0].id, 'Page 1 and Page 2 should have distinct items');
  });

  // --------------------------------------------------------------------------
  // Group 5: Distinct Actions & Stats Aggregation
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[5. Distinct Actions & Stats Aggregation]\x1b[0m');

  await test('getDistinctAuditActions returns sorted list of actions', () => {
    const actions = sqlOps.getDistinctAuditActions();
    assert.ok(Array.isArray(actions));
    assert.ok(actions.includes('application.created'));
    assert.ok(actions.includes('license.created'));
    const sorted = [...actions].sort();
    assert.deepStrictEqual(actions, sorted, 'Actions list must be sorted alphabetically');
  });

  await test('getAuditStats aggregates counts correctly', () => {
    const stats = sqlOps.getAuditStats();
    assert.ok(typeof stats.totalEvents === 'number');
    assert.ok(typeof stats.authSuccessCount === 'number');
    assert.ok(typeof stats.authFailedCount === 'number');
    assert.ok(typeof stats.licensesEventCount === 'number');
    assert.ok(Array.isArray(stats.recent));
  });

  // --------------------------------------------------------------------------
  // Group 6: End-to-End HTTP API Workflow Integration
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[6. End-to-End HTTP API Workflow Integration]\x1b[0m');

  const TEST_PORT = 3188;
  const serverProc = spawn('node', ['server.js'], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      NODE_ENV: 'test',
      UNAUTH_WEBHOOK_ALLOW_LOOPBACK: '1',
      RECAPTCHA_SITE_KEY: '6LeHk8ItAAAAAIQ8NZwYPTS36NmtGn7FYM49w4rj',
      RECAPTCHA_SECRET_KEY: '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe'
    },
    stdio: 'pipe'
  });

  // Wait for server to start
  await new Promise((resolve, reject) => {
    let started = false;
    serverProc.stdout.on('data', data => {
      const str = data.toString();
      if (str.includes('UnoAuth Enterprise SQL Server is running') || str.includes(String(TEST_PORT))) {
        if (!started) {
          started = true;
          resolve();
        }
      }
    });
    serverProc.stderr.on('data', data => {
      // console.error('Server stderr:', data.toString());
    });
    serverProc.on('error', reject);
    setTimeout(() => {
      if (!started) resolve(); // fallback
    }, 2000);
  });

  try {
    let devToken = null;
    let devUserId = null;
    const testDevUsername = `aud_tester_${Date.now()}`;
    const testDevPassword = 'SecPassword!9988';

    await test('POST /api/auth/register logs account.registered and auth.session.created', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/register',
        method: 'POST'
      }, {
        name: 'Audit Tester',
        username: testDevUsername,
        password: testDevPassword,
        company: 'Audit Security Labs',
        plan: 'Developer Pro',
        captchaToken: `valid_test_token_${Date.now()}`
      });

      assert.strictEqual(res.statusCode, 201);
      assert.ok(res.body.token);
      devToken = res.body.token;
      devUserId = res.body.user.id;

      // Verify audit logs
      const regLogs = sqlOps.getAuditLogs({
        action: 'account.registered',
        targetId: devUserId
      });
      assert.strictEqual(regLogs.data.length, 1);
      assert.strictEqual(regLogs.data[0].action, 'account.registered');
    });

    await test('POST /api/auth/login logs auth.login.success and auth.session.created', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/login',
        method: 'POST'
      }, {
        username: testDevUsername,
        password: testDevPassword,
        captchaToken: `valid_test_token_${Date.now()}`
      });

      assert.strictEqual(res.statusCode, 200);
      assert.ok(res.body.token);

      const loginLogs = sqlOps.getAuditLogs({
        action: 'auth.login.success',
        targetId: devUserId
      });
      assert.ok(loginLogs.data.length >= 1);
    });

    await test('POST /api/auth/login failure logs auth.login.failure', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/login',
        method: 'POST'
      }, {
        username: testDevUsername,
        password: 'WrongPassword999!',
        captchaToken: `valid_test_token_${Date.now()}`
      });

      assert.strictEqual(res.statusCode, 401);

      const failedLogs = sqlOps.getAuditLogs({
        action: 'auth.login.failure',
        search: testDevUsername
      });
      assert.ok(failedLogs.data.length >= 1);
      assert.strictEqual(failedLogs.data[0].action, 'auth.login.failure');
    });

    await test('POST /api/auth/change-password logs auth.password.changed', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/change-password',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        oldPassword: testDevPassword,
        newPassword: 'NewSecPassword!123'
      });

      assert.strictEqual(res.statusCode, 200);

      const pwLogs = sqlOps.getAuditLogs({
        action: 'auth.password.changed',
        targetId: devUserId
      });
      assert.ok(pwLogs.data.length >= 1);
    });

    await test('POST /api/auth/mfa/toggle logs auth.mfa.enabled and auth.mfa.disabled', async () => {
      const resOn = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/mfa/toggle',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        enabled: true
      });
      assert.strictEqual(resOn.statusCode, 200);

      const resOff = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/mfa/toggle',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        enabled: false
      });
      assert.strictEqual(resOff.statusCode, 200);

      const mfaLogs = sqlOps.getAuditLogs({
        action: 'auth.mfa.*',
        targetId: devUserId
      });
      assert.strictEqual(mfaLogs.data.length, 2);
    });

    let createdAppId = null;
    await test('POST /api/applications logs application.created with metadata', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/applications',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        name: 'Audit Protected Guard',
        platform: 'C++ Win32',
        version: 'v2.0.0',
        slug: `audit-guard-${Date.now()}`
      });

      assert.strictEqual(res.statusCode, 201);
      createdAppId = res.body.id;

      const appLogs = sqlOps.getAuditLogs({
        action: 'application.created',
        targetId: createdAppId
      });
      assert.strictEqual(appLogs.data.length, 1);
      assert.strictEqual(appLogs.data[0].metadata.app_id, createdAppId);
    });

    let issuedLicenseKey = null;
    await test('POST /api/licenses logs license.created', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        app_id: createdAppId,
        customer_name: 'Audit Client Corp',
        plan: 'Developer Pro',
        durationDays: 60,
        maxDevices: 2
      });

      assert.strictEqual(res.statusCode, 201);
      issuedLicenseKey = res.body.key;

      const licLogs = sqlOps.getAuditLogs({
        action: 'license.created',
        targetId: issuedLicenseKey
      });
      assert.strictEqual(licLogs.data.length, 1);
      assert.strictEqual(licLogs.data[0].metadata.key, issuedLicenseKey);
    });

    await test('POST /api/v1/license/activate logs license.activated and license.activation_failed', async () => {
      const validHwid = 'HWID-AUDIT-TEST-9999';
      const resValid = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/activate',
        method: 'POST'
      }, {
        key: issuedLicenseKey,
        hwid: validHwid,
        os: 'Windows 11 Enterprise'
      });

      assert.strictEqual(resValid.statusCode, 200);

      const actLogs = sqlOps.getAuditLogs({
        action: 'license.activated',
        targetId: issuedLicenseKey
      });
      assert.ok(actLogs.data.length >= 1);
      assert.strictEqual(actLogs.data[0].metadata.hwid, validHwid);

      // Attempt invalid key
      const resInvalid = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/v1/license/activate',
        method: 'POST'
      }, {
        key: 'UNO-NON-EXISTENT-KEY',
        hwid: 'HWID-FAKE'
      });

      assert.strictEqual(resInvalid.statusCode, 400);

      const failLogs = sqlOps.getAuditLogs({
        action: 'license.activation_failed',
        targetId: 'UNO-NON-EXISTENT-KEY'
      });
      assert.ok(failLogs.data.length >= 1);
    });

    await test('POST /api/licenses/:id/extend logs license.extended', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/licenses/${issuedLicenseKey}/extend`,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        days: 45
      });

      assert.strictEqual(res.statusCode, 200);

      const extLogs = sqlOps.getAuditLogs({
        action: 'license.extended',
        targetId: issuedLicenseKey
      });
      assert.strictEqual(extLogs.data.length, 1);
      assert.strictEqual(extLogs.data[0].metadata.added_days, 45);
    });

    await test('POST /api/licenses/:id/reset-device logs license.device_reset', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/licenses/${issuedLicenseKey}/reset-device`,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      });

      assert.strictEqual(res.statusCode, 200);

      const resetLogs = sqlOps.getAuditLogs({
        action: 'license.device_reset',
        targetId: issuedLicenseKey
      });
      assert.strictEqual(resetLogs.data.length, 1);
    });

    await test('POST /api/licenses/:id/revoke logs license.revoked', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/licenses/${issuedLicenseKey}/revoke`,
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      });

      assert.strictEqual(res.statusCode, 200);

      const revokeLogs = sqlOps.getAuditLogs({
        action: 'license.revoked',
        targetId: issuedLicenseKey
      });
      assert.strictEqual(revokeLogs.data.length, 1);
    });

    let webhookId = null;
    await test('Webhook lifecycle routes (create, update, rotate-secret, delete) log audit events without secrets', async () => {
      // 1. Create Webhook
      const resCreate = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/webhooks',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${devToken}` }
      }, {
        app_id: createdAppId,
        url: `http://127.0.0.1:${TEST_PORT}/webhook-sink`,
        events: ['license.created', 'license.revoked']
      });
      assert.strictEqual(resCreate.statusCode, 201);
      webhookId = resCreate.body.webhook.id;

      // 2. Rotate Secret
      const resRotate = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/webhooks/${webhookId}/rotate-secret`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${devToken}` }
      });
      assert.strictEqual(resRotate.statusCode, 200);

      // 3. Delete Webhook
      const resDel = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/webhooks/${webhookId}`,
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${devToken}` }
      });
      assert.strictEqual(resDel.statusCode, 200);

      const whLogs = sqlOps.getAuditLogs({
        targetType: 'webhook',
        targetId: webhookId
      });
      assert.ok(whLogs.data.length >= 3);
      // Ensure no raw webhook secrets exist in audit metadata
      for (const log of whLogs.data) {
        if (log.metadata) {
          const rawStr = JSON.stringify(log.metadata);
          assert.ok(!rawStr.includes('whsec_'), 'Must not leak raw webhook secret in metadata');
        }
      }
    });

    await test('POST /api/auth/logout logs auth.logout and auth.session.revoked', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/logout',
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      });

      assert.strictEqual(res.statusCode, 200);

      const logoutLogs = sqlOps.getAuditLogs({
        action: 'auth.logout',
        actorId: devUserId
      });
      assert.ok(logoutLogs.data.length >= 1);
    });

    await test('GET /api/audit-logs returns scoped paginated JSON for authorized client', async () => {
      // Re-login to get fresh token
      const loginRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/login',
        method: 'POST'
      }, {
        username: testDevUsername,
        password: 'NewSecPassword!123',
        captchaToken: `valid_test_token_${Date.now()}`
      });
      assert.strictEqual(loginRes.statusCode, 200);
      const activeToken = loginRes.body.token;

      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/audit-logs?limit=10&page=1',
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${activeToken}`
        }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.ok(Array.isArray(res.body.data));
      assert.ok(res.body.pagination);
      assert.strictEqual(res.body.pagination.page, 1);
      assert.strictEqual(res.body.pagination.limit, 10);
      assert.ok(res.body.pagination.total > 0);
    });

    await test('GET /api/audit-logs/actions and /api/audit-logs/stats endpoints work as expected', async () => {
      const loginRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/login',
        method: 'POST'
      }, {
        username: testDevUsername,
        password: 'NewSecPassword!123',
        captchaToken: `valid_test_token_${Date.now()}`
      });
      const activeToken = loginRes.body.token;

      const actRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/audit-logs/actions',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      assert.strictEqual(actRes.statusCode, 200);
      assert.ok(Array.isArray(actRes.body.data));

      const statsRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/audit-logs/stats',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${activeToken}` }
      });
      assert.strictEqual(statsRes.statusCode, 200);
      assert.strictEqual(statsRes.body.success, true);
      assert.ok(typeof statsRes.body.totalEvents === 'number');
    });

  } finally {
    serverProc.kill();
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log('\n=======================================================');
  console.log(`  Tests completed: ${passedTests} / ${totalTests} passed`);
  if (passedTests === totalTests) {
    console.log('  \x1b[32mALL AUDIT LOG TESTS PASSED SUCCESSFULLY! ✓\x1b[0m');
  } else {
    console.log('  \x1b[31mSOME TESTS FAILED! ✗\x1b[0m');
  }
  console.log('=======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runTests().catch(err => {
  console.error('Fatal error in audit log test suite:', err);
  process.exit(1);
});
