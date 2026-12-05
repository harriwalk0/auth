/**
 * UnoAuth — Administrator Verify Accounts System Test Suite
 *
 * Validates:
 * 1. Default account state is unverified (is_verified = 0)
 * 2. Unverified state reflected in getUserBySession, getUserById, getUserByUsername, getPublicUserProfile, getAllUsers
 * 3. Regular users cannot verify themselves (PUT /api/auth/profile ignores is_verified)
 * 4. Regular users cannot access /api/admin/users/:id/verify (returns 403 Forbidden)
 * 5. Admin can grant verification via POST /api/admin/users/:id/verify
 * 6. Admin can revoke verification via POST /api/admin/users/:id/verify
 * 7. Admin can update is_verified via PUT /api/admin/users/:id
 * 8. Admin can create an already-verified user via POST /api/admin/users
 * 9. Audit log correctly records 'admin.user_verified' and 'admin.user_unverified'
 * 10. Public profile /api/public/profile/:username accurately reports is_verified: 0 or 1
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

async function runSuite() {
  console.log('\n\x1b[1m=== UnoAuth Administrator Verify Accounts Test Suite ===\x1b[0m\n');

  // 1. Direct DB Unit Tests
  console.log('\x1b[36m[Group 1: Database Operations & Default Verification State]\x1b[0m');

  const randomSuffix = crypto.randomBytes(4).toString('hex');
  const user1Username = `dev_norm_${randomSuffix}`;
  const user2Username = `dev_verif_${randomSuffix}`;

  const user1 = sqlOps.createUser({
    name: 'Normal Developer',
    username: user1Username,
    password: 'Password123!',
    role: 'developer',
    plan: 'Starter Core',
    company: 'Indie Games'
  });

  await test('New user is created with is_verified = 0 by default', async () => {
    assert.strictEqual(user1.is_verified, 0, 'New user must have is_verified = 0');
    const fromDb = db.prepare('SELECT is_verified FROM users WHERE id = ?').get(user1.id);
    assert.strictEqual(fromDb.is_verified, 0, 'DB record must have is_verified = 0');
  });

  await test('getUserById and getUserByUsername return is_verified: 0', async () => {
    const byId = sqlOps.getUserById(user1.id);
    assert.strictEqual(byId.is_verified, 0);
    const byUser = sqlOps.getUserByUsername(user1Username);
    assert.strictEqual(byUser.is_verified, 0);
  });

  await test('getPublicUserProfile returns is_verified: 0 for unverified user', async () => {
    const profile = sqlOps.getPublicUserProfile(user1Username);
    assert(profile, 'Profile must exist');
    assert.strictEqual(profile.is_verified, 0);
  });

  await test('sqlOps.setUserVerified explicitly grants and revokes status', async () => {
    const verified = sqlOps.setUserVerified(user1.id, true);
    assert.strictEqual(verified.is_verified, 1);
    const check1 = sqlOps.getUserById(user1.id);
    assert.strictEqual(check1.is_verified, 1);

    const revoked = sqlOps.setUserVerified(user1.id, false);
    assert.strictEqual(revoked.is_verified, 0);
    const check2 = sqlOps.getUserById(user1.id);
    assert.strictEqual(check2.is_verified, 0);
  });

  await test('createUser supports creating verified user if requested', async () => {
    const user2 = sqlOps.createUser({
      name: 'Preverified Dev',
      username: user2Username,
      password: 'Password123!',
      is_verified: 1
    });
    assert.strictEqual(user2.is_verified, 1);
    const check = sqlOps.getUserById(user2.id);
    assert.strictEqual(check.is_verified, 1);
  });

  await test('sqlOps.updateUserByAdmin allows updating is_verified', async () => {
    const updated = sqlOps.updateUserByAdmin(user1.id, { is_verified: 1 });
    assert.strictEqual(updated.is_verified, 1);
    const check = sqlOps.getUserById(user1.id);
    assert.strictEqual(check.is_verified, 1);
    // revert
    sqlOps.updateUserByAdmin(user1.id, { is_verified: 0 });
  });

  await test('sqlOps.updateUserProfile prevents self-verification (privilege escalation)', async () => {
    // Attempt mass assignment injection through user profile update
    const result = sqlOps.updateUserProfile(user1.id, { name: 'Attempt Hack', is_verified: 1 });
    assert.strictEqual(result.is_verified, 0, 'Normal profile update must never modify is_verified');
    const check = sqlOps.getUserById(user1.id);
    assert.strictEqual(check.is_verified, 0);
  });

  // 2. HTTP Server End-to-End Tests
  console.log('\n\x1b[36m[Group 2: HTTP API, Access Control & Admin Endpoints]\x1b[0m');

  const testPort = 3097;
  const serverProcess = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: String(testPort) },
    stdio: 'pipe'
  });

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server start timed out')), 10000);
    serverProcess.stdout.on('data', data => {
      const msg = data.toString();
      if (msg.includes('is running') || msg.includes('UnoAuth Enterprise') || msg.includes('Server running')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProcess.stderr.on('data', data => {
      const msg = data.toString();
      if (msg.includes('Address already in use')) {
        clearTimeout(timeout);
        reject(new Error('Port already in use'));
      }
    });
  });

  try {
    // Create admin session token directly
    const adminUser = db.prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`).get();
    assert(adminUser, 'Admin user must exist in DB');
    const adminToken = sqlOps.createSession(adminUser.id, 1, '127.0.0.1', 'AdminTester/1.0');

    // Create session for regular user1
    const user1Token = sqlOps.createSession(user1.id, 24, '127.0.0.1', 'TestClient/1.0');

    await test('Regular user GET /api/auth/me returns is_verified: 0', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/auth/me',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${user1Token}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.user.is_verified, 0);
    });

    await test('Regular user GET /api/public/profile/:username returns is_verified: 0', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/public/profile/${user1Username}`,
        method: 'GET'
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.user.is_verified, 0);
    });

    await test('Non-admin cannot grant verification to self or others (403 Forbidden)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${user1.id}/verify`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${user1Token}` }
      }, { is_verified: 1 });
      assert.strictEqual(res.statusCode, 403, 'Non-admin must be forbidden');
    });

    await test('Admin POST /api/admin/users/:id/verify grants verification status', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${user1.id}/verify`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      }, { is_verified: 1 });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.is_verified, 1);
      assert.strictEqual(res.body.user.is_verified, 1);

      // Verify in public profile
      const profRes = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/public/profile/${user1Username}`,
        method: 'GET'
      });
      assert.strictEqual(profRes.body.user.is_verified, 1, 'Public profile must reflect is_verified: 1');
    });

    await test('Admin audit log records admin.user_verified action', async () => {
      const logs = db.prepare(`
        SELECT * FROM audit_logs
        WHERE target_id = ? AND action = 'admin.user_verified'
        ORDER BY timestamp DESC
      `).all(user1.id);
      assert(logs.length > 0, 'Audit log entry must be present');
      assert.strictEqual(logs[0].action, 'admin.user_verified');
    });

    await test('Admin POST /api/admin/users/:id/verify revokes verification status', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${user1.id}/verify`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      }, { is_verified: 0 });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.is_verified, 0);

      // Verify in public profile
      const profRes = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/public/profile/${user1Username}`,
        method: 'GET'
      });
      assert.strictEqual(profRes.body.user.is_verified, 0, 'Public profile must reflect revoked status');
    });

    await test('Admin audit log records admin.user_unverified action', async () => {
      const logs = db.prepare(`
        SELECT * FROM audit_logs
        WHERE target_id = ? AND action = 'admin.user_unverified'
        ORDER BY timestamp DESC
      `).all(user1.id);
      assert(logs.length > 0, 'Audit log entry for unverified must be present');
      assert.strictEqual(logs[0].action, 'admin.user_unverified');
    });

    await test('Admin GET /api/admin/users includes is_verified for all users', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/admin/users',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert(Array.isArray(res.body.data));
      assert(res.body.data.length > 0);
      for (const u of res.body.data) {
        assert(u.is_verified === 0 || u.is_verified === 1, `is_verified must be 0 or 1, got ${u.is_verified}`);
      }
    });

    await test('Admin PUT /api/admin/users/:id updates verification along with other fields', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${user1.id}`,
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      }, {
        name: 'Updated Verified Dev',
        role: 'developer',
        plan: 'Enterprise Studio',
        company: 'MegaStudio',
        is_verified: 1
      });
      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.user.is_verified, 1);
      assert.strictEqual(res.body.user.plan, 'Enterprise Studio');

      const check = sqlOps.getUserById(user1.id);
      assert.strictEqual(check.is_verified, 1);
    });

  } finally {
    serverProcess.kill('SIGTERM');
  }

  console.log(`\n\x1b[1mResults: ${passedTests}/${totalTests} tests passed\x1b[0m\n`);
  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Fatal suite failure:', err);
  process.exit(1);
});
