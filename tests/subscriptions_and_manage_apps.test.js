const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { db, sqlOps } = require('../db.js');

describe('Subscriptions and Manage Applications Tests', () => {
  const testUserId = 'usr-subs-test-' + Date.now();
  let testApp;
  let testAppId;

  before(() => {
    // 1. Create a test developer user
    sqlOps.createUser({
      id: testUserId,
      name: 'Subs Dev',
      username: 'subsdev_' + Date.now(),
      email: `subsdev_${Date.now()}@unoauth.su`,
      password: 'SecurePass123!',
      plan: 'Enterprise',
      role: 'developer'
    });

    // 2. Create test application
    testApp = sqlOps.createApplication({
      ownerId: testUserId,
      name: 'UnoSub Application',
      platform: 'Windows C++',
      version: '1.0.0',
      description: 'Subscriptions & Manage Apps test suite'
    });
    testAppId = testApp.id;
  });

  after(() => {
    try {
      db.prepare(`DELETE FROM app_subscriptions WHERE app_id = ?`).run(testAppId);
      db.prepare(`DELETE FROM licenses WHERE app_id = ?`).run(testAppId);
      db.prepare(`DELETE FROM applications WHERE id = ?`).run(testAppId);
      db.prepare(`DELETE FROM users WHERE id = ?`).run(testUserId);
    } catch (_) {}
  });

  test('1. Default Subscription: auto-created with Level 1 on new application', () => {
    const subs = sqlOps.getAppSubscriptions(testAppId, testUserId, 'developer');
    assert.ok(Array.isArray(subs));
    assert.equal(subs.length, 1);
    assert.equal(subs[0].name, 'default');
    assert.equal(subs[0].level, 1);
    assert.equal(subs[0].status, 'active');
  });

  test('2. Create Subscription: creates new tier and validates uniqueness', () => {
    const newSub = sqlOps.createAppSubscription(testAppId, {
      name: 'VIP Tier',
      level: 2
    }, testUserId, 'developer');

    assert.equal(newSub.name, 'VIP Tier');
    assert.equal(newSub.level, 2);
    assert.equal(newSub.status, 'active');

    const subs = sqlOps.getAppSubscriptions(testAppId, testUserId, 'developer');
    assert.equal(subs.length, 2);

    // Conflict on duplicate name
    assert.throws(() => {
      sqlOps.createAppSubscription(testAppId, { name: 'vip tier', level: 3 }, testUserId, 'developer');
    }, /already exists/);

    // Conflict on duplicate level
    assert.throws(() => {
      sqlOps.createAppSubscription(testAppId, { name: 'Diamond Tier', level: 2 }, testUserId, 'developer');
    }, /already exists/);
  });

  test('3. Toggle & Update Subscription status and metadata', () => {
    const subs = sqlOps.getAppSubscriptions(testAppId, testUserId, 'developer');
    const vipSub = subs.find(s => s.name === 'VIP Tier');
    assert.ok(vipSub);

    // Toggle active -> paused
    const toggled = sqlOps.toggleAppSubscription(testAppId, vipSub.id, testUserId, 'developer');
    assert.equal(toggled.status, 'paused');

    // Toggle paused -> active
    const restored = sqlOps.toggleAppSubscription(testAppId, vipSub.id, testUserId, 'developer');
    assert.equal(restored.status, 'active');

    // Update name
    const updated = sqlOps.updateAppSubscription(testAppId, vipSub.id, {
      name: 'VIP Elite',
      level: 3
    }, testUserId, 'developer');
    assert.equal(updated.name, 'VIP Elite');
    assert.equal(updated.level, 3);
  });

  test('4. Delete Subscription: prevents deleting the last remaining subscription', () => {
    const subs = sqlOps.getAppSubscriptions(testAppId, testUserId, 'developer');
    const vipSub = subs.find(s => s.name === 'VIP Elite');
    const defaultSub = subs.find(s => s.name === 'default');

    // Delete VIP Elite (2 subscriptions present -> allowed)
    const delResult = sqlOps.deleteAppSubscription(testAppId, vipSub.id, testUserId, 'developer');
    assert.equal(delResult.success, true);

    const remaining = sqlOps.getAppSubscriptions(testAppId, testUserId, 'developer');
    assert.equal(remaining.length, 1);
    assert.equal(remaining[0].id, defaultSub.id);

    // Attempt to delete last subscription -> throws error
    assert.throws(() => {
      sqlOps.deleteAppSubscription(testAppId, defaultSub.id, testUserId, 'developer');
    }, /Cannot delete the last subscription/);
  });

  test('5. Application Lifecycle: pause, resume, rename, and update description', () => {
    // Pause application
    const paused = sqlOps.pauseApplication(testAppId, testUserId, 'developer');
    assert.equal(paused.status, 'paused');

    // Resume application
    const resumed = sqlOps.resumeApplication(testAppId, testUserId, 'developer');
    assert.equal(resumed.status, 'active');

    // Rename application
    const renamed = sqlOps.renameApplication(testAppId, 'UnoSub App Renamed', testUserId, 'developer');
    assert.equal(renamed.name, 'UnoSub App Renamed');

    // Update description
    const descUpdated = sqlOps.updateAppDescription(testAppId, 'Upgraded description text', testUserId, 'developer');
    assert.equal(descUpdated.description, 'Upgraded description text');
  });

  test('6. Application Secret Rotation', () => {
    const originalApp = sqlOps.getApplicationById(testAppId, testUserId, 'developer');
    const oldSecret = originalApp.app_secret;

    const rotResult = sqlOps.rotateAppSecret(testAppId, testUserId, 'developer');
    assert.ok(rotResult.app_secret);
    assert.notEqual(rotResult.app_secret, oldSecret);

    const updatedApp = sqlOps.getApplicationById(testAppId, testUserId, 'developer');
    assert.equal(updatedApp.app_secret, rotResult.app_secret);
  });

  test('7. Computed fields in getApplications for Manage Apps dashboard', () => {
    const apps = sqlOps.getApplications('', testUserId);
    const myApp = apps.find(a => a.id === testAppId);
    assert.ok(myApp);
    assert.equal(typeof myApp.users_count, 'number');
    assert.equal(typeof myApp.active_sessions, 'number');
    assert.equal(typeof myApp.subscriptions_count, 'number');
    assert.equal(myApp.subscriptions_count, 1);
    assert.equal(myApp.standing, 'Good');
  });
});
