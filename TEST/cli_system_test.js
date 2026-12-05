'use strict';
process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK = '1';

/**
 * UnoAuth Developer CLI End-to-End System Test Suite
 * Validates all 15 CLI commands, authentication modes, environment variables,
 * configuration file security, exit codes, and JSON outputs against a live server instance.
 */

const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');
const store = require('../webhooks/webhook-store.js');

const TEST_PORT = 3024;
const tempConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unoauth-cli-test-'));
const tempConfigPath = path.join(tempConfigDir, 'config.json');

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

function runCli(args, envOverrides = {}) {
  return new Promise((resolve) => {
    const cliPath = path.resolve(__dirname, '../bin/unoauth.js');
    const mergedEnv = {
      ...process.env,
      UNAUTH_CONFIG: tempConfigPath,
      UNAUTH_API_URL: `http://127.0.0.1:${TEST_PORT}`,
      ...envOverrides
    };

    const child = spawn(process.execPath, [cliPath, ...args], {
      env: mergedEnv,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    let stdout = '';
    let stderr = '';
    child.stdout.on('data', d => { stdout += d.toString(); });
    child.stderr.on('data', d => { stderr += d.toString(); });

    child.on('close', (code) => {
      let json = null;
      try {
        json = JSON.parse(stdout);
      } catch (_) {
        try {
          json = JSON.parse(stderr);
        } catch (__) {}
      }
      resolve({ code, stdout, stderr, json });
    });
  });
}

function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function runSuite() {
  console.log('\n=======================================================');
  console.log('  UnoAuth Developer CLI E2E Verification Suite');
  console.log('=======================================================\n');

  // 1. Prepare test developer user
  const randSuffix = crypto.randomBytes(3).toString('hex');
  const testUsername = `cli_dev_${randSuffix}`;
  const testPassword = 'CliDevPassword123!';
  const devUser = sqlOps.createUser({
    name: 'CLI Dev Tester',
    username: testUsername,
    password: testPassword,
    plan: 'Developer Pro'
  });

  // Prepare a test webhook directly in the store for this user
  const testWebhookUrl = `http://127.0.0.1:${TEST_PORT}/cli-webhook-endpoint`;
  let createdWebhook = null;
  try {
    const whRes = await store.createWebhook({
      ownerId: devUser.id,
      ownerRole: 'developer',
      url: testWebhookUrl,
      events: ['license.created', 'license.revoked', 'user.updated'],
      enabled: true
    });
    createdWebhook = whRes.webhook;
  } catch (err) {
    console.warn('Webhook store init note:', err.message);
  }

  // 2. Spawn live server instance
  const serverProc = spawn(process.execPath, ['server.js'], {
    cwd: path.resolve(__dirname, '..'),
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      HOST: '127.0.0.1',
      UNAUTH_WEBHOOK_ALLOW_LOOPBACK: '1'
    },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverStarted = false;
  serverProc.stdout.on('data', data => {
    if (data.toString().includes('UnoAuth Enterprise')) {
      serverStarted = true;
    }
  });

  for (let i = 0; i < 35; i++) {
    if (serverStarted) break;
    await wait(200);
  }
  assert.ok(serverStarted, 'Server must start on test port');

  let testAppId = null;
  let testLicenseKey = null;
  let testReleaseId = null;
  let activeToken = null;

  try {
    // -------------------------------------------------------------
    // Group 1: General CLI flags and error exit codes
    // -------------------------------------------------------------
    await test('Global: unoauth --version returns version and exit code 0', async () => {
      const res = await runCli(['--version']);
      assert.strictEqual(res.code, 0);
      assert.match(res.stdout, /unoauth v2\.4\.0/);
    });

    await test('Global: unoauth --version --json outputs valid JSON object', async () => {
      const res = await runCli(['--version', '--json']);
      assert.strictEqual(res.code, 0);
      assert.ok(res.json, 'Output must be valid JSON');
      assert.strictEqual(res.json.version, '2.4.0');
    });

    await test('Global: unoauth --help returns exit code 0 with command manual', async () => {
      const res = await runCli(['--help']);
      assert.strictEqual(res.code, 0);
      assert.match(res.stdout, /UnoAuth Developer CLI/);
      assert.match(res.stdout, /unoauth login/);
      assert.match(res.stdout, /unoauth app list/);
      assert.match(res.stdout, /unoauth license list/);
      assert.match(res.stdout, /unoauth release list/);
      assert.match(res.stdout, /unoauth webhook list/);
      assert.match(res.stdout, /unoauth logs/);
    });

    await test('Exit Code 2: Unknown command returns exit code 2 (ARG_ERROR)', async () => {
      const res = await runCli(['nonexistent-command']);
      assert.strictEqual(res.code, 2, 'Expected exit code 2 for invalid command');
    });

    await test('Exit Code 2: Invalid subcommand returns exit code 2 (ARG_ERROR)', async () => {
      const res = await runCli(['app', 'invalid-sub']);
      assert.strictEqual(res.code, 2, 'Expected exit code 2 for invalid subcommand');
    });

    await test('Exit Code 2: Missing required arguments returns exit code 2 (ARG_ERROR)', async () => {
      const res = await runCli(['app', 'create']);
      assert.strictEqual(res.code, 2, 'Expected exit code 2 when app name is missing');
    });

    await test('Exit Code 3: Unauthenticated request returns exit code 3 (UNAUTHORIZED)', async () => {
      // Ensure temp config is clean
      if (fs.existsSync(tempConfigPath)) fs.unlinkSync(tempConfigPath);
      const res = await runCli(['app', 'list']);
      assert.strictEqual(res.code, 3, 'Expected exit code 3 when unauthenticated');
    });

    // -------------------------------------------------------------
    // Group 2: Authentication (login & logout)
    // -------------------------------------------------------------
    await test('Auth: unoauth login with invalid credentials returns exit code 3', async () => {
      const res = await runCli(['login', '--username', testUsername, '--password', 'WrongPassword!', '--json']);
      assert.strictEqual(res.code, 3);
      assert.strictEqual(res.json?.success, false);
    });

    await test('Auth: unoauth login with valid credentials saves token and returns exit code 0', async () => {
      const res = await runCli(['login', '--username', testUsername, '--password', testPassword, '--json']);
      assert.strictEqual(res.code, 0, `Login failed: ${res.stderr || res.stdout}`);
      assert.ok(res.json?.success, 'Response must indicate success');
      assert.ok(res.json?.token, 'Response must return JWT token');
      activeToken = res.json.token;

      // Verify config file existence and properties
      assert.ok(fs.existsSync(tempConfigPath), 'Config file must exist on disk');
      const savedConfig = JSON.parse(fs.readFileSync(tempConfigPath, 'utf8'));
      assert.strictEqual(savedConfig.token, activeToken);
      assert.strictEqual(savedConfig.user?.username, testUsername);
      assert.strictEqual(savedConfig.password, undefined, 'Plaintext password must NEVER be saved in config file!');
    });

    // -------------------------------------------------------------
    // Group 3: Applications management
    // -------------------------------------------------------------
    await test('App: unoauth app create registers new application', async () => {
      const res = await runCli([
        'app', 'create', 'Desktop Sentinel Pro',
        '--platform', 'Windows / macOS',
        '--version', '1.0.0',
        '--json'
      ]);
      assert.strictEqual(res.code, 0, `App create failed: ${res.stderr}`);
      assert.ok(res.json?.success);
      assert.ok(res.json?.app?.id, 'App ID must be returned');
      testAppId = res.json.app.id;
      assert.strictEqual(res.json.app.name, 'Desktop Sentinel Pro');
    });

    await test('App: unoauth app list --json retrieves list containing created app', async () => {
      const res = await runCli(['app', 'list', '--json']);
      assert.strictEqual(res.code, 0);
      assert.ok(Array.isArray(res.json), 'Output must be an array');
      const found = res.json.find(a => a.id === testAppId);
      assert.ok(found, `Created app ${testAppId} must be in the list`);
    });

    await test('App: unoauth app list (human readable table) prints headers and rows', async () => {
      const res = await runCli(['app', 'list']);
      assert.strictEqual(res.code, 0);
      assert.match(res.stdout, /НАЗВАНИЕ/);
      assert.match(res.stdout, /Desktop Sentinel Pro/);
    });

    // -------------------------------------------------------------
    // Group 4: Licenses management
    // -------------------------------------------------------------
    await test('License: unoauth license create issues a new license key', async () => {
      const res = await runCli([
        'license', 'create',
        '--app', testAppId,
        '--plan', 'Developer Pro',
        '--days', '30',
        '--devices', '2',
        '--customer', 'Contoso Solutions',
        '--json'
      ]);
      assert.strictEqual(res.code, 0, `License create failed: ${res.stderr}`);
      assert.ok(res.json?.success);
      assert.ok(res.json?.license?.key, 'License key must be returned');
      testLicenseKey = res.json.license.key;
      assert.strictEqual(res.json.license.max_devices, 2);
    });

    await test('License: unoauth license list lists issued license', async () => {
      const res = await runCli(['license', 'list', '--app', testAppId, '--json']);
      assert.strictEqual(res.code, 0);
      assert.ok(Array.isArray(res.json));
      const found = res.json.find(l => l.key === testLicenseKey);
      assert.ok(found, 'Issued license key must be listed');
      assert.strictEqual(found.status, 'active');
    });

    await test('License: unoauth license extend adds duration to license', async () => {
      const res = await runCli(['license', 'extend', testLicenseKey, '--days', '60', '--json']);
      assert.strictEqual(res.code, 0, `License extend failed: ${res.stderr}`);
      assert.ok(res.json?.success);
      assert.strictEqual(res.json?.addedDays, 60);
    });

    await test('License: unoauth license revoke changes status to revoked', async () => {
      const res = await runCli(['license', 'revoke', testLicenseKey, '--json']);
      assert.strictEqual(res.code, 0, `License revoke failed: ${res.stderr}`);
      assert.ok(res.json?.success);
      assert.strictEqual(res.json?.license?.status, 'revoked');
    });

    // -------------------------------------------------------------
    // Group 5: Releases management
    // -------------------------------------------------------------
    await test('Release: unoauth release create creates draft release', async () => {
      const res = await runCli([
        'release', 'create',
        '--app', testAppId,
        '--version', 'v1.0.0-cli',
        '--checksum', 'sha256:4a5b6c7d8e9f0123456789abcdef',
        '--size', '24.5 MB',
        '--json'
      ]);
      assert.strictEqual(res.code, 0, `Release create failed: ${res.stderr}`);
      assert.ok(res.json?.success);
      assert.ok(res.json?.release?.id);
      testReleaseId = res.json.release.id;
      assert.strictEqual(res.json.release.version, 'v1.0.0-cli');
      assert.strictEqual(res.json.release.status, 'draft');
    });

    await test('Release: unoauth release list lists created release', async () => {
      const res = await runCli(['release', 'list', '--app', testAppId, '--json']);
      assert.strictEqual(res.code, 0);
      assert.ok(Array.isArray(res.json));
      const found = res.json.find(r => r.id === testReleaseId);
      assert.ok(found, 'Created release must be in list');
    });

    await test('Release: unoauth release publish marks release as published', async () => {
      const res = await runCli(['release', 'publish', testReleaseId, '--json']);
      assert.strictEqual(res.code, 0, `Release publish failed: ${res.stderr}`);
      assert.ok(res.json?.success);
      assert.strictEqual(res.json?.release?.status, 'published');
    });

    // -------------------------------------------------------------
    // Group 6: Webhooks management
    // -------------------------------------------------------------
    await test('Webhook: unoauth webhook list returns user webhooks', async () => {
      const res = await runCli(['webhook', 'list', '--json']);
      assert.strictEqual(res.code, 0, `Webhook list failed: ${res.stderr}`);
      assert.ok(Array.isArray(res.json));
      if (createdWebhook) {
        const found = res.json.find(w => w.id === createdWebhook.id);
        assert.ok(found, 'Pre-created test webhook must be in list');
      }
    });

    if (createdWebhook) {
      await test('Webhook: unoauth webhook test triggers webhook event delivery', async () => {
        const res = await runCli(['webhook', 'test', createdWebhook.id, '--json']);
        assert.strictEqual(res.code, 0, `Webhook test failed: ${res.stderr}`);
        assert.ok(res.json?.success);
        assert.strictEqual(res.json?.webhookId, createdWebhook.id);
      });
    }

    // -------------------------------------------------------------
    // Group 7: Audit Logs
    // -------------------------------------------------------------
    await test('Logs: unoauth logs returns security events for user', async () => {
      const res = await runCli(['logs', '--limit', '10', '--json']);
      assert.strictEqual(res.code, 0, `Logs command failed: ${res.stderr}`);
      assert.ok(Array.isArray(res.json));
      assert.ok(res.json.length > 0, 'Audit logs must have recorded recent CLI operations');
    });

    // -------------------------------------------------------------
    // Group 8: App deletion and Exit Code 5 (Not Found)
    // -------------------------------------------------------------
    await test('App: unoauth app delete removes application', async () => {
      const res = await runCli(['app', 'delete', testAppId, '--json']);
      assert.strictEqual(res.code, 0, `App delete failed: ${res.stderr}`);
      assert.ok(res.json?.success);
    });

    await test('Exit Code 5: Publishing non-existing release returns exit code 5 (NOT_FOUND)', async () => {
      const res = await runCli(['release', 'publish', 'rel_does_not_exist_99999', '--json']);
      assert.strictEqual(res.code, 5, `Expected exit code 5 for missing release, got: ${res.code}`);
    });

    // -------------------------------------------------------------
    // Group 9: Environment Variable and Flag Overrides
    // -------------------------------------------------------------
    await test('Env Overrides: UNAUTH_TOKEN env var enables access without config file', async () => {
      // Temporary config is deleted or dummy
      const dummyConfig = path.join(tempConfigDir, 'empty.json');
      const res = await runCli(['app', 'list', '--json'], {
        UNAUTH_CONFIG: dummyConfig,
        UNAUTH_TOKEN: activeToken
      });
      assert.strictEqual(res.code, 0, `Env override failed: ${res.stderr}`);
      assert.ok(Array.isArray(res.json));
    });

    await test('API Key: UNAUTH_API_KEY env var enables access with developer key', async () => {
      // Issue API key for devUser
      const apiKeyResult = sqlOps.createApiKey({
        userId: devUser.id,
        name: 'CLI Dev Test Key',
        scopes: ['apps:read', 'licenses:read', 'releases:read', 'webhooks:read'],
        rateLimit: 100
      });
      assert.ok(apiKeyResult.key, 'API key must be generated');

      const dummyConfig = path.join(tempConfigDir, 'empty.json');
      const res = await runCli(['app', 'list', '--json'], {
        UNAUTH_CONFIG: dummyConfig,
        UNAUTH_TOKEN: '',
        UNAUTH_API_KEY: apiKeyResult.key
      });
      assert.strictEqual(res.code, 0, `API Key access failed: ${res.stderr}`);
      assert.ok(Array.isArray(res.json));
    });

    // -------------------------------------------------------------
    // Group 10: Logout & Session termination
    // -------------------------------------------------------------
    await test('Auth: unoauth logout clears saved credentials and invalidates session', async () => {
      const res = await runCli(['logout', '--json']);
      assert.strictEqual(res.code, 0, `Logout failed: ${res.stderr}`);
      assert.ok(res.json?.success);

      // Verify credentials erased from config
      const cfg = JSON.parse(fs.readFileSync(tempConfigPath, 'utf8'));
      assert.strictEqual(cfg.token, null);
      assert.strictEqual(cfg.apiKey, null);
      assert.strictEqual(cfg.user, null);

      // Subsequent call must fail with exit code 3
      const afterRes = await runCli(['app', 'list']);
      assert.strictEqual(afterRes.code, 3, 'Must return exit code 3 after logout');
    });

  } finally {
    // Teardown server process and temp files
    serverProc.kill('SIGTERM');
    try {
      fs.rmSync(tempConfigDir, { recursive: true, force: true });
    } catch (_) {}
  }

  console.log('\n-------------------------------------------------------');
  console.log(`Results: ${passedTests}/${totalTests} tests passed.`);
  console.log('-------------------------------------------------------\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Fatal Test Runner Failure:', err);
  process.exit(1);
});
