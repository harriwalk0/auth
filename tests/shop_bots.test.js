'use strict';
/**
 * UnoAuth Enterprise - Auto-Sell Shop & Telegram/Discord Bot Test Suite
 */

const { describe, it, before } = require('node:test');
const assert = require('node:assert');
const crypto = require('node:crypto');

const { db, sqlOps } = require('../db.js');

describe('Auto-Sell Shop & Bot Integration Suite', () => {
  const testRunId = crypto.randomBytes(3).toString('hex');
  const testUsername = `shop_user_${testRunId}`;
  let testUser = null;
  let testApp = null;

  before(() => {
    testUser = sqlOps.createUser({
      name: 'Shop Owner',
      username: testUsername,
      password: 'StrongTestPassword123!',
      company: 'CheatStore LLC',
      plan: 'pro'
    });

    testApp = sqlOps.createApplication({
      ownerId: testUser.id,
      name: `ShopApp_${testRunId}`,
      description: 'Test application for auto-sell bot'
    });
  });

  it('1. returns null for user with no shop yet', () => {
    const freshUser = sqlOps.createUser({
      name: 'No Shop',
      username: `noshop_${testRunId}`,
      password: 'StrongPassword123!',
      company: 'None',
      plan: 'free'
    });
    const shop = sqlOps.getShop(freshUser.id);
    assert.strictEqual(shop, null);
  });

  it('2. creates and updates shop configuration', () => {
    const initialConfig = {
      appId: testApp.id,
      name: 'Apex Legends Private Store',
      description: 'Instant key delivery bot',
      telegramBotToken: '123456789:ABCdefGhIJKlmNoPQRsTUVwxyZ',
      telegramBotUsername: 'apex_keys_bot',
      telegramBotStatus: 'active',
      discordWebhookUrl: 'https://discord.com/api/webhooks/123/xyz',
      currency: 'RUB',
      paymentGateways: [
        { id: 'telegram_stars', name: 'Telegram Stars', enabled: true },
        { id: 'cryptobot', name: 'CryptoBot', enabled: true }
      ],
      products: [
        { id: 'prod_1d', name: '1 Day (Test)', durationDays: 1, price: 150, maxDevices: 1, active: true },
        { id: 'prod_30d', name: '30 Days (Month)', durationDays: 30, price: 1200, maxDevices: 1, active: true }
      ]
    };

    const saved = sqlOps.saveShop(testUser.id, initialConfig);
    assert.ok(saved);
    assert.strictEqual(saved.name, 'Apex Legends Private Store');
    assert.strictEqual(saved.app_id, testApp.id);
    assert.strictEqual(saved.telegram_bot_username, 'apex_keys_bot');
    assert.strictEqual(saved.currency, 'RUB');

    // Retrieve via getShop
    const fetched = sqlOps.getShop(testUser.id);
    assert.ok(fetched);
    assert.strictEqual(fetched.id, saved.id);
    assert.strictEqual(fetched.user_id, testUser.id);
    assert.strictEqual(fetched.name, 'Apex Legends Private Store');

    // Check parsed JSON gateways & products
    const gateways = fetched.payment_gateways;
    assert.strictEqual(Array.isArray(gateways), true);
    assert.strictEqual(gateways.length, 2);
    assert.strictEqual(gateways[0].id, 'telegram_stars');

    const products = fetched.products;
    assert.strictEqual(Array.isArray(products), true);
    assert.strictEqual(products.length, 2);
    assert.strictEqual(products[1].price, 1200);

    // Retrieve via getShopByApp
    const byApp = sqlOps.getShopByApp(testApp.id);
    assert.ok(byApp);
    assert.strictEqual(byApp.id, saved.id);
  });

  it('3. updates existing shop without duplicating records', () => {
    const updated = sqlOps.saveShop(testUser.id, {
      name: 'Renamed Apex Store',
      telegramBotToken: '987654321:UpdatedToken',
      telegramBotUsername: 'apex_new_bot',
      currency: 'USD'
    });

    assert.strictEqual(updated.name, 'Renamed Apex Store');
    assert.strictEqual(updated.currency, 'USD');

    // Verify row count is still 1 for this user
    const row = db.prepare('SELECT COUNT(*) as cnt FROM shops WHERE user_id = ?').get(testUser.id);
    assert.strictEqual(row.cnt, 1);
  });

  it('4. creates valid license when a simulated bot purchase occurs', () => {
    const shop = sqlOps.getShop(testUser.id);
    assert.ok(shop);

    const products = shop.products;
    const chosenProduct = products[0];

    const expiryDays = chosenProduct.durationDays || 30;
    const expiresAt = new Date(Date.now() + expiryDays * 24 * 60 * 60 * 1000).toISOString();

    const res = sqlOps.createLicense({
      appId: testApp.id,
      userId: testUser.id,
      plan: 'standard',
      durationDays: expiryDays,
      maxDevices: chosenProduct.maxDevices || 1,
      notes: `Purchased via the Telegram bot @${shop.telegram_bot_username || 'bot'}`
    });

    assert.ok(res);
    assert.ok(res.license);
    assert.ok(res.license.key);
    assert.strictEqual(res.license.app_id, testApp.id);
    assert.strictEqual(res.license.max_devices, 1);
  });

  it('5. getShopById and updateShopBotStatus in db.js', () => {
    const shop = sqlOps.getShop(testUser.id);
    assert.ok(shop);

    const byId = sqlOps.getShopById(shop.id);
    assert.ok(byId);
    assert.strictEqual(byId.id, shop.id);
    assert.strictEqual(byId.name, shop.name);

    sqlOps.updateShopBotStatus(shop.id, 'running');
    const updated = sqlOps.getShopById(shop.id);
    assert.strictEqual(updated.telegram_bot_status, 'running');
  });

  it('6. calculateStarsPrice calculates proper star equivalents', () => {
    const shopBotManager = require('../shop-bot-manager.js');
    assert.strictEqual(shopBotManager.calculateStarsPrice(100, 'STARS'), 100);
    assert.strictEqual(shopBotManager.calculateStarsPrice(10, 'USD'), 500);
    assert.strictEqual(shopBotManager.calculateStarsPrice(150, 'RUB'), 100);
    assert.strictEqual(shopBotManager.calculateStarsPrice(0, 'RUB'), 1);
  });

  it('7. processShopUpdate handles instant checkout and Stars payment', async () => {
    const shopBotManager = require('../shop-bot-manager.js');
    const shop = sqlOps.getShop(testUser.id);
    assert.ok(shop);

    const origFetch = global.fetch;
    const telegramCalls = [];
    global.fetch = async (url, opts) => {
      telegramCalls.push({ url, opts: opts ? JSON.parse(opts.body || '{}') : {} });
      return {
        json: async () => ({ ok: true, result: { message_id: 999 } })
      };
    };

    try {
      // 7.1 /start command
      await shopBotManager.processShopUpdate(shop, {
        message: {
          chat: { id: 777123 },
          from: { id: 777123, username: 'buyer_tg' },
          text: '/start'
        }
      });

      const startCall = telegramCalls.find(c => c.url.includes('/sendMessage'));
      assert.ok(startCall);
      assert.strictEqual(startCall.opts.chat_id, 777123);
      assert.ok(startCall.opts.reply_markup?.inline_keyboard?.length > 0);

      // 7.2 Instant purchase callback
      await shopBotManager.processShopUpdate(shop, {
        callback_query: {
          id: 'cbq_test_1',
          data: 'pay_instant_prod_1d',
          from: { id: 777123, username: 'buyer_tg' },
          message: {
            message_id: 1001,
            chat: { id: 777123 }
          }
        }
      });

      // Verify a license was generated for this buyer in db
      const lic = db.prepare('SELECT * FROM licenses WHERE app_id = ? AND customer_name LIKE ?').get(shop.app_id, '%777123%');
      assert.ok(lic);
      assert.ok(lic.key);
      assert.strictEqual(lic.status, 'active');

      // 7.3 Successful Stars payment
      await shopBotManager.processShopUpdate(shop, {
        message: {
          chat: { id: 777123 },
          from: { id: 777123, username: 'buyer_tg' },
          successful_payment: {
            currency: 'XTR',
            total_amount: 100,
            invoice_payload: JSON.stringify({ productId: 'prod_1d' }),
            telegram_payment_charge_id: 'charge_test_999'
          }
        }
      });

      const starsLic = db.prepare("SELECT * FROM licenses WHERE app_id = ? AND notes LIKE '%charge_test_999%'").get(shop.app_id);
      assert.ok(starsLic);
      assert.ok(starsLic.key);

      // 7.4 /mykeys command
      await shopBotManager.processShopUpdate(shop, {
        message: {
          chat: { id: 777123 },
          from: { id: 777123, username: 'buyer_tg' },
          text: '/mykeys'
        }
      });

      const myKeysCall = telegramCalls.filter(c => c.url.includes('/sendMessage')).pop();
      assert.ok(myKeysCall);
      assert.ok(myKeysCall.opts.text.includes(lic.key));
    } finally {
      global.fetch = origFetch;
    }
  });
});

