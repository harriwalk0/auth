const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');

function fetchJson(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (options.body) {
      req.write(typeof options.body === 'string' ? options.body : JSON.stringify(options.body));
    }
    req.end();
  });
}

async function run() {
  console.log('--- Запуск сервера UnoAuth на порту 3019 для проверки интеграции Telegram ---');
  const serverProc = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: '3019', HOST: '127.0.0.1' },
    cwd: __dirname + '/..'
  });

  serverProc.stdout.on('data', d => process.stdout.write('[Server] ' + d.toString()));
  serverProc.stderr.on('data', d => process.stderr.write('[Server ERR] ' + d.toString()));

  await new Promise(r => setTimeout(r, 2000));

  try {
    // 1. Check /api/telegram/status
    console.log('\n[1] Проверка GET /api/telegram/status:');
    const statusRes = await fetchJson('http://127.0.0.1:3019/api/telegram/status');
    console.log('  Status response:', statusRes);
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(statusRes.data.success, true);
    assert.strictEqual(typeof statusRes.data.isPolling, 'boolean');
    assert.ok(statusRes.data.botUsername);
    assert.ok(statusRes.data.supportUrl);

    // 2. Check /api/auth/telegram/init
    console.log('\n[2] Проверка POST /api/auth/telegram/init:');
    const initRes = await fetchJson('http://127.0.0.1:3019/api/auth/telegram/init', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    });
    console.log('  Init response:', initRes);
    assert.strictEqual(initRes.status, 201);
    assert.strictEqual(initRes.data.success, true);
    assert.ok(initRes.data.token);
    assert.ok(initRes.data.authUrl);
    assert.ok(initRes.data.authUrl.includes(statusRes.data.botUsername));

    // 3. Check /api/public/telemetry
    console.log('\n[3] Проверка GET /api/public/telemetry:');
    const telRes = await fetchJson('http://127.0.0.1:3019/api/public/telemetry');
    assert.strictEqual(telRes.status, 200);
    assert.ok(telRes.data.kpi);

    console.log('\n======================================================');
    console.log(' ВСЕ ИНТЕГРАЦИОННЫЕ ТЕСТЫ СЕРВЕРА TELEGRAM ПРОЙДЕНЫ! ');
    console.log('======================================================');
  } finally {
    serverProc.kill();
  }
}

run().catch(err => {
  console.error('Test failed:', err);
  process.exit(1);
});
