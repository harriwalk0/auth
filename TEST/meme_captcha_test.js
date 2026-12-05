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
  console.log('🧪 Запуск тестов UnoShield Meme Captcha...');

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
    console.log('1. Тестирование генерации испытания Meme Captcha...');
    const challenge = generateMemeCaptcha('127.0.0.1');
    assert(challenge.id, 'Капча должна иметь id');
    assert(challenge.prompt, 'Капча должна иметь текстовый запрос');
    assert.strictEqual(challenge.options.length, 4, 'Капча должна содержать 4 варианта выбора');
    
    challenge.options.forEach((opt, idx) => {
      assert.strictEqual(opt.index, idx, `Опция ${idx} должна иметь правильный index`);
      assert(opt.imageBase64 && opt.imageBase64.length > 50, 'Опция должна содержать base64 картинки');
      assert.strictEqual(opt.memeId, undefined, 'MemeId не должен быть доступен клиенту');
      assert.strictEqual(opt.file, undefined, 'Имя файла не должно быть доступно клиенту');
    });

    // 2. Test Image Buffer retrieval
    console.log('2. Тестирование получения бинарного буфера картинки...');
    const imgBuf = getCaptchaImageBuffer(challenge.id, 0);
    assert(Buffer.isBuffer(imgBuf), 'Должен возвращаться Buffer');
    assert(imgBuf.length > 1000, 'Буфер картинки должен содержать валидный размер');

    // 3. Test HTTP GET /api/auth/captcha
    console.log('3. Тестирование HTTP GET /api/auth/captcha...');
    const getRes = await request({
      ...BASE_URL,
      path: '/api/auth/captcha',
      method: 'GET'
    });
    assert.strictEqual(getRes.statusCode, 200, 'Статус должен быть 200');
    assert(getRes.body.id, 'Ответ должен содержать id');
    assert(getRes.body.prompt, 'Ответ должен содержать prompt');
    assert.strictEqual(getRes.body.options.length, 4, 'Должно быть 4 варианта');

    // 4. Test Single-Use Anti-Replay Defense
    console.log('4. Тестирование защиты от повторного использования (Anti-Replay)...');
    const testCh = generateMemeCaptcha('127.0.0.1');
    const correctIdx = captchaStore.get(testCh.id).correctIndex;
    const fakeReq = { headers: { 'x-forwarded-for': '127.0.0.1' }, socket: { remoteAddress: '127.0.0.1' } };
    
    // First verification with correct answer should succeed
    const v1 = verifyMemeCaptcha(testCh.id, correctIdx, fakeReq);
    assert.strictEqual(v1.success, true, 'Правильный ответ должен пройти валидацию');

    // Second verification with same ID must fail (single-use)
    const v2 = verifyMemeCaptcha(testCh.id, correctIdx, fakeReq);
    assert.strictEqual(v2.success, false, 'Повторный ответ должен быть отклонён');
    assert.strictEqual(v2.errorCode, 'captcha_expired', 'Код ошибки должен быть captcha_expired');

    // 5. Test Wrong Answer Handling
    console.log('5. Тестирование обработки неверного выбора...');
    const wrongCh = generateMemeCaptcha('127.0.0.1');
    const wrongCorrectIdx = captchaStore.get(wrongCh.id).correctIndex;
    const wrongIndex = (wrongCorrectIdx + 1) % 4;
    const vWrong = verifyMemeCaptcha(wrongCh.id, wrongIndex, fakeReq);
    assert.strictEqual(vWrong.success, false, 'Неверный ответ должен быть отклонён');
    assert.strictEqual(vWrong.errorCode, 'invalid_meme_selection');

    // 6. Test Registration with Meme Captcha
    console.log('6. Тестирование регистрации через API с UnoShield Meme Captcha...');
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
    assert.strictEqual(regNoCaptcha.statusCode, 400, 'Регистрация без капчи должна возвращать 400');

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
    assert.strictEqual(regWrongCaptcha.statusCode, 400, 'Регистрация с неверной капчей должна возвращать 400');
    assert(regWrongCaptcha.body.error.includes('капчи') || regWrongCaptcha.body.error.includes('мем'));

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
    assert.strictEqual(regIncompleteSliders.statusCode, 400, 'Регистрация с незавершёнными ползунками должна возвращать 400');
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
    assert.strictEqual(regSuccess.statusCode, 201, 'Регистрация с правильной капчей и 3 ползунками должна возвращать 201');
    assert(regSuccess.body.token, 'Должен возвращаться токен сессии');

    // 7. Test Login with Meme Captcha
    console.log('7. Тестирование авторизации через API с UnoShield Meme Captcha & Sliders...');
    // 7a: Reject login without captcha
    const loginNoCaptcha = await request({
      ...BASE_URL,
      path: '/api/auth/login',
      method: 'POST'
    }, {
      username: regUsername,
      password: 'password123'
    });
    assert.strictEqual(loginNoCaptcha.statusCode, 400, 'Вход без капчи должен возвращать 400');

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
    assert.strictEqual(loginWrong.statusCode, 400, 'Вход с неверной капчей должен возвращать 400');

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
    assert.strictEqual(loginIncomplete.statusCode, 400, 'Вход с неполными ползунками должен возвращать 400');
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
    assert.strictEqual(loginOk.statusCode, 200, 'Вход с правильной капчей и ползунками должен возвращать 200');
    assert(loginOk.body.token, 'Должен возвращаться токен сессии');
    assert.strictEqual(loginOk.body.user.username, regUsername);

    console.log('✅ Все тесты UnoShield Meme Captcha успешно пройдены!');
    process.exit(0);
  } catch (err) {
    console.error('❌ Ошибка тестирования:', err);
    process.exit(1);
  }
}

runTests();
