const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

const TEST_PORT = 3288;
let serverProcess = null;

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(body);
        } catch (e) {
          json = body;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          data: json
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

describe('UnoAuth Halloween Theme & Admin Switcher Suite', () => {
  let adminUser, adminToken;
  let devUser, devToken;

  before(async () => {
    const suffix = crypto.randomBytes(4).toString('hex');

    // 1. Create Admin
    adminUser = sqlOps.createUser({
      name: 'Halloween Admin',
      username: `hw_admin_${suffix}`,
      password: 'AdminPassword123!',
      role: 'admin'
    });
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminUser.id);
    adminToken = sqlOps.createSession(adminUser.id, 24, '127.0.0.1', 'Node-Audit-Agent');

    // 2. Create Developer
    devUser = sqlOps.createUser({
      name: 'Regular Developer',
      username: `hw_dev_${suffix}`,
      password: 'DevPassword123!',
      role: 'developer'
    });
    devToken = sqlOps.createSession(devUser.id, 24, '127.0.0.1', 'Node-Dev-Agent');

    // 3. Spawn server process
    serverProcess = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: String(TEST_PORT), HOST: '127.0.0.1' },
      stdio: 'pipe'
    });

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Server failed to start within 10s')), 10000);
      serverProcess.stdout.on('data', (d) => {
        if (d.toString().includes('is running') || d.toString().includes('UnoAuth Enterprise')) {
          clearTimeout(timer);
          resolve();
        }
      });
      serverProcess.on('error', reject);
    });
  });

  after(() => {
    if (serverProcess) {
      serverProcess.kill('SIGKILL');
    }
  });

  test('Public /api/public/theme endpoint returns theme status without authentication', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/public/theme',
      method: 'GET'
    });
    assert.equal(res.statusCode, 200);
    assert.equal(res.data.success, true);
    assert.equal(typeof res.data.halloween, 'boolean');
  });

  test('Public /api/public/config includes theme configuration block', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/public/config',
      method: 'GET'
    });
    assert.equal(res.statusCode, 200);
    assert.ok(res.data.theme);
    assert.equal(typeof res.data.theme.halloween, 'boolean');
  });

  test('Developer calling PUT /api/admin/theme is rejected with 403 Forbidden', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/theme',
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${devToken}`
      }
    }, { halloween: true });
    assert.equal(res.statusCode, 403);
  });

  test('Admin calling PUT /api/admin/theme successfully enables Halloween mode', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/theme',
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    }, { halloween: true });
    assert.equal(res.statusCode, 200);
    assert.equal(res.data.success, true);
    assert.equal(res.data.halloween, true);

    // Verify public endpoint reflects change
    const pubRes = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/public/theme',
      method: 'GET'
    });
    assert.equal(pubRes.data.halloween, true);
  });

  test('Admin calling PUT /api/admin/theme successfully disables Halloween mode', async () => {
    const res = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/admin/theme',
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${adminToken}`
      }
    }, { halloween: false });
    assert.equal(res.statusCode, 200);
    assert.equal(res.data.success, true);
    assert.equal(res.data.halloween, false);

    // Verify public endpoint reflects change
    const pubRes = await request({
      hostname: '127.0.0.1',
      port: TEST_PORT,
      path: '/api/public/theme',
      method: 'GET'
    });
    assert.equal(pubRes.data.halloween, false);
  });
});
