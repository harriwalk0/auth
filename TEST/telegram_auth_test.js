const assert = require('node:assert');
const http = require('node:http');
const { sqlOps } = require('../db.js');

async function runTests() {
  console.log('--- [1] Testing Telegram Auth Request creation and validation ---');

  const testIp = '198.51.100.25';
  const testUserAgent = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36';

  const req = sqlOps.createTelegramAuthRequest({ ip: testIp, userAgent: testUserAgent, ttlMinutes: 5 });
  assert.ok(req.id && req.id.startsWith('tgreq-'), 'ID request must have the tgreq- prefix');
  assert.strictEqual(req.token.length, 64, 'The token must be a 64-character hex hash');
  assert.strictEqual(req.ip_address, testIp, 'IP-address must match the one passed');

  const fetched = sqlOps.getTelegramAuthRequest(req.token);
  assert.ok(fetched, 'The request must be retrieved from the DB');
  assert.strictEqual(fetched.status, 'pending', 'The initial status must be pending');
  assert.strictEqual(fetched.ip_address, testIp, 'IP-address in the DB must be stored without distortion');
  console.log('✓ Request created successfully with the correct IP and token');

  console.log('--- [2] Testing the rejection scenario (Reject / Anti-Replay) ---');
  const rejectTgUser = { id: 12345678, username: 'test_rejecter', first_name: 'Test' };
  const resolvedReject = sqlOps.resolveTelegramAuthRequest(req.token, 'rejected', rejectTgUser);
  assert.strictEqual(resolvedReject, true, 'resolveTelegramAuthRequest must return true on successful update');

  const rejectedCheck = sqlOps.getTelegramAuthRequest(req.token);
  assert.strictEqual(rejectedCheck.status, 'rejected', 'The status must change to rejected');

  // Anti-replay test: attempt to re-resolve an already processed request
  const doubleReject = sqlOps.resolveTelegramAuthRequest(req.token, 'approved', rejectTgUser);
  assert.strictEqual(doubleReject, false, 'Replay protection: repeated status change is impossible');
  console.log('✓ Sign-in rejection works, replay protection confirmed');

  console.log('--- [3] Testing Telegram user lookup and creation ---');
  const tgUser = { id: 77889900, username: 'cyber_engineer', first_name: 'Alex', last_name: 'Dev' };
  const user1 = sqlOps.findOrCreateTelegramUser(tgUser, []);
  assert.ok(user1.id, 'The user must be created');
  assert.strictEqual(user1.telegram_id, '77889900', 'telegram_id must be linked');
  assert.strictEqual(user1.role, 'developer', 'The default role must be developer');

  // A repeated call must return the same user
  const user2 = sqlOps.findOrCreateTelegramUser(tgUser, []);
  assert.strictEqual(user2.id, user1.id, 'A repeated call must return the existing user');

  // Checking admin role assignment via the UNAUTH list_TELEGRAM_ADMIN_IDS
  const adminTgUser = { id: 999111222, username: 'chief_admin', first_name: 'Boss' };
  const adminUser = sqlOps.findOrCreateTelegramUser(adminTgUser, ['999111222']);
  assert.strictEqual(adminUser.role, 'admin', 'A user from the adminIds list must get the admin role');
  console.log('✓ Telegram user creation and role mapping work correctly');

  console.log('--- [4] Testing successful sign-in confirmation (Approve Flow) ---');
  const approveReq = sqlOps.createTelegramAuthRequest({ ip: '203.0.113.195', userAgent: testUserAgent });
  const user = sqlOps.findOrCreateTelegramUser({ id: 55443322, username: 'happy_user', first_name: 'Happy' });
  const sessionToken = sqlOps.createSession(user.id, 30);

  const approved = sqlOps.resolveTelegramAuthRequest(approveReq.token, 'approved', { id: 55443322, username: 'happy_user' }, sessionToken, user.id);
  assert.strictEqual(approved, true, 'The request must be confirmed successfully');

  const afterApprove = sqlOps.getTelegramAuthRequest(approveReq.token);
  assert.strictEqual(afterApprove.status, 'approved');
  assert.strictEqual(afterApprove.session_token, sessionToken);

  const sessionUser = sqlOps.getUserBySession(sessionToken);
  assert.ok(sessionUser, 'The session must be valid');
  assert.strictEqual(sessionUser.id, user.id, 'The session must belong to the correct user');
  console.log('✓ Sign-in confirmation creates an active session and a valid token');

  console.log('--- [5] Testing request cancellation (Cancel Flow) ---');
  const cancelReq = sqlOps.createTelegramAuthRequest({ ip: '127.0.0.1' });
  const cancelled = sqlOps.cancelTelegramAuthRequest(cancelReq.token);
  assert.strictEqual(cancelled, true, 'cancelTelegramAuthRequest must return true');
  const checkCancelled = sqlOps.getTelegramAuthRequest(cancelReq.token);
  assert.strictEqual(checkCancelled.status, 'cancelled');
  console.log('✓ Request cancellation by the client works correctly');

  console.log('\n======================================================');
  console.log(' ALL TELEGRAM AUTHENTICATION TESTS PASSED SUCCESSFULLY! ');
  console.log('======================================================\n');
}

runTests().catch(err => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
