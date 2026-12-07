const http = require('node:http');
const assert = require('node:assert');
const path = require('node:path');
const fs = require('node:fs');

// Ensure test environment variables
process.env.PORT = '3099';
process.env.HOST = '127.0.0.1';
process.env.NODE_ENV = 'test';
delete process.env.UNAUTH_SKIP_RECAPTCHA_FOR_TEST; // ensure captcha is active!

const { sqlOps } = require('../db.js');
const { 
  generateMemeCaptcha, 
  getCaptchaImageBuffer, 
  verifyMemeCaptcha,
  captchaStore
} = require('../captcha.js');

function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        let parsed = null;
        try {
          parsed = JSON.parse(body);
        } catch (e) {
          parsed = body;
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: parsed,
          rawBody: body
        });
      });
    });
    req.on('error', reject);
    if (data) {
      if (typeof data === 'object') {
        req.setHeader('Content-Type', 'application/json');
        req.write(JSON.stringify(data));
      } else {
        req.write(data);
      }
    }
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting UnoShield Meme Captcha tests...');

  // Start the server for integration tests
  const server = require('../server.js');
  // Wait 1.5s for server startup
  await new Promise(r => setTimeout(r, 1500));

  const BASE_URL = {
    hostname: '127.0.0.1',
    port: 3099
  };

  try {
    // 1. Standalone Unit Tests
    console.log('1. Testing Meme Captcha challenge generation...');
    const challenge = generateMemeCaptcha('127.0.0.1');
    assert(challenge.id, 'The captcha must have an id');
    assert(challenge.prompt, 'The captcha must have a text prompt');
    assert.strictEqual(challenge.options.length, 4, 'The captcha must contain 4 options');
    
    challenge.options.forEach((opt, idx) => {
      assert.strictEqual(opt.index, idx, `Option ${idx} must have the correct index`);
      assert(opt.imageBase64 && opt.imageBase64.length > 50, 'The option must contain a base64 image');
      assert.strictEqual(opt.memeId, undefined, 'MemeId must not be accessible to the client');
      assert.strictEqual(opt.file, undefined, 'The filename must not be accessible to the client');
    });

    // 2. Test Image Buffer retrieval
    console.log('2. Testing retrieval of the image binary buffer...');
    const imgBuf = getCaptchaImageBuffer(challenge.id, 0);
    assert(Buffer.isBuffer(imgBuf), 'A Buffer must be returned');
    assert(imgBuf.length > 1000, 'The image buffer must contain a valid size');

    // 3. Test HTTP GET /api/auth/captcha
    console.log('3. Testing HTTP GET /api/auth/captcha...');
    const getRes = await request({
      ...BASE_URL,
      path: '/api/auth/captcha',
      method: 'GET'
    });
    assert.strictEqual(getRes.statusCode, 200, 'Status must be 200');
    assert(getRes.body.id, 'The response must contain an id');
    assert(getRes.body.prompt, 'The response must contain a prompt');
    assert.strictEqual(getRes.body.options.length, 4, 'There must be 4 options');

    // 4. Test Single-Use Anti-Replay Defense
    console.log('4. Testing anti-replay protection...');
    const testCh = generateMemeCaptcha('127.0.0.1');
    const correctIdx = captchaStore.get(testCh.id).correctIndex;
    const fakeReq = { headers: { 'x-forwarded-for': '127.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } };
    
    // First verification with correct answer should succeed
    const v1 = verifyMemeCaptcha(testCh.id, correctIdx, fakeReq);
    assert.strictEqual(v1.success, true, 'The correct answer must pass validation');

    // Second verification with same ID must fail (single-use)
    const v2 = verifyMemeCaptcha(testCh.id, correctIdx, fakeReq);
    assert.strictEqual(v2.success, false, 'A repeated answer must be rejected');
    assert.strictEqual(v2.errorCode, 'captcha_expired', 'The error code must be captcha_expired');

    // 5. Test Wrong Answer Handling
    console.log('5. Testing invalid choice handling...');
    const wrongCh = generateMemeCaptcha('127.0.0.1');
    const wrongCorrectIdx = captchaStore.get(wrongCh.id).correctIndex;
    const wrongIndex = (wrongCorrectIdx + 1) % 4;
    const vWrong = verifyMemeCaptcha(wrongCh.id, wrongIndex, fakeReq);
    assert.strictEqual(vWrong.success, false, 'An invalid answer must be rejected');
    assert.strictEqual(vWrong.errorCode, 'invalid_meme_selection');

    // 6. Test Registration with Meme Captcha
    console.log('6. Testing registration via the API with UnoShield Meme Captcha...');
    const regUsername = 'memetest_' + Date.now();
    
    // 6a: Reject registration without captcha
    const regNoCaptcha = await request({
      ...BASE_URL,
      path: '/api/auth/register',
      method: 'POST'
    }, {
      name: 'Meme Tester',
      username: regUsername,
      password: 'password123'
    });
    assert.strictEqual(regNoCaptcha.statusCode, 400, 'Registration without a captcha must return 400');

    // 6b: Reject registration with wrong captcha
    const chReg = generateMemeCaptcha('127.0.0.1');
    const chRegCorrectIdx = captchaStore.get(chReg.id).correctIndex;
    const wrongRegIdx = (chRegCorrectIdx + 1) % 4;
    const regWrongCaptcha = await request({
      ...BASE_URL,
      path: '/api/auth/register',
      method: 'POST'
    }, {
      name: 'Meme Tester',
      username: regUsername,
      password: 'password123',
      captchaId: chReg.id,
      captchaAnswer: wrongRegIdx
    });
    assert.strictEqual(regWrongCaptcha.statusCode, 400, 'Registration with an invalid captcha must return 400');
    assert(regWrongCaptcha.body.error.includes('captcha') || regWrongCaptcha.body.error.includes('meme'));

    // 6c: Reject registration with incomplete sliders
    const chRegIncomplete = generateMemeCaptcha('127.0.0.1');
    const chRegIncompleteAns = captchaStore.get(chRegIncomplete.id).correctIndex;
    const regIncompleteSliders = await request({
      ...BASE_URL,
      path: '/api/auth/register',
      method: 'POST'
    }, {
      name: 'Meme Tester',
      username: regUsername + '_inc',
      password: 'password123',
      captchaId: chRegIncomplete.id,
      captchaAnswer: chRegIncompleteAns,
      sliders: [100, 50, 0]
    });
    assert.strictEqual(regIncompleteSliders.statusCode, 400, 'Registration with incomplete sliders must return 400');
    assert.strictEqual(regIncompleteSliders.body.errorCode, 'sliders_incomplete');

    // 6d: Success registration with correct captcha and 3 completed sliders
    const chRegCorrect = generateMemeCaptcha('127.0.0.1');
    const regCorrectAnswer = captchaStore.get(chRegCorrect.id).correctIndex;
    const regSuccess = await request({
      ...BASE_URL,
      path: '/api/auth/register',
      method: 'POST'
    }, {
      name: 'Meme Tester',
      username: regUsername,
      password: 'password123',
      captchaId: chRegCorrect.id,
      captchaAnswer: regCorrectAnswer,
      sliders: [100, 100, 100]
    });
    assert.strictEqual(regSuccess.statusCode, 201, 'Registration with a correct captcha and 3 sliders must return 201');
    assert(regSuccess.body.token, 'A session token must be returned');

    // 7. Test Login with Meme Captcha
    console.log('7. Testing authorisation via the API with UnoShield Meme Captcha & Sliders...');
    // 7a: Reject login without captcha
    const loginNoCaptcha = await request({
      ...BASE_URL,
      path: '/api/auth/login',
      method: 'POST'
    }, {
      username: regUsername,
      password: 'password123'
    });
    assert.strictEqual(loginNoCaptcha.statusCode, 400, 'Sign-in without a captcha must return 400');

    // 7b: Reject login with wrong captcha
    const chLoginWrong = generateMemeCaptcha('127.0.0.1');
    const chLoginWrongCorrectIdx = captchaStore.get(chLoginWrong.id).correctIndex;
    const loginWrong = await request({
      ...BASE_URL,
      path: '/api/auth/login',
      method: 'POST'
    }, {
      username: regUsername,
      password: 'password123',
      captchaId: chLoginWrong.id,
      captchaAnswer: (chLoginWrongCorrectIdx + 1) % 4,
      sliders: [100, 100, 100]
    });
    assert.strictEqual(loginWrong.statusCode, 400, 'Sign-in with an invalid captcha must return 400');

    // 7c: Reject login with incomplete sliders
    const chLoginIncomplete = generateMemeCaptcha('127.0.0.1');
    const chLoginIncAns = captchaStore.get(chLoginIncomplete.id).correctIndex;
    const loginIncomplete = await request({
      ...BASE_URL,
      path: '/api/auth/login',
      method: 'POST'
    }, {
      username: regUsername,
      password: 'password123',
      captchaId: chLoginIncomplete.id,
      captchaAnswer: chLoginIncAns,
      sliders: [100, 40, 20]
    });
    assert.strictEqual(loginIncomplete.statusCode, 400, 'Sign-in with incomplete sliders must return 400');
    assert.strictEqual(loginIncomplete.body.errorCode, 'sliders_incomplete');

    // 7d: Success login with correct captcha and 3 completed sliders
    const chLoginOk = generateMemeCaptcha('127.0.0.1');
    const chLoginOkAnswer = captchaStore.get(chLoginOk.id).correctIndex;
    const loginOk = await request({
      ...BASE_URL,
      path: '/api/auth/login',
      method: 'POST'
    }, {
      username: regUsername,
      password: 'password123',
      captchaId: chLoginOk.id,
      captchaAnswer: chLoginOkAnswer,
      sliders: [100, 100, 100]
    });
    assert.strictEqual(loginOk.statusCode, 200, 'Sign-in with a correct captcha and sliders must return 200');
    assert(loginOk.body.token, 'A session token must be returned');
    assert.strictEqual(loginOk.body.user.username, regUsername);

    console.log('✅ All UnoShield Meme Captcha tests passed successfully!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Test error:', err);
    process.exit(1);
  }
}

runTests();
