if (typeof process.loadEnvFile === 'function') {
  try {
    process.loadEnvFile();
  } catch (err) {
    if (err.code !== 'ENOENT') {
      console.warn('[Env] Warning loading .env file:', err.message);
    }
  }
}

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { sqlOps } = require('./db.js');
const { 
  generateMemeCaptcha, 
  getCaptchaImageBuffer, 
  verifyMemeCaptcha, 
  verifyRecaptcha, 
  getRecaptchaPublicConfig 
} = require('./captcha.js');
const { rateLimiter } = require('./rate-limiter.js');
const { handleWebhookRoutes } = require('./webhooks/webhook-routes.js');
const { sendDiscordNotification } = require('./discord-webhook.js');
const webhookQueue = require('./webhooks/webhook-queue.js');
webhookQueue.patchExistingFlows();
const { parseClientInfo, getClientIp, detectBrowser, detectOS, detectDevice, detectCountry } = require('./device-detector.js');
const { 
  sendLoginAttemptNotification, 
  sendPaymentSuccessNotification,
  startPolling, 
  stopPolling, 
  getBotStatus 
} = require('./telegram-bot.js');
const shopBotManager = require('./shop-bot-manager.js');
const {
  createPlategaTransaction,
  getPlategaTransaction,
  verifyPlategaWebhook,
  getPlategaConfig
} = require('./platega.js');
const {
  getServerPublicKey,
  getServerPrivateKey,
  encryptPayload,
  decryptPayload,
  deriveSessionKey,
  encryptWithSessionKey,
  decryptWithSessionKey,
  signData,
  verifySignature,
  checkReplay,
  createChallenge,
  getChallengeRecord,
  computeChallengeAnswer,
  verifyAndConsumeChallenge,
  verifyAndUnpackEnvelope,
  packSecureResponse,
  packSessionResponse
} = require('./lib/crypto/rsa-payload.js');

const PORT = parseInt(process.env.PORT, 10) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const PUBLIC_DIR = __dirname;

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.ogg': 'audio/ogg',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac'
};

const UPLOADS_DIR = path.join(__dirname, 'data', 'uploads');
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars');
const BANNERS_DIR = path.join(UPLOADS_DIR, 'banners');
const BACKGROUNDS_DIR = path.join(UPLOADS_DIR, 'backgrounds');
const MUSIC_DIR = path.join(UPLOADS_DIR, 'music');
if (!fs.existsSync(AVATARS_DIR)) fs.mkdirSync(AVATARS_DIR, { recursive: true });
if (!fs.existsSync(BANNERS_DIR)) fs.mkdirSync(BANNERS_DIR, { recursive: true });
if (!fs.existsSync(BACKGROUNDS_DIR)) fs.mkdirSync(BACKGROUNDS_DIR, { recursive: true });
if (!fs.existsSync(MUSIC_DIR)) fs.mkdirSync(MUSIC_DIR, { recursive: true });

function saveUploadedImage(userId, base64Data, subfolder = 'avatars') {
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Image file not provided or invalid format');
  }

  let b64 = base64Data;
  const commaIdx = base64Data.indexOf(',');
  if (base64Data.startsWith('data:') && commaIdx !== -1) {
    b64 = base64Data.slice(commaIdx + 1);
  }

  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length > 15 * 1024 * 1024) {
    throw new Error('Image size exceeds maximum allowed limit (15 MB)');
  }
  if (buffer.length < 8) {
    throw new Error('Invalid or empty image file');
  }

  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47;
  const isJpg = buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF;
  const isGif = buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46;
  const isWebp = buffer.slice(0, 4).toString() === 'RIFF' && buffer.slice(8, 12).toString() === 'WEBP';
  const isSvg = buffer.slice(0, 256).toString().toLowerCase().includes('<svg');

  let ext = 'png';
  if (isPng) ext = 'png';
  else if (isJpg) ext = 'jpg';
  else if (isGif) ext = 'gif';
  else if (isWebp) ext = 'webp';
  else if (isSvg) ext = 'svg';
  else {
    throw new Error('Unsupported image format. Allowed: PNG, JPG, WebP, GIF, SVG');
  }

  let targetDir = AVATARS_DIR;
  if (subfolder === 'banners') targetDir = BANNERS_DIR;
  else if (subfolder === 'backgrounds') targetDir = BACKGROUNDS_DIR;
  if (!fs.existsSync(targetDir)) {
    fs.mkdirSync(targetDir, { recursive: true });
  }

  try {
    const existingFiles = fs.readdirSync(targetDir);
    const prefix = `${userId}_`;
    for (const file of existingFiles) {
      if (file.startsWith(prefix)) {
        try { fs.unlinkSync(path.join(targetDir, file)); } catch (_) {}
      }
    }
  } catch (_) {}

  const filename = `${userId}_${Date.now()}.${ext}`;
  const filePath = path.join(targetDir, filename);
  fs.writeFileSync(filePath, buffer);

  return `/uploads/${subfolder}/${filename}`;
}

function saveUploadedAudio(userId, base64Data) {
  if (!base64Data || typeof base64Data !== 'string') {
    throw new Error('Audio file not provided or invalid format');
  }

  const match = base64Data.match(/^data:audio\/(mpeg|mp3|wav|x-wav|wave|ogg|aac|mp4|x-m4a|m4a|flac);base64,(.+)$/i);
  let ext = 'mp3';
  let b64 = base64Data;

  if (match) {
    let mime = match[1].toLowerCase();
    if (mime === 'wav' || mime === 'x-wav' || mime === 'wave') ext = 'wav';
    else if (mime === 'ogg') ext = 'ogg';
    else if (mime === 'm4a' || mime === 'x-m4a' || mime === 'mp4' || mime === 'aac') ext = 'm4a';
    else if (mime === 'flac') ext = 'flac';
    else ext = 'mp3';
    b64 = match[2];
  } else if (base64Data.startsWith('data:application/octet-stream;base64,')) {
    b64 = base64Data.replace(/^data:application\/octet-stream;base64,/, '');
  }

  const buffer = Buffer.from(b64, 'base64');
  if (buffer.length > 15 * 1024 * 1024) {
    throw new Error('Audio file size exceeds maximum allowed limit (15 MB)');
  }
  if (buffer.length < 32) {
    throw new Error('Invalid or too short audio file');
  }

  // Magic bytes checks
  const isId3 = buffer[0] === 0x49 && buffer[1] === 0x44 && buffer[2] === 0x33;
  const isMpegSync = buffer[0] === 0xFF && (buffer[1] & 0xE0) === 0xE0;
  const isWav = buffer.slice(0, 4).toString() === 'RIFF' && buffer.slice(8, 12).toString() === 'WAVE';
  const isOgg = buffer.slice(0, 4).toString() === 'OggS';
  const isFlac = buffer.slice(0, 4).toString() === 'fLaC';
  const isM4a = buffer.slice(4, 8).toString() === 'ftyp' || buffer.slice(4, 8).toString() === 'moov';

  if (!isId3 && !isMpegSync && !isWav && !isOgg && !isFlac && !isM4a) {
    throw new Error('Unsupported audio format. Supported: MP3, WAV, OGG, M4A, FLAC');
  }

  if (isWav) ext = 'wav';
  else if (isOgg) ext = 'ogg';
  else if (isFlac) ext = 'flac';
  else if (isM4a) ext = 'm4a';
  else ext = 'mp3';

  if (!fs.existsSync(MUSIC_DIR)) {
    fs.mkdirSync(MUSIC_DIR, { recursive: true });
  }

  try {
    const existingFiles = fs.readdirSync(MUSIC_DIR);
    const prefix = `${userId}_`;
    for (const file of existingFiles) {
      if (file.startsWith(prefix)) {
        try { fs.unlinkSync(path.join(MUSIC_DIR, file)); } catch (_) {}
      }
    }
  } catch (_) {}

  const filename = `${userId}_${Date.now()}.${ext}`;
  const filePath = path.join(MUSIC_DIR, filename);
  fs.writeFileSync(filePath, buffer);

  return `/uploads/music/${filename}`;
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', chunk => {
      raw += chunk;
      if (raw.length > 25 * 1024 * 1024) {
        reject(new Error('Request body too large (max 25MB)'));
      }
    });
    req.on('end', () => {
      if (!raw.trim()) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (err) {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, data) {
  if (statusCode >= 400) {
    sqlOps.incrementTelemetry('errors');
  }
  const payload = JSON.stringify(data);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Captcha-Token',
    'Cache-Control': 'no-store, no-cache, must-revalidate, proxy-revalidate'
  });
  res.end(payload);
}

function extractToken(req) {
  const authHeader = req.headers['authorization'] || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (authHeader.startsWith('Api-Key ') || authHeader.startsWith('ApiKey ')) {
    return authHeader.split(' ')[1].trim();
  }
  if (req.headers['x-api-key']) {
    return String(req.headers['x-api-key']).trim();
  }
  if (req.headers['x-auth-token']) {
    return String(req.headers['x-auth-token']).trim();
  }
  return null;
}

function getRequestAuth(req, clientIp = '127.0.0.1') {
  const token = extractToken(req);
  if (!token) return null;

  if (token.startsWith('uno_live_') || token.startsWith('uno_')) {
    const authRes = sqlOps.authenticateApiKey(token, clientIp);
    if (!authRes || authRes.error) {
      const failRl = rateLimiter.check(`apikey_fail:${clientIp}`, 30, 60);
      if (failRl.limited) {
        return {
          rateLimited: true,
          resetInSeconds: failRl.resetInSeconds,
          error: `Too many failed API key authentication attempts. Retry in ${failRl.resetInSeconds}s.`,
          code: 'RATE_LIMIT_EXCEEDED',
          authType: 'api_key'
        };
      }
      return {
        error: authRes ? authRes.error : 'Invalid API key',
        code: authRes ? authRes.code : 'INVALID_API_KEY',
        authType: 'api_key'
      };
    }

    const apiKey = authRes.apiKey;
    const rl = rateLimiter.check(`apikey:${apiKey.id}`, apiKey.rate_limit || 60, 60);
    if (rl.limited) {
      return {
        rateLimited: true,
        resetInSeconds: rl.resetInSeconds,
        error: `API key rate limit exceeded (${apiKey.rate_limit} req/min). Retry in ${rl.resetInSeconds}s.`,
        code: 'RATE_LIMIT_EXCEEDED',
        authType: 'api_key',
        apiKey
      };
    }

    return {
      ...authRes.user,
      authType: 'api_key',
      apiKey: authRes.apiKey,
      scopes: authRes.apiKey.scopes || []
    };
  }

  const user = sqlOps.getUserBySession(token);
  if (!user) return null;

  const reqUa = req.headers['user-agent'];
  if (reqUa && reqUa !== 'Unknown') {
    sqlOps.touchSession(token, clientIp, reqUa);
  } else {
    sqlOps.touchSession(token, clientIp);
  }

  return {
    ...user,
    authType: 'session',
    sessionToken: token,
    sessionId: user.sessionId || null,
    scopes: ['*']
  };
}

function getRequestUser(req) {
  const clientIp = getClientIp(req);
  const auth = getRequestAuth(req, clientIp);
  if (!auth || auth.error || auth.rateLimited) return null;
  return auth;
}

function hasScope(authContext, requiredScope) {
  if (!authContext) return false;
  if (authContext.authType === 'session') return true;
  if (!authContext.scopes || !Array.isArray(authContext.scopes)) return false;

  const scopes = authContext.scopes;
  if (scopes.includes('*')) return true;
  if (!requiredScope) return true;
  if (scopes.includes(requiredScope)) return true;

  const [resource] = requiredScope.split(':');
  if (resource && scopes.includes(`${resource}:*`)) return true;

  return false;
}

function requireAuth(req, res, requiredScope = null) {
  const clientIp = getClientIp(req);
  const auth = getRequestAuth(req, clientIp);

  if (!auth) {
    sendJson(res, 401, { error: 'Authorization required' });
    return null;
  }

  if (auth.rateLimited) {
    res.setHeader('Retry-After', String(auth.resetInSeconds));
    sendJson(res, 429, {
      error: auth.error,
      code: auth.code,
      retryAfter: auth.resetInSeconds
    });
    return null;
  }

  if (auth.error) {
    const status = auth.code === 'ACCOUNT_BANNED' ? 403 : 401;
    sendJson(res, status, {
      error: auth.error,
      code: auth.code
    });
    return null;
  }

  if (requiredScope && !hasScope(auth, requiredScope)) {
    sendJson(res, 403, {
      error: `Access denied: API key is missing required scope '${requiredScope}'`,
      code: 'INSUFFICIENT_SCOPE',
      requiredScope,
      grantedScopes: auth.scopes
    });
    return null;
  }

  return auth;
}

function requireAdmin(req, res, requiredScope = null) {
  const auth = requireAuth(req, res, requiredScope);
  if (!auth) return null;

  if (auth.role !== 'admin') {
    sendJson(res, 403, { error: 'Access denied. Administrator permissions required' });
    return null;
  }

  if (auth.authType === 'api_key') {
    const adminScopeNeeded = requiredScope || 'admin:*';
    if (!hasScope(auth, adminScopeNeeded) && !hasScope(auth, '*')) {
      sendJson(res, 403, {
        error: `Access denied: API key is missing required scope '${adminScopeNeeded}'`,
        code: 'INSUFFICIENT_SCOPE',
        requiredScope: adminScopeNeeded,
        grantedScopes: auth.scopes
      });
      return null;
    }
  }

  return auth;
}

function getPlanLimits(planName, role) {
  if (role === 'admin') {
    return {
      maxApplications: 999999,
      maxLicenses: 999999,
      features: {
        customers: true,
        devices: true,
        analytics: true,
        webhooks: true,
        releases: true,
        entitlements: true
      }
    };
  }

  const p = (planName || '').toLowerCase();

  if (p.includes('enterprise') || p.includes('ultra')) {
    return {
      maxApplications: 999999,
      maxLicenses: 999999,
      features: {
        customers: true,
        devices: true,
        analytics: true,
        webhooks: true,
        releases: true,
        entitlements: true
      }
    };
  }

  if (p.includes('pro') || p.includes('developer')) {
    return {
      maxApplications: 15,
      maxLicenses: 5000,
      features: {
        customers: true,
        devices: true,
        analytics: true,
        webhooks: true,
        releases: true,
        entitlements: true
      }
    };
  }

  if (p.includes('starter') || p.includes('basic')) {
    return {
      maxApplications: 3,
      maxLicenses: 200,
      features: {
        customers: true,
        devices: true,
        analytics: false,
        webhooks: false,
        releases: true,
        entitlements: true
      }
    };
  }

  // Limits for "No Subscription": 1 app, 20 keys
  return {
    maxApplications: 1,
    maxLicenses: 20,
    features: {
      customers: true,
      devices: true,
      analytics: false,
      webhooks: false,
      releases: true,
      entitlements: true
    }
  };
}

function isFreePlan(planName) {
  if (!planName || typeof planName !== 'string') return true;
  const p = planName.toLowerCase().trim();
  return p === 'free' || p === 'trial' || p.includes('starter') || p.includes('start') || p.includes('base') || p.includes('trial') || p.includes('free') || p.includes('no subscription');
}

function generateLicenseKey(plan = 'Developer Pro', prefix = '') {
  const segment = () => crypto.randomBytes(2).toString('hex').toUpperCase();
  let cleanPrefix = (prefix && String(prefix).trim()) ? String(prefix).trim().toUpperCase().replace(/[^A-Z0-9-]/g, '') : '';
  if (cleanPrefix && !cleanPrefix.endsWith('-')) cleanPrefix += '-';
  if (cleanPrefix) {
    return `${cleanPrefix}${segment()}-${segment()}-${segment()}`;
  }
  if (isFreePlan(plan)) {
    return `LARP-${segment()}-${segment()}-${segment()}`;
  }
  return `${segment()}-${segment()}-${segment()}-${segment()}`;
}

