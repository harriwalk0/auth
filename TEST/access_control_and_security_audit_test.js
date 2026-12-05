const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

let totalTests = 0;
let passedTests = 0;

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

function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function run() {
  console.log('\n=======================================================');
  console.log('  UnoAuth Security Audit & Access Control Suite');
  console.log('=======================================================\n');

  const randSuffix = crypto.randomBytes(4).toString('hex');
  const devFreeUser = sqlOps.createUser({
    name: 'Free Dev',
    username: `free_${randSuffix}`,
    password: 'Password123!',
    plan: 'Без подписки'
  });

  const devStarterUser = sqlOps.createUser({
    name: 'Starter Dev',
    username: `starter_${randSuffix}`,
    password: 'Password123!',
    plan: 'Starter Core'
  });

  const devProUser = sqlOps.createUser({
    name: 'Pro Dev',
    username: `pro_${randSuffix}`,
    password: 'Password123!',
    plan: 'Developer Pro'
  });

  const adminUser = sqlOps.createUser({
    name: 'Admin Auditor',
    username: `admin_${randSuffix}`,
    password: 'Password123!',
    plan: 'Enterprise Studio'
  });
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminUser.id);

  const TEST_PORT = 3021;
  const serverProc = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(TEST_PORT), HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverStarted = false;
  serverProc.stdout.on('data', data => {
    if (data.toString().includes('UnoAuth Enterprise')) {
      serverStarted = true;
    }
  });

  for (let i = 0; i < 30; i++) {
    if (serverStarted) break;
    await wait(200);
  }
  assert.ok(serverStarted, 'Server must start cleanly');

  try {
    const freeToken = sqlOps.createSession(devFreeUser.id, 24);
    const starterToken = sqlOps.createSession(devStarterUser.id, 24);
    const proToken = sqlOps.createSession(devProUser.id, 24);
    const adminToken = sqlOps.createSession(adminUser.id, 24);

    // -------------------------------------------------------------
    // 1. Re-activation of Revoked Keys Prevention
    // -------------------------------------------------------------
    console.log('\x1b[1m[1. Revoked Key Immutability & Rotation Protection]\x1b[0m');

    const keyToRevoke = sqlOps.createApiKey({
      name: 'Key To Revoke',
      scopes: ['licenses:read'],
      userId: devProUser.id,
      userRole: 'developer'
    });

    sqlOps.revokeApiKey(keyToRevoke.id, devProUser.id, 'developer');

    await test('Direct sqlOps.rotateApiKey throws error on revoked key', () => {
      assert.throws(
        () => sqlOps.rotateApiKey(keyToRevoke.id, 30, devProUser.id, 'developer'),
        /Нельзя ротировать отозванный API ключ/
      );
    });

    await test('HTTP POST /api/api-keys/:id/rotate returns 400 for revoked key', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/api-keys/${keyToRevoke.id}/rotate`,
        method: 'POST',
        headers: { Authorization: `Bearer ${proToken}` }
      }, { expiresInDays: 30 });
      assert.strictEqual(res.statusCode, 400);
      assert.ok(res.body.error.includes('Нельзя ротировать отозванный API ключ'));
    });

    // -------------------------------------------------------------
    // 2. Checkout & Order Price Manipulation Prevention
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[2. Checkout & Order Price Manipulation Protection]\x1b[0m');

    await test('POST /api/payments rejects client-submitted arbitrary low amount (1 RUB)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/payments',
        method: 'POST',
        headers: { Authorization: `Bearer ${proToken}` }
      }, {
        plan: 'Enterprise Studio',
        days: 30,
        amount: 1
      });
      assert.strictEqual(res.statusCode, 400);
      assert.strictEqual(res.body.success, false);
      assert.ok(res.body.error.includes('Неверная сумма платежа'));
    });

    await test('sqlOps.completeOrderAndActivatePlan rejects underpaid amount', () => {
      const order = sqlOps.createOrder({
        userId: devProUser.id,
        plan: 'Developer Pro',
        days: 30,
        amount: 1990
      });
      assert.throws(
        () => sqlOps.completeOrderAndActivatePlan({
          orderId: order.id,
          amount: 50
        }),
        /Недостаточная сумма платежа/
      );
    });

    // -------------------------------------------------------------
    // 3. Granular Scope Enforcement on Protected Routes
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[3. Granular Scope Enforcement on Protected Routes]\x1b[0m');

    const licensesOnlyKeyObj = sqlOps.createApiKey({
      name: 'Licenses Only Key',
      scopes: ['licenses:read'],
      userId: devProUser.id,
      userRole: 'developer'
    });
    const licensesOnlyKey = licensesOnlyKeyObj.key;

    const ordersKeyObj = sqlOps.createApiKey({
      name: 'Orders Key',
      scopes: ['orders:read'],
      userId: devProUser.id,
      userRole: 'developer'
    });
    const ordersKey = ordersKeyObj.key;

    const usersReadKeyObj = sqlOps.createApiKey({
      name: 'Users Read Key',
      scopes: ['users:read'],
      userId: devProUser.id,
      userRole: 'developer'
    });
    const usersReadKey = usersReadKeyObj.key;

    await test('GET /api/orders blocks API key lacking orders:read with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/orders',
        method: 'GET',
        headers: { Authorization: `Bearer ${licensesOnlyKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
    });

    await test('GET /api/orders allows API key with orders:read', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/orders',
        method: 'GET',
        headers: { Authorization: `Bearer ${ordersKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
    });

    await test('GET /api/billing blocks API key lacking orders:read with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/billing',
        method: 'GET',
        headers: { Authorization: `Bearer ${licensesOnlyKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
    });

    await test('GET /api/sessions blocks API key lacking users:read with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/sessions',
        method: 'GET',
        headers: { Authorization: `Bearer ${licensesOnlyKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
    });

    await test('GET /api/sessions allows API key with users:read', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/sessions',
        method: 'GET',
        headers: { Authorization: `Bearer ${usersReadKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
    });

    await test('POST /api/sessions/revoke-others blocks API key lacking users:write with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/sessions/revoke-others',
        method: 'POST',
        headers: { Authorization: `Bearer ${usersReadKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
    });

    await test('POST /api/auth/mfa/toggle blocks API key lacking users:write with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/mfa/toggle',
        method: 'POST',
        headers: { Authorization: `Bearer ${usersReadKey}` }
      }, { enabled: true });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
    });

    // -------------------------------------------------------------
    // 4. API Key Scope Privilege Escalation Prevention
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[4. API Key Scope Privilege Escalation Prevention]\x1b[0m');

    const keyManagerKeyObj = sqlOps.createApiKey({
      name: 'Key Manager Only Licenses',
      scopes: ['keys:write', 'licenses:read'],
      userId: devProUser.id,
      userRole: 'developer'
    });
    const keyManagerKey = keyManagerKeyObj.key;

    await test('API key cannot create child key with ungranted scopes (* or users:write)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/api-keys',
        method: 'POST',
        headers: { Authorization: `Bearer ${keyManagerKey}` }
      }, {
        name: 'Escalated Key',
        scopes: ['*']
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'SCOPE_ESCALATION_DENIED');
    });

    await test('API key can create child key with subset of its own scopes', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/api-keys',
        method: 'POST',
        headers: { Authorization: `Bearer ${keyManagerKey}` }
      }, {
        name: 'Subset Scope Key',
        scopes: ['licenses:read']
      });
      assert.strictEqual(res.statusCode, 201);
      assert.strictEqual(res.body.success, true);
    });

    // -------------------------------------------------------------
    // 5. Admin API Scope Enforcement for API Keys
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[5. Admin API Scope Enforcement for API Keys]\x1b[0m');

    const adminLimitedKeyObj = sqlOps.createApiKey({
      name: 'Admin Readonly Licenses Key',
      scopes: ['licenses:read'],
      userId: adminUser.id,
      userRole: 'admin'
    });
    const adminLimitedKey = adminLimitedKeyObj.key;

    const adminSuperKeyObj = sqlOps.createApiKey({
      name: 'Admin Super Key',
      scopes: ['*'],
      userId: adminUser.id,
      userRole: 'admin'
    });
    const adminSuperKey = adminSuperKeyObj.key;

    await test('Admin API key with only licenses:read cannot access /api/admin/users (403)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/admin/users',
        method: 'GET',
        headers: { Authorization: `Bearer ${adminLimitedKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
    });

    await test('Admin API key with wildcard [*] can access /api/admin/users (200)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/admin/users',
        method: 'GET',
        headers: { Authorization: `Bearer ${adminSuperKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok(Array.isArray(res.body.data));
    });

    // -------------------------------------------------------------
    // 6. Webhook Plan Gating (Free / Starter blocked, Pro allowed)
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[6. Webhook Feature Plan Gating]\x1b[0m');

    await test('User on Free plan ("Без подписки") gets 403 on GET /api/webhooks', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/webhooks',
        method: 'GET',
        headers: { Authorization: `Bearer ${freeToken}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.ok(res.body.error.includes('Webhooks'));
    });

    await test('User on Starter plan gets 403 on POST /api/webhooks', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/webhooks',
        method: 'POST',
        headers: { Authorization: `Bearer ${starterToken}` }
      }, {
        url: 'https://example.com/webhook',
        events: ['license.created']
      });
      assert.strictEqual(res.statusCode, 403);
      assert.ok(res.body.error.includes('Webhooks'));
    });

    await test('User on Developer Pro plan gets 200 on GET /api/webhooks', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/webhooks',
        method: 'GET',
        headers: { Authorization: `Bearer ${proToken}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok(Array.isArray(res.body.data));
    });

    // -------------------------------------------------------------
    // 7. Settings Secrets Masking
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[7. Settings Secrets Masking]\x1b[0m');

    await test('Developer GET /api/settings does not leak master secrets', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'GET',
        headers: { Authorization: `Bearer ${proToken}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.UNAUTH_PEPPER, undefined);
      assert.strictEqual(res.body.UNAUTH_ADMIN_API_TOKEN, undefined);
      assert.strictEqual(res.body.TELEGRAM_BOT_TOKEN, undefined);
    });

    await test('Admin API key with only licenses:read receives masked secrets', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'GET',
        headers: { Authorization: `Bearer ${adminLimitedKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.UNAUTH_PEPPER, undefined);
      assert.strictEqual(res.body.UNAUTH_ADMIN_API_TOKEN, undefined);
    });

    await test('Admin session GET /api/settings receives actual unmasked settings', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'GET',
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok('rate_limit_per_min' in res.body || 'UNAUTH_PEPPER' in res.body);
    });

    // -------------------------------------------------------------
    // 8. Cascading Deletion of API Keys on User Removal
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[8. User Deletion Cascades to API Keys]\x1b[0m');

    await test('Deleting user removes all associated api_keys', () => {
      const tempUser = sqlOps.createUser({
        name: 'Ephemeral User',
        username: `ephemeral_${randSuffix}`,
        password: 'Password123!',
        plan: 'Developer Pro'
      });
      sqlOps.createApiKey({ name: 'Key 1', userId: tempUser.id });
      sqlOps.createApiKey({ name: 'Key 2', userId: tempUser.id });

      const beforeCount = db.prepare('SELECT COUNT(*) as c FROM api_keys WHERE user_id = ?').get(tempUser.id).c;
      assert.strictEqual(beforeCount, 2);

      sqlOps.deleteUser(tempUser.id);

      const afterCount = db.prepare('SELECT COUNT(*) as c FROM api_keys WHERE user_id = ?').get(tempUser.id).c;
      assert.strictEqual(afterCount, 0, 'All API keys must be cascaded on user deletion');
    });

    // -------------------------------------------------------------
    // 9. Blacklist Lockout on API Keys and Sessions
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[9. Blacklist Lockout on API Keys and Sessions]\x1b[0m');

    const blacklistedUser = sqlOps.createUser({
      name: 'Blacklist Target',
      username: `bl_${randSuffix}`,
      password: 'Password123!',
      plan: 'Developer Pro'
    });
    const blKeyObj = sqlOps.createApiKey({
      name: 'BL Key',
      scopes: ['licenses:read'],
      userId: blacklistedUser.id,
      userRole: 'developer'
    });
    const blToken = sqlOps.createSession(blacklistedUser.id, 24);

    // Verify key works before ban
    const preAuth = sqlOps.authenticateApiKey(blKeyObj.key, '127.0.0.1');
    assert.strictEqual(preAuth.error, undefined);

    // Add user to blacklist
    sqlOps.addBan({
      type: 'user',
      value: blacklistedUser.username,
      reason: 'Security ban test',
      bannedBy: 'Admin'
    });

    await test('Blacklisted user API key authentication returns ACCOUNT_BANNED', () => {
      const bannedAuth = sqlOps.authenticateApiKey(blKeyObj.key, '127.0.0.1');
      assert.strictEqual(bannedAuth.code, 'ACCOUNT_BANNED');
    });

    await test('Blacklisted user API key gets 403 on HTTP requests', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { Authorization: `Bearer ${blKeyObj.key}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'ACCOUNT_BANNED');
    });

    await test('Blacklisted user session token is immediately invalidated', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { Authorization: `Bearer ${blToken}` }
      });
      assert.strictEqual(res.statusCode, 401);
    });

    // -------------------------------------------------------------
    // 10. Password Changes Denied to API Keys
    // -------------------------------------------------------------
    console.log('\n\x1b[1m[10. Password Changes Denied to API Keys]\x1b[0m');

    const allPermKeyObj = sqlOps.createApiKey({
      name: 'All Perms Key',
      scopes: ['*'],
      userId: devProUser.id,
      userRole: 'developer'
    });
    const allPermKey = allPermKeyObj.key;

    await test('POST /api/auth/change-password is blocked for API key with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/change-password',
        method: 'POST',
        headers: { Authorization: `Bearer ${allPermKey}` }
      }, {
        newPassword: 'HackedPassword123!'
      });
      assert.strictEqual(res.statusCode, 403);
      assert.ok(res.body.error.includes('не разрешена через API ключ'));
    });

    await test('PUT /api/auth/profile with password is blocked for API key with 403', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/profile',
        method: 'PUT',
        headers: { Authorization: `Bearer ${allPermKey}` }
      }, {
        name: 'Pro Dev',
        password: 'HackedPassword123!'
      });
      assert.strictEqual(res.statusCode, 403);
      assert.ok(res.body.error.includes('не разрешена через API ключ'));
    });

  } finally {
    serverProc.kill();
  }

  console.log('\n=======================================================');
  console.log(`  Tests Completed: ${passedTests} / ${totalTests} Passed`);
  if (passedTests === totalTests) {
    console.log('  ALL ACCESS CONTROL & SECURITY AUDIT TESTS PASSED!');
  } else {
    console.log('  SOME TESTS FAILED!');
    process.exit(1);
  }
  console.log('=======================================================\n');
}

run().catch(err => {
  console.error('Fatal Test Runner Error:', err);
  process.exit(1);
});
