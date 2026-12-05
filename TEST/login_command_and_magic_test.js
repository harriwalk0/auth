const assert = require('assert');
const http = require('http');
const { spawn } = require('child_process');
const { sqlOps } = require('../db.js');
const { handleLoginCommand } = require('../telegram-bot.js');

function fetchHttp(url, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request(url, options, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: data
        });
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
  console.log('=======================================================');
  console.log('  Testing /login Command & Magic Link System');
  console.log('=======================================================');

  // 1. Test handleLoginCommand directly with numeric UNAUTH_TELEGRAM_ADMIN_IDS
  console.log('\n[1] Проверка handleLoginCommand с числовым UNAUTH_TELEGRAM_ADMIN_IDS:');
  process.env.UNAUTH_TELEGRAM_BOT_TOKEN = 'mock_test_token_123456';
  const mockFrom = {
    id: 77712345,
    username: 'tele_test_user',
    first_name: 'Tele',
    last_name: 'User'
  };

  // Ensure calling handleLoginCommand doesn't throw
  let sentMessage = null;
  // Temporary monkey-patch callTelegram to capture message
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body || '{}');
    sentMessage = body;
    return {
      json: async () => ({ ok: true, result: { message_id: 123 } })
    };
  };

  try {
    await handleLoginCommand(mockFrom.id, mockFrom);
    assert.ok(sentMessage, 'Message must have been sent to Telegram');
    assert.ok(sentMessage.text.includes('https://unoauth.su/api/auth/magic?token='), 'Message must use unoauth.su domain');
    assert.strictEqual(sentMessage.text.includes('localhost:3000'), false, 'Message must NOT contain localhost');
    assert.strictEqual(sentMessage.text.includes('127.0.0.1:3000'), false, 'Message must NOT contain 127.0.0.1');
    assert.ok(sentMessage.reply_markup.inline_keyboard[0][0].url.startsWith('https://unoauth.su/api/auth/magic?token='), 'Inline button must link to unoauth.su');
    console.log('  ✓ handleLoginCommand успешно сформировал ссылки с доменом unoauth.su');
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 2. Start UnoAuth server on test port 3029
  console.log('\n[2] Запуск сервера для тестирования маршрутов /login и /api/auth/magic:');
  const serverProc = spawn('node', ['server.js'], {
    env: { ...process.env, PORT: '3029', HOST: '127.0.0.1' },
    cwd: __dirname + '/..'
  });

  serverProc.stdout.on('data', d => process.stdout.write('[Server] ' + d.toString()));
  serverProc.stderr.on('data', d => process.stderr.write('[Server ERR] ' + d.toString()));

  await new Promise(r => setTimeout(r, 2000));

  try {
    // 3. Test GET /login -> 302 redirect
    console.log('\n[3] Проверка GET /login (редирект на /index.html?auth=login):');
    const getLoginRes = await fetchHttp('http://127.0.0.1:3029/login', { method: 'GET' });
    assert.strictEqual(getLoginRes.status, 302, 'GET /login must return 302 redirect');
    assert.strictEqual(getLoginRes.headers.location, '/index.html?auth=login');
    console.log('  ✓ GET /login корректно перенаправляет на форму входа');

    // 4. Test GET /api/auth/magic without token -> 400
    console.log('\n[4] Проверка GET /api/auth/magic без токена:');
    const noTokenRes = await fetchHttp('http://127.0.0.1:3029/api/auth/magic', { method: 'GET' });
    assert.strictEqual(noTokenRes.status, 400);
    console.log('  ✓ Запрос без токена возвращает 400');

    // 5. Test GET /api/auth/magic with invalid token -> 401
    console.log('\n[5] Проверка GET /api/auth/magic с неверным токеном:');
    const badTokenRes = await fetchHttp('http://127.0.0.1:3029/api/auth/magic?token=invalid_hex_token_123', { method: 'GET' });
    assert.strictEqual(badTokenRes.status, 401);
    assert.ok(badTokenRes.body.includes('Ссылка недействительна'));
    console.log('  ✓ Недействительный токен возвращает 401 с понятной HTML-страницей');

    // 6. Test GET /api/auth/magic with valid session token -> 200 & auto-login
    console.log('\n[6] Проверка GET /api/auth/magic с валидным сессионным токеном:');
    const testDev = sqlOps.createUser({
      name: 'Magic Dev',
      username: 'magic_dev_' + Date.now(),
      password: 'StrongPassword123!',
      role: 'developer'
    });
    const validSessionToken = sqlOps.createSession(testDev.id, 7);

    const validMagicRes = await fetchHttp(`http://127.0.0.1:3029/api/auth/magic?token=${validSessionToken}`, { method: 'GET' });
    assert.strictEqual(validMagicRes.status, 200);
    assert.ok(validMagicRes.body.includes('dashboard.html'), 'HTML must redirect to dashboard');
    assert.ok(validMagicRes.body.includes(validSessionToken), 'HTML must contain session token');
    console.log('  ✓ Валидный токен возвращает авто-авторизацию и переход в dashboard.html');

    // 7. Verify audit log entry
    console.log('\n[7] Проверка записи в audit_logs о входе по magic-ссылке:');
    const auditLogs = sqlOps.getAuditLogs({ limit: 10 });
    const magicLog = auditLogs.data.find(l => l.action === 'user.magic_login' && l.actor_id === testDev.id);
    assert.ok(magicLog, 'Audit log must record user.magic_login event');
    console.log('  ✓ Запись о входе зафиксирована в журнале аудита безопасности');

    console.log('\n=======================================================');
    console.log('  ВСЕ ТЕСТЫ /login И MAGIC ССЫЛОК УСПЕШНО ПРОЙДЕНЫ!');
    console.log('=======================================================');
  } finally {
    serverProc.kill();
  }
}

run().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
