const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const fs = require('node:fs');

// Ensure test DB or isolate
const { db, sqlOps } = require('../db.js');

describe('Releases, Entitlements, Bulk Licenses & SDK Integration Tests', () => {
  let testAppId;
  let testUserId = 'usr-test-releases-01';
  let createdReleaseId;
  let createdEntitlementId;
  let bulkLicenses = [];

  before(() => {
    // Register test developer user
    try {
      sqlOps.createUser({
        id: testUserId,
        name: 'Release Dev',
        username: 'releasedev_' + Date.now(),
        email: `releasedev_${Date.now()}@unoauth.su`,
        passwordHash: 'dummyhash',
        salt: 'dummysalt',
        plan: 'Enterprise',
        role: 'developer'
      });
    } catch (_) {}

    // Create an app for the user
    const app = sqlOps.createApplication({
      ownerId: testUserId,
      name: 'SuperCheats Pro',
      platform: 'Windows',
      version: '1.0.0',
      description: 'Testing releases and entitlements'
    });
    testAppId = app.id;
  });

  after(() => {
    // Cleanup
    try {
      if (testAppId) {
        db.prepare('DELETE FROM releases WHERE application_id = ?').run(testAppId);
        db.prepare('DELETE FROM entitlements WHERE app_id = ?').run(testAppId);
        db.prepare('DELETE FROM licenses WHERE app_id = ?').run(testAppId);
        db.prepare('DELETE FROM applications WHERE id = ?').run(testAppId);
      }
      db.prepare('DELETE FROM users WHERE id = ?').run(testUserId);
    } catch (_) {}
  });

  test('Create release with channel, mandatory flag and checksum', () => {
    const rel = sqlOps.createRelease({
      appId: testAppId,
      version: '1.2.0',
      channel: 'beta',
      checksum: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      fileSize: '15.4 MB',
      downloadUrl: 'https://cdn.unoauth.su/builds/v1.2.0-beta.exe',
      notes: '- Fixed memory injection\n- Added kernel bypass',
      status: 'published',
      isMandatory: 1,
      userId: testUserId,
      userRole: 'developer'
    });

    assert.ok(rel.id, 'Release should have an ID');
    assert.equal(rel.version, '1.2.0');
    assert.equal(rel.channel, 'beta');
    assert.equal(rel.is_mandatory, 1);
    assert.equal(rel.download_count, 0);
    createdReleaseId = rel.id;
  });

  test('Increment release download counter', () => {
    sqlOps.incrementReleaseDownload(createdReleaseId);
    sqlOps.incrementReleaseDownload(createdReleaseId);
    const updated = sqlOps.getReleaseById(createdReleaseId);
    assert.equal(updated.download_count, 2);
  });

  test('Get latest release for auto-updater check', () => {
    const latest = sqlOps.getLatestRelease(testAppId, 'beta');
    assert.ok(latest, 'Latest release should be found');
    assert.equal(latest.version, '1.2.0');
    assert.equal(latest.channel, 'beta');
    assert.equal(latest.is_mandatory, 1);
  });

  test('Create entitlement and list entitlements', () => {
    const ent = sqlOps.createEntitlement({
      appId: testAppId,
      featureKey: 'aimbot_pro',
      name: 'Aimbot & Visuals PRO',
      description: 'Unlock silent aim and wallhack esp',
      planLevel: 'Developer Pro',
      userId: testUserId,
      userRole: 'developer'
    });

    assert.ok(ent.id, 'Entitlement should have an ID');
    assert.equal(ent.feature_key, 'aimbot_pro');
    createdEntitlementId = ent.id;

    const list = sqlOps.getEntitlements(testUserId, 'developer');
    assert.ok(list.some(e => e.feature_key === 'aimbot_pro'));
  });

  test('Create bulk licenses with entitlements attached', () => {
    const res = sqlOps.createBulkLicenses({
      appId: testAppId,
      userId: testUserId,
      userRole: 'developer',
      count: 5,
      prefix: 'VIP-',
      plan: 'Enterprise',
      durationDays: 30,
      maxDevices: 2,
      notes: 'Test batch for resellers',
      entitlementIds: [createdEntitlementId]
    });
    bulkLicenses = res.licenses;

    assert.equal(bulkLicenses.length, 5);
    for (const lic of bulkLicenses) {
      assert.ok(lic.key.startsWith('VIP-'));
      assert.equal(lic.plan, 'Enterprise');
      assert.equal(lic.max_devices, 2);

      // Verify license has entitlement attached
      const lEnts = sqlOps.getLicenseEntitlements(lic.id);
      assert.ok(lEnts.some(e => e.feature_key === 'aimbot_pro'));
    }
  });

  test('License activation returns active entitlements list in response payload', () => {
    const sampleLic = bulkLicenses[0];
    const activated = sqlOps.activateLicense({
      key: sampleLic.key,
      hwid: 'HWID-TEST-PC-01',
      osName: 'Windows 11',
      customerName: 'Test Client'
    });
    assert.equal(activated.valid, true);
    assert.ok(Array.isArray(activated.entitlements));
    assert.ok(activated.entitlements.includes('aimbot_pro'), 'Entitlements array must contain aimbot_pro');
  });

  test('Verify license returns active entitlements list', () => {
    const sampleLic = bulkLicenses[0];
    const verified = sqlOps.verifyLicense({
      key: sampleLic.key,
      hwid: 'HWID-TEST-PC-01'
    });
    assert.equal(verified.valid, true);
    assert.ok(Array.isArray(verified.entitlements));
    assert.ok(verified.entitlements.includes('aimbot_pro'));
  });

  test('Update release notes and status', () => {
    const updated = sqlOps.updateRelease(createdReleaseId, {
      notes: 'Updated notes with hotfix',
      status: 'draft'
    }, testUserId, 'developer');

    assert.equal(updated.notes, 'Updated notes with hotfix');
    assert.equal(updated.status, 'draft');
  });

  test('Delete release and entitlement cleanly', () => {
    sqlOps.deleteRelease(createdReleaseId, testUserId, 'developer');
    const deletedRel = sqlOps.getReleaseById(createdReleaseId);
    assert.equal(deletedRel, null);

    sqlOps.deleteEntitlement(createdEntitlementId, testUserId, 'developer');
    const listAfter = sqlOps.getEntitlements(testUserId, 'developer');
    assert.ok(!listAfter.some(e => e.id === createdEntitlementId));
  });

  test('Free plan keys have UNO- prefix while paid plan keys have no UNO- prefix', () => {
    // 1. Free single license
    const freeLic = sqlOps.createLicense({
      appId: testAppId,
      plan: 'Starter Core',
      durationDays: 7,
      userId: testUserId,
      userRole: 'developer'
    });
    assert.ok(freeLic.license.key.startsWith('UNO-'), `Free license key should start with UNO-, got: ${freeLic.license.key}`);
    assert.match(freeLic.license.key, /^UNO-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

    // 2. Paid single license (Developer Pro)
    const paidLic = sqlOps.createLicense({
      appId: testAppId,
      plan: 'Developer Pro',
      durationDays: 30,
      userId: testUserId,
      userRole: 'developer'
    });
    assert.ok(!paidLic.license.key.startsWith('UNO-'), `Paid license key should not have UNO- prefix, got: ${paidLic.license.key}`);
    assert.match(paidLic.license.key, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

    // 3. Paid single license (Enterprise)
    const entLic = sqlOps.createLicense({
      appId: testAppId,
      plan: 'Enterprise',
      durationDays: 365,
      userId: testUserId,
      userRole: 'developer'
    });
    assert.ok(!entLic.license.key.startsWith('UNO-'), `Enterprise license key should not have UNO- prefix, got: ${entLic.license.key}`);
    assert.match(entLic.license.key, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

    // 4. Bulk generation - Free plan
    const freeBulk = sqlOps.createBulkLicenses({
      appId: testAppId,
      userId: testUserId,
      userRole: 'developer',
      count: 3,
      plan: 'Free'
    });
    assert.equal(freeBulk.licenses.length, 3);
    for (const lic of freeBulk.licenses) {
      assert.ok(lic.key.startsWith('UNO-'), `Bulk free key must start with UNO-, got ${lic.key}`);
    }

    // 5. Bulk generation - Paid plan without custom prefix
    const paidBulk = sqlOps.createBulkLicenses({
      appId: testAppId,
      userId: testUserId,
      userRole: 'developer',
      count: 3,
      plan: 'Developer Pro'
    });
    assert.equal(paidBulk.licenses.length, 3);
    for (const lic of paidBulk.licenses) {
      assert.ok(!lic.key.startsWith('UNO-'), `Bulk paid key must not start with UNO-, got ${lic.key}`);
      assert.match(lic.key, /^[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);
    }
  });

  test('Verify SDK files exist on disk with valid code', () => {
    const cppFile = path.join(__dirname, '..', 'sdk', 'UnoAuth.hpp');
    const csFile = path.join(__dirname, '..', 'sdk', 'UnoAuth.cs');
    const inSdk = path.join(__dirname, '..', 'sdk', 'license_sdk.py');
    const pyFile = fs.existsSync(inSdk) ? inSdk : path.join(__dirname, '..', 'license_sdk.py');

    assert.ok(fs.existsSync(cppFile), 'sdk/UnoAuth.hpp must exist');
    assert.ok(fs.existsSync(csFile), 'sdk/UnoAuth.cs must exist');
    assert.ok(fs.existsSync(pyFile), 'sdk/license_sdk.py must exist');

    const cppContent = fs.readFileSync(cppFile, 'utf-8');
    assert.ok(cppContent.includes('HasEntitlement'), 'UnoAuth.hpp must support HasEntitlement');
    assert.ok(cppContent.includes('CheckUpdate'), 'UnoAuth.hpp must support CheckUpdate');
    assert.ok(cppContent.includes('IsDebuggerPresent'), 'UnoAuth.hpp must include anti-debug');

    const csContent = fs.readFileSync(csFile, 'utf-8');
    assert.ok(csContent.includes('HasEntitlement'), 'UnoAuth.cs must support HasEntitlement');
    assert.ok(csContent.includes('CheckUpdateAsync'), 'UnoAuth.cs must support CheckUpdateAsync');
    assert.ok(csContent.includes('Debugger.IsAttached'), 'UnoAuth.cs must include anti-debug');

    const luaFile = path.join(__dirname, '..', 'sdk', 'UnoAuth.lua');
    assert.ok(fs.existsSync(luaFile), 'sdk/UnoAuth.lua must exist');

    const luaContent = fs.readFileSync(luaFile, 'utf-8');
    assert.ok(luaContent.includes('UnoAuth.new'), 'UnoAuth.lua must support UnoAuth.new');
    assert.ok(luaContent.includes('Authenticate'), 'UnoAuth.lua must support Authenticate');
    assert.ok(luaContent.includes('HasEntitlement'), 'UnoAuth.lua must support HasEntitlement');
    assert.ok(luaContent.includes('PromptKey'), 'UnoAuth.lua must support PromptKey');
    assert.ok(luaContent.includes('getExecutorHwid'), 'UnoAuth.lua must collect executor HWID');
  });

  test('Roblox Luau license activation and verification via API methods', () => {
    // 1. Issue a license for Roblox test
    const lic = sqlOps.createLicense({
      appId: testAppId,
      plan: 'Developer Pro',
      durationDays: 30,
      customerName: 'Roblox_Player_99',
      userId: testUserId,
      userRole: 'developer'
    });

    const key = lic.license.key;
    const testHwid = 'RBX-HWID-WAVE-884219';

    // 2. Activate with Roblox executor metadata
    const activated = sqlOps.activateLicense({
      key,
      hwid: testHwid,
      osName: 'Roblox (Wave Executor)',
      appSlug: testAppId,
      ipAddress: '127.0.0.1'
    });

    assert.equal(activated.valid, true);
    assert.equal(activated.activated, true);
    assert.equal(activated.plan, 'Developer Pro');
    assert.equal(activated.hwid, testHwid);
    assert.ok(Array.isArray(activated.entitlements));

    // 3. Verify license session
    const verified = sqlOps.verifyLicense({
      key,
      hwid: testHwid,
      ipAddress: '127.0.0.1'
    });

    assert.equal(verified.valid, true);
    assert.equal(verified.plan, 'Developer Pro');
  });

  test('Roblox 1-Click Script Protector DB storage and retrieval', () => {
    const rawLua = 'print("XstarHUB Loaded")\nlocal lp = game.Players.LocalPlayer';
    const protectedLua = '-- Protected by UnoAuth\nlocal UnoAuth = loadstring(game:HttpGet("https://unoauth.su/api/v1/roblox/sdk.lua"))()\nUnoAuth:PromptKey(...)';

    // 1. Save protected script
    const saved = sqlOps.saveProtectedScript({
      appId: testAppId,
      userId: testUserId,
      title: 'XstarHUB - Combat & Utilities',
      rawCode: rawLua,
      protectedCode: protectedLua,
      autoLogin: 1,
      virtualized: 1,
      antiTamper: 1
    });

    assert.ok(saved.id);
    assert.equal(saved.appId, testAppId);

    // 2. Retrieve latest protected script
    const fetched = sqlOps.getLatestProtectedScript(testAppId);
    assert.ok(fetched);
    assert.equal(fetched.title, 'XstarHUB - Combat & Utilities');
    assert.equal(fetched.raw_code, rawLua);
    assert.equal(fetched.protected_code, protectedLua);
    assert.equal(fetched.auto_login, 1);
    assert.equal(fetched.virtualized, 1);

    // 3. Update existing protected script
    const updated = sqlOps.saveProtectedScript({
      appId: testAppId,
      userId: testUserId,
      title: 'XstarHUB Updated',
      rawCode: rawLua + '\nprint("v2")',
      protectedCode: protectedLua + '\n-- v2',
      autoLogin: 1,
      virtualized: 1,
      antiTamper: 1
    });

    assert.equal(updated.id, saved.id);
    const fetched2 = sqlOps.getProtectedScriptByApp(testAppId);
    assert.equal(fetched2.title, 'XstarHUB Updated');
    assert.ok(fetched2.protected_code.includes('-- v2'));

    // 4. Test listing user protected scripts catalog
    const userScripts = sqlOps.getUserProtectedScripts(testUserId);
    assert.ok(Array.isArray(userScripts));
    assert.ok(userScripts.length >= 1);
    const userScript = userScripts.find(s => s.app_id === testAppId);
    assert.ok(userScript);
    assert.equal(userScript.title, 'XstarHUB Updated');
    assert.ok(userScript.raw_size > 0);
    assert.ok(userScript.protected_size > 0);

    // 5. Test IDOR protection on delete
    assert.throws(() => {
      sqlOps.deleteProtectedScript(saved.id, 'random-hacker-user-999');
    }, /You do not have permission to delete this script/);

    // 6. Test successful deletion by owner
    const deleted = sqlOps.deleteProtectedScript(saved.id, testUserId);
    assert.equal(deleted, true);
    const fetchedAfterDelete = sqlOps.getLatestProtectedScript(testAppId);
    assert.equal(fetchedAfterDelete, undefined);
  });

  test('Roblox Ophyn UI and UnoAuth Luau SDK integrity', () => {
    const fs = require('fs');
    const path = require('path');
    const sdkPath = path.join(__dirname, '..', 'sdk', 'UnoAuth.lua');
    const ophynPath = path.join(__dirname, '..', 'sdk', 'ophyn_interface.lua');

    assert.ok(fs.existsSync(sdkPath), 'UnoAuth.lua exists');
    assert.ok(fs.existsSync(ophynPath), 'ophyn_interface.lua exists');

    const sdkContent = fs.readFileSync(sdkPath, 'utf8');
    assert.ok(sdkContent.includes('UnoAuth.GetKeySystem'), 'UnoAuth.lua exports GetKeySystem');
    assert.ok(sdkContent.includes('PromptKey'), 'UnoAuth.lua implements PromptKey');
    assert.ok(sdkContent.includes('Plant-Dark'), 'UnoAuth.lua supports Plant-Dark theme');
    assert.ok(sdkContent.includes('Detected'), 'UnoAuth.lua implements detected game card');
    assert.ok(sdkContent.includes('Welcome Back!'), 'UnoAuth.lua implements player avatar card');

    const ophynContent = fs.readFileSync(ophynPath, 'utf8');
    assert.ok(ophynContent.includes('KeySystem.UnoAuth'), 'ophyn_interface.lua exports UnoAuth integration');
    assert.ok(ophynContent.includes('KeySystem.new'), 'ophyn_interface.lua implements KeySystem.new');
    assert.ok(ophynContent.length > 50000, 'ophyn_interface.lua has complete library code');
  });
});


