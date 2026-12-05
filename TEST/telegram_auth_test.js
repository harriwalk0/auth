const assert = require('node:assert');
const http = require('node:http');
const { sqlOps } = require('../db.js');

async function runTests() {
  console.log('--- [1] Тестирование создания и валидации Telegram Auth Request ---');

  const testIp = '198.51.100.25';
  const testUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36';

  const req = sqlOps.createTelegramAuthRequest({ ip: testIp, userAgent: testUserAgent, ttlMinutes: 5 });
  assert.ok(req.id && req.id.startsWith('tgreq-'), 'ID запроса должен иметь префикс tgreq-');
  assert.strictEqual(req.token.length, 64, 'Токен должен быть 64-символьным hex-хэшем');
  assert.strictEqual(req.ip_address, testIp, 'IP-адрес должен совпадать с переданным');

  const fetched = sqlOps.getTelegramAuthRequest(req.token);
  assert.ok(fetched, 'Запрос должен извлекаться из БД');
  assert.strictEqual(fetched.status, 'pending', 'Начальный статус должен быть pending');
  assert.strictEqual(fetched.ip_address, testIp, 'IP-адрес в БД должен сохраняться без искажений');
  console.log('✓ Запрос успешно создан с корректным IP и токеном');

  console.log('--- [2] Тестирование сценария отклонения (Reject / Anti-Replay) ---');
  const rejectTgUser = { id: 12345678, username: 'test_rejecter', first_name: 'Test' };
  const resolvedReject = sqlOps.resolveTelegramAuthRequest(req.token, 'rejected', rejectTgUser);
  assert.strictEqual(resolvedReject, true, 'resolveTelegramAuthRequest должен вернуть true при успешном обновлении');

  const rejectedCheck = sqlOps.getTelegramAuthRequest(req.token);
  assert.strictEqual(rejectedCheck.status, 'rejected', 'Статус должен смениться на rejected');

  // Anti-replay test: попытка повторного разрешения уже обработанного запроса
  const doubleReject = sqlOps.resolveTelegramAuthRequest(req.token, 'approved', rejectTgUser);
  assert.strictEqual(doubleReject, false, 'Защита от Replay: повторное изменение статуса невозможно');
  console.log('✓ Отклонение входа работает, защита от повторного использования подтверждена');

  console.log('--- [3] Тестирование поиска и создания пользователя Telegram ---');
  const tgUser = { id: 77889900, username: 'cyber_engineer', first_name: 'Alex', last_name: 'Dev' };
  const user1 = sqlOps.findOrCreateTelegramUser(tgUser, []);
  assert.ok(user1.id, 'Пользователь должен быть создан');
  assert.strictEqual(user1.telegram_id, '77889900', 'telegram_id должен быть привязан');
  assert.strictEqual(user1.role, 'developer', 'Роль по умолчанию должна быть developer');

  // Повторный вызов должен вернуть того же пользователя
  const user2 = sqlOps.findOrCreateTelegramUser(tgUser, []);
  assert.strictEqual(user2.id, user1.id, 'Повторный вызов должен возвращать существующего пользователя');

  // Проверка назначения роли admin по списку UNAUTH_TELEGRAM_ADMIN_IDS
  const adminTgUser = { id: 999111222, username: 'chief_admin', first_name: 'Boss' };
  const adminUser = sqlOps.findOrCreateTelegramUser(adminTgUser, ['999111222']);
  assert.strictEqual(adminUser.role, 'admin', 'Пользователь из списка adminIds должен получить роль admin');
  console.log('✓ Создание пользователей Telegram и маппинг ролей работают корректно');

  console.log('--- [4] Тестирование успешного подтверждения входа (Approve Flow) ---');
  const approveReq = sqlOps.createTelegramAuthRequest({ ip: '203.0.113.195', userAgent: testUserAgent });
  const user = sqlOps.findOrCreateTelegramUser({ id: 55443322, username: 'happy_user', first_name: 'Happy' });
  const sessionToken = sqlOps.createSession(user.id, 30);

  const approved = sqlOps.resolveTelegramAuthRequest(approveReq.token, 'approved', { id: 55443322, username: 'happy_user' }, sessionToken, user.id);
  assert.strictEqual(approved, true, 'Запрос должен быть успешно подтвержден');

  const afterApprove = sqlOps.getTelegramAuthRequest(approveReq.token);
  assert.strictEqual(afterApprove.status, 'approved');
  assert.strictEqual(afterApprove.session_token, sessionToken);

  const sessionUser = sqlOps.getUserBySession(sessionToken);
  assert.ok(sessionUser, 'Сессия должна быть валидной');
  assert.strictEqual(sessionUser.id, user.id, 'Сессия должна принадлежать правильному пользователю');
  console.log('✓ Подтверждение входа создает активную сессию и валидный токен');

  console.log('--- [5] Тестирование отмены запроса (Cancel Flow) ---');
  const cancelReq = sqlOps.createTelegramAuthRequest({ ip: '127.0.0.1' });
  const cancelled = sqlOps.cancelTelegramAuthRequest(cancelReq.token);
  assert.strictEqual(cancelled, true, 'cancelTelegramAuthRequest должен вернуть true');
  const checkCancelled = sqlOps.getTelegramAuthRequest(cancelReq.token);
  assert.strictEqual(checkCancelled.status, 'cancelled');
  console.log('✓ Отмена запроса клиентом работает корректно');

  console.log('\n======================================================');
  console.log(' ВСЕ ТЕСТЫ TELEGRAM АУТЕНТИФИКАЦИИ УСПЕШНО ПРОЙДЕНЫ! ');
  console.log('======================================================\n');
}

runTests().catch(err => {
  console.error('ТЕСТ НЕ ПРОЙДЕН:', err);
  process.exit(1);
});
