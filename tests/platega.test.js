'use strict';
/**
 * UnoAuth Enterprise - Platega.io Payment Integration Test Suite
 *
 * Tests:
 * 1. Platega Method Mapping & Configuration Resolver
 * 2. Webhook Signature & Header Verification (X-MerchantId, X-Secret)
 * 3. Database Order Management (createOrder, getOrder, updateOrderStatus)
 * 4. Plan Activation & Payment Recording Lifecycle (completeOrderAndActivatePlan)
 * 5. Mock Platega API Client (createPlategaTransaction, getPlategaTransaction)
 * 6. HTTP Server Checkout & Webhook Endpoints (/api/checkout, /api/webhooks/platega, /api/checkout/status)
 */

const { describe, it, before, after } = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');

const { db, sqlOps } = require('../db.js');
const {
  PLATEGA_METHOD_MAP,
  getPlategaConfig,
  verifyPlategaWebhook,
  createPlategaTransaction,
  getPlategaTransaction
} = require('../platega.js');

describe('Platega.io Gateway Unit & Integration Suite', () => {
  const testRunId = crypto.randomBytes(3).toString('hex');
  const testUsername = `platega_user_${testRunId}`;
  let testUser = null;

  before(() => {
    // Create dedicated test user
    testUser = sqlOps.createUser({
      name: 'Platega Tester',
      username: testUsername,
      password: 'StrongTestPassword123!',
      company: 'Test Labs LLC',
      plan: 'Starter Core'
    });
  });

  after(() => {
    // Clean up created test user and orders
    if (testUser?.id) {
      try {
        db.prepare('DELETE FROM orders WHERE user_id = ?').run(testUser.id);
        db.prepare('DELETE FROM payments WHERE user_id = ?').run(testUser.id);
        db.prepare('DELETE FROM users WHERE id = ?').run(testUser.id);
      } catch (_) {}
    }
  });

  // ---------------------------------------------------------------------------
  // 1. Method Mapping & Config
  // ---------------------------------------------------------------------------
  describe('1. Platega Method Mapping & Configuration', () => {
    it('maps primary payment methods to correct Platega numerical IDs', () => {
      assert.strictEqual(PLATEGA_METHOD_MAP.sbp, 2, 'СБП should be 2');
      assert.strictEqual(PLATEGA_METHOD_MAP.mir, 11, 'МИР should be 11');
      assert.strictEqual(PLATEGA_METHOD_MAP.sberpay, 14, 'SberPay should be 14');
      assert.strictEqual(PLATEGA_METHOD_MAP.cryptobot, 13, 'Crypto should be 13');
      assert.strictEqual(PLATEGA_METHOD_MAP.visa_usd, 12, 'International card should be 12');
    });

    it('resolves platega configuration with defaults', () => {
      const config = getPlategaConfig(sqlOps);
      assert.ok(typeof config === 'object');
      assert.ok('merchantId' in config);
      assert.ok('secret' in config);
      assert.ok('apiUrl' in config);
      assert.ok('enabled' in config);
      assert.strictEqual(config.apiUrl, process.env.PLATEGA_API_URL || 'https://app.platega.io');
    });

    it('identifies unconfigured state when credentials are missing', () => {
      const prevMerchant = process.env.PLATEGA_MERCHANT_ID;
      const prevSecret = process.env.PLATEGA_SECRET;
      delete process.env.PLATEGA_MERCHANT_ID;
      delete process.env.PLATEGA_SECRET;

      const mockSqlOps = {
        getSettings: () => ({ PLATEGA_MERCHANT_ID: '', PLATEGA_SECRET: '' })
      };
      const cfg = getPlategaConfig(mockSqlOps);
      assert.strictEqual(cfg.isConfigured, false);

      // Restore
      if (prevMerchant) process.env.PLATEGA_MERCHANT_ID = prevMerchant;
      if (prevSecret) process.env.PLATEGA_SECRET = prevSecret;
    });
  });

  // ---------------------------------------------------------------------------
  // 2. Webhook Header & Signature Verification
  // ---------------------------------------------------------------------------
  describe('2. Webhook Header & Signature Verification', () => {
    const mockSqlOps = {
      getSettings: () => ({
        PLATEGA_MERCHANT_ID: 'test-merchant-uuid-1234',
        PLATEGA_SECRET: 'test-secret-key-5678',
        PLATEGA_ENABLED: 'true'
      })
    };

    it('verifies valid webhook headers correctly', () => {
      const validHeaders = {
        'x-merchantid': 'test-merchant-uuid-1234',
        'x-secret': 'test-secret-key-5678'
      };
      assert.strictEqual(verifyPlategaWebhook(validHeaders, mockSqlOps), true);
    });

    it('verifies with mixed-case and dashed header names', () => {
      const validDashedHeaders = {
        'x-merchant-id': 'test-merchant-uuid-1234',
        'x-secret': 'test-secret-key-5678'
      };
      assert.strictEqual(verifyPlategaWebhook(validDashedHeaders, mockSqlOps), true);
    });

    it('rejects webhook when secret or merchant ID does not match', () => {
      const wrongSecret = {
        'x-merchantid': 'test-merchant-uuid-1234',
        'x-secret': 'wrong-secret'
      };
      assert.strictEqual(verifyPlategaWebhook(wrongSecret, mockSqlOps), false);

      const wrongMerchant = {
        'x-merchantid': 'wrong-merchant',
        'x-secret': 'test-secret-key-5678'
      };
      assert.strictEqual(verifyPlategaWebhook(wrongMerchant, mockSqlOps), false);
    });

    it('rejects webhook when headers are missing', () => {
      assert.strictEqual(verifyPlategaWebhook({}, mockSqlOps), false);
      assert.strictEqual(verifyPlategaWebhook(null, mockSqlOps), false);
    });
  });

  // ---------------------------------------------------------------------------
  // 3. Database Order Management
  // ---------------------------------------------------------------------------
  describe('3. Database Order Management (sqlOps)', () => {
    const orderId = `ord_test_${crypto.randomBytes(4).toString('hex')}`;
    const plategaTxId = `tx_${crypto.randomBytes(4).toString('hex')}`;

    it('creates an order in pending status', () => {
      const order = sqlOps.createOrder({
        id: orderId,
        userId: testUser.id,
        username: testUser.username,
        plan: 'Developer Pro',
        days: 30,
        amount: 1990,
        currency: 'RUB',
        paymentMethod: 'sbp',
        promoCode: null,
        plategaTransactionId: plategaTxId,
        plategaUrl: 'https://app.platega.io/pay/test'
      });

      assert.ok(order, 'Order must be created');
      assert.strictEqual(order.id, orderId);
      assert.strictEqual(order.status, 'pending');
      assert.strictEqual(order.amount, 1990);
      assert.strictEqual(order.platega_transaction_id, plategaTxId);
    });

    it('retrieves order by id and by Platega transaction ID', () => {
      const byId = sqlOps.getOrder(orderId);
      assert.ok(byId, 'Should fetch order by id');
      assert.strictEqual(byId.id, orderId);

      const byTx = sqlOps.getOrderByPlategaTx(plategaTxId);
      assert.ok(byTx, 'Should fetch order by Platega transaction id');
      assert.strictEqual(byTx.id, orderId);
    });

    it('updates order status to cancelled', () => {
      const updated = sqlOps.updateOrderStatus(orderId, 'cancelled');
      assert.strictEqual(updated.status, 'cancelled');

      const fetched = sqlOps.getOrder(orderId);
      assert.strictEqual(fetched.status, 'cancelled');
    });
  });

  // ---------------------------------------------------------------------------
  // 4. Plan Activation & Payment Recording
  // ---------------------------------------------------------------------------
  describe('4. Plan Activation & Payment Recording Lifecycle', () => {
    it('activates plan, marks order completed, records payment, and is idempotent', () => {
      const orderId = `ord_act_${crypto.randomBytes(4).toString('hex')}`;
      const plategaTxId = `tx_act_${crypto.randomBytes(4).toString('hex')}`;

      // Create new pending order for Enterprise Studio
      sqlOps.createOrder({
        id: orderId,
        userId: testUser.id,
        username: testUser.username,
        plan: 'Enterprise Studio',
        days: 30,
        amount: 6390,
        currency: 'RUB',
        paymentMethod: 'mir',
        plategaTransactionId: plategaTxId
      });

      // Complete order & activate plan
      const result = sqlOps.completeOrderAndActivatePlan({
        orderId,
        transactionId: plategaTxId,
        amount: 6390,
        currency: 'RUB',
        paymentMethod: 'mir',
        ip: '127.0.0.1'
      });

      assert.strictEqual(result.plan, 'Enterprise Studio');
      assert.strictEqual(result.order.status, 'completed');

      // Verify user's plan in DB was updated
      const updatedUser = sqlOps.getUserById(testUser.id);
      assert.strictEqual(updatedUser.plan, 'Enterprise Studio');

      // Verify payment entry was inserted
      const payments = sqlOps.getPayments();
      const userPayment = payments.find(p => p.order_id === orderId);
      assert.ok(userPayment, 'Payment row must exist for this order');
      assert.strictEqual(userPayment.amount, 6390);
      assert.strictEqual(userPayment.status, 'completed');

      // Idempotency check: calling again on completed order must not duplicate payment or throw
      const paymentsCountBefore = sqlOps.getPayments().length;
      const secondCall = sqlOps.completeOrderAndActivatePlan({
        orderId,
        transactionId: plategaTxId,
        amount: 6390
      });
      const paymentsCountAfter = sqlOps.getPayments().length;

      assert.strictEqual(secondCall.order.status, 'completed');
      assert.strictEqual(paymentsCountBefore, paymentsCountAfter, 'Payment count must not increase on duplicate confirmation');
    });
  });

  // ---------------------------------------------------------------------------
  // 5. Mock Platega API Client Tests
  // ---------------------------------------------------------------------------
  describe('5. Platega API Client (createPlategaTransaction & getPlategaTransaction)', () => {
    let mockPlategaServer = null;
    let mockPort = 0;

    before(async () => {
      // Create lightweight mock HTTP server simulating Platega.io responses
      mockPlategaServer = http.createServer((req, res) => {
        let reqBody = '';
        req.on('data', chunk => { reqBody += chunk; });
        req.on('end', () => {
          const authMerchant = req.headers['x-merchantid'];
          const authSecret = req.headers['x-secret'];

          if (authMerchant !== 'valid-merchant' || authSecret !== 'valid-secret') {
            res.writeHead(401, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Unauthorized credentials' }));
            return;
          }

          if (req.method === 'POST' && (req.url === '/v2/transaction/process' || req.url === '/transaction/process')) {
            const parsed = JSON.parse(reqBody || '{}');
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              status: 'PENDING',
              transactionId: 'mock_tx_999',
              url: `https://app.platega.io/pay/mock_tx_999`,
              expiresIn: 1800,
              receivedAmount: parsed.paymentDetails?.amount
            }));
            return;
          }

          if (req.method === 'GET' && req.url.startsWith('/transaction/')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({
              id: 'mock_tx_999',
              status: 'CONFIRMED',
              amount: 1990,
              currency: 'RUB'
            }));
            return;
          }

          res.writeHead(404, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Not found' }));
        });
      });

      await new Promise(resolve => {
        mockPlategaServer.listen(0, '127.0.0.1', () => {
          mockPort = mockPlategaServer.address().port;
          resolve();
        });
      });
    });

    after(() => {
      if (mockPlategaServer) {
        mockPlategaServer.close();
      }
    });

    it('creates a transaction using mock Platega server', async () => {
      const mockSqlOps = {
        getSettings: () => ({
          PLATEGA_MERCHANT_ID: 'valid-merchant',
          PLATEGA_SECRET: 'valid-secret',
          PLATEGA_API_URL: `http://127.0.0.1:${mockPort}`,
          PLATEGA_ENABLED: 'true'
        })
      };

      const tx = await createPlategaTransaction({
        amount: 1990,
        orderId: 'ord_mock_1',
        returnUrl: 'http://localhost/success',
        failedUrl: 'http://localhost/fail',
        user: { id: testUser.id, username: testUser.username },
        sqlOps: mockSqlOps
      });

      assert.strictEqual(tx.success, true);
      assert.strictEqual(tx.transactionId, 'mock_tx_999');
      assert.strictEqual(tx.status, 'PENDING');
      assert.ok(tx.url.includes('mock_tx_999'));
    });

    it('retrieves transaction details using getPlategaTransaction', async () => {
      const mockSqlOps = {
        getSettings: () => ({
          PLATEGA_MERCHANT_ID: 'valid-merchant',
          PLATEGA_SECRET: 'valid-secret',
          PLATEGA_API_URL: `http://127.0.0.1:${mockPort}`,
          PLATEGA_ENABLED: 'true'
        })
      };

      const details = await getPlategaTransaction('mock_tx_999', mockSqlOps);
      assert.strictEqual(details.status, 'CONFIRMED');
      assert.strictEqual(details.amount, 1990);
    });

    it('validates amount and required fields before sending request', async () => {
      await assert.rejects(async () => {
        await createPlategaTransaction({ amount: 0, orderId: 'ord_1', returnUrl: 'a', failedUrl: 'b' });
      }, /Некорректная сумма/);

      await assert.rejects(async () => {
        await createPlategaTransaction({ amount: 100, orderId: '', returnUrl: 'a', failedUrl: 'b' });
      }, /Не указан идентификатор заказа/);
    });
  });

  // ---------------------------------------------------------------------------
  // 6. HTTP Server Endpoints E2E
  // ---------------------------------------------------------------------------
  describe('6. HTTP Server Checkout & Webhook Endpoints', () => {
    let serverProc = null;
    const testHttpPort = 3028;

    function request(options, data = null) {
      return new Promise((resolve, reject) => {
        const req = http.request(options, res => {
          let body = '';
          res.on('data', chunk => { body += chunk; });
          res.on('end', () => {
            let json = null;
            try { json = JSON.parse(body); } catch (_) { json = body; }
            resolve({ statusCode: res.statusCode, headers: res.headers, body: json });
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

    before(async () => {
      // Set test credentials in database settings for server process
      sqlOps.updateSettings({
        PLATEGA_MERCHANT_ID: 'merchant-test-live',
        PLATEGA_SECRET: 'secret-test-live',
        PLATEGA_ENABLED: 'true'
      });

      serverProc = spawn(process.execPath, ['server.js'], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          PORT: String(testHttpPort),
          HOST: '127.0.0.1',
          PLATEGA_MERCHANT_ID: 'merchant-test-live',
          PLATEGA_SECRET: 'secret-test-live',
          PLATEGA_ENABLED: 'true'
        },
        stdio: ['ignore', 'pipe', 'pipe']
      });

      let ready = false;
      serverProc.stdout.on('data', d => {
        if (d.toString().includes('UnoAuth Enterprise')) ready = true;
      });

      for (let i = 0; i < 35; i++) {
        if (ready) break;
        await new Promise(r => setTimeout(r, 200));
      }
      assert.ok(ready, 'Server process should start successfully');
    });

    after(() => {
      if (serverProc) {
        try { serverProc.kill(); } catch (_) {}
      }
    });

    it('POST /api/webhooks/platega returns 401 when unauthorized', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: testHttpPort,
        path: '/api/webhooks/platega',
        method: 'POST',
        headers: {
          'x-merchantid': 'wrong',
          'x-secret': 'wrong'
        }
      }, { id: 'tx_fail', status: 'CONFIRMED' });

      assert.strictEqual(res.statusCode, 401);
      assert.strictEqual(res.body.success, false);
    });

    it('POST /api/webhooks/platega activates plan on CONFIRMED callback', async () => {
      const orderId = `ord_e2e_${crypto.randomBytes(4).toString('hex')}`;
      const txId = `tx_e2e_${crypto.randomBytes(4).toString('hex')}`;

      // Insert order for testUser
      sqlOps.createOrder({
        id: orderId,
        userId: testUser.id,
        username: testUser.username,
        plan: 'Developer Pro',
        days: 30,
        amount: 1990,
        currency: 'RUB',
        paymentMethod: 'sbp',
        plategaTransactionId: txId
      });

      const res = await request({
        hostname: '127.0.0.1',
        port: testHttpPort,
        path: '/api/webhooks/platega',
        method: 'POST',
        headers: {
          'x-merchantid': 'merchant-test-live',
          'x-secret': 'secret-test-live'
        }
      }, {
        id: txId,
        status: 'CONFIRMED',
        amount: 1990,
        currency: 'RUB',
        paymentMethod: 2,
        payload: JSON.stringify({ orderId, username: testUser.username, plan: 'Developer Pro' })
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);

      // Verify order is now completed in DB
      const updatedOrder = sqlOps.getOrder(orderId);
      assert.strictEqual(updatedOrder.status, 'completed');

      // Verify user's plan is updated
      const updatedUser = sqlOps.getUserById(testUser.id);
      assert.strictEqual(updatedUser.plan, 'Developer Pro');
    });

    it('GET /api/checkout/status/:orderId returns live order status', async () => {
      const orderId = `ord_stat_${crypto.randomBytes(4).toString('hex')}`;
      sqlOps.createOrder({
        id: orderId,
        userId: testUser.id,
        username: testUser.username,
        plan: 'Starter Core',
        days: 30,
        amount: 790,
        currency: 'RUB'
      });

      const res = await request({
        hostname: '127.0.0.1',
        port: testHttpPort,
        path: `/api/checkout/status/${orderId}`,
        method: 'GET'
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.success, true);
      assert.strictEqual(res.body.status, 'pending');
      assert.strictEqual(res.body.amount, 790);
    });
  });
});
