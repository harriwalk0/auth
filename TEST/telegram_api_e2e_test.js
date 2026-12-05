const assert = require('node:assert');
const http = require('node:http');
const { spawn } = require('node:child_process');
const { sqlOps } = require('../db.js');

async function wait(ms) {
  return new Promise(res => setTimeout(res, ms));
}

async function runE2ETest() {
  console.log('--- Запуск сервера UnoAuth на тестовом порту 3009 ---');
  const serverProc = spawn(process.execPath, ['server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: '3009', HOST: '127.0.0.1' },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  let serverReady = false;
  serverProc.stdout.on('data', data => {
    const text = data.toString();
    if (text.includes('UnoAuth Enterprise')) {
      serverReady = true;
    }
  });
  serverProc.stderr.on('data', data => {
    console.error('[Server Err]:', data.toString());
  });

  for (let i = 0; i < 30; i++) {
    if (serverReady) break;
    await wait(200);
  }

  assert.ok(serverReady, 'Сервер должен успешно запуститься');
  console.log('✓ Сервер запущен на http://127.0.0.1:3009');

  try {
    console.log('--- [1] Проверка POST /api/auth/telegram/init ---');
    const initRes = await fetch('http://127.0.0.1:3009/api/auth/telegram/init', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Forwarded-For': '185.220.101.55',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
      }
    });

    assert.strictEqual(initRes.status, 201, 'Статус init должен быть 201 Created');
    const initData = await initRes.json();
    assert.strictEqual(initData.success, true);
    assert.ok(initData.token);
    assert.strictEqual(initData.ip, '185.220.101.55', 'IP-адрес должен быть извлечен из заголовка');
    assert.ok(initData.authUrl.includes(`start=auth_${initData.token}`));
    console.log('✓ Инициализация прошла успешно, зафиксирован IP:', initData.ip);

    console.log('--- [2] Проверка GET /api/auth/telegram/check (Pending) ---');
    const checkRes = await fetch(`http://127.0.0.1:3009/api/auth/telegram/check?token=${initData.token}`);
    assert.strictEqual(checkRes.status, 200);
    const checkData = await checkRes.json();
    assert.strictEqual(checkData.status, 'pending');
    console.log('✓ Проверка статуса вернула pending');

    console.log('--- [3] Эмуляция подтверждения входа через Telegram Bot ---');
    const testTgUser = { id: 88442211, username: 'telegram_pro_dev', first_name: 'Pro', last_name: 'Dev' };
    const user = sqlOps.findOrCreateTelegramUser(testTgUser);
    const sessionToken = sqlOps.createSession(user.id, 30);
    const resolved = sqlOps.resolveTelegramAuthRequest(initData.token, 'approved', testTgUser, sessionToken, user.id);
    assert.strictEqual(resolved, true);

    const approvedRes = await fetch(`http://127.0.0.1:3009/api/auth/telegram/check?token=${initData.token}`);
    assert.strictEqual(approvedRes.status, 200);
    const approvedData = await approvedRes.json();
    assert.strictEqual(approvedData.status, 'approved');
    assert.strictEqual(approvedData.token, sessionToken);
    assert.strictEqual(approvedData.user.id, user.id);
    console.log('✓ Проверка статуса после подтверждения вернула approved и sessionToken');

    console.log('--- [4] Проверка доступа к /api/auth/me по полученному сессионному токену ---');
    const meRes = await fetch('http://127.0.0.1:3009/api/auth/me', {
      headers: { Authorization: `Bearer ${approvedData.token}` }
    });
    assert.strictEqual(meRes.status, 200);
    const meData = await meRes.json();
    assert.strictEqual(meData.user.id, user.id);
    assert.strictEqual(meData.user.telegram_id, '88442211');
    console.log('✓ Пользователь успешно авторизован в системе UnoAuth по Telegram токену');

    console.log('\n======================================================');
    console.log(' ВСЕ E2E API ТЕСТЫ TELEGRAM АВТОРИЗАЦИИ ПРОЙДЕНЫ! ');
    console.log('======================================================\n');
  } finally {
    serverProc.kill();
  }
}

runE2ETest().catch(err => {
  console.error('E2E ТЕСТ НЕ ПРОЙДЕН:', err);
  process.exit(1);
});
