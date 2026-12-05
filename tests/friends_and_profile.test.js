'use strict';

/**
 * UnoAuth Friends & Profile Customization Test Suite
 *
 * Covers:
 * 1. Image Uploads: POST /api/upload/avatar and POST /api/upload/banner
 *    - Magic byte validation (PNG, JPEG, WebP, GIF)
 *    - Size validation (rejection of oversized payloads)
 *    - Static serving of uploaded files from /uploads/...
 * 2. Profile Customization: PUT /api/auth/profile
 *    - bio, status_text, banner preset gradients, avatar/banner resetting
 * 3. Public Profile API: GET /api/public/profile/:username
 *    - Safe public field exposure (no password_hash, salt, sessions)
 *    - Dynamic friendship_status ('self', 'none', 'pending_sent', 'pending_received', 'friends')
 * 4. URL Rewriting: GET /profile/:username and GET /p/:username serve profile.html
 * 5. Friends System:
 *    - POST /api/friends/request (prevent self-add, prevent duplicate)
 *    - GET /api/friends (friends list, incoming, outgoing)
 *    - POST /api/friends/accept
 *    - POST /api/friends/reject
 *    - POST /api/friends/remove and DELETE /api/friends/:id
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

const TEST_PORT = 3196;
let serverProcess = null;

// Tiny 1x1 valid PNG in base64: data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==
const VALID_1X1_PNG_DATA_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

// Tiny 1x1 valid JPEG:
const VALID_1X1_JPEG_DATA_URL = 'data:image/jpeg;base64,' + Buffer.from([
  0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01, 0x00, 0x48,
  0x00, 0x48, 0x00, 0x00, 0xFF, 0xDB, 0x00, 0x43, 0x00, 0x08, 0x06, 0x06, 0x07, 0x06, 0x05, 0x08,
  0x07, 0x07, 0x07, 0x09, 0x09, 0x08, 0x0A, 0x0C, 0x14, 0x0D, 0x0C, 0x0B, 0x0B, 0x0C, 0x19, 0x12,
  0x13, 0x0F, 0x14, 0x1D, 0x1A, 0x1F, 0x1E, 0x1D, 0x1A, 0x1C, 0x1C, 0x20, 0x24, 0x2E, 0x27, 0x20,
  0x22, 0x2C, 0x23, 0x1C, 0x1C, 0x28, 0x37, 0x29, 0x2C, 0x30, 0x31, 0x34, 0x34, 0x34, 0x1F, 0x27,
  0x39, 0x3D, 0x38, 0x32, 0x3C, 0x2E, 0x33, 0x34, 0x32, 0xFF, 0xC0, 0x00, 0x0B, 0x08, 0x00, 0x01,
  0x00, 0x01, 0x01, 0x01, 0x11, 0x00, 0xFF, 0xC4, 0x00, 0x1F, 0x00, 0x00, 0x01, 0x05, 0x01, 0x01,
  0x01, 0x01, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 0x01, 0x02, 0x03, 0x04,
  0x05, 0x06, 0x07, 0x08, 0x09, 0x0A, 0x0B, 0xFF, 0xDA, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3F,
  0x00, 0x7F, 0x00, 0xFF, 0xD9
]).toString('base64');

// Minimal valid 44-byte PCM WAV file in base64:
const VALID_WAV_BUFFER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, // "RIFF"
  0x24, 0x00, 0x00, 0x00, // file size - 8 = 36
  0x57, 0x41, 0x56, 0x45, // "WAVE"
  0x66, 0x6d, 0x74, 0x20, // "fmt "
  0x10, 0x00, 0x00, 0x00, // chunk size 16
  0x01, 0x00,             // format 1 (PCM)
  0x01, 0x00,             // channels 1
  0x40, 0x1f, 0x00, 0x00, // sample rate 8000
  0x40, 0x1f, 0x00, 0x00, // byte rate 8000
  0x01, 0x00,             // block align 1
  0x08, 0x00,             // bits per sample 8
  0x64, 0x61, 0x74, 0x61, // "data"
  0x04, 0x00, 0x00, 0x00, // subchunk size 4
  0x80, 0x80, 0x80, 0x80  // 4 audio samples
]);
const VALID_WAV_DATA_URL = 'data:audio/wav;base64,' + VALID_WAV_BUFFER.toString('base64');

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

describe('Friends & Profile Customization Test Suite', () => {
  let user1, user2, user3;
  let token1, token2, token3;

  before(async () => {
    // 1. Create test users in DB
    const u1Name = `dev_u1_${crypto.randomBytes(4).toString('hex')}`;
    const u2Name = `dev_u2_${crypto.randomBytes(4).toString('hex')}`;
    const u3Name = `dev_u3_${crypto.randomBytes(4).toString('hex')}`;

    user1 = sqlOps.createUser({
      name: 'Alice Developer',
      username: u1Name,
      password: 'StrongPassword123!',
      role: 'developer'
    });

    user2 = sqlOps.createUser({
      name: 'Bob Coder',
      username: u2Name,
      password: 'StrongPassword123!',
      role: 'developer'
    });

    user3 = sqlOps.createUser({
      name: 'Charlie Security',
      username: u3Name,
      password: 'StrongPassword123!',
      role: 'developer'
    });

    token1 = sqlOps.createSession(user1.id, 7, '127.0.0.1', 'Node-Test-1');
    token2 = sqlOps.createSession(user2.id, 7, '127.0.0.1', 'Node-Test-2');
    token3 = sqlOps.createSession(user3.id, 7, '127.0.0.1', 'Node-Test-3');

    // 2. Start test server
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
      serverProcess.on('error', reject);
    });
  });

  after(() => {
    if (serverProcess) {
      serverProcess.kill();
    }
  });

  // ==========================================
  // 1. IMAGE UPLOADS (Avatar & Banner)
  // ==========================================
  it('POST /api/upload/avatar requires authentication', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/upload/avatar'
    }, { image: VALID_1X1_PNG_DATA_URL });

    assert.strictEqual(res.status, 401);
  });

  it('POST /api/upload/avatar rejects invalid fake format', async () => {
    const fakeData = 'data:image/png;base64,' + Buffer.from('NOT_A_REAL_IMAGE').toString('base64');
    const res = await request({
      method: 'POST',
      path: '/api/upload/avatar',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { image: fakeData });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /Неподдерживаемый формат/i);
  });

  let uploadedAvatarUrl = '';
  it('POST /api/upload/avatar successfully uploads valid PNG avatar', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/upload/avatar',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { image: VALID_1X1_PNG_DATA_URL });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.avatar_url);
    assert.match(res.body.avatar_url, /^\/uploads\/avatars\//);
    uploadedAvatarUrl = res.body.avatar_url;

    // Verify stored in DB
    const freshUser = sqlOps.getUserById(user1.id);
    assert.strictEqual(freshUser.avatar_url, uploadedAvatarUrl);
  });

  it('GET uploaded avatar file returns 200 and image/png MIME type', async () => {
    assert.ok(uploadedAvatarUrl, 'Avatar should have been uploaded');
    const res = await request({
      method: 'GET',
      path: uploadedAvatarUrl
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers['content-type'], 'image/png');
  });

  let uploadedBannerUrl = '';
  it('POST /api/upload/banner successfully uploads valid JPEG banner', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/upload/banner',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { image: VALID_1X1_JPEG_DATA_URL });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.banner_url);
    assert.match(res.body.banner_url, /^\/uploads\/banners\//);
    uploadedBannerUrl = res.body.banner_url;

    // Verify stored in DB
    const freshUser = sqlOps.getUserById(user1.id);
    assert.strictEqual(freshUser.banner_url, uploadedBannerUrl);
  });

  it('GET uploaded banner file returns 200 and image/jpeg MIME type', async () => {
    assert.ok(uploadedBannerUrl, 'Banner should have been uploaded');
    const res = await request({
      method: 'GET',
      path: uploadedBannerUrl
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers['content-type'], 'image/jpeg');
  });

  let uploadedBgUrl = '';
  it('POST /api/upload/background uploads page background and serves file', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/upload/background',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { image: VALID_1X1_PNG_DATA_URL });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.profile_bg_url);
    assert.match(res.body.profile_bg_url, /^\/uploads\/backgrounds\//);
    uploadedBgUrl = res.body.profile_bg_url;

    // Verify stored in DB
    const freshUser = sqlOps.getUserById(user1.id);
    assert.strictEqual(freshUser.profile_bg_url, uploadedBgUrl);

    // Verify static serving
    const getRes = await request({ method: 'GET', path: uploadedBgUrl });
    assert.strictEqual(getRes.status, 200);
    assert.strictEqual(getRes.headers['content-type'], 'image/png');
  });

  // ==========================================
  // 2. PROFILE CUSTOMIZATION (Bio, Status, etc)
  // ==========================================
  it('PUT /api/auth/profile updates status_text, bio, and company', async () => {
    const res = await request({
      method: 'PUT',
      path: '/api/auth/profile',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, {
      name: 'Alice Wonder',
      company: 'CyberShield LLC',
      status_text: 'Building anti-cheat systems',
      bio: 'Kernel engineer passionate about Windows internals and security.'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.name, 'Alice Wonder');
    assert.strictEqual(res.body.user.company, 'CyberShield LLC');
    assert.strictEqual(res.body.user.status_text, 'Building anti-cheat systems');
    assert.strictEqual(res.body.user.bio, 'Kernel engineer passionate about Windows internals and security.');
  });

  it('PUT /api/auth/profile supports preset gradient banner', async () => {
    const gradient = 'linear-gradient(135deg, #0066FF 0%, #bf5af2 100%)';
    const res = await request({
      method: 'PUT',
      path: '/api/auth/profile',
      headers: { 'Authorization': `Bearer ${token2}` }
    }, {
      banner_url: gradient,
      status_text: 'Rust & WebAssembly'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.banner_url, gradient);
    assert.strictEqual(res.body.user.status_text, 'Rust & WebAssembly');
  });

  // ==========================================
  // 3. PUBLIC PROFILE ENDPOINT & PRIVACY
  // ==========================================
  it('GET /api/public/profile/:username returns safe public data without private secrets', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/public/profile/${user1.username}`
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    const pubUser = res.body.user;
    assert.strictEqual(pubUser.username, user1.username);
    assert.strictEqual(pubUser.name, 'Alice Wonder');
    assert.strictEqual(pubUser.company, 'CyberShield LLC');
    assert.strictEqual(pubUser.status_text, 'Building anti-cheat systems');
    assert.strictEqual(pubUser.bio, 'Kernel engineer passionate about Windows internals and security.');
    assert.strictEqual(pubUser.avatar_url, uploadedAvatarUrl);
    assert.strictEqual(pubUser.profile_bg_url, uploadedBgUrl);
    assert.strictEqual(pubUser.profile_liquid_glass, 1);
    assert.strictEqual(pubUser.friendship_status, 'none'); // Unauthenticated viewer

    // PRIVACY CHECKS: must NEVER leak secrets
    assert.strictEqual(pubUser.password_hash, undefined);
    assert.strictEqual(pubUser.salt, undefined);
    assert.strictEqual(pubUser.telegram_id, undefined);
    assert.strictEqual(pubUser.email, undefined);
  });

  it('GET /api/public/profile/:username returns friendship_status=self for profile owner', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/public/profile/${user1.username}`,
      headers: { 'Authorization': `Bearer ${token1}` }
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.friendship_status, 'self');
  });

  it('GET /profile/:username and /p/:username serve profile.html', async () => {
    const res1 = await request({
      method: 'GET',
      path: `/profile/${user1.username}`
    });
    assert.strictEqual(res1.status, 200);
    assert.strictEqual(res1.headers['content-type'], 'text/html; charset=utf-8');
    assert.ok(typeof res1.body === 'string' && res1.body.includes('Профиль разработчика'));

    const res2 = await request({
      method: 'GET',
      path: `/p/${user1.username}`
    });
    assert.strictEqual(res2.status, 200);
    assert.strictEqual(res2.headers['content-type'], 'text/html; charset=utf-8');
  });

  // ==========================================
  // 4. FRIENDS SYSTEM LIFECYCLE
  // ==========================================
  it('POST /api/friends/request prevents self-addition', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/friends/request',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { target: user1.username });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /самого себя|самому себе/i);
  });

  it('POST /api/friends/request successfully sends request from User1 to User2', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/friends/request',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { target: user2.username });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.status, 'pending_sent');
  });

  it('POST /api/friends/request prevents duplicate request', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/friends/request',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { target: user2.username });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /уже отправлен/i);
  });

  it('Friendship status shows pending_sent for sender and pending_received for recipient', async () => {
    const resSender = await request({
      method: 'GET',
      path: `/api/public/profile/${user2.username}`,
      headers: { 'Authorization': `Bearer ${token1}` }
    });
    assert.strictEqual(resSender.body.user.friendship_status, 'pending_sent');

    const resRecipient = await request({
      method: 'GET',
      path: `/api/public/profile/${user1.username}`,
      headers: { 'Authorization': `Bearer ${token2}` }
    });
    assert.strictEqual(resRecipient.body.user.friendship_status, 'pending_received');
  });

  let pendingRequestId = null;
  it('GET /api/friends returns pending request in outgoing for User1 and incoming for User2', async () => {
    const res1 = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token1}` }
    });
    assert.strictEqual(res1.status, 200);
    assert.strictEqual(res1.body.outgoing.length, 1);
    assert.strictEqual(res1.body.outgoing[0].username, user2.username);

    const res2 = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token2}` }
    });
    assert.strictEqual(res2.status, 200);
    assert.strictEqual(res2.body.incoming.length, 1);
    assert.strictEqual(res2.body.incoming[0].username, user1.username);
    pendingRequestId = res2.body.incoming[0].request_id;
    assert.ok(pendingRequestId);
  });

  it('POST /api/friends/accept allows User2 to accept User1 request', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/friends/accept',
      headers: { 'Authorization': `Bearer ${token2}` }
    }, { requestId: pendingRequestId });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.status, 'friends');
  });

  it('Both users now have each other in friends list with count 1', async () => {
    const res1 = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token1}` }
    });
    assert.strictEqual(res1.body.friends.length, 1);
    assert.strictEqual(res1.body.friends[0].username, user2.username);
    assert.strictEqual(res1.body.incoming.length, 0);
    assert.strictEqual(res1.body.outgoing.length, 0);

    const res2 = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token2}` }
    });
    assert.strictEqual(res2.body.friends.length, 1);
    assert.strictEqual(res2.body.friends[0].username, user1.username);

    // Profile check
    const prof = await request({
      method: 'GET',
      path: `/api/public/profile/${user1.username}`,
      headers: { 'Authorization': `Bearer ${token2}` }
    });
    assert.strictEqual(prof.body.user.friendship_status, 'friends');
    assert.strictEqual(prof.body.user.friends_count, 1);
  });

  it('POST /api/friends/remove removes friendship cleanly', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/friends/remove',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { friendId: user2.id });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);

    // Verify both lists are now empty
    const res1 = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token1}` }
    });
    assert.strictEqual(res1.body.friends.length, 0);

    const res2 = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token2}` }
    });
    assert.strictEqual(res2.body.friends.length, 0);
  });

  it('POST /api/friends/reject allows rejecting incoming request', async () => {
    // User3 sends request to User1
    await request({
      method: 'POST',
      path: '/api/friends/request',
      headers: { 'Authorization': `Bearer ${token3}` }
    }, { target: user1.username });

    // User1 rejects it
    const resReject = await request({
      method: 'POST',
      path: '/api/friends/reject',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { requesterId: user3.id });

    assert.strictEqual(resReject.status, 200);
    assert.strictEqual(resReject.body.success, true);

    // Verify no incoming/outgoing requests remain
    const resIncoming = await request({
      method: 'GET',
      path: '/api/friends',
      headers: { 'Authorization': `Bearer ${token1}` }
    });
    assert.strictEqual(resIncoming.body.incoming.length, 0);
  });

  // ==========================================
  // 5. AVATAR POSITION & PROFILE MUSIC
  // ==========================================
  it('PUT /api/auth/profile updates avatar_position and persists in DB', async () => {
    const res = await request({
      method: 'PUT',
      path: '/api/auth/profile',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, {
      avatar_position: '50% 15%'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.strictEqual(res.body.user.avatar_position, '50% 15%');

    // Verify in database
    const freshUser = sqlOps.getUserById(user1.id);
    assert.strictEqual(freshUser.avatar_position, '50% 15%');
  });

  it('POST /api/upload/music requires authentication', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/upload/music'
    }, { audio: VALID_WAV_DATA_URL });

    assert.strictEqual(res.status, 401);
  });

  it('POST /api/upload/music rejects invalid audio format', async () => {
    const fakeData = 'data:audio/mp3;base64,' + Buffer.from('FAKE_AUDIO_DATA_THAT_IS_LONG_ENOUGH_TO_PASS_LENGTH_CHECK').toString('base64');
    const res = await request({
      method: 'POST',
      path: '/api/upload/music',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { audio: fakeData });

    assert.strictEqual(res.status, 400);
    assert.match(res.body.error, /Неподдерживаемый аудиоформат/i);
  });

  let uploadedMusicUrl = '';
  it('POST /api/upload/music successfully uploads valid WAV soundtrack', async () => {
    const res = await request({
      method: 'POST',
      path: '/api/upload/music',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, { audio: VALID_WAV_DATA_URL });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.success, true);
    assert.ok(res.body.music_url);
    assert.match(res.body.music_url, /^\/uploads\/music\//);
    uploadedMusicUrl = res.body.music_url;

    // Verify stored in DB
    const freshUser = sqlOps.getUserById(user1.id);
    assert.strictEqual(freshUser.music_url, uploadedMusicUrl);
  });

  it('GET uploaded audio file returns 200, audio/wav MIME, and Accept-Ranges', async () => {
    assert.ok(uploadedMusicUrl, 'Music should have been uploaded');
    const res = await request({
      method: 'GET',
      path: uploadedMusicUrl
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers['content-type'], 'audio/wav');
    assert.strictEqual(res.headers['accept-ranges'], 'bytes');
    assert.strictEqual(res.headers['content-length'], String(VALID_WAV_BUFFER.length));
  });

  it('GET uploaded audio file with Range header returns 206 Partial Content', async () => {
    const res = await request({
      method: 'GET',
      path: uploadedMusicUrl,
      headers: { 'Range': 'bytes=0-10' }
    });

    assert.strictEqual(res.status, 206);
    assert.strictEqual(res.headers['content-range'], `bytes 0-10/${VALID_WAV_BUFFER.length}`);
    assert.strictEqual(res.headers['content-length'], '11');
  });

  it('PUT /api/auth/profile updates music_title and custom music', async () => {
    const res = await request({
      method: 'PUT',
      path: '/api/auth/profile',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, {
      music_title: 'Cyberpunk 2077 - Rebel Path',
      avatar_position: '75% 25%'
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.music_title, 'Cyberpunk 2077 - Rebel Path');
    assert.strictEqual(res.body.user.avatar_position, '75% 25%');
  });

  it('GET /api/public/profile/:username exposes avatar_position, music_url, and music_title', async () => {
    const res = await request({
      method: 'GET',
      path: `/api/public/profile/${user1.username}`
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.avatar_position, '75% 25%');
    assert.strictEqual(res.body.user.music_url, uploadedMusicUrl);
    assert.strictEqual(res.body.user.music_title, 'Cyberpunk 2077 - Rebel Path');
  });

  it('PUT /api/auth/profile can clear music_url and music_title', async () => {
    const res = await request({
      method: 'PUT',
      path: '/api/auth/profile',
      headers: { 'Authorization': `Bearer ${token1}` }
    }, {
      music_url: '',
      music_title: ''
    });

    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.body.user.music_url, null);
    assert.strictEqual(res.body.user.music_title, null);

    const freshUser = sqlOps.getUserById(user1.id);
    assert.strictEqual(freshUser.music_url, null);
    assert.strictEqual(freshUser.music_title, null);
  });
});
