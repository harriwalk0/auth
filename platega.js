/**
 * UnoAuth Enterprise Core - Platega.io Payment Gateway Integration
 * 
 * Official documentation: https://docs.platega.io/
 * - Base URL: https://app.platega.io
 * - Hosted payform: POST /v2/transaction/process
 * - Targeted method: POST /transaction/process (with paymentMethod)
 * - Webhook callbacks: POST /api/webhooks/platega (with X-MerchantId & X-Secret)
 * - Status check: GET /transaction/{id}
 */

const https = require('https');
const http = require('http');

/**
 * Method ID mapping per Platega specification:
 * 2  = SBP (QR code)
 * 3  = ERIP
 * 11 = Card acquiring (MIR, Visa, Mastercard)
 * 12 = International payment
 * 13 = Cryptocurrency
 * 14 = Sberpay
 */
const PLATEGA_METHOD_MAP = {
  'sbp': 2,
  'mir': 11,
  'visa_rub': 11,
  'mastercard': 11,
  'sberpay': 14,
  'visa_usd': 12,
  'visa_kzt': 12,
  'visa_uah': 12,
  'cryptobot': 13,
  'btc': 13,
  'ltc': 13,
  'eth': 13,
  'usdt_erc20': 13,
  'usdt_trc20': 13,
  'bch': 13,
  'dash': 13,
  'doge': 13,
  'ton': 13
};

/**
 * Resolves current Platega configuration from process.env or SQLite settings.
 * @param {object} [sqlOps] Optional sqlOps instance to query settings table
 * @returns {object} { merchantId, secret, apiUrl, enabled }
 */
function getPlategaConfig(sqlOps = null) {
  let dbSettings = {};
  if (sqlOps && typeof sqlOps.getSettings === 'function') {
    try {
      dbSettings = sqlOps.getSettings() || {};
    } catch (_) {
      dbSettings = {};
    }
  } else {
    try {
      const db = require('./db');
      if (db && db.sqlOps && typeof db.sqlOps.getSettings === 'function') {
        dbSettings = db.sqlOps.getSettings() || {};
      }
    } catch (_) {}
  }

  const merchantId = (process.env.PLATEGA_MERCHANT_ID || dbSettings.PLATEGA_MERCHANT_ID || '').trim();
  const secret = (process.env.PLATEGA_SECRET || dbSettings.PLATEGA_SECRET || '').trim();
  const apiUrl = (process.env.PLATEGA_API_URL || dbSettings.PLATEGA_API_URL || 'https://app.platega.io').trim().replace(/\/+$/, '');
  
  let enabled = true;
  if (process.env.PLATEGA_ENABLED !== undefined) {
    enabled = String(process.env.PLATEGA_ENABLED).toLowerCase() === 'true' || process.env.PLATEGA_ENABLED === '1';
  } else if (dbSettings.PLATEGA_ENABLED !== undefined) {
    enabled = Boolean(dbSettings.PLATEGA_ENABLED) && dbSettings.PLATEGA_ENABLED !== 'false';
  }

  return {
    merchantId,
    secret,
    apiUrl,
    enabled,
    isConfigured: Boolean(merchantId && secret)
  };
}

/**
 * Performs HTTPS/HTTP JSON request
 * @private
 */
