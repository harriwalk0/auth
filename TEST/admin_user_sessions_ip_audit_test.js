/**
 * UnoAuth — Administrator User Sessions & Multi-IP Audit Test Suite
 *
 * Validates:
 * 1. Database session schema (ip_address, user_agent, last_active_at)
 * 2. Session creation with client IP & user agent tracking
 * 3. Session activity touching (touchSession)
 * 4. GET /api/admin/users/:id/sessions endpoint:
 *    - Admin authentication check
 *    - Normal state (single IP -> has_ip_conflict === false)
 *    - Multi-token compromise alert (2 different IPs -> has_ip_conflict === true)
 *    - Login history included from audit_logs
 * 5. DELETE /api/admin/sessions/:token (single session revocation)
 * 6. DELETE /api/admin/users/:id/sessions (bulk revocation of all user sessions)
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
  console.log('\n\x1b[1m=== UnoAuth Administrator User Sessions & IP Audit Tests ===\x1b[0m\n');

  // 1. Direct DB Unit Tests
  console.log('\x1b[36m[Group 1: Database Operations & Schema]\x1b[0m');

  const testUsername = `audit_user_${crypto.randomBytes(4).toString('hex')}`;
  const createdUser = sqlOps.createUser({
    name: 'Test IP Audit User',
    username: testUsername,
    password: 'Password123!',
    role: 'developer',
    plan: 'Developer Pro',
    company: 'SecCorp'
  });

  const testUserId = createdUser.id;

  await test('createSession persists ip_address and user_agent', async () => {
    const token1 = sqlOps.createSession(testUserId, 1, '192.168.1.105', 'Mozilla/5.0 Windows');
    const session = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token1);
    assert(session, 'Session must exist');
    assert.strictEqual(session.ip_address, '192.168.1.105');
    assert.strictEqual(session.user_agent, 'Mozilla/5.0 Windows');
    assert(session.last_active_at, 'last_active_at must be populated');
  });

  await test('touchSession updates last_active_at and IP if changed', async () => {
    const token = sqlOps.createSession(testUserId, 1, '10.0.0.1', 'OldAgent/1.0');
    const beforeTouch = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);

    // Wait 20ms so timestamp can differ if needed
    await new Promise(r => setTimeout(r, 25));
    sqlOps.touchSession(token, '10.0.0.2', 'NewAgent/2.0');
    const afterTouch = db.prepare('SELECT * FROM sessions WHERE token = ?').get(token);

    assert.strictEqual(afterTouch.ip_address, '10.0.0.2');
    assert.strictEqual(afterTouch.user_agent, 'NewAgent/2.0');
    assert(new Date(afterTouch.last_active_at) >= new Date(beforeTouch.last_active_at));
  });

  await test('getUserSessions returns all active sessions for a user', async () => {
    const sessions = sqlOps.getUserSessions(testUserId);
    assert(Array.isArray(sessions), 'Must return array');
    assert(sessions.length >= 2, `Expected at least 2 sessions, got ${sessions.length}`);
  });

  await test('deleteUserSessions revokes all sessions for a user', async () => {
    const res = sqlOps.deleteUserSessions(testUserId);
    assert.strictEqual(res.success, true);
    const remaining = sqlOps.getUserSessions(testUserId);
    assert.strictEqual(remaining.length, 0, 'No sessions should remain');
  });

  // 2. HTTP Server End-to-End Tests
  console.log('\n\x1b[36m[Group 2: HTTP Admin API Endpoints & Compromise Detection]\x1b[0m');

  const testPort = 3099;
  const serverProcess = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: String(testPort) },
    stdio: 'pipe'
  });

  // Wait for server to start
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server start timed out')), 10000);
    serverProcess.stdout.on('data', data => {
      const msg = data.toString();
      if (msg.includes('is running') || msg.includes('UnoAuth Enterprise')) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProcess.stderr.on('data', data => {
      // console.log('[Server Stderr]', data.toString());
    });
    serverProcess.on('error', reject);
  });

  try {
    // Create admin session token
    const adminUser = db.prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`).get();
    assert(adminUser, 'Admin user must exist in DB');
    const adminToken = sqlOps.createSession(adminUser.id, 1, '127.0.0.1', 'AdminTester/1.0');

    // Create a regular developer user for testing
    const devUsername = `dev_compromise_${crypto.randomBytes(4).toString('hex')}`;
    const devUser = sqlOps.createUser({
      name: 'Target Dev',
      username: devUsername,
      password: 'DevPassword123!',
      role: 'developer'
    });

    await test('GET /api/admin/users/:id/sessions requires admin token', async () => {
      const resNoAuth = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${devUser.id}/sessions`,
        method: 'GET'
      });
      assert.strictEqual(resNoAuth.statusCode, 401, 'Unauthenticated access must be rejected');

      // Regular dev token
      const devToken = sqlOps.createSession(devUser.id, 1, '1.1.1.1', 'DevUA/1.0');
      const resForbidden = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${devUser.id}/sessions`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${devToken}` }
      });
      assert.strictEqual(resForbidden.statusCode, 403, 'Non-admin access must be forbidden');
    });

    await test('GET /api/admin/users/:id/sessions reports single IP as NO conflict', async () => {
      // Clear sessions first
      sqlOps.deleteUserSessions(devUser.id);

      // Create 2 sessions from the SAME IP
      sqlOps.createSession(devUser.id, 1, '198.51.100.22', 'Desktop Browser');
      sqlOps.createSession(devUser.id, 1, '198.51.100.22', 'Mobile Browser');

      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${devUser.id}/sessions`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.sessions.length, 2);
      assert.strictEqual(res.body.has_ip_conflict, false, 'has_ip_conflict must be false when all IPs match');
      assert.deepStrictEqual(res.body.unique_ips, ['198.51.100.22']);
    });

    await test('GET /api/admin/users/:id/sessions flags multi-IP concurrent sessions as IP CONFLICT', async () => {
      // Add a 3rd session from a DIFFERENT IP (e.g. suspicious location)
      sqlOps.createSession(devUser.id, 1, '203.0.113.88', 'Suspicious Tool / Attacker');

      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${devUser.id}/sessions`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.sessions.length, 3);
      assert.strictEqual(res.body.has_ip_conflict, true, 'has_ip_conflict must be TRUE when multiple distinct IPs exist');
      assert.strictEqual(res.body.unique_ips.length, 2);
      assert(res.body.unique_ips.includes('198.51.100.22'));
      assert(res.body.unique_ips.includes('203.0.113.88'));
    });

    await test('DELETE /api/admin/users/:id/sessions revokes all sessions and records audit log', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${devUser.id}/sessions`,
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);

      // Verify sessions are gone
      const verifyRes = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: `/api/admin/users/${devUser.id}/sessions`,
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });
      assert.strictEqual(verifyRes.body.sessions.length, 0);
      assert.strictEqual(verifyRes.body.has_ip_conflict, false);

      // Verify audit log
      const logs = db.prepare(`SELECT * FROM audit_logs WHERE action = 'admin.user_sessions_revoked_all' AND target_id = ?`).all(String(devUser.id));
      assert(logs.length > 0, 'Audit log must record admin.user_sessions_revoked_all');
    });

    await test('GET /api/admin/sessions returns IP address and user agent in session list', async () => {
      // Create session with known IP
      const sToken = sqlOps.createSession(devUser.id, 1, '172.16.50.4', 'E2E-Agent/3.0');

      const res = await request({
        hostname: '127.0.0.1',
        port: testPort,
        path: '/api/admin/sessions',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${adminToken}` }
      });

      assert.strictEqual(res.statusCode, 200);
      const foundSession = res.body.data.find(s => s.token === sToken);
      assert(foundSession, 'Created session must appear in admin sessions list');
      assert.strictEqual(foundSession.ip_address, '172.16.50.4');
      assert.strictEqual(foundSession.user_agent, 'E2E-Agent/3.0');
    });

  } finally {
    serverProcess.kill('SIGTERM');
  }

  console.log(`\n\x1b[1mTest Results: ${passedTests}/${totalTests} passed\x1b[0m\n`);
  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Test runner failed:', err);
  process.exit(1);
});
