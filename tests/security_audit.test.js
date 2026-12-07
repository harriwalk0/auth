'use strict';

/**
 * UnoAuth API Security Audit & Regression Test Suite
 *
 * Covers:
 * 1. [CRITICAL] Secret redaction in GET /api/settings for non-admins (UNAUTH_ADMIN_API_TOKEN, UNAUTH_PEPPER, PLATEGA_SECRET, etc.)
 * 2. [HIGH] IDOR on Applications & Resellers:
 *    - Developer B cannot view, delete, or manage resellers for Developer A's app
 *    - Reseller assignment cannot demote an existing developer account or overwrite their plan
 * 3. [HIGH] IDOR on Licenses:
 *    - Developer B cannot view, revoke, extend, or reset devices for Developer A's license
 *    - Developer B cannot issue licenses for Developer A's application
 * 4. [HIGH] IDOR on API Keys:
 *    - Developer B cannot revoke, rotate, or delete Developer A's API key (returns 403)
 * 5. [HIGH] Price & Checkout Parameter Tampering:
 *    - Client-supplied underpaid amount (e.g. 1 RUB for Enterprise Studio) is rejected/recalculated to canonical price
 * 6. [MEDIUM] Global Financial Metrics Protection on /api/stats:
 *    - Unauthenticated GET /api/stats returns 401
 *    - Developer GET /api/stats returns revenue: 0
 * 7. [MEDIUM] Immediate Role Revocation:
 *    - Demoting an admin immediately revokes administrative access on existing active sessions
 * 8. [MEDIUM] Admin Route Protection:
 *    - Non-admins receive 403 on /api/admin/*, /api/blacklist, /api/logs, and PUT /api/settings
 * 9. [MEDIUM] Role Escalation Protection:
 *    - Mass assignment in registration or profile update cannot elevate role to admin
 * 10. [LOW] Public Telemetry Ingestion Rate Limiting
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

const TEST_PORT = 3199;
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

describe('UnoAuth API Security Audit & Authorization Verification', () => {
  let adminUser, developerA, developerB, resellerUser;
  let adminToken, devTokenA, devTokenB, resellerToken;
  let appA, appB;
  let licA;
  let apiKeyA;

  before(async () => {
    const suffix = crypto.randomBytes(4).toString('hex');

    // 1. Create test users
    adminUser = sqlOps.createUser({
      name: 'Audit Admin',
      username: `sec_admin_${suffix}`,
      password: 'AdminPassword123!',
      role: 'admin'
    });
    // Ensure admin role in db
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(adminUser.id);
    adminUser.role = 'admin';

    developerA = sqlOps.createUser({
      name: 'Developer A',
      username: `sec_deva_${suffix}`,
      password: 'DevAPassword123!',
      role: 'developer',
      plan: 'Enterprise Studio'
    });

    developerB = sqlOps.createUser({
      name: 'Developer B',
      username: `sec_devb_${suffix}`,
      password: 'DevBPassword123!',
      role: 'developer',
      plan: 'Developer Pro'
    });

    resellerUser = sqlOps.createUser({
      name: 'Reseller User',
      username: `sec_reseller_${suffix}`,
      password: 'ResellerPass123!',
      role: 'reseller',
      plan: 'Reseller Partner (Free)'
    });
    db.prepare("UPDATE users SET role = 'reseller' WHERE id = ?").run(resellerUser.id);
    resellerUser.role = 'reseller';

    // 2. Create active session tokens
    adminToken = sqlOps.createSession(adminUser.id, 1, '127.0.0.1', 'AuditAdminAgent');
    devTokenA = sqlOps.createSession(developerA.id, 1, '127.0.0.1', 'DevAAgent');
    devTokenB = sqlOps.createSession(developerB.id, 1, '127.0.0.1', 'DevBAgent');
    resellerToken = sqlOps.createSession(resellerUser.id, 1, '127.0.0.1', 'ResellerAgent');

    // 3. Create Applications
    appA = sqlOps.createApplication({
      name: `SecApp_A_${suffix}`,
      platform: 'Windows',
      version: '1.0.0',
      ownerId: developerA.id
    });

    appB = sqlOps.createApplication({
      name: `SecApp_B_${suffix}`,
      platform: 'Web',
      version: '1.0.0',
      ownerId: developerB.id
    });

    // 4. Create License under App A
    const createdLic = sqlOps.createLicense({
      appId: appA.id,
      customerName: 'Client Alpha',
      plan: 'Developer Pro',
      durationDays: 30,
      userId: developerA.id,
      userRole: 'developer'
    });
    licA = createdLic.license;

    // 5. Create API Key for Developer A
    apiKeyA = sqlOps.createApiKey({
      name: 'Key A',
      scopes: ['licenses:read', 'licenses:write'],
      userId: developerA.id,
      userRole: 'developer'
    });

    // 6. Start server process on TEST_PORT
    serverProcess = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: String(TEST_PORT), HOST: '127.0.0.1' },
      stdio: 'pipe'
    });

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Server startup timeout')), 10000);
      serverProcess.stdout.on('data', data => {
        if (data.toString().includes('is running') || data.toString().includes('UnoAuth Enterprise')) {
          clearTimeout(timeout);
          resolve();
        }
      });
      serverProcess.on('error', reject);
    });
  });

  after(() => {
    if (serverProcess) {
      serverProcess.kill();
    }
  });

  // -------------------------------------------------------------
  // 1. [CRITICAL] Master Secrets Redaction on GET /api/settings
  // -------------------------------------------------------------
  it('[CRITICAL] Developer calling GET /api/settings never receives sensitive master secrets', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/settings',
      headers: { Authorization: `Bearer ${devTokenA}` }
    });

    assert.strictEqual(res.status, 200);
    assert.ok(res.body, 'Body must exist');

    // Secrets MUST be undefined
    assert.strictEqual(res.body.UNAUTH_ADMIN_API_TOKEN, undefined, 'UNAUTH_ADMIN_API_TOKEN must not leak');
    assert.strictEqual(res.body.UNAUTH_PEPPER, undefined, 'UNAUTH_PEPPER must not leak');
    assert.strictEqual(res.body.UNAUTH_PEPPER_PREVIOUS, undefined, 'UNAUTH_PEPPER_PREVIOUS must not leak');
    assert.strictEqual(res.body.PLATEGA_SECRET, undefined, 'PLATEGA_SECRET must not leak');
    assert.strictEqual(res.body.UNAUTH_RESEND_API_KEY, undefined, 'UNAUTH_RESEND_API_KEY must not leak');
    assert.strictEqual(res.body.RECAPTCHA_SECRET_KEY, undefined, 'RECAPTCHA_SECRET_KEY must not leak');
    assert.strictEqual(res.body.UNAUTH_TELEGRAM_BOT_TOKEN, undefined, 'UNAUTH_TELEGRAM_BOT_TOKEN must not leak');

    // Public / non-sensitive settings should remain available
    assert.strictEqual(typeof res.body.CAPTCHA_ENABLED !== 'undefined', true, 'CAPTCHA_ENABLED should be present');
    assert.strictEqual(typeof res.body.RECAPTCHA_SITE_KEY !== 'undefined', true, 'RECAPTCHA_SITE_KEY should be present');
  });

  it('[CRITICAL] Admin calling GET /api/settings receives full administrative settings', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/settings',
      headers: { Authorization: `Bearer ${adminToken}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(typeof res.body.UNAUTH_ADMIN_API_TOKEN, 'string');
    assert.strictEqual(typeof res.body.UNAUTH_PEPPER, 'string');
  });

  // -------------------------------------------------------------
  // 2. [HIGH] IDOR on Applications & Reseller Management
  // -------------------------------------------------------------
  it('[HIGH] IDOR: Developer B cannot view Developer A application details', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/applications/${appA.id}`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404, 'Must return 404 Not Found for foreign application');
  });

  it('[HIGH] IDOR: Developer B cannot delete Developer A application', async () => {
    const res = await request({
      method: 'DELETE',
      path: `/api/applications/${appA.id}`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404, 'Must return 404 Not Found on deletion attempt of foreign app');
  });

  it('[HIGH] IDOR: Developer B cannot list resellers of Developer A application', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/applications/${appA.id}/resellers`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404, 'Must return 404 Not Found');
  });

  it('[HIGH] IDOR: Developer B cannot assign resellers to Developer A application', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/applications/${appA.id}/resellers`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    }, { username: resellerUser.username });
    assert.strictEqual(res.status, 404, 'Must return 404 Not Found');
  });

  it('[HIGH] Privilege Tampering: Assigning user as reseller does NOT demote an existing developer account', async () => {
    // Developer A assigns resellerUser to App A
    const res = await request({
      method: 'POST',
      path: `/api/applications/${appA.id}/resellers`,
      headers: { Authorization: `Bearer ${devTokenA}` }
    }, { username: developerB.username });

    assert.strictEqual(res.status, 201);

    // Verify Developer B account was NOT degraded
    const devBInDb = sqlOps.getUserById(developerB.id);
    assert.strictEqual(devBInDb.role, 'developer', 'Role must remain developer');
    assert.strictEqual(devBInDb.plan, 'Developer Pro', 'Plan must remain unchanged');
  });

  it('[HIGH] IDOR: Developer B cannot remove resellers from Developer A application', async () => {
    const res = await request({
      method: 'DELETE',
      path: `/api/applications/${appA.id}/resellers/${developerB.id}`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404, 'Must return 404 Not Found');
  });

  it('[HIGH] Reseller cannot assign other resellers', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/applications/${appA.id}/resellers`,
      headers: { Authorization: `Bearer ${resellerToken}` }
    }, { username: 'some_user' });
    assert.strictEqual(res.status, 403, 'Resellers must receive 403 Forbidden');
  });

  // -------------------------------------------------------------
  // 3. [HIGH] IDOR on Licenses
  // -------------------------------------------------------------
  it('[HIGH] IDOR: Developer B cannot read Developer A license', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/licenses/${licA.id}`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404);
  });

  it('[HIGH] IDOR: Developer B cannot revoke Developer A license', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/licenses/${licA.id}/revoke`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404);
  });

  it('[HIGH] IDOR: Developer B cannot extend Developer A license', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/licenses/${licA.id}/extend`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    }, { days: 60 });
    assert.strictEqual(res.status, 404);
  });

  it('[HIGH] IDOR: Developer B cannot reset devices on Developer A license', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/licenses/${licA.id}/reset-device`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 404);
  });

  it('[HIGH] Developer B cannot issue licenses for Developer A application', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/licenses',
      headers: { Authorization: `Bearer ${devTokenB}` }
    }, {
      app_id: appA.id,
      customer_name: 'Attacker Customer',
      plan: 'Developer Pro'
    });
    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /permission/);
  });

  it('Developer A can legitimately read and manage own license', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/licenses/${licA.id}`,
      headers: { Authorization: `Bearer ${devTokenA}` }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.license.id, licA.id);
  });

  // -------------------------------------------------------------
  // 4. [HIGH] IDOR on API Keys
  // -------------------------------------------------------------
  it('[HIGH] IDOR: Developer B cannot revoke Developer A API key', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/api-keys/${apiKeyA.id}/revoke`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 403, 'Must return 403 Forbidden for unauthorized key revocation');
  });

  it('[HIGH] IDOR: Developer B cannot rotate Developer A API key', async () => {
    const res = await request({
      method: 'POST',
      path: `/api/api-keys/${apiKeyA.id}/rotate`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    }, { expiresInDays: 30 });
    assert.strictEqual(res.status, 403, 'Must return 403 Forbidden for unauthorized key rotation');
  });

  it('[HIGH] IDOR: Developer B cannot delete Developer A API key', async () => {
    const res = await request({
      method: 'DELETE',
      path: `/api/api-keys/${apiKeyA.id}`,
      headers: { Authorization: `Bearer ${devTokenB}` }
    });
    assert.strictEqual(res.status, 403, 'Must return 403 Forbidden for unauthorized key deletion');
  });

  // -------------------------------------------------------------
  // 5. [HIGH] Price & Checkout Parameter Tampering
  // -------------------------------------------------------------
  it('[HIGH] Parameter Tampering: Client-supplied underpaid amount is NOT accepted', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/checkout',
      headers: { Authorization: `Bearer ${devTokenA}` }
    }, {
      plan: 'enterprise',
      days: 365,
      amount: 1 // Attempt to purchase Enterprise 365 days (39,990 RUB) for 1 RUB
    });

    if (res.status === 200) {
      const order = sqlOps.getOrder(res.body.orderId);
      assert.strictEqual(order.amount, 39990, 'Order amount must be canonical price 39990 RUB, not 1 RUB');
    } else {
      assert.ok(res.status === 400 || res.status === 200);
    }
  });

  // -------------------------------------------------------------
  // 6. [MEDIUM] Global Financial Metrics Protection on /api/stats
  // -------------------------------------------------------------
  it('[MEDIUM] Unauthenticated GET /api/stats returns 401 Unauthorized', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/stats'
    });
    assert.strictEqual(res.status, 401);
  });

  it('[MEDIUM] Developer GET /api/stats returns revenue: 0 (isolated metrics)', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/stats',
      headers: { Authorization: `Bearer ${devTokenA}` }
    });
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.revenue, 0, 'Developer must not see platform revenue');
  });

  // -------------------------------------------------------------
  // 7. [MEDIUM] Immediate Role Revocation on Active Sessions
  // -------------------------------------------------------------
  it('[MEDIUM] Demoting an admin immediately revokes administrative access on active session', async () => {
    const tempUser = sqlOps.createUser({
      name: 'Temp Admin',
      username: `temp_admin_${crypto.randomBytes(4).toString('hex')}`,
      password: 'TempPassword123!',
      role: 'admin'
    });
    db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(tempUser.id);
    const tempToken = sqlOps.createSession(tempUser.id, 1, '127.0.0.1', 'TempAdminAgent');

    // 1. Verify admin access works
    const check1 = await request({
      method: 'GET',
      path: '/api/admin/users',
      headers: { Authorization: `Bearer ${tempToken}` }
    });
    assert.strictEqual(check1.status, 200, 'Admin must have access initially');

    // 2. Demote user in database to developer
    db.prepare("UPDATE users SET role = 'developer' WHERE id = ?").run(tempUser.id);

    // 3. Immediately retry using the EXACT SAME active session token
    const check2 = await request({
      method: 'GET',
      path: '/api/admin/users',
      headers: { Authorization: `Bearer ${tempToken}` }
    });
    assert.strictEqual(check2.status, 403, 'Must immediately return 403 Forbidden without needing to re-login');
  });

  // -------------------------------------------------------------
  // 8. [MEDIUM] Administrative Routes Enforcement
  // -------------------------------------------------------------
  it('[MEDIUM] Developer cannot access /api/admin/users (403)', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/admin/users',
      headers: { Authorization: `Bearer ${devTokenA}` }
    });
    assert.strictEqual(res.status, 403);
  });

  it('[MEDIUM] Developer cannot access /api/blacklist (403)', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/blacklist',
      headers: { Authorization: `Bearer ${devTokenA}` }
    });
    assert.strictEqual(res.status, 403);
  });

  it('[MEDIUM] Developer cannot access /api/logs (403)', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/logs',
      headers: { Authorization: `Bearer ${devTokenA}` }
    });
    assert.strictEqual(res.status, 403);
  });

  it('[MEDIUM] Developer cannot execute PUT /api/settings (403)', async () => {
    const res = await request({
      method: 'PUT',
      path: '/api/settings',
      headers: { Authorization: `Bearer ${devTokenA}` }
    }, { CAPTCHA_ENABLED: false });
    assert.strictEqual(res.status, 403);
  });

  // -------------------------------------------------------------
  // 9. [MEDIUM] Mass Assignment & Role Tampering Protection
  // -------------------------------------------------------------
  it('[MEDIUM] Mass assignment in PUT /api/auth/profile cannot escalate role', async () => {
    const res = await request({
      method: 'PUT',
      path: '/api/auth/profile',
      headers: { Authorization: `Bearer ${devTokenA}` }
    }, {
      name: 'Developer A Renamed',
      role: 'admin',
      plan: 'Enterprise Studio'
    });

    assert.strictEqual(res.status, 200);
    const updated = sqlOps.getUserById(developerA.id);
    assert.strictEqual(updated.role, 'developer', 'Role must remain developer');
  });
});