function makeRequest(urlStr, options = {}, postData = null) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(urlStr);
    const transport = parsed.protocol === 'http:' ? http : https;

    const reqOptions = {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'http:' ? 80 : 443),
      path: parsed.pathname + parsed.search,
      method: options.method || 'GET',
      headers: {
        'Accept': 'application/json',
        'User-Agent': 'UnoAuth-Platega-Client/2.4',
        ...(options.headers || {})
      },
      timeout: options.timeout || 25000
    };

    if (postData) {
      if (!reqOptions.headers['Content-Type']) {
        reqOptions.headers['Content-Type'] = 'application/json';
      }
      reqOptions.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = transport.request(reqOptions, (res) => {
      let body = '';
      res.setEncoding('utf8');

      res.on('data', (chunk) => {
        body += chunk;
      });

      res.on('end', () => {
        let json = null;
        try {
          if (body && body.trim()) {
            json = JSON.parse(body);
          }
        } catch (_) {
          json = null;
        }

        if (res.statusCode >= 200 && res.statusCode < 300) {
          resolve({
            statusCode: res.statusCode,
            headers: res.headers,
            body: json || body
          });
        } else {
          const errMsg = (json && (json.message || json.error || json.title)) 
            ? (json.message || json.error || json.title) 
            : `Platega API responded with HTTP ${res.statusCode}: ${body.slice(0, 300)}`;
          const err = new Error(errMsg);
          err.statusCode = res.statusCode;
          err.responseBody = json || body;
          reject(err);
        }
      });
    });

    req.on('error', (err) => {
      reject(new Error(`Platega network error: ${err.message}`));
    });

    req.on('timeout', () => {
      req.destroy();
      reject(new Error('Platega request timed out after 25s'));
    });

    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

/**
 * Creates a transaction in Platega.io
 * @param {object} params
 * @param {number} params.amount Amount in rubles/currency
 * @param {string} [params.currency='RUB'] Currency code
 * @param {string} params.orderId Internal order ID (e.g. ord_abc123)
 * @param {string} [params.description] Transaction description
 * @param {string} params.returnUrl Success redirect URL
 * @param {string} params.failedUrl Failed redirect URL
 * @param {string} [params.paymentMethod] Payment method key (e.g. sbp, mir, cryptobot)
 * @param {object} [params.user] User object { id, username, name }
 * @param {string} [params.plan] Plan name
 * @param {number} [params.days] Subscription duration
 * @param {string} [params.clientIp] IP address of customer
 * @param {object} [params.sqlOps] Optional sqlOps instance for settings lookup
 * @returns {Promise<object>} Created transaction with URL
 */
async function createPlategaTransaction(params = {}) {
  const {
    amount,
    currency = 'RUB',
    orderId,
    description,
    returnUrl,
    failedUrl,
    paymentMethod,
    user = null,
    plan = 'Developer Pro',
    days = 30,
    clientIp = '127.0.0.1',
    sqlOps = null
  } = params;

  if (!amount || amount <= 0) {
    throw new Error('Invalid payment amount');
  }
  if (!orderId) {
    throw new Error('Order identifier not specified (orderId)');
  }
  if (!returnUrl || !failedUrl) {
    throw new Error('Return URLs not specified (returnUrl, failedUrl)');
  }

  const config = getPlategaConfig(sqlOps);
  if (!config.enabled) {
    throw new Error('Payment acceptance via Platega is disabled in the system settings');
  }
  if (!config.isConfigured) {
    const notConfiguredErr = new Error('Platega payment gateway is not configured: specify PLATEGA_MERCHANT_ID and PLATEGA_SECRET in the UnoAuth control panel settings or the .env file.');
    notConfiguredErr.code = 'PLATEGA_NOT_CONFIGURED';
    throw notConfiguredErr;
  }

  const plategaMethodId = paymentMethod ? PLATEGA_METHOD_MAP[paymentMethod.toLowerCase()] : undefined;

  const metadataUserId = String(user?.id || user?.username || `client-${orderId}`);
  const metadataUserName = String(user?.username || user?.name || 'UnoAuth client');

  const payloadData = JSON.stringify({
    orderId,
    userId: user?.id || null,
    username: user?.username || null,
    plan,
    days: Number(days) || 30
  });

  const requestBody = {
    paymentDetails: {
      amount: Number(amount),
      currency: String(currency).toUpperCase()
    },
    description: description || `UnoAuth: subscription ${plan} (${days} d.) for ${metadataUserName}`,
    return: returnUrl,
    failedUrl: failedUrl,
    orderId: String(orderId),
    payload: payloadData,
    metadata: {
      userId: metadataUserId,
      userName: metadataUserName,
      clientIp: clientIp || '127.0.0.1'
    }
  };

  let endpoint = `${config.apiUrl}/v2/transaction/process`;

  if (plategaMethodId) {
    requestBody.paymentMethod = plategaMethodId;
    endpoint = `${config.apiUrl}/transaction/process`;
  }

  const headers = {
    'X-MerchantId': config.merchantId,
    'X-Secret': config.secret,
    'Content-Type': 'application/json'
  };

  const response = await makeRequest(endpoint, { method: 'POST', headers }, JSON.stringify(requestBody));
  const data = response.body || {};

  const paymentUrl = data.url || data.redirect || null;
  const transactionId = data.transactionId || null;

  return {
    success: true,
    transactionId,
    url: paymentUrl,
    redirect: paymentUrl,
    status: data.status || 'PENDING',
    expiresIn: data.expiresIn || null,
    rate: data.rate || data.usdtRate || null,
    raw: data
  };
}

/**
 * Queries transaction status from Platega.io
 * @param {string} transactionId UUID of the transaction
 * @param {object} [sqlOps] Optional sqlOps
 * @returns {Promise<object>} Status data
 */
async function getPlategaTransaction(transactionId, sqlOps = null) {
  if (!transactionId) {
    throw new Error('transactionId not specified');
  }

  const config = getPlategaConfig(sqlOps);
  if (!config.isConfigured) {
    throw new Error('Platega not configured');
  }

  const endpoint = `${config.apiUrl}/transaction/${encodeURIComponent(transactionId)}`;
  const headers = {
    'X-MerchantId': config.merchantId,
    'X-Secret': config.secret
  };

  const response = await makeRequest(endpoint, { method: 'GET', headers });
  return response.body;
}

/**
 * Verifies that incoming webhook headers match Platega credentials
 * @param {object} headers Request headers (lowercase keys in Node.js)
 * @param {object} [sqlOps] Optional sqlOps
 * @returns {boolean} True if signature matches
 */
function verifyPlategaWebhook(headers = {}, sqlOps = null) {
  if (!headers || typeof headers !== 'object') {
    return false;
  }

  const config = getPlategaConfig(sqlOps);
  if (!config.isConfigured) {
    return false;
  }

  const incomingMerchantId = headers['x-merchantid'] || headers['x-merchant-id'] || '';
  const incomingSecret = headers['x-secret'] || '';

  if (!incomingMerchantId || !incomingSecret) {
    return false;
  }

  const merchantMatches = String(incomingMerchantId).trim().toLowerCase() === config.merchantId.toLowerCase();
  const secretMatches = String(incomingSecret).trim() === config.secret;

  return merchantMatches && secretMatches;
}

module.exports = {
  PLATEGA_METHOD_MAP,
  getPlategaConfig,
  createPlategaTransaction,
  getPlategaTransaction,
  verifyPlategaWebhook
};
