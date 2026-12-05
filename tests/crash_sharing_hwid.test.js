const test = require('node:test');
const assert = require('node:assert');
const { db, sqlOps } = require('../db');
const {
  calculateShannonEntropy,
  analyzeHwidIntegrity,
  evaluateImpossibleTravel,
  detectCountry
} = require('../device-detector');

test('Live Crash Logs, Impossible Travel Guard & HWID Spoof/VM Detection Suite', async (t) => {
  let testAppId = `test-sec-${Date.now()}`;
  let devUser = null;

  await t.test('0. Setup test developer and app', () => {
    devUser = sqlOps.createUser({
      name: 'Security Tester',
      username: `sec_${Date.now()}`,
      password: 'StrongPassword123!',
      role: 'developer',
      plan: 'Developer Pro'
    });

    const app = sqlOps.createApplication({
      name: 'Security Test App',
      platform: 'Roblox',
      slug: testAppId,
      ownerId: devUser.id
    });
    testAppId = app.id;

    assert.ok(devUser);
    assert.ok(testAppId);
  });

  // Feature #6: Heuristics & Shannon Entropy Analysis
  await t.test('1. Device Detector: Shannon Entropy and VM / Spoof Integrity', () => {
    // 1.1 Entropy
    const lowEntropyHwid = '00000000000000000000000000000000';
    const lowEntropyResult = calculateShannonEntropy(lowEntropyHwid);
    assert.ok(lowEntropyResult < 1.0, `Expected low entropy, got: ${lowEntropyResult}`);

    const randomHexHwid = 'd41d8cd98f00b204e9800998ecf8427e';
    const randomEntropy = calculateShannonEntropy(randomHexHwid);
    assert.ok(randomEntropy > 3.0, `Expected high entropy, got: ${randomEntropy}`);

    // 1.2 Spoof Integrity
    const spoofAnalysis = analyzeHwidIntegrity('00000000000000000000000000000000');
    assert.strictEqual(spoofAnalysis.isSpoofed, true);
    assert.ok(spoofAnalysis.riskScore >= 70);

    const normalAnalysis = analyzeHwidIntegrity('f3b92c4a-7182-4c91-9a72-8812de49a1bc', {
      displayRes: '1920x1080',
      isVm: false
    });
    assert.strictEqual(normalAnalysis.isSpoofed, false);
    assert.strictEqual(normalAnalysis.isVm, false);

    // 1.3 VM Detection
    const vmAnalysis = analyzeHwidIntegrity('f3b92c4a-7182-4c91-9a72-8812de49a1bc', {
      vmMarkers: ['VMware SVGA 3D', 'VMware, Inc.'],
      displayRes: '800x600',
      isVm: true
    });
    assert.strictEqual(vmAnalysis.isVm, true);
    assert.ok(vmAnalysis.riskScore >= 60);
  });

  // Feature #5: Impossible Travel & Account Sharing Analysis
  await t.test('2. Impossible Travel Guard: evaluates geo shift and subnet changes', () => {
    // 2.1 Same IP -> Safe
    const safeCheck = evaluateImpossibleTravel({
      currentIp: '185.12.34.56',
      lastIp: '185.12.34.56',
      lastSeenAt: new Date(Date.now() - 5000).toISOString(),
      currentCountry: 'RU',
      lastCountry: 'RU'
    });
    assert.strictEqual(safeCheck.isSuspicious, false);

    // 2.2 Impossible Travel: RU to US in 5 seconds
    const travelCheck = evaluateImpossibleTravel({
      currentIp: '104.28.19.1',
      lastIp: '95.173.136.1',
      lastSeenAt: new Date(Date.now() - 5000).toISOString(),
      currentCountry: 'US',
      lastCountry: 'RU'
    });
    assert.strictEqual(travelCheck.isSuspicious, true);
    assert.strictEqual(travelCheck.impossibleTravel, true);
    assert.ok(travelCheck.reason.includes('перемещение'));

    // 2.3 Country detection helper
    assert.strictEqual(detectCountry('127.0.0.1'), 'LOCAL');
    assert.strictEqual(detectCountry({ headers: { 'cf-ipcountry': 'US' } }, '8.8.8.8'), 'US');
  });

  // Feature #4: Crash Logs Collection & Management
  await t.test('3. Client Crash Logs: saves, filters, and clears error traces', () => {
    // 3.1 Log crashes
    const c1 = sqlOps.logClientCrash(testAppId, {
      licenseKey: 'TEST-KEY-0001',
      errorMessage: 'attempt to index nil with FieldX',
      stackTrace: 'Script.lua:42 in function Init\nmain.lua:10 in function <anonymous>',
      executor: 'Synapse Z',
      platform: 'Windows',
      placeId: '12345678',
      lineNumber: '42',
      userIdentifier: 'RobloxUser_99',
      ipAddress: '185.10.20.30'
    });
    assert.strictEqual(c1.success, true);
    assert.strictEqual(c1.logged, true);

    const c2 = sqlOps.logClientCrash(testAppId, {
      licenseKey: 'TEST-KEY-0002',
      errorMessage: 'loadstring failed: syntax error near <eof>',
      stackTrace: 'loader.lua:105 in function Run',
      executor: 'Wave',
      platform: 'Windows',
      placeId: '87654321',
      lineNumber: '105',
      userIdentifier: 'RobloxUser_100',
      ipAddress: '185.10.20.31'
    });
    assert.strictEqual(c2.success, true);

    // 3.2 Retrieve logs
    const logs = sqlOps.getAppCrashLogs(testAppId, devUser.id, devUser.role);
    assert.strictEqual(logs.totalCount, 2);
    assert.strictEqual(logs.crashes.length, 2);
    assert.strictEqual(logs.executorStats.length, 2);

    // 3.3 Search & filter
    const searchLogs = sqlOps.getAppCrashLogs(testAppId, devUser.id, devUser.role, { search: 'syntax error' });
    assert.strictEqual(searchLogs.crashes.length, 1);
    assert.strictEqual(searchLogs.crashes[0].executor, 'Wave');

    const executorLogs = sqlOps.getAppCrashLogs(testAppId, devUser.id, devUser.role, { executor: 'Synapse Z' });
    assert.strictEqual(executorLogs.crashes.length, 1);
    assert.strictEqual(executorLogs.crashes[0].executor, 'Synapse Z');

    // 3.4 Clear logs
    const clearRes = sqlOps.clearAppCrashLogs(testAppId, devUser.id, devUser.role);
    assert.strictEqual(clearRes.cleared, true);
    assert.strictEqual(clearRes.count, 2);

    const emptyLogs = sqlOps.getAppCrashLogs(testAppId, devUser.id, devUser.role);
    assert.strictEqual(emptyLogs.totalCount, 0);
    assert.strictEqual(emptyLogs.crashes.length, 0);
  });

  // Enforcement: Impossible Travel Auto-Freeze in activateLicense / verifyLicense
  await t.test('4. Auto-Freeze on Impossible Travel during License Verification', () => {
    // Enable sharing guard and auto-freeze
    sqlOps.updateAppSecurityConfig(testAppId, {
      sharing_guard_enabled: 1,
      auto_freeze_sharing: 1,
      anti_spoof_enforce: 0,
      anti_vm: 0
    }, devUser.id, devUser.role);

    // Create a license
    const rawLic1 = sqlOps.createLicense({
      appId: testAppId,
      key: `TRAVEL-TEST-${Date.now()}`,
      plan: 'Lifetime',
      maxDevices: 2,
      durationDays: 30,
      customerName: 'Traveler'
    });
    const lic = rawLic1.license || rawLic1;

    // 1st activation from RU IP
    const act = sqlOps.activateLicense({
      key: lic.key,
      hwid: 'hwid-laptop-ru-987123',
      ipAddress: '95.173.136.1',
      country: 'RU'
    });
    assert.strictEqual(act.valid, true);

    // Immediate 2nd verification from US IP (impossible travel detected!)
    // Should throw error because auto_freeze_sharing = 1 suspends the key
    assert.throws(() => {
      sqlOps.verifyLicense({
        key: lic.key,
        hwid: 'hwid-laptop-ru-987123',
        ipAddress: '104.28.19.1',
        country: 'US'
      });
    }, /Ключ временно заморожен из-за подозрения на несанкционированный шеринг/);

    // Check database flag
    const updatedLic = db.prepare('SELECT status, sharing_flag, sharing_reason FROM licenses WHERE id = ?').get(lic.id);
    assert.strictEqual(updatedLic.status, 'suspended');
    assert.strictEqual(updatedLic.sharing_flag, 1);
    assert.ok(updatedLic.sharing_reason.includes('перемещение'));
  });

  // Enforcement: HWID Spoofing & VM Lock Enforcement
  await t.test('5. HWID Anti-Spoofing and Anti-VM Lock Enforcement', () => {
    // Enable anti-spoof and anti-vm enforcement
    sqlOps.updateAppSecurityConfig(testAppId, {
      sharing_guard_enabled: 1,
      auto_freeze_sharing: 0,
      anti_spoof_enforce: 1,
      anti_vm: 1
    }, devUser.id, devUser.role);

    const rawLic2 = sqlOps.createLicense({
      appId: testAppId,
      key: `SPOOF-TEST-${Date.now()}`,
      plan: 'Lifetime',
      maxDevices: 1,
      durationDays: 30,
      customerName: 'SpoofTester'
    });
    const lic = rawLic2.license || rawLic2;

    // Attempt 1: Dummy low-entropy HWID with anti_spoof_enforce = 1 -> Must be blocked
    assert.throws(() => {
      sqlOps.activateLicense({
        key: lic.key,
        hwid: '00000000000000000000000000000000'
      });
    }, /Обнаружен фиктивный или спуфнутый HWID/);

    // Attempt 2: VM markers with anti_vm = 1 -> Must be blocked
    assert.throws(() => {
      sqlOps.activateLicense({
        key: lic.key,
        hwid: 'e4d9b231-7192-41a9-b341-9988221155aa',
        isVm: true,
        vmMarkers: 'VMware SVGA 3D'
      });
    }, /Запуск на виртуальных машинах запрещен/);

    // Attempt 3: Legitimate HWID & real machine -> Must succeed
    const validActivation = sqlOps.activateLicense({
      key: lic.key,
      hwid: 'e4d9b231-7192-41a9-b341-9988221155aa',
      isVm: false,
      displayRes: '1920x1080',
      ipAddress: '185.12.34.56'
    });
    assert.strictEqual(validActivation.valid, true);

    // Check device record has risk score and clean flags
    const devRecord = db.prepare('SELECT is_spoofed, is_vm, risk_score FROM devices WHERE license_id = ?').get(lic.id);
    assert.strictEqual(devRecord.is_spoofed, 0);
    assert.strictEqual(devRecord.is_vm, 0);
  });

  // Cleanup
  await t.test('6. Cleanup test records', () => {
    db.prepare('DELETE FROM client_crash_logs WHERE app_id = ?').run(testAppId);
    db.prepare('DELETE FROM devices WHERE app_id = ?').run(testAppId);
    db.prepare('DELETE FROM licenses WHERE app_id = ?').run(testAppId);
    db.prepare('DELETE FROM applications WHERE id = ?').run(testAppId);
    db.prepare('DELETE FROM users WHERE id = ?').run(devUser.id);
  });
});
