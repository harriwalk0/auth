'use strict';

const test = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const crypto = require('node:crypto');

const CLI_BIN = path.resolve(__dirname, '..', 'bin', 'unoauth.js');
const ROOT_DIR = path.resolve(__dirname, '..', '..');
const TEST_PORT = 3031;
const TEST_SERVER = `http://127.0.0.1:${TEST_PORT}`;

function runCli(args, env = {}) {
  return new Promise((resolve) => {
    const proc = spawn(process.execPath, [CLI_BIN, ...args], {
      env: {
        ...process.env,
        ...env
      }
    });

    let stdout = '';
    let stderr = '';

    proc.stdout.on('data', d => { stdout += d.toString(); });
    proc.stderr.on('data', d => { stderr += d.toString(); });

    proc.on('close', code => {
      resolve({
        code,
        stdout,
        stderr
      });
    });
  });
}

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

test('UnoAuth CLI End-to-End Test Suite', async (t) => {
  const tmpConfigDir = fs.mkdtempSync(path.join(os.tmpdir(), 'unoauth-cli-test-'));
  const baseEnv = {
    UNAUTH_CONFIG_DIR: tmpConfigDir,
    UNAUTH_SERVER_URL: TEST_SERVER
  };

  const serverJsPath = path.join(ROOT_DIR, 'server.js');
  const hasLocalServer = fs.existsSync(serverJsPath);

  let serverProc = null;
  if (hasLocalServer) {
    serverProc = spawn(process.execPath, [serverJsPath], {
      cwd: ROOT_DIR,
      env: {
        ...process.env,
        PORT: String(TEST_PORT),
        HOST: '127.0.0.1'
      },
      stdio: ['ignore', 'pipe', 'pipe']
    });
  }

  if (!hasLocalServer) {
    t.after(() => {
      try {
        fs.rmSync(tmpConfigDir, { recursive: true, force: true });
      } catch (_) {}
    });

    await t.test('1. --help displays command guide', async () => {
      const res = await runCli(['--help'], baseEnv);
      assert.strictEqual(res.code, 0);
      assert.ok(res.stdout.includes('UnoAuth CLI'));
    });

    await t.test('2. --version prints current version', async () => {
      const res = await runCli(['--version'], baseEnv);
      assert.strictEqual(res.code, 0);
      assert.ok(res.stdout.includes('unoauth-cli v1.0.0'));
    });
    return;
  }

  let serverStarted = false;
  serverProc.stdout.on('data', d => {
    if (d.toString().includes('UnoAuth Enterprise')) serverStarted = true;
  });

  for (let i = 0; i < 40; i++) {
    if (serverStarted) break;
    await sleep(100);
  }

  t.after(() => {
    if (serverProc) serverProc.kill();
    try {
      fs.rmSync(tmpConfigDir, { recursive: true, force: true });
    } catch (_) {}
  });

  // Create test developer user in DB
  const { sqlOps, db } = require(path.join(ROOT_DIR, 'db.js'));
  const rand = crypto.randomBytes(3).toString('hex');
  const testDev = sqlOps.createUser({
    name: 'CLI Developer',
    username: `cli_dev_${rand}`,
    password: 'DevPassword123!',
    plan: 'Enterprise Studio'
  });
  db.prepare("UPDATE users SET role = 'admin' WHERE id = ?").run(testDev.id);

  const token = sqlOps.createSession(testDev.id, 7, '127.0.0.1', 'CLI-Tester');

  await t.test('1. --help displays command guide', async () => {
    const res = await runCli(['--help'], baseEnv);
    assert.strictEqual(res.code, 0);
    assert.ok(res.stdout.includes('UnoAuth CLI'));
    assert.ok(res.stdout.includes('APPLICATIONS:'));
    assert.ok(res.stdout.includes('LICENSES:'));
    assert.ok(res.stdout.includes('RELEASES:'));
    assert.ok(res.stdout.includes('WEBHOOKS:'));
  });

  await t.test('2. --version prints current version', async () => {
    const res = await runCli(['--version'], baseEnv);
    assert.strictEqual(res.code, 0);
    assert.ok(res.stdout.includes('unoauth-cli v1.0.0'));
  });

  await t.test('3. whoami / status reports unauthenticated initially', async () => {
    const res = await runCli(['status'], baseEnv);
    assert.strictEqual(res.code, 0);
    assert.ok(res.stdout.includes('Not authenticated'));
  });

  await t.test('4. login with token saves credentials', async () => {
    const res = await runCli(['login', '--token', token], baseEnv);
    assert.strictEqual(res.code, 0);
    assert.ok(res.stdout.includes('Logged in successfully'));

    const statusRes = await runCli(['status'], baseEnv);
    assert.strictEqual(statusRes.code, 0);
    assert.ok(statusRes.stdout.includes(testDev.username));
    assert.ok(statusRes.stdout.includes('Authenticated'));
  });

  let createdAppId = null;
  await t.test('5. app create and app list', async () => {
    const resCreate = await runCli([
      'app', 'create', `App_${rand}`,
      '--platform', 'Python',
      '--version', '1.0.0',
      '--json'
    ], baseEnv);

    assert.strictEqual(resCreate.code, 0);
    const parsed = JSON.parse(resCreate.stdout);
    assert.ok(parsed.success);

    const resList = await runCli(['app', 'list', '--json'], baseEnv);
    assert.strictEqual(resList.code, 0);
    const list = JSON.parse(resList.stdout);
    const found = list.find(a => a.name === `App_${rand}`);
    assert.ok(found, 'Created app must be in app list');
    createdAppId = found.id;
  });

  let licenseKey = null;
  await t.test('6. license create, list, extend, and revoke', async () => {
    assert.ok(createdAppId);

    // Create license
    const resCreate = await runCli([
      'license', 'create',
      '--app', createdAppId,
      '--plan', 'Pro Tier',
      '--days', '60',
      '--customer', 'Customer Test'
    ], baseEnv);
    assert.strictEqual(resCreate.code, 0);
    assert.ok(resCreate.stdout.includes('License key created successfully'));

    // List licenses
    const resList = await runCli(['license', 'list', '--json'], baseEnv);
    assert.strictEqual(resList.code, 0);
    const list = JSON.parse(resList.stdout);
    assert.ok(list.length > 0);
    licenseKey = list[0].key;
    assert.ok(licenseKey.startsWith('UNO-'));

    // Extend license
    const resExtend = await runCli(['license', 'extend', licenseKey, '--days', '30'], baseEnv);
    assert.strictEqual(resExtend.code, 0);
    assert.ok(resExtend.stdout.includes('extended by 30 days'));

    // Revoke license
    const resRevoke = await runCli(['license', 'revoke', licenseKey], baseEnv);
    assert.strictEqual(resRevoke.code, 0);
    assert.ok(resRevoke.stdout.includes('has been revoked'));
  });

  let releaseId = null;
  await t.test('7. release create, list, and publish', async () => {
    assert.ok(createdAppId);

    const resCreate = await runCli([
      'release', 'create',
      '--app', createdAppId,
      '--version', '1.2.3',
      '--notes', 'Initial stable build'
    ], baseEnv);
    assert.strictEqual(resCreate.code, 0);
    assert.ok(resCreate.stdout.includes('v1.2.3 created'));

    const resList = await runCli(['release', 'list', '--json'], baseEnv);
    assert.strictEqual(resList.code, 0);
    const releases = JSON.parse(resList.stdout);
    const rel = releases.find(r => r.version === '1.2.3');
    assert.ok(rel);
    releaseId = rel.id;

    // Publish release
    const resPublish = await runCli(['release', 'publish', releaseId], baseEnv);
    assert.strictEqual(resPublish.code, 0);
    assert.ok(resPublish.stdout.includes('has been published'));
  });

  await t.test('8. webhook list and dispatch test', async () => {
    const resList = await runCli(['webhook', 'list'], baseEnv);
    assert.strictEqual(resList.code, 0);
  });

  await t.test('9. logs view', async () => {
    const resLogs = await runCli(['logs', '--limit', '10'], baseEnv);
    assert.strictEqual(resLogs.code, 0);
  });

  await t.test('10. app delete', async () => {
    assert.ok(createdAppId);
    const resDel = await runCli(['app', 'delete', createdAppId], baseEnv);
    assert.strictEqual(resDel.code, 0);
    assert.ok(resDel.stdout.includes('successfully deleted'));
  });

  await t.test('11. logout clears credentials', async () => {
    const resLogout = await runCli(['logout'], baseEnv);
    assert.strictEqual(resLogout.code, 0);
    assert.ok(resLogout.stdout.includes('Logged out successfully'));

    const resStatus = await runCli(['status'], baseEnv);
    assert.strictEqual(resStatus.code, 0);
    assert.ok(resStatus.stdout.includes('Not authenticated'));
  });
});