function getPublicBaseUrl(req) {
  const settings = sqlOps.getSettings ? sqlOps.getSettings() : {};
  if (settings.UNAUTH_PUBLIC_URL && typeof settings.UNAUTH_PUBLIC_URL === 'string' && settings.UNAUTH_PUBLIC_URL.startsWith('http')) {
    return settings.UNAUTH_PUBLIC_URL.replace(/\/+$/, '');
  }
  if (process.env.UNAUTH_PUBLIC_URL && process.env.UNAUTH_PUBLIC_URL.startsWith('http')) {
    return process.env.UNAUTH_PUBLIC_URL.replace(/\/+$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || (req.socket.encrypted ? 'https' : 'http');
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function sanitizeSettingsForUser(settings) {
  if (!settings || typeof settings !== 'object') return {};
  const sanitized = {};
  const SENSITIVE_KEY_PATTERNS = [
    /secret/i,
    /token/i,
    /pepper/i,
    /password/i,
    /key/i,
    /kid/i,
    /private/i
  ];
  const ALLOWED_KEYS = new Set([
    'RECAPTCHA_SITE_KEY',
    'UNAUTH_PUBLIC_URL',
    'UNAUTH_HOST',
    'UNAUTH_PORT',
    'UNAUTH_PRODUCT_NAME',
    'UNAUTH_PRODUCT_ID',
    'UNAUTH_PLAN_7D_STARS',
    'UNAUTH_PLAN_30D_STARS',
    'UNAUTH_PLAN_LIFETIME_STARS',
    'UNAUTH_TRIAL_APP_LIMIT',
    'UNAUTH_PRO_APP_LIMIT',
    'UNAUTH_LIFETIME_APP_LIMIT',
    'UNAUTH_MAX_KEYS_PER_APP',
    'CAPTCHA_ENABLED',
    'RECAPTCHA_ENABLED',
    'PLATEGA_ENABLED',
    'heartbeat_interval',
    'max_offline_hours',
    'rate_limit_per_min',
    'enforce_tpm',
    'anti_debug',
    'anti_vm',
    'sharing_guard_enabled',
    'auto_freeze_sharing',
    'anti_spoof_enforce',
    'auto_ban_spoofing',
    'payload_streaming',
    'THEME_HALLOWEEN_ENABLED',
    'HALLOWEEN_FLYING_BATS',
    'HALLOWEEN_JACK_LANTERN',
    'HALLOWEEN_SPOOKY_GLOW'
  ]);

  const EXPLICIT_SECRETS = new Set([
    'UNAUTH_PEPPER',
    'UNAUTH_PEPPER_PREVIOUS',
    'UNAUTH_ADMIN_API_TOKEN',
    'PLATEGA_SECRET',
    'UNAUTH_RESEND_API_KEY',
    'RECAPTCHA_SECRET_KEY',
    'UNAUTH_TELEGRAM_BOT_TOKEN'
  ]);

  for (const [k, v] of Object.entries(settings)) {
    if (EXPLICIT_SECRETS.has(k)) continue;
    const isExplicitlyAllowed = ALLOWED_KEYS.has(k);
    const matchesSensitive = SENSITIVE_KEY_PATTERNS.some(re => re.test(k));
    if (isExplicitlyAllowed || !matchesSensitive) {
      sanitized[k] = v;
    }
  }
  return sanitized;
}

const server = http.createServer(async (req, res) => {
  const host = req.headers.host || `localhost:${PORT}`;
  const parsedUrl = new URL(req.url, `http://${host}`);
  const pathname = parsedUrl.pathname;
  const query = Object.fromEntries(parsedUrl.searchParams.entries());
  const method = req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Captcha-Token'
    });
    return res.end();
  }

  if (pathname.startsWith('/api/')) {
    sqlOps.incrementTelemetry('api_requests');
  }

  try {

    // Public Configuration Endpoint
    if (method === 'GET' && (pathname === '/api/public/config' || pathname === '/api/config/public' || pathname === '/api/auth/config')) {
      const recaptchaConfig = getRecaptchaPublicConfig();
      const currentSettings = sqlOps.getSettings ? sqlOps.getSettings() : {};
      const halloweenActive = currentSettings.THEME_HALLOWEEN_ENABLED === 'true' || currentSettings.THEME_HALLOWEEN_ENABLED === true || currentSettings.THEME_HALLOWEEN_ENABLED === '1' || currentSettings.THEME_HALLOWEEN_ENABLED === 1;
      return sendJson(res, 200, {
        success: true,
        captcha: {
          type: 'meme',
          enabled: true,
          provider: 'unoshield_meme'
        },
        recaptcha: recaptchaConfig,
        theme: {
          halloween: !!halloweenActive,
          bats: currentSettings.HALLOWEEN_FLYING_BATS !== 'false' && currentSettings.HALLOWEEN_FLYING_BATS !== false,
          pumpkins: currentSettings.HALLOWEEN_JACK_LANTERN !== 'false' && currentSettings.HALLOWEEN_JACK_LANTERN !== false,
          glow: currentSettings.HALLOWEEN_SPOOKY_GLOW !== 'false' && currentSettings.HALLOWEEN_SPOOKY_GLOW !== false
        },
        app: {
          name: 'UnoAuth Enterprise',
          version: '2.4.0'
        }
      });
    }

    // Public Theme Status Endpoint
    if (method === 'GET' && (pathname === '/api/public/theme' || pathname === '/api/theme')) {
      const currentSettings = sqlOps.getSettings ? sqlOps.getSettings() : {};
      const halloweenActive = currentSettings.THEME_HALLOWEEN_ENABLED === 'true' || currentSettings.THEME_HALLOWEEN_ENABLED === true || currentSettings.THEME_HALLOWEEN_ENABLED === '1' || currentSettings.THEME_HALLOWEEN_ENABLED === 1;
      return sendJson(res, 200, {
        success: true,
        halloween: !!halloweenActive,
        bats: currentSettings.HALLOWEEN_FLYING_BATS !== 'false' && currentSettings.HALLOWEEN_FLYING_BATS !== false,
        pumpkins: currentSettings.HALLOWEEN_JACK_LANTERN !== 'false' && currentSettings.HALLOWEEN_JACK_LANTERN !== false,
        glow: currentSettings.HALLOWEEN_SPOOKY_GLOW !== 'false' && currentSettings.HALLOWEEN_SPOOKY_GLOW !== false
      });
    }

    // Meme Captcha Challenge Generator
    if (method === 'GET' && (pathname === '/api/auth/captcha' || pathname === '/api/captcha')) {
      const clientIp = getClientIp(req);
      const challenge = generateMemeCaptcha(clientIp);
      return sendJson(res, 200, challenge);
    }

    // Meme Captcha Image Serving
    if (method === 'GET' && (pathname === '/api/auth/captcha/image' || pathname === '/api/captcha/image')) {
      const id = query.id;
      const idx = parseInt(query.idx, 10);
      if (!id || isNaN(idx)) {
        res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Invalid captcha image request');
      }
      const buf = getCaptchaImageBuffer(id, idx);
      if (!buf) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('Captcha image not found or expired');
      }
      res.writeHead(200, {
        'Content-Type': 'image/jpeg',
        'Content-Length': buf.length,
        'Cache-Control': 'no-store, no-cache, must-revalidate'
      });
      return res.end(buf);
    }

    // Webhook API routes (SSRF protected, owner scoped, strictly authorized)
    const handledWebhook = await handleWebhookRoutes({
      req,
      res,
      method,
      pathname,
      query,
      parseBody,
      sendJson,
      requireAuth,
      requireAdmin,
      getPlanLimits,
    });
    if (handledWebhook) return;

    if (method === 'POST' && pathname === '/api/auth/register') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const rl = rateLimiter.check('register:' + clientIp, 15, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many registration attempts. Please wait ${rl.resetInSeconds}s.` });
      }

      const body = await parseBody(req);
      const username = (body.username || body.name || '').trim();
      if (!username || !body.password) {
        return sendJson(res, 400, { error: 'Username and password are required for registration' });
      }
      if (body.password.length < 6) {
        return sendJson(res, 400, { error: 'Password must be at least 6 characters' });
      }

      // Verify Meme Captcha (or fallback token)
      const captchaId = body.captchaId || body.captchaToken?.split(':')[0] || req.headers['x-captcha-id'];
      const captchaAnswer = body.captchaAnswer !== undefined ? body.captchaAnswer : (body.selectedOption !== undefined ? body.selectedOption : body.captchaToken?.split(':')[1]);
      
      let captchaResult;
      if (captchaId && captchaAnswer !== undefined) {
        if (body.sliders !== undefined) {
          const sliders = Array.isArray(body.sliders) ? body.sliders : [];
          const completedSliders = sliders.filter(v => Number(v) >= 90).length;
          if (completedSliders < 3) {
            return sendJson(res, 400, {
              success: false,
              error: 'Slide all 3 sliders to the right to verify',
              errorCode: 'sliders_incomplete'
            });
          }
        }
        captchaResult = verifyMemeCaptcha(captchaId, captchaAnswer, req);
      } else {
        const fallbackToken = body.captchaToken || body.recaptchaToken || body['g-recaptcha-response'] || req.headers['x-captcha-token'];
        captchaResult = await verifyRecaptcha(fallbackToken, req);
      }

      if (!captchaResult.success) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: username || 'Anonymous',
          actorRole: null,
          action: 'auth.register.failure',
          targetType: 'user',
          targetId: username || 'unknown',
          details: `Registration failed: captcha error (${captchaResult.error || captchaResult.errorCode})`,
          ip: clientIp,
          userAgent,
          metadata: { reason: 'captcha_failed', errorCode: captchaResult.errorCode }
        });
        return sendJson(res, 400, { success: false, error: captchaResult.error, errorCode: captchaResult.errorCode });
      }

      try {
        const user = sqlOps.createUser({
          name: body.name || username,
          username: username,
          password: body.password,
          company: body.company || '',
          plan: 'No Subscription'
        });

        const token = sqlOps.createSession(user.id, 7, clientIp, userAgent);

        sqlOps.addAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'account.registered',
          targetType: 'user',
          targetId: user.id,
          details: `Developer account registered (${user.username}) [Captcha OK]`,
          ip: clientIp,
          userAgent,
          metadata: { username: user.username, plan: user.plan }
        });

        sqlOps.addAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'auth.session.created',
          targetType: 'session',
          targetId: user.id,
          details: `Session created for user ${user.username}`,
          ip: clientIp,
          userAgent
        });

        return sendJson(res, 201, { success: true, user, token });
      } catch (err) {
        return sendJson(res, 409, { error: err.message });
      }
    }

    if (method === 'GET' && (pathname === '/login' || pathname === '/signin')) {
      res.writeHead(302, { 'Location': '/index.html?auth=login' });
      return res.end();
    }

    if (method === 'POST' && (pathname === '/api/auth/login' || pathname === '/api/login' || pathname === '/login')) {
      const clientIp = getClientIp(req);
      const clientInfo = parseClientInfo(req);
      const userAgent = clientInfo.userAgent;
      const rl = rateLimiter.check('login:' + clientIp, 20, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many login attempts. Please wait ${rl.resetInSeconds}s.` });
      }

      const body = await parseBody(req);
      const identifier = (body.username || body.login || body.name || '').trim();
      if (!identifier || !body.password) {
        return sendJson(res, 400, { error: 'Enter username and password' });
      }

      // Verify Meme Captcha (or fallback token)
      const isCliClient = (req.headers['user-agent'] || '').startsWith('UnoAuth-CLI') || req.headers['x-client-type'] === 'cli';
      const captchaId = body.captchaId || body.captchaToken?.split(':')[0] || req.headers['x-captcha-id'];
      const captchaAnswer = body.captchaAnswer !== undefined ? body.captchaAnswer : (body.selectedOption !== undefined ? body.selectedOption : body.captchaToken?.split(':')[1]);

      let captchaResult;
      if (isCliClient) {
        captchaResult = { success: true };
      } else if (captchaId && captchaAnswer !== undefined) {
        if (body.sliders !== undefined) {
          const sliders = Array.isArray(body.sliders) ? body.sliders : [];
          const completedSliders = sliders.filter(v => Number(v) >= 90).length;
          if (completedSliders < 3) {
            return sendJson(res, 400, {
              success: false,
              error: 'Slide all 3 sliders to the right to verify',
              errorCode: 'sliders_incomplete'
            });
          }
        }
        captchaResult = verifyMemeCaptcha(captchaId, captchaAnswer, req);
      } else {
        const fallbackToken = body.captchaToken || body.recaptchaToken || body['g-recaptcha-response'] || req.headers['x-captcha-token'];
        captchaResult = await verifyRecaptcha(fallbackToken, req);
      }

      if (!captchaResult.success) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: identifier || 'Anonymous',
          actorRole: null,
          action: 'auth.login.failure',
          targetType: 'user',
          targetId: identifier || 'unknown',
          details: `Login failed: captcha error (${captchaResult.error || captchaResult.errorCode})`,
          ip: clientIp,
          userAgent,
          metadata: { reason: 'captcha_failed', identifier, errorCode: captchaResult.errorCode }
        });
        return sendJson(res, 400, { success: false, error: captchaResult.error, errorCode: captchaResult.errorCode });
      }

      const user = sqlOps.authenticateUser(identifier, body.password);
      if (!user) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: identifier || 'Anonymous',
          actorRole: null,
          action: 'auth.login.failure',
          targetType: 'user',
          targetId: identifier || 'unknown',
          details: `Failed login attempt for "${identifier}": invalid username or password`,
          ip: clientIp,
          userAgent,
          metadata: { reason: 'invalid_credentials', identifier }
        });
        return sendJson(res, 401, { error: 'Invalid username or password' });
      }

      const remember = body.remember !== false;

      // 2FA check: If Telegram 2FA is enabled and telegram_id is set
      if (user.telegram_2fa_enabled === 1 && user.telegram_id) {
        const attempt = sqlOps.createLoginAttempt({
          userId: user.id,
          ip: clientIp,
          userAgent,
          browser: clientInfo.browser,
          os: clientInfo.os,
          device: clientInfo.device,
          location: clientInfo.location,
          ttlMinutes: 3
        });

        // Send Telegram notification with interactive buttons
        try {
          await sendLoginAttemptNotification(attempt, user);
        } catch (tgErr) {
          console.error('[2FA] Failed to send Telegram notification:', tgErr.message);
        }

        sqlOps.addAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'auth.2fa.requested',
          targetType: 'login_attempt',
          targetId: attempt.id,
          details: `Telegram login confirmation requested for ${user.username}`,
          ip: clientIp,
          userAgent,
          metadata: { attemptId: attempt.id, remember }
        });

        return sendJson(res, 200, {
          success: true,
          requires2fa: true,
          attemptId: attempt.id,
          expiresAt: attempt.expires_at,
          remember
        });
      }

      // If 2FA not enabled, proceed with standard session issuance
      const sessionDays = remember ? 30 : 1;
      const token = sqlOps.createSession(user.id, sessionDays, clientIp, userAgent);

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.login.success',
        targetType: 'user',
        targetId: user.id,
        details: `Successful login to LarpAuth Studio (${user.username}) [Remember: ${remember ? '30 days' : '1 session'}]`,
        ip: clientIp,
        userAgent,
        metadata: { remember, sessionDays }
      });

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.session.created',
        targetType: 'session',
        targetId: user.id,
        details: `Web session created (${sessionDays}d) for ${user.username}`,
        ip: clientIp,
        userAgent,
        metadata: { sessionDays }
      });

      return sendJson(res, 200, { success: true, user, token, remember });
    }

    if (method === 'GET' && pathname === '/api/auth/login/status') {
      const clientIp = getClientIp(req);
      const rl = rateLimiter.check('login_status:' + clientIp, 60, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many requests. Please wait ${rl.resetInSeconds}s.` });
      }

      const attemptId = (query.attemptId || query.token || '').trim();
      if (!attemptId) {
        return sendJson(res, 400, { error: 'Parameter attemptId is required' });
      }

      const attempt = sqlOps.getLoginAttempt(attemptId);
      if (!attempt) {
        return sendJson(res, 404, { error: 'Login attempt not found or expired' });
      }

      return sendJson(res, 200, {
        success: true,
        status: attempt.status,
        expiresAt: attempt.expires_at
      });
    }

    if (method === 'POST' && pathname === '/api/auth/login/complete') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const rl = rateLimiter.check('login_complete:' + clientIp, 30, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many requests. Please wait ${rl.resetInSeconds}s.` });
      }

      const body = await parseBody(req);
      const attemptId = (body.attemptId || body.token || '').trim();
      if (!attemptId) {
        return sendJson(res, 400, { error: 'Parameter attemptId is required' });
      }

      const attempt = sqlOps.getLoginAttempt(attemptId);
      if (!attempt) {
        return sendJson(res, 404, { error: 'Login attempt not found or expired' });
      }

      if (attempt.status === 'pending') {
        return sendJson(res, 400, { error: 'Waiting for Telegram login confirmation', status: 'pending' });
      }
      if (attempt.status === 'rejected') {
        return sendJson(res, 403, { error: 'Login was rejected in Telegram', status: 'rejected' });
      }
      if (attempt.status === 'expired') {
        return sendJson(res, 410, { error: 'Confirmation request expired', status: 'expired' });
      }
      if (attempt.status === 'consumed') {
        return sendJson(res, 409, { error: 'Login attempt already consumed', status: 'consumed' });
      }

      // CAS transition: approved -> consumed
      const consumed = sqlOps.consumeLoginAttempt(attemptId);
      if (!consumed) {
        return sendJson(res, 409, { error: 'Login attempt cannot be completed again' });
      }

      const user = sqlOps.getUserById(attempt.user_id);
      if (!user) {
        return sendJson(res, 404, { error: 'User not found' });
      }

      const remember = body.remember !== false;
      const sessionDays = remember ? 30 : 1;
      const token = sqlOps.createSession(user.id, sessionDays, clientIp, userAgent);

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.login.success',
        targetType: 'user',
        targetId: user.id,
        details: `Successful login with Telegram 2FA (${user.username}) [Remember: ${remember ? '30 days' : '1 session'}]`,
        ip: clientIp,
        userAgent,
        metadata: { remember, sessionDays, '2fa': true }
      });

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.session.created',
        targetType: 'session',
        targetId: user.id,
        details: `Web session created (${sessionDays}d) with Telegram 2FA for ${user.username}`,
        ip: clientIp,
        userAgent,
        metadata: { sessionDays, '2fa': true }
      });

      return sendJson(res, 200, { success: true, user, token, remember });
    }

    if (method === 'POST' && pathname === '/api/auth/login/verify-code') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const rl = rateLimiter.check('login_verify_code:' + clientIp, 15, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many code attempts. Please wait ${rl.resetInSeconds}s.` });
      }

      const body = await parseBody(req);
      const attemptId = (body.attemptId || body.token || '').trim();
      const code = (body.code || '').toString().trim();

      if (!attemptId) {
        return sendJson(res, 400, { error: 'Parameter attemptId is required' });
      }
      if (!code || code.length !== 6 || !/^\d{6}$/.test(code)) {
        return sendJson(res, 400, { error: 'Enter a valid 6-digit numeric code' });
      }

      const attempt = sqlOps.getLoginAttempt(attemptId);
      if (!attempt) {
        return sendJson(res, 404, { error: 'Login attempt not found or expired' });
      }

      if (attempt.status === 'rejected') {
        return sendJson(res, 403, { error: 'Login was rejected in Telegram', status: 'rejected' });
      }
      if (attempt.status === 'expired') {
        return sendJson(res, 410, { error: 'Confirmation request expired', status: 'expired' });
      }
      if (attempt.status === 'consumed') {
        return sendJson(res, 409, { error: 'Login attempt already consumed', status: 'consumed' });
      }

      const isCodeValid = sqlOps.verifyLoginAttemptCode(attemptId, code);
      if (!isCodeValid) {
        sqlOps.addAuditLog({
          actorId: attempt.user_id,
          actorName: 'User',
          actorRole: 'user',
          action: 'auth.2fa.code_failed',
          targetType: 'login_attempt',
          targetId: attemptId,
          details: `Invalid 6-digit 2FA code from IP ${clientIp}`,
          ip: clientIp,
          userAgent,
          metadata: { attemptId }
        });
        return sendJson(res, 400, { error: 'Invalid verification code' });
      }

      // Code matched! CAS consume: approved -> consumed
      const consumed = sqlOps.consumeLoginAttempt(attemptId);
      if (!consumed) {
        return sendJson(res, 409, { error: 'Login attempt cannot be completed again' });
      }

      const user = sqlOps.getUserById(attempt.user_id);
      if (!user) {
        return sendJson(res, 404, { error: 'User not found' });
      }

      const remember = body.remember !== false;
      const sessionDays = remember ? 30 : 1;
      const token = sqlOps.createSession(user.id, sessionDays, clientIp, userAgent);

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.login.success',
        targetType: 'user',
        targetId: user.id,
        details: `Successful login via Telegram 6-digit code (${user.username}) [Remember: ${remember ? '30 days' : '1 session'}]`,
        ip: clientIp,
        userAgent,
        metadata: { remember, sessionDays, '2fa': true, method: 'code' }
      });

      return sendJson(res, 200, { success: true, user, token, remember });
    }

    if (method === 'GET' && pathname === '/api/auth/magic') {
      const token = (query.token || '').trim();
      if (!token) {
        return sendJson(res, 400, { error: 'Parameter token is required' });
      }

      const user = sqlOps.getUserBySession(token);
      if (!user) {
        res.writeHead(401, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Link Expired — LarpAuth</title>
  <style>
    body { background: #060609; color: #f5f5f7; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; padding: 20px; box-sizing: border-box; }
    .card { max-width: 440px; width: 100%; padding: 36px 28px; background: rgba(255,255,255,0.03); border: 1px solid rgba(255,255,255,0.1); border-radius: 24px; text-align: center; box-shadow: 0 20px 40px rgba(0,0,0,0.6); backdrop-filter: blur(20px); }
    .icon { width: 56px; height: 56px; margin: 0 auto 20px; border-radius: 18px; background: rgba(255,69,58,0.15); border: 1px solid rgba(255,69,58,0.3); display: flex; align-items: center; justify-content: center; color: #ff453a; font-size: 26px; font-weight: bold; }
    h2 { font-size: 20px; margin: 0 0 10px; font-weight: 700; color: #fff; letter-spacing: -0.02em; }
    p { color: #86868b; font-size: 13px; line-height: 1.6; margin: 0 0 28px; }
    .btn { display: inline-block; width: 100%; padding: 14px 20px; border-radius: 14px; background: #0090ff; color: #fff; text-decoration: none; font-size: 13px; font-weight: 600; box-sizing: border-box; transition: background 0.2s; }
    .btn:hover { background: #0077d6; }
  </style>
</head>
<body>
  <div class="card">
    <div class="icon">✕</div>
    <h2>Link Invalid</h2>
    <p>This login link has expired or the session was terminated.<br>Send <b>/login</b> in the Telegram bot to issue a new link.</p>
    <a href="/index.html" class="btn">Back to Home</a>
  </div>
</body>
</html>`);
      }

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';

      sqlOps.touchSession(token, clientIp, userAgent);

      sqlOps.addAuditLog({
        targetType: 'user',
        targetId: user.id,
        action: 'user.magic_login',
        actorId: user.id,
        actorName: user.name || user.username,
        actorRole: user.role,
        details: `Successful login to LarpAuth Studio via magic link from IP ${clientIp}`,
        ip: clientIp,
        userAgent
      });

      const safeUser = JSON.stringify({
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        plan: user.plan,
        company: user.company
      });

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Signing in... — LarpAuth Studio</title>
  <style>
    body { background: #060609; color: #f5f5f7; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .spinner { width: 40px; height: 40px; border: 3px solid rgba(0,144,255,0.2); border-top-color: #0090ff; border-radius: 50%; animation: spin 0.8s linear infinite; margin: 0 auto 16px; }
    @keyframes spin { to { transform: rotate(360deg); } }
    p { color: #86868b; font-size: 14px; margin: 0; }
  </style>
  <script>
    try {
      localStorage.setItem('unoauth_token', ${JSON.stringify(token)});
      localStorage.setItem('unoauth_user', ${JSON.stringify(safeUser)});
      window.location.replace('/dashboard.html');
    } catch (e) {
      window.location.replace('/dashboard.html?token=' + encodeURIComponent(${JSON.stringify(token)}));
    }
  </script>
</head>
<body>
  <div style="text-align: center;">
    <div class="spinner"></div>
    <p>Signing in to LarpAuth Studio...</p>
  </div>
</body>
</html>`);
    }

    if (method === 'POST' && pathname === '/api/auth/telegram/bind-init') {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;

      const tokenRecord = sqlOps.createTelegramBindingToken(currentUser.id, 5);
      const settings = sqlOps.getSettings();
      const botUsername = settings.UNAUTH_TELEGRAM_BOT_USERNAME || 'UnoAUTHOffisial_bot';
      const botUrl = `https://t.me/${botUsername}`;

      return sendJson(res, 200, {
        success: true,
        codeWord: tokenRecord.code_word,
        token: tokenRecord.token,
        botUsername,
        botUrl,
        expiresAt: tokenRecord.expires_at
      });
    }

    if (method === 'GET' && pathname === '/api/auth/telegram/bind-status') {
      const currentUser = requireAuth(req, res, 'users:read');
      if (!currentUser) return;

      const token = (query.token || '').trim();
      if (!token) {
        return sendJson(res, 400, { error: 'Parameter token is required' });
      }

      const tokenRecord = sqlOps.getTelegramBindingToken(token);
      if (!tokenRecord || tokenRecord.user_id !== currentUser.id) {
        return sendJson(res, 404, { error: 'Link token not found' });
      }

      const user = sqlOps.getUserById(currentUser.id);
      return sendJson(res, 200, {
        success: true,
        status: tokenRecord.status,
        expiresAt: tokenRecord.expires_at,
        isBound: !!user.telegram_id,
        telegramUsername: user.telegram_username
      });
    }

    if (method === 'POST' && pathname === '/api/auth/telegram/unbind') {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const body = await parseBody(req);
      const currentPassword = (body.currentPassword || body.password || '').trim();

      if (!currentPassword) {
        return sendJson(res, 400, { error: 'Confirm your current password to unlink Telegram' });
      }

      const isValid = sqlOps.verifyUserPassword(currentUser.id, currentPassword);
      if (!isValid) {
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'auth.telegram.unbind_failed',
          targetType: 'user',
          targetId: currentUser.id,
          details: `Failed Telegram unlink attempt: invalid password`,
          ip: clientIp,
          userAgent
        });
        return sendJson(res, 401, { error: 'Incorrect current password' });
      }

      sqlOps.unbindTelegram(currentUser.id);

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'user.telegram_unbound',
        targetType: 'user',
        targetId: currentUser.id,
        details: `Telegram account unlinked, 2FA disabled`,
        ip: clientIp,
        userAgent
      });

      return sendJson(res, 200, {
        success: true,
        message: 'Telegram unlinked successfully, 2FA disabled'
      });
    }

    if (method === 'GET' && pathname === '/api/auth/security/status') {
      const currentUser = requireAuth(req, res, 'users:read');
      if (!currentUser) return;

      const user = sqlOps.getUserById(currentUser.id);
      const attempts = sqlOps.getUserLoginAttempts(currentUser.id, 10);

      return sendJson(res, 200, {
        success: true,
        telegram2faEnabled: !!user.telegram_2fa_enabled,
        telegramBound: !!user.telegram_id,
        telegramId: user.telegram_id ? String(user.telegram_id) : null,
        telegramUsername: user.telegram_username || null,
        telegramBoundAt: user.telegram_bound_at || null,
        recentAttempts: attempts
      });
    }

    if (method === 'GET' && (pathname === '/api/telegram/status' || pathname === '/api/auth/telegram/status')) {
      return sendJson(res, 200, {
        success: true,
        ...getBotStatus()
      });
    }

    if (method === 'POST' && pathname === '/api/auth/telegram/init') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const authReq = sqlOps.createTelegramAuthRequest({ ip: clientIp, userAgent, ttlMinutes: 5 });
      const settings = sqlOps.getSettings();
      const botUsername = settings.UNAUTH_TELEGRAM_BOT_USERNAME || process.env.UNAUTH_TELEGRAM_BOT_USERNAME || 'UnoAUTHOffisial_bot';
      const authUrl = `https://t.me/${botUsername}?start=auth_${authReq.token}`;
      return sendJson(res, 201, {
        success: true,
        token: authReq.token,
        ip: authReq.ip_address,
        authUrl,
        botUsername,
        expiresAt: authReq.expires_at
      });
    }

    if (method === 'GET' && pathname === '/api/auth/telegram/check') {
      const token = query.token;
      if (!token) {
        return sendJson(res, 400, { error: 'Authorization token is required' });
      }
      const authReq = sqlOps.getTelegramAuthRequest(token);
      if (!authReq) {
        return sendJson(res, 404, { error: 'Authorization request not found or expired' });
      }

      if (authReq.status === 'approved') {
        const user = sqlOps.getUserBySession(authReq.session_token);
        return sendJson(res, 200, {
          status: 'approved',
          token: authReq.session_token,
          user
        });
      }

      return sendJson(res, 200, {
        status: authReq.status
      });
    }

    if (method === 'POST' && pathname === '/api/auth/telegram/cancel') {
      const body = await parseBody(req);
      const token = body.token || query.token;
      if (!token) {
        return sendJson(res, 400, { error: 'Token is required' });
      }
      const success = sqlOps.cancelTelegramAuthRequest(token);
      return sendJson(res, 200, { success });
    }

    if (method === 'GET' && pathname === '/api/auth/me') {
      const currentUser = requireAuth(req, res, 'users:read');
      if (!currentUser) return;
      return sendJson(res, 200, { user: currentUser });
    }

    if (method === 'POST' && pathname === '/api/auth/logout') {
      const token = extractToken(req);
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      if (token) {
        const who = sqlOps.getUserBySession(token);
        sqlOps.deleteSession(token);
        if (who && who.id) {
          sqlOps.addAuditLog({
            actorId: who.id,
            actorName: who.name,
            actorRole: who.role,
            action: 'auth.logout',
            targetType: 'user',
            targetId: who.id,
            details: `User ${who.username} logged out`,
            ip: clientIp,
            userAgent
          });
          sqlOps.addAuditLog({
            actorId: who.id,
            actorName: who.name,
            actorRole: who.role,
            action: 'auth.session.revoked',
            targetType: 'session',
            targetId: who.id,
            details: `Session terminated by ${who.username}`,
            ip: clientIp,
            userAgent
          });
          webhookQueue.emitWebhookEvent('user.logout', { ...who }, { ownerId: who.id });
        }
      }
      return sendJson(res, 200, { success: true });
    }

    if (method === 'PUT' && pathname === '/api/auth/profile') {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const body = await parseBody(req);

      if (body.password && currentUser.authType === 'api_key') {
        return sendJson(res, 403, { error: 'Password change is not allowed via API key' });
      }

      const updated = sqlOps.updateUserProfile(currentUser.id, body);

      if (body.password && String(body.password).trim().length >= 6) {
        const keepTokenOrId = currentUser.sessionToken || currentUser.sessionId;
        const revokeRes = sqlOps.deleteOtherUserSessions(currentUser.id, keepTokenOrId);
        if (revokeRes && revokeRes.revokedCount > 0) {
          sqlOps.addAuditLog({
            actorId: currentUser.id,
            actorName: updated.name,
            actorRole: updated.role,
            action: 'auth.sessions.revoked_after_password_change',
            targetType: 'user',
            targetId: currentUser.id,
            details: `Revoked all other sessions (${revokeRes.revokedCount}) for ${currentUser.username} after profile password change`,
            ip: clientIp,
            userAgent,
            metadata: { revokedCount: revokeRes.revokedCount }
          });
        }
      }

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: updated.name,
        actorRole: updated.role,
        action: 'account.updated',
        targetType: 'user',
        targetId: currentUser.id,
        details: `User profile updated (${updated.name})`,
        ip: clientIp,
        userAgent,
        metadata: { name: updated.name, company: updated.company }
      });

      return sendJson(res, 200, { success: true, user: updated });
    }

    // -------------------------------------------------------------
    // Upload Endpoints: Avatar and Banner
    // -------------------------------------------------------------
    if (method === 'POST' && pathname === '/api/upload/avatar') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const imagePayload = body.image || body.avatar || body.file || body.dataUrl;
        if (!imagePayload) {
          return sendJson(res, 400, { error: "Image not provided (expected 'image' or 'avatar' field)" });
        }
        const fileUrl = saveUploadedImage(currentUser.id, imagePayload, 'avatars');
        const updated = sqlOps.updateUserProfile(currentUser.id, { avatar_url: fileUrl });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'user.avatar_updated',
          targetType: 'user',
          targetId: currentUser.id,
          details: `User ${currentUser.username} updated profile avatar`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, { success: true, url: fileUrl, avatar_url: fileUrl, user: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/upload/banner') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const imagePayload = body.image || body.banner || body.file || body.dataUrl;
        if (!imagePayload) {
          return sendJson(res, 400, { error: "Image not provided (expected 'image' or 'banner' field)" });
        }
        const fileUrl = saveUploadedImage(currentUser.id, imagePayload, 'banners');
        const updated = sqlOps.updateUserProfile(currentUser.id, { banner_url: fileUrl });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'user.banner_updated',
          targetType: 'user',
          targetId: currentUser.id,
          details: `User ${currentUser.username} updated profile banner`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, { success: true, url: fileUrl, banner_url: fileUrl, user: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/upload/background') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const imagePayload = body.image || body.background || body.file || body.dataUrl;
        if (!imagePayload) {
          return sendJson(res, 400, { error: "Image not provided (expected 'image' or 'background' field)" });
        }
        const fileUrl = saveUploadedImage(currentUser.id, imagePayload, 'backgrounds');
        const updated = sqlOps.updateUserProfile(currentUser.id, { profile_bg_url: fileUrl });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'user.background_updated',
          targetType: 'user',
          targetId: currentUser.id,
          details: `User ${currentUser.username} updated profile background`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, { success: true, url: fileUrl, profile_bg_url: fileUrl, user: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/upload/music') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const audioPayload = body.audio || body.music || body.file || body.dataUrl;
        const title = (body.title || body.name || '').trim().slice(0, 100);
        if (!audioPayload) {
          return sendJson(res, 400, { error: "Audio file not provided (expected 'audio' or 'music' field)" });
        }
        const fileUrl = saveUploadedAudio(currentUser.id, audioPayload);
        const updateData = { music_url: fileUrl };
        if (title) updateData.music_title = title;
        const updated = sqlOps.updateUserProfile(currentUser.id, updateData);
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'user.music_updated',
          targetType: 'user',
          targetId: currentUser.id,
          details: `User ${currentUser.username} updated profile music (${title || 'untitled'})`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, {
          success: true,
          url: fileUrl,
          music_url: fileUrl,
          music_title: updated.music_title,
          user: updated
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // -------------------------------------------------------------
    // Public User Profile (Shareable profile)
    // -------------------------------------------------------------
    if (method === 'GET' && pathname.startsWith('/api/public/profile/')) {
      const targetUser = decodeURIComponent(pathname.replace('/api/public/profile/', '').trim());
      const currentUser = getRequestUser(req);
      const viewerUserId = currentUser ? currentUser.id : null;
      const profile = sqlOps.getPublicUserProfile(targetUser, viewerUserId);
      if (!profile) {
        return sendJson(res, 404, { error: 'User not found' });
      }
      return sendJson(res, 200, { success: true, user: profile });
    }

    // -------------------------------------------------------------
    // Social / Friends Endpoints
    // -------------------------------------------------------------
    if (method === 'GET' && pathname === '/api/friends') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const friendsData = sqlOps.getFriendsList(currentUser.id);
      return sendJson(res, 200, { success: true, ...friendsData });
    }

    if (method === 'GET' && pathname.startsWith('/api/friends/status/')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const target = decodeURIComponent(pathname.replace('/api/friends/status/', '').trim());
      const statusData = sqlOps.getFriendshipStatus(currentUser.id, target);
      return sendJson(res, 200, { success: true, ...statusData });
    }

    if (method === 'POST' && pathname === '/api/friends/request') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const target = body.target || body.username || body.userId;
        if (!target) {
          return sendJson(res, 400, { error: 'Provide username or user ID to add' });
        }
        const result = sqlOps.sendFriendRequest(currentUser.id, target);
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'social.friend_request_sent',
          targetType: 'user',
          targetId: result.friend ? result.friend.id : null,
          details: `User ${currentUser.username} sent friend request to ${result.friend ? result.friend.username : target}`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message, code: err.code });
      }
    }

    if (method === 'POST' && pathname === '/api/friends/accept') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const requesterId = body.requesterId || body.requestId || body.id || body.userId;
        if (!requesterId) {
          return sendJson(res, 400, { error: 'Provide request ID or user ID' });
        }
        const result = sqlOps.acceptFriendRequest(currentUser.id, requesterId);
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'social.friend_request_accepted',
          targetType: 'user',
          targetId: requesterId,
          details: `User ${currentUser.username} accepted friend request`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message, code: err.code });
      }
    }

    if (method === 'POST' && pathname === '/api/friends/reject') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const requesterId = body.requesterId || body.requestId || body.id || body.userId;
        if (!requesterId) {
          return sendJson(res, 400, { error: 'Provide request ID or user ID' });
        }
        const result = sqlOps.rejectFriendRequest(currentUser.id, requesterId);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message, code: err.code });
      }
    }

    if (method === 'POST' && (pathname === '/api/friends/remove' || pathname === '/api/friends/delete')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const body = await parseBody(req);
        const friendId = body.friendId || body.userId || body.target;
        if (!friendId) {
          return sendJson(res, 400, { error: 'Provide friend ID to remove' });
        }
        const result = sqlOps.removeFriend(currentUser.id, friendId);
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name,
          actorRole: currentUser.role,
          action: 'social.friend_removed',
          targetType: 'user',
          targetId: friendId,
          details: `User ${currentUser.username} removed friend`,
          ip: getClientIp(req)
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message, code: err.code });
      }
    }

    if (method === 'DELETE' && pathname.startsWith('/api/friends/')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const friendId = decodeURIComponent(pathname.replace('/api/friends/', '').trim());
        const result = sqlOps.removeFriend(currentUser.id, friendId);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message, code: err.code });
      }
    }

    if (method === 'POST' && pathname === '/api/auth/change-password') {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;

      if (currentUser.authType === 'api_key') {
        return sendJson(res, 403, { error: 'Password change is not allowed via API key' });
      }

      const body = await parseBody(req);
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';

      if (!body.newPassword || body.newPassword.length < 6) {
        return sendJson(res, 400, { error: 'New password must be at least 6 characters' });
      }

      if (body.oldPassword) {
        const verified = sqlOps.authenticateUser(currentUser.username, body.oldPassword);
        if (!verified) {
          sqlOps.addAuditLog({
            actorId: currentUser.id,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'auth.password.change_failed',
            targetType: 'user',
            targetId: currentUser.id,
            details: `Failed password change for ${currentUser.username}: wrong current password`,
            ip: clientIp,
            userAgent
          });
          return sendJson(res, 400, { error: 'Current password is incorrect' });
        }
      }

      try {
        sqlOps.updateUserPassword(currentUser.id, body.newPassword, currentUser.id, currentUser.name, currentUser.role, clientIp, userAgent);

        // Security requirement: Revoke all other active sessions after password change
        const keepTokenOrId = currentUser.sessionToken || currentUser.sessionId;
        const revokeRes = sqlOps.deleteOtherUserSessions(currentUser.id, keepTokenOrId);
        if (revokeRes && revokeRes.revokedCount > 0) {
          sqlOps.addAuditLog({
            actorId: currentUser.id,
            actorName: currentUser.name,
            actorRole: currentUser.role,
            action: 'auth.sessions.revoked_after_password_change',
            targetType: 'user',
            targetId: currentUser.id,
            details: `Revoked all other sessions (${revokeRes.revokedCount}) for ${currentUser.username} after password change`,
            ip: clientIp,
            userAgent,
            metadata: { revokedCount: revokeRes.revokedCount }
          });
        }

        return sendJson(res, 200, { success: true, message: 'Password updated successfully' });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // --- Active Sessions Management (User-facing) ---
    if (method === 'GET' && (pathname === '/api/sessions' || pathname === '/api/user/sessions')) {
      const currentUser = requireAuth(req, res, 'users:read');
      if (!currentUser) return;

      const sessions = sqlOps.getUserActiveSessions(currentUser.id);
      const enriched = sessions.map(s => {
        const ua = s.user_agent || '';
        const isCurrent = !!(
          (currentUser.sessionId && s.id === currentUser.sessionId) ||
          (currentUser.sessionToken && s.token && s.token === currentUser.sessionToken)
        );
        return {
          id: s.id,
          ip_address: s.ip_address || '127.0.0.1',
          user_agent: ua,
          browser: detectBrowser(ua),
          os: detectOS(ua),
          device: detectDevice(ua),
          created_at: s.created_at,
          last_active_at: s.last_active_at || s.created_at,
          expires_at: s.expires_at,
          is_current: isCurrent
        };
      });

      return sendJson(res, 200, {
        success: true,
        sessions: enriched,
        total: enriched.length
      });
    }

    if ((method === 'DELETE' && (pathname === '/api/sessions/other' || pathname === '/api/sessions/others' || pathname === '/api/user/sessions/other' || pathname === '/api/user/sessions/others')) ||
        (method === 'POST' && (pathname === '/api/sessions/revoke-others' || pathname === '/api/user/sessions/revoke-others'))) {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const keepTokenOrId = currentUser.sessionToken || currentUser.sessionId;

      const result = sqlOps.deleteOtherUserSessions(currentUser.id, keepTokenOrId);
      const count = result.revokedCount || 0;

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'auth.sessions.revoked_others',
        targetType: 'session',
        targetId: currentUser.id,
        details: `Terminated all other sessions (${count}) for ${currentUser.username}`,
        ip: clientIp,
        userAgent,
        metadata: { revokedCount: count }
      });

      return sendJson(res, 200, {
        success: true,
        message: 'All other sessions terminated',
        revoked_count: count
      });
    }

    let targetSessionId = null;
    if (method === 'DELETE' && pathname.startsWith('/api/sessions/') && !pathname.startsWith('/api/sessions/other') && !pathname.startsWith('/api/sessions/others')) {
      targetSessionId = pathname.slice('/api/sessions/'.length).replace(/\/+$/, '').trim();
    } else if (method === 'DELETE' && pathname.startsWith('/api/user/sessions/') && !pathname.startsWith('/api/user/sessions/other') && !pathname.startsWith('/api/user/sessions/others')) {
      targetSessionId = pathname.slice('/api/user/sessions/'.length).replace(/\/+$/, '').trim();
    } else if (method === 'POST') {
      const match = pathname.match(/^\/api\/(?:user\/)?sessions\/([a-zA-Z0-9_-]+)\/revoke\/?$/);
      if (match) targetSessionId = match[1];
    }

    if (targetSessionId) {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';

      const existing = sqlOps.getSessionById(targetSessionId);
      if (!existing) {
        return sendJson(res, 404, { error: 'Session not found' });
      }

      // Strict IDOR protection: cannot revoke someone else's session
      if (existing.user_id !== currentUser.id) {
        return sendJson(res, 403, { error: "Access denied: cannot terminate another user's session" });
      }

      const isCurrent = !!(currentUser.sessionId && currentUser.sessionId === targetSessionId) ||
                        !!(currentUser.sessionToken && currentUser.sessionToken === existing.token);

      const delRes = sqlOps.deleteUserSessionById(targetSessionId, currentUser.id);
      if (delRes.notFound) {
        return sendJson(res, 404, { error: 'Session not found' });
      }
      if (delRes.forbidden) {
        return sendJson(res, 403, { error: "Access denied: cannot terminate another user's session" });
      }

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name,
        actorRole: currentUser.role,
        action: 'auth.session.revoked',
        targetType: 'session',
        targetId: targetSessionId,
        details: `Session ${targetSessionId} terminated by ${currentUser.username}`,
        ip: clientIp,
        userAgent,
        metadata: {
          sessionId: targetSessionId,
          isCurrent,
          revokedIp: existing.ip_address
        }
      });

      return sendJson(res, 200, {
        success: true,
        message: 'Session revoked successfully',
        is_current: isCurrent
      });
    }

    if (method === 'POST' && pathname === '/api/auth/mfa/toggle') {
      const currentUser = requireAuth(req, res, 'users:write');
      if (!currentUser) return;
      const body = await parseBody(req);
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';

      try {
        const result = sqlOps.toggleUserMfa(currentUser.id, body.enabled, currentUser.id, currentUser.name, currentUser.role, clientIp, userAgent);
        return sendJson(res, 200, { success: true, mfa_enabled: result.mfa_enabled });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/audit-logs') {
      const currentUser = requireAuth(req, res, 'audit:read');
      if (!currentUser) return;

      const page = parseInt(query.page, 10) || 1;
      const limit = parseInt(query.limit, 10) || 20;
      const action = query.action || 'all';
      const targetType = query.targetType || query.target_type || 'all';
      const targetId = query.targetId || query.target_id || null;
      const startDate = query.startDate || query.start_date || query.from || null;
      const endDate = query.endDate || query.end_date || query.to || null;
      const search = (query.search || query.q || '').trim();

      const result = sqlOps.getAuditLogs({
        page,
        limit,
        action,
        targetType,
        targetId,
        startDate,
        endDate,
        search,
        userId: currentUser.id,
        userRole: currentUser.role
      });

      return sendJson(res, 200, { success: true, ...result });
    }

    if (method === 'GET' && pathname === '/api/audit-logs/actions') {
      const currentUser = requireAuth(req, res, 'audit:read');
      if (!currentUser) return;
      const actions = sqlOps.getDistinctAuditActions(currentUser.id, currentUser.role);
      return sendJson(res, 200, { success: true, data: actions });
    }

    if (method === 'GET' && pathname === '/api/audit-logs/stats') {
      const currentUser = requireAuth(req, res, 'audit:read');
      if (!currentUser) return;
      const stats = sqlOps.getAuditStats(currentUser.id, currentUser.role);
      return sendJson(res, 200, { success: true, ...stats });
    }

    if (method === 'GET' && pathname === '/api/health') {
      return sendJson(res, 200, { status: 'ok' });
    }

    if (method === 'GET' && pathname === '/api/stats') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const stats = sqlOps.getStats(currentUser.id, currentUser.role);
      return sendJson(res, 200, stats);
    }

    if (method === 'GET' && (pathname === '/api/public/telemetry' || pathname === '/status')) {
      const accept = req.headers['accept'] || '';
      if (accept.includes('text/html') && query.format !== 'json') {
        res.writeHead(302, { 'Location': '/status.html' });
        return res.end();
      }
      const overview = sqlOps.getTelemetryOverview();
      return sendJson(res, 200, overview);
    }

    if (method === 'GET' && pathname === '/api/public/telemetry/events') {
      const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 50));
      const eventType = query.type || 'all';
      const status = query.status || 'all';
      const search = (query.search || '').trim();
      const events = sqlOps.getSecurityEvents({ limit, eventType, status, search });
      return sendJson(res, 200, { data: events, total: events.length });
    }

    if ((method === 'GET' || method === 'POST') && pathname === '/api/public/telemetry/ping') {
      return sendJson(res, 200, {
        pong: true,
        timestamp: Date.now(),
        uptime: process.uptime(),
        engine: 'Rust/Node Native Kernel'
      });
    }

    if (method === 'POST' && pathname === '/api/public/telemetry/event') {
      const clientIp = getClientIp(req);
      const rl = rateLimiter.check('telemetry_event:' + clientIp, 30, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: 'Too many telemetry events. Try again later.' });
      }
      const body = await parseBody(req);
      const created = sqlOps.addSecurityEvent(body);
      return sendJson(res, 201, created);
    }

    if (method === 'GET' && pathname === '/api/applications') {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const search = (query.search || '').trim();
      const apps = sqlOps.getUserAccessibleApps(currentUser.id, currentUser.role, search);
      return sendJson(res, 200, { data: apps, total: apps.length });
    }

    if (method === 'POST' && pathname === '/api/applications') {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to create applications' });
      }

      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      const userApps = sqlOps.getUserAccessibleApps(currentUser.id, currentUser.role);
      if (userApps.length >= limits.maxApplications) {
        return sendJson(res, 403, {
          error: `Application limit reached (${userApps.length}/${limits.maxApplications}) for plan "${currentUser.plan || 'No Subscription'}".`
        });
      }

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const body = await parseBody(req);
      if (!body.name || !body.platform) {
        return sendJson(res, 400, { error: 'Fields "name" and "platform" are required' });
      }

      const newApp = sqlOps.createApplication({
        name: body.name,
        platform: body.platform,
        version: body.version || 'v1.0.0',
        slug: body.slug,
        description: body.description || '',
        ownerId: currentUser.id
      });

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name || currentUser.username,
        actorRole: currentUser.role,
        targetType: 'application',
        targetId: newApp.id,
        action: 'application.created',
        details: `Created application: ${newApp.name} (${newApp.platform})`,
        ip: clientIp,
        userAgent,
        metadata: { app_id: newApp.id, name: newApp.name, platform: newApp.platform, version: newApp.version }
      });

      return sendJson(res, 201, newApp);
    }

    if (method === 'GET' && pathname.match(/^\/api\/applications\/([^\/]+)\/resellers$/)) {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const app = sqlOps.getApplicationById(appId, currentUser.id, currentUser.role);
      if (!app) {
        return sendJson(res, 404, { error: 'Application not found or no permission to view its resellers' });
      }
      const resellers = sqlOps.getAppResellers(appId);
      return sendJson(res, 200, { data: resellers, total: resellers.length });
    }

    if (method === 'POST' && pathname.match(/^\/api\/applications\/([^\/]+)\/resellers$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to assign resellers' });
      }
      const appId = pathname.split('/')[3];
      const app = sqlOps.getApplicationById(appId, currentUser.id, currentUser.role);
      if (!app) {
        return sendJson(res, 404, { error: 'Application not found or no permission to assign resellers' });
      }
      const body = await parseBody(req);
      const username = (body.username || body.login || '').trim();
      if (!username) {
        return sendJson(res, 400, { error: 'Username is required to assign a reseller' });
      }
      try {
        const result = sqlOps.assignAppReseller({
          appId,
          username: username,
          assignedBy: currentUser ? (currentUser.name || currentUser.username) : 'Owner',
          notes: body.notes || '',
          userId: currentUser.id,
          role: currentUser.role
        });
        return sendJson(res, 201, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.match(/^\/api\/applications\/([^\/]+)\/resellers\/([^\/]+)$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to remove resellers' });
      }
      const parts = pathname.split('/');
      const appId = parts[3];
      const userId = parts[5];
      const app = sqlOps.getApplicationById(appId, currentUser.id, currentUser.role);
      if (!app) {
        return sendJson(res, 404, { error: 'Application not found or no permission to manage resellers' });
      }
      try {
        sqlOps.removeAppReseller({ appId, userId, actorUserId: currentUser.id, actorRole: currentUser.role });
        return sendJson(res, 200, { success: true });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Subscriptions API
    if (method === 'GET' && pathname.match(/^\/api\/applications\/([^\/]+)\/subscriptions$/)) {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const app = sqlOps.getApplicationById(appId, currentUser.id, currentUser.role);
      if (!app) {
        return sendJson(res, 404, { error: 'Application not found or access denied' });
      }
      const subs = sqlOps.getAppSubscriptions(appId, currentUser.id, currentUser.role);
      return sendJson(res, 200, { data: subs, total: subs.length });
    }

    if (method === 'POST' && pathname.match(/^\/api\/applications\/([^\/]+)\/subscriptions$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to create subscriptions' });
      }
      const appId = pathname.split('/')[3];
      try {
        const body = await parseBody(req);
        const sub = sqlOps.createAppSubscription(appId, body, currentUser.id, currentUser.role);
        return sendJson(res, 201, sub);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'PUT' && pathname.match(/^\/api\/applications\/([^\/]+)\/subscriptions\/([^\/]+)$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to modify subscriptions' });
      }
      const parts = pathname.split('/');
      const appId = parts[3];
      const subId = parts[5];
      try {
        const body = await parseBody(req);
        const sub = sqlOps.updateAppSubscription(appId, subId, body, currentUser.id, currentUser.role);
        return sendJson(res, 200, sub);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/applications\/([^\/]+)\/subscriptions\/([^\/]+)\/toggle$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to toggle subscription status' });
      }
      const parts = pathname.split('/');
      const appId = parts[3];
      const subId = parts[5];
      try {
        const sub = sqlOps.toggleAppSubscription(appId, subId, currentUser.id, currentUser.role);
        return sendJson(res, 200, sub);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.match(/^\/api\/applications\/([^\/]+)\/subscriptions\/([^\/]+)$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to delete subscriptions' });
      }
      const parts = pathname.split('/');
      const appId = parts[3];
      const subId = parts[5];
      try {
        const resObj = sqlOps.deleteAppSubscription(appId, subId, currentUser.id, currentUser.role);
        return sendJson(res, 200, resObj);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Application Lifecycle & Management Actions
    if (method === 'POST' && pathname.match(/^\/api\/applications\/([^\/]+)\/pause$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to pause applications' });
      }
      const appId = pathname.split('/')[3];
      try {
        const updated = sqlOps.pauseApplication(appId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, status: 'paused', application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/applications\/([^\/]+)\/resume$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to resume applications' });
      }
      const appId = pathname.split('/')[3];
      try {
        const updated = sqlOps.resumeApplication(appId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, status: 'active', application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'PUT' && pathname.match(/^\/api\/applications\/([^\/]+)\/rename$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to rename applications' });
      }
      const appId = pathname.split('/')[3];
      try {
        const body = await parseBody(req);
        const updated = sqlOps.renameApplication(appId, body.name, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'PUT' && pathname.match(/^\/api\/applications\/([^\/]+)\/description$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to edit application description' });
      }
      const appId = pathname.split('/')[3];
      try {
        const body = await parseBody(req);
        const updated = sqlOps.updateAppDescription(appId, body.description, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/applications\/([^\/]+)\/rotate-secret$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to rotate application secret' });
      }
      const appId = pathname.split('/')[3];
      try {
        const resObj = sqlOps.rotateAppSecret(appId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, ...resObj });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname.match(/^\/api\/applications\/([^\/]+)$/)) {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const details = sqlOps.getApplicationDetails(appId, currentUser.id, currentUser.role);
      if (!details) {
        return sendJson(res, 404, { error: 'Application not found' });
      }
      return sendJson(res, 200, details);
    }

    if (method === 'DELETE' && pathname.match(/^\/api\/applications\/([^\/]+)$/)) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      if (currentUser.role === 'reseller') {
        return sendJson(res, 403, { error: 'Resellers do not have permission to delete applications' });
      }
      const appId = pathname.split('/')[3];
      const app = sqlOps.getApplicationById(appId, currentUser.id, currentUser.role);
      if (!app) {
        return sendJson(res, 404, { error: 'Application not found or no permission to delete it' });
      }

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';

      sqlOps.deleteApplication(appId, currentUser.id, currentUser.role);

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name || currentUser.username,
        actorRole: currentUser.role,
        targetType: 'application',
        targetId: appId,
        action: 'application.deleted',
        details: `Deleted application ${app.name} (${appId})`,
        ip: clientIp,
        userAgent,
        metadata: { app_id: appId, name: app.name, platform: app.platform }
      });

      return sendJson(res, 200, { success: true });
    }

    if (method === 'GET' && pathname === '/api/licenses') {
      const currentUser = requireAuth(req, res, 'licenses:read');
      if (!currentUser) return;

      const page = parseInt(query.page) || 1;
      const limit = parseInt(query.limit) || 10;
      const search = (query.search || '').trim();
      const statusFilter = query.status || 'all';
      const planFilter = query.plan || 'all';
      const appFilter = query.appId || 'all';

      const result = sqlOps.getLicenses({
        page,
        limit,
        search,
        status: statusFilter,
        plan: planFilter,
        appId: appFilter,
        userId: currentUser.id,
        userRole: currentUser.role
      });

      return sendJson(res, 200, {
        ...result,
        filters: {
          status: statusFilter,
          plan: planFilter,
          appId: appFilter,
          search
        }
      });
    }

    if (method === 'POST' && pathname === '/api/licenses') {
      const currentUser = requireAuth(req, res, 'licenses:write');
      if (!currentUser) return;

      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      const totalLicenses = sqlOps.getUserLicensesCount(currentUser.id, currentUser.role);
      if (totalLicenses >= limits.maxLicenses) {
        return sendJson(res, 403, {
          error: `License key limit reached (${totalLicenses}/${limits.maxLicenses}) for plan "${currentUser.plan || 'No Subscription'}".`
        });
      }

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const body = await parseBody(req);
      const plan = body.plan || 'Developer Pro';
      const durationDays = parseInt(body.durationDays) || 30;

      let appId = body.app_id;
      if (!appId) {
        const apps = sqlOps.getUserAccessibleApps(currentUser.id, currentUser.role);
        if (apps.length === 0) {
          return sendJson(res, 400, { error: 'You must create at least one application first' });
        }
        appId = apps[0].id;
      }

      try {
        const created = sqlOps.createLicense({
          key: body.key || null,
          appId: appId,
          customerId: body.customer_id || null,
          customerName: body.customer_name || 'New Customer',
          plan: body.plan || 'Developer Pro',
          maxDevices: parseInt(body.maxDevices || body.max_devices) || 1,
          durationDays: durationDays,
          prefix: body.prefix || '',
          notes: body.notes || '',
          userId: currentUser.id,
          userRole: currentUser.role
        });
        const generatedKey = created.license.key;

        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'license',
          targetId: generatedKey,
          action: 'license.created',
          details: `Issued key ${generatedKey} (Plan: ${body.plan || 'Developer Pro'})`,
          ip: clientIp,
          userAgent,
          metadata: {
            license_id: created.license.id,
            key: generatedKey,
            app_id: appId,
            customer_name: body.customer_name || 'New Customer',
            plan: body.plan || 'Developer Pro',
            max_devices: parseInt(body.maxDevices) || 1,
            duration_days: durationDays
          }
        });

        return sendJson(res, 201, created.license);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname.startsWith('/api/licenses/') && !pathname.endsWith('/revoke') && !pathname.endsWith('/extend') && !pathname.endsWith('/reset-device')) {
      const currentUser = requireAuth(req, res, 'licenses:read');
      if (!currentUser) return;
      const licId = pathname.split('/')[3];
      const licData = sqlOps.getLicenseById(licId, currentUser.id, currentUser.role);
      if (!licData) {
        return sendJson(res, 404, { error: 'License not found' });
      }
      return sendJson(res, 200, licData);
    }

    if (method === 'POST' && pathname.startsWith('/api/licenses/') && pathname.endsWith('/revoke')) {
      const currentUser = requireAuth(req, res, 'licenses:write');
      if (!currentUser) return;
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const licId = pathname.split('/')[3];
      const revoked = sqlOps.revokeLicense(licId, currentUser.id, currentUser.role);
      if (!revoked) {
        return sendJson(res, 404, { error: 'License not found or no permission to revoke it' });
      }

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name || currentUser.username,
        actorRole: currentUser.role,
        targetType: 'license',
        targetId: revoked.license.key,
        action: 'license.revoked',
        details: `License ${revoked.license.key} revoked`,
        ip: clientIp,
        userAgent,
        metadata: { license_id: revoked.license.id, key: revoked.license.key, app_id: revoked.license.app_id }
      });

      return sendJson(res, 200, { success: true, license: revoked.license });
    }

    if (method === 'POST' && pathname.startsWith('/api/licenses/') && pathname.endsWith('/extend')) {
      const currentUser = requireAuth(req, res, 'licenses:write');
      if (!currentUser) return;
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const licId = pathname.split('/')[3];
      const body = await parseBody(req);
      const addDays = parseInt(body.days) || 30;

      const extended = sqlOps.extendLicense(licId, addDays, currentUser.id, currentUser.role);
      if (!extended) {
        return sendJson(res, 404, { error: 'License not found or no permission to extend it' });
      }

      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name || currentUser.username,
        actorRole: currentUser.role,
        targetType: 'license',
        targetId: extended.license.key,
        action: 'license.extended',
        details: `License ${extended.license.key} extended by ${addDays} days`,
        ip: clientIp,
        userAgent,
        metadata: { license_id: extended.license.id, key: extended.license.key, added_days: addDays, expires_at: extended.license.expires_at }
      });

      return sendJson(res, 200, { success: true, license: extended.license });
    }

    if (method === 'POST' && pathname.startsWith('/api/licenses/') && pathname.endsWith('/reset-device')) {
      const currentUser = requireAuth(req, res, 'licenses:write');
      if (!currentUser) return;
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const licId = pathname.split('/')[3];
      const resetResult = sqlOps.resetLicenseDevices(licId, currentUser.id, currentUser.role);
      if (!resetResult) {
        return sendJson(res, 404, { error: 'License not found or permission denied' });
      }

      const lic = resetResult.license?.license || resetResult.license;
      sqlOps.addAuditLog({
        actorId: currentUser.id,
        actorName: currentUser.name || currentUser.username,
        actorRole: currentUser.role,
        targetType: 'license',
        targetId: lic.key,
        action: 'license.device_reset',
        details: `HWID binding reset for ${lic.key}`,
        ip: clientIp,
        userAgent,
        metadata: { license_id: lic.id, key: lic.key }
      });

      return sendJson(res, 200, { success: true, license: lic });
    }

    // -------------------------------------------------------------
    // RSA Cryptographic & Anti-Tamper Security Routes
    // -------------------------------------------------------------
    if (method === 'GET' && pathname === '/api/v1/secure/public-key') {
      return sendJson(res, 200, {
        success: true,
        algorithm: 'RSA-OAEP-SHA256 + AES-256-GCM / RSA-SHA256',
        publicKey: getServerPublicKey()
      });
    }

    if (method === 'POST' && (pathname === '/api/v1/license/challenge' || pathname === '/api/v1/secure/challenge')) {
      const body = await parseBody(req).catch(() => ({}));
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Client Software';

      const targetApp = body.appId || body.appSlug || 'yagey';
      const appSecret = sqlOps.getApplicationSecret(targetApp);

      const challenge = createChallenge({
        ttlSeconds: body.ttlSeconds || 120,
        appId: body.appId || null,
        ownerId: body.ownerId || null,
        hwid: body.hwid || null,
        nonce: body.nonce || null,
        appSecret,
        context: { ip: clientIp, userAgent }
      });

      return sendJson(res, 200, {
        success: true,
        challengeToken: challenge.challengeToken,
        challengeExpiresAt: challenge.challengeExpiresAt,
        serverPubKey: challenge.serverPubKey,
        timestamp: challenge.timestamp,
        // Compatibility structure
        challenge: {
          challengeId: challenge.challengeId,
          challengeToken: challenge.challengeToken,
          expiresAt: challenge.challengeExpiresAt,
          serverPublicKey: challenge.serverPubKey
        }
      });
    }

    // Helper for strict cryptographic envelope processing
    const processCryptoEnvelope = (body, clientIp, userAgent, pathname) => {
      // 0. Body validation and enforcement of cryptographic envelope
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: '[RSA Anti-Tamper] Request rejected: ENCRYPTION_REQUIRED (empty or invalid body)',
          ip: clientIp,
          userAgent,
          metadata: { error: 'ENCRYPTION_REQUIRED', endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'ENCRYPTION_REQUIRED',
          error: 'Unencrypted requests disabled. Secure cryptographic envelope required.'
        };
      }

      // Allow standard JSON SDK requests over HTTPS (e.g. UnoAuth.hpp / LarpClient)
      const hasCrypto = Boolean(body.ciphertext !== undefined || body.encryptedKey !== undefined);
      if (!hasCrypto) {
        if (body.key && body.hwid) {
          return { failed: false, isSecure: false, payload: body };
        }
        return {
          failed: true,
          statusCode: 400,
          code: 'INVALID_REQUEST',
          error: 'License key and HWID are required'
        };
      }

      // 1. Timestamp validation
      const nowSec = Math.floor(Date.now() / 1000);
      const tsNum = typeof body.timestamp === 'number' ? body.timestamp : parseInt(body.timestamp, 10);
      if (body.timestamp === undefined || body.timestamp === null || isNaN(tsNum) || Math.abs(nowSec - tsNum) > 180) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: '[RSA Anti-Tamper] Request rejected: TIMESTAMP_EXPIRED (drift > 180s)',
          ip: clientIp,
          userAgent,
          metadata: { error: 'TIMESTAMP_EXPIRED', timestamp: body.timestamp, endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'TIMESTAMP_EXPIRED',
          error: 'Timestamp expired or drift exceeds 180s'
        };
      }

      // 2. Nonce anti-replay validation
      const replayRes = checkReplay({ nonce: body.nonce, timestamp: tsNum });
      if (!replayRes.valid) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: `[RSA Anti-Tamper] Request rejected: ${replayRes.error}`,
          ip: clientIp,
          userAgent,
          metadata: { error: replayRes.error, nonce: body.nonce, endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: replayRes.error || 'NONCE_REPLAYED',
          error: replayRes.reason || 'Nonce replay rejected'
        };
      }

      // 3. Client RSA Public Key validation
      const clientPubKey = body.clientPublicKey || body.clientPubKey;
      if (!clientPubKey || typeof clientPubKey !== 'string' || !clientPubKey.includes('BEGIN PUBLIC KEY')) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: '[RSA Anti-Tamper] Request rejected: INVALID_CLIENT_KEY',
          ip: clientIp,
          userAgent,
          metadata: { error: 'INVALID_CLIENT_KEY', endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'INVALID_CLIENT_KEY',
          error: 'Missing valid client RSA public key (clientPublicKey / clientPubKey)'
        };
      }

      try {
        const parsedKey = crypto.createPublicKey(clientPubKey);
        if (parsedKey.asymmetricKeyType !== 'rsa') throw new Error('Not an RSA key');
      } catch (_) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: '[RSA Anti-Tamper] Request rejected: INVALID_CLIENT_KEY (corrupted key)',
          ip: clientIp,
          userAgent,
          metadata: { error: 'INVALID_CLIENT_KEY', endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'INVALID_CLIENT_KEY',
          error: 'Invalid or corrupted client RSA public key'
        };
      }

      // 4. RSA Digital Signature verification
      if (!body.signature || typeof body.signature !== 'string') {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: '[RSA Anti-Tamper] Request rejected: SIGNATURE_INVALID (missing signature)',
          ip: clientIp,
          userAgent,
          metadata: { error: 'SIGNATURE_INVALID', endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'MISSING_SIGNATURE',
          error: 'RSA signature missing in request'
        };
      }

      const signedContent1 = `${body.timestamp}.${body.nonce}.${body.ciphertext}`;
      const tagVal = body.tag || body.authTag || '';
      const ivVal = body.iv || '';
      const hashContent = `${body.ciphertext}${ivVal}${tagVal}${body.timestamp}${body.nonce}`;
      const signedContent2 = crypto.createHash('sha256').update(hashContent, 'utf8').digest('hex');

      const isSigValid = verifySignature(clientPubKey, signedContent1, body.signature) ||
                         verifySignature(clientPubKey, signedContent2, body.signature) ||
                         verifySignature(clientPubKey, hashContent, body.signature);

      if (!isSigValid) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: '[RSA Anti-Tamper] Request rejected: SIGNATURE_INVALID (signature mismatch)',
          ip: clientIp,
          userAgent,
          metadata: { error: 'SIGNATURE_INVALID', endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'SIGNATURE_INVALID',
          error: 'Invalid RSA signature: payload tampering detected'
        };
      }

      // 5. Challenge token & Session key resolution
      const token = body.challengeToken || body.challengeId || body.sessionId;
      let chRecord = null;
      let sessionKey = null;

      if (token) {
        chRecord = getChallengeRecord(token);
        if (!chRecord) {
          sqlOps.addAuditLog({
            actorId: null,
            actorName: 'Client Software',
            actorRole: 'client',
            targetType: 'security',
            targetId: 'tamper_guard',
            action: 'security.tamper_detected',
            details: '[RSA Anti-Tamper] Request rejected: CHALLENGE_EXPIRED_OR_NOT_FOUND',
            ip: clientIp,
            userAgent,
            metadata: { error: 'CHALLENGE_EXPIRED_OR_NOT_FOUND', token, endpoint: pathname }
          });
          return {
            failed: true,
            statusCode: 403,
            code: 'CHALLENGE_EXPIRED_OR_NOT_FOUND',
            error: 'Challenge token expired, already used, or not found'
          };
        }

        const appSecret = chRecord.appSecret || sqlOps.getApplicationSecret(body.appId || chRecord.appId || 'yagey');
        sessionKey = deriveSessionKey(appSecret, chRecord.token);
      }

      // 6. Ciphertext Decryption
      let decryptedPayload = null;
      try {
        if (body.encryptedKey) {
          decryptedPayload = decryptPayload(getServerPrivateKey(), {
            encryptedKey: body.encryptedKey,
            iv: body.iv,
            tag: body.tag || body.authTag,
            ciphertext: body.ciphertext
          });
        } else if (sessionKey) {
          decryptedPayload = decryptWithSessionKey(sessionKey, {
            ciphertext: body.ciphertext,
            iv: body.iv,
            authTag: body.authTag || body.tag
          });
        } else {
          throw new Error('Decryption keys missing');
        }
      } catch (err) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'security',
          targetId: 'tamper_guard',
          action: 'security.tamper_detected',
          details: `[RSA Anti-Tamper] Request rejected: CIPHERTEXT_TAMPERED (${err.message})`,
          ip: clientIp,
          userAgent,
          metadata: { error: 'CIPHERTEXT_TAMPERED', reason: err.message, endpoint: pathname }
        });
        return {
          failed: true,
          statusCode: 403,
          code: 'CIPHERTEXT_TAMPERED',
          error: 'Ciphertext or authentication tag integrity check failed'
        };
      }

      // 7. Verify and consume challenge
      const tokenToCheck = token || decryptedPayload.challengeToken || decryptedPayload.challengeId || decryptedPayload.sessionId;
      const answerToCheck = body.challengeAnswer !== undefined ? body.challengeAnswer : decryptedPayload.challengeAnswer;

      if (tokenToCheck) {
        const chVal = verifyAndConsumeChallenge(tokenToCheck, answerToCheck, {
          key: decryptedPayload.key || body.key,
          hwid: decryptedPayload.hwid || body.hwid,
          appId: decryptedPayload.appId || body.appId || (chRecord && chRecord.appId),
          appSlug: decryptedPayload.appSlug || body.appSlug
        });
        if (!chVal.valid) {
          sqlOps.addAuditLog({
            actorId: null,
            actorName: 'Client Software',
            actorRole: 'client',
            targetType: 'security',
            targetId: 'tamper_guard',
            action: 'security.tamper_detected',
            details: `[RSA Anti-Tamper] Request rejected: ${chVal.error}`,
            ip: clientIp,
            userAgent,
            metadata: { error: chVal.error, endpoint: pathname }
          });
          return {
            failed: true,
            statusCode: 403,
            code: chVal.error || 'CHALLENGE_FAILED',
            error: chVal.reason || 'Challenge response invalid: tampering detected'
          };
        }
      }

      return {
        failed: false,
        isSecure: true,
        clientPublicKey: clientPubKey,
        sessionKey,
        payload: decryptedPayload
      };
    };

    if (method === 'POST' && pathname === '/api/v1/secure/verify-response') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Client Software';
      let body;
      try {
        body = await parseBody(req);
      } catch (e) {
        return sendJson(res, 400, { success: false, error: 'Invalid JSON request' });
      }

      const envelopeCheck = processCryptoEnvelope(body, clientIp, userAgent, pathname);
      if (envelopeCheck.failed) {
        return sendJson(res, envelopeCheck.statusCode, {
          success: false,
          error: envelopeCheck.error,
          code: envelopeCheck.code
        });
      }

      const payload = envelopeCheck.payload;
      try {
        const verification = sqlOps.verifyLicense({
          key: payload.key,
          hwid: payload.hwid,
          ipAddress: clientIp
        });

        const responseData = {
          success: true,
          valid: true,
          verified: true,
          licenseKey: verification.licenseKey,
          plan: verification.plan,
          appName: verification.appName,
          expiresAt: verification.expiresAt,
          user_data: {
            plan: verification.plan,
            expiresAt: verification.expiresAt,
            daysLeft: verification.daysLeft || 30,
            hwid: payload.hwid
          },
          timestamp: Math.floor(Date.now() / 1000)
        };

        if (envelopeCheck.sessionKey && !body.encryptedKey) {
          const secureResponse = packSessionResponse({
            sessionKey: envelopeCheck.sessionKey,
            responseData
          });
          res.setHeader('X-Auth-Tag', secureResponse.authTag);
          return sendJson(res, 200, secureResponse);
        }

        const secureResponse = packSecureResponse(envelopeCheck.clientPublicKey, responseData);
        res.setHeader('X-Auth-Tag', secureResponse.tag || secureResponse.authTag);
        return sendJson(res, 200, secureResponse);
      } catch (err) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'license',
          targetId: payload.key || 'UNKNOWN',
          action: 'security.tamper_detected',
          details: `[RSA Anti-Tamper] License verification failed: ${err.message}`,
          ip: clientIp,
          userAgent,
          metadata: { error: err.message, hwid: payload.hwid, key: payload.key }
        });
        return sendJson(res, 403, {
          success: false,
          error: err.message,
          code: 'LICENSE_VERIFICATION_FAILED'
        });
      }
    }

    if (method === 'POST' && pathname === '/api/v1/license/activate') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Client Software';
      let rawBody = await parseBody(req);

      const envelopeCheck = processCryptoEnvelope(rawBody, clientIp, userAgent, pathname);
      if (envelopeCheck.failed) {
        return sendJson(res, envelopeCheck.statusCode, {
          success: false,
          error: envelopeCheck.error,
          code: envelopeCheck.code
        });
      }

      const body = envelopeCheck.payload;

      try {
        const activation = sqlOps.activateLicense({
          key: body.key,
          hwid: body.hwid,
          osName: body.os || 'Windows',
          appSlug: body.appSlug,
          ipAddress: clientIp
        });

        sqlOps.addAuditLog({
          actorId: null,
          actorName: activation.appName || 'Client Software',
          actorRole: 'client',
          targetType: 'license',
          targetId: body.key,
          action: activation.reconnected ? 'license.device_reconnected' : 'license.activated',
          details: `Activated HWID [${body.hwid}] for key ${body.key} (${body.os || 'Windows'})`,
          ip: clientIp,
          userAgent,
          metadata: { hwid: body.hwid, os: body.os || 'Windows', app_slug: body.appSlug }
        });

        const resultData = {
          success: true,
          valid: true,
          plan: activation.plan,
          expiresAt: activation.expiresAt,
          appName: activation.appName,
          user_data: {
            plan: activation.plan,
            expiresAt: activation.expiresAt,
            daysLeft: activation.daysLeft || 30,
            hwid: body.hwid
          },
          ...activation
        };

        if (envelopeCheck.isSecure) {
          if (envelopeCheck.sessionKey && !rawBody.encryptedKey) {
            const secureResponse = packSessionResponse({
              sessionKey: envelopeCheck.sessionKey,
              responseData: resultData
            });
            res.setHeader('X-Auth-Tag', secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
          if (envelopeCheck.clientPublicKey) {
            const secureResponse = packSecureResponse(envelopeCheck.clientPublicKey, resultData);
            res.setHeader('X-Auth-Tag', secureResponse.tag || secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
        }

        if (!envelopeCheck.isSecure) {
          return sendJson(res, 200, resultData);
        }

        return sendJson(res, 403, { success: false, error: 'Failed to encrypt client response', code: 'ENCRYPTION_FAILED' });
      } catch (err) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: 'Client Software',
          actorRole: 'client',
          targetType: 'license',
          targetId: body.key || 'UNKNOWN',
          action: 'license.activation_failed',
          details: `Activation failed: ${err.message} (HWID: ${body.hwid || 'none'})`,
          ip: clientIp,
          userAgent,
          metadata: { hwid: body.hwid, error: err.message, app_slug: body.appSlug }
        });
        if (envelopeCheck.isSecure) {
          const errData = { success: false, valid: false, error: err.message };
          if (envelopeCheck.sessionKey && !rawBody.encryptedKey) {
            const secureResponse = packSessionResponse({
              sessionKey: envelopeCheck.sessionKey,
              responseData: errData
            });
            res.setHeader('X-Auth-Tag', secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
          if (envelopeCheck.clientPublicKey) {
            const secureResponse = packSecureResponse(envelopeCheck.clientPublicKey, errData);
            res.setHeader('X-Auth-Tag', secureResponse.tag || secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
        }
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/v1/user/register') {
      const clientIp = req.socket.remoteAddress || '127.0.0.1';
      const userAgent = req.headers['user-agent'] || 'Client Software';
      const body = await parseBody(req);
      if (!body) {
        return sendJson(res, 400, { success: false, error: 'Invalid JSON request' });
      }
      try {
        const reg = sqlOps.registerClientAccount({
          username: body.username,
          password: body.password,
          key: body.key,
          hwid: body.hwid,
          appId: body.appId || body.app_id,
          appSlug: body.appSlug || body.app_slug || 'larpclient',
          os: body.os || 'Windows',
          deviceName: body.deviceName || 'Desktop',
          ipAddress: clientIp,
          discordId: body.discordId || '',
          discordUsername: body.discordUsername || '',
          discordAvatar: body.discordAvatar || ''
        });
        sqlOps.addAuditLog({
          actorId: reg.user.id,
          actorName: reg.user.username,
          actorRole: 'client',
          targetType: 'license',
          targetId: reg.licenseKey,
          action: 'user.registered',
          details: `Client account registered: ${reg.user.username} (HWID: ${body.hwid || 'none'})`,
          ip: clientIp,
          userAgent,
          metadata: { hwid: body.hwid, app_slug: body.appSlug || 'larpclient' }
        });
        return sendJson(res, 200, {
          success: true,
          valid: true,
          key: reg.licenseKey,
          plan: reg.plan || 'Standard',
          appName: reg.appName || 'LarpClient',
          expiresAt: reg.expiresAt || '',
          entitlements: reg.entitlements || [],
          user: reg.user
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/v1/user/login') {
      const clientIp = req.socket.remoteAddress || '127.0.0.1';
      const userAgent = req.headers['user-agent'] || 'Client Software';
      const body = await parseBody(req);
      if (!body) {
        return sendJson(res, 400, { success: false, error: 'Invalid JSON request' });
      }
      try {
        const loginRes = sqlOps.loginClientAccount({
          username: body.username,
          password: body.password,
          hwid: body.hwid,
          appId: body.appId || body.app_id,
          appSlug: body.appSlug || body.app_slug || 'larpclient',
          os: body.os || 'Windows',
          deviceName: body.deviceName || 'Desktop',
          ipAddress: clientIp,
          discordId: body.discordId || '',
          discordUsername: body.discordUsername || '',
          discordAvatar: body.discordAvatar || ''
        });
        sqlOps.addAuditLog({
          actorId: loginRes.user.id,
          actorName: loginRes.user.username,
          actorRole: 'client',
          targetType: 'license',
          targetId: loginRes.licenseKey,
          action: 'user.login',
          details: `Client login: ${loginRes.user.username} (HWID: ${body.hwid || 'none'})`,
          ip: clientIp,
          userAgent,
          metadata: { hwid: body.hwid, app_slug: body.appSlug || 'larpclient' }
        });
        return sendJson(res, 200, {
          success: true,
          valid: true,
          key: loginRes.licenseKey,
          plan: loginRes.plan || 'Standard',
          appName: loginRes.appName || 'LarpClient',
          expiresAt: loginRes.expiresAt || '',
          entitlements: loginRes.entitlements || [],
          user: loginRes.user
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/v1/license/verify') {
      const clientIp = req.socket.remoteAddress || '127.0.0.1';
      const userAgent = req.headers['user-agent'] || 'Client Software';
      let rawBody = await parseBody(req);

      const envelopeCheck = processCryptoEnvelope(rawBody, clientIp, userAgent, pathname);
      if (envelopeCheck.failed) {
        return sendJson(res, envelopeCheck.statusCode, {
          success: false,
          error: envelopeCheck.error,
          code: envelopeCheck.code
        });
      }

      const body = envelopeCheck.payload;

      try {
        const verification = sqlOps.verifyLicense({
          key: body.key,
          hwid: body.hwid,
          ipAddress: clientIp
        });

        const resultData = {
          success: true,
          valid: true,
          plan: verification.plan,
          expiresAt: verification.expiresAt,
          appName: verification.appName,
          user_data: {
            plan: verification.plan,
            expiresAt: verification.expiresAt,
            daysLeft: verification.daysLeft || 30,
            hwid: body.hwid
          },
          ...verification
        };

        if (envelopeCheck.isSecure) {
          if (envelopeCheck.sessionKey && !rawBody.encryptedKey) {
            const secureResponse = packSessionResponse({
              sessionKey: envelopeCheck.sessionKey,
              responseData: resultData
            });
            res.setHeader('X-Auth-Tag', secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
          if (envelopeCheck.clientPublicKey) {
            const secureResponse = packSecureResponse(envelopeCheck.clientPublicKey, resultData);
            res.setHeader('X-Auth-Tag', secureResponse.tag || secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
        }

        if (!envelopeCheck.isSecure) {
          return sendJson(res, 200, resultData);
        }

        return sendJson(res, 403, { success: false, error: 'Failed to encrypt client response', code: 'ENCRYPTION_FAILED' });
      } catch (err) {
        if (envelopeCheck.isSecure) {
          const errData = { success: false, valid: false, error: err.message };
          if (envelopeCheck.sessionKey && !rawBody.encryptedKey) {
            const secureResponse = packSessionResponse({
              sessionKey: envelopeCheck.sessionKey,
              responseData: errData
            });
            res.setHeader('X-Auth-Tag', secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
          if (envelopeCheck.clientPublicKey) {
            const secureResponse = packSecureResponse(envelopeCheck.clientPublicKey, errData);
            res.setHeader('X-Auth-Tag', secureResponse.tag || secureResponse.authTag);
            return sendJson(res, 200, secureResponse);
          }
        }
        return sendJson(res, 403, { success: false, error: err.message });
      }
    }

    // --- ROBLOX / LUAU SCRIPT INTEGRATION API ---

    // Raw Lua SDK endpoint for Roblox loadstring(game:HttpGet(...))()
    if (method === 'GET' && (pathname === '/api/v1/roblox/sdk.lua' || pathname === '/sdk/UnoAuth.lua' || pathname === '/sdk/roblox.lua')) {
      const luaPath = path.join(__dirname, 'sdk', 'UnoAuth.lua');
      if (!fs.existsSync(luaPath)) {
        return sendJson(res, 404, { error: 'Roblox Lua SDK not found on server' });
      }
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Access-Control-Allow-Origin': '*'
      });
      return fs.createReadStream(luaPath).pipe(res);
    }

    // Raw Lua Ophyn Key System UI library endpoint for Roblox loadstring(game:HttpGet(...))()
    if (method === 'GET' && (pathname === '/api/v1/roblox/interface.lua' || pathname === '/api/v1/roblox/ophyn.lua' || pathname === '/interface' || pathname === '/interface.lua')) {
      const uiPath = path.join(__dirname, 'sdk', 'ophyn_interface.lua');
      if (!fs.existsSync(uiPath)) {
        return sendJson(res, 404, { error: 'Ophyn UI not found on server' });
      }
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Access-Control-Allow-Origin': '*'
      });
      return fs.createReadStream(uiPath).pipe(res);
    }

    // Roblox / Lua License Activation Endpoint
    if (method === 'POST' && (pathname === '/api/v1/roblox/activate' || pathname === '/api/v1/lua/activate')) {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Roblox/Luau';
      const body = await parseBody(req);

      if (!body || !body.key) {
        return sendJson(res, 400, {
          success: false,
          valid: false,
          error: 'License key is required ("key" parameter)'
        });
      }

      const key = (body.key + '').trim();
      const rawHwid = (body.hwid || body.player_id || body.roblox_id || body.user_id || 'RBX_DEFAULT_DEVICE') + '';
      const hwid = rawHwid.trim();
      const appIdentifier = body.appId || body.app_id || body.appSlug || body.app_slug;
      const robloxUser = body.roblox_user || body.username || body.player_name || null;
      const robloxId = body.roblox_id || body.player_id || body.userId || null;
      const executor = body.executor || body.executor_name || 'Roblox Luau';
      const detectedCountry = detectCountry(req, clientIp);
      const renderer = (body.renderer || body.gpu || '') + '';
      const displayRes = (body.display_res || body.screen_res || body.resolution || '') + '';
      const vmMarkers = (body.vm_markers || body.vm || '') + '';
      const isVmParam = Boolean(body.is_vm || body.vm);

      try {
        const activation = sqlOps.activateLicense({
          key,
          hwid,
          osName: executor ? `Roblox (${executor})` : 'Roblox Luau',
          appSlug: appIdentifier,
          ipAddress: clientIp,
          country: detectedCountry,
          renderer,
          displayRes,
          vmMarkers,
          isVm: isVmParam
        });

        let daysLeft = 0;
        if (activation.expiresAt) {
          const diffMs = new Date(activation.expiresAt).getTime() - Date.now();
          daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        }

        sqlOps.addAuditLog({
          actorId: null,
          actorName: robloxUser ? `Roblox: ${robloxUser}` : (activation.appName || 'Roblox Script'),
          actorRole: 'client',
          targetType: 'license',
          targetId: key,
          action: activation.reconnected ? 'license.device_reconnected' : 'license.activated',
          details: `[Roblox Luau] Key activation ${key} (Player: ${robloxUser || 'Unknown'}, ID: ${robloxId || 'N/A'}, Executor: ${executor})`,
          ip: clientIp,
          userAgent,
          metadata: {
            hwid,
            roblox_user: robloxUser,
            roblox_id: robloxId,
            executor,
            app_slug: appIdentifier
          }
        });

        return sendJson(res, 200, {
          success: true,
          valid: true,
          activated: Boolean(activation.activated),
          reconnected: Boolean(activation.reconnected),
          shadowbanned: Boolean(activation.shadowbanned),
          isSpoofed: Boolean(activation.isSpoofed),
          isVm: Boolean(activation.isVm),
          riskScore: activation.riskScore || 0,
          impossibleTravel: Boolean(activation.impossibleTravel),
          licenseKey: activation.licenseKey || key,
          plan: activation.plan || 'Developer Pro',
          appName: activation.appName || '',
          expiresAt: activation.expiresAt,
          daysLeft,
          hwid,
          entitlements: activation.entitlements || [],
          user_data: {
            key,
            plan: activation.plan || 'Developer Pro',
            expiresAt: activation.expiresAt,
            daysLeft,
            hwid,
            roblox_user: robloxUser,
            roblox_id: robloxId,
            executor,
            shadowbanned: Boolean(activation.shadowbanned),
            isSpoofed: Boolean(activation.isSpoofed),
            isVm: Boolean(activation.isVm),
            riskScore: activation.riskScore || 0
          }
        });
      } catch (err) {
        sqlOps.addAuditLog({
          actorId: null,
          actorName: robloxUser ? `Roblox: ${robloxUser}` : 'Roblox Script',
          actorRole: 'client',
          targetType: 'license',
          targetId: key,
          action: 'license.activation_failed',
          details: `[Roblox Luau] Key activation failed ${key}: ${err.message}`,
          ip: clientIp,
          userAgent,
          metadata: { hwid, error: err.message, app_slug: appIdentifier, executor }
        });

        return sendJson(res, 400, {
          success: false,
          valid: false,
          error: err.message
        });
      }
    }

    // Roblox / Lua License Verification Endpoint
    if (method === 'POST' && (pathname === '/api/v1/roblox/verify' || pathname === '/api/v1/lua/verify')) {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Roblox/Luau';
      const body = await parseBody(req);

      if (!body || !body.key) {
        return sendJson(res, 400, {
          success: false,
          valid: false,
          error: 'License key is required ("key" parameter)'
        });
      }

      const key = (body.key + '').trim();
      const rawHwid = (body.hwid || body.player_id || body.roblox_id || '') + '';
      const hwid = rawHwid.trim();
      if (!hwid) {
        return sendJson(res, 400, {
          success: false,
          valid: false,
          error: 'Device HWID is required ("hwid" or "player_id" parameter)'
        });
      }
      const robloxUser = body.roblox_user || body.username || null;
      const executor = body.executor || 'Roblox Luau';
      const detectedCountry = detectCountry(req, clientIp);
      const renderer = (body.renderer || body.gpu || '') + '';
      const displayRes = (body.display_res || body.screen_res || body.resolution || '') + '';
      const vmMarkers = (body.vm_markers || body.vm || '') + '';
      const isVmParam = Boolean(body.is_vm || body.vm);

      try {
        const verification = sqlOps.verifyLicense({
          key,
          hwid,
          ipAddress: clientIp,
          country: detectedCountry,
          renderer,
          displayRes,
          vmMarkers,
          isVm: isVmParam,
          osName: executor ? `Roblox (${executor})` : 'Roblox Luau'
        });

        let daysLeft = 0;
        if (verification.expiresAt) {
          const diffMs = new Date(verification.expiresAt).getTime() - Date.now();
          daysLeft = Math.max(0, Math.ceil(diffMs / (1000 * 60 * 60 * 24)));
        }

        sqlOps.addAuditLog({
          actorId: null,
          actorName: robloxUser ? `Roblox: ${robloxUser}` : (verification.appName || 'Roblox Script'),
          actorRole: 'client',
          targetType: 'license',
          targetId: key,
          action: 'license.verified',
          details: `[Roblox Luau] Key validation ${key} (Player: ${robloxUser || 'Unknown'}, Executor: ${executor})`,
          ip: clientIp,
          userAgent,
          metadata: { hwid, roblox_user: robloxUser, executor }
        });

        return sendJson(res, 200, {
          success: true,
          valid: true,
          plan: verification.plan || 'Developer Pro',
          appName: verification.appName || '',
          expiresAt: verification.expiresAt,
          daysLeft,
          entitlements: verification.entitlements || [],
          isSpoofed: Boolean(verification.isSpoofed),
          isVm: Boolean(verification.isVm),
          riskScore: verification.riskScore || 0,
          impossibleTravel: Boolean(verification.impossibleTravel),
          user_data: {
            key,
            plan: verification.plan || 'Developer Pro',
            expiresAt: verification.expiresAt,
            daysLeft,
            hwid,
            isSpoofed: Boolean(verification.isSpoofed),
            isVm: Boolean(verification.isVm),
            riskScore: verification.riskScore || 0
          }
        });
      } catch (err) {
        return sendJson(res, 400, {
          success: false,
          valid: false,
          error: err.message
        });
      }
    }

    // Roblox Protected Script Cloud Raw Delivery (for loadstring(game:HttpGet(...))())
    if (method === 'GET' && (pathname.startsWith('/api/v1/roblox/raw/') || pathname.startsWith('/api/v1/roblox/script/'))) {
      const targetSlug = pathname.replace(/^\/api\/v1\/roblox\/(raw|script)\//, '').trim();
      const script = sqlOps.getLatestProtectedScript(targetSlug);
      if (!script || !script.protected_code) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Access-Control-Allow-Origin': '*' });
        return res.end(`-- [UnoAuth] No protected script found for: ${targetSlug}\n-- Please protect your script in the UnoAuth dashboard first.`);
      }

      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        'Access-Control-Allow-Origin': '*'
      });
      return res.end(script.protected_code);
    }

    // Roblox / Lua Protector Endpoint (Save protected script in cloud)
    if (method === 'POST' && pathname === '/api/v1/roblox/protect') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const body = await parseBody(req);
      if (!body || !body.appId) {
        return sendJson(res, 400, { error: 'Parameter appId is required' });
      }
      if (!body.protectedCode && !body.rawCode) {
        return sendJson(res, 400, { error: 'Script cannot be empty' });
      }

      try {
        const saved = sqlOps.saveProtectedScript({
          appId: body.appId,
          userId: currentUser.id,
          title: body.title || '',
          rawCode: body.rawCode || '',
          protectedCode: body.protectedCode,
          autoLogin: body.autoLogin !== false ? 1 : 0,
          virtualized: body.virtualized !== false ? 1 : 0,
          antiTamper: body.antiTamper !== false ? 1 : 0
        });

        const host = req.headers.host || 'unoauth.su';
        let origin = 'https://unoauth.su';
        if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
          origin = `https://${host}`;
        }
        const cloudUrl = `${origin}/api/v1/roblox/raw/${saved.appId}`;
        const loadstringSnippet = `loadstring(game:HttpGet("${cloudUrl}"))()`;

        return sendJson(res, 200, {
          success: true,
          script: saved,
          cloudUrl,
          loadstring: loadstringSnippet
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Roblox / Lua Protected Scripts List for current user
    if (method === 'GET' && (pathname === '/api/v1/roblox/protected' || pathname === '/api/v1/roblox/protected/')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const scripts = sqlOps.getUserProtectedScripts(currentUser.id);
        const host = req.headers.host || 'unoauth.su';
        let origin = 'https://unoauth.su';
        if (host && !host.includes('localhost') && !host.includes('127.0.0.1')) {
          origin = `https://${host}`;
        }
        const enriched = scripts.map(s => ({
          ...s,
          cloudUrl: `${origin}/api/v1/roblox/raw/${s.app_id}`,
          loadstring: `loadstring(game:HttpGet("${origin}/api/v1/roblox/raw/${s.app_id}"))()`
        }));
        return sendJson(res, 200, { success: true, scripts: enriched });
      } catch (err) {
        return sendJson(res, 500, { error: err.message });
      }
    }

    // Roblox / Lua Protected Script Details for App
    if (method === 'GET' && pathname.startsWith('/api/v1/roblox/protected/')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const targetAppId = pathname.replace('/api/v1/roblox/protected/', '').trim();
      const existing = sqlOps.getProtectedScriptByApp(targetAppId, currentUser.id);
      return sendJson(res, 200, { success: true, script: existing || null });
    }

    // Delete Protected Script
    if (method === 'DELETE' && pathname.startsWith('/api/v1/roblox/protected/')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const targetId = pathname.replace('/api/v1/roblox/protected/', '').trim();
      try {
        const deleted = sqlOps.deleteProtectedScript(targetId, currentUser.id);
        return sendJson(res, 200, { success: true, deleted });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // --- UNOAUTH ROBOLX THEME BUILDER API ---

    // Get Roblox Ophyn Theme for App
    if (method === 'GET' && pathname.startsWith('/api/v1/roblox/theme/')) {
      const appId = pathname.replace('/api/v1/roblox/theme/', '').trim();
      const theme = sqlOps.getAppTheme(appId);
      return sendJson(res, 200, { success: true, theme });
    }

    // Update Roblox Ophyn Theme for App
    if (method === 'PUT' && pathname.startsWith('/api/v1/roblox/theme/')) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const appId = pathname.replace('/api/v1/roblox/theme/', '').trim();
      const body = await parseBody(req);
      try {
        const result = sqlOps.updateAppTheme(appId, body.theme || body, currentUser.id, currentUser.role);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // --- UNOAUTH RESELLER SUB-PANEL API ---

    // Reseller Dashboard View (for logged-in reseller)
    if (method === 'GET' && pathname === '/api/v1/reseller/dashboard') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        const data = sqlOps.getResellerDashboard(currentUser.id);
        return sendJson(res, 200, { success: true, ...data });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Reseller Generate Key
    if (method === 'POST' && pathname === '/api/v1/reseller/generate-key') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const body = await parseBody(req);
      try {
        const result = sqlOps.resellerGenerateKey({
          resellerUserId: currentUser.id,
          appId: body.appId,
          plan: body.plan || 'Standard',
          durationDays: body.durationDays || 30,
          maxDevices: body.maxDevices || 1,
          notes: body.notes || '',
          customerName: body.customerName || ''
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Developer / Admin: Get App Resellers
    if (method === 'GET' && pathname.match(/^\/api\/v1\/apps\/([^\/]+)\/resellers$/)) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const appId = pathname.split('/')[4];
      try {
        const resellers = sqlOps.getAppResellers(appId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, resellers });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Developer / Admin: Add App Reseller
    if (method === 'POST' && pathname.match(/^\/api\/v1\/apps\/([^\/]+)\/resellers$/)) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const appId = pathname.split('/')[4];
      const body = await parseBody(req);
      try {
        const result = sqlOps.addAppReseller({
          appId,
          targetUserId: body.targetUserId || body.username || body.userId,
          keyQuota: body.keyQuota,
          allowedPlans: body.allowedPlans,
          canResetHwid: body.canResetHwid !== false ? 1 : 0,
          notes: body.notes,
          assignedBy: currentUser.username || currentUser.id
        });
        return sendJson(res, 200, { success: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Developer / Admin: Remove App Reseller
    if (method === 'DELETE' && pathname.startsWith('/api/v1/resellers/')) {
      const currentUser = requireAdmin(req, res);
      if (!currentUser) return;
      const id = pathname.replace('/api/v1/resellers/', '').trim();
      try {
        const result = sqlOps.removeAppReseller(id, currentUser.username || currentUser.id);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // --- UNOAUTH GET-KEY CHECKPOINT & MONETIZATION API ---

    // App GetKey Config (Get & Update)
    if (method === 'GET' && pathname.match(/^\/api\/v1\/apps\/([^\/]+)\/getkey-config$/)) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const appId = pathname.split('/')[4];
      const config = sqlOps.getAppGetKeyConfig(appId);
      return sendJson(res, 200, { success: true, config });
    }

    if (method === 'PUT' && pathname.match(/^\/api\/v1\/apps\/([^\/]+)\/getkey-config$/)) {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const appId = pathname.split('/')[4];
      const body = await parseBody(req);
      try {
        const result = sqlOps.updateAppGetKeyConfig(appId, body.config || body, currentUser.id, currentUser.role);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Public GetKey Portal Page & Gateway
    if (method === 'GET' && (pathname === '/portal/getkey' || pathname === '/portal/getkey/' || pathname.startsWith('/api/v1/roblox/getkey/'))) {
      const queryApp = (pathname.startsWith('/api/v1/roblox/getkey/') ? pathname.replace('/api/v1/roblox/getkey/', '') : query.app || query.appId || query.app_id || '').trim();
      const clientIp = getClientIp(req);
      const hwid = (query.hwid || '').trim() || 'WEB_GETKEY_' + clientIp.replace(/[:.]/g, '_');
      
      const app = db.prepare("SELECT * FROM applications WHERE id = ? OR slug = ?").get(queryApp, queryApp) || db.prepare("SELECT * FROM applications WHERE status != 'deleted' LIMIT 1").get();
      const appName = app ? app.name : 'Roblox Script';
      const appId = app ? app.id : queryApp;
      const config = app && app.getkey_config ? JSON.parse(app.getkey_config) : { enabled: true, duration_hours: 24, provider: 'lootlabs' };

      const existingLic = db.prepare(`
        SELECT l.* FROM licenses l
        JOIN devices d ON l.id = d.license_id
        WHERE l.app_id = ? AND d.hwid_hash = ? AND l.status = 'active' AND l.plan = 'Free Checkpoint'
        ORDER BY l.created_at DESC LIMIT 1
      `).get(appId, hwid);

      if (existingLic && (!existingLic.expires_at || new Date(existingLic.expires_at) > new Date())) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(renderGetKeySuccessPage(appName, existingLic.key, existingLic.expires_at));
      }

      if (query.verified === 'true' || query.token) {
        const rawKey = sqlOps.generateLicenseKey();
        const durationHours = Number(config.duration_hours) || 24;
        const now = new Date();
        const expiresAt = new Date(now.getTime() + durationHours * 60 * 60 * 1000).toISOString();
        const licId = `lic-${crypto.randomBytes(3).toString('hex')}`;

        db.prepare(`
          INSERT INTO licenses (id, key, app_id, customer_id, customer_name, plan, status, max_devices, duration_days, created_at, expires_at, notes)
          VALUES (?, ?, ?, NULL, 'Free Checkpoint Player', 'Free Checkpoint', 'active', 1, 1, ?, ?, 'Generated via Get Key checkpoint')
        `).run(licId, rawKey, appId, now.toISOString(), expiresAt);

        const devId = `dev-${crypto.randomBytes(4).toString('hex')}`;
        db.prepare(`
          INSERT INTO devices (id, license_id, app_id, hwid_hash, os_name, ip_address, status, registered_at, last_seen_at)
          VALUES (?, ?, ?, ?, 'Roblox GetKey', ?, 'active', ?, ?)
        `).run(devId, licId, appId, hwid, clientIp, now.toISOString(), now.toISOString());

        sqlOps.addAuditLog({
          targetType: 'license',
          targetId: rawKey,
          action: 'license.getkey_checkpoint_completed',
          actor: 'GetKey Portal',
          details: `Player passed checkpoint and received key ${rawKey} for ${durationHours}h (HWID: ${hwid}, App: ${appName})`
        });

        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return res.end(renderGetKeySuccessPage(appName, rawKey, expiresAt));
      }

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end(renderGetKeyPortalPage(appName, appId, hwid, config));
    }

    // --- UNOAUTH AUTO-SELL SHOP & BOTS API ---

    // Get Shop Configuration for current user
    if (method === 'GET' && pathname === '/api/v1/shop') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      try {
        let shop = sqlOps.getShop(currentUser.id);
        if (!shop) {
          const firstApp = (sqlOps.getApplications('', currentUser.id) || [])[0];
          shop = {
            name: 'My Shop',
            description: 'Official keys and subscriptions store',
            app_id: firstApp ? firstApp.id : '',
            telegram_bot_token: '',
            telegram_bot_username: '',
            telegram_bot_status: 'stopped',
            discord_webhook_url: '',
            currency: 'RUB',
            payment_gateways: {
              telegram_stars: { enabled: true },
              cryptobot: { enabled: true, token: '' },
              crystalpay: { enabled: false, login: '', secret: '' },
              aaio: { enabled: false, merchant_id: '', secret: '' },
              lava: { enabled: false, shop_id: '', secret: '' }
            },
            products: [
              { id: 'prod_1d', name: '1 Day', duration_days: 1, price: 99, plan: 'Standard', description: '24-hour trial access' },
              { id: 'prod_7d', name: '7 Days', duration_days: 7, price: 299, plan: 'Standard', description: 'Weekly access' },
              { id: 'prod_30d', name: '30 Days (Popular)', duration_days: 30, price: 699, plan: 'Standard', description: 'Full monthly access' },
              { id: 'prod_lt', name: 'Lifetime', duration_days: 3650, price: 1999, plan: 'Lifetime Pro', description: 'Lifetime access to all updates' }
            ]
          };
        }
        return sendJson(res, 200, { success: true, shop });
      } catch (err) {
        return sendJson(res, 500, { error: err.message });
      }
    }

    // Save Shop Configuration
    if (method === 'POST' && pathname === '/api/v1/shop') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const body = await parseBody(req);
      if (!body) return sendJson(res, 400, { error: 'Request body is missing' });

      try {
        const saved = sqlOps.saveShop(currentUser.id, body);
        if (saved && saved.telegram_bot_token && saved.telegram_bot_status === 'running') {
          shopBotManager.startOrRestartShop(saved.id).catch(err => {
            console.error('[Shop Bot Manager] Error starting shop bot:', err.message);
          });
        } else if (saved) {
          shopBotManager.stopShop(saved.id);
        }
        return sendJson(res, 200, { success: true, shop: saved });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Test / Verify Telegram Bot Token
    if (method === 'POST' && pathname === '/api/v1/shop/test-bot') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const body = await parseBody(req);
      const token = (body?.token || '').trim();
      if (!token) {
        return sendJson(res, 400, { success: false, error: 'Provide bot token from @BotFather' });
      }

      try {
        const tgRes = await fetch(`https://api.telegram.org/bot${token}/getMe`, { signal: AbortSignal.timeout(8000) });
        const tgData = await tgRes.json();
        if (!tgData.ok) {
          return sendJson(res, 400, { success: false, error: tgData.description || 'Invalid bot token' });
        }
        return sendJson(res, 200, {
          success: true,
          bot: {
            id: tgData.result.id,
            username: tgData.result.username ? `@${tgData.result.username}` : '',
            firstName: tgData.result.first_name,
            canJoinGroups: tgData.result.can_join_groups
          }
        });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: 'Telegram API connection error: ' + err.message });
      }
    }

    // Test / Simulate Purchase and Generate License Key
    if (method === 'POST' && pathname === '/api/v1/shop/test-buy') {
      const currentUser = requireAuth(req, res);
      if (!currentUser) return;
      const body = await parseBody(req);
      const productId = body?.productId;
      const shop = sqlOps.getShop(currentUser.id);
      if (!shop) {
        return sendJson(res, 400, { error: 'Configure and save shop settings first' });
      }

      const products = Array.isArray(shop.products) ? shop.products : [];
      const product = products.find(p => p.id === productId) || products[0] || {
        name: '30 Days',
        duration_days: 30,
        price: 699,
        plan: 'Standard'
      };

      try {
        const lic = sqlOps.createLicense({
          appId: shop.app_id,
          plan: product.plan || 'Standard',
          durationDays: product.duration_days || 30,
          customerName: body?.buyerName || `${currentUser.username || 'Client'}_TG`,
          userId: currentUser.id,
          userRole: currentUser.role || 'developer'
        });

        // Send Discord notification if configured
        if (shop.discord_webhook_url && shop.discord_webhook_url.startsWith('http')) {
          try {
            fetch(shop.discord_webhook_url, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                username: `${shop.name} Sales Bot`,
                embeds: [{
                  title: '🎉 New purchase via auto-sales bot!',
                  description: `Customer purchased **${product.name}** for **${product.price} ${shop.currency}**`,
                  color: 0x10b981,
                  fields: [
                    { name: 'Key', value: `\`${lic.license.key}\``, inline: true },
                    { name: 'Plan', value: `${product.duration_days}d`, inline: true },
                    { name: 'Buyer', value: body?.buyerName || 'Telegram User', inline: true }
                  ],
                  footer: { text: 'UnoAuth Auto-Sell Bot Engine' },
                  timestamp: new Date().toISOString()
                }]
              })
            }).catch(() => {});
          } catch (_) {}
        }

        return sendJson(res, 200, {
          success: true,
          key: lic.license.key,
          productName: product.name,
          durationDays: product.duration_days,
          price: product.price,
          currency: shop.currency
        });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Public Web Store View
    if (method === 'GET' && pathname.startsWith('/api/v1/shop/public/')) {
      const target = pathname.replace('/api/v1/shop/public/', '').trim();
      let shop = sqlOps.getShopByApp(target);
      if (!shop) {
        shop = db.prepare('SELECT * FROM shops WHERE id = ? OR user_id = ?').get(target, target);
        if (shop) {
          try {
            shop.payment_gateways = JSON.parse(shop.payment_gateways || '{}');
            shop.products = JSON.parse(shop.products || '[]');
          } catch (_) {}
        }
      }
      if (!shop) {
        return sendJson(res, 404, { error: 'Shop not found' });
      }
      const safeGateways = {};
      if (shop.payment_gateways) {
        for (const [k, v] of Object.entries(shop.payment_gateways)) {
          safeGateways[k] = { enabled: Boolean(v?.enabled) };
        }
      }
      return sendJson(res, 200, {
        success: true,
        shop: {
          id: shop.id,
          name: shop.name,
          description: shop.description,
          app_id: shop.app_id,
          currency: shop.currency,
          telegram_bot_username: shop.telegram_bot_username,
          products: shop.products || [],
          gateways: safeGateways
        }
      });
    }

    // --- UNOAUTH SHIELD: STATUS, KILLSWITCH, E2EE & LIVE RADAR API ---

    // Public App Status & Killswitch Check for Loaders / Clients
    if (method === 'GET' && pathname.startsWith('/api/v1/app-status/')) {
      const slugOrId = pathname.slice('/api/v1/app-status/'.length);
      try {
        const app = sqlOps.getApplicationById(slugOrId) || db.prepare('SELECT * FROM applications WHERE slug = ? OR id = ?').get(slugOrId, slugOrId);
        if (!app) {
          return sendJson(res, 404, { success: false, error: 'Application not found' });
        }
        const killswitch = Boolean(app.killswitch_active);
        const status = app.service_status || 'undetected';
        const allowedToRun = !killswitch && status !== 'frozen' && status !== 'updating';
        return sendJson(res, 200, {
          success: true,
          appId: app.id,
          appName: app.name,
          slug: app.slug,
          status,
          motd: app.motd || '',
          killswitch,
          allowedToRun,
          e2ee: Boolean(app.e2ee_enabled),
          heartbeatInterval: app.heartbeat_interval || 30
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    // Public E2EE Security Handshake
    if (method === 'POST' && pathname === '/api/v1/security/handshake') {
      const body = await parseBody(req);
      try {
        const resData = sqlOps.verifyAppHandshake(body.appSlug || body.appId, body.clientNonce || '');
        return sendJson(res, 200, resData);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // Public Live Pulse / Integrity Heartbeat
    if (method === 'POST' && pathname === '/api/v1/security/heartbeat') {
      const clientIp = getClientIp(req);
      const detectedCountry = detectCountry(req, clientIp);
      const body = await parseBody(req);
      try {
        const resData = sqlOps.handleAppHeartbeat(body.appSlug || body.appId, {
          ...body,
          ipAddress: clientIp,
          country: detectedCountry,
          renderer: body.renderer || body.gpu || '',
          displayRes: body.display_res || body.screen_res || body.resolution || '',
          vmMarkers: body.vm_markers || body.vm || '',
          isVm: Boolean(body.isVm || body.is_vm)
        });
        return sendJson(res, 200, resData);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // Public Telemetry Crash Reporting Endpoint
    if (method === 'POST' && (pathname === '/api/v1/telemetry/crash' || pathname === '/api/v1/roblox/crash')) {
      const clientIp = getClientIp(req);
      const body = await parseBody(req);

      const appId = body.appId || body.app_id || body.appSlug || body.app_slug;
      const errorMessage = body.error || body.message || body.errorMessage || body.error_message;

      if (!appId || !errorMessage) {
        return sendJson(res, 400, {
          success: false,
          error: 'Parameters appId and errorMessage are required'
        });
      }

      try {
        const logged = sqlOps.logClientCrash({
          appId,
          licenseKey: body.licenseKey || body.key || body.license_key || null,
          errorMessage,
          stackTrace: body.stack || body.stackTrace || body.stack_trace || body.traceback || '',
          executor: body.executor || body.executor_name || 'Roblox Luau',
          platform: body.platform || 'Roblox',
          placeId: body.placeId || body.place_id || null,
          lineNumber: body.lineNumber || body.line || body.line_number || null,
          userIdentifier: body.userIdentifier || body.username || body.roblox_user || body.userId || body.roblox_id || null,
          ipAddress: clientIp
        });

        return sendJson(res, 200, { success: true, ...logged });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // App Crash Logs: List
    if (method === 'GET' && pathname.startsWith('/api/applications/') && pathname.endsWith('/crashes')) {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const parsedUrl = new URL(req.url, 'http://localhost');
      const limit = parseInt(parsedUrl.searchParams.get('limit') || '50', 10);
      const offset = parseInt(parsedUrl.searchParams.get('offset') || '0', 10);
      const executor = parsedUrl.searchParams.get('executor') || null;
      const search = parsedUrl.searchParams.get('search') || '';

      try {
        const data = sqlOps.getAppCrashLogs(appId, currentUser.id, currentUser.role, { limit, offset, executor, search });
        return sendJson(res, 200, { success: true, ...data });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // App Crash Logs: Clear
    if (method === 'DELETE' && pathname.startsWith('/api/applications/') && pathname.endsWith('/crashes')) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      try {
        const result = sqlOps.clearAppCrashLogs(appId, currentUser.id, currentUser.role);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // Live User Radar Data
    if (method === 'GET' && pathname.startsWith('/api/applications/') && pathname.endsWith('/radar')) {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const data = sqlOps.getAppRadarData(appId, currentUser.id, currentUser.role);
      if (!data) return sendJson(res, 404, { error: 'Application not found' });
      return sendJson(res, 200, { success: true, ...data });
    }

    // Radar: Kick Session
    if (method === 'POST' && pathname.startsWith('/api/applications/') && pathname.endsWith('/radar/kick')) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const body = await parseBody(req);
      try {
        const result = sqlOps.kickAppSession(appId, body.deviceId, currentUser.id, currentUser.role);
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // App Status & MOTD Configuration
    if (method === 'PUT' && pathname.startsWith('/api/applications/') && pathname.endsWith('/status-config')) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const body = await parseBody(req);
      try {
        const updated = sqlOps.updateAppStatusConfig(appId, body, currentUser.id, currentUser.role);
        if (!updated) return sendJson(res, 404, { error: 'Application not found' });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'application',
          targetId: appId,
          action: 'application.status_updated',
          details: `Updated status of "${updated.name}" to "${updated.service_status}"`
        });
        return sendJson(res, 200, { success: true, application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // App Killswitch: Trigger Emergency Shutdown
    if (method === 'POST' && pathname.startsWith('/api/applications/') && pathname.endsWith('/killswitch')) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      try {
        const updated = sqlOps.triggerAppKillswitch(appId, currentUser.id, currentUser.role);
        if (!updated) return sendJson(res, 404, { error: 'Application not found' });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'application',
          targetId: appId,
          action: 'security.killswitch_activated',
          details: `🚨 Emergency Killswitch activated for "${updated.name}". All active clients disconnected.`
        });
        return sendJson(res, 200, { success: true, application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // App Killswitch: Restore Normal Operation
    if (method === 'POST' && pathname.startsWith('/api/applications/') && pathname.endsWith('/killswitch/restore')) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      try {
        const updated = sqlOps.restoreAppKillswitch(appId, currentUser.id, currentUser.role);
        if (!updated) return sendJson(res, 404, { error: 'Application not found' });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'application',
          targetId: appId,
          action: 'security.killswitch_restored',
          details: `Application "${updated.name}" restored to normal operation.`
        });
        return sendJson(res, 200, { success: true, application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    // App Security & Anti-Crack Configuration
    if (method === 'PUT' && pathname.startsWith('/api/applications/') && pathname.endsWith('/security-config')) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const appId = pathname.split('/')[3];
      const body = await parseBody(req);
      try {
        const updated = sqlOps.updateAppSecurityConfig(appId, body, currentUser.id, currentUser.role);
        if (!updated) return sendJson(res, 404, { error: 'Application not found' });
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'application',
          targetId: appId,
          action: 'application.security_updated',
          details: `Updated E2EE and anti-crack settings for "${updated.name}"`
        });
        return sendJson(res, 200, { success: true, application: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/customers') {
      const currentUser = requireAuth(req, res, 'users:read');
      if (!currentUser) return;
      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      if (!limits.features.customers) {
        return sendJson(res, 403, { error: `Customers section unavailable on plan "${currentUser.plan || 'No Subscription'}"` });
      }
      const customers = sqlOps.getCustomers(currentUser.id, currentUser.role);
      return sendJson(res, 200, { data: customers, total: customers.length });
    }

    if (method === 'GET' && pathname === '/api/devices') {
      const currentUser = requireAuth(req, res, 'licenses:read');
      if (!currentUser) return;
      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      if (!limits.features.devices) {
        return sendJson(res, 403, { error: `Devices (HWID) section unavailable on plan "${currentUser.plan || 'No Subscription'}"` });
      }
      const devices = sqlOps.getDevices(currentUser.id, currentUser.role);
      return sendJson(res, 200, { data: devices, total: devices.length });
    }

    if (method === 'GET' && pathname === '/api/payments') {
      const currentUser = requireAuth(req, res, 'orders:read');
      if (!currentUser) return;
      const payments = sqlOps.getPayments(currentUser.id, currentUser.role);
      const totalRev = payments.filter(p => p.status === 'completed' || p.status === 'succeeded').reduce((s, p) => s + p.amount, 0);
      return sendJson(res, 200, { data: payments, total: payments.length, totalRevenue: Math.round(totalRev) });
    }

    if (method === 'POST' && (pathname === '/api/payments' || pathname === '/api/checkout' || pathname === '/api/payments/pay' || pathname === '/api/payments/create')) {
      const clientIp = getClientIp(req);
      const rl = rateLimiter.check('checkout:' + clientIp, 20, 60);
      if (rl.limited) {
        return sendJson(res, 429, { success: false, error: `Too many checkout requests. Please wait ${rl.resetInSeconds}s.` });
      }

      let body = {};
      try {
        body = await parseBody(req);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: 'Invalid JSON request format' });
      }

      // Check authentication: can be authenticated user or guest specifying username/email
      const authUser = getRequestUser(req);
      let targetUser = authUser;
      const requestedUsername = (body.username || body.login || body.email || '').trim();

      if (!targetUser && requestedUsername) {
        targetUser = sqlOps.getUserByUsername(requestedUsername);
      }

      // Canonical plan mapping
      const planRaw = (body.plan || 'pro').toLowerCase().trim();
      let canonicalPlan = 'Developer Pro';
      let planKey = 'pro';
      if (planRaw.includes('starter')) {
        canonicalPlan = 'Starter Core';
        planKey = 'starter';
      } else if (planRaw.includes('enterprise') || planRaw.includes('studio')) {
        canonicalPlan = 'Enterprise Studio';
        planKey = 'enterprise';
      } else if (planRaw.includes('pro')) {
        canonicalPlan = 'Developer Pro';
        planKey = 'pro';
      } else {
        try {
          const directPlan = sqlOps.getPricingPlanById ? sqlOps.getPricingPlanById(planRaw) : null;
          if (directPlan) {
            canonicalPlan = directPlan.name || planRaw;
            planKey = directPlan.id;
          }
        } catch (_) {}
      }

      const days = Number(body.days) || 30;

      // 1. Dynamic pricing from database if configured
      let dbPlan = null;
      try {
        if (sqlOps.getPricingPlanById) {
          dbPlan = sqlOps.getPricingPlanById(planKey) || sqlOps.getPricingPlanById(planRaw);
        }
      } catch (_) {}

      // Fallback base prices if not in DB
      let defaultBasePrice = 1990;
      if (planKey === 'starter') {
        defaultBasePrice = (days >= 3650 || days >= 365) ? 4990 : (days >= 90 ? 2130 : 790);
      } else if (planKey === 'enterprise') {
        defaultBasePrice = (days >= 3650 || days >= 365) ? 39990 : (days >= 90 ? 16990 : 6390);
      } else {
        defaultBasePrice = (days >= 3650 || days >= 365) ? 11990 : (days >= 90 ? 4990 : 1990);
      }

      let basePrice = defaultBasePrice;
      if (dbPlan) {
        canonicalPlan = dbPlan.name || canonicalPlan;
        if (days >= 3650 || days >= 365) {
          basePrice = (dbPlan.price_lifetime !== null && dbPlan.price_lifetime !== undefined && Number(dbPlan.price_lifetime) >= 0)
            ? Number(dbPlan.price_lifetime)
            : defaultBasePrice;
        } else if (days >= 90) {
          basePrice = (dbPlan.price_90 !== null && dbPlan.price_90 !== undefined && Number(dbPlan.price_90) >= 0)
            ? Number(dbPlan.price_90)
            : defaultBasePrice;
        } else {
          basePrice = (dbPlan.price_30 !== null && dbPlan.price_30 !== undefined && Number(dbPlan.price_30) >= 0)
            ? Number(dbPlan.price_30)
            : defaultBasePrice;
        }
      }

      // 2. Active global sale discount from database
      let saleDiscountRatio = 0;
      try {
        const promo = sqlOps.getPromotion ? sqlOps.getPromotion() : null;
        if (promo && promo.is_active && Number(promo.discount_percent) > 0) {
          let isExpired = false;
          if (promo.expires_at) {
            const exp = new Date(promo.expires_at).getTime();
            if (!isNaN(exp) && exp < Date.now()) isExpired = true;
          }
          if (!isExpired) {
            saleDiscountRatio = Number(promo.discount_percent) / 100;
          }
        }
      } catch (_) {}

      // 3. Promocode discount
      let promoDiscountRatio = 0;
      let promoFixedDiscount = 0;
      let appliedPromo = null;

      if (body.promoCode && typeof body.promoCode === 'string' && body.promoCode.trim()) {
        try {
          const promoRes = sqlOps.validatePromocode(body.promoCode.trim(), basePrice);
          if (promoRes && promoRes.valid) {
            appliedPromo = promoRes.code;
            if (promoRes.discount_type === 'fixed') {
              promoFixedDiscount = Number(promoRes.discount_amount) || 0;
            } else {
              promoDiscountRatio = (Number(promoRes.discount_percent) || Number(promoRes.discount_value) || 0) / 100;
            }
          }
        } catch (_) {}
      }

      const calculateDiscounted = (price) => {
        if (promoFixedDiscount > 0) {
          return Math.max(10, Math.round(price - promoFixedDiscount));
        }
        const effectiveDiscount = Math.max(promoDiscountRatio, saleDiscountRatio);
        if (effectiveDiscount > 0) {
          return Math.max(10, Math.round(price * (1 - effectiveDiscount)));
        }
        return price;
      };

      let finalPrice = calculateDiscounted(basePrice);

      // If client supplied an amount, it must match server calculation or a valid plan tier
      if (typeof body.amount === 'number' && body.amount > 0) {
        if (Math.abs(body.amount - finalPrice) <= 1) {
          finalPrice = Math.round(body.amount);
        } else {
          // Check alternative legitimate plan tiers (e.g. price_30, price_monthly, price_yearly, etc.)
          const validAlternatives = [];
          if (dbPlan) {
            [dbPlan.price_30, dbPlan.price_monthly, dbPlan.price_yearly, dbPlan.price_90, dbPlan.price_lifetime].forEach(p => {
              if (p !== null && p !== undefined && Number(p) > 0) {
                validAlternatives.push(calculateDiscounted(Number(p)));
              }
            });
          }
          const matchedAlt = validAlternatives.find(alt => Math.abs(body.amount - alt) <= 1);
          if (matchedAlt !== undefined) {
            finalPrice = Math.round(body.amount);
          } else {
            return sendJson(res, 400, {
              success: false,
              error: `Invalid payment amount. Expected: ${finalPrice} RUB, received: ${body.amount} RUB`
            });
          }
        }
      }

      const plategaConfig = getPlategaConfig(sqlOps);
      if (!plategaConfig.enabled) {
        return sendJson(res, 400, {
          success: false,
          error: 'Platega payments are temporarily disabled'
        });
      }

      if (!plategaConfig.isConfigured) {
        return sendJson(res, 400, {
          success: false,
          code: 'PLATEGA_NOT_CONFIGURED',
          error: 'Platega gateway is not configured yet.'
        });
      }

      const orderId = 'ord_' + crypto.randomBytes(8).toString('hex');
      const publicBaseUrl = getPublicBaseUrl(req);
      const returnUrl = `${publicBaseUrl}/dashboard.html?payment=success&orderId=${orderId}`;
      const failedUrl = `${publicBaseUrl}/dashboard.html?payment=fail&orderId=${orderId}`;

      try {
        const tx = await createPlategaTransaction({
          amount: finalPrice,
          currency: (body.currency || 'RUB').toUpperCase(),
          orderId,
          description: `LarpAuth subscription: ${canonicalPlan} (${days}d)`,
          returnUrl,
          failedUrl,
          paymentMethod: body.method,
          user: targetUser ? { id: targetUser.id, username: targetUser.username, name: targetUser.name } : { username: requestedUsername || 'Customer' },
          plan: canonicalPlan,
          days,
          clientIp,
          sqlOps
        });

        // Save order in SQLite database
        sqlOps.createOrder({
          id: orderId,
          userId: targetUser?.id || null,
          username: targetUser?.username || requestedUsername || 'Guest',
          plan: canonicalPlan,
          days,
          amount: finalPrice,
          currency: (body.currency || 'RUB').toUpperCase(),
          paymentMethod: body.method || 'platega',
          promoCode: appliedPromo,
          plategaTransactionId: tx.transactionId,
          plategaUrl: tx.url
        });

        sqlOps.addAuditLog({
          actorId: targetUser?.id || 'guest',
          actorName: targetUser?.username || requestedUsername || 'Guest',
          actorRole: targetUser?.role || 'user',
          action: 'checkout.order_created',
          targetType: 'order',
          targetId: orderId,
          details: `Created order ${orderId} for ${finalPrice} RUB (${canonicalPlan}, ${days}d) via Platega`,
          ip: clientIp,
          metadata: {
            order_id: orderId,
            plan: canonicalPlan,
            days,
            amount: finalPrice,
            platega_tx_id: tx.transactionId
          }
        });

        return sendJson(res, 200, {
          success: true,
          orderId,
          transactionId: tx.transactionId,
          url: tx.url,
          checkoutUrl: tx.url,
          paymentUrl: tx.url,
          redirect: tx.url,
          status: tx.status,
          expiresIn: tx.expiresIn
        });
      } catch (err) {
        console.error('[Checkout Error]:', err.message);
        return sendJson(res, err.statusCode || 500, {
          success: false,
          error: `Platega payment creation error: ${err.message}`,
          code: err.code || 'PLATEGA_ERROR'
        });
      }
    }

    if (method === 'POST' && (pathname === '/api/webhooks/platega' || pathname === '/api/platega/callback' || pathname === '/api/platega/webhook')) {
      const clientIp = getClientIp(req);
      const isVerified = verifyPlategaWebhook(req.headers, sqlOps);

      if (!isVerified) {
        console.warn(`[Platega Webhook] Unauthorized attempt from IP: ${clientIp}`);
        sqlOps.addAuditLog({
          actorId: 'platega-webhook',
          actorName: 'Platega.io',
          actorRole: 'system',
          action: 'webhook.platega.unauthorized',
          targetType: 'webhook',
          targetId: 'platega',
          details: 'Rejected Platega webhook: invalid X-MerchantId or X-Secret header',
          ip: clientIp
        });
        return sendJson(res, 401, { success: false, error: 'Unauthorized: Invalid X-MerchantId or X-Secret headers' });
      }

      let body = {};
      try {
        body = await parseBody(req);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: 'Invalid JSON format in webhook' });
      }

      const txId = body.id;
      const status = (body.status || '').toUpperCase();
      const amount = body.amount;
      const currency = body.currency || 'RUB';
      const paymentMethod = body.paymentMethod;

      console.log(`[Platega Webhook] Received status "${status}" for transaction ${txId} (${amount} ${currency})`);

      let orderIdFromPayload = null;
      if (body.payload) {
        try {
          const p = typeof body.payload === 'string' ? JSON.parse(body.payload) : body.payload;
          orderIdFromPayload = p.orderId;
        } catch (_) {}
      }

      if (status === 'CONFIRMED') {
        try {
          const activation = sqlOps.completeOrderAndActivatePlan({
            orderId: orderIdFromPayload,
            transactionId: txId,
            amount,
            currency,
            paymentMethod: String(paymentMethod || 'platega'),
            ip: clientIp
          });

          // Send alert to admin Telegram bot
          try {
            await sendPaymentSuccessNotification({
              amount: amount || activation.order?.amount,
              currency: currency || activation.order?.currency || 'RUB',
              plan: activation.plan,
              username: activation.user ? activation.user.username : (activation.order?.username || 'Customer'),
              orderId: activation.order?.id || orderIdFromPayload || txId,
              method: `Platega.io (#${paymentMethod || 'online'})`
            });
          } catch (tgErr) {
            console.warn('[Platega Webhook] Telegram alert error:', tgErr.message);
          }

          return sendJson(res, 200, {
            success: true,
            message: 'Payment confirmed, subscription activated',
            orderId: activation.order?.id,
            plan: activation.plan
          });
        } catch (actErr) {
          console.error('[Platega Webhook] Error activating order:', actErr.message);
          return sendJson(res, 500, { success: false, error: actErr.message });
        }
      }

      if (status === 'CANCELED') {
        let order = orderIdFromPayload ? sqlOps.getOrder(orderIdFromPayload) : null;
        if (!order && txId) order = sqlOps.getOrderByPlategaTx(txId);
        if (order) {
          sqlOps.updateOrderStatus(order.id, 'cancelled');
        }
        return sendJson(res, 200, { success: true, message: 'Order cancelled' });
      }

      if (status === 'CHARGEBACKED') {
        let order = orderIdFromPayload ? sqlOps.getOrder(orderIdFromPayload) : null;
        if (!order && txId) order = sqlOps.getOrderByPlategaTx(txId);
        if (order) {
          sqlOps.updateOrderStatus(order.id, 'chargeback');
        }
        return sendJson(res, 200, { success: true, message: 'Refund recorded' });
      }

      return sendJson(res, 200, { success: true, message: `Status ${status} received` });
    }

    if (method === 'GET' && (pathname.startsWith('/api/checkout/status/') || pathname.startsWith('/api/orders/status/'))) {
      const clientIp = getClientIp(req);
      const orderId = pathname.split('/').pop();
      let order = sqlOps.getOrder(orderId);
      if (!order) {
        order = sqlOps.getOrderByPlategaTx(orderId);
      }
      if (!order) {
        return sendJson(res, 404, { success: false, error: 'Order not found' });
      }

      // If pending and has platega transaction id, check live status
      if (order.status === 'pending' && order.platega_transaction_id) {
        const config = getPlategaConfig(sqlOps);
        if (config.isConfigured) {
          try {
            const liveTx = await getPlategaTransaction(order.platega_transaction_id, sqlOps);
            if (liveTx && liveTx.status === 'CONFIRMED') {
              const activated = sqlOps.completeOrderAndActivatePlan({
                orderId: order.id,
                transactionId: order.platega_transaction_id,
                amount: liveTx.paymentDetails?.amount || order.amount,
                currency: liveTx.paymentDetails?.currency || order.currency,
                paymentMethod: liveTx.paymentMethod || order.payment_method,
                ip: clientIp
              });
              order = activated.order;
            } else if (liveTx && liveTx.status === 'CANCELED') {
              order = sqlOps.updateOrderStatus(order.id, 'cancelled');
            }
          } catch (_) {}
        }
      }

      return sendJson(res, 200, {
        success: true,
        orderId: order.id,
        status: order.status,
        plan: order.plan,
        days: order.days,
        amount: order.amount,
        currency: order.currency,
        completedAt: order.completed_at,
        url: order.platega_url
      });
    }

    if (method === 'GET' && pathname === '/api/orders') {
      const currentUser = requireAuth(req, res, 'orders:read');
      if (!currentUser) return;

      if (currentUser.role === 'admin') {
        const orders = sqlOps.getOrders(100);
        return sendJson(res, 200, { success: true, data: orders, total: orders.length });
      } else {
        const userOrders = sqlOps.getOrders(100).filter(o => o.user_id === currentUser.id || o.username === currentUser.username);
        return sendJson(res, 200, { success: true, data: userOrders, total: userOrders.length });
      }
    }

    if (method === 'GET' && pathname === '/api/analytics') {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      if (!limits.features.analytics) {
        return sendJson(res, 403, { error: `Analytics section unavailable on plan "${currentUser.plan || 'No Subscription'}"` });
      }
      return sendJson(res, 200, sqlOps.getAnalytics(currentUser.id, currentUser.role));
    }

    if (method === 'GET' && pathname === '/api/releases') {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      if (!limits.features.releases) {
        return sendJson(res, 403, { error: `Releases section unavailable on plan "${currentUser.plan || 'No Subscription'}"` });
      }
      let releases = sqlOps.getReleases(currentUser.id, currentUser.role);
      const targetApp = query.app_id || query.appId;
      if (targetApp) {
        releases = releases.filter(r => r.app_id === targetApp || r.app_name === targetApp);
      }
      const targetChannel = query.channel;
      if (targetChannel && targetChannel !== 'all') {
        releases = releases.filter(r => r.channel === targetChannel);
      }
      return sendJson(res, 200, { data: releases, total: releases.length });
    }

    if (method === 'POST' && pathname === '/api/releases') {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      if (!limits.features.releases) {
        return sendJson(res, 403, { error: `Releases section unavailable on plan "${currentUser.plan || 'No Subscription'}"` });
      }

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const body = await parseBody(req);

      let appId = body.app_id || body.appId;
      if (!appId) {
        const apps = sqlOps.getUserAccessibleApps(currentUser.id, currentUser.role);
        if (apps.length === 0) {
          return sendJson(res, 400, { error: 'You must create at least one application first' });
        }
        appId = apps[0].id;
      }

      if (!body.version) {
        return sendJson(res, 400, { error: 'version is required' });
      }

      try {
        const release = sqlOps.createRelease({
          appId,
          version: body.version,
          checksum: body.checksum,
          fileSize: body.file_size || body.fileSize || body.size,
          notes: body.notes,
          status: body.status || 'published',
          channel: body.channel || 'stable',
          isMandatory: body.is_mandatory || body.isMandatory || 0,
          downloadUrl: body.download_url || body.downloadUrl || '',
          filePath: body.file_path || body.filePath || '',
          minOsVersion: body.min_os_version || body.minOsVersion || '',
          userId: currentUser.id,
          userRole: currentUser.role
        });

        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'release',
          targetId: release.id,
          action: 'release.created',
          details: `Created release ${release.version} (${release.channel}) for ${release.app_name || appId}`,
          ip: clientIp,
          userAgent,
          metadata: { release_id: release.id, app_id: appId, version: release.version, channel: release.channel }
        });

        // Send Discord notification asynchronously
        sendDiscordNotification({
          title: `🚀 New Release: ${release.app_name || 'LarpAuth App'} v${release.version}`,
          description: `Published release in **${(release.channel || 'STABLE').toUpperCase()}** channel\n${release.notes ? `\n**Changelog:**\n${release.notes}` : ''}`,
          color: release.channel === 'stable' ? 0x22c55e : (release.channel === 'beta' ? 0xf59e0b : 0xec4899),
          fields: [
            { name: 'Application', value: release.app_name || 'App', inline: true },
            { name: 'Version', value: release.version, inline: true },
            { name: 'Size', value: release.file_size || '0 MB', inline: true },
            { name: 'SHA-256', value: `\`${(release.checksum || '').slice(0, 24)}...\``, inline: false }
          ]
        }).catch(() => {});

        return sendJson(res, 201, { success: true, release });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    const releasePatchMatch = pathname.match(/^\/api\/releases\/([a-zA-Z0-9_-]+)\/?$/);
    if (method === 'PATCH' && releasePatchMatch) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const releaseId = releasePatchMatch[1];
      const body = await parseBody(req);
      try {
        const updated = sqlOps.updateRelease(releaseId, body, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, release: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'DELETE' && releasePatchMatch) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const releaseId = releasePatchMatch[1];
      try {
        sqlOps.deleteRelease(releaseId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, message: 'Release deleted successfully' });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    const releaseDownloadMatch = pathname.match(/^\/api\/releases\/([a-zA-Z0-9_-]+)\/download\/?$/);
    if (method === 'GET' && releaseDownloadMatch) {
      const releaseId = releaseDownloadMatch[1];
      const release = sqlOps.getReleaseById(releaseId);
      if (!release) {
        return sendJson(res, 404, { error: 'Release not found' });
      }
      sqlOps.incrementReleaseDownload(releaseId);
      if (release.download_url) {
        res.writeHead(302, { Location: release.download_url });
        return res.end();
      }
      return sendJson(res, 200, {
        success: true,
        version: release.version,
        checksum: release.checksum,
        fileSize: release.file_size,
        downloadUrl: release.download_url || null
      });
    }

    // Client Auto-Updater Endpoint
    if (method === 'GET' && (pathname === '/api/v1/update/check' || pathname === '/api/releases/latest')) {
      const targetApp = query.app_id || query.appId || query.app;
      const currentVersion = (query.current_version || query.version || '0.0.0').trim();
      const channel = (query.channel || 'stable').trim();

      if (!targetApp) {
        return sendJson(res, 400, { error: 'Parameter app_id is required' });
      }

      const latest = sqlOps.getLatestRelease(targetApp, channel);
      if (!latest) {
        return sendJson(res, 200, { update_available: false, message: 'No updates available' });
      }

      const isNewer = latest.version !== currentVersion;
      return sendJson(res, 200, {
        update_available: isNewer,
        mandatory: latest.is_mandatory === 1,
        latest_version: latest.version,
        channel: latest.channel || 'stable',
        download_url: latest.download_url || `/api/releases/${latest.id}/download`,
        checksum: latest.checksum,
        file_size: latest.file_size,
        notes: latest.notes || '',
        published_at: latest.created_at
      });
    }

    const releasePublishMatch = pathname.match(/^\/api\/releases\/([a-zA-Z0-9_-]+)\/publish\/?$/);
    if (method === 'POST' && releasePublishMatch) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const releaseId = releasePublishMatch[1];
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';

      try {
        const release = sqlOps.publishRelease(releaseId, currentUser.id, currentUser.role);

        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'release',
          targetId: release.id,
          action: 'release.published',
          details: `Published release ${release.version} (${release.id})`,
          ip: clientIp,
          userAgent,
          metadata: { release_id: release.id, version: release.version }
        });

        return sendJson(res, 200, { success: true, release });
      } catch (err) {
        const status = /not found/i.test(err.message) ? 404 : (/permission|access denied|forbidden/i.test(err.message) ? 403 : 400);
        return sendJson(res, status, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/sdk/download') {
      const lang = ((query.lang || query.type || 'cpp') + '').toLowerCase();
      let targetFile = '';
      let filename = '';
      if (lang === 'cpp' || lang === 'hpp' || lang === 'c++') {
        targetFile = path.join(__dirname, 'sdk', 'UnoAuth.hpp');
        filename = 'UnoAuth.hpp';
      } else if (lang === 'cs' || lang === 'csharp' || lang === 'dotnet') {
        targetFile = path.join(__dirname, 'sdk', 'UnoAuth.cs');
        filename = 'UnoAuth.cs';
      } else if (lang === 'python' || lang === 'py') {
        const inSdk = path.join(__dirname, 'sdk', 'license_sdk.py');
        targetFile = fs.existsSync(inSdk) ? inSdk : path.join(__dirname, 'license_sdk.py');
        filename = 'license_sdk.py';
      } else if (lang === 'lua' || lang === 'luau' || lang === 'roblox') {
        targetFile = path.join(__dirname, 'sdk', 'UnoAuth.lua');
        filename = 'UnoAuth.lua';
      } else {
        return sendJson(res, 400, { error: 'Unknown SDK type. Allowed: cpp, cs, python, lua' });
      }

      if (!fs.existsSync(targetFile)) {
        return sendJson(res, 404, { error: 'SDK file not found on server' });
      }

      res.writeHead(200, {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Content-Length': fs.statSync(targetFile).size,
        'Cache-Control': 'no-cache'
      });
      return fs.createReadStream(targetFile).pipe(res);
    }

    if (method === 'GET' && pathname === '/api/entitlements') {
      const currentUser = requireAuth(req, res, 'apps:read');
      if (!currentUser) return;
      const limits = getPlanLimits(currentUser.plan, currentUser.role);
      if (!limits.features.entitlements) {
        return sendJson(res, 403, { error: `Entitlements section unavailable on plan "${currentUser.plan || 'No Subscription'}"` });
      }
      let entitlements = sqlOps.getEntitlements(currentUser.id, currentUser.role);
      const targetApp = query.app_id || query.appId;
      if (targetApp) {
        entitlements = entitlements.filter(e => e.app_id === targetApp);
      }
      return sendJson(res, 200, { data: entitlements, total: entitlements.length });
    }

    if (method === 'POST' && pathname === '/api/entitlements') {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const body = await parseBody(req);
      try {
        const entitlement = sqlOps.createEntitlement({
          appId: body.app_id || body.appId,
          featureKey: body.feature_key || body.featureKey,
          name: body.name,
          description: body.description,
          planLevel: body.plan_level || body.planLevel || 'All',
          userId: currentUser.id,
          userRole: currentUser.role
        });
        return sendJson(res, 201, { success: true, entitlement });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    const entDeleteMatch = pathname.match(/^\/api\/entitlements\/([a-zA-Z0-9_-]+)\/?$/);
    if (method === 'DELETE' && entDeleteMatch) {
      const currentUser = requireAuth(req, res, 'apps:write');
      if (!currentUser) return;
      const entitlementId = entDeleteMatch[1];
      try {
        sqlOps.deleteEntitlement(entitlementId, currentUser.id, currentUser.role);
        return sendJson(res, 200, { success: true, message: 'Entitlement deleted successfully' });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/licenses/bulk') {
      const currentUser = requireAuth(req, res, 'licenses:write');
      if (!currentUser) return;

      const body = await parseBody(req);
      const appId = body.app_id || body.appId;
      if (!appId) {
        return sendJson(res, 400, { error: 'app_id is required' });
      }

      try {
        const bulkPlan = body.plan || 'Developer Pro';
        const isFree = isFreePlan(bulkPlan);
        let prefix = body.prefix !== undefined ? body.prefix : null;
        if (prefix === 'UNO-' && !isFree) {
          prefix = '';
        } else if ((prefix === undefined || prefix === null || prefix === '') && isFree) {
          prefix = 'UNO-';
        }

        const result = sqlOps.createBulkLicenses({
          appId,
          count: body.count || 10,
          plan: bulkPlan,
          durationDays: body.duration_days || body.durationDays || 30,
          maxDevices: body.max_devices || body.maxDevices || 1,
          prefix: prefix,
          notes: body.notes || 'Batch Generation',
          entitlementIds: body.entitlements || body.entitlement_ids || [],
          userId: currentUser.id,
          userRole: currentUser.role
        });

        const clientIp = getClientIp(req);
        sqlOps.addAuditLog({
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          targetType: 'license',
          targetId: appId,
          action: 'license.bulk_created',
          details: `Created batch of ${result.count} licenses for ${appId}`,
          ip: clientIp,
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: { count: result.count, app_id: appId }
        });

        sendDiscordNotification({
          title: `🔑 Issued batch of ${result.count} licenses`,
          description: `Created new batch of license keys\nDuration: **${body.duration_days || 30} days** | Plan: **${body.plan || 'Pro'}**`,
          color: 0x8b5cf6,
          fields: [
            { name: 'Count', value: String(result.count), inline: true },
            { name: 'Sample Key', value: `\`${result.keys[0]}\``, inline: true }
          ]
        }).catch(() => {});

        return sendJson(res, 201, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/api-keys') {
      const currentUser = requireAuth(req, res, 'keys:read');
      if (!currentUser) return;
      const keys = sqlOps.getApiKeys(currentUser.role === 'admin' ? null : currentUser.id, currentUser.role);
      return sendJson(res, 200, { data: keys, total: keys.length });
    }

    if (method === 'POST' && pathname === '/api/api-keys') {
      const currentUser = requireAuth(req, res, 'keys:write');
      if (!currentUser) return;

      const rl = rateLimiter.check('apikey_create:' + currentUser.id, 10, 60);
      if (rl.limited) {
        return sendJson(res, 429, { error: `Too many API key creation requests. Please wait ${rl.resetInSeconds}s.` });
      }

      const body = await parseBody(req);
      const requestedScopes = Array.isArray(body.scopes) ? body.scopes : ['licenses:read'];

      // Active key limit for non-admin users
      if (currentUser.role !== 'admin') {
        const userKeys = sqlOps.getApiKeys(currentUser.id, currentUser.role);
        const activeKeys = userKeys.filter(k => k.status === 'active');
        if (activeKeys.length >= 25) {
          return sendJson(res, 400, { error: 'Maximum active API keys limit (25) reached' });
        }

        // Non-admin users cannot grant administrative or privileged scopes
        const privilegedScopes = ['admin:', 'audit:', 'users:', 'system:', 'settings:', '*'];
        for (const s of requestedScopes) {
          const str = String(s).toLowerCase();
          if (privilegedScopes.some(p => str === p || str.startsWith(p))) {
            return sendJson(res, 403, {
              error: `Privilege escalation denied: role '${currentUser.role}' cannot create keys with scope '${s}'`,
              code: 'SCOPE_ESCALATION_DENIED'
            });
          }
        }
      }

      // Prevent privilege escalation: API keys cannot create keys with scopes they lack
      if (currentUser.authType === 'api_key') {
        for (const s of requestedScopes) {
          if (!hasScope(currentUser, s)) {
            return sendJson(res, 403, {
              error: `Privilege escalation denied: your API key lacks scope '${s}'`,
              code: 'SCOPE_ESCALATION_DENIED'
            });
          }
        }
      }

      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      try {
        const result = sqlOps.createApiKey({
          name: body.name || 'API Key',
          scopes: requestedScopes,
          expiresInDays: body.expiresInDays,
          rateLimit: body.rateLimit,
          userId: currentUser.id,
          userRole: currentUser.role,
          actorId: currentUser.id,
          actorName: currentUser.name || currentUser.username,
          actorRole: currentUser.role,
          ip: clientIp,
          userAgent
        });
        return sendJson(res, 201, { success: true, key: result });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    const apiKeyRevokeMatch = pathname.match(/^\/api\/api-keys\/([a-zA-Z0-9_-]+)\/revoke\/?$/);
    if (method === 'POST' && apiKeyRevokeMatch) {
      const currentUser = requireAuth(req, res, 'keys:write');
      if (!currentUser) return;
      const keyId = apiKeyRevokeMatch[1];
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      try {
        const result = sqlOps.revokeApiKey(keyId, currentUser.id, currentUser.role, currentUser.id, currentUser.name || currentUser.username, currentUser.role, clientIp, userAgent);
        return sendJson(res, 200, result);
      } catch (err) {
        const status = /permission|access denied|forbidden/i.test(err.message) ? 403 : (/not found/i.test(err.message) ? 404 : 400);
        return sendJson(res, status, { error: err.message });
      }
    }

    const apiKeyRotateMatch = pathname.match(/^\/api\/api-keys\/([a-zA-Z0-9_-]+)\/rotate\/?$/);
    if (method === 'POST' && apiKeyRotateMatch) {
      const currentUser = requireAuth(req, res, 'keys:write');
      if (!currentUser) return;
      const keyId = apiKeyRotateMatch[1];
      const body = await parseBody(req);
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      try {
        const result = sqlOps.rotateApiKey(keyId, body.expiresInDays, currentUser.id, currentUser.role, currentUser.id, currentUser.name || currentUser.username, currentUser.role, clientIp, userAgent);
        return sendJson(res, 200, { success: true, key: result });
      } catch (err) {
        const status = /permission|access denied|forbidden/i.test(err.message) ? 403 : (/not found/i.test(err.message) ? 404 : 400);
        return sendJson(res, status, { error: err.message });
      }
    }

    const apiKeyDeleteMatch = pathname.match(/^\/api\/api-keys\/([a-zA-Z0-9_-]+)\/?$/);
    if (method === 'DELETE' && apiKeyDeleteMatch) {
      const currentUser = requireAuth(req, res, 'keys:write');
      if (!currentUser) return;
      const keyId = apiKeyDeleteMatch[1];
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      try {
        const result = sqlOps.deleteApiKey(keyId, currentUser.id, currentUser.role, currentUser.id, currentUser.name || currentUser.username, currentUser.role, clientIp, userAgent);
        return sendJson(res, 200, result);
      } catch (err) {
        const status = /permission|access denied|forbidden/i.test(err.message) ? 403 : (/not found/i.test(err.message) ? 404 : 400);
        return sendJson(res, status, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/logs') {
      const currentUser = requireAuth(req, res, 'audit:read');
      if (!currentUser) return;
      if (currentUser.role !== 'admin') {
        return sendJson(res, 403, { error: 'Access denied: administrators only' });
      }
      const logsResult = sqlOps.getAuditLogs({ limit: 100 });
      return sendJson(res, 200, { data: logsResult.data, total: logsResult.pagination.total });
    }

    if (method === 'GET' && pathname === '/api/billing') {
      const currentUser = requireAuth(req, res, 'orders:read');
      if (!currentUser) return;
      const plan = currentUser.plan || 'No Subscription';
      const hasPlan = (plan !== 'No Subscription' && plan !== 'none');
      const userApps = sqlOps.getUserAccessibleApps(currentUser.id, currentUser.role);
      const limits = getPlanLimits(plan, currentUser.role);
      return sendJson(res, 200, {
        plan,
        status: hasPlan ? 'active' : 'inactive',
        currentPeriodEnd: hasPlan ? '2027-01-01T00:00:00Z' : null,
        monthlyQuota: hasPlan ? 100000 : 100,
        usedRequests: 0,
        limits: {
          currentApplications: userApps.length,
          maxApplications: limits.maxApplications,
          currentLicenses: sqlOps.getUserLicensesCount(currentUser.id, currentUser.role),
          maxLicenses: limits.maxLicenses,
          currentApiRequests: 0,
          maxApiRequests: hasPlan ? 100000 : 100,
          features: limits.features
        },
        invoices: []
      });
    }

    // Admin Telegram Database Backup Endpoint
    if (method === 'POST' && (pathname === '/api/admin/backup/telegram' || pathname === '/api/v1/admin/backup/telegram')) {
      const adminUser = requireAdmin(req, res);
      if (!adminUser) return;

      const body = await parseBody(req);
      try {
        const result = await sqlOps.backupDatabaseToTelegram({
          customCaption: body && body.caption,
          adminChatId: body && body.chatId
        });
        return sendJson(res, 200, {
          success: true,
          message: 'Database backup created and sent to Telegram',
          ...result
        });
      } catch (backupErr) {
        return sendJson(res, 500, {
          success: false,
          error: backupErr.message
        });
      }
    }

    if (pathname.startsWith('/api/admin/') || (pathname === '/api/settings' && method !== 'GET') || pathname.startsWith('/api/blacklist')) {
      const adminUser = requireAdmin(req, res);
      if (!adminUser) return;
    }

    if (method === 'GET' && pathname === '/api/settings') {
      const authUser = requireAuth(req, res);
      if (!authUser) return;
      const isAdmin = authUser.role === 'admin' && (authUser.authType !== 'api_key' || hasScope(authUser, 'admin:*') || hasScope(authUser, '*'));
      const settings = sqlOps.getSettings(!isAdmin);
      if (!isAdmin) {
        return sendJson(res, 200, sanitizeSettingsForUser(settings));
      }
      return sendJson(res, 200, settings);
    }

    if (method === 'PUT' && pathname === '/api/settings') {
      const adminUser = getRequestUser(req);
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const body = await parseBody(req);
      const updated = sqlOps.updateSettings(body);
      if (body.UNAUTH_TELEGRAM_BOT_TOKEN !== undefined || body.UNAUTH_TELEGRAM_BOT_USERNAME !== undefined) {
        stopPolling();
        startPolling().catch(err => console.error('[Telegram Bot] Restart polling error:', err.message));
      }

      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'settings',
        targetId: 'core-security',
        action: 'settings.updated',
        details: 'Updated global core security policies',
        ip: clientIp,
        userAgent,
        metadata: { updated_keys: Object.keys(body) }
      });

      return sendJson(res, 200, { success: true, settings: updated });
    }

    if (method === 'GET' && pathname === '/api/blacklist') {
      const list = sqlOps.getBlacklist();
      return sendJson(res, 200, { data: list, total: list.length });
    }

    if (method === 'POST' && pathname === '/api/blacklist') {
      const body = await parseBody(req);
      if (!body.type || !body.value) {
        return sendJson(res, 400, { error: 'Type (hwid, ip, user) and value are required' });
      }
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      try {
        const ban = sqlOps.addBan({
          type: body.type,
          value: body.value,
          reason: body.reason || 'LarpShield license policy violation',
          bannedBy: adminUser ? adminUser.name : 'Admin'
        });

        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'blacklist',
          targetId: String(ban.id),
          action: 'admin.blacklist_added',
          details: `Added ban ${body.type}:${body.value} (Reason: ${body.reason || 'Policy violation'})`,
          ip: clientIp,
          userAgent,
          metadata: { ban_id: ban.id, type: body.type, value: body.value, reason: body.reason }
        });

        return sendJson(res, 201, { success: true, ban });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.startsWith('/api/blacklist/')) {
      const banId = pathname.split('/')[3];
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.removeBan(banId);

        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'blacklist',
          targetId: String(banId),
          action: 'admin.blacklist_removed',
          details: `Removed ban id=${banId}`,
          ip: clientIp,
          userAgent,
          metadata: { ban_id: banId }
        });

        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/users') {
      const users = sqlOps.getAllUsers();
      return sendJson(res, 200, { data: users, total: users.length });
    }

    if (method === 'POST' && pathname === '/api/admin/users') {
      const body = await parseBody(req);
      const username = (body.username || body.name || '').trim();
      if (!username || !body.password) {
        return sendJson(res, 400, { error: 'Username and password are required' });
      }
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      try {
        const user = sqlOps.createUser({
          name: body.name || username,
          username: username,
          password: body.password,
          company: body.company || '',
          plan: body.plan || 'Developer Pro',
          is_verified: body.is_verified ? 1 : 0
        });
        if (body.role && body.role !== 'developer') {
          sqlOps.updateUserByAdmin(user.id, { role: body.role });
          user.role = body.role;
        }
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'user',
          targetId: user.id,
          action: 'admin.user_created',
          details: `Admin created user ${user.username} (Role: ${user.role}, Plan: ${user.plan}, Verified: ${user.is_verified ? 'Yes' : 'No'})`,
          ip: clientIp,
          userAgent,
          metadata: { user_id: user.id, username: user.username, role: user.role, plan: user.plan, is_verified: user.is_verified }
        });
        return sendJson(res, 201, { success: true, user });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.startsWith('/api/admin/users/') && pathname.endsWith('/verify')) {
      const userId = pathname.replace('/api/admin/users/', '').replace('/verify', '').replace(/\/+$/, '').trim();
      const body = await parseBody(req).catch(() => ({}));
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);

      try {
        const targetUser = sqlOps.getUserById(userId);
        if (!targetUser) {
          return sendJson(res, 404, { error: 'User not found' });
        }

        const newVerified = body.is_verified !== undefined
          ? ((body.is_verified === 1 || body.is_verified === true || body.is_verified === '1' || body.is_verified === 'true') ? 1 : 0)
          : (targetUser.is_verified === 1 ? 0 : 1);

        const updated = sqlOps.setUserVerified(userId, newVerified);

        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'user',
          targetId: userId,
          action: newVerified === 1 ? 'admin.user_verified' : 'admin.user_unverified',
          details: `Admin ${newVerified === 1 ? 'verified' : 'unverified'} user @${targetUser.username}`,
          ip: clientIp,
          userAgent,
          metadata: { user_id: userId, username: targetUser.username, is_verified: newVerified }
        });

        return sendJson(res, 200, { success: true, user: updated, is_verified: newVerified });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/users/')) {
      const userId = pathname.split('/')[4];
      const body = await parseBody(req);
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      try {
        const updated = sqlOps.updateUserByAdmin(userId, body);
        const verifiedInfo = body.is_verified !== undefined 
          ? `, verified=${updated.is_verified === 1 ? 'yes' : 'no'}` 
          : '';
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'user',
          targetId: userId,
          action: 'admin.user_updated',
          details: `Admin updated user ${updated.username}: role=${updated.role}, plan=${updated.plan}${verifiedInfo}`,
          ip: clientIp,
          userAgent,
          metadata: { user_id: userId, username: updated.username, role: updated.role, plan: updated.plan, is_verified: updated.is_verified }
        });
        return sendJson(res, 200, { success: true, user: updated });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname.startsWith('/api/admin/users/') && pathname.endsWith('/sessions')) {
      const parts = pathname.split('/');
      const userId = parts[4];
      const targetUser = sqlOps.getUserById(userId);
      if (!targetUser) {
        return sendJson(res, 404, { error: 'User not found' });
      }
      const sessions = sqlOps.getUserSessions(userId);
      const uniqueIps = [...new Set(sessions.map(s => s.ip_address).filter(Boolean))];
      const hasIpConflict = uniqueIps.length > 1;
      const history = sqlOps.getUserLoginAudit(userId, 20);

      return sendJson(res, 200, {
        success: true,
        user: {
          id: targetUser.id,
          name: targetUser.name,
          username: targetUser.username,
          role: targetUser.role,
          plan: targetUser.plan,
          company: targetUser.company,
          telegram_id: targetUser.telegram_id,
          telegram_username: targetUser.telegram_username
        },
        sessions,
        total_sessions: sessions.length,
        unique_ips: uniqueIps,
        has_ip_conflict: hasIpConflict,
        login_history: history
      });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/users/') && pathname.endsWith('/sessions')) {
      const parts = pathname.split('/');
      const userId = parts[4];
      const targetUser = sqlOps.getUserById(userId);
      if (!targetUser) {
        return sendJson(res, 404, { error: 'User not found' });
      }
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);

      sqlOps.deleteUserSessions(userId);

      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'user',
        targetId: userId,
        action: 'admin.user_sessions_revoked_all',
        details: `Admin force-revoked all active sessions for ${targetUser.username}`,
        ip: clientIp,
        userAgent,
        metadata: { user_id: userId, username: targetUser.username }
      });

      return sendJson(res, 200, {
        success: true,
        message: `All active sessions for ${targetUser.username} revoked`
      });
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/users/') && !pathname.endsWith('/sessions')) {
      const userId = pathname.split('/')[4];
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      try {
        sqlOps.deleteUser(userId);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'user',
          targetId: userId,
          action: 'admin.user_deleted',
          details: `Admin deleted user id=${userId}`,
          ip: clientIp,
          userAgent,
          metadata: { user_id: userId }
        });
        return sendJson(res, 200, { success: true });
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/sessions') {
      const sessions = sqlOps.getAllSessions();
      return sendJson(res, 200, { data: sessions, total: sessions.length });
    }

    if (method === 'GET' && pathname === '/api/admin/loader-accounts') {
      const accounts = sqlOps.adminGetClientAccounts();
      return sendJson(res, 200, { data: accounts, total: accounts.length });
    }

    if (method === 'POST' && pathname.match(/^\/api\/admin\/loader-accounts\/[^/]+\/password$/)) {
      const accountId = pathname.split('/')[4];
      const body = await parseBody(req).catch(() => ({}));
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.adminSetClientAccountPassword(accountId, body.password);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'client_account',
          targetId: accountId,
          action: 'admin.loader_password_changed',
          details: `Admin updated password for loader account ${result.username}`,
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: { account_id: accountId, username: result.username }
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/admin\/users\/[^/]+\/password$/)) {
      const userId = pathname.split('/')[4];
      const body = await parseBody(req).catch(() => ({}));
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.updateUserPassword(
          userId,
          body.password,
          adminUser ? adminUser.id : null,
          adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          adminUser ? adminUser.role : 'admin',
          getClientIp(req),
          req.headers['user-agent'] || 'Unknown'
        );
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/admin\/loader-accounts\/[^/]+\/reset-hwid$/)) {
      const accountId = pathname.split('/')[4];
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.adminResetClientAccountHwid(accountId);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'client_account',
          targetId: accountId,
          action: 'admin.loader_hwid_reset',
          details: `Admin reset HWID for loader account ${result.username}`,
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: result
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/admin\/loader-accounts\/[^/]+\/status$/)) {
      const accountId = pathname.split('/')[4];
      const body = await parseBody(req).catch(() => ({}));
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.adminSetClientAccountStatus(accountId, body.status);
        if (body.banHwid && result.hwid && result.status === 'banned') {
          try {
            sqlOps.addBan({
              type: 'hwid',
              value: result.hwid,
              reason: body.reason || `Banned via loader account ${result.username}`,
              bannedBy: adminUser ? adminUser.name : 'Admin'
            });
          } catch (_) { /* ignore duplicate ban */ }
        }
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'client_account',
          targetId: accountId,
          action: `admin.loader_status_${result.status}`,
          details: `Admin set loader account ${result.username} status to ${result.status}`,
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: result
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'POST' && pathname.match(/^\/api\/admin\/licenses\/[^/]+\/extend$/)) {
      const licenseId = pathname.split('/')[4];
      const body = await parseBody(req).catch(() => ({}));
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.adminExtendLicenseDays(licenseId, body.days || 30);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'license',
          targetId: licenseId,
          action: 'admin.license_extended',
          details: `Admin extended license ${result.key} by +${result.addedDays} days`,
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: result
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.match(/^\/api\/admin\/loader-accounts\/[^/]+$/)) {
      const accountId = pathname.split('/')[4];
      const adminUser = getRequestUser(req);
      try {
        const result = sqlOps.adminDeleteClientAccount(accountId);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'client_account',
          targetId: accountId,
          action: 'admin.loader_account_deleted',
          details: `Admin deleted loader account ${result.username}`,
          ip: getClientIp(req),
          userAgent: req.headers['user-agent'] || 'Unknown',
          metadata: result
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/sessions/')) {
      const token = pathname.split('/')[4];
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      sqlOps.deleteSession(token);
      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'session',
        targetId: token ? token.slice(0, 8) + '...' : 'UNKNOWN',
        action: 'admin.session_revoked',
        details: `Admin revoked auth session`,
        ip: clientIp,
        userAgent,
        metadata: { token_prefix: token ? token.slice(0, 8) : 'UNKNOWN' }
      });
      return sendJson(res, 200, { success: true });
    }

    if (method === 'GET' && pathname === '/api/admin/system') {
      const dbInfo = sqlOps.getSystemDatabaseInfo();
      return sendJson(res, 200, {
        database: dbInfo,
        process: {
          uptime: process.uptime(),
          uptimeFormatted: `${Math.floor(process.uptime() / 3600)}h ${Math.floor((process.uptime() % 3600) / 60)}m`,
          memoryUsage: process.memoryUsage(),
          memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
          nodeVersion: process.version,
          platform: process.platform,
          pid: process.pid
        },
        telemetry: sqlOps.getTelemetry()
      });
    }

    if (method === 'POST' && pathname === '/api/admin/system/vacuum') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      const result = sqlOps.vacuumDatabase();
      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'system',
        targetId: 'sqlite',
        action: 'database.vacuum',
        details: `SQLite VACUUM optimization completed (reclaimed: ${result.reclaimedBytes} bytes)`,
        ip: clientIp,
        userAgent,
        metadata: { reclaimed_bytes: result.reclaimedBytes }
      });
      return sendJson(res, 200, result);
    }

    if (method === 'POST' && pathname === '/api/admin/system/reset-errors') {
      sqlOps.resetErrorTelemetry();
      return sendJson(res, 200, { success: true });
    }

    if (method === 'GET' && pathname === '/api/admin/config') {
      const configData = sqlOps.getConfigData();
      return sendJson(res, 200, configData);
    }

    if (method === 'PUT' && pathname === '/api/admin/config') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      const body = await parseBody(req);
      const settingsToUpdate = body.settings || body;
      sqlOps.updateSettings(settingsToUpdate);
      if (settingsToUpdate.UNAUTH_TELEGRAM_BOT_TOKEN !== undefined || settingsToUpdate.UNAUTH_TELEGRAM_BOT_USERNAME !== undefined) {
        stopPolling();
        startPolling().catch(err => console.error('[Telegram Bot] Restart polling error:', err.message));
      }
      const updatedConfig = sqlOps.getConfigData();

      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'settings',
        targetId: 'core-config',
        action: 'config.updated',
        details: `Updated core configuration (${Object.keys(settingsToUpdate).length} settings)`,
        ip: clientIp,
        userAgent,
        metadata: { updated_keys: Object.keys(settingsToUpdate) }
      });

      return sendJson(res, 200, { success: true, ...updatedConfig });
    }

    if (method === 'GET' && pathname === '/api/admin/theme') {
      const currentSettings = sqlOps.getSettings();
      const halloween = currentSettings.THEME_HALLOWEEN_ENABLED === 'true' || currentSettings.THEME_HALLOWEEN_ENABLED === true || currentSettings.THEME_HALLOWEEN_ENABLED === '1' || currentSettings.THEME_HALLOWEEN_ENABLED === 1;
      return sendJson(res, 200, {
        success: true,
        halloween: !!halloween,
        bats: currentSettings.HALLOWEEN_FLYING_BATS !== 'false' && currentSettings.HALLOWEEN_FLYING_BATS !== false,
        pumpkins: currentSettings.HALLOWEEN_JACK_LANTERN !== 'false' && currentSettings.HALLOWEEN_JACK_LANTERN !== false,
        glow: currentSettings.HALLOWEEN_SPOOKY_GLOW !== 'false' && currentSettings.HALLOWEEN_SPOOKY_GLOW !== false
      });
    }

    if (method === 'PUT' && pathname === '/api/admin/theme') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      const body = await parseBody(req);
      const isHalloween = body.halloween === true || body.halloween === 'true' || body.halloween === 1 || body.halloween === '1';

      const toUpdate = {
        THEME_HALLOWEEN_ENABLED: isHalloween ? 'true' : 'false'
      };
      if (body.bats !== undefined) {
        toUpdate.HALLOWEEN_FLYING_BATS = (body.bats === true || body.bats === 'true') ? 'true' : 'false';
      }
      if (body.pumpkins !== undefined) {
        toUpdate.HALLOWEEN_JACK_LANTERN = (body.pumpkins === true || body.pumpkins === 'true') ? 'true' : 'false';
      }
      if (body.glow !== undefined) {
        toUpdate.HALLOWEEN_SPOOKY_GLOW = (body.glow === true || body.glow === 'true') ? 'true' : 'false';
      }

      sqlOps.updateSettings(toUpdate);

      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'settings',
        targetId: 'theme-halloween',
        action: isHalloween ? 'theme.halloween_enabled' : 'theme.halloween_disabled',
        details: isHalloween ? 'Enabled seasonal Halloween theme' : 'Disabled seasonal Halloween theme',
        ip: clientIp,
        userAgent,
        metadata: toUpdate
      });

      return sendJson(res, 200, {
        success: true,
        halloween: isHalloween,
        updated: toUpdate
      });
    }

    if (method === 'POST' && pathname === '/api/admin/config/reset') {
      const clientIp = getClientIp(req);
      const userAgent = req.headers['user-agent'] || 'Unknown';
      const adminUser = getRequestUser(req);
      const resetConfig = sqlOps.resetConfigToDefaults();
      stopPolling();
      startPolling().catch(err => console.error('[Telegram Bot] Restart polling error:', err.message));
      sqlOps.addAuditLog({
        actorId: adminUser ? adminUser.id : null,
        actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
        actorRole: adminUser ? adminUser.role : 'admin',
        targetType: 'settings',
        targetId: 'core-config',
        action: 'config.reset',
        details: 'Core configuration reset to factory defaults',
        ip: clientIp,
        userAgent
      });
      return sendJson(res, 200, { success: true, ...resetConfig });
    }

    if (method === 'GET' && pathname === '/api/admin/config/env') {
      const envText = sqlOps.exportDotEnv();
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename=".env"'
      });
      return res.end(envText);
    }

    if (method === 'GET' && pathname === '/api/payment-methods') {
      const activeMethods = sqlOps.getPaymentMethods(true);
      return sendJson(res, 200, { success: true, data: activeMethods, total: activeMethods.length });
    }

    if (method === 'GET' && pathname === '/api/admin/payment-methods') {
      const allMethods = sqlOps.getPaymentMethods(false);
      const activeCount = allMethods.filter(m => m.is_active === 1).length;
      const disabledCount = allMethods.length - activeCount;
      return sendJson(res, 200, {
        success: true,
        data: allMethods,
        total: allMethods.length,
        activeCount,
        disabledCount
      });
    }

    if (method === 'POST' && pathname === '/api/admin/payment-methods/reset') {
      const list = sqlOps.resetPaymentMethodsToDefault();
      sqlOps.addAuditLog({
        targetType: 'payment_methods',
        targetId: 'all',
        action: 'payment_methods.reset',
        actor: 'Admin',
        details: 'Payment methods reset to factory defaults',
        ip: req.socket.remoteAddress || '127.0.0.1'
      });
      return sendJson(res, 200, { success: true, data: list, count: list.length });
    }

    if (method === 'POST' && pathname.startsWith('/api/admin/payment-methods/') && pathname.endsWith('/toggle')) {
      const id = pathname.replace('/api/admin/payment-methods/', '').replace('/toggle', '');
      try {
        const toggled = sqlOps.togglePaymentMethod(id);
        sqlOps.addAuditLog({
          targetType: 'payment_method',
          targetId: toggled.key,
          action: toggled.is_active ? 'payment_method.enabled' : 'payment_method.disabled',
          actor: 'Admin',
          details: `Payment method "${toggled.title}" toggled: ${toggled.is_active ? 'Active' : 'Disabled'}`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, method: toggled });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/admin/payment-methods') {
      try {
        const body = await parseBody(req);
        if (!body.title) {
          return sendJson(res, 400, { success: false, error: 'Payment method title is required' });
        }
        const created = sqlOps.createPaymentMethod(body);
        sqlOps.addAuditLog({
          targetType: 'payment_method',
          targetId: created.key,
          action: 'payment_method.created',
          actor: 'Admin',
          details: `Created payment method "${created.title}" (${created.key})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 201, { success: true, method: created });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/payment-methods/')) {
      const id = pathname.replace('/api/admin/payment-methods/', '');
      try {
        const body = await parseBody(req);
        const updated = sqlOps.updatePaymentMethod(id, body);
        sqlOps.addAuditLog({
          targetType: 'payment_method',
          targetId: updated.key,
          action: 'payment_method.updated',
          actor: 'Admin',
          details: `Updated payment method "${updated.title}" (${updated.key})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, method: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/payment-methods/')) {
      const id = pathname.replace('/api/admin/payment-methods/', '');
      try {
        const result = sqlOps.deletePaymentMethod(id);
        sqlOps.addAuditLog({
          targetType: 'payment_method',
          targetId: result.key,
          action: 'payment_method.deleted',
          actor: 'Admin',
          details: `Deleted payment method "${result.title}" (${result.key})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/pricing') {
      try {
        const plans = sqlOps.getPricingPlans();
        const sale = sqlOps.getPromotion();
        return sendJson(res, 200, {
          success: true,
          plans,
          sale
        });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/promocodes/validate') {
      try {
        const body = await parseBody(req);
        const result = sqlOps.validatePromocode(body.code, body.basePrice || body.amount || 0);
        return sendJson(res, 200, { success: true, ...result });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/pricing') {
      try {
        const plans = sqlOps.getPricingPlans();
        return sendJson(res, 200, { success: true, data: plans });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/pricing/')) {
      const id = pathname.replace('/api/admin/pricing/', '');
      try {
        const body = await parseBody(req);
        const updated = sqlOps.updatePricingPlan(id, body);
        sqlOps.addAuditLog({
          targetType: 'pricing_plan',
          targetId: id,
          action: 'plan.updated',
          actor: 'Admin',
          details: `Updated pricing and settings for plan "${updated.name}" (${id})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, plan: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/admin/pricing/reset') {
      try {
        const plans = sqlOps.resetPricingPlans();
        sqlOps.addAuditLog({
          targetType: 'pricing_plan',
          targetId: 'all',
          action: 'plan.reset',
          actor: 'Admin',
          details: 'All plan prices reset to factory defaults',
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, data: plans });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/promotions') {
      try {
        const promo = sqlOps.getPromotion();
        return sendJson(res, 200, { success: true, data: promo });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (method === 'PUT' && pathname === '/api/admin/promotions') {
      try {
        const body = await parseBody(req);
        const updated = sqlOps.updatePromotion(body);
        sqlOps.addAuditLog({
          targetType: 'promotion',
          targetId: 'global_sale',
          action: 'promotion.updated',
          actor: 'Admin',
          details: `Updated global sale (Active: ${updated.is_active ? 'Yes' : 'No'}, Discount: ${updated.discount_percent}%)`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, data: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'GET' && pathname === '/api/admin/promocodes') {
      try {
        const promocodes = sqlOps.getPromocodes();
        return sendJson(res, 200, { success: true, data: promocodes, total: promocodes.length });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/admin/promocodes') {
      try {
        const body = await parseBody(req);
        const created = sqlOps.createPromocode(body);
        sqlOps.addAuditLog({
          targetType: 'promocode',
          targetId: created.id,
          action: 'promocode.created',
          actor: 'Admin',
          details: `Created promo code "${created.code}" (${created.discount_value}${created.discount_type === 'percent' ? '%' : ' RUB'})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 201, { success: true, data: created });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname.startsWith('/api/admin/promocodes/') && pathname.endsWith('/toggle')) {
      const id = pathname.replace('/api/admin/promocodes/', '').replace('/toggle', '');
      try {
        const toggled = sqlOps.togglePromocode(id);
        sqlOps.addAuditLog({
          targetType: 'promocode',
          targetId: toggled.id,
          action: toggled.is_active ? 'promocode.enabled' : 'promocode.disabled',
          actor: 'Admin',
          details: `Promo code "${toggled.code}" toggled: ${toggled.is_active ? 'Active' : 'Disabled'}`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, data: toggled });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/promocodes/')) {
      const id = pathname.replace('/api/admin/promocodes/', '');
      try {
        const body = await parseBody(req);
        const updated = sqlOps.updatePromocode(id, body);
        sqlOps.addAuditLog({
          targetType: 'promocode',
          targetId: updated.id,
          action: 'promocode.updated',
          actor: 'Admin',
          details: `Updated promo code "${updated.code}"`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, data: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/promocodes/')) {
      const id = pathname.replace('/api/admin/promocodes/', '');
      try {
        const result = sqlOps.deletePromocode(id);
        sqlOps.addAuditLog({
          targetType: 'promocode',
          targetId: id,
          action: 'promocode.deleted',
          actor: 'Admin',
          details: `Deleted promo code "${result.code}" (${id})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, result);
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    // --- Important People ---
    if (method === 'GET' && (pathname === '/api/public/important-people' || pathname === '/api/admin/important-people')) {
      try {
        const people = sqlOps.getImportantPeople();
        return sendJson(res, 200, { success: true, data: people, total: people.length });
      } catch (err) {
        return sendJson(res, 500, { success: false, error: err.message });
      }
    }

    if (method === 'POST' && pathname === '/api/admin/important-people') {
      try {
        const body = await parseBody(req);
        if (!body.name || !body.name.trim()) {
          return sendJson(res, 400, { success: false, error: 'Name or alias is required' });
        }
        if (!body.role || !body.role.trim()) {
          return sendJson(res, 400, { success: false, error: 'Role or status is required' });
        }
        if (!body.short_description || !body.short_description.trim()) {
          return sendJson(res, 400, { success: false, error: 'Short description is required' });
        }
        const created = sqlOps.addImportantPerson(body);
        const adminUser = getRequestUser(req);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'important_person',
          targetId: created.id,
          action: 'important_person.created',
          details: `Added team member "${created.name}" (${created.role})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 201, { success: true, data: created });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'PUT' && pathname.startsWith('/api/admin/important-people/')) {
      const id = pathname.replace('/api/admin/important-people/', '').trim();
      try {
        const body = await parseBody(req);
        if (body.name !== undefined && !body.name.trim()) {
          return sendJson(res, 400, { success: false, error: 'Name or alias is required' });
        }
        if (body.role !== undefined && !body.role.trim()) {
          return sendJson(res, 400, { success: false, error: 'Role or status is required' });
        }
        if (body.short_description !== undefined && !body.short_description.trim()) {
          return sendJson(res, 400, { success: false, error: 'Short description is required' });
        }
        const updated = sqlOps.updateImportantPerson(id, body);
        const adminUser = getRequestUser(req);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'important_person',
          targetId: id,
          action: 'important_person.updated',
          details: `Updated team member "${updated.name}" (${updated.role})`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true, data: updated });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (method === 'DELETE' && pathname.startsWith('/api/admin/important-people/')) {
      const id = pathname.replace('/api/admin/important-people/', '').trim();
      try {
        const person = sqlOps.getImportantPersonById(id);
        const success = sqlOps.deleteImportantPerson(id);
        if (!success) {
          return sendJson(res, 404, { success: false, error: 'Entry not found' });
        }
        const adminUser = getRequestUser(req);
        sqlOps.addAuditLog({
          actorId: adminUser ? adminUser.id : null,
          actorName: adminUser ? (adminUser.name || adminUser.username) : 'Admin',
          actorRole: adminUser ? adminUser.role : 'admin',
          targetType: 'important_person',
          targetId: id,
          action: 'important_person.deleted',
          details: `Deleted team member "${person ? person.name : id}"`,
          ip: req.socket.remoteAddress || '127.0.0.1'
        });
        return sendJson(res, 200, { success: true });
      } catch (err) {
        return sendJson(res, 400, { success: false, error: err.message });
      }
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: 'API route not found' });
    }

    // Serve uploaded user media (avatars, banners, music) from data/uploads
    if (pathname.startsWith('/uploads/')) {
      const relPath = path.normalize(pathname.replace(/^\/uploads\//, '')).replace(/^[\/\\]+/, '');
      const uploadsBase = path.join(__dirname, 'data', 'uploads');
      const targetFilePath = path.join(uploadsBase, relPath);
      if (!targetFilePath.startsWith(uploadsBase) || !fs.existsSync(targetFilePath) || !fs.statSync(targetFilePath).isFile()) {
        res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
        return res.end(JSON.stringify({ error: 'File not found' }));
      }
      const stat = fs.statSync(targetFilePath);
      const ext = path.extname(targetFilePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';

      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
        if (start >= stat.size || end >= stat.size || start > end) {
          res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
          return res.end();
        }
        const chunksize = (end - start) + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=604800, immutable'
        });
        return fs.createReadStream(targetFilePath, { start, end }).pipe(res);
      }

      res.writeHead(200, {
        'Content-Type': contentType,
        'Content-Length': stat.size,
        'Accept-Ranges': 'bytes',
        'Cache-Control': 'public, max-age=604800, immutable'
      });
      return fs.createReadStream(targetFilePath).pipe(res);
    }

    // Profile URL rewrite (/profile/:username or /p/:username)
    if (method === 'GET' && (pathname.startsWith('/profile/') || pathname.startsWith('/p/'))) {
      const profilePage = path.join(PUBLIC_DIR, 'profile.html');
      if (fs.existsSync(profilePage)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return fs.createReadStream(profilePage).pipe(res);
      }
    }

    let safePath = path.normalize(pathname).replace(/^[\/\\]+/, '');
    if (!safePath || safePath === '.') {
      safePath = 'index.html';
    } else if (safePath === 'privacy') {
      safePath = 'privacy.html';
    } else if (safePath === 'terms') {
      safePath = 'terms.html';
    } else if (safePath === 'profile' || safePath === 'p') {
      safePath = 'profile.html';
    }

    const lowerPath = safePath.toLowerCase().replace(/\\/g, '/');
    const isSensitive = 
      safePath.startsWith('.') || 
      lowerPath.includes('/.') ||
      lowerPath.endsWith('.env') ||
      lowerPath.endsWith('.db') ||
      lowerPath.endsWith('.sqlite') ||
      lowerPath.endsWith('.json') ||
      lowerPath.endsWith('.yml') ||
      lowerPath.endsWith('.yaml') ||
      lowerPath.endsWith('.sh') ||
      lowerPath.endsWith('.bat') ||
      lowerPath.endsWith('.md') ||
      lowerPath.endsWith('.cjs') ||
      lowerPath.startsWith('node_modules') ||
      lowerPath.startsWith('data') ||
      lowerPath.startsWith('test') ||
      lowerPath.startsWith('nginx') ||
      lowerPath.startsWith('scripts') ||
      lowerPath.startsWith('docs') ||
      lowerPath.startsWith('webhooks') ||
      ['server.js', 'db.js', 'recaptcha.js', 'rate-limiter.js', 'device-detector.js', 'telegram-bot.js'].includes(lowerPath);

    if (isSensitive) {
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('403 Forbidden: Access Denied');
    }

    let filePath = path.join(PUBLIC_DIR, safePath);

    // Case-insensitive fallback for Play1.mp4 and play2.mp4 (supports both /media/ and root)
    if (lowerPath === 'play1.mp4' || lowerPath === 'media/play1.mp4') {
      const inMedia = path.join(PUBLIC_DIR, 'media', 'Play1.mp4');
      filePath = fs.existsSync(inMedia) ? inMedia : path.join(PUBLIC_DIR, 'Play1.mp4');
    } else if (lowerPath === 'play2.mp4' || lowerPath === 'media/play2.mp4') {
      const inMedia = path.join(PUBLIC_DIR, 'media', 'play2.mp4');
      filePath = fs.existsSync(inMedia) ? inMedia : path.join(PUBLIC_DIR, 'play2.mp4');
    }

    if (!filePath.startsWith(PUBLIC_DIR)) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      return res.end('Access Denied');
    }

    fs.stat(filePath, (err, stats) => {
      if (err || !stats.isFile()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('404 Not Found');
      }

      const ext = path.extname(filePath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const range = req.headers.range;

      if (range && stats.size > 0) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stats.size - 1;

        if (isNaN(start) || isNaN(end) || start >= stats.size || end >= stats.size || start > end) {
          res.writeHead(416, {
            'Content-Range': `bytes */${stats.size}`,
            'Content-Type': 'text/plain'
          });
          return res.end('Requested Range Not Satisfiable');
        }

        const chunksize = (end - start) + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stats.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunksize,
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400'
        });

        fs.createReadStream(filePath, { start, end }).pipe(res);
      } else {
        res.writeHead(200, {
          'Content-Type': contentType,
          'Content-Length': stats.size,
          'Accept-Ranges': 'bytes',
          'Cache-Control': (ext === '.mp4' || ext === '.webm' || ext === '.woff2') ? 'public, max-age=86400' : 'no-cache'
        });

        fs.createReadStream(filePath).pipe(res);
      }
    });

  } catch (serverErr) {
    console.error('[Server Error]:', serverErr);
    sqlOps.incrementTelemetry('errors');
    if (!res.headersSent) {
      const isBadJson = serverErr.message && (serverErr.message.includes('JSON') || serverErr.message.includes('Invalid JSON'));
      sendJson(res, isBadJson ? 400 : 500, { error: serverErr.message || 'Internal Server Error' });
    }
  }
});

server.listen(PORT, HOST, () => {
  const displayHost = (HOST === '0.0.0.0' || HOST === '::') ? 'localhost' : HOST;
  webhookQueue.patchExistingFlows();
  webhookQueue.startWorker();
  startPolling().catch(err => console.error('[Telegram Bot] Polling start error:', err.message));
  shopBotManager.startAll().catch(err => console.error('[Shop Bot Manager] Polling start error:', err.message));

  // 24-hour automated database backup to Telegram
  const BACKUP_INTERVAL_MS = 24 * 60 * 60 * 1000;
  setInterval(async () => {
    try {
      console.log('[Backup Scheduler] Starting scheduled daily database backup to Telegram...');
      await sqlOps.backupDatabaseToTelegram();
      console.log('[Backup Scheduler] Scheduled database backup sent successfully.');
    } catch (err) {
      console.error('[Backup Scheduler] Scheduled backup error:', err.message);
    }
  }, BACKUP_INTERVAL_MS).unref();
  console.log('=======================================================');
  console.log(`  UnoAuth Enterprise SQL Server is running!`);
  console.log(`  Host: ${HOST}:${PORT}`);
  console.log(`  URL: http://${displayHost}:${PORT}`);
  console.log(`  Dashboard: http://${displayHost}:${PORT}/dashboard.html`);
  console.log(`  API Stats: http://${displayHost}:${PORT}/api/stats`);
  console.log(`  Engine: Native SQLite (node:sqlite, Node ${process.version})`);
  console.log('=======================================================');
});

async function gracefulShutdown(signal) {
  console.log(`\n[Server] Received ${signal}. Shutting down gracefully...`);
  stopPolling();
  shopBotManager.stopAll();
  // 1. Stop accepting new webhook work and let in-flight POSTs settle.
  //    Rows stay durable in SQLite: anything still `processing` is requeued
  //    by shutdownWorker() (immediate) or recoverStuckDeliveries() on next
  //    boot (crash path) — no event is lost (AT-LEAST-ONCE).
  try {
    if (typeof webhookQueue.shutdownWorker === 'function') {
      await webhookQueue.shutdownWorker(8000);
    } else {
      webhookQueue.stopWorker();
    }
  } catch (_) { /* ignore */ }
  server.close(() => {
    try {
      const { db } = require('./db.js');
      if (db && typeof db.close === 'function') {
        db.close();
        console.log('[Database] SQLite connection closed cleanly.');
      }
    } catch (err) {
      console.error('[Server] Error closing database:', err.message);
    }
    console.log('[Server] Process finished.');
    process.exit(0);
  });

  setTimeout(() => {
    console.error('[Server] Forced shutdown after timeout.');
    process.exit(1);
  }, 15000).unref();
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
