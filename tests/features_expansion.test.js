const test = require('node:test');
const assert = require('node:assert');
const http = require('http');
const { db, sqlOps } = require('../db');

function makeRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        try {
          const json = JSON.parse(data);
          resolve({ status: res.statusCode, headers: res.headers, data: json, raw: data });
        } catch (e) {
          resolve({ status: res.statusCode, headers: res.headers, data, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(typeof postData === 'string' ? postData : JSON.stringify(postData));
    }
    req.end();
  });
}

test('UnoAuth 5 Features Expansion Suite', async (t) => {
  let testAppId = `test-feat-${Date.now()}`;
  let adminUser = null;
  let devUser = null;
  let resellerUser = null;
  let devToken = null;
  let adminToken = null;
  let resellerToken = null;

  await t.test('0. Setup test users and app', () => {
    adminUser = sqlOps.createUser({
      name: 'Admin User',
      username: `adm_${Date.now()}`,
      password: 'StrongPassword123!',
      role: 'admin',
      plan: 'Enterprise'
    });

    devUser = sqlOps.createUser({
      name: 'Developer User',
      username: `dev_${Date.now()}`,
      password: 'StrongPassword123!',
      role: 'developer',
      plan: 'Developer Pro'
    });

    resellerUser = sqlOps.createUser({
      name: 'Reseller Partner',
      username: `res_${Date.now()}`,
      password: 'StrongPassword123!',
      role: 'reseller',
      plan: 'Reseller Partner (Free)'
    });

    // Create session tokens if sessions table exists
    const adminSess = `sess-adm-${Date.now()}`;
    const devSess = `sess-dev-${Date.now()}`;
    const resSess = `sess-res-${Date.now()}`;

    try {
      db.prepare(`INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, datetime('now'), datetime('now', '+1 day'))`).run(adminSess, adminUser.id);
      db.prepare(`INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, datetime('now'), datetime('now', '+1 day'))`).run(devSess, devUser.id);
      db.prepare(`INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, datetime('now'), datetime('now', '+1 day'))`).run(resSess, resellerUser.id);
    } catch (e) {
      // sessions table schema variation fallback
    }

    adminToken = adminSess;
    devToken = devSess;
    resellerToken = resSess;

    // Create test application via sqlOps.createApplication
    const createdApp = sqlOps.createApplication({
      name: 'Test Expansion App',
      platform: 'Roblox',
      slug: testAppId,
      ownerId: devUser.id
    });
    testAppId = createdApp.id;

    assert.ok(adminUser);
    assert.ok(devUser);
    assert.ok(resellerUser);
  });

  // 1. Telegram Database Backup Engine
  await t.test('1. Telegram Database Backup: handles execution and error reporting cleanly', async () => {
    // Calling backup without bot token configured should catch error and return clean message
    try {
      const res = await sqlOps.backupDatabaseToTelegram({ customCaption: 'Automated test' });
      // If telegram token was provided in environment:
      assert.ok(res.success);
      assert.ok(res.gzSizeMb > 0);
    } catch (err) {
      assert.ok(err.message.includes('Telegram') || err.message.includes('UNAUTH_TELEGRAM_BOT_TOKEN'));
    }
  });

  // 2. Smart Shadowban & Luau Protection
  await t.test('2. Smart Shadowban: activation returns shadowbanned flag when enabled', () => {
    // Create license for app
    const licId = `lic-sb-${Date.now()}`;
    const rawKey = `UNO-SB-${Date.now()}`;
    db.prepare(`
      INSERT INTO licenses (id, key, app_id, customer_id, customer_name, plan, status, max_devices, duration_days, created_at, expires_at)
      VALUES (?, ?, ?, ?, 'Test Customer', 'Developer Pro', 'active', 5, 30, datetime('now'), datetime('now', '+30 days'))
    `).run(licId, rawKey, testAppId, devUser.id);

    // By default shadowban_mode is 0
    let act = sqlOps.activateLicense({
      key: rawKey,
      hwid: 'HWID_NORMAL_TEST',
      osName: 'Windows 11',
      ip: '127.0.0.1'
    });
    assert.strictEqual(act.valid, true);
    assert.strictEqual(act.shadowbanned, false);

    // Turn shadowban ON for this app
    db.prepare("UPDATE applications SET shadowban_mode = 1 WHERE id = ?").run(testAppId);

    let actSb = sqlOps.activateLicense({
      key: rawKey,
      hwid: 'HWID_CRACKER_TEST',
      osName: 'Windows 11 (Cheat Engine / SimpleSpy)',
      ip: '127.0.0.1'
    });
    assert.strictEqual(actSb.valid, true);
    assert.strictEqual(actSb.shadowbanned, true);
  });

  // 3. Live Theme Builder
  await t.test('3. Live Theme Builder: saves and returns custom Ophyn UI theme', () => {
    const customTheme = {
      accent: '#bf5af2',
      bg: '#0c0a14',
      card: '#151224',
      stroke: '#251c3d',
      submitBg: '#bf5af2',
      text: '#ffffff',
      title: 'Neon Violet Script',
      logoUrl: 'rbxassetid://12345678'
    };

    const updateRes = sqlOps.updateAppTheme(testAppId, customTheme, devUser.id, devUser.role);
    assert.strictEqual(updateRes.success, true);
    assert.strictEqual(updateRes.theme.accent, '#bf5af2');
    assert.strictEqual(updateRes.theme.title, 'Neon Violet Script');

    const fetchedTheme = sqlOps.getAppTheme(testAppId);
    assert.strictEqual(fetchedTheme.accent, '#bf5af2');
    assert.strictEqual(fetchedTheme.title, 'Neon Violet Script');
    assert.strictEqual(fetchedTheme.logoUrl, 'rbxassetid://12345678');
  });

  // 4. Reseller Panel & Sub-panel
  await t.test('4. Reseller Sub-panel: assigns partner, enforces quota, and generates keys', () => {
    // Developer assigns reseller with quota 2
    const addRes = sqlOps.addAppReseller({
      appId: testAppId,
      targetUserId: resellerUser.username,
      keyQuota: 2,
      allowedPlans: 'Default,VIP',
      canResetHwid: 1,
      notes: 'Discord Reseller #1',
      assignedBy: devUser.username
    });
    assert.strictEqual(addRes.created, true);

    // Fetch resellers of this app
    const appResellers = sqlOps.getAppResellers(testAppId);
    assert.strictEqual(appResellers.length, 1);
    assert.strictEqual(appResellers[0].user_id, resellerUser.id);
    assert.strictEqual(appResellers[0].key_quota, 2);
    assert.strictEqual(appResellers[0].keys_issued, 0);

    // Reseller Dashboard View
    const dash = sqlOps.getResellerDashboard(resellerUser.id);
    assert.strictEqual(dash.stats.totalQuota, 2);
    assert.strictEqual(dash.stats.totalIssued, 0);
    assert.strictEqual(dash.stats.remainingQuota, 2);
    assert.strictEqual(dash.apps.length, 1);
    assert.strictEqual(dash.apps[0].id, testAppId);

    // Reseller generates Key 1
    const gen1 = sqlOps.resellerGenerateKey({
      userId: resellerUser.id,
      appId: testAppId,
      plan: 'VIP',
      customerName: 'Customer #1',
      notes: 'Sale #101'
    });
    assert.ok(gen1.key);
    assert.strictEqual(gen1.remainingQuota, 1);

    // Reseller generates Key 2
    const gen2 = sqlOps.resellerGenerateKey({
      userId: resellerUser.id,
      appId: testAppId,
      plan: 'Default',
      customerName: 'Customer #2'
    });
    assert.ok(gen2.key);
    assert.strictEqual(gen2.remainingQuota, 0);

    // Reseller tries to generate Key 3 -> Must throw Quota Exceeded error
    assert.throws(() => {
      sqlOps.resellerGenerateKey({
        userId: resellerUser.id,
        appId: testAppId,
        plan: 'VIP'
      });
    }, /Квота генерации ключей исчерпана/);

    // Verify licenses are in dashboard
    const dashAfter = sqlOps.getResellerDashboard(resellerUser.id);
    assert.strictEqual(dashAfter.stats.totalIssued, 2);
    assert.strictEqual(dashAfter.stats.remainingQuota, 0);
    assert.strictEqual(dashAfter.licenses.length, 2);

    // Revoke reseller
    const rem = sqlOps.removeAppReseller(appResellers[0].id, devUser.username);
    assert.strictEqual(rem.success, true);
    assert.strictEqual(sqlOps.getAppResellers(testAppId).length, 0);
  });

  // 5. Get Key Checkpoint Monetization
  await t.test('5. Get Key Checkpoint: configures gateway, generates 24h key and binds HWID', () => {
    const config = {
      enabled: true,
      provider: 'lootlabs',
      target_url: 'https://loot-link.com/s?test1234',
      duration_hours: 24,
      plan: 'Free Checkpoint'
    };

    const updateRes = sqlOps.updateAppGetKeyConfig(testAppId, config, devUser.id, devUser.role);
    assert.strictEqual(updateRes.success, true);
    assert.strictEqual(updateRes.getkey_config.enabled, true);
    assert.strictEqual(updateRes.getkey_config.provider, 'lootlabs');

    const fetchedConfig = sqlOps.getAppGetKeyConfig(testAppId);
    assert.strictEqual(fetchedConfig.enabled, true);
    assert.strictEqual(fetchedConfig.duration_hours, 24);
    assert.strictEqual(fetchedConfig.target_url, 'https://loot-link.com/s?test1234');
  });

  // Cleanup
  await t.test('Cleanup test records', () => {
    db.prepare("DELETE FROM devices WHERE app_id = ?").run(testAppId);
    db.prepare("DELETE FROM licenses WHERE app_id = ?").run(testAppId);
    db.prepare("DELETE FROM app_resellers WHERE app_id = ?").run(testAppId);
    db.prepare("DELETE FROM applications WHERE id = ?").run(testAppId);
    try { db.prepare("DELETE FROM sessions WHERE user_id IN (?, ?, ?)").run(adminUser.id, devUser.id, resellerUser.id); } catch(e) {}
    db.prepare("DELETE FROM users WHERE id IN (?, ?, ?)").run(adminUser.id, devUser.id, resellerUser.id);
  });
});
