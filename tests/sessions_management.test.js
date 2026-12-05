'use strict';

/**
 * UnoAuth Active Sessions Management Test Suite
 *
 * Covers:
 * 1. GET /api/sessions — listing own sessions, metadata enrichment, token secrecy, is_current flag
 * 2. User & Tenant Isolation — users only see their own sessions
 * 3. IDOR Guard — user cannot revoke another user's session
 * 4. Revoke single session — DELETE /api/sessions/:id immediately invalidates bearer token
 * 5. Revoke other sessions — DELETE /api/sessions/other leaves only current session active
 * 6. Security Action — password change revokes all other sessions
 * 7. Audit Logging — auth.session.revoked, auth.sessions.revoked_others, auth.sessions.revoked_after_password_change
 * 8. Concurrency Safety — concurrent revocation does not throw or corrupt state
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

const TEST_PORT = 3198;
let serverProcess = null;

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request({
      port: TEST_PORT,
      host: '127.0.0.1',
      ...options
    }, (res) => {
      let raw = '';
      res.on('data', chunk => { raw += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(raw);
        } catch (_) {
          json = raw;
        }
        resolve({
          status: res.statusCode,
          headers: res.headers,
          body: json
        });
      });
    });
    req.on('error', reject);
    if (data) {
      const payload = typeof data === 'string' ? data : JSON.stringify(data);
      req.setHeader('Content-Type', 'application/json');
      req.setHeader('Content-Length', Buffer.byteLength(payload));
      req.write(payload);
    }
    req.end();
  });
}

describe('Active Sessions Management', () => {
  let userA, userB;
  let tokenA1, tokenA2, tokenA3;
  let tokenB1;

  before(async () => {
    // 1. Create test users in DB
    const uAName = `sess_user_a_${crypto.randomBytes(4).toString('hex')}`;
    const uBName = `sess_user_b_${crypto.randomBytes(4).toString('hex')}`;

    userA = sqlOps.createUser({
      name: 'User A',
      username: uAName,
      password: 'InitialPassword123!',
      role: 'developer'
    });

    userB = sqlOps.createUser({
      name: 'User B',
      username: uBName,
      password: 'UserBPassword123!',
      role: 'developer'
    });

    // Create multiple sessions for user A
    tokenA1 = sqlOps.createSession(userA.id, 7, '127.0.0.1', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0 Safari/537.36');
    tokenA2 = sqlOps.createSession(userA.id, 7, '192.168.1.50', 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148 Safari/604.1');
    tokenA3 = sqlOps.createSession(userA.id, 7, '10.0.0.99', 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) Firefox/121.0');

    // Create session for user B
    tokenB1 = sqlOps.createSession(userB.id, 7, '172.16.0.5', 'Mozilla/5.0 (X11; Linux x86_64) Chrome/119.0.0.0 Safari/537.36');

    // 2. Start server process
    serverProcess = spawn(process.execPath, ['server.js'], {
      env: { ...process.env, PORT: String(TEST_PORT), HOST: '127.0.0.1' },
      stdio: 'pipe'
    });

    await new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Server start timeout')), 10000);
      serverProcess.stdout.on('data', data => {
        if (data.toString().includes('is running') || data.toString().includes('UnoAuth Enterprise')) {
          clearTimeout(timeout);
          resolve();
        }
      });
      serverProcess.stderr.on('data', data => {
        // console.error('[Server Stderr]', data.toString());
      });
      serverProcess.on('error', reject);
    });
  });

  after(() => {
    if (serverProcess) {
      serverProcess.kill();
    }
  });

  it('GET /api/sessions requires authentication', async () => {
    const res = await request({ method: 'GET', path: '/api/sessions' });
    assert.strictEqual(res.status, 401);
  });

  it('GET /api/sessions returns own active sessions with rich metadata and NO tokens', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert(Array.isArray(res.body.sessions), 'sessions must be an array');
    assert.strictEqual(res.body.sessions.length, 3, 'User A has 3 sessions');

    for (const sess of res.body.sessions) {
      // Token secrecy check: secret bearer token MUST NEVER be in the response
      assert.strictEqual(sess.token, undefined, 'Bearer token must NEVER be returned in API response');
      assert.strictEqual(sess.session_token, undefined);

      // Public session id check
      assert(sess.id && typeof sess.id === 'string', 'Public session ID must be present');
      assert(sess.id.startsWith('sess_'), 'Session ID should start with sess_');

      // Metadata check
      assert(sess.browser, 'Browser must be detected');
      assert(sess.os, 'OS must be detected');
      assert(sess.device, 'Device must be detected');
      assert(sess.created_at, 'created_at must be present');
      assert(sess.last_active_at, 'last_active_at must be present');
      assert(sess.expires_at, 'expires_at must be present');
    }

    // Current session check: tokenA1 must have is_current: true, others false
    const currentSessions = res.body.sessions.filter(s => s.is_current);
    assert.strictEqual(currentSessions.length, 1, 'Exactly one session must be marked as current');
    assert.strictEqual(currentSessions[0].browser.includes('Chrome'), true);
    assert.strictEqual(currentSessions[0].os.includes('Windows'), true);
  });

  it('enforces strict tenant/user isolation (User B only sees User B sessions)', async () => {
    const res = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenB1}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.sessions.length, 1);
    assert.strictEqual(res.body.sessions[0].is_current, true);
    assert.strictEqual(res.body.sessions[0].browser.includes('Chrome'), true);
    assert.strictEqual(res.body.sessions[0].os.includes('Linux'), true);
  });

  it('prevents IDOR: User B cannot revoke User A session', async () => {
    // 1. Get User A's session IDs
    const listRes = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    const userASession = listRes.body.sessions.find(s => !s.is_current);
    assert(userASession, 'User A has a non-current session');

    // 2. User B attempts to revoke User A's session
    const revokeRes = await request({
      method: 'DELETE',
      path: `/api/sessions/${userASession.id}`,
      headers: { 'Authorization': `Bearer ${tokenB1}` }
    });

    // Must be rejected with 403 Forbidden
    assert.strictEqual(revokeRes.status, 403, 'Should forbid revoking another user session');

    // 3. Verify session was NOT deleted
    const verifyList = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    assert.strictEqual(verifyList.body.sessions.length, 3, 'User A sessions count must remain 3');
  });

  it('revokes specific session and invalidates token immediately', async () => {
    // 1. Find session corresponding to tokenA2 (iPhone)
    const listRes = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    const iphoneSess = listRes.body.sessions.find(s => s.device === 'Mobile' || s.os.includes('iOS'));
    assert(iphoneSess, 'iPhone session must exist');

    // 2. Before revocation: tokenA2 can access /api/auth/me
    const preCheck = await request({
      method: 'GET',
      path: '/api/auth/me',
      headers: { 'Authorization': `Bearer ${tokenA2}` }
    });
    assert.strictEqual(preCheck.status, 200, 'tokenA2 should be valid before revocation');

    // 3. User A revokes the iPhone session
    const delRes = await request({
      method: 'DELETE',
      path: `/api/sessions/${iphoneSess.id}`,
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    assert.strictEqual(delRes.status, 200);
    assert.strictEqual(delRes.body.success, true);
    assert.strictEqual(delRes.body.is_current, false);

    // 4. Immediately after revocation: tokenA2 MUST receive 401 Unauthorized
    const postCheck = await request({
      method: 'GET',
      path: '/api/auth/me',
      headers: { 'Authorization': `Bearer ${tokenA2}` }
    });
    assert.strictEqual(postCheck.status, 401, 'Revoked tokenA2 must immediately return 401');

    // 5. Current token tokenA1 must still be valid
    const currentCheck = await request({
      method: 'GET',
      path: '/api/auth/me',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    assert.strictEqual(currentCheck.status, 200, 'Current session must remain valid');

    // 6. User A now has 2 sessions remaining
    const updatedList = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    assert.strictEqual(updatedList.body.sessions.length, 2);
  });

  it('revokes all other sessions leaving only current session active', async () => {
    // User A currently has 2 sessions (tokenA1 and tokenA3)
    // Revoke all other sessions via DELETE /api/sessions/other
    const revokeOthersRes = await request({
      method: 'DELETE',
      path: '/api/sessions/other',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });

    assert.strictEqual(revokeOthersRes.status, 200);
    assert.strictEqual(revokeOthersRes.body.success, true);
    assert.strictEqual(revokeOthersRes.body.revoked_count, 1);

    // tokenA3 must now receive 401
    const a3Check = await request({
      method: 'GET',
      path: '/api/auth/me',
      headers: { 'Authorization': `Bearer ${tokenA3}` }
    });
    assert.strictEqual(a3Check.status, 401, 'Revoked tokenA3 must receive 401');

    // tokenA1 must still be 200
    const a1Check = await request({
      method: 'GET',
      path: '/api/auth/me',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    assert.strictEqual(a1Check.status, 200);

    // Sessions count must be 1
    const list = await request({
      method: 'GET',
      path: '/api/sessions',
      headers: { 'Authorization': `Bearer ${tokenA1}` }
    });
    assert.strictEqual(list.body.sessions.length, 1);
    assert.strictEqual(list.body.sessions[0].is_current, true);
  });

  it('password change revokes all other sessions automatically', async () => {
    // 1. Create two new sessions for user A
    const newSession1 = sqlOps.createSession(userA.id, 7, '127.0.0.1', 'Desktop Browser');
    const newSession2 = sqlOps.createSession(userA.id, 7, '10.10.10.10', 'Tablet Browser');

    // Both should be valid initially
    const check1 = await request({ method: 'GET', path: '/api/auth/me', headers: { 'Authorization': `Bearer ${newSession1}` } });
    const check2 = await request({ method: 'GET', path: '/api/auth/me', headers: { 'Authorization': `Bearer ${newSession2}` } });
    assert.strictEqual(check1.status, 200);
    assert.strictEqual(check2.status, 200);

    // 2. Change password from newSession1
    const changePwdRes = await request({
      method: 'POST',
      path: '/api/auth/change-password',
      headers: { 'Authorization': `Bearer ${newSession1}` }
    }, {
      newPassword: 'BrandNewSecurePassword999!'
    });
    assert.strictEqual(changePwdRes.status, 200);

    // 3. newSession2 MUST now be invalidated (returns 401)
    const check2After = await request({ method: 'GET', path: '/api/auth/me', headers: { 'Authorization': `Bearer ${newSession2}` } });
    assert.strictEqual(check2After.status, 401, 'Secondary session must be revoked after password change');

    // 4. newSession1 (current session where change happened) must remain active
    const check1After = await request({ method: 'GET', path: '/api/auth/me', headers: { 'Authorization': `Bearer ${newSession1}` } });
    assert.strictEqual(check1After.status, 200, 'Current session where password was changed remains active');

    // 5. Verify new password authentication succeeds in SQLite and old password fails
    const oldAuth = sqlOps.authenticateUser(userA.username, 'InitialPassword123!');
    assert.strictEqual(oldAuth, null, 'Old password must no longer authenticate');
    const newAuth = sqlOps.authenticateUser(userA.username, 'BrandNewSecurePassword999!');
    assert(newAuth && newAuth.id === userA.id, 'New password must successfully authenticate');
  });

  it('records audit log entries for session revocations', async () => {
    // Check SQLite audit_logs table for user A
    const logs = db.prepare(`
      SELECT action, target_type, target_id, details
      FROM audit_logs
      WHERE actor_id = ?
      ORDER BY timestamp DESC
    `).all(userA.id);

    const actions = logs.map(l => l.action);
    assert(actions.includes('auth.session.revoked'), 'Must contain auth.session.revoked log');
    assert(actions.includes('auth.sessions.revoked_others'), 'Must contain auth.sessions.revoked_others log');
    assert(actions.includes('auth.sessions.revoked_after_password_change'), 'Must contain auth.sessions.revoked_after_password_change log');
  });

  it('handles concurrent revocation requests safely without crashing', async () => {
    const cUser = sqlOps.createUser({
      name: 'Concurrent User',
      username: `c_user_${crypto.randomBytes(4).toString('hex')}`,
      password: 'Password123!',
      role: 'developer'
    });
    const cCallerToken = sqlOps.createSession(cUser.id, 7, '127.0.0.1', 'Caller UA');
    const targetToken = sqlOps.createSession(cUser.id, 7, '127.0.0.1', 'Target UA');
    const sessRow = db.prepare('SELECT id FROM sessions WHERE token = ?').get(targetToken);
    assert(sessRow && sessRow.id);

    // Send 5 parallel DELETE requests for the exact same session using cCallerToken
    const promises = Array.from({ length: 5 }, () =>
      request({
        method: 'DELETE',
        path: `/api/sessions/${sessRow.id}`,
        headers: { 'Authorization': `Bearer ${cCallerToken}` }
      })
    );

    const results = await Promise.all(promises);
    // At least one request succeeds with 200; subsequent ones return 404 (already deleted) without any 500 error
    const statuses = results.map(r => r.status);
    assert(statuses.includes(200), 'At least one request should succeed');
    assert(statuses.every(s => s === 200 || s === 404), `All statuses must be 200 or 404, got: ${statuses.join(', ')}`);
  });
});
