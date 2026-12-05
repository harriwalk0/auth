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
  console.log('  UnoAuth Settings & Profile Security Test Suite');
  console.log('=======================================================\n');

  const randSuffix = crypto.randomBytes(3).toString('hex');
  const devUsername = `dev_${randSuffix}`;
  const adminUsername = `admin_${randSuffix}`;
  const initialPassword = 'InitialPassword123!';
  const newPassword = 'NewSecretPassword456!';

  // 1. Create Developer User
  const devUser = sqlOps.createUser({
    name: 'Dev Test User',
    username: devUsername,
    password: initialPassword,
    company: 'Dev Corp',
    plan: 'Developer Pro'
  });

  // 2. Create Admin User
  const adminUser = sqlOps.createUser({
    name: 'Admin Test User',
    username: adminUsername,
    password: initialPassword,
    company: 'Security HQ',
    plan: 'Enterprise'
  });
  // Promote adminUser to admin role
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminUser.id);
  const refreshedAdmin = sqlOps.getUserById(adminUser.id);
  assert.strictEqual(refreshedAdmin.role, 'admin');

  console.log('\x1b[1m[1. Unit & Database Layer Verification]\x1b[0m');

  await test('sqlOps.updateUserProfile updates name, company, and password', () => {
    const updated = sqlOps.updateUserProfile(devUser.id, {
      name: 'Dev Renamed',
      company: 'New Company LLC',
      password: newPassword
    });
    assert.strictEqual(updated.name, 'Dev Renamed');
    assert.strictEqual(updated.company, 'New Company LLC');

    // Verify authentication with new password
    const verified = sqlOps.authenticateUser(devUsername, newPassword);
    assert.ok(verified, 'Verification with new password must succeed');
    assert.strictEqual(verified.id, devUser.id);

    // Verify old password no longer works
    const oldVerified = sqlOps.authenticateUser(devUsername, initialPassword);
    assert.strictEqual(oldVerified, null, 'Old password must fail');
  });

  await test('sqlOps.getSettings returns system security settings', () => {
    const settings = sqlOps.getSettings();
    assert.ok(settings, 'Settings must be returned');
    assert.ok('antiDebug' in settings || 'anti_debug' in settings || 'registrationOpen' in settings);
  });

  // --------------------------------------------------------------------------
  // 2. HTTP Server End-to-End Tests
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[2. HTTP Server & Role-Based API Authorization]\x1b[0m');

  const TEST_PORT = 3019;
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
    // Generate session tokens directly
    const devToken = sqlOps.createSession(devUser.id, 24);
    const adminToken = sqlOps.createSession(adminUser.id, 24);

    await test('Unauthenticated GET /api/settings returns 401', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'GET'
      });
      assert.strictEqual(res.statusCode, 401);
    });

    await test('Authenticated Developer GET /api/settings returns 200 (Non-admin access)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      });
      assert.strictEqual(res.statusCode, 200, 'Developer must be able to view settings');
      assert.ok(res.body);
      // Secrets like telegram bot token or recaptcha secret must NOT be leaked
      assert.strictEqual(res.body.telegramBotToken, undefined);
      assert.strictEqual(res.body.recaptchaSecretKey, undefined);
    });

    await test('Authenticated Developer PUT /api/settings returns 403 (Admin Required)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        antiDebug: true,
        antiVm: true
      });
      assert.strictEqual(res.statusCode, 403, 'Non-admin must receive 403 on PUT /api/settings');
    });

    await test('Authenticated Admin PUT /api/settings returns 200', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/settings',
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${adminToken}`
        }
      }, {
        antiDebug: true,
        antiVm: true,
        streamPayload: false
      });
      assert.strictEqual(res.statusCode, 200, 'Admin must be able to update settings');
    });

    await test('Authenticated Developer PUT /api/auth/profile updates profile and password', async () => {
      const updatedPassword = 'FinalUpdatedPassword789!';
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/auth/profile',
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${devToken}`
        }
      }, {
        name: 'Alex Developer Pro',
        company: 'CyberSoft Intl',
        password: updatedPassword
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.user.name, 'Alex Developer Pro');
      assert.strictEqual(res.body.user.company, 'CyberSoft Intl');

      // Check DB directly
      const devInDb = sqlOps.getUserById(devUser.id);
      assert.strictEqual(devInDb.name, 'Alex Developer Pro');
      assert.strictEqual(devInDb.company, 'CyberSoft Intl');

      // Verify login with newly set password
      const reVerify = sqlOps.authenticateUser(devUsername, updatedPassword);
      assert.ok(reVerify, 'Login with newly updated password must succeed');
    });

    // ------------------------------------------------------------------------
    // 3. Static Assets & Directory Traversal Protection
    // ------------------------------------------------------------------------
    console.log('\n\x1b[1m[3. Static Assets Security & UI Accessibility]\x1b[0m');

    await test('Static server serves dashboard.html and styles.css', async () => {
      const htmlRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/dashboard.html',
        method: 'GET'
      });
      assert.strictEqual(htmlRes.statusCode, 200);
      assert.ok(typeof htmlRes.body === 'string' && htmlRes.body.includes('id="view-settings"'));
      assert.ok(htmlRes.body.includes('detail-app-header-keys'));

      const cssRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/styles.css',
        method: 'GET'
      });
      assert.strictEqual(cssRes.statusCode, 200);
      assert.ok(typeof cssRes.body === 'string' && cssRes.body.includes('.mobile-menu-drawer'));
    });

    await test('Sensitive files (.env, unoauth.db, server.js) are blocked from static serving', async () => {
      const blockedPaths = ['/.env', '/unoauth.db', '/server.js', '/db.js'];
      for (const p of blockedPaths) {
        const res = await request({
          hostname: '127.0.0.1',
          port: TEST_PORT,
          path: p,
          method: 'GET'
        });
        assert.ok([403, 404].includes(res.statusCode), `Path ${p} must be blocked (got ${res.statusCode})`);
      }
    });

  } finally {
    serverProc.kill();
  }

  console.log('\n=======================================================');
  console.log(`  Tests completed: ${passedTests}/${totalTests} passed`);
  console.log('=======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Fatal error in test suite:', err);
  process.exit(1);
});
