const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, sqlOps } = require('../db.js');

describe('UnoShield Security, Live Radar & Killswitch Tests', () => {
  const testUserId = 'usr-shield-test-' + Date.now();
  let testApp;
  let testAppId;

  before(() => {
    // 1. Create a test developer
    sqlOps.createUser({
      id: testUserId,
      name: 'Shield Dev',
      username: 'shielddev_' + Date.now(),
      email: `shielddev_${Date.now()}@unoauth.su`,
      password: 'SecurePass123!',
      plan: 'Enterprise',
      role: 'developer'
    });

    // 2. Create test application
    testApp = sqlOps.createApplication({
      ownerId: testUserId,
      name: 'Apex Uno Shield',
      platform: 'Windows C++',
      version: '2.4.0',
      description: 'Anti-cheat protection test suite'
    });
    testAppId = testApp.id;
  });

  after(() => {
    try {
      db.prepare(`DELETE FROM devices WHERE app_id = ?`).run(testAppId);
      db.prepare(`DELETE FROM licenses WHERE app_id = ?`).run(testAppId);
      db.prepare(`DELETE FROM applications WHERE id = ?`).run(testAppId);
      db.prepare(`DELETE FROM users WHERE id = ?`).run(testUserId);
    } catch (_) {}
  });

  test('1. Security Config: updates E2EE, Heartbeat, Anti-Debug, Shadowban', () => {
    const updated = sqlOps.updateAppSecurityConfig(testAppId, {
      e2ee_enabled: 1,
      heartbeat_enabled: 1,
      heartbeat_interval: 20,
      anti_debug_enforce: 1,
      shadowban_mode: 1
    }, testUserId, 'developer');

    assert.equal(updated.e2ee_enabled, 1);
    assert.equal(updated.heartbeat_enabled, 1);
    assert.equal(updated.heartbeat_interval, 20);
    assert.equal(updated.anti_debug_enforce, 1);
    assert.equal(updated.shadowban_mode, 1);
  });

  test('2. Status & MOTD: updates service_status and MOTD announcement', () => {
    const updated = sqlOps.updateAppStatusConfig(testAppId, {
      service_status: 'use_at_risk',
      motd: 'Идет тестирование нового обхода античита'
    }, testUserId, 'developer');

    assert.equal(updated.service_status, 'use_at_risk');
    assert.equal(updated.motd, 'Идет тестирование нового обхода античита');
  });

  test('3. E2EE Handshake: creates session handshake and verifies app status', () => {
    const clientNonce = 'client-random-nonce-12345';
    const hs = sqlOps.verifyAppHandshake(testApp.slug, clientNonce);

    assert.equal(hs.success, true);
    assert.equal(hs.status, 'use_at_risk');
    assert.ok(hs.serverNonce, 'Server nonce should be generated');
    assert.ok(hs.token, 'Session token should be generated');
    assert.equal(hs.motd, 'Идет тестирование нового обхода античита');
  });

  test('4. Live Radar & Heartbeat: records heartbeat pulse and updates OS breakdown', () => {
    const lic = sqlOps.createLicense({
      ownerId: testUserId,
      appId: testAppId,
      plan: 'Enterprise',
      durationDays: 30
    });
    const licId = lic.license ? lic.license.id : lic.id;

    const devId = 'dev-test-' + Date.now();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO devices (id, license_id, app_id, hwid_hash, os_name, ip_address, status, registered_at, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(devId, licId, testAppId, 'HWID-TEST-PC-999', 'Windows 11 Pro 23H2', '82.102.24.12', now, now);

    // Check radar before heartbeat
    const radarInitial = sqlOps.getAppRadarData(testAppId, testUserId, 'developer');
    assert.equal(radarInitial.totalDevices, 1);

    // Send heartbeat
    const hb = sqlOps.handleAppHeartbeat(testApp.slug, {
      hwid: 'HWID-TEST-PC-999',
      isDebuggerPresent: false
    });

    assert.equal(hb.alive, true);
    assert.equal(hb.serviceStatus, 'use_at_risk');

    // Radar should report 1 online user
    const radarAfter = sqlOps.getAppRadarData(testAppId, testUserId, 'developer');
    assert.equal(radarAfter.onlineCount, 1);
    assert.ok(radarAfter.osBreakdown['Windows'] >= 1);
    assert.equal(radarAfter.sessions.length, 1);
    assert.equal(radarAfter.sessions[0].isOnline, true);
  });

  test('5. Shadowban & Anti-Debug: heartbeat traps debuggers', () => {
    // With shadowban enabled:
    const hbShadow = sqlOps.handleAppHeartbeat(testApp.slug, {
      hwid: 'HWID-TEST-PC-999',
      isDebuggerPresent: true
    });
    assert.equal(hbShadow.alive, true);
    assert.equal(hbShadow.shadowbanned, true);
    assert.ok(hbShadow.payloadOffset);

    // Disable shadowban to test hard Anti-Debug enforce
    sqlOps.updateAppSecurityConfig(testAppId, {
      shadowban_mode: 0,
      anti_debug_enforce: 1
    }, testUserId, 'developer');

    const hbHard = sqlOps.handleAppHeartbeat(testApp.slug, {
      hwid: 'HWID-TEST-PC-999',
      isDebuggerPresent: true
    });
    assert.equal(hbHard.alive, false);
    assert.equal(hbHard.action, 'terminate');
  });

  test('6. Kick Session: kicks a specific active device from Live Radar', () => {
    const radar = sqlOps.getAppRadarData(testAppId, testUserId, 'developer');
    const sessionId = radar.sessions[0].id;

    const res = sqlOps.kickAppSession(testAppId, sessionId, testUserId, 'developer');
    assert.equal(res.success, true);

    const checkDev = db.prepare(`SELECT status FROM devices WHERE id = ?`).get(sessionId);
    assert.equal(checkDev.status, 'revoked');
  });

  test('7. Emergency Killswitch: instantly freezes app and revokes all active devices', () => {
    // Add another device
    const lic = sqlOps.createLicense({
      ownerId: testUserId,
      appId: testAppId,
      plan: 'Enterprise',
      durationDays: 30
    });
    const licId = lic.license ? lic.license.id : lic.id;
    const devId = 'dev-test-kill-' + Date.now();
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO devices (id, license_id, app_id, hwid_hash, os_name, ip_address, status, registered_at, last_seen_at)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(devId, licId, testAppId, 'HWID-TEST-PC-888', 'Windows 10', '91.200.12.5', now, now);

    // Trigger Killswitch
    const killedApp = sqlOps.triggerAppKillswitch(testAppId, testUserId, 'developer');
    assert.equal(killedApp.killswitch_active, 1);
    assert.equal(killedApp.service_status, 'frozen');

    // Devices must be revoked
    const activeDevs = db.prepare(`SELECT count(*) as c FROM devices WHERE app_id = ? AND status = 'active'`).get(testAppId).c;
    assert.equal(activeDevs, 0);

    // Handshake throws error when app is frozen
    assert.throws(() => {
      sqlOps.verifyAppHandshake(testApp.slug, 'nonce-should-fail');
    }, /Killswitch/);
  });

  test('8. Killswitch Restoration: restores app to undetected state', () => {
    const restored = sqlOps.restoreAppKillswitch(testAppId, testUserId, 'developer');
    assert.equal(restored.killswitch_active, 0);
    assert.equal(restored.service_status, 'undetected');

    const hs = sqlOps.verifyAppHandshake(testApp.slug, 'nonce-should-pass');
    assert.equal(hs.success, true);
    assert.equal(hs.status, 'undetected');
  });
});
