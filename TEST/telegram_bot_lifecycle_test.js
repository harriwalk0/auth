const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { sqlOps } = require('../db.js');
const { getBotStatus, startPolling, stopPolling } = require('../telegram-bot.js');

async function runTests() {
  console.log('=======================================================');
  console.log('  Telegram Bot & Community Integration Suite');
  console.log('=======================================================');

  let passed = 0;
  let total = 0;

  async function test(name, fn) {
    total++;
    try {
      await fn();
      console.log(`  ✓ ${name}`);
      passed++;
    } catch (err) {
      console.error(`  ✗ ${name}`);
      console.error(`    ${err.message}`);
      throw err;
    }
  }

  // 1. Bot status defaults
  await test('getBotStatus returns expected initial defaults', () => {
    const status = getBotStatus();
    assert.strictEqual(typeof status.isConfigured, 'boolean');
    assert.strictEqual(typeof status.isPolling, 'boolean');
    assert.strictEqual(typeof status.botUsername, 'string');
    assert.strictEqual(typeof status.supportUrl, 'string');
    assert.strictEqual(typeof status.termsUrl, 'string');
    assert.ok(status.botUsername.length > 0, 'Bot username must not be empty');
    assert.ok(status.supportUrl.includes('t.me'), 'Support URL must link to Telegram');
  });

  // 2. Safe startPolling without token
  await test('startPolling completes safely without throwing when token is not set', async () => {
    stopPolling();
    await startPolling();
    const status = getBotStatus();
    assert.strictEqual(status.isPolling, false, 'Polling should not be active without token');
  });

  // 3. stopPolling cleans up state
  await test('stopPolling safely resets polling flag and aborts loop', () => {
    stopPolling();
    const status = getBotStatus();
    assert.strictEqual(status.isPolling, false);
  });

  // 4. Check index.html footer community links
  await test('index.html contains valid community and legal links in footer', () => {
    const indexPath = path.join(__dirname, '..', 'index.html');
    const html = fs.readFileSync(indexPath, 'utf8');

    assert.ok(html.includes('https://t.me/UnoAUTHOffisial_bot'), 'Footer must contain link to official Telegram bot');
    assert.ok(html.includes('https://t.me/unoauth_support'), 'Footer must contain link to Telegram support');
    assert.ok(html.includes('href="terms.html"'), 'Footer must link to terms.html');
    assert.ok(html.includes('href="privacy.html"'), 'Footer must link to privacy.html');
    assert.ok(html.includes('/api/public/telemetry'), 'Footer must link to server telemetry');
  });

  // 5. Check terms.html & privacy.html support links
  await test('terms.html and privacy.html contain verified Telegram support handles', () => {
    const terms = fs.readFileSync(path.join(__dirname, '..', 'terms.html'), 'utf8');
    const privacy = fs.readFileSync(path.join(__dirname, '..', 'privacy.html'), 'utf8');

    assert.ok(terms.includes('https://t.me/unoauth_support'), 'terms.html must contain Telegram support link');
    assert.ok(privacy.includes('https://t.me/unoauth_support'), 'privacy.html must contain Telegram support link');
  });

  // 6. Check CONFIG_SCHEMA includes Telegram Bot & Community settings
  await test('CONFIG_SCHEMA contains telegram group with required items', () => {
    const { CONFIG_SCHEMA } = require('../db.js');
    assert.ok(CONFIG_SCHEMA.telegram, 'CONFIG_SCHEMA.telegram must exist');
    assert.strictEqual(CONFIG_SCHEMA.telegram.title, 'Telegram Бот & Сообщество');

    const keys = CONFIG_SCHEMA.telegram.items.map(it => it.key);
    assert.ok(keys.includes('UNAUTH_TELEGRAM_BOT_TOKEN'), 'Must contain UNAUTH_TELEGRAM_BOT_TOKEN');
    assert.ok(keys.includes('UNAUTH_TELEGRAM_BOT_USERNAME'), 'Must contain UNAUTH_TELEGRAM_BOT_USERNAME');
    assert.ok(keys.includes('UNAUTH_SUPPORT_URL'), 'Must contain UNAUTH_SUPPORT_URL');
  });

  console.log('=======================================================');
  console.log(`  Tests Passed: ${passed} / ${total}`);
  console.log('  ✔ ALL TELEGRAM BOT & COMMUNITY TESTS PASSED!');
  console.log('=======================================================');
}

runTests().catch(err => {
  console.error('Test suite failed:', err);
  process.exit(1);
});
