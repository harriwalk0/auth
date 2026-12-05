'use strict';

/**
 * UnoAuth Admin Verify Accounts Test Suite
 *
 * Covers:
 * 1. Default user creation: is_verified = 0
 * 2. Profile exposure: is_verified = 0 by default, 1 when verified
 * 3. Access control: non-admin cannot access /api/admin/users/:id/verify (403)
 * 4. Self-escalation prevention: PUT /api/auth/profile ignores is_verified
 * 5. Admin verify API: POST /api/admin/users/:id/verify toggles/sets is_verified
 * 6. Admin user update: PUT /api/admin/users/:id supports is_verified
 * 7. Admin user create: POST /api/admin/users supports is_verified
 * 8. Audit logs: admin.user_verified and admin.user_unverified logged
 * 9. Admin users list: GET /api/admin/users returns is_verified
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

const TEST_PORT = 3197;
let serverProcess = null;

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      port: TEST_PORT,
      host: '127.0.0.1',
      ...options
    }, (res) => {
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
          status: res.statusCode,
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

describe('UnoAuth Admin Verify Accounts & Badge Protection', () => {
  let adminUser = null;
  let adminToken = null;
  let normalUser = null;
  let normalToken = null;

  before(async () => {
    // 1. Get or create admin user and session
    adminUser = db.prepare(`SELECT * FROM users WHERE role = 'admin' LIMIT 1`).get();
    assert(adminUser, 'Admin user must exist in DB');
    adminToken = sqlOps.createSession(adminUser.id, 24, '127.0.0.1', 'AdminTest/1.0');

    // 2. Create normal test user
    const uname = `verify_target_${crypto.randomBytes(4).toString('hex')}`;
    normalUser = sqlOps.createUser({
      name: 'Unverified Developer',
      username: uname,
      password: 'StrongPassword123!',
      role: 'developer',
      plan: 'Starter Core'
    });
    normalToken = sqlOps.createSession(normalUser.id, 24, '127.0.0.1', 'NormalDev/1.0');

    // 3. Spawn server
    serverProcess = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: String(TEST_PORT) },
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
  });

  after(() => {
    if (serverProcess) {
      serverProcess.kill('SIGTERM');
    }
  });

  it('defaults is_verified to 0 for newly created users', () => {
    assert.strictEqual(normalUser.is_verified, 0);
    const inDb = db.prepare('SELECT is_verified FROM users WHERE id = ?').get(normalUser.id);
    assert.strictEqual(inDb.is_verified, 0);
  });

  it('exposes is_verified: 0 in /api/auth/me for unverified user', async () => {
    const res = await request({
      path: '/api/auth/me',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${normalToken}` }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.is_verified, 0);
  });

  it('exposes is_verified: 0 in /api/public/profile/:username for unverified user', async () => {
    const res = await request({
      path: `/api/public/profile/${normalUser.username}`,
      method: 'GET'
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.is_verified, 0);
  });

  it('blocks non-admin users from accessing /api/admin/users/:id/verify (403)', async () => {
    const res = await request({
      path: `/api/admin/users/${normalUser.id}/verify`,
      method: 'POST',
      headers: { 'Authorization': `Bearer ${normalToken}` }
    }, { is_verified: 1 });
    assert.strictEqual(res.status, 403);
  });

  it('prevents privilege escalation: PUT /api/auth/profile ignores is_verified', async () => {
    const res = await request({
      path: '/api/auth/profile',
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${normalToken}` }
    }, { name: 'Escalation Attempt', is_verified: 1 });
    assert.strictEqual(res.status, 200);

    const check = sqlOps.getUserById(normalUser.id);
    assert.strictEqual(check.is_verified, 0, 'User must remain unverified');
  });

  it('allows admin to grant verified status via POST /api/admin/users/:id/verify', async () => {
    const res = await request({
      path: `/api/admin/users/${normalUser.id}/verify`,
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    }, { is_verified: 1 });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.is_verified, 1);
    assert.strictEqual(res.body.user.is_verified, 1);

    // Verify public profile reflects verified status
    const profRes = await request({
      path: `/api/public/profile/${normalUser.username}`,
      method: 'GET'
    });
    assert.strictEqual(profRes.body.user.is_verified, 1);

    // Verify audit log
    const logs = db.prepare(`
      SELECT * FROM audit_logs
      WHERE target_id = ? AND action = 'admin.user_verified'
      ORDER BY timestamp DESC
    `).all(normalUser.id);
    assert(logs.length > 0);
  });

  it('allows admin to revoke verified status via POST /api/admin/users/:id/verify', async () => {
    const res = await request({
      path: `/api/admin/users/${normalUser.id}/verify`,
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    }, { is_verified: 0 });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.is_verified, 0);

    const profRes = await request({
      path: `/api/public/profile/${normalUser.username}`,
      method: 'GET'
    });
    assert.strictEqual(profRes.body.user.is_verified, 0);

    const logs = db.prepare(`
      SELECT * FROM audit_logs
      WHERE target_id = ? AND action = 'admin.user_unverified'
      ORDER BY timestamp DESC
    `).all(normalUser.id);
    assert(logs.length > 0);
  });

  it('includes is_verified for all users in GET /api/admin/users', async () => {
    const res = await request({
      path: '/api/admin/users',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    });
    assert.strictEqual(res.status, 200);
    assert(Array.isArray(res.body.data));
    assert(res.body.data.some(u => u.id === normalUser.id));
    for (const u of res.body.data) {
      assert(u.is_verified === 0 || u.is_verified === 1);
    }
  });

  it('allows admin to update is_verified via PUT /api/admin/users/:id', async () => {
    const res = await request({
      path: `/api/admin/users/${normalUser.id}`,
      method: 'PUT',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    }, {
      name: 'Verified Via Put',
      role: 'developer',
      plan: 'Enterprise Studio',
      is_verified: 1
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.is_verified, 1);

    const check = sqlOps.getUserById(normalUser.id);
    assert.strictEqual(check.is_verified, 1);
  });

  it('allows admin to create pre-verified users via POST /api/admin/users', async () => {
    const newUsername = `preverif_${crypto.randomBytes(4).toString('hex')}`;
    const res = await request({
      path: '/api/admin/users',
      method: 'POST',
      headers: { 'Authorization': `Bearer ${adminToken}` }
    }, {
      name: 'Preverified Admin Created',
      username: newUsername,
      password: 'StrongPassword123!',
      role: 'developer',
      plan: 'Developer Pro',
      is_verified: 1
    });
    assert.strictEqual(res.status, 201);
    assert.strictEqual(res.body.user.is_verified, 1);

    const check = sqlOps.getUserById(res.body.user.id);
    assert.strictEqual(check.is_verified, 1);
  });
});
