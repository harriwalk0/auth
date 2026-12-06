const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const {
  calculateShannonEntropy,
  analyzeHwidIntegrity,
  evaluateImpossibleTravel
} = require('./device-detector.js');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const UPLOADS_DIR = path.join(DATA_DIR, 'uploads');
const AVATARS_DIR = path.join(UPLOADS_DIR, 'avatars');
const BANNERS_DIR = path.join(UPLOADS_DIR, 'banners');
const BACKGROUNDS_DIR = path.join(UPLOADS_DIR, 'backgrounds');
const MUSIC_DIR = path.join(UPLOADS_DIR, 'music');
if (!fs.existsSync(AVATARS_DIR)) fs.mkdirSync(AVATARS_DIR, { recursive: true });
if (!fs.existsSync(BANNERS_DIR)) fs.mkdirSync(BANNERS_DIR, { recursive: true });
if (!fs.existsSync(BACKGROUNDS_DIR)) fs.mkdirSync(BACKGROUNDS_DIR, { recursive: true });
if (!fs.existsSync(MUSIC_DIR)) fs.mkdirSync(MUSIC_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'unoauth.db');
const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT UNIQUE NOT NULL COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    role TEXT DEFAULT 'developer',
    plan TEXT DEFAULT 'No Subscription',
    company TEXT,
    created_at TEXT NOT NULL,
    telegram_id TEXT,
    telegram_username TEXT,
    avatar_url TEXT,
    banner_url TEXT,
    bio TEXT,
    status_text TEXT,
    avatar_position TEXT DEFAULT '50% 50%',
    music_url TEXT,
    music_title TEXT,
    profile_bg_url TEXT,
    profile_liquid_glass INTEGER DEFAULT 1,
    is_verified INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS friends (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    friend_id TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (friend_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(user_id, friend_id)
  );

  CREATE INDEX IF NOT EXISTS idx_friends_user ON friends(user_id, status);
  CREATE INDEX IF NOT EXISTS idx_friends_friend ON friends(friend_id, status);

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    id TEXT,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    ip_address TEXT DEFAULT '127.0.0.1',
    user_agent TEXT DEFAULT 'Unknown',
    last_active_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    slug TEXT UNIQUE NOT NULL,
    platform TEXT NOT NULL,
    version TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    description TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS licenses (
    id TEXT PRIMARY KEY,
    key TEXT UNIQUE NOT NULL,
    app_id TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    plan TEXT NOT NULL,
    status TEXT DEFAULT 'active',
    max_devices INTEGER DEFAULT 1,
    duration_days INTEGER DEFAULT 30,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    last_activation_at TEXT,
    last_seen_at TEXT,
    notes TEXT,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    license_id TEXT NOT NULL,
    app_id TEXT NOT NULL,
    hwid_hash TEXT NOT NULL,
    os_name TEXT NOT NULL,
    ip_address TEXT,
    status TEXT DEFAULT 'active',
    registered_at TEXT NOT NULL,
    last_seen_at TEXT,
    FOREIGN KEY (license_id) REFERENCES licenses(id) ON DELETE CASCADE,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    username TEXT COLLATE NOCASE,
    company TEXT,
    plan TEXT,
    status TEXT DEFAULT 'active',
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS payments (
    id TEXT PRIMARY KEY,
    order_id TEXT,
    customer_id TEXT,
    customer_name TEXT NOT NULL,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'USD',
    status TEXT DEFAULT 'completed',
    payment_method TEXT,
    plan TEXT,
    date TEXT NOT NULL,
    invoice_url TEXT
  );

  CREATE TABLE IF NOT EXISTS webhooks (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL,
    app_id TEXT,
    url TEXT NOT NULL,
    secret_enc TEXT NOT NULL,
    secret_hint TEXT NOT NULL,
    enabled INTEGER DEFAULT 1,
    events TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    last_delivery_at TEXT,
    last_success_at TEXT,
    failure_count INTEGER DEFAULT 0,
    FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS releases (
    id TEXT PRIMARY KEY,
    app_id TEXT,
    version TEXT NOT NULL,
    checksum TEXT NOT NULL,
    file_size TEXT NOT NULL,
    download_count INTEGER DEFAULT 0,
    status TEXT DEFAULT 'stable',
    created_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS protected_scripts (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    title TEXT,
    raw_code TEXT,
    protected_code TEXT NOT NULL,
    auto_login INTEGER DEFAULT 1,
    virtualized INTEGER DEFAULT 1,
    anti_tamper INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_protected_scripts_app ON protected_scripts(app_id);

  CREATE TABLE IF NOT EXISTS shops (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    app_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    telegram_bot_token TEXT,
    telegram_bot_username TEXT,
    telegram_bot_status TEXT DEFAULT 'stopped',
    discord_webhook_url TEXT,
    currency TEXT DEFAULT 'RUB',
    payment_gateways TEXT DEFAULT '{}',
    products TEXT DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );
  CREATE INDEX IF NOT EXISTS idx_shops_user ON shops(user_id);
  CREATE INDEX IF NOT EXISTS idx_shops_app ON shops(app_id);

  CREATE TABLE IF NOT EXISTS entitlements (
    id TEXT PRIMARY KEY,
    app_id TEXT,
    feature_key TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT,
    plan_level TEXT NOT NULL,
    is_enabled INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS api_keys (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    key_hash TEXT UNIQUE NOT NULL,
    prefix TEXT NOT NULL,
    name TEXT NOT NULL,
    role TEXT DEFAULT 'developer',
    scopes TEXT NOT NULL DEFAULT '[]',
    rate_limit INTEGER DEFAULT 60,
    created_at TEXT NOT NULL,
    expires_at TEXT,
    last_used_at TEXT,
    last_used_ip TEXT,
    revoked_at TEXT,
    status TEXT DEFAULT 'active'
  );

  CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    actor_id TEXT,
    actor_name TEXT NOT NULL,
    actor_role TEXT,
    action TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    details TEXT NOT NULL,
    ip TEXT,
    user_agent TEXT,
    metadata TEXT,
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS telemetry (
    metric_key TEXT PRIMARY KEY,
    metric_value INTEGER DEFAULT 0
  );

  CREATE INDEX IF NOT EXISTS idx_licenses_app ON licenses(app_id);
  CREATE INDEX IF NOT EXISTS idx_licenses_status ON licenses(status);
  CREATE INDEX IF NOT EXISTS idx_devices_license ON devices(license_id);
  CREATE INDEX IF NOT EXISTS idx_devices_app ON devices(app_id);
  CREATE INDEX IF NOT EXISTS idx_audit_time ON audit_logs(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

  CREATE TABLE IF NOT EXISTS blacklist (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL,
    value TEXT NOT NULL,
    reason TEXT NOT NULL,
    banned_by TEXT NOT NULL,
    banned_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS app_resellers (
    id TEXT PRIMARY KEY,
    app_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    assigned_at TEXT NOT NULL,
    assigned_by TEXT NOT NULL,
    notes TEXT,
    FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE(app_id, user_id)
  );

  CREATE UNIQUE INDEX IF NOT EXISTS idx_blacklist_type_val ON blacklist(type, value);
  CREATE INDEX IF NOT EXISTS idx_resellers_app ON app_resellers(app_id);
  CREATE INDEX IF NOT EXISTS idx_resellers_user ON app_resellers(user_id);

  CREATE TABLE IF NOT EXISTS payment_methods (
    id TEXT PRIMARY KEY,
    key TEXT UNIQUE NOT NULL,
    title TEXT NOT NULL,
    currency TEXT NOT NULL DEFAULT 'RUB',
    badge TEXT NOT NULL DEFAULT 'RUB',
    badge_span TEXT,
    icon_html TEXT NOT NULL,
    requisite TEXT DEFAULT '',
    description TEXT,
    is_active INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_payment_methods_active_sort ON payment_methods(is_active, sort_order);

  CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    username TEXT,
    plan TEXT NOT NULL,
    days INTEGER NOT NULL,
    amount REAL NOT NULL,
    currency TEXT DEFAULT 'RUB',
    payment_method TEXT,
    promo_code TEXT,
    status TEXT DEFAULT 'pending',
    platega_transaction_id TEXT,
    platega_url TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    completed_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
  CREATE INDEX IF NOT EXISTS idx_orders_user ON orders(user_id);
  CREATE INDEX IF NOT EXISTS idx_orders_platega_tx ON orders(platega_transaction_id);

  CREATE TABLE IF NOT EXISTS pricing_plans (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    tagline TEXT DEFAULT '',
    description TEXT DEFAULT '',
    badge TEXT DEFAULT '',
    price_30 INTEGER NOT NULL,
    price_90 INTEGER NOT NULL,
    price_lifetime INTEGER NOT NULL,
    price_monthly INTEGER NOT NULL,
    price_yearly INTEGER NOT NULL,
    is_active INTEGER DEFAULT 1,
    sort_order INTEGER DEFAULT 0,
    features TEXT DEFAULT '[]',
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS promotions (
    id TEXT PRIMARY KEY,
    is_active INTEGER DEFAULT 0,
    title TEXT NOT NULL,
    discount_percent INTEGER DEFAULT 0,
    banner_enabled INTEGER DEFAULT 0,
    banner_text TEXT DEFAULT '',
    badge_text TEXT DEFAULT '',
    expires_at TEXT,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS promocodes (
    id TEXT PRIMARY KEY,
    code TEXT UNIQUE NOT NULL COLLATE NOCASE,
    discount_type TEXT DEFAULT 'percent',
    discount_value REAL NOT NULL,
    max_uses INTEGER DEFAULT 0,
    used_count INTEGER DEFAULT 0,
    min_order_amount INTEGER DEFAULT 0,
    expires_at TEXT,
    is_active INTEGER DEFAULT 1,
    created_at TEXT NOT NULL,
    description TEXT DEFAULT ''
  );

  CREATE INDEX IF NOT EXISTS idx_promocodes_code ON promocodes(code);

  CREATE TABLE IF NOT EXISTS security_events (
    id TEXT PRIMARY KEY,
    timestamp TEXT NOT NULL,
    event_type TEXT NOT NULL,
    threat_name TEXT NOT NULL,
    severity TEXT NOT NULL,
    app_name TEXT NOT NULL,
    target_process TEXT,
    details TEXT NOT NULL,
    node_region TEXT NOT NULL,
    ip TEXT NOT NULL,
    latency_ms REAL NOT NULL,
    status TEXT NOT NULL,
    action_taken TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_security_events_time ON security_events(timestamp DESC);
  CREATE INDEX IF NOT EXISTS idx_security_events_status ON security_events(status);
  CREATE INDEX IF NOT EXISTS idx_security_events_type ON security_events(event_type);

  CREATE TABLE IF NOT EXISTS important_people (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    role TEXT NOT NULL,
    short_description TEXT NOT NULL,
    avatar_url TEXT,
    telegram_url TEXT,
    profile_url TEXT,
    order_num INTEGER DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_important_people_order ON important_people(order_num, created_at DESC);
`);

try {
  const vipCols = db.prepare('PRAGMA table_info(important_people)').all().map(c => c.name);
  if (!vipCols.includes('profile_url')) {
    db.exec('ALTER TABLE important_people ADD COLUMN profile_url TEXT;');
  }
} catch (_) { /* ignore */ }

db.exec(`

  CREATE TABLE IF NOT EXISTS telegram_auth_requests (
    id TEXT PRIMARY KEY,
    token TEXT UNIQUE NOT NULL,
    ip_address TEXT,
    user_agent TEXT,
    status TEXT DEFAULT 'pending',
    telegram_user_id TEXT,
    telegram_username TEXT,
    telegram_first_name TEXT,
    telegram_last_name TEXT,
    session_token TEXT,
    user_id TEXT,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    resolved_at TEXT
  );

  CREATE INDEX IF NOT EXISTS idx_tgauth_token ON telegram_auth_requests(token);
  CREATE INDEX IF NOT EXISTS idx_tgauth_status ON telegram_auth_requests(status);

  CREATE TABLE IF NOT EXISTS telegram_binding_tokens (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token TEXT UNIQUE NOT NULL,
    code_word TEXT UNIQUE NOT NULL,
    status TEXT DEFAULT 'pending',
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    used_at TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_tg_bind_code ON telegram_binding_tokens(code_word);
  CREATE INDEX IF NOT EXISTS idx_tg_bind_token ON telegram_binding_tokens(token);
  CREATE INDEX IF NOT EXISTS idx_tg_bind_user ON telegram_binding_tokens(user_id);

  CREATE TABLE IF NOT EXISTS login_attempts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    status TEXT DEFAULT 'pending',
    ip_address TEXT NOT NULL,
    user_agent TEXT,
    browser TEXT NOT NULL,
    os TEXT NOT NULL,
    device TEXT NOT NULL,
    location TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    resolved_at TEXT,
    consumed_at TEXT,
    session_token TEXT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_login_attempts_user ON login_attempts(user_id);
  CREATE INDEX IF NOT EXISTS idx_login_attempts_status ON login_attempts(status);
  CREATE INDEX IF NOT EXISTS idx_login_attempts_created ON login_attempts(created_at DESC);
`);

try {
  const userCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!userCols.includes('telegram_2fa_enabled')) {
    db.exec('ALTER TABLE users ADD COLUMN telegram_2fa_enabled INTEGER DEFAULT 0;');
  }
  if (!userCols.includes('telegram_bound_at')) {
    db.exec('ALTER TABLE users ADD COLUMN telegram_bound_at TEXT;');
  }

  const attCols = db.prepare('PRAGMA table_info(login_attempts)').all().map(c => c.name);
  if (!attCols.includes('confirmed_at')) {
    db.exec('ALTER TABLE login_attempts ADD COLUMN confirmed_at TEXT;');
  }
  if (!attCols.includes('confirmed_by_tg_id')) {
    db.exec('ALTER TABLE login_attempts ADD COLUMN confirmed_by_tg_id TEXT;');
  }
  if (!attCols.includes('code')) {
    db.exec('ALTER TABLE login_attempts ADD COLUMN code TEXT;');
  }
  const relCols = db.prepare('PRAGMA table_info(releases)').all().map(c => c.name);
  if (!relCols.includes('channel')) {
    db.exec("ALTER TABLE releases ADD COLUMN channel TEXT DEFAULT 'stable';");
  }
  if (!relCols.includes('is_mandatory')) {
    db.exec("ALTER TABLE releases ADD COLUMN is_mandatory INTEGER DEFAULT 0;");
  }
  if (!relCols.includes('download_url')) {
    db.exec("ALTER TABLE releases ADD COLUMN download_url TEXT;");
  }
  if (!relCols.includes('file_path')) {
    db.exec("ALTER TABLE releases ADD COLUMN file_path TEXT;");
  }
  if (!relCols.includes('notes')) {
    db.exec("ALTER TABLE releases ADD COLUMN notes TEXT;");
  }
  if (!relCols.includes('min_os_version')) {
    db.exec("ALTER TABLE releases ADD COLUMN min_os_version TEXT;");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS license_entitlements (
      license_id TEXT NOT NULL,
      entitlement_id TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (license_id, entitlement_id),
      FOREIGN KEY (license_id) REFERENCES licenses(id) ON DELETE CASCADE,
      FOREIGN KEY (entitlement_id) REFERENCES entitlements(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_lic_ent_lic ON license_entitlements(license_id);
    CREATE INDEX IF NOT EXISTS idx_lic_ent_ent ON license_entitlements(entitlement_id);
  `);

  // Client Crash Logs Table
  db.exec(`
    CREATE TABLE IF NOT EXISTS client_crash_logs (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL,
      license_key TEXT,
      error_message TEXT NOT NULL,
      stack_trace TEXT,
      executor TEXT,
      platform TEXT,
      place_id TEXT,
      line_number TEXT,
      user_identifier TEXT,
      ip_address TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_crash_app ON client_crash_logs(app_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_crash_key ON client_crash_logs(license_key);
  `);

  // Application columns for sharing & anti-spoof
  const appCols = db.prepare('PRAGMA table_info(applications)').all().map(c => c.name);
  if (!appCols.includes('sharing_guard_enabled')) {
    db.exec("ALTER TABLE applications ADD COLUMN sharing_guard_enabled INTEGER DEFAULT 1;");
  }
  if (!appCols.includes('auto_freeze_sharing')) {
    db.exec("ALTER TABLE applications ADD COLUMN auto_freeze_sharing INTEGER DEFAULT 0;");
  }
  if (!appCols.includes('anti_spoof_enforce')) {
    db.exec("ALTER TABLE applications ADD COLUMN anti_spoof_enforce INTEGER DEFAULT 0;");
  }
  if (!appCols.includes('anti_vm')) {
    db.exec("ALTER TABLE applications ADD COLUMN anti_vm INTEGER DEFAULT 0;");
  }
  if (!appCols.includes('key_prefix')) {
    db.exec("ALTER TABLE applications ADD COLUMN key_prefix TEXT DEFAULT '';");
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS client_accounts (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL,
      username TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      password_salt TEXT NOT NULL,
      license_id TEXT NOT NULL,
      hwid TEXT,
      discord_id TEXT,
      discord_username TEXT,
      discord_avatar TEXT,
      status TEXT DEFAULT 'active',
      created_at TEXT NOT NULL,
      last_login_at TEXT,
      UNIQUE(app_id, username)
    );
  `);
  const caCols = db.prepare('PRAGMA table_info(client_accounts)').all().map(c => c.name);
  if (!caCols.includes('discord_id')) db.exec('ALTER TABLE client_accounts ADD COLUMN discord_id TEXT;');
  if (!caCols.includes('discord_username')) db.exec('ALTER TABLE client_accounts ADD COLUMN discord_username TEXT;');
  if (!caCols.includes('discord_avatar')) db.exec('ALTER TABLE client_accounts ADD COLUMN discord_avatar TEXT;');
  if (!caCols.includes('password_enc')) db.exec('ALTER TABLE client_accounts ADD COLUMN password_enc TEXT;');
  const usrCols = db.prepare('PRAGMA table_info(users)').all().map(c => c.name);
  if (!usrCols.includes('password_enc')) db.exec('ALTER TABLE users ADD COLUMN password_enc TEXT;');

  // License columns for sharing & last known IP
  const licCols = db.prepare('PRAGMA table_info(licenses)').all().map(c => c.name);
  if (!licCols.includes('last_ip')) {
    db.exec("ALTER TABLE licenses ADD COLUMN last_ip TEXT;");
  }
  if (!licCols.includes('last_country')) {
    db.exec("ALTER TABLE licenses ADD COLUMN last_country TEXT;");
  }
  if (!licCols.includes('sharing_flag')) {
    db.exec("ALTER TABLE licenses ADD COLUMN sharing_flag INTEGER DEFAULT 0;");
  }
  if (!licCols.includes('sharing_detected_at')) {
    db.exec("ALTER TABLE licenses ADD COLUMN sharing_detected_at TEXT;");
  }
  if (!licCols.includes('sharing_reason')) {
    db.exec("ALTER TABLE licenses ADD COLUMN sharing_reason TEXT;");
  }

  // Device columns for HWID spoofing & VM analysis
  const devCols = db.prepare('PRAGMA table_info(devices)').all().map(c => c.name);
  if (!devCols.includes('is_spoofed')) {
    db.exec("ALTER TABLE devices ADD COLUMN is_spoofed INTEGER DEFAULT 0;");
  }
  if (!devCols.includes('is_vm')) {
    db.exec("ALTER TABLE devices ADD COLUMN is_vm INTEGER DEFAULT 0;");
  }
  if (!devCols.includes('risk_score')) {
    db.exec("ALTER TABLE devices ADD COLUMN risk_score INTEGER DEFAULT 0;");
  }
  if (!devCols.includes('security_flags')) {
    db.exec("ALTER TABLE devices ADD COLUMN security_flags TEXT DEFAULT '[]';");
  }
} catch (_) { /* ignore */ }


// --- UnoAuth Webhooks v2 (production-grade): encrypted secrets, deliveries ---
db.exec(`
  CREATE TABLE IF NOT EXISTS webhook_deliveries (
    id TEXT PRIMARY KEY,
    webhook_id TEXT NOT NULL,
    event TEXT NOT NULL,
    payload TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    attempt_count INTEGER DEFAULT 0,
    next_retry_at TEXT,
    last_status_code INTEGER,
    last_error TEXT,
    response_body_preview TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    delivered_at TEXT,
    FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_deliveries_webhook ON webhook_deliveries(webhook_id);
  CREATE INDEX IF NOT EXISTS idx_deliveries_status ON webhook_deliveries(status);
  CREATE INDEX IF NOT EXISTS idx_deliveries_next_retry ON webhook_deliveries(next_retry_at);
  CREATE INDEX IF NOT EXISTS idx_deliveries_created ON webhook_deliveries(created_at DESC);
`);

try {
  const delivSql = db.prepare("SELECT sql FROM sqlite_master WHERE type='table' AND name='webhook_deliveries'").get();
  if (delivSql && delivSql.sql && delivSql.sql.includes('webhooks_legacy_v1')) {
    db.exec(`
      PRAGMA foreign_keys = OFF;
      CREATE TABLE IF NOT EXISTS webhook_deliveries_rebuild (
        id TEXT PRIMARY KEY,
        webhook_id TEXT NOT NULL,
        event TEXT NOT NULL,
        payload TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        attempt_count INTEGER DEFAULT 0,
        next_retry_at TEXT,
        last_status_code INTEGER,
        last_error TEXT,
        response_body_preview TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        delivered_at TEXT,
        FOREIGN KEY (webhook_id) REFERENCES webhooks(id) ON DELETE CASCADE
      );
      INSERT INTO webhook_deliveries_rebuild SELECT * FROM webhook_deliveries;
      DROP TABLE webhook_deliveries;
      ALTER TABLE webhook_deliveries_rebuild RENAME TO webhook_deliveries;
      CREATE INDEX IF NOT EXISTS idx_deliveries_webhook ON webhook_deliveries(webhook_id);
      CREATE INDEX IF NOT EXISTS idx_deliveries_status ON webhook_deliveries(status);
      CREATE INDEX IF NOT EXISTS idx_deliveries_next_retry ON webhook_deliveries(next_retry_at);
      CREATE INDEX IF NOT EXISTS idx_deliveries_created ON webhook_deliveries(created_at DESC);
      PRAGMA foreign_keys = ON;
    `);
  }
} catch (_) { /* ignore */ }

try {
  const whCols = db.prepare('PRAGMA table_info(webhooks)').all().map(c => c.name);
  const needsV2 = !whCols.includes('owner_id') || !whCols.includes('secret_enc') || !whCols.includes('events');
  if (needsV2) {
    // Migrate legacy table (id, app_id, url, event_type, status, secret, ...) to v2.
    // Reads pepper the same way as webhook-crypto.js (env first, then settings).
    const now = new Date().toISOString();
    let pepper = process.env.UNAUTH_PEPPER;
    try {
      const row = db.prepare("SELECT value FROM settings WHERE key = 'UNAUTH_PEPPER'").get();
      if ((!pepper || pepper.length < 16) && row && row.value && String(row.value).length >= 16) {
        pepper = String(row.value);
      }
    } catch (_) { /* settings may not exist yet */ }
    if (!pepper || pepper.length < 16) pepper = 'unoauth-fallback-pepper-change-in-prod-32ch!!';
    const encKey = crypto.createHash('sha256').update(String(pepper), 'utf8').digest();
    const encryptInline = (plaintext) => {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
      const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
      return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
    };

    db.exec('ALTER TABLE webhooks RENAME TO webhooks_legacy_v1;');
    db.exec(`
      CREATE TABLE webhooks (
        id TEXT PRIMARY KEY,
        owner_id TEXT NOT NULL,
        app_id TEXT,
        url TEXT NOT NULL,
        secret_enc TEXT NOT NULL,
        secret_hint TEXT NOT NULL,
        enabled INTEGER DEFAULT 1,
        events TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        last_delivery_at TEXT,
        last_success_at TEXT,
        failure_count INTEGER DEFAULT 0,
        FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
      );
      CREATE INDEX IF NOT EXISTS idx_webhooks_owner ON webhooks(owner_id);
      CREATE INDEX IF NOT EXISTS idx_webhooks_app ON webhooks(app_id);
      CREATE INDEX IF NOT EXISTS idx_webhooks_enabled ON webhooks(enabled);
    `);

    const legacy = db.prepare('SELECT * FROM webhooks_legacy_v1').all();
    const ins = db.prepare(`
      INSERT INTO webhooks (id, owner_id, app_id, url, secret_enc, secret_hint, enabled, events, created_at, updated_at, last_delivery_at, last_success_at, failure_count)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)
    `);
    for (const r of legacy) {
      let ownerId = 'usr-admin-01';
      try {
        if (r.app_id) {
          const app = db.prepare('SELECT owner_id FROM applications WHERE id = ?').get(r.app_id);
          if (app && app.owner_id) ownerId = app.owner_id;
        }
      } catch (_) { /* keep fallback */ }
      const rawSecret = r.secret && String(r.secret).trim() ? String(r.secret) : ('whsec_' + crypto.randomBytes(32).toString('hex'));
      const hint = rawSecret.length > 8 ? `whsec_...${rawSecret.slice(-4)}` : '****';
      let enc;
      try {
        enc = rawSecret.startsWith('whsec_') && r.secret ? encryptInline(rawSecret) : encryptInline(rawSecret);
      } catch (_) {
        enc = encryptInline('whsec_' + crypto.randomBytes(32).toString('hex'));
      }
      const singleEvent = r.event_type ? [String(r.event_type)] : ['license.created'];
      ins.run(
        r.id, ownerId, r.app_id || null, r.url, enc, hint,
        r.status === 'active' ? 1 : 0, JSON.stringify(singleEvent),
        now, now, r.last_triggered_at || null, Number(r.failure_count) || 0
      );
    }
    console.log(`[DB] Migrated ${legacy.length} legacy webhook(s) to webhooks v2 schema.`);
  } else {
    db.exec(`
      CREATE INDEX IF NOT EXISTS idx_webhooks_owner ON webhooks(owner_id);
      CREATE INDEX IF NOT EXISTS idx_webhooks_app ON webhooks(app_id);
      CREATE INDEX IF NOT EXISTS idx_webhooks_enabled ON webhooks(enabled);
      CREATE INDEX IF NOT EXISTS idx_deliveries_webhook ON webhook_deliveries(webhook_id);
      CREATE INDEX IF NOT EXISTS idx_deliveries_status ON webhook_deliveries(status);
      CREATE INDEX IF NOT EXISTS idx_deliveries_next_retry ON webhook_deliveries(next_retry_at);
      CREATE INDEX IF NOT EXISTS idx_deliveries_created ON webhook_deliveries(created_at DESC);
    `);
  }
} catch (e) {
  console.warn('[DB Webhook Migration Warning]:', e.message);
}

// --- Webhook delivery states v3: canonical set pending/processing/delivered/
// retrying/failed (+cancelled for admin actions). Older releases wrote
// 'success' and 'in_progress'; normalize them so the worker's atomic
// transition guards (WHERE status IN (...)) see a consistent state machine.
try {
  db.prepare(`UPDATE webhook_deliveries SET status = 'processing' WHERE status = 'in_progress'`).run();
  db.prepare(`UPDATE webhook_deliveries SET status = 'delivered' WHERE status = 'success'`).run();
} catch (e) {
  console.warn('[DB Webhook Status Migration Warning]:', e.message);
}

try {
  const userCols = db.prepare("PRAGMA table_info(users)").all();
  if (userCols.some(c => c.name === 'email') && !userCols.some(c => c.name === 'username')) {
    db.exec("ALTER TABLE users RENAME COLUMN email TO username;");
  }
  if (!userCols.some(c => c.name === 'telegram_id')) {
    db.exec("ALTER TABLE users ADD COLUMN telegram_id TEXT;");
  }
  if (!userCols.some(c => c.name === 'telegram_username')) {
    db.exec("ALTER TABLE users ADD COLUMN telegram_username TEXT;");
  }
  if (!userCols.some(c => c.name === 'avatar_url')) {
    db.exec("ALTER TABLE users ADD COLUMN avatar_url TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'banner_url')) {
    db.exec("ALTER TABLE users ADD COLUMN banner_url TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'bio')) {
    db.exec("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'status_text')) {
    db.exec("ALTER TABLE users ADD COLUMN status_text TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'avatar_position')) {
    db.exec("ALTER TABLE users ADD COLUMN avatar_position TEXT DEFAULT '50% 50%';");
  }
  if (!userCols.some(c => c.name === 'music_url')) {
    db.exec("ALTER TABLE users ADD COLUMN music_url TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'music_title')) {
    db.exec("ALTER TABLE users ADD COLUMN music_title TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'profile_bg_url')) {
    db.exec("ALTER TABLE users ADD COLUMN profile_bg_url TEXT DEFAULT NULL;");
  }
  if (!userCols.some(c => c.name === 'profile_liquid_glass')) {
    db.exec("ALTER TABLE users ADD COLUMN profile_liquid_glass INTEGER DEFAULT 1;");
  }
  if (!userCols.some(c => c.name === 'is_verified')) {
    db.exec("ALTER TABLE users ADD COLUMN is_verified INTEGER DEFAULT 0;");
  }
  const custCols = db.prepare("PRAGMA table_info(customers)").all();
  if (custCols.some(c => c.name === 'email') && !custCols.some(c => c.name === 'username')) {
    db.exec("ALTER TABLE customers RENAME COLUMN email TO username;");
  }
  const tgReqCols = db.prepare("PRAGMA table_info(telegram_auth_requests)").all();
  const tgColsToAdd = [
    { name: 'ip_address', type: 'TEXT' },
    { name: 'user_agent', type: 'TEXT' },
    { name: 'status', type: "TEXT DEFAULT 'pending'" },
    { name: 'telegram_user_id', type: 'TEXT' },
    { name: 'telegram_username', type: 'TEXT' },
    { name: 'telegram_first_name', type: 'TEXT' },
    { name: 'telegram_last_name', type: 'TEXT' },
    { name: 'session_token', type: 'TEXT' },
    { name: 'user_id', type: 'TEXT' },
    { name: 'created_at', type: 'TEXT' },
    { name: 'expires_at', type: 'TEXT' },
    { name: 'resolved_at', type: 'TEXT' }
  ];
  for (const col of tgColsToAdd) {
    if (!tgReqCols.some(c => c.name === col.name)) {
      db.exec(`ALTER TABLE telegram_auth_requests ADD COLUMN ${col.name} ${col.type};`);
    }
  }

  const auditCols = db.prepare("PRAGMA table_info(audit_logs)").all().map(c => c.name);
  if (!auditCols.includes('actor_id')) {
    db.exec("ALTER TABLE audit_logs ADD COLUMN actor_id TEXT;");
  }
  if (!auditCols.includes('actor_name')) {
    if (auditCols.includes('actor')) {
      db.exec("ALTER TABLE audit_logs RENAME COLUMN actor TO actor_name;");
    } else {
      db.exec("ALTER TABLE audit_logs ADD COLUMN actor_name TEXT DEFAULT 'System';");
    }
  }
  if (!auditCols.includes('actor_role')) {
    db.exec("ALTER TABLE audit_logs ADD COLUMN actor_role TEXT;");
  }
  if (!auditCols.includes('user_agent')) {
    db.exec("ALTER TABLE audit_logs ADD COLUMN user_agent TEXT;");
  }
  if (!auditCols.includes('metadata')) {
    db.exec("ALTER TABLE audit_logs ADD COLUMN metadata TEXT;");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_audit_logs_time ON audit_logs(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_actor ON audit_logs(actor_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_target ON audit_logs(target_type, target_id);
    CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action);

    CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_update
    BEFORE UPDATE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be updated');
    END;

    CREATE TRIGGER IF NOT EXISTS trg_audit_logs_no_delete
    BEFORE DELETE ON audit_logs
    BEGIN
      SELECT RAISE(ABORT, 'Audit logs are immutable and cannot be deleted');
    END;
  `);

  const appCols = db.prepare("PRAGMA table_info(applications)").all();
  const appColNames = appCols.map(c => c.name);
  if (!appColNames.includes('owner_id')) {
    db.exec("ALTER TABLE applications ADD COLUMN owner_id TEXT;");
  }
  if (!appColNames.includes('app_secret')) {
    db.exec("ALTER TABLE applications ADD COLUMN app_secret TEXT;");
  }
  if (!appColNames.includes('service_status')) {
    db.exec("ALTER TABLE applications ADD COLUMN service_status TEXT DEFAULT 'undetected';");
  }
  if (!appColNames.includes('motd')) {
    db.exec("ALTER TABLE applications ADD COLUMN motd TEXT DEFAULT '';");
  }
  if (!appColNames.includes('killswitch_active')) {
    db.exec("ALTER TABLE applications ADD COLUMN killswitch_active INTEGER DEFAULT 0;");
  }
  if (!appColNames.includes('e2ee_enabled')) {
    db.exec("ALTER TABLE applications ADD COLUMN e2ee_enabled INTEGER DEFAULT 1;");
  }
  if (!appColNames.includes('heartbeat_enabled')) {
    db.exec("ALTER TABLE applications ADD COLUMN heartbeat_enabled INTEGER DEFAULT 1;");
  }
  if (!appColNames.includes('heartbeat_interval')) {
    db.exec("ALTER TABLE applications ADD COLUMN heartbeat_interval INTEGER DEFAULT 30;");
  }
  if (!appColNames.includes('anti_debug_enforce')) {
    db.exec("ALTER TABLE applications ADD COLUMN anti_debug_enforce INTEGER DEFAULT 1;");
  }
  if (!appColNames.includes('shadowban_mode')) {
    db.exec("ALTER TABLE applications ADD COLUMN shadowban_mode INTEGER DEFAULT 0;");
  }
  if (!appColNames.includes('theme_config')) {
    db.exec("ALTER TABLE applications ADD COLUMN theme_config TEXT DEFAULT NULL;");
  }
  if (!appColNames.includes('getkey_config')) {
    db.exec("ALTER TABLE applications ADD COLUMN getkey_config TEXT DEFAULT NULL;");
  }

  const licColNames = db.prepare("PRAGMA table_info(licenses)").all().map(c => c.name);
  if (!licColNames.includes('reseller_id')) {
    db.exec("ALTER TABLE licenses ADD COLUMN reseller_id TEXT DEFAULT NULL;");
  }

  const resellerColNames = db.prepare("PRAGMA table_info(app_resellers)").all().map(c => c.name);
  if (!resellerColNames.includes('key_quota')) {
    db.exec("ALTER TABLE app_resellers ADD COLUMN key_quota INTEGER DEFAULT 50;");
  }
  if (!resellerColNames.includes('keys_issued')) {
    db.exec("ALTER TABLE app_resellers ADD COLUMN keys_issued INTEGER DEFAULT 0;");
  }
  if (!resellerColNames.includes('allowed_plans')) {
    db.exec("ALTER TABLE app_resellers ADD COLUMN allowed_plans TEXT DEFAULT 'all';");
  }
  if (!resellerColNames.includes('can_reset_hwid')) {
    db.exec("ALTER TABLE app_resellers ADD COLUMN can_reset_hwid INTEGER DEFAULT 1;");
  }

  db.exec("UPDATE applications SET owner_id = 'usr-admin-01' WHERE id = 'app-7ec46f8d' AND owner_id IS NULL;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS app_subscriptions (
      id TEXT PRIMARY KEY,
      app_id TEXT NOT NULL,
      name TEXT NOT NULL,
      level INTEGER NOT NULL DEFAULT 1,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      FOREIGN KEY (app_id) REFERENCES applications(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_app_subs_app ON app_subscriptions(app_id);
    CREATE INDEX IF NOT EXISTS idx_app_subs_level ON app_subscriptions(app_id, level);
  `);

  try {
    const existingApps = db.prepare('SELECT id FROM applications').all();
    const checkSubStmt = db.prepare('SELECT COUNT(*) as c FROM app_subscriptions WHERE app_id = ?');
    const insertSubStmt = db.prepare(`
      INSERT INTO app_subscriptions (id, app_id, name, level, status, created_at)
      VALUES (?, ?, 'default', 1, 'active', ?)
    `);
    for (const a of existingApps) {
      if (checkSubStmt.get(a.id).c === 0) {
        insertSubStmt.run(`sub-${crypto.randomBytes(4).toString('hex')}`, a.id, new Date().toISOString());
      }
    }
  } catch (_) { /* ignore */ }

  try {
    db.prepare("ALTER TABLE licenses ADD COLUMN level INTEGER DEFAULT 1").run();
  } catch (_) {}
  try {
    db.prepare("ALTER TABLE licenses ADD COLUMN subscription TEXT DEFAULT 'default'").run();
  } catch (_) {}

  const apiKeyCols = db.prepare("PRAGMA table_info(api_keys)").all();
  const apiKeyColNames = apiKeyCols.map(c => c.name);
  if (!apiKeyColNames.includes('user_id')) {
    db.exec("ALTER TABLE api_keys ADD COLUMN user_id TEXT DEFAULT 'usr-admin-01';");
  }
  if (!apiKeyColNames.includes('scopes')) {
    db.exec("ALTER TABLE api_keys ADD COLUMN scopes TEXT DEFAULT '[\"*\"]';");
  }
  if (!apiKeyColNames.includes('rate_limit')) {
    db.exec("ALTER TABLE api_keys ADD COLUMN rate_limit INTEGER DEFAULT 60;");
  }
  if (!apiKeyColNames.includes('expires_at')) {
    db.exec("ALTER TABLE api_keys ADD COLUMN expires_at TEXT;");
  }
  if (!apiKeyColNames.includes('last_used_ip')) {
    db.exec("ALTER TABLE api_keys ADD COLUMN last_used_ip TEXT;");
  }
  if (!apiKeyColNames.includes('revoked_at')) {
    db.exec("ALTER TABLE api_keys ADD COLUMN revoked_at TEXT;");
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_api_keys_hash ON api_keys(key_hash);
    CREATE INDEX IF NOT EXISTS idx_api_keys_user ON api_keys(user_id);
    CREATE INDEX IF NOT EXISTS idx_api_keys_status ON api_keys(status);
  `);

  // Ensure default primary payment methods are active for online Platega checkout if none active
  const activePmCount = db.prepare("SELECT COUNT(*) as c FROM payment_methods WHERE is_active = 1").get().c;
  if (activePmCount === 0) {
    db.exec("UPDATE payment_methods SET is_active = 1 WHERE key IN ('sbp', 'mir', 'sberpay', 'visa_rub', 'mastercard', 'cryptobot');");
  }

  // Ensure payments table has order_id column
  const paymentCols = db.prepare("PRAGMA table_info(payments)").all();
  const paymentColNames = paymentCols.map(c => c.name);
  if (!paymentColNames.includes('order_id')) {
    db.exec("ALTER TABLE payments ADD COLUMN order_id TEXT;");
  }
} catch (e) {
  console.warn('[DB Migration Warning]:', e.message);
}

const safeVal = (val, fallback = null) => (val !== undefined && val !== null ? val : fallback);

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { hash, salt };
}

function verifyPassword(password, hash, salt) {
  try {
    const check = crypto.scryptSync(password, salt, 64).toString('hex');
    return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(check, 'hex'));
  } catch {
    return false;
  }
}

const SENSITIVE_KEY_PATTERN = /(password|pass|secret|token|bearer|authorization|cookie|pepper|captcha|api_?key|apikey|key_hash|private|credential|hash|salt)/i;

function sanitizeAuditObject(obj, depth = 0) {
  if (depth > 6 || obj === null || typeof obj !== 'object') return obj;
  if (Array.isArray(obj)) {
    return obj.map(item => (typeof item === 'object' ? sanitizeAuditObject(item, depth + 1) : item));
  }
  const clean = {};
  for (const [k, v] of Object.entries(obj)) {
    if (SENSITIVE_KEY_PATTERN.test(k) && !k.toLowerCase().includes('prefix')) {
      clean[k] = '[REDACTED]';
    } else if (v && typeof v === 'object') {
      clean[k] = sanitizeAuditObject(v, depth + 1);
    } else if (typeof v === 'string') {
      if (/bearer\s+[a-zA-Z0-9_\-\.]+/i.test(v)) {
        clean[k] = v.replace(/bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED]');
      } else if (k.toLowerCase().includes('prefix') && v.startsWith('uno_live_')) {
        clean[k] = v;
      } else if (v.startsWith('whsec_')) {
        clean[k] = '[REDACTED]';
      } else if (v.startsWith('uno_') && !v.endsWith('...')) {
        clean[k] = '[REDACTED]';
      } else if (v.startsWith('6Le') || v.startsWith('6Lf')) {
        clean[k] = '[REDACTED]';
      } else {
        clean[k] = v;
      }
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

function sanitizeAuditDetails(details) {
  if (!details || typeof details !== 'string') return details || '';
  return details
    .replace(/bearer\s+[a-zA-Z0-9_\-\.]+/gi, 'Bearer [REDACTED]')
    .replace(/password[=:]\s*[^\s,;]+/gi, 'password=[REDACTED]')
    .replace(/secret[=:]\s*[^\s,;]+/gi, 'secret=[REDACTED]')
    .replace(/token[=:]\s*[^\s,;]+/gi, 'token=[REDACTED]');
}

const CONFIG_SCHEMA = {
  server: {
    title: 'Сервер и порты',
    icon: 'bi-globe',
    description: 'Сетевые параметры, адресация и порты ядра UnoAuth Enterprise',
    items: [
      { key: 'UNAUTH_HOST', label: 'Хост API (Bind Host)', type: 'text', default: '127.0.0.1', desc: 'Сетевой интерфейс для прослушивания входящих запросов API (127.0.0.1 или 0.0.0.0)' },
      { key: 'UNAUTH_PORT', label: 'Порт REST API', type: 'number', default: '3000', desc: 'Основной порт REST API сервиса UnoAuth Enterprise' },
      { key: 'UNAUTH_PUBLIC_URL', label: 'Публичный HTTPS URL', type: 'text', default: 'https://unoauth.su', desc: 'Публичный URL для вебхуков, Telegram Mini App и перенаправлений клиентов' },
      { key: 'UNAUTH_CORS_ORIGINS', label: 'CORS Origins', type: 'text', default: '', desc: 'Разрешенные домены через запятую (пусто = запрещено, * = разрешить всем)' },
      { key: 'UNAUTH_TEST_WEB_PORT', label: 'Порт HTML-тестера', type: 'number', default: '8080', desc: 'Порт веб-тестера лицензий и эмулятора клиента' },
      { key: 'UNAUTH_ISSUER', label: 'Token Issuer (iss)', type: 'text', default: 'unoauth', desc: 'Идентификатор издателя токенов (claim iss в JWT)' },
      { key: 'UNAUTH_DB_PATH', label: 'Путь к файлу SQLite БД', type: 'text', default: './data/unoauth.db', desc: 'Относительный или абсолютный путь к файлу базы данных SQLite' }
    ]
  },
  security_ttl: {
    title: 'Безопасность и TTL токенов',
    icon: 'bi-shield-check',
    description: 'Сроки жизни токенов, сессий, окно Replay Window и лимиты запросов',
    items: [
      { key: 'UNAUTH_OFFLINE_TTL_SECONDS', label: 'TTL оффлайн-лицензии (сек)', type: 'number', default: '86400', desc: 'Время действия оффлайн-сертификата устройства без связи с сервером (86400 = 24 часа)' },
      { key: 'UNAUTH_SESSION_TTL_SECONDS', label: 'TTL веб-сессий (сек)', type: 'number', default: '2592000', desc: 'Срок жизни веб-сессий администраторов и разработчиков (2592000 = 30 дней)' },
      { key: 'UNAUTH_JWT_TTL_SECONDS', label: 'TTL JWT токенов (сек)', type: 'number', default: '900', desc: 'Время жизни короткоживущих JWT токенов доступа (900 = 15 минут)' },
      { key: 'UNAUTH_CUSTOMER_REFRESH_TTL_SECONDS', label: 'TTL Refresh токенов (сек)', type: 'number', default: '2592000', desc: 'Срок жизни долгоживущих refresh токенов клиентов (2592000 = 30 дней)' },
      { key: 'UNAUTH_REPLAY_WINDOW_SECONDS', label: 'Окно Replay Window (сек)', type: 'number', default: '300', desc: 'Допустимое отклонение таймстемпа для защиты от replay-атак перехвата' },
      { key: 'UNAUTH_DEVICE_RESET_COOLDOWN_HOURS', label: 'Кулдаун сброса HWID (часы)', type: 'number', default: '168', desc: 'Минимальный интервал между самостоятельными отвязками устройств пользователем (168 = 7 дней)' },
      { key: 'UNAUTH_RATE_LIMIT_PER_MINUTE', label: 'Общий Rate Limit (запросов/мин)', type: 'number', default: '60', desc: 'Максимум API-запросов с одного IP-адреса в минуту' },
      { key: 'UNAUTH_LOGIN_RATE_LIMIT_PER_MINUTE', label: 'Rate Limit авторизации (запросов/мин)', type: 'number', default: '10', desc: 'Лимит попыток входа для предотвращения brute-force атак' },
      { key: 'UNAUTH_INVOICE_RATE_LIMIT_PER_MINUTE', label: 'Rate Limit платежей (запросов/мин)', type: 'number', default: '10', desc: 'Лимит генерации счетов и создания транзакций в минуту' }
    ]
  },
  secrets: {
    title: 'Криптография и секреты',
    icon: 'bi-key-fill',
    description: 'HMAC Pepper, токены доступа к API автоматизации и ключи подписи',
    items: [
      { key: 'UNAUTH_PEPPER', label: 'Секретный Pepper', type: 'password', secret: true, default: 'development-only-change-me-unoauth-pepper-secret-key-32ch', desc: 'Криптографическая соль для HMAC-хеширования паролей и токенов (≥32 символов)' },
      { key: 'UNAUTH_PEPPER_PREVIOUS', label: 'Предыдущий Pepper (Ротация)', type: 'password', secret: true, default: '', desc: 'Предыдущий pepper для валидации старых JWT в окне бесшовной ротации ключей' },
      { key: 'UNAUTH_ADMIN_API_TOKEN', label: 'Admin API Bearer Token', type: 'password', secret: true, default: 'unoauth_admin_secret_token_change_in_prod', desc: 'Статический Bearer токен для CI/CD и внешней интеграции бэкенда' },
      { key: 'UNAUTH_SIGNING_KID', label: 'Signing Key ID (KID)', type: 'text', default: 'main-1', desc: 'Идентификатор активного ключа криптографической подписи в keystore' }
    ]
  },
  recaptcha: {
    title: 'UnoShield Meme Captcha & Защита',
    icon: 'bi-shield-shaded',
    description: 'Параметры защиты публичных auth-форм от ботов с помощью интерактивных мемов UnoShield',
    items: [
      { key: 'CAPTCHA_ENABLED', label: 'Включить защиту капчей', type: 'boolean', default: 'true', desc: 'Включение обязательной проверки мемов для входа и регистрации' },
      { key: 'RECAPTCHA_SITE_KEY', label: 'Legacy reCAPTCHA Site Key', type: 'text', default: '6LeHk8ItAAAAAIQ8NZwYPTS36NmtGn7FYM49w4rj', desc: 'Публичный ключ сайта Google reCAPTCHA (клиентский, резерв)' },
      { key: 'RECAPTCHA_SECRET_KEY', label: 'Legacy reCAPTCHA Secret Key', type: 'password', secret: true, default: '', desc: 'Секретный ключ Google reCAPTCHA для валидации на бэкенде' },
      { key: 'RECAPTCHA_ENABLED', label: 'Включить защиту reCAPTCHA (fallback)', type: 'boolean', default: 'true', desc: 'Включение обязательной проверки капчи' }
    ]
  },
  telegram: {
    title: 'Telegram Бот & Сообщество',
    icon: 'bi-telegram',
    description: 'Параметры интеграции Telegram Bot API для уведомлений и поддержки',
    items: [
      { key: 'UNAUTH_TELEGRAM_BOT_TOKEN', label: 'Токен Telegram бота', type: 'password', secret: true, default: '', desc: 'Секретный API токен бота от @BotFather' },
      { key: 'UNAUTH_TELEGRAM_BOT_USERNAME', label: 'Юзернейм бота', type: 'text', default: '', desc: 'Имя бота в Telegram без символа @' },
      { key: 'UNAUTH_TELEGRAM_ADMIN_IDS', label: 'ID администраторов Telegram', type: 'text', default: '123456789', desc: 'Telegram ID администраторов через запятую для системных алертов' },
      { key: 'UNAUTH_SUPPORT_URL', label: 'Ссылка на поддержку', type: 'text', default: 'https://t.me/unoauth_support', desc: 'Ссылка на чат техподдержки для пользователей' },
      { key: 'UNAUTH_TERMS_URL', label: 'Ссылка на Terms of Service', type: 'text', default: '', desc: 'Ссылка на пользовательское соглашение и оферту' }
    ]
  },
  products_pricing: {
    title: 'Тарифы & Telegram Stars',
    icon: 'bi-gem',
    description: 'Настройки цен и базового продукта монетизации через Telegram Stars',
    items: [
      { key: 'UNAUTH_PRODUCT_NAME', label: 'Название продукта по умолчанию', type: 'text', default: 'UnoAuth Protected App', desc: 'Имя продукта, автоматически создаваемого при первом запуске' },
      { key: 'UNAUTH_PRODUCT_ID', label: 'ID / Slug продукта', type: 'text', default: 'uno-main-app', desc: 'Уникальный идентификатор стартового продукта' },
      { key: 'UNAUTH_PLAN_7D_STARS', label: 'Тариф 7 дней (Stars)', type: 'number', default: '100', desc: 'Стоимость недельного доступа в Telegram Stars' },
      { key: 'UNAUTH_PLAN_30D_STARS', label: 'Тариф 30 дней (Stars)', type: 'number', default: '300', desc: 'Стоимость месячного доступа в Telegram Stars' },
      { key: 'UNAUTH_PLAN_LIFETIME_STARS', label: 'Тариф Навсегда (Stars)', type: 'number', default: '1500', desc: 'Стоимость пожизненной лицензии в Telegram Stars' }
    ]
  },
  billing_platega: {
    title: 'Платежный эквайринг Platega.io',
    icon: 'bi-credit-card-2-front',
    description: 'Официальный шлюз Platega.io для приема платежей: СБП, банковские карты МИР/Visa/Mastercard, SberPay и криптовалюты',
    items: [
      { key: 'PLATEGA_ENABLED', label: 'Включить прием платежей Platega', type: 'boolean', default: 'true', desc: 'Активирует создание реальных платежных ссылок Platega при оформлении подписки' },
      { key: 'PLATEGA_MERCHANT_ID', label: 'Platega Merchant ID (UUID)', type: 'text', default: '', desc: 'Ваш идентификатор мерчанта из личного кабинета Platega' },
      { key: 'PLATEGA_SECRET', label: 'Platega API Secret', type: 'password', secret: true, default: '', desc: 'Секретный ключ API из настроек мерчанта Platega' },
      { key: 'PLATEGA_API_URL', label: 'Platega API URL', type: 'text', default: 'https://app.platega.io', desc: 'Базовый адрес API Platega (по умолчанию https://app.platega.io)' }
    ]
  },
  developer_quotas: {
    title: 'Лимиты платформы разработчиков',
    icon: 'bi-rocket-takeoff-fill',
    description: 'Квоты приложений и генерации лицензионных ключей по тарифам',
    items: [
      { key: 'UNAUTH_TRIAL_APP_LIMIT', label: 'Лимит приложений (Trial)', type: 'number', default: '1', desc: 'Максимум создаваемых приложений для разработчиков на бесплатном тарифе' },
      { key: 'UNAUTH_PRO_APP_LIMIT', label: 'Лимит приложений (Pro)', type: 'number', default: '5', desc: 'Максимум создаваемых приложений для разработчиков с тарифом Pro' },
      { key: 'UNAUTH_LIFETIME_APP_LIMIT', label: 'Лимит приложений (Lifetime)', type: 'number', default: '25', desc: 'Максимум приложений для владельцев пожизненной подписки' },
      { key: 'UNAUTH_MAX_KEYS_PER_APP', label: 'Максимум ключей на приложение', type: 'number', default: '10000', desc: 'Лимит лицензионных ключей, привязанных к одному приложению' },
      { key: 'UNAUTH_DEFAULT_APP_OFFLINE_TTL_SECONDS', label: 'Оффлайн TTL приложения по умолчанию (сек)', type: 'number', default: '86400', desc: 'Начальный оффлайн TTL для новых приложений' }
    ]
  },
  telegram_security: {
    title: 'Telegram 2FA & Безопасность входа',
    icon: 'bi-lock-fill',
    description: 'Двухфакторная авторизация через Telegram-бота и интерактивные подтверждения',
    items: [
      { key: 'UNAUTH_TELEGRAM_2FA_DEFAULT', label: 'Включать 2FA по умолчанию', type: 'boolean', default: 'false', desc: 'Автоматически требовать 2FA для аккаунтов с привязанным Telegram' },
      { key: 'UNAUTH_TELEGRAM_ATTEMPT_TTL_MINUTES', label: 'Срок жизни запроса на вход (мин)', type: 'number', default: '3', desc: 'Время ожидания нажатия кнопки подтверждения в Telegram (3 минуты)' },
      { key: 'UNAUTH_TELEGRAM_BIND_TTL_MINUTES', label: 'Срок жизни кода привязки (мин)', type: 'number', default: '5', desc: 'Время действия одноразового кодового слова для привязки Telegram' }
    ]
  },
  unoshield_security: {
    title: 'UnoShield Защита ядра (Runtime)',
    icon: 'bi-lightning-charge-fill',
    description: 'Низкоуровневая защита приложения от отладки, дампов памяти и виртуализации',
    items: [
      { key: 'heartbeat_interval', label: 'Интервал Heartbeat (сек)', type: 'number', default: '60', desc: 'Частота отправки защищенного пинга клиентским приложением' },
      { key: 'max_offline_hours', label: 'Макс. время оффлайн (часы)', type: 'number', default: '72', desc: 'Максимальный период работы клиента без связи с сервером' },
      { key: 'rate_limit_per_min', label: 'Rate Limit защиты (запросов/мин)', type: 'number', default: '120', desc: 'Порог срабатывания защиты от сетевого флуда' },
      { key: 'enforce_tpm', label: 'Требовать Hardware TPM 2.0', type: 'boolean', default: 'true', desc: 'Аппаратная привязка лицензии к криптографическому чипу TPM' },
      { key: 'anti_debug', label: 'Anti-Debug Защита', type: 'boolean', default: 'true', desc: 'Принудительное завершение процесса при обнаружении отладчиков (Frida, x64dbg)' },
      { key: 'anti_vm', label: 'Anti-VM Блокировка', type: 'boolean', default: 'true', desc: 'Блокировка запуска внутри виртуальных машин и гипервизоров (VMware, VirtualBox)' },
      { key: 'auto_ban_spoofing', label: 'Автобан при спуфинге HWID', type: 'boolean', default: 'true', desc: 'Автоматическое занесение в черный список при попытке подмены HWID или MAC' },
      { key: 'payload_streaming', label: 'Потоковая передача байт-кода', type: 'boolean', default: 'true', desc: 'Расшифровка и выполнение защищенных модулей на лету в ОЗУ' }
    ]
  },
  seasonal_theme: {
    title: 'Сезонное оформление (Halloween)',
    icon: 'bi-moon-stars-fill',
    description: 'Хэллоуинская тема оформления: тыквы, мистические анимации, летучие мыши и неоновый эмбер-стиль',
    items: [
      { key: 'THEME_HALLOWEEN_ENABLED', label: 'Хэллоуинский режим (Halloween Mode)', type: 'boolean', default: 'false', desc: 'Активирует праздничную тему Хэллоуина на лендинге и во всех разделах Studio' },
      { key: 'HALLOWEEN_FLYING_BATS', label: 'Летучие мыши и паутина', type: 'boolean', default: 'true', desc: 'Отображение парящих летучих мышей, паутины и мистического тумана' },
      { key: 'HALLOWEEN_JACK_LANTERN', label: 'Светильники Джека и тыквы', type: 'boolean', default: 'true', desc: 'Интерактивные тыквы, мерцающие свечи и праздничные бейджи' },
      { key: 'HALLOWEEN_SPOOKY_GLOW', label: 'Неоновый эмбер-эффект (Spooky Glow)', type: 'boolean', default: 'true', desc: 'Переключение акцентного неонового свечения на тыквенно-мистический спектр' }
    ]
  }
};

function seedDatabase() {
  const countUsers = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (countUsers === 0) {
    console.log('[SQL Database] Initializing schema and datasets...');

    const adminCreds = hashPassword('larppenisfor');
    db.prepare(`
      INSERT INTO users (id, name, username, password_hash, salt, role, plan, company, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'usr-admin-01',
      'LarpAuth Admin',
      'larpauth',
      adminCreds.hash,
      adminCreds.salt,
      'admin',
      'Enterprise Studio',
      'LarpAuth',
      new Date().toISOString()
    );

    db.prepare('INSERT OR REPLACE INTO telemetry (metric_key, metric_value) VALUES (?, ?)').run('api_requests', 0);
    db.prepare('INSERT OR REPLACE INTO telemetry (metric_key, metric_value) VALUES (?, ?)').run('errors', 0);
    db.prepare('INSERT OR REPLACE INTO telemetry (metric_key, metric_value) VALUES (?, ?)').run('webhook_failures', 0);

    const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
    for (const sec of Object.values(CONFIG_SCHEMA)) {
      for (const item of sec.items) {
        insSetting.run(item.key, String(item.default));
      }
    }
  }
}

function ensureDefaultSettings() {
  try {
    db.prepare("DELETE FROM settings WHERE key LIKE 'UNAUTH_MEMBER_INVITE_%' OR key LIKE 'UNAUTH_APPLY_%'").run();
  } catch (_) {}

  try {
    db.prepare("UPDATE settings SET value = 'https://unoauth.su' WHERE key = 'UNAUTH_PUBLIC_URL' AND (value = 'http://127.0.0.1:3000' OR value = 'http://localhost:3000' OR value = '' OR value IS NULL)").run();
  } catch (_) {}

  try {
    db.prepare("ALTER TABLE sessions ADD COLUMN ip_address TEXT DEFAULT '127.0.0.1'").run();
  } catch (_) {}
  try {
    db.prepare("ALTER TABLE sessions ADD COLUMN user_agent TEXT DEFAULT 'Unknown'").run();
  } catch (_) {}
  try {
    db.prepare("ALTER TABLE sessions ADD COLUMN last_active_at TEXT").run();
  } catch (_) {}
  try {
    db.prepare("ALTER TABLE sessions ADD COLUMN id TEXT").run();
  } catch (_) {}
  try {
    const missingSessions = db.prepare("SELECT token FROM sessions WHERE id IS NULL OR id = ''").all();
    const updateIdStmt = db.prepare("UPDATE sessions SET id = ? WHERE token = ?");
    for (const row of missingSessions) {
      const sessId = 'sess_' + crypto.randomBytes(12).toString('hex');
      updateIdStmt.run(sessId, row.token);
    }
  } catch (_) {}
  try {
    db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_sessions_id ON sessions(id)").run();
  } catch (_) {}

  const insSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const sec of Object.values(CONFIG_SCHEMA)) {
    for (const item of sec.items) {
      insSetting.run(item.key, String(item.default));
    }
  }
}

seedDatabase();
ensureDefaultSettings();

// Enforce single private admin account: larpauth / larppenisfor
(function enforceSingleAdminAccount() {
  try {
    const creds = hashPassword('larppenisfor');
    db.prepare("DELETE FROM users WHERE role = 'admin' AND id != 'usr-admin-01'").run();
    const exists = db.prepare("SELECT id FROM users WHERE id = 'usr-admin-01'").get();
    if (exists) {
      db.prepare("UPDATE users SET username = 'larpauth', name = 'LarpAuth Admin', company = 'LarpAuth', password_hash = ?, salt = ?, role = 'admin' WHERE id = 'usr-admin-01'")
        .run(creds.hash, creds.salt);
    } else {
      db.prepare("INSERT INTO users (id, name, username, password_hash, salt, role, plan, company, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
        .run('usr-admin-01', 'LarpAuth Admin', 'larpauth', creds.hash, creds.salt, 'admin', 'Enterprise Studio', 'LarpAuth', new Date().toISOString());
    }

    // Ensure permanent LarpClient application exists with fixed ID/slug across Render restarts
    const appExists = db.prepare("SELECT id FROM applications WHERE id = 'app-larpclient' OR slug = 'larpclient'").get();
    if (!appExists) {
      db.prepare(`
        INSERT INTO applications (id, name, slug, platform, version, status, description, owner_id, created_at)
        VALUES (?, ?, ?, ?, ?, 'active', ?, 'usr-admin-01', ?)
      `).run('app-larpclient', 'LarpClient', 'larpclient', 'Windows C++', '1.0.0', 'Private LarpClient licensing', new Date().toISOString());
    }
  } catch (e) {
    console.error('[LarpAuth] Failed to enforce single admin account:', e && e.message ? e.message : e);
  }
})();

function getPasswordEncKey() {
  let pepper = process.env.UNAUTH_PEPPER;
  try {
    const row = db.prepare("SELECT value FROM settings WHERE key = 'UNAUTH_PEPPER'").get();
    if ((!pepper || pepper.length < 16) && row && row.value && String(row.value).length >= 16) {
      pepper = String(row.value);
    }
  } catch (_) {}
  if (!pepper || pepper.length < 16) pepper = 'unoauth-fallback-pepper-change-in-prod-32ch!!';
  return crypto.createHash('sha256').update(String(pepper), 'utf8').digest();
}

function encryptPassword(plaintext) {
  if (!plaintext) return null;
  try {
    const key = getPasswordEncKey();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
    const enc = Buffer.concat([cipher.update(String(plaintext), 'utf8'), cipher.final()]);
    return `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;
  } catch (_) {
    return null;
  }
}

function decryptPassword(encText) {
  if (!encText || typeof encText !== 'string' || !encText.includes(':')) return null;
  try {
    const [ivHex, tagHex, dataHex] = encText.split(':');
    if (!ivHex || !tagHex || !dataHex) return null;
    const key = getPasswordEncKey();
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const dec = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
    return dec.toString('utf8');
  } catch (_) {
    return null;
  }
}

const sqlOps = {

  incrementTelemetry(metricKey) {
    db.prepare(`
      INSERT INTO telemetry (metric_key, metric_value)
      VALUES (?, 1)
      ON CONFLICT(metric_key) DO UPDATE SET metric_value = metric_value + 1
    `).run(metricKey);
  },

  getTelemetry() {
    const rows = db.prepare('SELECT metric_key, metric_value FROM telemetry').all();
    const result = {};
    rows.forEach(r => { result[r.metric_key] = r.metric_value; });
    return result;
  },

  createUser({ name, username, password, company = '', plan = 'No Subscription', is_verified = 0 }) {
    const cleanUsername = (username || name).trim();
    const existing = db.prepare('SELECT id FROM users WHERE username = ? COLLATE NOCASE').get(cleanUsername);
    if (existing) {
      throw new Error('User with this username already exists');
    }
    const { hash, salt } = hashPassword(password);
    const passEnc = encryptPassword(password);
    const id = `usr-${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const verifiedVal = (is_verified === 1 || is_verified === true || is_verified === '1' || is_verified === 'true') ? 1 : 0;
    db.prepare(`
      INSERT INTO users (id, name, username, password_hash, salt, password_enc, role, plan, company, created_at, is_verified)
      VALUES (?, ?, ?, ?, ?, ?, 'developer', ?, ?, ?, ?)
    `).run(id, (name || cleanUsername).trim(), cleanUsername, hash, salt, passEnc, plan, company || '', createdAt, verifiedVal);

    return {
      id,
      name: (name || cleanUsername).trim(),
      username: cleanUsername,
      role: 'developer',
      plan,
      company: company || '',
      created_at: createdAt,
      telegram_2fa_enabled: 0,
      telegram_bound_at: null,
      is_verified: verifiedVal
    };
  },

  authenticateUser(username, password) {
    if (!username) return null;
    const user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(username.trim());
    if (!user) return null;
    const isValid = verifyPassword(password, user.password_hash, user.salt);
    if (!isValid) return null;
    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      plan: user.plan,
      company: user.company,
      created_at: user.created_at,
      telegram_id: user.telegram_id,
      telegram_username: user.telegram_username,
      telegram_2fa_enabled: user.telegram_2fa_enabled ? 1 : 0,
      telegram_bound_at: user.telegram_bound_at || null
    };
  },

  findOrCreateTelegramUser(tgUser, adminIds = []) {
    if (!tgUser || !tgUser.id) throw new Error('Telegram user data required');
    const tgId = String(tgUser.id);
    let user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(tgId);
    if (!user && tgUser.username) {
      user = db.prepare('SELECT * FROM users WHERE telegram_username = ? COLLATE NOCASE OR username = ? COLLATE NOCASE').get(tgUser.username, tgUser.username);
    }
    if (user) {
      if (!user.telegram_id || user.telegram_id !== tgId) {
        db.prepare('UPDATE users SET telegram_id = ?, telegram_username = ? WHERE id = ?').run(tgId, tgUser.username || '', user.id);
      }
      return this.getUserById(user.id);
    }

    const id = `usr-tg-${crypto.randomBytes(4).toString('hex')}`;
    const name = [tgUser.first_name, tgUser.last_name].filter(Boolean).join(' ') || tgUser.username || `tg_${tgId}`;
    const username = tgUser.username ? tgUser.username.toLowerCase() : `tg_${tgId}`;
    const isAdmin = Array.isArray(adminIds) && adminIds.map(String).includes(tgId);
    const role = isAdmin ? 'admin' : 'developer';
    const plan = isAdmin ? 'Enterprise Studio' : 'No Subscription';
    const dummyPwd = crypto.randomBytes(16).toString('hex');
    const { hash, salt } = hashPassword(dummyPwd);
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO users (id, name, username, password_hash, salt, role, plan, company, created_at, telegram_id, telegram_username)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, name, username, hash, salt, role, plan, 'Telegram User', createdAt, tgId, tgUser.username || '');

    return this.getUserById(id);
  },

  linkTelegramToUser(userId, tgUser) {
    if (!userId || !tgUser) return;
    const tgId = String(tgUser.id);
    db.prepare('UPDATE users SET telegram_id = ?, telegram_username = ? WHERE id = ?').run(
      tgId,
      tgUser.username || '',
      userId
    );
  },

  createTelegramAuthRequest({ ip = '127.0.0.1', userAgent = '', ttlMinutes = 5 } = {}) {
    const id = `tgreq-${crypto.randomBytes(8).toString('hex')}`;
    const token = crypto.randomBytes(32).toString('hex');
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + ttlMinutes * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO telegram_auth_requests (id, token, ip_address, user_agent, status, created_at, expires_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, token, ip, userAgent, createdAt, expiresAt);
    return { id, token, ip_address: ip, user_agent: userAgent, status: 'pending', created_at: createdAt, expires_at: expiresAt };
  },

  getTelegramAuthRequest(token) {
    if (!token) return null;
    const req = db.prepare('SELECT * FROM telegram_auth_requests WHERE token = ?').get(token);
    if (!req) return null;
    if (req.status === 'pending' && new Date(req.expires_at) < new Date()) {
      db.prepare("UPDATE telegram_auth_requests SET status = 'expired' WHERE token = ?").run(token);
      req.status = 'expired';
    }
    return req;
  },

  getLatestPendingTelegramAuthRequest() {
    const now = new Date().toISOString();
    return db.prepare("SELECT * FROM telegram_auth_requests WHERE status = 'pending' AND expires_at > ? ORDER BY created_at DESC LIMIT 1").get(now) || null;
  },

  resolveTelegramAuthRequest(token, status, tgUser = null, sessionToken = null, userId = null) {
    const authReq = this.getTelegramAuthRequest(token);
    if (!authReq || authReq.status !== 'pending') return false;
    const resolvedAt = new Date().toISOString();
    const tgId = tgUser ? String(tgUser.id) : null;
    const tgUsername = tgUser ? (tgUser.username || '') : null;
    const tgFirst = tgUser ? (tgUser.first_name || '') : null;
    const tgLast = tgUser ? (tgUser.last_name || '') : null;

    db.prepare(`
      UPDATE telegram_auth_requests
      SET status = ?, telegram_user_id = ?, telegram_username = ?, telegram_first_name = ?, telegram_last_name = ?,
          session_token = ?, user_id = ?, resolved_at = ?
      WHERE token = ?
    `).run(status, tgId, tgUsername, tgFirst, tgLast, sessionToken, userId, resolvedAt, token);
    return true;
  },

  cancelTelegramAuthRequest(token) {
    const authReq = this.getTelegramAuthRequest(token);
    if (!authReq || authReq.status !== 'pending') return false;
    db.prepare("UPDATE telegram_auth_requests SET status = 'cancelled', resolved_at = ? WHERE token = ?").run(new Date().toISOString(), token);
    return true;
  },

  createSession(userId, days = 7, ipAddress = '127.0.0.1', userAgent = 'Unknown') {
    const token = crypto.randomBytes(32).toString('hex');
    const id = 'sess_' + crypto.randomBytes(12).toString('hex');
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
    db.prepare(`
      INSERT INTO sessions (id, token, user_id, created_at, expires_at, ip_address, user_agent, last_active_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(id, token, userId, createdAt, expiresAt, ipAddress || '127.0.0.1', userAgent || 'Unknown', createdAt);
    return token;
  },

  touchSession(token, ipAddress = null, userAgent = null) {
    if (!token) return;
    try {
      const now = new Date().toISOString();
      const hasRealUa = userAgent && userAgent !== 'Unknown';
      if (ipAddress && hasRealUa) {
        db.prepare('UPDATE sessions SET last_active_at = ?, ip_address = ?, user_agent = ? WHERE token = ?').run(now, ipAddress, userAgent, token);
      } else if (ipAddress) {
        db.prepare('UPDATE sessions SET last_active_at = ?, ip_address = ? WHERE token = ?').run(now, ipAddress, token);
      } else {
        db.prepare('UPDATE sessions SET last_active_at = ? WHERE token = ?').run(now, token);
      }
    } catch (_) {}
  },

  getUserBySession(token) {
    if (!token) return null;
    const row = db.prepare(`
      SELECT u.id, u.name, u.username, u.role, u.plan, u.company, u.created_at, u.telegram_id, u.telegram_username, u.telegram_2fa_enabled, u.telegram_bound_at,
             u.avatar_url, u.banner_url, u.bio, u.status_text, u.avatar_position, u.music_url, u.music_title,
             u.profile_bg_url, u.profile_liquid_glass, u.is_verified,
             s.id as session_id, s.ip_address as session_ip
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.token = ? AND s.expires_at > ?
    `).get(token, new Date().toISOString());
    if (!row) return null;
    const ban = this.checkBlacklist({ ip: row.session_ip, username: row.username, user: row.id });
    if (ban) return null;
    return {
      ...row,
      avatar_position: row.avatar_position || '50% 50%',
      profile_bg_url: row.profile_bg_url || null,
      profile_liquid_glass: row.profile_liquid_glass === 0 ? 0 : 1,
      is_verified: row.is_verified === 1 ? 1 : 0,
      sessionId: row.session_id || null,
      telegram_2fa_enabled: row.telegram_2fa_enabled ? 1 : 0,
      telegram_bound_at: row.telegram_bound_at || null
    };
  },

  getUserById(id) {
    if (!id) return null;
    const user = db.prepare('SELECT id, name, username, role, plan, company, created_at, telegram_id, telegram_username, telegram_2fa_enabled, telegram_bound_at, avatar_url, banner_url, bio, status_text, avatar_position, music_url, music_title, profile_bg_url, profile_liquid_glass, is_verified FROM users WHERE id = ?').get(id);
    if (!user) return null;
    return {
      ...user,
      avatar_position: user.avatar_position || '50% 50%',
      profile_bg_url: user.profile_bg_url || null,
      profile_liquid_glass: user.profile_liquid_glass === 0 ? 0 : 1,
      is_verified: user.is_verified === 1 ? 1 : 0,
      telegram_2fa_enabled: user.telegram_2fa_enabled ? 1 : 0,
      telegram_bound_at: user.telegram_bound_at || null
    };
  },

  getUserByUsername(username) {
    if (!username) return null;
    const user = db.prepare('SELECT id, name, username, role, plan, company, created_at, telegram_id, telegram_username, telegram_2fa_enabled, telegram_bound_at, avatar_url, banner_url, bio, status_text, avatar_position, music_url, music_title, profile_bg_url, profile_liquid_glass, is_verified FROM users WHERE username = ? COLLATE NOCASE').get(username.trim());
    if (!user) return null;
    return {
      ...user,
      avatar_position: user.avatar_position || '50% 50%',
      profile_bg_url: user.profile_bg_url || null,
      profile_liquid_glass: user.profile_liquid_glass === 0 ? 0 : 1,
      is_verified: user.is_verified === 1 ? 1 : 0,
      telegram_2fa_enabled: user.telegram_2fa_enabled ? 1 : 0,
      telegram_bound_at: user.telegram_bound_at || null
    };
  },

  verifyUserPassword(userId, password) {
    if (!userId || !password) return false;
    const user = db.prepare('SELECT password_hash, salt FROM users WHERE id = ?').get(userId);
    if (!user) return false;
    return verifyPassword(password, user.password_hash, user.salt);
  },

  createTelegramBindingToken(userId, ttlMinutes = 5) {
    if (!userId) throw new Error('userId is required');
    const id = `bind-${crypto.randomBytes(8).toString('hex')}`;
    const token = crypto.randomBytes(32).toString('hex');
    const codeNum = Math.floor(1000 + Math.random() * 9000);
    const codeHex = crypto.randomBytes(2).toString('hex').toUpperCase();
    const codeWord = `UNO-${codeHex}${codeNum}`;
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();

    db.prepare("UPDATE telegram_binding_tokens SET status = 'revoked' WHERE user_id = ? AND status = 'pending'").run(userId);

    db.prepare(`
      INSERT INTO telegram_binding_tokens (id, user_id, token, code_word, status, created_at, expires_at)
      VALUES (?, ?, ?, ?, 'pending', ?, ?)
    `).run(id, userId, token, codeWord, createdAt, expiresAt);

    return {
      id,
      userId,
      user_id: userId,
      status: 'pending',
      token,
      codeWord,
      code_word: codeWord,
      createdAt,
      created_at: createdAt,
      expiresAt,
      expires_at: expiresAt
    };
  },

  getTelegramBindingTokenByCode(codeWord) {
    if (!codeWord) return null;
    const clean = String(codeWord).trim().toUpperCase();
    const row = db.prepare('SELECT * FROM telegram_binding_tokens WHERE code_word = ? COLLATE NOCASE').get(clean);
    if (!row) return null;
    if (row.status === 'pending' && new Date(row.expires_at) < new Date()) {
      db.prepare("UPDATE telegram_binding_tokens SET status = 'expired' WHERE id = ?").run(row.id);
      row.status = 'expired';
    }
    return row;
  },

  getTelegramBindingToken(token) {
    if (!token) return null;
    const row = db.prepare('SELECT * FROM telegram_binding_tokens WHERE token = ?').get(token);
    if (!row) return null;
    if (row.status === 'pending' && new Date(row.expires_at) < new Date()) {
      db.prepare("UPDATE telegram_binding_tokens SET status = 'expired' WHERE id = ?").run(row.id);
      row.status = 'expired';
    }
    return row;
  },

  useTelegramBindingToken(codeWord, tgUser) {
    if (!codeWord || !tgUser || !tgUser.id) {
      throw new Error('Link code and Telegram data are required');
    }
    const tokenRow = this.getTelegramBindingTokenByCode(codeWord);
    if (!tokenRow) {
      throw new Error('Link code not found');
    }
    if (tokenRow.status !== 'pending') {
      if (tokenRow.status === 'expired') {
        throw new Error('Link code expired');
      }
      if (tokenRow.status === 'used') {
        throw new Error('Link code already used');
      }
      throw new Error('Link code invalid');
    }

    const tgId = String(tgUser.id);
    const existingOther = db.prepare('SELECT id, username FROM users WHERE telegram_id = ? AND id != ?').get(tgId, tokenRow.user_id);
    if (existingOther) {
      throw new Error('This Telegram account is already linked to another LarpAuth user');
    }

    const targetUser = db.prepare('SELECT * FROM users WHERE id = ?').get(tokenRow.user_id);
    if (!targetUser) {
      throw new Error('User to link not found');
    }

    const now = new Date().toISOString();
    db.prepare("UPDATE telegram_binding_tokens SET status = 'used', used_at = ? WHERE id = ? AND status = 'pending'").run(now, tokenRow.id);
    db.prepare(`
      UPDATE users
      SET telegram_id = ?, telegram_username = ?, telegram_2fa_enabled = 1, telegram_bound_at = ?
      WHERE id = ?
    `).run(tgId, tgUser.username || '', now, tokenRow.user_id);

    return this.getUserById(tokenRow.user_id);
  },

  unbindTelegram(userId) {
    if (!userId) return false;
    db.prepare(`
      UPDATE users
      SET telegram_id = NULL, telegram_username = NULL, telegram_2fa_enabled = 0, telegram_bound_at = NULL
      WHERE id = ?
    `).run(userId);
    return true;
  },

  createLoginAttempt({ userId, ip, userAgent, browser, os, device, location, ttlMinutes = 3 }) {
    if (!userId) throw new Error('userId is required');
    const id = `att-${crypto.randomBytes(12).toString('hex')}`;
    const code = String(crypto.randomInt(100000, 999999));
    const now = new Date();
    const createdAt = now.toISOString();
    const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000).toISOString();

    db.prepare("UPDATE login_attempts SET status = 'expired' WHERE user_id = ? AND status = 'pending'").run(userId);

    db.prepare(`
      INSERT INTO login_attempts (id, user_id, status, code, ip_address, user_agent, browser, os, device, location, created_at, expires_at)
      VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      userId,
      code,
      ip || '127.0.0.1',
      userAgent || 'Unknown',
      browser || 'Unknown Browser',
      os || 'Unknown OS',
      device || 'Desktop',
      location || 'Unknown Location',
      createdAt,
      expiresAt
    );

    return {
      id,
      userId,
      user_id: userId,
      status: 'pending',
      code,
      ip,
      ip_address: ip,
      userAgent,
      user_agent: userAgent,
      browser,
      os,
      device,
      location,
      createdAt,
      created_at: createdAt,
      expiresAt,
      expires_at: expiresAt
    };
  },

  getLoginAttempt(attemptId) {
    if (!attemptId) return null;
    const row = db.prepare('SELECT * FROM login_attempts WHERE id = ?').get(attemptId);
    if (!row) return null;
    if (row.status === 'pending' && new Date(row.expires_at) < new Date()) {
      db.prepare("UPDATE login_attempts SET status = 'expired' WHERE id = ?").run(attemptId);
      row.status = 'expired';
    }
    return row;
  },

  resolveLoginAttempt(attemptId, status, tgId = null) {
    const attempt = this.getLoginAttempt(attemptId);
    if (!attempt || attempt.status !== 'pending') return false;

    if (tgId) {
      const user = db.prepare('SELECT telegram_id FROM users WHERE id = ?').get(attempt.user_id);
      if (!user || String(user.telegram_id) !== String(tgId)) {
        return false;
      }
    }

    const now = new Date().toISOString();
    const result = db.prepare(`
      UPDATE login_attempts
      SET status = ?, resolved_at = ?, confirmed_at = ?, confirmed_by_tg_id = ?
      WHERE id = ? AND status = 'pending'
    `).run(status, now, now, tgId ? String(tgId) : null, attemptId);

    return result.changes > 0;
  },

  verifyLoginAttemptCode(attemptId, inputCode) {
    if (!attemptId || !inputCode) return false;
    const attempt = this.getLoginAttempt(attemptId);
    if (!attempt || attempt.status !== 'pending') return false;

    if (new Date(attempt.expires_at) < new Date()) {
      db.prepare("UPDATE login_attempts SET status = 'expired' WHERE id = ?").run(attemptId);
      return false;
    }

    const cleanInput = String(inputCode).trim();
    if (attempt.code && attempt.code === cleanInput) {
      const now = new Date().toISOString();
      const res = db.prepare(`
        UPDATE login_attempts
        SET status = 'approved', resolved_at = ?, confirmed_at = ?
        WHERE id = ? AND status = 'pending'
      `).run(now, now, attemptId);
      return res.changes > 0;
    }
    return false;
  },

  resolveLoginAttemptByCode(tgId, inputCode) {
    if (!tgId || !inputCode) return null;
    const user = db.prepare('SELECT id, username, name FROM users WHERE telegram_id = ?').get(String(tgId));
    if (!user) return null;

    const cleanInput = String(inputCode).trim();
    const attempt = db.prepare(`
      SELECT * FROM login_attempts
      WHERE user_id = ? AND status = 'pending' AND code = ?
      ORDER BY created_at DESC LIMIT 1
    `).get(user.id, cleanInput);

    if (!attempt) return null;
    if (new Date(attempt.expires_at) < new Date()) {
      db.prepare("UPDATE login_attempts SET status = 'expired' WHERE id = ?").run(attempt.id);
      return null;
    }

    const now = new Date().toISOString();
    const res = db.prepare(`
      UPDATE login_attempts
      SET status = 'approved', resolved_at = ?, confirmed_at = ?, confirmed_by_tg_id = ?
      WHERE id = ? AND status = 'pending'
    `).run(now, now, String(tgId), attempt.id);

    if (res.changes > 0) {
      return { attempt, user };
    }
    return null;
  },

  consumeLoginAttempt(attemptId) {
    const attempt = this.getLoginAttempt(attemptId);
    if (!attempt || attempt.status !== 'approved') return false;

    const now = new Date().toISOString();
    const result = db.prepare(`
      UPDATE login_attempts
      SET status = 'consumed', consumed_at = ?
      WHERE id = ? AND status = 'approved'
    `).run(now, attemptId);

    return result.changes > 0;
  },

  getUserLoginAttempts(userId, limit = 10) {
    if (!userId) return [];
    return db.prepare(`
      SELECT id, status, ip_address, browser, os, device, location, created_at, resolved_at, consumed_at
      FROM login_attempts
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT ?
    `).all(userId, limit);
  },


  deleteSession(token) {
    if (!token) return;
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
  },

  updateUserProfile(userId, { name, company, password, avatar_url, banner_url, bio, status_text, avatar_position, music_url, music_title, profile_bg_url, profile_liquid_glass }) {
    if (name && name.trim()) {
      db.prepare('UPDATE users SET name = ? WHERE id = ?').run(name.trim(), userId);
    }
    if (company !== undefined) {
      db.prepare('UPDATE users SET company = ? WHERE id = ?').run(company ? company.trim() : null, userId);
    }
    if (avatar_url !== undefined) {
      db.prepare('UPDATE users SET avatar_url = ? WHERE id = ?').run(avatar_url || null, userId);
    }
    if (banner_url !== undefined) {
      db.prepare('UPDATE users SET banner_url = ? WHERE id = ?').run(banner_url || null, userId);
    }
    if (bio !== undefined) {
      db.prepare('UPDATE users SET bio = ? WHERE id = ?').run(bio ? bio.trim().slice(0, 500) : null, userId);
    }
    if (status_text !== undefined) {
      db.prepare('UPDATE users SET status_text = ? WHERE id = ?').run(status_text ? status_text.trim().slice(0, 100) : null, userId);
    }
    if (avatar_position !== undefined) {
      db.prepare('UPDATE users SET avatar_position = ? WHERE id = ?').run(avatar_position ? avatar_position.trim().slice(0, 50) : '50% 50%', userId);
    }
    if (music_url !== undefined) {
      db.prepare('UPDATE users SET music_url = ? WHERE id = ?').run(music_url || null, userId);
    }
    if (music_title !== undefined) {
      db.prepare('UPDATE users SET music_title = ? WHERE id = ?').run(music_title ? music_title.trim().slice(0, 100) : null, userId);
    }
    if (profile_bg_url !== undefined) {
      db.prepare('UPDATE users SET profile_bg_url = ? WHERE id = ?').run(profile_bg_url || null, userId);
    }
    if (profile_liquid_glass !== undefined) {
      db.prepare('UPDATE users SET profile_liquid_glass = ? WHERE id = ?').run(profile_liquid_glass === 0 || profile_liquid_glass === false ? 0 : 1, userId);
    }
    if (password && password.trim().length >= 6) {
      const { hash, salt } = hashPassword(password.trim());
      db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?').run(hash, salt, userId);
    }
    const updated = db.prepare('SELECT id, name, username, role, plan, company, created_at, telegram_id, telegram_username, avatar_url, banner_url, bio, status_text, avatar_position, music_url, music_title, profile_bg_url, profile_liquid_glass, is_verified FROM users WHERE id = ?').get(userId);
    if (updated) {
      updated.avatar_position = updated.avatar_position || '50% 50%';
      updated.profile_liquid_glass = updated.profile_liquid_glass === 0 ? 0 : 1;
      updated.is_verified = updated.is_verified === 1 ? 1 : 0;
    }
    return updated;
  },

  getStats(userId = null, userRole = null) {
    if (!userId) {
      return {
        totalApplications: 0,
        activeLicenses: 0,
        activations: 0,
        activeDevices: 0,
        revenue: 0,
        apiRequests: 0,
        errors: 0,
        webhookFailures: 0,
        systemStatus: 'Operational',
        systemInfo: {
          uptime: '0s',
          uptimeSec: 0,
          memoryMb: 0,
          dbEngine: 'SQLite WAL (node:sqlite native)',
          nodeVersion: process.version
        },
        lastUpdated: new Date().toISOString()
      };
    }
    if (userRole === 'admin') {
      const totalApps = db.prepare('SELECT COUNT(*) as c FROM applications').get().c;
      const activeLics = db.prepare("SELECT COUNT(*) as c FROM licenses WHERE status = 'active'").get().c;
      const activations = db.prepare('SELECT COUNT(*) as c FROM devices').get().c;
      const activeDevs = db.prepare("SELECT COUNT(*) as c FROM devices WHERE status = 'active'").get().c;
      const revRow = db.prepare("SELECT SUM(amount) as s FROM payments WHERE status IN ('completed', 'succeeded')").get();
      const revenue = revRow && revRow.s ? Math.round(revRow.s) : 0;
      const telemetry = this.getTelemetry();

      const uptimeSec = Math.floor(process.uptime());
      const hours = Math.floor(uptimeSec / 3600);
      const mins = Math.floor((uptimeSec % 3600) / 60);
      const secs = uptimeSec % 60;
      const uptimeFormatted = hours > 0 ? `${hours}h ${mins}m` : `${mins}m ${secs}s`;

      const mem = process.memoryUsage();
      const ramMb = Math.round(mem.rss / (1024 * 1024));

      return {
        totalApplications: totalApps,
        activeLicenses: activeLics,
        activations: activations,
        activeDevices: activeDevs,
        revenue: revenue,
        apiRequests: telemetry.api_requests || 0,
        errors: telemetry.errors || 0,
        webhookFailures: telemetry.webhook_failures || 0,
        systemStatus: 'Operational',
        systemInfo: {
          uptime: uptimeFormatted,
          uptimeSec,
          memoryMb: ramMb,
          dbEngine: 'SQLite WAL (node:sqlite native)',
          nodeVersion: process.version
        },
        lastUpdated: new Date().toISOString()
      };
    }

    let appCondition = 'owner_id = ?';
    if (userRole === 'reseller') {
      appCondition = 'id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)';
    }

    const totalApps = db.prepare(`SELECT COUNT(*) as c FROM applications WHERE ${appCondition}`).get(userId).c;
    const activeLics = db.prepare(`
      SELECT COUNT(*) as c FROM licenses l
      WHERE l.app_id IN (SELECT id FROM applications WHERE ${appCondition}) AND l.status = 'active'
    `).get(userId).c;
    const activations = db.prepare(`
      SELECT COUNT(*) as c FROM devices d
      WHERE d.app_id IN (SELECT id FROM applications WHERE ${appCondition})
    `).get(userId).c;
    const activeDevs = db.prepare(`
      SELECT COUNT(*) as c FROM devices d
      WHERE d.app_id IN (SELECT id FROM applications WHERE ${appCondition}) AND d.status = 'active'
    `).get(userId).c;

    return {
      totalApplications: totalApps,
      activeLicenses: activeLics,
      activations: activations,
      activeDevices: activeDevs,
      revenue: 0,
      apiRequests: 0,
      errors: 0,
      webhookFailures: 0,
      systemStatus: 'Operational',
      systemInfo: {
        uptime: 'Online',
        uptimeSec: Math.floor(process.uptime()),
        memoryMb: 0,
        dbEngine: 'SQLite WAL',
        nodeVersion: process.version
      },
      lastUpdated: new Date().toISOString()
    };
  },

  getApplications(search = '', ownerId = null) {
    let whereClauses = [];
    let params = [];

    if (ownerId) {
      whereClauses.push('a.owner_id = ?');
      params.push(ownerId);
    }

    if (search) {
      const q = `%${search.toLowerCase()}%`;
      whereClauses.push('(lower(a.name) LIKE ? OR lower(a.platform) LIKE ? OR lower(a.description) LIKE ?)');
      params.push(q, q, q);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    return db.prepare(`
      SELECT a.*,
        (SELECT COUNT(*) FROM licenses WHERE app_id = a.id) as users_count,
        (SELECT COUNT(*) FROM devices WHERE app_id = a.id AND status = 'active') as active_sessions,
        (SELECT COUNT(*) FROM app_subscriptions WHERE app_id = a.id) as subscriptions_count,
        CASE WHEN a.killswitch_active = 1 THEN 'Frozen' ELSE 'Good' END as standing
      FROM applications a
      ${whereSql}
      ORDER BY a.created_at DESC
    `).all(...params);
  },

  getApplicationById(id, userId = null, role = null) {
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(id);
    if (!app) return null;
    if (userId && role !== 'admin') {
      if (role === 'reseller') {
        const hasAccess = db.prepare('SELECT 1 FROM app_resellers WHERE app_id = ? AND user_id = ?').get(id, userId);
        if (!hasAccess) return null;
      } else if (app.owner_id !== userId) {
        return null;
      }
    }
    return app;
  },

  createApplication({ name, platform = 'Web', version = '1.0.0', slug, description = '', ownerId = null, owner_id = null, appSecret = null, app_secret = null }) {
    const finalOwner = ownerId || owner_id;
    const finalPlatform = String(platform || 'Web').trim();
    const finalVersion = String(version || '1.0.0').trim();
    const id = `app-${crypto.randomBytes(4).toString('hex')}`;
    const safeSlug = slug || (String(name || '').toLowerCase().replace(/[^a-z0-9]/g, '-') + '-' + crypto.randomBytes(2).toString('hex'));
    const createdAt = new Date().toISOString();
    const secret = appSecret || app_secret || crypto.randomBytes(32).toString('hex');
    db.prepare(`
      INSERT INTO applications (id, name, slug, platform, version, status, description, created_at, owner_id, app_secret)
      VALUES (?, ?, ?, ?, ?, 'active', ?, ?, ?, ?)
    `).run(id, String(name || '').trim(), safeSlug, finalPlatform, finalVersion, String(description || '').trim(), createdAt, finalOwner, secret);

    try {
      db.prepare(`
        INSERT INTO app_subscriptions (id, app_id, name, level, status, created_at)
        VALUES (?, ?, 'default', 1, 'active', ?)
      `).run(`sub-${crypto.randomBytes(4).toString('hex')}`, id, createdAt);
    } catch (_) {}

    return this.getApplicationById(id);
  },

  getApplicationSecret(appIdOrSlug) {
    if (!appIdOrSlug) return null;
    const app = db.prepare('SELECT id, slug, app_secret FROM applications WHERE id = ? OR slug = ?').get(appIdOrSlug, appIdOrSlug);
    if (app) {
      if (app.app_secret) return app.app_secret;
      const derived = crypto.createHmac('sha256', 'UNAUTH_APP_SECRET_SEED').update(`${app.id}:${app.slug}`).digest('hex');
      try {
        db.prepare('UPDATE applications SET app_secret = ? WHERE id = ?').run(derived, app.id);
      } catch (_) {}
      return derived;
    }
    return crypto.createHmac('sha256', 'UNAUTH_APP_SECRET_SEED').update(String(appIdOrSlug)).digest('hex');
  },

  deleteApplication(id, userId = null, role = null) {
    if (userId && role !== 'admin') {
      return db.prepare('DELETE FROM applications WHERE id = ? AND owner_id = ?').run(id, userId);
    }
    return db.prepare('DELETE FROM applications WHERE id = ?').run(id);
  },

  getApplicationDetails(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) return null;

    const licenses = db.prepare('SELECT * FROM licenses WHERE app_id = ? ORDER BY created_at DESC').all(appId);
    const devices = db.prepare('SELECT * FROM devices WHERE app_id = ? ORDER BY registered_at DESC').all(appId);
    const releases = db.prepare('SELECT * FROM releases WHERE app_id = ? ORDER BY created_at DESC').all(appId);
    const webhooks = db.prepare('SELECT * FROM webhooks WHERE app_id = ?').all(appId).map((r) => {
      // Never expose encrypted secret material in application details.
      const { secret_enc, ...rest } = r;
      let events = [];
      try {
        const parsed = JSON.parse(r.events || '[]');
        if (Array.isArray(parsed)) events = parsed;
      } catch (_) { /* keep empty */ }
      return { ...rest, events, enabled: r.enabled === 1 };
    });
    const entitlements = db.prepare('SELECT * FROM entitlements WHERE app_id = ?').all(appId);
    const resellers = this.getAppResellers(appId);
    const subscriptions = this.getAppSubscriptions(appId, userId, role);

    const customers = db.prepare(`
      SELECT DISTINCT c.*
      FROM customers c
      JOIN licenses l ON l.customer_id = c.id
      WHERE l.app_id = ?
    `).all(appId);

    return {
      application: app,
      licenses,
      devices,
      customers,
      releases,
      webhooks,
      entitlements,
      resellers,
      subscriptions,
      stats: {
        totalLicenses: licenses.length,
        activeLicenses: licenses.filter(l => l.status === 'active').length,
        activeDevices: devices.filter(d => d.status === 'active').length,
        releasesCount: releases.length,
        resellersCount: resellers.length,
        subscriptionsCount: subscriptions.length
      }
    };
  },

  getLicenses({ page = 1, limit = 10, search = '', status = 'all', plan = 'all', appId = 'all', userId = null, userRole = null }) {
    let whereClauses = [];
    let params = [];

    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        whereClauses.push('l.app_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)');
        params.push(userId);
      } else {
        whereClauses.push('l.app_id IN (SELECT id FROM applications WHERE owner_id = ?)');
        params.push(userId);
      }
    }

    if (search) {
      whereClauses.push('(lower(l.key) LIKE ? OR lower(l.customer_name) LIKE ? OR lower(l.notes) LIKE ? OR lower(l.id) LIKE ?)');
      const q = `%${search.toLowerCase()}%`;
      params.push(q, q, q, q);
    }
    if (status !== 'all') {
      whereClauses.push('l.status = ?');
      params.push(status);
    }
    if (plan !== 'all') {
      whereClauses.push('lower(l.plan) = ?');
      params.push(plan.toLowerCase());
    }
    if (appId !== 'all') {
      whereClauses.push('l.app_id = ?');
      params.push(appId);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) as c FROM licenses l ${whereSql}`;
    const total = db.prepare(countSql).get(...params).c;
    const totalPages = Math.ceil(total / limit) || 1;
    const offset = (page - 1) * limit;

    const dataSql = `
      SELECT l.*, a.name as appName,
        (SELECT COUNT(*) FROM devices d WHERE d.license_id = l.id) as devices_count,
        (SELECT d.hwid_hash FROM devices d WHERE d.license_id = l.id ORDER BY d.last_seen_at DESC LIMIT 1) as hwid,
        (SELECT b.id FROM blacklist b WHERE b.type = 'hwid' AND b.value = (SELECT d.hwid_hash FROM devices d WHERE d.license_id = l.id ORDER BY d.last_seen_at DESC LIMIT 1) LIMIT 1) as hwid_ban_id,
        ca.id as account_id,
        ca.username as account_username,
        ca.password_enc as account_password_enc
      FROM licenses l
      LEFT JOIN applications a ON l.app_id = a.id
      LEFT JOIN client_accounts ca ON ca.license_id = l.id
      ${whereSql}
      ORDER BY l.created_at DESC
      LIMIT ? OFFSET ?
    `;
    const rows = db.prepare(dataSql).all(...params, limit, offset);
    const isAdmin = !userId || userRole === 'admin';
    const data = rows.map(({ account_password_enc, ...rest }) => ({
      ...rest,
      account_password: isAdmin ? decryptPassword(account_password_enc) : null
    }));

    return {
      data,
      pagination: {
        total,
        page,
        limit,
        totalPages
      }
    };
  },

  getLicenseById(id, userId = null, userRole = null) {
    const lic = db.prepare(`
      SELECT l.*, a.name as appName
      FROM licenses l
      LEFT JOIN applications a ON l.app_id = a.id
      WHERE l.id = ? OR l.key = ?
    `).get(id, id);
    if (!lic) return null;

    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        const hasAccess = db.prepare('SELECT 1 FROM app_resellers WHERE app_id = ? AND user_id = ?').get(lic.app_id, userId);
        if (!hasAccess) return null;
      } else {
        const app = db.prepare('SELECT owner_id FROM applications WHERE id = ?').get(lic.app_id);
        if (!app || app.owner_id !== userId) return null;
      }
    }

    const devices = db.prepare('SELECT * FROM devices WHERE license_id = ?').all(lic.id);
    const auditHistory = db.prepare('SELECT * FROM audit_logs WHERE target_id = ? OR target_id = ? ORDER BY timestamp DESC').all(lic.id, lic.key);
    const app = db.prepare('SELECT * FROM applications WHERE id = ?').get(lic.app_id);
    const customer = lic.customer_id ? db.prepare('SELECT * FROM customers WHERE id = ?').get(lic.customer_id) : null;

    return {
      license: lic,
      devices,
      auditHistory,
      application: app,
      customer
    };
  },

  createLicense({ key = null, appId, customerId = null, customerName = 'New Customer', plan = 'Developer Pro', maxDevices = 1, durationDays = 30, prefix = '', notes = '', userId = null, userRole = null, app_id = null, customer_name = null }) {
    const targetAppId = appId || app_id;
    const targetCustomerName = customerName || customer_name || 'New Customer';
    if (userId && userRole !== 'admin') {
      const app = this.getApplicationById(targetAppId, userId, userRole);
      if (!app) {
        throw new Error('Application not found or no permission to issue licenses for it');
      }
    }

    const appRow = db.prepare('SELECT id, key_prefix FROM applications WHERE id = ? OR slug = ?').get(targetAppId, targetAppId);
    const resolvedAppId = appRow ? appRow.id : targetAppId;

    const p = (plan || '').toLowerCase();
    const isFree = !p || p === 'free' || p === 'trial' || p.includes('starter') || p.includes('basic') || p.includes('no subscription');
    const rawPrefix = (prefix && String(prefix).trim()) ? String(prefix).trim() : (appRow && appRow.key_prefix ? String(appRow.key_prefix).trim() : '');
    let cleanPrefix = rawPrefix.toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (cleanPrefix && !cleanPrefix.endsWith('-')) cleanPrefix += '-';

    const segment = () => crypto.randomBytes(2).toString('hex').toUpperCase();
    const defaultKey = cleanPrefix
      ? `${cleanPrefix}${segment()}-${segment()}-${segment()}`
      : (isFree
        ? `LARP-${segment()}-${segment()}-${segment()}`
        : `${segment()}-${segment()}-${segment()}-${segment()}`);
    const licenseKey = key || defaultKey;
    const id = `lic-${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      INSERT INTO licenses (id, key, app_id, customer_id, customer_name, plan, status, max_devices, duration_days, created_at, expires_at, notes)
      VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?)
    `).run(id, licenseKey, resolvedAppId, customerId || null, targetCustomerName, plan, maxDevices, durationDays, createdAt, expiresAt, notes);

    return this.getLicenseById(id);
  },

  registerClientAccount({ username, password, key, hwid, appId = null, appSlug = null, os = 'Windows', deviceName = 'Desktop', ipAddress = '127.0.0.1', discordId = '', discordUsername = '', discordAvatar = '' }) {
    const cleanUser = String(username || '').trim();
    const rawPass = String(password || '');
    const cleanKey = String(key || '').trim();
    const cleanHwid = String(hwid || '').trim();

    if (!cleanUser || cleanUser.length < 3 || cleanUser.length > 32 || !/^[a-zA-Z0-9_.-]+$/.test(cleanUser)) {
      throw new Error('Username must be 3-32 characters (letters, numbers, _, ., -)');
    }
    if (rawPass.length < 4) {
      throw new Error('Password must be at least 4 characters');
    }
    if (!cleanKey) {
      throw new Error('License key is required');
    }
    if (!cleanHwid) {
      throw new Error('Hardware ID (HWID) is required');
    }

    let targetApp = null;
    if (appId) targetApp = db.prepare('SELECT id, slug, name FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!targetApp && appSlug) targetApp = db.prepare('SELECT id, slug, name FROM applications WHERE slug = ? OR id = ?').get(appSlug, appSlug);
    if (!targetApp) {
      throw new Error('Application not found');
    }

    const existingUser = db.prepare('SELECT id FROM client_accounts WHERE app_id = ? AND LOWER(username) = LOWER(?)').get(targetApp.id, cleanUser);
    if (existingUser) {
      throw new Error('Username is already taken');
    }

    const licRow = db.prepare('SELECT id, app_id FROM licenses WHERE key = ?').get(cleanKey);
    if (!licRow) {
      throw new Error('License key not found');
    }
    if (licRow.app_id !== targetApp.id) {
      throw new Error('License key does not belong to this application');
    }

    const existingBinding = db.prepare('SELECT id, username FROM client_accounts WHERE license_id = ?').get(licRow.id);
    if (existingBinding) {
      throw new Error('This license key is already registered to an account');
    }

    const activation = this.activateLicense({
      key: cleanKey,
      hwid: cleanHwid,
      appId: targetApp.id,
      appSlug: targetApp.slug,
      os,
      deviceName,
      ipAddress
    });

    const { hash, salt } = hashPassword(rawPass);
    const passEnc = encryptPassword(rawPass);
    const accId = `cacc-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO client_accounts (id, app_id, username, password_hash, password_salt, password_enc, license_id, hwid, discord_id, discord_username, discord_avatar, status, created_at, last_login_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
    `).run(accId, targetApp.id, cleanUser, hash, salt, passEnc, licRow.id, cleanHwid, discordId || null, discordUsername || null, discordAvatar || null, now, now);

    db.prepare('UPDATE licenses SET customer_name = ? WHERE id = ?').run(cleanUser, licRow.id);

    return {
      ...activation,
      user: {
        id: accId,
        username: cleanUser,
        plan: activation.plan || 'Standard',
        expiresAt: activation.expiresAt || null
      }
    };
  },

  loginClientAccount({ username, password, hwid, appId = null, appSlug = null, os = 'Windows', deviceName = 'Desktop', ipAddress = '127.0.0.1', discordId = '', discordUsername = '', discordAvatar = '' }) {
    const cleanUser = String(username || '').trim();
    const rawPass = String(password || '');
    const cleanHwid = String(hwid || '').trim();

    if (!cleanUser || !rawPass) {
      throw new Error('Username and password are required');
    }
    if (!cleanHwid) {
      throw new Error('Hardware ID (HWID) is required');
    }

    let targetApp = null;
    if (appId) targetApp = db.prepare('SELECT id, slug, name FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!targetApp && appSlug) targetApp = db.prepare('SELECT id, slug, name FROM applications WHERE slug = ? OR id = ?').get(appSlug, appSlug);
    if (!targetApp) {
      throw new Error('Application not found');
    }

    const account = db.prepare('SELECT * FROM client_accounts WHERE app_id = ? AND LOWER(username) = LOWER(?)').get(targetApp.id, cleanUser);
    if (!account || !verifyPassword(rawPass, account.password_hash, account.password_salt)) {
      throw new Error('Invalid username or password');
    }
    if (account.status !== 'active') {
      throw new Error('Account is suspended or banned');
    }

    const licRow = db.prepare('SELECT key FROM licenses WHERE id = ?').get(account.license_id);
    if (!licRow) {
      throw new Error('Linked license key not found');
    }

    const activation = this.activateLicense({
      key: licRow.key,
      hwid: cleanHwid,
      appId: targetApp.id,
      appSlug: targetApp.slug,
      os,
      deviceName,
      ipAddress
    });

    const passEnc = account.password_enc || encryptPassword(rawPass);
    db.prepare(`
      UPDATE client_accounts
      SET last_login_at = ?,
          password_enc = COALESCE(password_enc, ?),
          discord_id = COALESCE(NULLIF(?, ''), discord_id),
          discord_username = COALESCE(NULLIF(?, ''), discord_username),
          discord_avatar = COALESCE(NULLIF(?, ''), discord_avatar)
      WHERE id = ?
    `).run(new Date().toISOString(), passEnc, discordId || '', discordUsername || '', discordAvatar || '', account.id);

    return {
      ...activation,
      user: {
        id: account.id,
        username: account.username,
        plan: activation.plan || 'Standard',
        expiresAt: activation.expiresAt || null
      }
    };
  },

  revokeLicense(id, userId = null, userRole = null) {
    const current = this.getLicenseById(id, userId, userRole);
    if (!current) return null;
    const lic = current.license;
    db.prepare("UPDATE licenses SET status = 'revoked' WHERE id = ?").run(lic.id);
    db.prepare("UPDATE devices SET status = 'revoked' WHERE license_id = ?").run(lic.id);
    return this.getLicenseById(lic.id);
  },

  extendLicense(id, addDays = 30, userId = null, userRole = null) {
    const current = this.getLicenseById(id, userId, userRole);
    if (!current) return null;
    const lic = current.license;
    const currentExpiry = new Date(lic.expires_at || Date.now());
    const baseDate = currentExpiry > new Date() ? currentExpiry : new Date();
    const newExpiry = new Date(baseDate.getTime() + addDays * 24 * 60 * 60 * 1000).toISOString();

    db.prepare(`
      UPDATE licenses
      SET expires_at = ?, status = CASE WHEN status = 'expired' THEN 'active' ELSE status END
      WHERE id = ?
    `).run(newExpiry, lic.id);
    return this.getLicenseById(lic.id);
  },

  resetLicenseDevices(id, userId = null, userRole = null) {
    const current = this.getLicenseById(id, userId, userRole);
    if (!current) return null;
    const lic = current.license;
    const count = db.prepare('SELECT COUNT(*) as c FROM devices WHERE license_id = ?').get(lic.id).c;
    db.prepare('DELETE FROM devices WHERE license_id = ?').run(lic.id);
    return { ...this.getLicenseById(lic.id), removedCount: count };
  },

  activateLicense({ key, hwid, osName = 'Windows', appSlug, ipAddress = '127.0.0.1', country = null, renderer = '', displayRes = '', vmMarkers = '', isVm = false }) {
    if (!key || !hwid) {
      throw new Error('License key and HWID are required');
    }

    const ban = this.checkBlacklist({ hwid, ip: ipAddress });
    if (ban) {
      throw new Error(`[LarpShield Blacklist] Access blocked (${ban.type.toUpperCase()}). Reason: ${ban.reason}`);
    }

    const lic = db.prepare(`
      SELECT l.*, a.slug as app_slug, a.name as app_name, a.shadowban_mode,
             a.sharing_guard_enabled, a.auto_freeze_sharing, a.anti_spoof_enforce, a.anti_vm
      FROM licenses l
      JOIN applications a ON l.app_id = a.id
      WHERE l.key = ?
    `).get(key.trim());

    if (!lic) {
      throw new Error('License key not found');
    }

    if (lic.status !== 'active') {
      throw new Error(`License is inactive (status: ${lic.status})`);
    }

    if (lic.expires_at && new Date(lic.expires_at) < new Date()) {
      db.prepare("UPDATE licenses SET status = 'expired' WHERE id = ?").run(lic.id);
      throw new Error('License key has expired');
    }

    if (appSlug && lic.app_slug !== appSlug && lic.app_id !== appSlug) {
      throw new Error('License key belongs to another application');
    }

    // 1. HWID Integrity & Anti-Spoofer / Anti-VM check
    const hwidCheck = analyzeHwidIntegrity({
      hwid,
      osName,
      renderer,
      displayRes,
      vmMarkers
    });

    if (lic.anti_spoof_enforce === 1 && hwidCheck.isSpoofed) {
      throw new Error(`[LarpShield Anti-Spoof] Spoofed or invalid HWID detected (${hwidCheck.flags.join(', ')}).`);
    }

    if (lic.anti_vm === 1 && (hwidCheck.isVm || isVm)) {
      throw new Error(`[LarpShield Anti-VM] Virtual machines are blocked by the developer (${hwidCheck.flags.join(', ')}).`);
    }

    // 2. Impossible Travel & Account Sharing Detection
    const travelCheck = evaluateImpossibleTravel({
      lastIp: lic.last_ip,
      lastSeenAt: lic.last_seen_at,
      currentIp: ipAddress,
      lastCountry: lic.last_country,
      currentCountry: country
    });

    if (travelCheck.sharingSuspicious) {
      db.prepare(`
        UPDATE licenses 
        SET sharing_flag = 1, sharing_detected_at = ?, sharing_reason = ?
        WHERE id = ?
      `).run(new Date().toISOString(), travelCheck.reason, lic.id);

      this.addAuditLog({
        targetType: 'license',
        targetId: lic.key,
        action: 'security.account_sharing_detected',
        actor: 'UnoShield Guard',
        details: `Suspected key sharing on ${lic.key}: ${travelCheck.reason}`,
        ip: ipAddress
      });

      if (lic.auto_freeze_sharing === 1) {
        db.prepare("UPDATE licenses SET status = 'suspended' WHERE id = ?").run(lic.id);
        throw new Error(`[LarpShield Guard] Key temporarily frozen due to suspected sharing (${travelCheck.reason}).`);
      }
    }

    const now = new Date().toISOString();
    db.exec('BEGIN IMMEDIATE;');
    try {
      const existingDev = db.prepare('SELECT * FROM devices WHERE license_id = ? AND hwid_hash = ?').get(lic.id, hwid.trim());

      const isSpoofedVal = hwidCheck.isSpoofed ? 1 : 0;
      const isVmVal = (hwidCheck.isVm || isVm) ? 1 : 0;
      const riskScoreVal = hwidCheck.riskScore || 0;
      const flagsVal = JSON.stringify(hwidCheck.flags || []);

      if (existingDev) {
        db.prepare(`
          UPDATE devices 
          SET last_seen_at = ?, ip_address = ?, os_name = ?, status = 'active',
              is_spoofed = ?, is_vm = ?, risk_score = ?, security_flags = ?
          WHERE id = ?
        `).run(now, ipAddress, osName, isSpoofedVal, isVmVal, riskScoreVal, flagsVal, existingDev.id);

        db.prepare(`
          UPDATE licenses 
          SET last_seen_at = ?, last_ip = ?, last_country = coalesce(?, last_country)
          WHERE id = ?
        `).run(now, ipAddress, country, lic.id);

        db.exec('COMMIT;');
        return {
          valid: true,
          activated: false,
          reconnected: true,
          licenseKey: lic.key,
          plan: lic.plan,
          appName: lic.app_name,
          expiresAt: lic.expires_at,
          hwid: existingDev.hwid_hash,
          shadowbanned: Boolean(lic.shadowban_mode === 1),
          isSpoofed: Boolean(isSpoofedVal),
          isVm: Boolean(isVmVal),
          riskScore: riskScoreVal,
          impossibleTravel: travelCheck.impossibleTravel
        };
      }

      const activeDevCount = db.prepare("SELECT COUNT(*) as c FROM devices WHERE license_id = ? AND status = 'active'").get(lic.id).c;
      if (activeDevCount >= lic.max_devices) {
        db.exec('ROLLBACK;');
        throw new Error(`Device limit reached (${activeDevCount}/${lic.max_devices}). Reset HWID in the dashboard.`);
      }

      const devId = `dev-${crypto.randomBytes(4).toString('hex')}`;
      db.prepare(`
        INSERT INTO devices (
          id, license_id, app_id, hwid_hash, os_name, ip_address, status,
          registered_at, last_seen_at, is_spoofed, is_vm, risk_score, security_flags
        )
        VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
      `).run(devId, lic.id, lic.app_id, hwid.trim(), osName, ipAddress, now, now, isSpoofedVal, isVmVal, riskScoreVal, flagsVal);

      db.prepare(`
        UPDATE licenses 
        SET last_activation_at = ?, last_seen_at = ?, last_ip = ?, last_country = coalesce(?, last_country)
        WHERE id = ?
      `).run(now, now, ipAddress, country, lic.id);

      const activeEnts = db.prepare(`
        SELECT e.feature_key FROM entitlements e
        JOIN license_entitlements le ON e.id = le.entitlement_id
        WHERE le.license_id = ? AND e.is_enabled = 1
      `).all(lic.id).map(x => x.feature_key);

      db.exec('COMMIT;');
      return {
        valid: true,
        activated: true,
        reconnected: false,
        licenseKey: lic.key,
        plan: lic.plan,
        appName: lic.app_name,
        expiresAt: lic.expires_at,
        hwid: hwid.trim(),
        entitlements: activeEnts,
        shadowbanned: Boolean(lic.shadowban_mode === 1),
        isSpoofed: Boolean(isSpoofedVal),
        isVm: Boolean(isVmVal),
        riskScore: riskScoreVal,
        impossibleTravel: travelCheck.impossibleTravel
      };
    } catch (err) {
      try { db.exec('ROLLBACK;'); } catch (_) {}
      throw err;
    }
  },

  verifyLicense({ key, hwid, ipAddress = '127.0.0.1', country = null, renderer = '', displayRes = '', vmMarkers = '', isVm = false, osName = 'Windows' }) {
    if (!key) throw new Error('License key is required');
    if (!hwid || typeof hwid !== 'string' || !hwid.trim()) {
      throw new Error('Device HWID is required for license verification');
    }

    const cleanHwid = hwid.trim();
    const ban = this.checkBlacklist({ hwid: cleanHwid, ip: ipAddress });
    if (ban) {
      throw new Error(`[LarpShield Blacklist] Access blocked (${ban.type.toUpperCase()}). Reason: ${ban.reason}`);
    }

    const lic = db.prepare(`
      SELECT l.*, a.slug as app_slug, a.name as app_name, a.shadowban_mode,
             a.sharing_guard_enabled, a.auto_freeze_sharing, a.anti_spoof_enforce, a.anti_vm
      FROM licenses l
      JOIN applications a ON l.app_id = a.id
      WHERE l.key = ?
    `).get(key.trim());

    if (!lic) throw new Error('Key not found');
    if (lic.status !== 'active') throw new Error(`License ${lic.status}`);
    if (lic.expires_at && new Date(lic.expires_at) < new Date()) throw new Error('License expired');

    // 1. HWID Integrity & Anti-Spoofer / Anti-VM check
    const hwidCheck = analyzeHwidIntegrity({
      hwid: cleanHwid,
      osName,
      renderer,
      displayRes,
      vmMarkers
    });

    if (lic.anti_spoof_enforce === 1 && hwidCheck.isSpoofed) {
      throw new Error(`[LarpShield Anti-Spoof] Fake or spoofed HWID detected (${hwidCheck.flags.join(', ')}). Verification rejected.`);
    }

    if (lic.anti_vm === 1 && (hwidCheck.isVm || isVm)) {
      throw new Error(`[LarpShield Anti-VM] Virtual machines are blocked by the developer (${hwidCheck.flags.join(', ')}).`);
    }

    // 2. Impossible Travel & Account Sharing Detection
    const travelCheck = evaluateImpossibleTravel({
      lastIp: lic.last_ip,
      lastSeenAt: lic.last_seen_at,
      currentIp: ipAddress,
      lastCountry: lic.last_country,
      currentCountry: country
    });

    if (travelCheck.sharingSuspicious) {
      db.prepare(`
        UPDATE licenses 
        SET sharing_flag = 1, sharing_detected_at = ?, sharing_reason = ?
        WHERE id = ?
      `).run(new Date().toISOString(), travelCheck.reason, lic.id);

      this.addAuditLog({
        targetType: 'license',
        targetId: lic.key,
        action: 'security.account_sharing_detected',
        actor: 'UnoShield Guard',
        details: `Suspected key sharing on ${lic.key}: ${travelCheck.reason}`,
        ip: ipAddress
      });

      if (lic.auto_freeze_sharing === 1) {
        db.prepare("UPDATE licenses SET status = 'suspended' WHERE id = ?").run(lic.id);
        throw new Error(`[LarpShield Guard] Key temporarily frozen due to suspected sharing (${travelCheck.reason}).`);
      }
    }

    const now = new Date().toISOString();
    const dev = db.prepare('SELECT * FROM devices WHERE license_id = ? AND hwid_hash = ?').get(lic.id, cleanHwid);
    if (!dev) throw new Error('This device is not authorized for this key. Activation required.');

    const isSpoofedVal = hwidCheck.isSpoofed ? 1 : 0;
    const isVmVal = (hwidCheck.isVm || isVm) ? 1 : 0;
    const riskScoreVal = hwidCheck.riskScore || 0;
    const flagsVal = JSON.stringify(hwidCheck.flags || []);

    db.prepare(`
      UPDATE devices 
      SET last_seen_at = ?, ip_address = ?,
          is_spoofed = ?, is_vm = ?, risk_score = ?, security_flags = ?
      WHERE id = ?
    `).run(now, ipAddress, isSpoofedVal, isVmVal, riskScoreVal, flagsVal, dev.id);

    db.prepare(`
      UPDATE licenses 
      SET last_seen_at = ?, last_ip = ?, last_country = coalesce(?, last_country)
      WHERE id = ?
    `).run(now, ipAddress, country, lic.id);

    const activeEnts = db.prepare(`
      SELECT e.feature_key FROM entitlements e
      JOIN license_entitlements le ON e.id = le.entitlement_id
      WHERE le.license_id = ? AND e.is_enabled = 1
    `).all(lic.id).map(x => x.feature_key);

    return {
      valid: true,
      licenseKey: lic.key,
      plan: lic.plan,
      appName: lic.app_name,
      expiresAt: lic.expires_at,
      entitlements: activeEnts,
      isSpoofed: Boolean(isSpoofedVal),
      isVm: Boolean(isVmVal),
      riskScore: riskScoreVal,
      impossibleTravel: travelCheck.impossibleTravel
    };
  },

  addAuditLog({
    actorId = null,
    actorName = null,
    actor = null,
    actorRole = null,
    action,
    targetType,
    targetId = 'global',
    details = '',
    ip = '127.0.0.1',
    userAgent = null,
    metadata = null
  }) {
    if (!action || !targetType) return null;
    const finalActorName = (actorName || actor || 'System').trim();
    const cleanDetails = sanitizeAuditDetails(details);
    const id = `aud-${Date.now()}-${crypto.randomBytes(3).toString('hex')}`;
    const timestamp = new Date().toISOString();

    let cleanMetadataStr = null;
    if (metadata) {
      try {
        const sanitizedMeta = typeof metadata === 'string' ? sanitizeAuditObject(JSON.parse(metadata)) : sanitizeAuditObject(metadata);
        cleanMetadataStr = JSON.stringify(sanitizedMeta);
      } catch (_) {
        cleanMetadataStr = null;
      }
    }

    db.prepare(`
      INSERT INTO audit_logs (id, actor_id, actor_name, actor_role, action, target_type, target_id, details, ip, user_agent, metadata, timestamp)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      actorId ? String(actorId) : null,
      finalActorName,
      actorRole || null,
      String(action),
      String(targetType),
      String(targetId || 'global'),
      cleanDetails,
      ip || '127.0.0.1',
      userAgent || null,
      cleanMetadataStr,
      timestamp
    );

    return {
      id,
      actor_id: actorId,
      actor_name: finalActorName,
      actor_role: actorRole,
      action,
      target_type: targetType,
      target_id: targetId,
      details: cleanDetails,
      ip,
      user_agent: userAgent,
      metadata: cleanMetadataStr ? JSON.parse(cleanMetadataStr) : null,
      timestamp
    };
  },

  getAuditLogs({
    page = 1,
    limit = 20,
    action = 'all',
    targetType = 'all',
    targetId = null,
    startDate = null,
    endDate = null,
    search = '',
    userId = null,
    userRole = null
  } = {}) {
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNum - 1) * limitNum;

    let whereClauses = [];
    let params = [];

    // Anti-IDOR Authorization scoping
    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        whereClauses.push(`(
          actor_id = ?
          OR (target_type = 'application' AND target_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?))
          OR (target_type = 'license' AND target_id IN (SELECT l.id FROM licenses l WHERE l.app_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)))
          OR (target_type = 'license' AND target_id IN (SELECT l.key FROM licenses l WHERE l.app_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)))
        )`);
        params.push(userId, userId, userId, userId);
      } else {
        whereClauses.push(`(
          actor_id = ?
          OR (target_type = 'user' AND target_id = ?)
          OR (target_type = 'application' AND target_id IN (SELECT id FROM applications WHERE owner_id = ?))
          OR (target_type = 'license' AND target_id IN (SELECT l.id FROM licenses l JOIN applications a ON l.app_id = a.id WHERE a.owner_id = ?))
          OR (target_type = 'license' AND target_id IN (SELECT l.key FROM licenses l JOIN applications a ON l.app_id = a.id WHERE a.owner_id = ?))
          OR (target_type = 'webhook' AND target_id IN (SELECT id FROM webhooks WHERE owner_id = ?))
          OR (target_type = 'device' AND target_id IN (SELECT d.id FROM devices d JOIN applications a ON d.app_id = a.id WHERE a.owner_id = ?))
        )`);
        params.push(userId, userId, userId, userId, userId, userId, userId);
      }
    }

    if (action && action !== 'all') {
      if (action.endsWith('.*')) {
        const prefix = action.slice(0, -2);
        whereClauses.push('action LIKE ?');
        params.push(`${prefix}.%`);
      } else {
        whereClauses.push('action = ?');
        params.push(action);
      }
    }

    if (targetType && targetType !== 'all') {
      whereClauses.push('target_type = ?');
      params.push(targetType);
    }

    if (targetId) {
      whereClauses.push('target_id = ?');
      params.push(String(targetId));
    }

    if (startDate) {
      whereClauses.push('timestamp >= ?');
      params.push(new Date(startDate).toISOString());
    }

    if (endDate) {
      whereClauses.push('timestamp <= ?');
      const d = new Date(endDate);
      if (typeof endDate === 'string' && endDate.length === 10) {
        d.setUTCHours(23, 59, 59, 999);
      }
      params.push(d.toISOString());
    }

    if (search && search.trim()) {
      const q = `%${search.trim().toLowerCase()}%`;
      whereClauses.push('(lower(details) LIKE ? OR lower(action) LIKE ? OR lower(actor_name) LIKE ? OR lower(target_id) LIKE ? OR lower(ip) LIKE ?)');
      params.push(q, q, q, q, q);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';

    const countSql = `SELECT COUNT(*) as total FROM audit_logs ${whereSql}`;
    const total = db.prepare(countSql).get(...params).total;

    const dataSql = `
      SELECT id, actor_id, actor_name, actor_role, action, target_type, target_id, details, ip, user_agent, metadata, timestamp
      FROM audit_logs
      ${whereSql}
      ORDER BY timestamp DESC
      LIMIT ? OFFSET ?
    `;
    const rows = db.prepare(dataSql).all(...params, limitNum, offset);

    const data = rows.map(r => {
      let parsedMeta = null;
      if (r.metadata) {
        try {
          parsedMeta = JSON.parse(r.metadata);
        } catch (_) {
          parsedMeta = null;
        }
      }
      return {
        ...r,
        metadata: parsedMeta
      };
    });

    const totalPages = Math.ceil(total / limitNum) || 1;

    return {
      data,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages,
        hasNext: pageNum < totalPages,
        hasPrev: pageNum > 1
      }
    };
  },

  getDistinctAuditActions(userId = null, userRole = null) {
    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        return db.prepare(`
          SELECT DISTINCT action FROM audit_logs
          WHERE actor_id = ?
            OR (target_type = 'application' AND target_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?))
            OR (target_type = 'license' AND target_id IN (SELECT l.id FROM licenses l WHERE l.app_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)))
            OR (target_type = 'license' AND target_id IN (SELECT l.key FROM licenses l WHERE l.app_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)))
          ORDER BY action ASC
        `).all(userId, userId, userId, userId).map(r => r.action);
      }
      return db.prepare(`
        SELECT DISTINCT action FROM audit_logs
        WHERE actor_id = ?
          OR (target_type = 'user' AND target_id = ?)
          OR (target_type = 'application' AND target_id IN (SELECT id FROM applications WHERE owner_id = ?))
          OR (target_type = 'license' AND target_id IN (SELECT l.id FROM licenses l JOIN applications a ON l.app_id = a.id WHERE a.owner_id = ?))
          OR (target_type = 'license' AND target_id IN (SELECT l.key FROM licenses l JOIN applications a ON l.app_id = a.id WHERE a.owner_id = ?))
          OR (target_type = 'webhook' AND target_id IN (SELECT id FROM webhooks WHERE owner_id = ?))
        ORDER BY action ASC
      `).all(userId, userId, userId, userId, userId, userId).map(r => r.action);
    }
    return db.prepare('SELECT DISTINCT action FROM audit_logs ORDER BY action ASC').all().map(r => r.action);
  },

  getAuditStats(userId = null, userRole = null) {
    const logsRes = this.getAuditLogs({ page: 1, limit: 100, userId, userRole });
    const total = logsRes.pagination.total;
    const authSuccess = logsRes.data.filter(l => l.action === 'auth.login.success').length;
    const authFailed = logsRes.data.filter(l => l.action === 'auth.login.failure').length;
    const licensesModified = logsRes.data.filter(l => l.action.startsWith('license.')).length;
    return {
      totalEvents: total,
      authSuccessCount: authSuccess,
      authFailedCount: authFailed,
      licensesEventCount: licensesModified,
      recent: logsRes.data.slice(0, 10)
    };
  },

  getCustomers(userId = null, userRole = null) {
    const isAdmin = !userId || userRole === 'admin';
    const appFilter = isAdmin
      ? ''
      : (userRole === 'reseller'
        ? 'AND a.id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)'
        : 'AND a.owner_id = ?');

    const accountRows = db.prepare(`
      SELECT
        ca.id as id,
        ca.username as name,
        l.key as username,
        a.name as company,
        l.plan as plan,
        ca.created_at as created_at,
        ca.license_id as license_id,
        ca.hwid as hwid,
        l.status as license_status,
        l.expires_at as expires_at,
        l.last_ip as last_ip,
        ca.last_login_at as last_login_at,
        ca.discord_id as discord_id,
        ca.discord_username as discord_username,
        ca.discord_avatar as discord_avatar,
        ca.password_enc as password_enc,
        (SELECT b.id FROM blacklist b WHERE b.type = 'hwid' AND b.value = ca.hwid LIMIT 1) as hwid_ban_id,
        (SELECT b.id FROM blacklist b WHERE b.type = 'user' AND LOWER(b.value) = LOWER(ca.username) LIMIT 1) as user_ban_id,
        1 as active_licenses_count
      FROM client_accounts ca
      JOIN licenses l ON ca.license_id = l.id
      JOIN applications a ON ca.app_id = a.id
      WHERE 1=1 ${appFilter}
      ORDER BY ca.created_at DESC
    `).all(...(isAdmin ? [] : [userId])).map(({ password_enc, ...rest }) => ({
      ...rest,
      password: isAdmin ? decryptPassword(password_enc) : null
    }));

    let legacyRows = [];
    if (isAdmin) {
      legacyRows = db.prepare(`
        SELECT c.*,
          (SELECT COUNT(*) FROM licenses l WHERE l.customer_id = c.id AND l.status = 'active') as active_licenses_count
        FROM customers c
        ORDER BY c.created_at DESC
      `).all();
    } else if (userRole === 'reseller') {
      legacyRows = db.prepare(`
        SELECT DISTINCT c.*,
          (SELECT COUNT(*) FROM licenses l WHERE l.customer_id = c.id AND l.status = 'active' AND l.app_id IN (SELECT app_id FROM app_resellers WHERE user_id = ?)) as active_licenses_count
        FROM customers c
        JOIN licenses l ON l.customer_id = c.id
        JOIN applications a ON l.app_id = a.id
        JOIN app_resellers ar ON ar.app_id = a.id
        WHERE ar.user_id = ?
        ORDER BY c.created_at DESC
      `).all(userId, userId);
    } else {
      legacyRows = db.prepare(`
        SELECT DISTINCT c.*,
          (SELECT COUNT(*) FROM licenses l WHERE l.customer_id = c.id AND l.status = 'active' AND l.app_id IN (SELECT id FROM applications WHERE owner_id = ?)) as active_licenses_count
        FROM customers c
        JOIN licenses l ON l.customer_id = c.id
        JOIN applications a ON l.app_id = a.id
        WHERE a.owner_id = ?
        ORDER BY c.created_at DESC
      `).all(userId, userId);
    }

    return [...accountRows, ...legacyRows];
  },

  getDevices(userId = null, userRole = null) {
    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        return db.prepare(`
          SELECT d.*, a.name as app_name, l.key as license_key
          FROM devices d
          JOIN applications a ON d.app_id = a.id
          JOIN app_resellers ar ON ar.app_id = a.id
          LEFT JOIN licenses l ON d.license_id = l.id
          WHERE ar.user_id = ?
          ORDER BY d.registered_at DESC
        `).all(userId);
      }
      return db.prepare(`
        SELECT d.*, a.name as app_name, l.key as license_key
        FROM devices d
        JOIN applications a ON d.app_id = a.id
        LEFT JOIN licenses l ON d.license_id = l.id
        WHERE a.owner_id = ?
        ORDER BY d.registered_at DESC
      `).all(userId);
    }
    return db.prepare(`
      SELECT d.*, a.name as app_name, l.key as license_key
      FROM devices d
      LEFT JOIN applications a ON d.app_id = a.id
      LEFT JOIN licenses l ON d.license_id = l.id
      ORDER BY d.registered_at DESC
    `).all();
  },

  getPayments(userId = null, userRole = null) {
    if (userId && userRole !== 'admin') {
      return db.prepare('SELECT * FROM payments WHERE customer_id = ? ORDER BY date DESC').all(userId);
    }
    return db.prepare('SELECT * FROM payments ORDER BY date DESC').all();
  },

  createOrder({
    id = null,
    userId = null,
    username = null,
    plan = 'Developer Pro',
    days = 30,
    amount = 0,
    currency = 'RUB',
    paymentMethod = null,
    promoCode = null,
    plategaTransactionId = null,
    plategaUrl = null
  }) {
    const orderId = id || ('ord_' + crypto.randomBytes(8).toString('hex'));
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO orders (
        id, user_id, username, plan, days, amount, currency,
        payment_method, promo_code, status, platega_transaction_id,
        platega_url, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?, ?, ?)
    `).run(
      orderId,
      userId,
      username,
      plan,
      Number(days) || 30,
      Number(amount) || 0,
      (currency || 'RUB').toUpperCase(),
      paymentMethod,
      promoCode,
      plategaTransactionId,
      plategaUrl,
      now,
      now
    );

    return this.getOrder(orderId);
  },

  getOrder(orderId) {
    if (!orderId) return null;
    return db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId);
  },

  getOrderByPlategaTx(plategaTxId) {
    if (!plategaTxId) return null;
    return db.prepare('SELECT * FROM orders WHERE platega_transaction_id = ?').get(plategaTxId);
  },

  updateOrderStatus(orderId, status, details = {}) {
    const now = new Date().toISOString();
    const order = this.getOrder(orderId);
    if (!order) throw new Error(`Order ${orderId} not found`);

    const txId = details.plategaTransactionId !== undefined ? details.plategaTransactionId : order.platega_transaction_id;
    const url = details.plategaUrl !== undefined ? details.plategaUrl : order.platega_url;
    const completedAt = details.completedAt !== undefined ? details.completedAt : (status === 'completed' ? now : order.completed_at);

    db.prepare(`
      UPDATE orders
      SET status = ?, platega_transaction_id = ?, platega_url = ?, completed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(status, txId, url, completedAt, now, orderId);

    return this.getOrder(orderId);
  },

  getOrders(limit = 100) {
    return db.prepare('SELECT * FROM orders ORDER BY created_at DESC LIMIT ?').all(limit);
  },

  completeOrderAndActivatePlan({
    orderId = null,
    transactionId = null,
    amount = null,
    currency = 'RUB',
    paymentMethod = null,
    ip = '127.0.0.1'
  }) {
    let order = null;
    if (orderId) {
      order = this.getOrder(orderId);
    }
    if (!order && transactionId) {
      order = this.getOrderByPlategaTx(transactionId);
    }
    if (!order) {
      throw new Error(`Order not found (orderId: ${orderId}, txId: ${transactionId})`);
    }

    const now = new Date().toISOString();

    if (order.status === 'completed') {
      return { alreadyCompleted: true, order };
    }

    if (amount !== null && amount !== undefined && order.amount && Number(amount) < Number(order.amount)) {
      throw new Error(`Insufficient payment amount: received ${amount}, expected ${order.amount}`);
    }

    const finalTxId = transactionId || order.platega_transaction_id;
    db.prepare(`
      UPDATE orders
      SET status = 'completed', platega_transaction_id = ?, completed_at = ?, updated_at = ?
      WHERE id = ?
    `).run(finalTxId, now, now, order.id);

    // Map plan id/code to canonical title in users.plan
    const planRaw = (order.plan || '').toLowerCase();
    let canonicalPlan = 'Developer Pro';
    if (planRaw.includes('starter')) {
      canonicalPlan = 'Starter Core';
    } else if (planRaw.includes('enterprise') || planRaw.includes('studio')) {
      canonicalPlan = 'Enterprise Studio';
    } else if (planRaw.includes('pro')) {
      canonicalPlan = 'Developer Pro';
    } else if (order.plan && order.plan.length > 2) {
      canonicalPlan = order.plan;
    }

    // Resolve user: by id or by username
    let user = null;
    if (order.user_id) {
      user = this.getUserById(order.user_id);
    }
    if (!user && order.username) {
      user = this.getUserByUsername(order.username);
    }

    if (user) {
      db.prepare('UPDATE users SET plan = ? WHERE id = ?').run(canonicalPlan, user.id);
    }

    // Add record to payments table for financial log and analytics
    const paymentId = 'pay_' + crypto.randomBytes(8).toString('hex');
    const finalAmount = amount !== null && amount !== undefined ? Number(amount) : Number(order.amount);
    const finalCurrency = (currency || order.currency || 'RUB').toUpperCase();
    const finalMethod = paymentMethod || order.payment_method || 'platega';
    const customerName = user ? (user.name || user.username) : (order.username || 'Buyer');

    try {
      db.prepare(`
        INSERT INTO payments (id, order_id, customer_id, customer_name, amount, currency, status, payment_method, plan, date, invoice_url)
        VALUES (?, ?, ?, ?, ?, ?, 'completed', ?, ?, ?, ?)
      `).run(
        paymentId,
        order.id,
        user ? user.id : (order.user_id || 'guest'),
        customerName,
        finalAmount,
        finalCurrency,
        finalMethod,
        canonicalPlan,
        now,
        order.platega_url || null
      );
    } catch (payErr) {
      console.warn('[DB] Could not insert payments row:', payErr.message);
    }

    this.addAuditLog({
      actorId: user ? user.id : 'platega-webhook',
      actorName: user ? user.username : 'Platega.io',
      actorRole: user ? user.role : 'system',
      action: 'payment.confirmed',
      targetType: 'order',
      targetId: order.id,
      details: `Order ${order.id} (${finalAmount} ${finalCurrency}) paid. Plan "${canonicalPlan}" activated.`,
      ip,
      metadata: {
        order_id: order.id,
        user_id: user ? user.id : null,
        username: order.username || (user ? user.username : null),
        plan: canonicalPlan,
        amount: finalAmount,
        currency: finalCurrency,
        platega_transaction_id: finalTxId
      }
    });

    const updatedOrder = this.getOrder(order.id);
    return {
      success: true,
      order: updatedOrder,
      user,
      plan: canonicalPlan
    };
  },

  getAnalytics(userId = null, userRole = null) {
    if (userId && userRole !== 'admin') {
      const planRows = db.prepare(`
        SELECT l.plan, COUNT(*) as count
        FROM licenses l
        JOIN applications a ON l.app_id = a.id
        WHERE a.owner_id = ?
        GROUP BY l.plan
      `).all(userId);
      const planBreakdown = {};
      planRows.forEach(r => { planBreakdown[r.plan] = r.count; });

      const appRows = db.prepare(`
        SELECT a.name, COUNT(l.id) as count
        FROM applications a
        LEFT JOIN licenses l ON l.app_id = a.id
        WHERE a.owner_id = ?
        GROUP BY a.id
      `).all(userId);
      const appBreakdown = {};
      appRows.forEach(r => { appBreakdown[r.name] = r.count; });

      const totalLicenses = db.prepare(`
        SELECT COUNT(*) as c FROM licenses l
        JOIN applications a ON l.app_id = a.id
        WHERE a.owner_id = ?
      `).get(userId).c;

      const totalDevices = db.prepare(`
        SELECT COUNT(*) as c FROM devices d
        JOIN applications a ON d.app_id = a.id
        WHERE a.owner_id = ?
      `).get(userId).c;

      return {
        planBreakdown,
        appBreakdown,
        totalLicenses,
        totalDevices,
        totalRevenue: 0
      };
    }

    const planRows = db.prepare('SELECT plan, COUNT(*) as count FROM licenses GROUP BY plan').all();
    const planBreakdown = {};
    planRows.forEach(r => { planBreakdown[r.plan] = r.count; });

    const appRows = db.prepare(`
      SELECT a.name, COUNT(l.id) as count
      FROM applications a
      LEFT JOIN licenses l ON l.app_id = a.id
      GROUP BY a.id
    `).all();
    const appBreakdown = {};
    appRows.forEach(r => { appBreakdown[r.name] = r.count; });

    const totalLicenses = db.prepare('SELECT COUNT(*) as c FROM licenses').get().c;
    const totalDevices = db.prepare('SELECT COUNT(*) as c FROM devices').get().c;
    const revRow = db.prepare("SELECT SUM(amount) as s FROM payments WHERE status IN ('completed', 'succeeded')").get();

    return {
      planBreakdown,
      appBreakdown,
      totalLicenses,
      totalDevices,
      totalRevenue: Math.round(revRow.s || 0)
    };
  },

  getWebhooks(userId = null, userRole = null) {
    // v2: owner-scoped (account-level webhooks have app_id NULL).
    // Never expose secret_enc — callers get secret_hint + parsed events only.
    const mapRow = (r) => {
      const { secret_enc, ...rest } = r;
      let events = [];
      try {
        const parsed = JSON.parse(r.events || '[]');
        if (Array.isArray(parsed)) events = parsed;
      } catch (_) { /* keep empty */ }
      return { ...rest, events, enabled: r.enabled === 1 };
    };
    if (userId && userRole !== 'admin') {
      return db.prepare(`
        SELECT w.*, a.name as app_name
        FROM webhooks w
        LEFT JOIN applications a ON w.app_id = a.id
        WHERE w.owner_id = ?
        ORDER BY w.created_at DESC
      `).all(userId).map(mapRow);
    }
    return db.prepare(`
      SELECT w.*, a.name as app_name
      FROM webhooks w
      LEFT JOIN applications a ON w.app_id = a.id
      ORDER BY w.created_at DESC
    `).all().map(mapRow);
  },

  createWebhook({ ownerId, appId = null, url, events = ['license.created'], ip = '127.0.0.1', userAgent = null }) {
    if (!ownerId || !url) throw new Error('ownerId and url are required');
    const id = `wh-${crypto.randomBytes(6).toString('hex')}`;
    const rawSecret = 'whsec_' + crypto.randomBytes(32).toString('hex');
    const hint = `whsec_...${rawSecret.slice(-4)}`;
    const now = new Date().toISOString();

    let pepper = process.env.UNAUTH_PEPPER;
    try {
      const row = db.prepare("SELECT value FROM settings WHERE key = 'UNAUTH_PEPPER'").get();
      if ((!pepper || pepper.length < 16) && row && row.value && String(row.value).length >= 16) {
        pepper = String(row.value);
      }
    } catch (_) {}
    if (!pepper || pepper.length < 16) pepper = 'unoauth-fallback-pepper-change-in-prod-32ch!!';
    const encKey = crypto.createHash('sha256').update(String(pepper), 'utf8').digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    const enc = Buffer.concat([cipher.update(rawSecret, 'utf8'), cipher.final()]);
    const secretEnc = `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;

    const eventList = Array.isArray(events) && events.length ? events : ['license.created'];

    db.prepare(`
      INSERT INTO webhooks (id, owner_id, app_id, url, secret_enc, secret_hint, enabled, events, created_at, updated_at, failure_count)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, 0)
    `).run(id, ownerId, appId || null, url.trim(), secretEnc, hint, JSON.stringify(eventList), now, now);

    const owner = this.getUserById(ownerId);

    this.addAuditLog({
      actorId: ownerId,
      actorName: owner ? owner.name : 'User',
      actorRole: owner ? owner.role : 'developer',
      action: 'webhook.created',
      targetType: 'webhook',
      targetId: id,
      details: `Created webhook endpoint: ${url.trim()}`,
      ip,
      userAgent,
      metadata: { app_id: appId, events: eventList, url: url.trim(), secret_hint: hint }
    });

    return {
      id,
      owner_id: ownerId,
      app_id: appId || null,
      url: url.trim(),
      secret: rawSecret,
      secret_hint: hint,
      enabled: true,
      events: eventList,
      created_at: now,
      updated_at: now
    };
  },

  updateWebhook(id, { url, events, enabled }, userId = null, role = null, ip = '127.0.0.1', userAgent = null) {
    const wh = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id);
    if (!wh) throw new Error('Webhook not found');
    if (userId && role !== 'admin' && wh.owner_id !== userId) {
      throw new Error('Access denied');
    }

    const newUrl = url !== undefined ? url.trim() : wh.url;
    const newEnabled = enabled !== undefined ? (enabled ? 1 : 0) : wh.enabled;
    const newEvents = events !== undefined ? (Array.isArray(events) ? JSON.stringify(events) : JSON.stringify([events])) : wh.events;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE webhooks
      SET url = ?, enabled = ?, events = ?, updated_at = ?
      WHERE id = ?
    `).run(newUrl, newEnabled, newEvents, now, id);

    const user = userId ? this.getUserById(userId) : null;
    this.addAuditLog({
      actorId: userId,
      actorName: user ? user.name : 'User',
      actorRole: role || (user ? user.role : 'developer'),
      action: 'webhook.updated',
      targetType: 'webhook',
      targetId: id,
      details: `Updated webhook ${id} (enabled: ${newEnabled === 1})`,
      ip,
      userAgent,
      metadata: { url: newUrl, enabled: newEnabled === 1, events: JSON.parse(newEvents) }
    });

    return this.getWebhooks(userId, role).find(w => w.id === id);
  },

  deleteWebhook(id, userId = null, role = null, ip = '127.0.0.1', userAgent = null) {
    const wh = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id);
    if (!wh) throw new Error('Webhook not found');
    if (userId && role !== 'admin' && wh.owner_id !== userId) {
      throw new Error('Access denied');
    }

    db.prepare('DELETE FROM webhook_deliveries WHERE webhook_id = ?').run(id);
    db.prepare('DELETE FROM webhooks WHERE id = ?').run(id);

    const user = userId ? this.getUserById(userId) : null;
    this.addAuditLog({
      actorId: userId,
      actorName: user ? user.name : 'User',
      actorRole: role || (user ? user.role : 'developer'),
      action: 'webhook.deleted',
      targetType: 'webhook',
      targetId: id,
      details: `Deleted webhook ${id} (${wh.url})`,
      ip,
      userAgent,
      metadata: { url: wh.url, app_id: wh.app_id }
    });

    return { success: true };
  },

  rotateWebhookSecret(id, userId = null, role = null, ip = '127.0.0.1', userAgent = null) {
    const wh = db.prepare('SELECT * FROM webhooks WHERE id = ?').get(id);
    if (!wh) throw new Error('Webhook not found');
    if (userId && role !== 'admin' && wh.owner_id !== userId) {
      throw new Error('Access denied');
    }

    const rawSecret = 'whsec_' + crypto.randomBytes(32).toString('hex');
    const hint = `whsec_...${rawSecret.slice(-4)}`;
    const now = new Date().toISOString();

    let pepper = process.env.UNAUTH_PEPPER;
    try {
      const row = db.prepare("SELECT value FROM settings WHERE key = 'UNAUTH_PEPPER'").get();
      if ((!pepper || pepper.length < 16) && row && row.value && String(row.value).length >= 16) {
        pepper = String(row.value);
      }
    } catch (_) {}
    if (!pepper || pepper.length < 16) pepper = 'unoauth-fallback-pepper-change-in-prod-32ch!!';
    const encKey = crypto.createHash('sha256').update(String(pepper), 'utf8').digest();
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', encKey, iv);
    const enc = Buffer.concat([cipher.update(rawSecret, 'utf8'), cipher.final()]);
    const secretEnc = `${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${enc.toString('hex')}`;

    db.prepare(`
      UPDATE webhooks
      SET secret_enc = ?, secret_hint = ?, updated_at = ?
      WHERE id = ?
    `).run(secretEnc, hint, now, id);

    const user = userId ? this.getUserById(userId) : null;
    this.addAuditLog({
      actorId: userId,
      actorName: user ? user.name : 'User',
      actorRole: role || (user ? user.role : 'developer'),
      action: 'webhook.secret_rotated',
      targetType: 'webhook',
      targetId: id,
      details: `Webhook secret key ${id} rotated`,
      ip,
      userAgent,
      metadata: { secret_hint: hint }
    });

    return {
      id,
      secret: rawSecret,
      secret_hint: hint,
      updated_at: now
    };
  },

  getReleases(userId = null, userRole = null) {
    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        return db.prepare(`
          SELECT r.*, a.name as app_name
          FROM releases r
          JOIN applications a ON r.app_id = a.id
          JOIN app_resellers ar ON ar.app_id = a.id
          WHERE ar.user_id = ?
          ORDER BY r.created_at DESC
        `).all(userId);
      }
      return db.prepare(`
        SELECT r.*, a.name as app_name
        FROM releases r
        JOIN applications a ON r.app_id = a.id
        WHERE a.owner_id = ?
        ORDER BY r.created_at DESC
      `).all(userId);
    }
    return db.prepare(`
      SELECT r.*, a.name as app_name
      FROM releases r
      LEFT JOIN applications a ON r.app_id = a.id
      ORDER BY r.created_at DESC
    `).all();
  },

  getReleaseById(releaseId, userId = null, userRole = null) {
    if (!releaseId) return null;
    const release = db.prepare(`
      SELECT r.*, a.name as app_name, a.owner_id as app_owner_id
      FROM releases r
      JOIN applications a ON r.app_id = a.id
      WHERE r.id = ?
    `).get(releaseId);
    if (!release) return null;
    if (userId && userRole !== 'admin' && release.app_owner_id !== userId) {
      return null;
    }
    return release;
  },

  createRelease({ appId, version, checksum = '', fileSize = '0 MB', notes = '', status = 'draft', channel = 'stable', isMandatory = 0, downloadUrl = '', filePath = '', minOsVersion = '', userId = null, userRole = null }) {
    if (!appId) throw new Error('Parameter app_id is required');
    if (!version || !String(version).trim()) throw new Error('Parameter version is required');

    if (userId && userRole !== 'admin') {
      const app = db.prepare('SELECT id, name FROM applications WHERE (id = ? OR slug = ?) AND owner_id = ?').get(appId, appId, userId);
      if (!app) throw new Error('Application not found or no permission to create release');
    }
    const realApp = db.prepare('SELECT id, name FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!realApp) throw new Error('Application not found');

    const id = `rel_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();
    const safeStatus = ['draft', 'stable', 'published', 'archived'].includes(status) ? status : 'draft';
    const safeChannel = ['stable', 'beta', 'nightly'].includes(channel) ? channel : 'stable';
    const safeChecksum = String(checksum || '').trim() || crypto.randomBytes(16).toString('hex');
    const safeSize = String(fileSize || '0 MB').trim();

    db.prepare(`
      INSERT INTO releases (id, app_id, version, checksum, file_size, download_count, status, channel, is_mandatory, download_url, file_path, notes, min_os_version, created_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      realApp.id,
      String(version).trim(),
      safeChecksum,
      safeSize,
      safeStatus,
      safeChannel,
      isMandatory ? 1 : 0,
      (downloadUrl || '').trim() || null,
      (filePath || '').trim() || null,
      (notes || '').trim() || null,
      (minOsVersion || '').trim() || null,
      now
    );

    return this.getReleaseById(id);
  },

  updateRelease(releaseId, fields = {}, userId = null, userRole = null) {
    const existing = this.getReleaseById(releaseId, userId, userRole);
    if (!existing) {
      throw new Error('Release not found or no permission to modify it');
    }

    const updates = [];
    const params = [];

    if (fields.version !== undefined) {
      updates.push('version = ?');
      params.push(String(fields.version).trim());
    }
    if (fields.status !== undefined) {
      updates.push('status = ?');
      params.push(String(fields.status).trim());
    }
    if (fields.channel !== undefined) {
      updates.push('channel = ?');
      params.push(String(fields.channel).trim());
    }
    if (fields.is_mandatory !== undefined || fields.isMandatory !== undefined) {
      updates.push('is_mandatory = ?');
      params.push((fields.is_mandatory ?? fields.isMandatory) ? 1 : 0);
    }
    if (fields.checksum !== undefined) {
      updates.push('checksum = ?');
      params.push(String(fields.checksum).trim());
    }
    if (fields.file_size !== undefined || fields.fileSize !== undefined) {
      updates.push('file_size = ?');
      params.push(String(fields.file_size || fields.fileSize).trim());
    }
    if (fields.download_url !== undefined || fields.downloadUrl !== undefined) {
      updates.push('download_url = ?');
      params.push((fields.download_url ?? fields.downloadUrl ?? '').trim());
    }
    if (fields.notes !== undefined) {
      updates.push('notes = ?');
      params.push(String(fields.notes).trim());
    }

    if (updates.length > 0) {
      params.push(releaseId);
      db.prepare(`UPDATE releases SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    }

    return this.getReleaseById(releaseId);
  },

  deleteRelease(releaseId, userId = null, userRole = null) {
    const existing = this.getReleaseById(releaseId, userId, userRole);
    if (!existing) {
      throw new Error('Release not found or no permission to delete it');
    }
    const res = db.prepare('DELETE FROM releases WHERE id = ?').run(releaseId);
    return res.changes > 0;
  },

  incrementReleaseDownload(releaseId) {
    if (!releaseId) return false;
    db.prepare('UPDATE releases SET download_count = download_count + 1 WHERE id = ?').run(releaseId);
    return true;
  },

  getLatestRelease(appId, channel = 'stable') {
    if (!appId) return null;
    return db.prepare(`
      SELECT r.*, a.name as app_name, a.slug as app_slug
      FROM releases r
      JOIN applications a ON r.app_id = a.id
      WHERE (a.id = ? OR a.slug = ?)
        AND (r.status = 'published' OR r.status = 'stable')
        AND (r.channel = ? OR ? = 'all' OR r.channel IS NULL)
      ORDER BY r.created_at DESC
      LIMIT 1
    `).get(appId, appId, channel, channel);
  },

  publishRelease(releaseId, userId = null, userRole = null) {
    const existing = this.getReleaseById(releaseId, userId, userRole);
    if (!existing) {
      throw new Error('Release not found or no permission to publish it');
    }
    db.prepare("UPDATE releases SET status = 'published' WHERE id = ?").run(releaseId);
    return this.getReleaseById(releaseId);
  },

  saveProtectedScript({ appId, userId, title = '', rawCode = '', protectedCode, autoLogin = 1, virtualized = 1, antiTamper = 1 }) {
    if (!appId) throw new Error('Parameter appId is required');
    if (!protectedCode) throw new Error('Protected code cannot be empty');

    const realApp = db.prepare('SELECT id, name, slug FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!realApp) throw new Error('Application not found');

    const existing = db.prepare('SELECT id FROM protected_scripts WHERE app_id = ?').get(realApp.id);
    const now = new Date().toISOString();

    if (existing) {
      db.prepare(`
        UPDATE protected_scripts 
        SET user_id = ?, title = ?, raw_code = ?, protected_code = ?, auto_login = ?, virtualized = ?, anti_tamper = ?, updated_at = ?
        WHERE id = ?
      `).run(userId || 'usr-system', title || realApp.name, rawCode, protectedCode, autoLogin ? 1 : 0, virtualized ? 1 : 0, antiTamper ? 1 : 0, now, existing.id);
      return { id: existing.id, appId: realApp.id, appSlug: realApp.slug, appName: realApp.name, updated_at: now };
    } else {
      const id = `psc_${crypto.randomBytes(8).toString('hex')}`;
      db.prepare(`
        INSERT INTO protected_scripts (id, app_id, user_id, title, raw_code, protected_code, auto_login, virtualized, anti_tamper, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, realApp.id, userId || 'usr-system', title || realApp.name, rawCode, protectedCode, autoLogin ? 1 : 0, virtualized ? 1 : 0, antiTamper ? 1 : 0, now, now);
      return { id, appId: realApp.id, appSlug: realApp.slug, appName: realApp.name, created_at: now, updated_at: now };
    }
  },

  getLatestProtectedScript(appIdOrSlug) {
    if (!appIdOrSlug) return null;
    return db.prepare(`
      SELECT ps.*, a.name as app_name, a.slug as app_slug
      FROM protected_scripts ps
      LEFT JOIN applications a ON a.id = ps.app_id
      WHERE ps.app_id = ? OR ps.id = ? OR a.id = ? OR a.slug = ?
      ORDER BY ps.updated_at DESC
      LIMIT 1
    `).get(appIdOrSlug, appIdOrSlug, appIdOrSlug, appIdOrSlug);
  },

  getProtectedScriptByApp(appId, userId = null) {
    if (!appId) return null;
    const realApp = db.prepare('SELECT id, name, slug FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!realApp) return null;
    return db.prepare(`
      SELECT ps.*, a.name as app_name, a.slug as app_slug
      FROM protected_scripts ps
      JOIN applications a ON a.id = ps.app_id
      WHERE a.id = ?
      ORDER BY ps.updated_at DESC
      LIMIT 1
    `).get(realApp.id);
  },

  getUserProtectedScripts(userId) {
    if (!userId) return [];
    return db.prepare(`
      SELECT ps.id, ps.app_id, ps.user_id, ps.title, ps.auto_login, ps.virtualized, ps.anti_tamper, 
             ps.created_at, ps.updated_at,
             LENGTH(ps.raw_code) as raw_size,
             LENGTH(ps.protected_code) as protected_size,
             a.name as app_name, a.slug as app_slug
      FROM protected_scripts ps
      LEFT JOIN applications a ON a.id = ps.app_id
      WHERE ps.user_id = ? OR a.owner_id = ?
      ORDER BY ps.updated_at DESC
    `).all(userId, userId);
  },

  deleteProtectedScript(scriptId, userId) {
    if (!scriptId || !userId) return false;
    const script = db.prepare(`
      SELECT ps.*, a.owner_id 
      FROM protected_scripts ps 
      LEFT JOIN applications a ON a.id = ps.app_id 
      WHERE ps.id = ? OR ps.app_id = ?
    `).get(scriptId, scriptId);
    if (!script) return false;
    if (script.user_id !== userId && script.owner_id !== userId) {
      throw new Error('You do not have permission to delete this script');
    }
    db.prepare('DELETE FROM protected_scripts WHERE id = ?').run(script.id);
    return true;
  },

  getShop(userId) {
    if (!userId) return null;
    const shop = db.prepare('SELECT * FROM shops WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1').get(userId);
    if (!shop) return null;
    try {
      shop.payment_gateways = JSON.parse(shop.payment_gateways || '{}');
      shop.products = JSON.parse(shop.products || '[]');
    } catch (_) {}
    return shop;
  },

  getShopByApp(appId) {
    if (!appId) return null;
    const realApp = db.prepare('SELECT id FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    const targetAppId = realApp ? realApp.id : appId;
    const shop = db.prepare('SELECT * FROM shops WHERE app_id = ? ORDER BY updated_at DESC LIMIT 1').get(targetAppId);
    if (!shop) return null;
    try {
      shop.payment_gateways = JSON.parse(shop.payment_gateways || '{}');
      shop.products = JSON.parse(shop.products || '[]');
    } catch (_) {}
    return shop;
  },

  saveShop(userId, data = {}) {
    if (!userId) throw new Error('User is not authenticated');
    const existing = db.prepare('SELECT * FROM shops WHERE user_id = ?').get(userId);
    const now = new Date().toISOString();

    const name = data.name !== undefined ? String(data.name).trim() : (existing ? existing.name : 'My Shop');
    const description = data.description !== undefined ? String(data.description).trim() : (existing ? existing.description : '');
    
    let appId = null;
    const rawAppId = data.appId !== undefined ? data.appId : (data.app_id !== undefined ? data.app_id : (existing ? existing.app_id : null));
    if (rawAppId && String(rawAppId).trim().length > 0) {
      appId = String(rawAppId).trim();
    }

    const tgToken = data.telegram_bot_token !== undefined 
      ? String(data.telegram_bot_token).trim() 
      : (data.telegramBotToken !== undefined ? String(data.telegramBotToken).trim() : (existing ? existing.telegram_bot_token : ''));
      
    const tgUsername = data.telegram_bot_username !== undefined 
      ? String(data.telegram_bot_username).trim() 
      : (data.telegramBotUsername !== undefined ? String(data.telegramBotUsername).trim() : (existing ? existing.telegram_bot_username : ''));
      
    const tgStatus = data.telegram_bot_status !== undefined 
      ? data.telegram_bot_status 
      : (data.telegramBotStatus !== undefined ? data.telegramBotStatus : (existing ? existing.telegram_bot_status : 'stopped'));
      
    const discordWebhook = data.discord_webhook_url !== undefined 
      ? String(data.discord_webhook_url).trim() 
      : (data.discordWebhookUrl !== undefined ? String(data.discordWebhookUrl).trim() : (existing ? existing.discord_webhook_url : ''));
      
    const currency = data.currency !== undefined 
      ? String(data.currency).trim() 
      : (existing ? existing.currency : 'RUB');

    let gatewaysJson = existing ? existing.payment_gateways : '{}';
    if (data.payment_gateways !== undefined || data.paymentGateways !== undefined) {
      const gw = data.payment_gateways !== undefined ? data.payment_gateways : data.paymentGateways;
      gatewaysJson = typeof gw === 'object' ? JSON.stringify(gw) : String(gw);
    }

    let productsJson = existing ? existing.products : '[]';
    if (data.products !== undefined) {
      productsJson = typeof data.products === 'object' ? JSON.stringify(data.products) : String(data.products);
    }

    if (existing) {
      db.prepare(`
        UPDATE shops 
        SET app_id = ?, name = ?, description = ?, telegram_bot_token = ?, telegram_bot_username = ?, telegram_bot_status = ?, discord_webhook_url = ?, currency = ?, payment_gateways = ?, products = ?, updated_at = ?
        WHERE id = ?
      `).run(appId, name, description, tgToken, tgUsername, tgStatus, discordWebhook, currency, gatewaysJson, productsJson, now, existing.id);
      return this.getShop(userId);
    } else {
      const id = `shp_${crypto.randomBytes(8).toString('hex')}`;
      db.prepare(`
        INSERT INTO shops (id, user_id, app_id, name, description, telegram_bot_token, telegram_bot_username, telegram_bot_status, discord_webhook_url, currency, payment_gateways, products, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(id, userId, appId, name, description, tgToken, tgUsername, tgStatus, discordWebhook, currency, gatewaysJson, productsJson, now, now);
      return this.getShop(userId);
    }
  },

  getRunningShops() {
    const rows = db.prepare("SELECT * FROM shops WHERE telegram_bot_token IS NOT NULL AND telegram_bot_token != '' AND telegram_bot_status = 'running'").all();
    return rows.map(r => {
      try {
        r.payment_gateways = JSON.parse(r.payment_gateways || '{}');
        r.products = JSON.parse(r.products || '[]');
      } catch (_) {}
      return r;
    });
  },

  getShopById(id) {
    if (!id) return null;
    const shop = db.prepare('SELECT * FROM shops WHERE id = ?').get(id);
    if (!shop) return null;
    try {
      shop.payment_gateways = JSON.parse(shop.payment_gateways || '{}');
      shop.products = JSON.parse(shop.products || '[]');
    } catch (_) {}
    return shop;
  },

  updateShopBotStatus(shopId, status) {
    if (!shopId) return;
    db.prepare('UPDATE shops SET telegram_bot_status = ?, updated_at = ? WHERE id = ?')
      .run(status, new Date().toISOString(), shopId);
  },

  getEntitlements(userId = null, userRole = null) {
    if (userId && userRole !== 'admin') {
      if (userRole === 'reseller') {
        return db.prepare(`
          SELECT e.*, a.name as app_name
          FROM entitlements e
          JOIN applications a ON e.app_id = a.id
          JOIN app_resellers ar ON ar.app_id = a.id
          WHERE ar.user_id = ?
          ORDER BY e.created_at DESC
        `).all(userId);
      }
      return db.prepare(`
        SELECT e.*, a.name as app_name
        FROM entitlements e
        JOIN applications a ON e.app_id = a.id
        WHERE a.owner_id = ?
        ORDER BY e.created_at DESC
      `).all(userId);
    }
    return db.prepare(`
      SELECT e.*, a.name as app_name
      FROM entitlements e
      LEFT JOIN applications a ON e.app_id = a.id
      ORDER BY e.created_at DESC
    `).all();
  },

  createEntitlement({ appId, featureKey, name, description = '', planLevel = 'All', userId = null, userRole = null }) {
    if (!appId) throw new Error('app_id is required');
    if (!featureKey || !String(featureKey).trim()) throw new Error('feature_key is required (e.g., aimbot, esp, radar)');
    if (!name || !String(name).trim()) throw new Error('name is required');

    const cleanKey = String(featureKey).trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');

    if (userId && userRole !== 'admin') {
      const app = db.prepare('SELECT id FROM applications WHERE (id = ? OR slug = ?) AND owner_id = ?').get(appId, appId, userId);
      if (!app) throw new Error('Application not found or no permission to add entitlements');
    }
    const realApp = db.prepare('SELECT id FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!realApp) throw new Error('Application not found');

    const id = `ent_${crypto.randomBytes(6).toString('hex')}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO entitlements (id, app_id, feature_key, name, description, plan_level, is_enabled, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?)
    `).run(id, realApp.id, cleanKey, String(name).trim(), (description || '').trim(), planLevel || 'All', now);

    return db.prepare(`
      SELECT e.*, a.name as app_name
      FROM entitlements e
      JOIN applications a ON e.app_id = a.id
      WHERE e.id = ?
    `).get(id);
  },

  deleteEntitlement(entitlementId, userId = null, userRole = null) {
    if (!entitlementId) return false;
    if (userId && userRole !== 'admin') {
      const ent = db.prepare(`
        SELECT e.id FROM entitlements e
        JOIN applications a ON e.app_id = a.id
        WHERE e.id = ? AND a.owner_id = ?
      `).get(entitlementId, userId);
      if (!ent) throw new Error('Entitlement not found or permission denied');
    }
    db.prepare('DELETE FROM license_entitlements WHERE entitlement_id = ?').run(entitlementId);
    const res = db.prepare('DELETE FROM entitlements WHERE id = ?').run(entitlementId);
    return res.changes > 0;
  },

  assignEntitlementsToLicense(licenseId, entitlementIds = []) {
    if (!licenseId) return false;
    db.prepare('DELETE FROM license_entitlements WHERE license_id = ?').run(licenseId);
    if (!Array.isArray(entitlementIds) || entitlementIds.length === 0) return true;

    const insertStmt = db.prepare(`
      INSERT OR IGNORE INTO license_entitlements (license_id, entitlement_id, created_at)
      VALUES (?, ?, ?)
    `);
    const now = new Date().toISOString();
    for (const entId of entitlementIds) {
      if (entId) {
        insertStmt.run(licenseId, String(entId).trim(), now);
      }
    }
    return true;
  },

  getLicenseEntitlements(licenseId) {
    if (!licenseId) return [];
    return db.prepare(`
      SELECT e.*
      FROM entitlements e
      JOIN license_entitlements le ON e.id = le.entitlement_id
      WHERE le.license_id = ? AND e.is_enabled = 1
    `).all(licenseId);
  },

  createBulkLicenses({ appId, count = 10, plan = 'Developer Pro', durationDays = 30, maxDevices = 1, prefix = null, notes = '', entitlementIds = [], userId = null, userRole = null }) {
    if (!appId) throw new Error('app_id is required');
    const safeCount = Math.max(1, Math.min(500, parseInt(count, 10) || 10));

    if (userId && userRole !== 'admin') {
      const app = this.getApplicationById(appId, userId, userRole);
      if (!app) {
        throw new Error('Application not found or no permission to issue licenses for it');
      }
    }
    const realApp = db.prepare('SELECT id, name FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!realApp) throw new Error('Application not found');

    const p = (plan || '').toLowerCase();
    const isFree = !p || p === 'free' || p === 'trial' || p.includes('starter') || p.includes('старт') || p.includes('базов') || p.includes('триал') || p.includes('free') || p.includes('без подписки');

    let cleanPrefix = '';
    if (prefix !== null && prefix !== undefined && prefix !== '') {
      if (prefix.toUpperCase() === 'UNO-' && !isFree) {
        cleanPrefix = '';
      } else {
        cleanPrefix = prefix.toUpperCase().replace(/[^A-Z0-9-]/g, '');
        if (cleanPrefix && !cleanPrefix.endsWith('-')) cleanPrefix += '-';
      }
    } else if (isFree) {
      cleanPrefix = 'UNO-';
    }

    const createdAt = new Date().toISOString();
    const duration = Math.max(1, parseInt(durationDays, 10) || 30);
    const expiresAt = new Date(Date.now() + duration * 24 * 60 * 60 * 1000).toISOString();
    const cleanNotes = (notes || 'Batch generation').trim();

    const insertLicense = db.prepare(`
      INSERT INTO licenses (id, key, app_id, customer_id, customer_name, plan, status, max_devices, duration_days, created_at, expires_at, notes)
      VALUES (?, ?, ?, NULL, 'Batch Key', ?, 'active', ?, ?, ?, ?, ?)
    `);

    const insertEntitlement = db.prepare(`
      INSERT OR IGNORE INTO license_entitlements (license_id, entitlement_id, created_at)
      VALUES (?, ?, ?)
    `);

    const segment = () => crypto.randomBytes(2).toString('hex').toUpperCase();
    const generated = [];
    db.exec('BEGIN TRANSACTION');
    try {
      for (let i = 0; i < safeCount; i++) {
        const id = `lic-${crypto.randomBytes(4).toString('hex')}`;
        const key = cleanPrefix
          ? `${cleanPrefix}${segment()}-${segment()}-${segment()}`
          : `${segment()}-${segment()}-${segment()}-${segment()}`;
        insertLicense.run(id, key, realApp.id, plan, maxDevices, duration, createdAt, expiresAt, cleanNotes);

        if (Array.isArray(entitlementIds) && entitlementIds.length > 0) {
          for (const entId of entitlementIds) {
            insertEntitlement.run(id, entId, createdAt);
          }
        }

        generated.push({ id, key, expiresAt, plan, appName: realApp.name, max_devices: maxDevices, duration_days: duration, created_at: createdAt });
      }
      db.exec('COMMIT');
    } catch (err) {
      try { db.exec('ROLLBACK'); } catch (_) {}
      throw err;
    }

    return {
      success: true,
      count: generated.length,
      keys: generated.map(g => g.key),
      licenses: generated
    };
  },

  getApiKeys(userId = null, userRole = null) {
    let rows;
    if (userRole === 'admin' && !userId) {
      rows = db.prepare('SELECT id, user_id, prefix, name, role, scopes, rate_limit, created_at, expires_at, last_used_at, last_used_ip, revoked_at, status FROM api_keys ORDER BY created_at DESC').all();
    } else if (userId) {
      rows = db.prepare('SELECT id, user_id, prefix, name, role, scopes, rate_limit, created_at, expires_at, last_used_at, last_used_ip, revoked_at, status FROM api_keys WHERE user_id = ? ORDER BY created_at DESC').all(userId);
    } else {
      rows = db.prepare('SELECT id, user_id, prefix, name, role, scopes, rate_limit, created_at, expires_at, last_used_at, last_used_ip, revoked_at, status FROM api_keys ORDER BY created_at DESC').all();
    }

    const now = Date.now();
    return rows.map(r => {
      let isExpired = false;
      if (r.expires_at && new Date(r.expires_at).getTime() <= now && r.status === 'active') {
        isExpired = true;
        db.prepare("UPDATE api_keys SET status = 'expired' WHERE id = ?").run(r.id);
        r.status = 'expired';
      }
      return {
        id: r.id,
        user_id: r.user_id,
        prefix: r.prefix,
        name: r.name,
        role: r.role,
        scopes: typeof r.scopes === 'string' ? JSON.parse(r.scopes || '[]') : (r.scopes || []),
        rate_limit: r.rate_limit || 60,
        created_at: r.created_at,
        expires_at: r.expires_at,
        last_used_at: r.last_used_at,
        last_used_ip: r.last_used_ip,
        revoked_at: r.revoked_at,
        status: r.status
      };
    });
  },

  getApiKeyById(id, userId = null, userRole = null) {
    const row = db.prepare('SELECT id, user_id, prefix, name, role, scopes, rate_limit, created_at, expires_at, last_used_at, last_used_ip, revoked_at, status FROM api_keys WHERE id = ?').get(id);
    if (!row) return null;
    if (userId && userRole !== 'admin' && row.user_id !== userId) {
      return null;
    }
    return {
      id: row.id,
      user_id: row.user_id,
      prefix: row.prefix,
      name: row.name,
      role: row.role,
      scopes: typeof row.scopes === 'string' ? JSON.parse(row.scopes || '[]') : (row.scopes || []),
      rate_limit: row.rate_limit || 60,
      created_at: row.created_at,
      expires_at: row.expires_at,
      last_used_at: row.last_used_at,
      last_used_ip: row.last_used_ip,
      revoked_at: row.revoked_at,
      status: row.status
    };
  },

  createApiKey({ name, scopes = ['licenses:read'], expiresInDays = null, rateLimit = 60, userId = null, userRole = 'developer', actorId = null, actorName = 'Developer', actorRole = 'developer', ip = '127.0.0.1', userAgent = null }) {
    const targetUserId = userId || actorId;
    if (!targetUserId) {
      throw new Error('API key owner ID not specified');
    }

    const VALID_SCOPES = [
      'licenses:read', 'licenses:write',
      'apps:read', 'apps:write',
      'users:read', 'users:write',
      'webhooks:read', 'webhooks:write',
      'orders:read', 'orders:write',
      'audit:read',
      'keys:read', 'keys:write',
      'licenses:*', 'apps:*', 'webhooks:*', 'orders:*', 'users:*', 'audit:*', 'keys:*',
      '*'
    ];

    let normalizedScopes = [];
    if (Array.isArray(scopes)) {
      normalizedScopes = scopes.filter(s => typeof s === 'string' && VALID_SCOPES.includes(s.trim()));
    } else if (typeof scopes === 'string') {
      try {
        const parsed = JSON.parse(scopes);
        if (Array.isArray(parsed)) {
          normalizedScopes = parsed.filter(s => typeof s === 'string' && VALID_SCOPES.includes(s.trim()));
        }
      } catch {
        if (VALID_SCOPES.includes(scopes.trim())) {
          normalizedScopes = [scopes.trim()];
        }
      }
    }

    if (normalizedScopes.length === 0) {
      normalizedScopes = ['licenses:read'];
    }

    const rawKey = 'uno_live_' + crypto.randomBytes(24).toString('hex');
    const prefix = rawKey.slice(0, 13) + '...';
    const keyHash = crypto.createHash('sha256').update(rawKey).digest('hex');
    const id = `apk-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();
    const expiresAt = expiresInDays ? new Date(Date.now() + Number(expiresInDays) * 86400000).toISOString() : null;
    const validRateLimit = Math.max(10, Math.min(1000, parseInt(rateLimit, 10) || 60));

    db.prepare(`
      INSERT INTO api_keys (id, user_id, key_hash, prefix, name, role, scopes, rate_limit, created_at, expires_at, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active')
    `).run(id, targetUserId, keyHash, prefix, name || 'API Key', userRole || 'developer', JSON.stringify(normalizedScopes), validRateLimit, now, expiresAt);

    this.addAuditLog({
      actorId: actorId || targetUserId,
      actorName: actorName || 'Developer',
      actorRole: actorRole || userRole || 'developer',
      action: 'api_key.created',
      targetType: 'api_key',
      targetId: id,
      details: `Created API key "${name || 'API Key'}" (${prefix}) [scopes: ${normalizedScopes.join(', ')}]`,
      ip,
      userAgent,
      metadata: { key_id: id, user_id: targetUserId, name: name || 'API Key', prefix, scopes: normalizedScopes, rate_limit: validRateLimit, expires_at: expiresAt }
    });

    return {
      id,
      user_id: targetUserId,
      name: name || 'API Key',
      role: userRole || 'developer',
      prefix,
      key: rawKey, // Returned ONLY once here!
      scopes: normalizedScopes,
      rate_limit: validRateLimit,
      created_at: now,
      expires_at: expiresAt,
      status: 'active'
    };
  },

  authenticateApiKey(rawKey, clientIp = '127.0.0.1') {
    if (!rawKey || typeof rawKey !== 'string') {
      return null;
    }
    const cleanKey = rawKey.trim();
    const keyHash = crypto.createHash('sha256').update(cleanKey).digest('hex');

    const key = db.prepare('SELECT * FROM api_keys WHERE key_hash = ?').get(keyHash);
    if (!key) {
      return { error: 'Invalid API key', code: 'INVALID_API_KEY' };
    }

    if (key.status === 'revoked') {
      this.addAuditLog({
        actorId: key.user_id,
        actorName: 'API Client',
        actorRole: key.role || 'developer',
        action: 'api_key.revoked_used',
        targetType: 'api_key',
        targetId: key.id,
        details: `Attempted use of revoked API key ${key.prefix}`,
        ip: clientIp,
        metadata: { key_id: key.id, prefix: key.prefix }
      });
      return { error: 'API key has been revoked', code: 'API_KEY_REVOKED' };
    }

    if (key.expires_at && new Date(key.expires_at).getTime() <= Date.now()) {
      db.prepare("UPDATE api_keys SET status = 'expired' WHERE id = ?").run(key.id);
      this.addAuditLog({
        actorId: key.user_id,
        actorName: 'API Client',
        actorRole: key.role || 'developer',
        action: 'api_key.expired_used',
        targetType: 'api_key',
        targetId: key.id,
        details: `Attempted use of expired API key ${key.prefix}`,
        ip: clientIp,
        metadata: { key_id: key.id, prefix: key.prefix, expires_at: key.expires_at }
      });
      return { error: 'API key expired', code: 'API_KEY_EXPIRED' };
    }

    if (key.status !== 'active') {
      return { error: 'API key is inactive', code: 'API_KEY_INACTIVE' };
    }

    const user = db.prepare('SELECT id, username, name, role, plan FROM users WHERE id = ?').get(key.user_id);
    if (!user) {
      return { error: 'API key owner account not found or unavailable', code: 'ACCOUNT_UNAVAILABLE' };
    }

    const ban = this.checkBlacklist({ ip: clientIp, username: user.username, user: user.id });
    if (ban) {
      return { error: `Access blocked (${ban.type.toUpperCase()}). Reason: ${ban.reason}`, code: 'ACCOUNT_BANNED' };
    }

    const now = new Date().toISOString();
    try {
      db.prepare('UPDATE api_keys SET last_used_at = ?, last_used_ip = ? WHERE id = ?').run(now, clientIp, key.id);
    } catch (_) { /* non-blocking */ }

    return {
      user: {
        id: user.id,
        username: user.username,
        name: user.name || user.username,
        role: user.role,
        plan: user.plan
      },
      apiKey: {
        id: key.id,
        user_id: key.user_id,
        name: key.name,
        prefix: key.prefix,
        role: key.role,
        scopes: typeof key.scopes === 'string' ? JSON.parse(key.scopes || '[]') : (key.scopes || []),
        rate_limit: key.rate_limit || 60,
        created_at: key.created_at,
        expires_at: key.expires_at,
        last_used_at: now,
        status: key.status
      }
    };
  },

  revokeApiKey(id, userId = null, userRole = null, actorId = null, actorName = 'Developer', actorRole = 'developer', ip = '127.0.0.1', userAgent = null) {
    const key = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
    if (!key) throw new Error('API key not found');

    if (userId && userRole !== 'admin' && key.user_id !== userId) {
      throw new Error('You do not have permission to revoke this API key');
    }

    const now = new Date().toISOString();
    db.prepare("UPDATE api_keys SET status = 'revoked', revoked_at = ? WHERE id = ?").run(now, id);

    this.addAuditLog({
      actorId: actorId || userId,
      actorName,
      actorRole,
      action: 'api_key.revoked',
      targetType: 'api_key',
      targetId: id,
      details: `API key "${key.name}" (${key.prefix}) revoked`,
      ip,
      userAgent,
      metadata: { key_id: id, user_id: key.user_id, name: key.name, prefix: key.prefix }
    });

    return { success: true, id, status: 'revoked', revoked_at: now };
  },

  rotateApiKey(id, expiresInDays = null, userId = null, userRole = null, actorId = null, actorName = 'Developer', actorRole = 'developer', ip = '127.0.0.1', userAgent = null) {
    const key = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
    if (!key) throw new Error('API key not found');

    if (userId && userRole !== 'admin' && key.user_id !== userId) {
      throw new Error('You do not have permission to rotate this API key');
    }

    if (key.status === 'revoked') {
      throw new Error('Cannot rotate a revoked API key');
    }

    const newRawKey = 'uno_live_' + crypto.randomBytes(24).toString('hex');
    const newPrefix = newRawKey.slice(0, 13) + '...';
    const newKeyHash = crypto.createHash('sha256').update(newRawKey).digest('hex');
    const now = new Date().toISOString();
    const newExpiresAt = expiresInDays !== undefined && expiresInDays !== null
      ? (expiresInDays ? new Date(Date.now() + Number(expiresInDays) * 86400000).toISOString() : null)
      : key.expires_at;

    db.prepare(`
      UPDATE api_keys
      SET key_hash = ?, prefix = ?, created_at = ?, expires_at = ?, revoked_at = NULL, status = 'active'
      WHERE id = ?
    `).run(newKeyHash, newPrefix, now, newExpiresAt, id);

    this.addAuditLog({
      actorId: actorId || userId,
      actorName,
      actorRole,
      action: 'api_key.secret_rotated',
      targetType: 'api_key',
      targetId: id,
      details: `API key "${key.name}" rotated (new prefix: ${newPrefix})`,
      ip,
      userAgent,
      metadata: { key_id: id, user_id: key.user_id, name: key.name, new_prefix: newPrefix, expires_at: newExpiresAt }
    });

    return {
      id: key.id,
      user_id: key.user_id,
      name: key.name,
      prefix: newPrefix,
      key: newRawKey, // Returned ONLY once upon rotation!
      scopes: typeof key.scopes === 'string' ? JSON.parse(key.scopes || '[]') : (key.scopes || []),
      rate_limit: key.rate_limit || 60,
      created_at: now,
      expires_at: newExpiresAt,
      status: 'active'
    };
  },

  deleteApiKey(id, userId = null, userRole = null, actorId = null, actorName = 'Developer', actorRole = 'developer', ip = '127.0.0.1', userAgent = null) {
    const key = db.prepare('SELECT * FROM api_keys WHERE id = ?').get(id);
    if (!key) throw new Error('API key not found');

    if (userId && userRole !== 'admin' && key.user_id !== userId) {
      throw new Error('You do not have permission to delete this API key');
    }

    db.prepare('DELETE FROM api_keys WHERE id = ?').run(id);

    this.addAuditLog({
      actorId: actorId || userId,
      actorName,
      actorRole,
      action: 'api_key.deleted',
      targetType: 'api_key',
      targetId: id,
      details: `API key "${key.name}" (${key.prefix}) deleted`,
      ip,
      userAgent,
      metadata: { key_id: id, user_id: key.user_id, name: key.name, prefix: key.prefix }
    });

    return { success: true };
  },

  updateUserPassword(userId, newPassword, actorId = null, actorName = null, actorRole = null, ip = '127.0.0.1', userAgent = null) {
    if (!newPassword || newPassword.length < 6) {
      throw new Error('Password must be at least 6 characters');
    }
    const user = this.getUserById(userId);
    if (!user) throw new Error('User not found');

    const { hash, salt } = hashPassword(newPassword);
    const passEnc = encryptPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ?, salt = ?, password_enc = ? WHERE id = ?').run(hash, salt, passEnc, userId);

    const finalActorId = actorId || userId;
    const finalActorName = actorName || user.name;
    const finalActorRole = actorRole || user.role;

    this.addAuditLog({
      actorId: finalActorId,
      actorName: finalActorName,
      actorRole: finalActorRole,
      action: 'auth.password.changed',
      targetType: 'user',
      targetId: userId,
      details: `Changed password for user ${user.username}`,
      ip,
      userAgent,
      metadata: { username: user.username, target_user_id: userId }
    });

    return { success: true };
  },

  toggleUserMfa(userId, enabled, actorId = null, actorName = null, actorRole = null, ip = '127.0.0.1', userAgent = null) {
    const user = this.getUserById(userId);
    if (!user) throw new Error('User not found');

    const isEnabled = Boolean(enabled);
    const userCols = db.prepare("PRAGMA table_info(users)").all().map(c => c.name);
    if (!userCols.includes('mfa_enabled')) {
      db.exec("ALTER TABLE users ADD COLUMN mfa_enabled INTEGER DEFAULT 0;");
    }
    db.prepare('UPDATE users SET mfa_enabled = ? WHERE id = ?').run(isEnabled ? 1 : 0, userId);

    const finalActorId = actorId || userId;
    const finalActorName = actorName || user.name;
    const finalActorRole = actorRole || user.role;

    this.addAuditLog({
      actorId: finalActorId,
      actorName: finalActorName,
      actorRole: finalActorRole,
      action: isEnabled ? 'auth.mfa.enabled' : 'auth.mfa.disabled',
      targetType: 'user',
      targetId: userId,
      details: `Two-factor authentication (MFA) ${isEnabled ? 'enabled' : 'disabled'} for ${user.username}`,
      ip,
      userAgent,
      metadata: { username: user.username, mfa_enabled: isEnabled }
    });

    return { success: true, mfa_enabled: isEnabled };
  },

  getConfigSchema() {
    return CONFIG_SCHEMA;
  },

  getSettings(maskSecrets = false) {
    const rows = db.prepare('SELECT key, value FROM settings').all();
    const result = {};
    const secretKeys = new Set();
    if (maskSecrets && typeof CONFIG_SCHEMA === 'object') {
      for (const sec of Object.values(CONFIG_SCHEMA)) {
        if (Array.isArray(sec.items)) {
          for (const item of sec.items) {
            if (item.secret) secretKeys.add(item.key);
          }
        }
      }
    }
    rows.forEach(r => {
      let val = r.value;
      if (maskSecrets && secretKeys.has(r.key)) {
        val = '••••••••';
      } else {
        if (val === 'true') val = true;
        else if (val === 'false') val = false;
        else if (!isNaN(val) && val.trim() !== '') val = Number(val);
      }
      result[r.key] = val;
    });
    return result;
  },

  getConfigData() {
    const currentSettings = this.getSettings();
    const categorized = {};
    for (const [secKey, sec] of Object.entries(CONFIG_SCHEMA)) {
      categorized[secKey] = {
        title: sec.title,
        icon: sec.icon,
        description: sec.description,
        items: sec.items.map(item => ({
          ...item,
          value: currentSettings[item.key] !== undefined ? currentSettings[item.key] : item.default
        }))
      };
    }
    return {
      schema: CONFIG_SCHEMA,
      settings: currentSettings,
      categorized,
      envText: this.exportDotEnv()
    };
  },

  updateSettings(newSettings) {
    const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const [k, v] of Object.entries(newSettings)) {
      stmt.run(k, String(v));
    }
    return this.getSettings();
  },

  resetConfigToDefaults() {
    const stmt = db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)');
    for (const sec of Object.values(CONFIG_SCHEMA)) {
      for (const item of sec.items) {
        stmt.run(item.key, String(item.default));
      }
    }
    return this.getConfigData();
  },

  exportDotEnv() {
    const current = this.getSettings();
    let out = '# ==============================================================================\n';
    out += '# UnoAuth Enterprise Core Configuration (.env)\n';
    out += '# Synced from UnoAuth SQLite Database at ' + new Date().toISOString() + '\n';
    out += '# ==============================================================================\n\n';
    for (const [secKey, sec] of Object.entries(CONFIG_SCHEMA)) {
      out += `# ------------------------------------------------------------------------------\n`;
      out += `# ${sec.title} - ${sec.description}\n`;
      out += `# ------------------------------------------------------------------------------\n`;
      for (const item of sec.items) {
        const val = current[item.key] !== undefined ? current[item.key] : item.default;
        out += `# ${item.desc}\n`;
        out += `${item.key}=${val}\n\n`;
      }
    }
    return out;
  },

  getAllUsers() {
    return db.prepare(`
      SELECT u.id, u.name, u.username, u.role, u.plan, u.company, u.created_at, u.telegram_id, u.telegram_username, u.is_verified,
        (SELECT COUNT(*) FROM sessions s WHERE s.user_id = u.id AND s.expires_at > datetime('now')) as active_sessions_count
      FROM users u
      ORDER BY u.created_at DESC
    `).all().map(u => ({
      ...u,
      is_verified: u.is_verified === 1 ? 1 : 0
    }));
  },

  updateUserByAdmin(id, { name, role, plan, company, is_verified }) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) throw new Error('User not found');
    const newName = name !== undefined && name.trim() ? name.trim() : user.name;
    const newRole = role !== undefined ? role : user.role;
    const newPlan = plan !== undefined ? plan : user.plan;
    const newCompany = company !== undefined ? company : user.company;
    let newVerified = user.is_verified === 1 ? 1 : 0;
    if (is_verified !== undefined) {
      newVerified = (is_verified === 1 || is_verified === true || is_verified === '1' || is_verified === 'true') ? 1 : 0;
    }
    db.prepare(`
      UPDATE users SET name = ?, role = ?, plan = ?, company = ?, is_verified = ? WHERE id = ?
    `).run(newName, newRole, newPlan, newCompany, newVerified, id);
    const updated = db.prepare('SELECT id, name, username, role, plan, company, created_at, telegram_id, telegram_username, is_verified FROM users WHERE id = ?').get(id);
    return {
      ...updated,
      is_verified: updated.is_verified === 1 ? 1 : 0
    };
  },

  setUserVerified(id, isVerified) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) throw new Error('User not found');
    const val = (isVerified === 1 || isVerified === true || isVerified === '1' || isVerified === 'true') ? 1 : 0;
    db.prepare('UPDATE users SET is_verified = ? WHERE id = ?').run(val, id);
    const updated = db.prepare('SELECT id, name, username, role, plan, company, created_at, telegram_id, telegram_username, is_verified FROM users WHERE id = ?').get(id);
    return {
      ...updated,
      is_verified: updated.is_verified === 1 ? 1 : 0
    };
  },

  deleteUser(id) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    if (!user) throw new Error('User not found');
    const adminCount = db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get().c;
    if (user.role === 'admin' && adminCount <= 1) {
      throw new Error('Cannot delete the only system administrator');
    }
    db.prepare('DELETE FROM api_keys WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    db.prepare('DELETE FROM users WHERE id = ?').run(id);
    return { success: true };
  },

  getAllSessions() {
    return db.prepare(`
      SELECT s.id, s.token, s.user_id, s.created_at, s.expires_at, s.ip_address, s.user_agent, s.last_active_at,
             u.name as user_name, u.username as user_username, u.role as user_role
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      ORDER BY s.created_at DESC
    `).all();
  },

  getUserSessions(userId) {
    return db.prepare(`
      SELECT s.id, s.token, s.user_id, s.created_at, s.expires_at, s.ip_address, s.user_agent, s.last_active_at,
             u.name as user_name, u.username as user_username, u.role as user_role
      FROM sessions s
      JOIN users u ON s.user_id = u.id
      WHERE s.user_id = ?
      ORDER BY s.created_at DESC
    `).all(userId);
  },

  getUserActiveSessions(userId) {
    const now = new Date().toISOString();
    return db.prepare(`
      SELECT s.id, s.user_id, s.created_at, s.expires_at, s.ip_address, s.user_agent, s.last_active_at
      FROM sessions s
      WHERE s.user_id = ? AND s.expires_at > ?
      ORDER BY (CASE WHEN s.last_active_at IS NOT NULL AND s.last_active_at != '' THEN s.last_active_at ELSE s.created_at END) DESC
    `).all(userId, now);
  },

  getSessionById(sessionId) {
    if (!sessionId) return null;
    return db.prepare(`
      SELECT id, token, user_id, created_at, expires_at, ip_address, user_agent, last_active_at
      FROM sessions
      WHERE id = ?
    `).get(sessionId);
  },

  deleteUserSessionById(sessionId, userId) {
    if (!sessionId || !userId) return { success: false, notFound: true };
    const sess = db.prepare('SELECT id, token, user_id, ip_address, user_agent FROM sessions WHERE id = ?').get(sessionId);
    if (!sess) {
      return { success: false, notFound: true };
    }
    if (sess.user_id !== userId) {
      return { success: false, forbidden: true };
    }
    this.deleteSession(sess.token);
    return { success: true, session: sess };
  },

  deleteOtherUserSessions(userId, keepTokenOrId) {
    if (!userId) return { success: false, revokedCount: 0, revokedSessions: [] };
    const rows = db.prepare('SELECT id, token, user_id, ip_address, user_agent FROM sessions WHERE user_id = ?').all(userId);
    const toDelete = rows.filter(r => r.token !== keepTokenOrId && r.id !== keepTokenOrId);
    for (const r of toDelete) {
      this.deleteSession(r.token);
    }
    return {
      success: true,
      revokedCount: toDelete.length,
      revokedSessions: toDelete
    };
  },

  deleteUserSessions(userId) {
    const rows = db.prepare('SELECT token FROM sessions WHERE user_id = ?').all(userId);
    for (const r of rows) {
      this.deleteSession(r.token);
    }
    return { success: true, count: rows.length };
  },

  getUserLoginAudit(userId, limit = 20) {
    return db.prepare(`
      SELECT id, actor_name, action, details, ip, user_agent, timestamp
      FROM audit_logs
      WHERE (target_id = ? OR actor_id = ?) AND (action LIKE '%login%' OR action LIKE '%auth%' OR action LIKE '%session%' OR action LIKE '%magic%')
      ORDER BY timestamp DESC
      LIMIT ?
    `).all(userId, userId, limit);
  },

  getSystemDatabaseInfo() {
    const stats = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH) : { size: 0 };
    const walPath = `${DB_PATH}-wal`;
    const walStats = fs.existsSync(walPath) ? fs.statSync(walPath) : { size: 0 };
    const journalMode = db.prepare('PRAGMA journal_mode;').get();
    const integrity = db.prepare('PRAGMA integrity_check;').get();
    const pageCount = db.prepare('PRAGMA page_count;').get();
    const pageSize = db.prepare('PRAGMA page_size;').get();
    const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';").all();

    return {
      dbPath: DB_PATH,
      dbSizeBytes: stats.size,
      walSizeBytes: walStats.size,
      totalSizeBytes: stats.size + walStats.size,
      journalMode: journalMode ? Object.values(journalMode)[0] : 'WAL',
      integrity: integrity ? Object.values(integrity)[0] : 'ok',
      pageCount: pageCount ? Object.values(pageCount)[0] : 0,
      pageSize: pageSize ? Object.values(pageSize)[0] : 0,
      tablesCount: tables.length,
      tablesList: tables.map(t => t.name)
    };
  },

  vacuumDatabase() {
    const beforeSize = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
    db.exec('VACUUM;');
    const afterSize = fs.existsSync(DB_PATH) ? fs.statSync(DB_PATH).size : 0;
    return {
      success: true,
      beforeBytes: beforeSize,
      afterBytes: afterSize,
      reclaimedBytes: Math.max(0, beforeSize - afterSize)
    };
  },

  resetErrorTelemetry() {
    db.prepare("INSERT OR REPLACE INTO telemetry (metric_key, metric_value) VALUES ('errors', 0)").run();
    return { success: true };
  },

  checkBlacklist({ hwid, ip, username, user }) {
    if (hwid) {
      const b = db.prepare("SELECT * FROM blacklist WHERE type = 'hwid' AND value = ?").get(hwid.trim());
      if (b) return b;
    }
    if (ip) {
      const b = db.prepare("SELECT * FROM blacklist WHERE type = 'ip' AND value = ?").get(ip.trim());
      if (b) return b;
    }
    const userVal = username || user;
    if (userVal) {
      const b = db.prepare("SELECT * FROM blacklist WHERE type = 'user' AND value = ? COLLATE NOCASE").get(userVal.trim());
      if (b) return b;
    }
    return null;
  },

  getBlacklist() {
    return db.prepare('SELECT * FROM blacklist ORDER BY banned_at DESC').all();
  },

  addBan({ type, value, reason = 'License agreement violation', bannedBy = 'Admin' }) {
    if (!type || !value) throw new Error('Ban type and value (HWID/IP/Username) are required');
    const safeType = type.toLowerCase().trim();
    if (!['hwid', 'ip', 'user'].includes(safeType)) {
      throw new Error('Invalid ban type. Allowed: hwid, ip, user');
    }
    const safeVal = value.trim();
    const id = `ban-${crypto.randomBytes(4).toString('hex')}`;
    const bannedAt = new Date().toISOString();

    const existing = db.prepare('SELECT * FROM blacklist WHERE type = ? AND value = ?').get(safeType, safeVal);
    if (existing) {
      db.prepare('UPDATE blacklist SET reason = ?, banned_by = ?, banned_at = ? WHERE id = ?')
        .run(reason.trim(), bannedBy, bannedAt, existing.id);
      return db.prepare('SELECT * FROM blacklist WHERE id = ?').get(existing.id);
    }

    db.prepare(`
      INSERT INTO blacklist (id, type, value, reason, banned_by, banned_at)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, safeType, safeVal, reason.trim(), bannedBy, bannedAt);

    if (safeType === 'hwid') {
      db.prepare("UPDATE devices SET status = 'banned' WHERE hwid_hash = ?").run(safeVal);
    }

    this.addAuditLog({
      targetType: 'blacklist',
      targetId: id,
      action: 'blacklist.banned',
      actor: bannedBy,
      details: `Blacklisted [${safeType.toUpperCase()}]: ${safeVal}. Reason: ${reason.trim()}`
    });

    return db.prepare('SELECT * FROM blacklist WHERE id = ?').get(id);
  },

  removeBan(id) {
    const ban = db.prepare('SELECT * FROM blacklist WHERE id = ?').get(id);
    if (!ban) throw new Error('Blacklist entry not found');

    db.prepare('DELETE FROM blacklist WHERE id = ?').run(id);

    if (ban.type === 'hwid') {
      db.prepare("UPDATE devices SET status = 'active' WHERE hwid_hash = ? AND status = 'banned'").run(ban.value);
    }

    this.addAuditLog({
      targetType: 'blacklist',
      targetId: id,
      action: 'blacklist.unbanned',
      actor: 'Admin',
      details: `Removed from blacklist [${ban.type.toUpperCase()}]: ${ban.value}`
    });

    return { success: true, removed: ban };
  },

  assignAppReseller({ appId, username, assignedBy = 'Admin', notes = '', userId = null, role = null }) {
    if (!appId || !username) throw new Error('Application ID and username are required');
    const cleanUsername = username.trim().toLowerCase();

    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or no permission to assign resellers');

    let user = db.prepare('SELECT * FROM users WHERE username = ? COLLATE NOCASE').get(cleanUsername);
    if (!user) {
      const defaultPass = 'Reseller2026!';
      user = this.createUser({
        name: cleanUsername,
        username: cleanUsername,
        password: defaultPass,
        company: 'Partner Reseller Network',
        plan: 'Reseller Partner (Free)'
      });
      db.prepare("UPDATE users SET role = 'reseller' WHERE id = ?").run(user.id);
      user.role = 'reseller';
    }
    // Note: If user already exists (e.g. as developer or admin), preserve their existing role and plan!

    const existing = db.prepare('SELECT * FROM app_resellers WHERE app_id = ? AND user_id = ?').get(appId, user.id);
    if (existing) {
      return { success: true, alreadyAssigned: true, user, resellerId: existing.id };
    }

    const id = `res-${crypto.randomBytes(4).toString('hex')}`;
    const assignedAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO app_resellers (id, app_id, user_id, assigned_at, assigned_by, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(id, appId, user.id, assignedAt, assignedBy, notes || '');

    this.addAuditLog({
      targetType: 'reseller',
      targetId: user.id,
      action: 'reseller.assigned',
      actor: assignedBy,
      details: `User ${user.username} assigned as reseller for "${app.name}"`
    });

    return {
      success: true,
      resellerId: id,
      user: {
        id: user.id,
        name: user.name,
        username: user.username,
        role: user.role,
        plan: user.plan
      },
      app: {
        id: app.id,
        name: app.name
      }
    };
  },

  removeAppReseller({ appId, userId, actorUserId = null, actorRole = null }) {
    if (actorUserId && actorRole !== 'admin') {
      const app = this.getApplicationById(appId, actorUserId, actorRole);
      if (!app) throw new Error('Application not found or no permission to manage resellers');
    }

    const rec = db.prepare('SELECT * FROM app_resellers WHERE app_id = ? AND user_id = ?').get(appId, userId);
    if (!rec) throw new Error('Reseller link not found');

    db.prepare('DELETE FROM app_resellers WHERE app_id = ? AND user_id = ?').run(appId, userId);

    this.addAuditLog({
      targetType: 'reseller',
      targetId: userId,
      action: 'reseller.removed',
      actor: 'Owner',
      details: `User ${userId} removed from resellers of ${appId}`
    });

    return { success: true };
  },

  getAppResellers(appId) {
    return db.prepare(`
      SELECT r.id, r.app_id, r.user_id, r.assigned_at, r.assigned_by, r.notes,
             u.name as user_name, u.username as user_username, u.role as user_role, u.plan as user_plan,
             (SELECT COUNT(*) FROM licenses l WHERE l.app_id = r.app_id) as total_app_licenses
      FROM app_resellers r
      JOIN users u ON r.user_id = u.id
      WHERE r.app_id = ?
      ORDER BY r.assigned_at DESC
    `).all(appId);
  },

  getUserAccessibleApps(userId, role, search = '') {
    if (role === 'admin') {
      return this.getApplications(search);
    }
    if (role === 'reseller') {
      let qSql = '';
      let params = [userId];
      if (search) {
        const q = `%${search.toLowerCase()}%`;
        qSql = ' AND (lower(a.name) LIKE ? OR lower(a.platform) LIKE ?)';
        params.push(q, q);
      }
      return db.prepare(`
        SELECT a.*
        FROM applications a
        JOIN app_resellers ar ON ar.app_id = a.id
        WHERE ar.user_id = ? ${qSql}
        ORDER BY a.created_at DESC
      `).all(...params);
    }
    return this.getApplications(search, userId);
  },

  getUserLicensesCount(userId, role) {
    if (role === 'admin') {
      return db.prepare('SELECT COUNT(*) as c FROM licenses').get().c;
    }
    if (role === 'reseller') {
      return db.prepare(`
        SELECT COUNT(*) as c FROM licenses l
        JOIN app_resellers ar ON l.app_id = ar.app_id
        WHERE ar.user_id = ?
      `).get(userId).c;
    }
    return db.prepare(`
      SELECT COUNT(*) as c FROM licenses l
      JOIN applications a ON l.app_id = a.id
      WHERE a.owner_id = ?
    `).get(userId).c;
  },

  ensureDefaultPaymentMethods(force = false) {
    try {
      const seeded = db.prepare("SELECT value FROM settings WHERE key = 'payment_methods_seeded'").get();
      if (seeded && !force) {
        return; 
      }

      const count = db.prepare('SELECT COUNT(*) as cnt FROM payment_methods').get().cnt;
      if (count > 0 && !force) {
        db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('payment_methods_seeded', '1')").run();
        return;
      }

      if (count === 0 || force) {
        if (force) {
          db.exec('DELETE FROM payment_methods;');
        }
        const insertStmt = db.prepare(`
          INSERT INTO payment_methods (id, key, title, currency, badge, badge_span, icon_html, requisite, description, is_active, sort_order, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
        `);
        const now = new Date().toISOString();
        const defaultList = [
  {
    "order": 1,
    "key": "sbp",
    "title": "СБП (Система быстрых платежей)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5 font-bold tracking-tight text-xs text-white\">\n                <svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" fill=\"none\">\n                  <path d=\"M12 2L2 19h20L12 2z\" fill=\"#f39c12\"/>\n                  <path d=\"M12 7L6 17h12L12 7z\" fill=\"#ff3366\"/>\n                  <path d=\"M12 11l-3 5h6l-3-5z\" fill=\"#00d2d3\"/>\n                </svg>\n                <span class=\"text-base font-black tracking-tighter lowercase\">сбп</span>\n              </div>",
    "requisite": "+7 (999) 000-20-26 (СБП: Т-Банк, Сбербанк)"
  },
  {
    "order": 2,
    "key": "mir",
    "title": "Банковские карты МИР",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<div class=\"text-base font-black tracking-widest text-white flex items-center\">\n                <span>МИ</span><span class=\"text-[#2ecc71]\">Р</span>\n              </div>",
    "requisite": "2200 7001 8492 0194 (МИР Сбербанк)"
  },
  {
    "order": 3,
    "key": "sberpay",
    "title": "SberPay (Сбер Пэй)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#143d26] text-[#2ecc71] border border-green-500/20\">SberPay</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5 font-bold tracking-tight text-xs text-white\"><span class=\"w-4 h-4 rounded-full bg-[#21a038] flex items-center justify-center text-[10px] text-white font-bold\">S</span><span class=\"text-sm font-bold text-white\">SberPay</span></div>",
    "requisite": "Оплата через SberPay / СберБанк Онлайн"
  },
  {
    "order": 4,
    "key": "visa_rub",
    "title": "Карты Visa (RUB)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<span class=\"text-base font-black italic tracking-tighter text-white\">VISA</span>",
    "requisite": "4276 3800 1948 2058 (Visa Т-Банк)"
  },
  {
    "order": 4,
    "key": "mastercard",
    "title": "Mastercard (RUB)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <div class=\"flex -space-x-1\">\n                  <div class=\"w-4 h-4 rounded-full bg-[#eb001b]\"></div>\n                  <div class=\"w-4 h-4 rounded-full bg-[#f79e1b]/90\"></div>\n                </div>\n                <span class=\"text-xs font-semibold text-white/90\">mastercard</span>\n              </div>",
    "requisite": "5214 8400 9182 4401 (Mastercard)"
  },
  {
    "order": 5,
    "key": "cryptobot",
    "title": "Crypto Bot (@CryptoBot)",
    "currency": "USDT",
    "badge": "USDT",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#133827] text-[#2ecc71] border border-green-500/20\">USDT</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <div class=\"w-4 h-4 rounded-full bg-[#2ea5ff] flex items-center justify-center text-[10px] text-white\"><i class=\"bi bi-send-fill text-[9px]\"></i></div>\n                <span class=\"text-sm font-semibold text-white\">Crypto Bot</span>\n              </div>",
    "requisite": "t.me/CryptoBot?start=pay_unoauth"
  },
  {
    "order": 6,
    "key": "visa_kzt",
    "title": "Карты Казахстана (Kaspi KZT)",
    "currency": "KZT",
    "badge": "KZT",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#3d3416] text-[#f1c40f] border border-yellow-500/20\">KZT</span>",
    "iconHtml": "<div class=\"flex items-center gap-1\">\n                <span class=\"text-base font-black italic tracking-tighter text-white\">VISA</span>\n                <div class=\"flex -space-x-0.5\">\n                  <div class=\"w-2.5 h-2.5 rounded-full bg-[#eb001b]\"></div>\n                  <div class=\"w-2.5 h-2.5 rounded-full bg-[#f79e1b]/90\"></div>\n                </div>\n              </div>",
    "requisite": "4400 4301 9823 4810 (Kaspi Gold KZT)"
  },
  {
    "order": 7,
    "key": "visa_uah",
    "title": "Карты Украины (Гривна UAH)",
    "currency": "UAH",
    "badge": "UAH",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#103544] text-[#00d2d3] border border-cyan-500/20\">UAH</span>",
    "iconHtml": "<div class=\"flex items-center gap-1\">\n                <span class=\"text-base font-black italic tracking-tighter text-white\">VISA</span>\n                <div class=\"flex -space-x-0.5\">\n                  <div class=\"w-2.5 h-2.5 rounded-full bg-[#eb001b]\"></div>\n                  <div class=\"w-2.5 h-2.5 rounded-full bg-[#f79e1b]/90\"></div>\n                </div>\n              </div>",
    "requisite": "5168 7572 0019 3847 (Monobank UAH)"
  },
  {
    "order": 8,
    "key": "visa_usd",
    "title": "Международные карты (USD)",
    "currency": "USD",
    "badge": "USD",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#143d22] text-[#2ecc71] border border-green-500/20\">USD</span>",
    "iconHtml": "<div class=\"flex items-center gap-1\">\n                <span class=\"text-base font-black italic tracking-tighter text-white\">VISA</span>\n                <div class=\"flex -space-x-0.5\">\n                  <div class=\"w-2.5 h-2.5 rounded-full bg-[#eb001b]\"></div>\n                  <div class=\"w-2.5 h-2.5 rounded-full bg-[#f79e1b]/90\"></div>\n                </div>\n              </div>",
    "requisite": "4111 2222 3333 4444 (USD Worldwide)"
  },
  {
    "order": 9,
    "key": "paypal",
    "title": "PayPal Express (USD)",
    "currency": "USD",
    "badge": "USD",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#143d22] text-[#2ecc71] border border-green-500/20\">USD</span>",
    "iconHtml": "<span class=\"text-sm font-black italic text-[#0079c1] tracking-tight\">Pay<span class=\"text-[#00457c]\">Pal</span></span>",
    "requisite": "billing@unoauth.io (PayPal Express)"
  },
  {
    "order": 10,
    "key": "yoomoney",
    "title": "ЮMoney (Кошелек)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <span class=\"w-4.5 h-4.5 rounded-full bg-[#8a3ffc] flex items-center justify-center text-[10px] font-bold text-white\">Ю</span>\n                <span class=\"text-sm font-bold text-white\">money</span>\n              </div>",
    "requisite": "4100 1178 9420 1849 (ЮMoney)"
  },
  {
    "order": 11,
    "key": "onlinebank",
    "title": "Онлайн-Банк (Сбер, Т-Банк, ВТБ)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<div class=\"flex items-center gap-1\">\n                <i class=\"bi bi-bank2 text-xs text-[#2ea5ff]\"></i>\n                <span class=\"text-[10px] font-bold uppercase text-white tracking-tight\">ОНЛАЙН - БАНК</span>\n              </div>",
    "requisite": "По реквизитам счета / СБП +7 (999) 000-20-26"
  },
  {
    "order": 12,
    "key": "fkwallet_rub",
    "title": "FK Wallet (RUB)",
    "currency": "RUB",
    "badge": "RUB",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20\">RUB</span>",
    "iconHtml": "<div class=\"flex items-center gap-1 font-bold tracking-tighter\">\n                <span class=\"text-[#0090ff] font-black text-base\">FK</span>\n                <span class=\"text-white text-xs\">WALLET</span>\n              </div>",
    "requisite": "F100948201 (FKWallet RUB)"
  },
  {
    "order": 13,
    "key": "fkwallet_usd",
    "title": "FK Wallet (USD)",
    "currency": "USD",
    "badge": "USD",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#143d22] text-[#2ecc71] border border-green-500/20\">USD</span>",
    "iconHtml": "<div class=\"flex items-center gap-1 font-bold tracking-tighter\">\n                <span class=\"text-[#0090ff] font-black text-base\">FK</span>\n                <span class=\"text-white text-xs\">WALLET</span>\n              </div>",
    "requisite": "F200849102 (FKWallet USD)"
  },
  {
    "order": 14,
    "key": "btc",
    "title": "Bitcoin (BTC)",
    "currency": "BTC",
    "badge": "BTC",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#3d2812] text-[#f39c12] border border-yellow-600/20\">BTC</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <div class=\"w-4.5 h-4.5 rounded-full bg-[#f7931a] flex items-center justify-center text-[10px] font-bold text-white\">₿</div>\n                <span class=\"text-sm font-semibold text-white\">bitcoin</span>\n              </div>",
    "requisite": "bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq"
  },
  {
    "order": 15,
    "key": "ltc",
    "title": "Litecoin (LTC)",
    "currency": "LTC",
    "badge": "LTC",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#1c2a44] text-[#70a1ff] border border-blue-400/20\">LTC</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <div class=\"w-4.5 h-4.5 rounded-full bg-[#345d9d] flex items-center justify-center text-[10px] font-bold text-white\">Ł</div>\n                <span class=\"text-sm font-semibold text-white\">litecoin</span>\n              </div>",
    "requisite": "ltc1q4m9v39506w74vuxm8z2k2e389qf7j9z0q4m9v3"
  },
  {
    "order": 16,
    "key": "eth",
    "title": "Ethereum (ETH)",
    "currency": "ETH",
    "badge": "ETH",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#3a1c32] text-[#ff6b81] border border-pink-500/20\">ETH</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <svg class=\"w-4 h-4 text-[#627eea]\" viewBox=\"0 0 24 24\" fill=\"currentColor\">\n                  <polygon points=\"12,1.5 4,14 12,18 20,14\"/>\n                  <polygon points=\"12,19.5 4,15.5 12,22.5 20,15.5\"/>\n                </svg>\n                <span class=\"text-sm font-semibold text-white\">ethereum</span>\n              </div>",
    "requisite": "0x71C83f71d50c1840C132aA51B69B9D8B21e3f8E4"
  },
  {
    "order": 17,
    "key": "usdt_erc20",
    "title": "Tether USDT (ERC20)",
    "currency": "USDT",
    "badge": "USDT",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#133827] text-[#2ecc71] border border-green-500/20\">USDT</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <div class=\"w-4.5 h-4.5 rounded-full bg-[#26a17b] flex items-center justify-center text-[9px] font-bold text-white\">₮</div>\n                <span class=\"text-sm font-bold text-white\">ERC20</span>\n              </div>",
    "requisite": "0x71C83f71d50c1840C132aA51B69B9D8B21e3f8E4 (USDT ERC20)"
  },
  {
    "order": 18,
    "key": "usdt_trc20",
    "title": "Tether USDT (TRC20)",
    "currency": "USDT",
    "badge": "USDT",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#3a1515] text-[#ff4757] border border-red-500/20\">USDT</span>",
    "iconHtml": "<div class=\"flex items-center gap-1.5\">\n                <div class=\"w-4.5 h-4.5 rounded-full bg-[#ff4757] flex items-center justify-center text-[9px] font-bold text-white\">₮</div>\n                <span class=\"text-sm font-bold text-white\">TRC20</span>\n              </div>",
    "requisite": "TXYZopQRstUVwxyZ1234567890UnoAuthTrc (USDT TRC20)"
  },
  {
    "order": 19,
    "key": "bch",
    "title": "Bitcoin Cash (BCH)",
    "currency": "BCH",
    "badge": "BCH",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#1c3822] text-[#7bed9f] border border-green-400/20\">BCH</span>",
    "iconHtml": "<span class=\"text-sm font-bold text-white\">BCH</span>",
    "requisite": "qpm2qsznhks23z7629mms6s4cwef74vcwvy22gdx6a"
  },
  {
    "order": 20,
    "key": "dash",
    "title": "DASH",
    "currency": "DASH",
    "badge": "DASH",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#152e47] text-[#1e90ff] border border-blue-500/20\">DASH</span>",
    "iconHtml": "<span class=\"text-sm font-bold text-white\">DASH</span>",
    "requisite": "Xg9rG2m41m6s8189vms194mx83mzaq19"
  },
  {
    "order": 21,
    "key": "doge",
    "title": "Dogecoin (DOGE)",
    "currency": "DOGE",
    "badge": "DOGE",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#3d3714] text-[#eccc68] border border-yellow-400/20\">DOGE</span>",
    "iconHtml": "<span class=\"text-sm font-bold text-white\">Ð DOGE</span>",
    "requisite": "D659bmsq194mx83mzaq19vms8189vms194"
  },
  {
    "order": 22,
    "key": "ton",
    "title": "Toncoin (TON)",
    "currency": "TON",
    "badge": "TON",
    "badgeSpan": "<span class=\"absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#142a42] text-[#00a8ff] border border-blue-400/20\">TON</span>",
    "iconHtml": "<span class=\"text-sm font-bold text-[#0098ea] flex items-center gap-1.5\"><i class=\"bi bi-gem\"></i> TON</span>",
    "requisite": "EQCD39VS5jcptHL8vMjEXrzGaRcCVYto7HUn4bpAOg8xqB2N"
  }
];
        for (const item of defaultList) {
          const id = 'pm_' + item.key;
          insertStmt.run(
            id,
            item.key,
            item.title,
            item.currency || 'RUB',
            item.badge || 'RUB',
            item.badgeSpan || '',
            item.iconHtml || '',
            item.requisite || '',
            item.title,
            item.order || 0,
            now,
            now
          );
        }
        db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('payment_methods_seeded', '1')").run();
        console.log(`[DB] Initialized ${defaultList.length} default payment methods in SQLite.`);
      }
    } catch (err) {
      console.error('[DB] Failed to ensure default payment methods:', err);
    }
  },

  getPaymentMethods(onlyActive = false) {
    this.ensureDefaultPaymentMethods();
    if (onlyActive) {
      return db.prepare(`
        SELECT * FROM payment_methods
        WHERE is_active = 1
        ORDER BY sort_order ASC, created_at ASC
      `).all();
    }
    return db.prepare(`
      SELECT * FROM payment_methods
      ORDER BY sort_order ASC, created_at ASC
    `).all();
  },

  getPaymentMethodById(idOrKey) {
    this.ensureDefaultPaymentMethods();
    return db.prepare(`
      SELECT * FROM payment_methods
      WHERE id = ? OR key = ?
    `).get(idOrKey, idOrKey);
  },

  createPaymentMethod({ key, title, currency = 'RUB', badge = 'RUB', badgeSpan = '', iconHtml = '', requisite = '', description = '', isActive = 1, sortOrder = 0 }) {
    this.ensureDefaultPaymentMethods();
    const cleanKey = (key || 'custom_' + Date.now()).toLowerCase().replace(/[^a-z0-9_]/g, '_');

    const existing = db.prepare('SELECT id FROM payment_methods WHERE key = ?').get(cleanKey);
    if (existing) {
      throw new Error(`Payment method "${cleanKey}" already exists`);
    }

    const id = 'pm_' + crypto.randomBytes(6).toString('hex');
    const now = new Date().toISOString();

    let finalBadgeSpan = badgeSpan;
    if (!finalBadgeSpan && badge) {
      finalBadgeSpan = `<span class="absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20">${badge}</span>`;
    }

    let finalIconHtml = iconHtml;
    if (!finalIconHtml) {
      finalIconHtml = `<div class="flex items-center gap-1.5 font-bold text-sm text-white"><i class="bi bi-credit-card-2-front"></i><span>${title}</span></div>`;
    }

    let finalOrder = sortOrder;
    if (finalOrder === undefined || finalOrder === null || finalOrder === 0) {
      const maxOrder = db.prepare('SELECT MAX(sort_order) as max_ord FROM payment_methods').get();
      finalOrder = (maxOrder && maxOrder.max_ord !== null) ? maxOrder.max_ord + 1 : 1;
    }

    db.prepare(`
      INSERT INTO payment_methods (id, key, title, currency, badge, badge_span, icon_html, requisite, description, is_active, sort_order, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      cleanKey,
      title,
      currency.toUpperCase(),
      badge.toUpperCase(),
      finalBadgeSpan,
      finalIconHtml,
      requisite,
      description || title,
      isActive ? 1 : 0,
      finalOrder,
      now,
      now
    );

    return this.getPaymentMethodById(id);
  },

  updatePaymentMethod(id, fields = {}) {
    this.ensureDefaultPaymentMethods();
    const current = this.getPaymentMethodById(id);
    if (!current) {
      throw new Error('Payment method not found');
    }

    const now = new Date().toISOString();
    const title = fields.title !== undefined ? fields.title : current.title;
    const currency = fields.currency !== undefined ? fields.currency.toUpperCase() : current.currency;
    const badge = fields.badge !== undefined ? fields.badge.toUpperCase() : current.badge;
    let badgeSpan = fields.badgeSpan !== undefined ? fields.badgeSpan : current.badge_span;
    if (fields.badge && (!badgeSpan || fields.badge !== current.badge)) {
      badgeSpan = `<span class="absolute top-1.5 right-2 px-1.5 py-0.5 rounded text-[9px] font-bold font-mono uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20">${badge}</span>`;
    }
    const iconHtml = fields.iconHtml !== undefined ? fields.iconHtml : current.icon_html;
    const requisite = fields.requisite !== undefined ? fields.requisite : current.requisite;
    const description = fields.description !== undefined ? fields.description : current.description;
    const isActive = fields.isActive !== undefined ? (fields.isActive ? 1 : 0) : current.is_active;
    const sortOrder = fields.sortOrder !== undefined ? parseInt(fields.sortOrder, 10) : current.sort_order;

    db.prepare(`
      UPDATE payment_methods
      SET title = ?, currency = ?, badge = ?, badge_span = ?, icon_html = ?, requisite = ?, description = ?, is_active = ?, sort_order = ?, updated_at = ?
      WHERE id = ?
    `).run(title, currency, badge, badgeSpan, iconHtml, requisite, description, isActive, sortOrder, now, current.id);

    return this.getPaymentMethodById(current.id);
  },

  togglePaymentMethod(id) {
    this.ensureDefaultPaymentMethods();
    const current = this.getPaymentMethodById(id);
    if (!current) {
      throw new Error('Payment method not found');
    }
    const newStatus = current.is_active === 1 ? 0 : 1;
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE payment_methods
      SET is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(newStatus, now, current.id);

    return this.getPaymentMethodById(current.id);
  },

  deletePaymentMethod(id) {
    const current = this.getPaymentMethodById(id);
    if (!current) {
      throw new Error('Payment method not found');
    }
    db.prepare('DELETE FROM payment_methods WHERE id = ?').run(current.id);
    return { success: true, id: current.id, key: current.key, title: current.title };
  },

  resetPaymentMethodsToDefault() {
    this.ensureDefaultPaymentMethods(true);
    return this.getPaymentMethods();
  },

  ensureDefaultPricing(force = false) {
    const seeded = db.prepare("SELECT value FROM settings WHERE key = 'pricing_seeded'").get();
    if (seeded && seeded.value === '1' && !force) return;

    const count = db.prepare('SELECT COUNT(*) as cnt FROM pricing_plans').get().cnt;
    if (count === 0 || force) {
      if (force) {
        db.prepare('DELETE FROM pricing_plans').run();
      }
      const now = new Date().toISOString();
      const insert = db.prepare(`
        INSERT OR REPLACE INTO pricing_plans 
        (id, name, tagline, description, badge, price_30, price_90, price_lifetime, price_monthly, price_yearly, is_active, sort_order, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
      `);

      insert.run('starter', 'Starter Core', 'Basic anti-crack & anti-piracy protection', 'For indie developers', '', 790, 2130, 4990, 990, 790, 1, now);
      insert.run('pro', 'Developer Pro', 'Full protection suite and unlimited scale', 'For commercial software', 'Recommended', 1990, 4990, 11990, 2490, 1990, 2, now);
      insert.run('enterprise', 'Enterprise Studio', 'Dedicated infrastructure and custom protectors', 'For Studios & Enterprise', '', 6390, 16990, 39990, 7990, 6390, 3, now);

      db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES ('pricing_seeded', '1')").run();
      console.log('[SQLite] Seeded 3 default pricing plans.');
    }

    const promoCount = db.prepare('SELECT COUNT(*) as cnt FROM promotions').get().cnt;
    if (promoCount === 0 || force) {
      const now = new Date().toISOString();
      db.prepare(`
        INSERT OR REPLACE INTO promotions (id, is_active, title, discount_percent, banner_enabled, banner_text, badge_text, expires_at, updated_at)
        VALUES ('global_sale', 0, 'LarpAuth Seasonal Sale', 20, 0, 'Special offer: 20% off all licenses!', 'SALE -20%', NULL, ?)
      `).run(now);
      console.log('[SQLite] Seeded default promotion settings.');
    }

    const promoCodesCount = db.prepare('SELECT COUNT(*) as cnt FROM promocodes').get().cnt;
    if (promoCodesCount === 0 || force) {
      const now = new Date().toISOString();
      const insCode = db.prepare(`
        INSERT OR IGNORE INTO promocodes (id, code, discount_type, discount_value, max_uses, used_count, min_order_amount, is_active, created_at, description)
        VALUES (?, ?, ?, ?, ?, 0, 0, 1, ?, ?)
      `);
      insCode.run('promo_uno2026', 'UNO2026', 'percent', 15, 0, now, 'Official community promo code (-15%)');
      insCode.run('promo_dev15', 'DEV15', 'percent', 15, 100, now, '15% developer discount');
      insCode.run('promo_start', 'START', 'percent', 20, 50, now, '20% welcome discount');
      insCode.run('promo_promo', 'PROMO', 'percent', 10, 0, now, '10% base discount');
      console.log('[SQLite] Seeded default promocodes.');
    }
  },

  getPricingPlans() {
    this.ensureDefaultPricing();
    return db.prepare('SELECT * FROM pricing_plans ORDER BY sort_order ASC').all();
  },

  getPricingPlanById(id) {
    this.ensureDefaultPricing();
    return db.prepare('SELECT * FROM pricing_plans WHERE id = ?').get(id);
  },

  updatePricingPlan(id, data) {
    this.ensureDefaultPricing();
    const current = this.getPricingPlanById(id);
    if (!current) throw new Error('Plan not found: ' + id);

    const name = data.name !== undefined ? String(data.name).trim() : current.name;
    const tagline = data.tagline !== undefined ? String(data.tagline).trim() : current.tagline;
    const description = data.description !== undefined ? String(data.description).trim() : current.description;
    const badge = data.badge !== undefined ? String(data.badge).trim() : current.badge;
    const price30 = data.price_30 !== undefined ? Math.max(0, parseInt(data.price_30, 10) || 0) : current.price_30;
    const price90 = data.price_90 !== undefined ? Math.max(0, parseInt(data.price_90, 10) || 0) : current.price_90;
    const priceLifetime = data.price_lifetime !== undefined ? Math.max(0, parseInt(data.price_lifetime, 10) || 0) : current.price_lifetime;
    const priceMonthly = data.price_monthly !== undefined ? Math.max(0, parseInt(data.price_monthly, 10) || 0) : current.price_monthly;
    const priceYearly = data.price_yearly !== undefined ? Math.max(0, parseInt(data.price_yearly, 10) || 0) : current.price_yearly;
    const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : current.is_active;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE pricing_plans
      SET name = ?, tagline = ?, description = ?, badge = ?,
          price_30 = ?, price_90 = ?, price_lifetime = ?,
          price_monthly = ?, price_yearly = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(name, tagline, description, badge, price30, price90, priceLifetime, priceMonthly, priceYearly, isActive, now, id);

    return this.getPricingPlanById(id);
  },

  resetPricingPlans() {
    this.ensureDefaultPricing(true);
    return this.getPricingPlans();
  },

  getPromotion() {
    this.ensureDefaultPricing();
    let promo = db.prepare("SELECT * FROM promotions WHERE id = 'global_sale'").get();
    if (!promo) {
      this.ensureDefaultPricing(true);
      promo = db.prepare("SELECT * FROM promotions WHERE id = 'global_sale'").get();
    }
    return promo;
  },

  updatePromotion(data) {
    this.ensureDefaultPricing();
    const current = this.getPromotion();
    const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : current.is_active;
    const title = data.title !== undefined ? String(data.title).trim() : current.title;
    const discountPercent = data.discount_percent !== undefined ? Math.min(99, Math.max(0, parseInt(data.discount_percent, 10) || 0)) : current.discount_percent;
    const bannerEnabled = data.banner_enabled !== undefined ? (data.banner_enabled ? 1 : 0) : current.banner_enabled;
    const bannerText = data.banner_text !== undefined ? String(data.banner_text).trim() : current.banner_text;
    const badgeText = data.badge_text !== undefined ? String(data.badge_text).trim() : current.badge_text;
    const expiresAt = data.expires_at !== undefined ? (data.expires_at ? String(data.expires_at).trim() : null) : current.expires_at;
    const now = new Date().toISOString();

    db.prepare(`
      UPDATE promotions
      SET is_active = ?, title = ?, discount_percent = ?, banner_enabled = ?,
          banner_text = ?, badge_text = ?, expires_at = ?, updated_at = ?
      WHERE id = 'global_sale'
    `).run(isActive, title, discountPercent, bannerEnabled, bannerText, badgeText, expiresAt, now);

    return this.getPromotion();
  },

  getPromocodes() {
    this.ensureDefaultPricing();
    return db.prepare('SELECT * FROM promocodes ORDER BY created_at DESC').all();
  },

  getPromocodeById(id) {
    return db.prepare('SELECT * FROM promocodes WHERE id = ?').get(id);
  },

  getPromocodeByCode(code) {
    if (!code) return null;
    return db.prepare('SELECT * FROM promocodes WHERE code = ? COLLATE NOCASE').get(String(code).trim());
  },

  createPromocode(data) {
    if (!data.code || !data.code.trim()) {
      throw new Error('Promo code is required');
    }
    const cleanCode = data.code.trim().toUpperCase();
    const existing = this.getPromocodeByCode(cleanCode);
    if (existing) {
      throw new Error('Promo code already exists');
    }

    const id = 'promo_' + crypto.randomBytes(6).toString('hex');
    const discountType = data.discount_type === 'fixed' ? 'fixed' : 'percent';
    const discountVal = Math.max(0.1, parseFloat(data.discount_value) || 0);
    const maxUses = Math.max(0, parseInt(data.max_uses, 10) || 0);
    const minAmount = Math.max(0, parseInt(data.min_order_amount, 10) || 0);
    const expiresAt = data.expires_at ? String(data.expires_at).trim() : null;
    const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1;
    const desc = data.description ? String(data.description).trim() : '';
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO promocodes
      (id, code, discount_type, discount_value, max_uses, used_count, min_order_amount, expires_at, is_active, created_at, description)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?)
    `).run(id, cleanCode, discountType, discountVal, maxUses, minAmount, expiresAt, isActive, now, desc);

    return this.getPromocodeById(id);
  },

  updatePromocode(id, data) {
    const current = this.getPromocodeById(id);
    if (!current) throw new Error('Promo code not found');

    let cleanCode = current.code;
    if (data.code && data.code.trim().toUpperCase() !== current.code) {
      cleanCode = data.code.trim().toUpperCase();
      const existing = this.getPromocodeByCode(cleanCode);
      if (existing && existing.id !== id) {
        throw new Error('Promo code already exists');
      }
    }

    const discountType = data.discount_type !== undefined ? (data.discount_type === 'fixed' ? 'fixed' : 'percent') : current.discount_type;
    const discountVal = data.discount_value !== undefined ? Math.max(0.1, parseFloat(data.discount_value) || 0) : current.discount_value;
    const maxUses = data.max_uses !== undefined ? Math.max(0, parseInt(data.max_uses, 10) || 0) : current.max_uses;
    const minAmount = data.min_order_amount !== undefined ? Math.max(0, parseInt(data.min_order_amount, 10) || 0) : current.min_order_amount;
    const expiresAt = data.expires_at !== undefined ? (data.expires_at ? String(data.expires_at).trim() : null) : current.expires_at;
    const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : current.is_active;
    const desc = data.description !== undefined ? String(data.description).trim() : current.description;

    db.prepare(`
      UPDATE promocodes
      SET code = ?, discount_type = ?, discount_value = ?, max_uses = ?, min_order_amount = ?,
          expires_at = ?, is_active = ?, description = ?
      WHERE id = ?
    `).run(cleanCode, discountType, discountVal, maxUses, minAmount, expiresAt, isActive, desc, id);

    return this.getPromocodeById(id);
  },

  togglePromocode(id) {
    const current = this.getPromocodeById(id);
    if (!current) throw new Error('Promo code not found');
    const newStatus = current.is_active === 1 ? 0 : 1;
    db.prepare('UPDATE promocodes SET is_active = ? WHERE id = ?').run(newStatus, id);
    return this.getPromocodeById(id);
  },

  deletePromocode(id) {
    const current = this.getPromocodeById(id);
    if (!current) throw new Error('Promo code not found');
    db.prepare('DELETE FROM promocodes WHERE id = ?').run(id);
    return { success: true, id, code: current.code };
  },

  validatePromocode(code, basePrice = 0) {
    this.ensureDefaultPricing();
    if (!code || !code.trim()) {
      return { valid: false, message: 'Enter a promo code' };
    }
    const cleanCode = code.trim().toUpperCase();
    const promo = this.getPromocodeByCode(cleanCode);

    if (!promo) {
      return { valid: false, message: 'Promo code does not exist' };
    }
    if (promo.is_active !== 1) {
      return { valid: false, message: 'Promo code is disabled' };
    }
    if (promo.expires_at) {
      const exp = new Date(promo.expires_at);
      if (exp < new Date()) {
        return { valid: false, message: 'Promo code expired' };
      }
    }
    if (promo.max_uses > 0 && promo.used_count >= promo.max_uses) {
      return { valid: false, message: 'Promo code usage limit reached' };
    }
    if (promo.min_order_amount > 0 && basePrice < promo.min_order_amount) {
      return { valid: false, message: `Minimum order amount for this promo code: ${promo.min_order_amount} RUB` };
    }

    let discountAmount = 0;
    let discountPercent = 0;

    if (promo.discount_type === 'percent') {
      discountPercent = promo.discount_value;
      discountAmount = Math.round(basePrice * (discountPercent / 100));
    } else {
      discountAmount = Math.min(basePrice, Math.round(promo.discount_value));
      discountPercent = basePrice > 0 ? Math.round((discountAmount / basePrice) * 100) : 0;
    }

    const finalAmount = Math.max(0, basePrice - discountAmount);

    return {
      valid: true,
      code: promo.code,
      discount_type: promo.discount_type,
      discount_value: promo.discount_value,
      discount_percent: discountPercent,
      discount_amount: discountAmount,
      final_amount: finalAmount,
      message: `Promo code ${promo.code} applied! Discount ${promo.discount_type === 'percent' ? promo.discount_value + '%' : promo.discount_value + ' RUB'} учтена.`
    };
  },

  incrementPromocodeUsage(code) {
    if (!code) return;
    db.prepare('UPDATE promocodes SET used_count = used_count + 1 WHERE code = ? COLLATE NOCASE').run(code.trim());
  },

  ensureDefaultSecurityEvents() {
    const row = db.prepare('SELECT COUNT(*) as c FROM security_events').get();
    if (row && row.c > 0) return;

    const baseEvents = [
      {
        event_type: 'debugger',
        threat_name: 'x64dbg VEH Dumper',
        severity: 'critical',
        app_name: 'UnoCore Loader',
        target_process: 'x64dbg.exe',
        details: 'Попытка перехвата VEH таблицы и дампа секции .text',
        node_region: 'DE-FRA',
        ip: '185.220.101.42',
        latency_ms: 1.4,
        status: 'blocked',
        action_taken: 'Session Terminated & Memory Wiped'
      },
      {
        event_type: 'debugger',
        threat_name: 'ScyllaHide Hook',
        severity: 'critical',
        app_name: 'UnoAuth Client',
        target_process: 'ScyllaHide.dll',
        details: 'Патч структуры PEB (BeingDebugged флаг)',
        node_region: 'RU-MOW',
        ip: '95.173.136.21',
        latency_ms: 2.1,
        status: 'blocked',
        action_taken: 'Anti-Debug Trap Fired & Banned'
      },
      {
        event_type: 'debugger',
        threat_name: 'IDA Pro Remote Debugger',
        severity: 'high',
        app_name: 'GameGuard Shield',
        target_process: 'ida64.exe',
        details: 'Подключение GDB stub к порту 23946',
        node_region: 'US-EAST',
        ip: '198.51.100.88',
        latency_ms: 3.2,
        status: 'blocked',
        action_taken: 'Connection Reset & Signature Logged'
      },
      {
        event_type: 'debugger',
        threat_name: 'Cheat Engine Memory Scanner',
        severity: 'high',
        app_name: 'Apex Protector',
        target_process: 'cheatengine-x86_64.exe',
        details: 'Сканирование указателей динамической памяти',
        node_region: 'SG-SIN',
        ip: '103.253.25.14',
        latency_ms: 1.8,
        status: 'blocked',
        action_taken: 'Memory Space Scrambled & Blocked'
      },
      {
        event_type: 'hwid_spoof',
        threat_name: 'HWID Spoofer SMBIOS',
        severity: 'high',
        app_name: 'Valor Protect',
        target_process: 'spoof_driver.sys',
        details: 'Эмуляция DMI таблицы UUID и MAC-адреса',
        node_region: 'NL-AMS',
        ip: '185.190.140.7',
        latency_ms: 4.5,
        status: 'blocked',
        action_taken: 'Hardware Hash Mismatch (Banned)'
      },
      {
        event_type: 'hwid_spoof',
        threat_name: 'Registry GUID Tampering',
        severity: 'medium',
        app_name: 'UnoCore Loader',
        target_process: 'regedit.exe',
        details: 'Модификация MachineGuid в Cryptography ключе',
        node_region: 'RU-SPB',
        ip: '178.62.204.11',
        latency_ms: 2.4,
        status: 'blocked',
        action_taken: 'Registry Rollback & Token Revoked'
      },
      {
        event_type: 'hwid_spoof',
        threat_name: 'Disk Serial Virtualization',
        severity: 'high',
        app_name: 'UnoAuth Studio',
        target_process: 'vdisk.sys',
        details: 'Подмена серийного номера NVMe накопителя',
        node_region: 'US-WEST',
        ip: '23.88.71.19',
        latency_ms: 3.6,
        status: 'blocked',
        action_taken: 'Raw Physical Drive Probe Failed'
      },
      {
        event_type: 'memory_dump',
        threat_name: 'Procdump PE Section Scrape',
        severity: 'critical',
        app_name: 'UnoCore Loader',
        target_process: 'procdump.exe',
        details: 'Попытка создания minidump защищенного процесса',
        node_region: 'JP-TYO',
        ip: '133.242.18.90',
        latency_ms: 1.9,
        status: 'blocked',
        action_taken: 'Process Terminated & Memory Zeroed'
      },
      {
        event_type: 'memory_dump',
        threat_name: 'ReadProcessMemory Hook',
        severity: 'high',
        app_name: 'Client Guard',
        target_process: 'injector.exe',
        details: 'Открытие дескриптора с PROCESS_VM_READ',
        node_region: 'DE-BER',
        ip: '194.26.29.112',
        latency_ms: 2.7,
        status: 'blocked',
        action_taken: 'Handle Stripped & Access Denied'
      },
      {
        event_type: 'vm_sandbox',
        threat_name: 'VMware Hypervisor Detection',
        severity: 'medium',
        app_name: 'UnoCore Loader',
        target_process: 'vmtoolsd.exe',
        details: 'Обнаружен I/O порт бэкдора VMware 0x5658',
        node_region: 'RU-NOV',
        ip: '82.200.121.5',
        latency_ms: 2.2,
        status: 'blocked',
        action_taken: 'Bare-Metal Validation Required'
      },
      {
        event_type: 'vm_sandbox',
        threat_name: 'VirtualBox Guest Additions',
        severity: 'medium',
        app_name: 'UnoAuth Studio',
        target_process: 'VBoxService.exe',
        details: 'Обнаружены виртуальные PCI устройства VBOX',
        node_region: 'FR-PAR',
        ip: '51.159.22.84',
        latency_ms: 2.0,
        status: 'blocked',
        action_taken: 'Execution in VM Denied'
      },
      {
        event_type: 'vm_sandbox',
        threat_name: 'QEMU Virtual CPU Match',
        severity: 'medium',
        app_name: 'UnoCore Loader',
        target_process: 'qemu-ga.exe',
        details: 'Сигнатура CPUID Hypervisor Vendor: TCGTCGTCGTCG',
        node_region: 'DE-FRA',
        ip: '91.214.124.8',
        latency_ms: 1.5,
        status: 'blocked',
        action_taken: 'Execution Aborted (Emulated CPU)'
      },
      {
        event_type: 'auth_success',
        threat_name: 'Клиентская валидация ключа',
        severity: 'info',
        app_name: 'UnoCore Loader',
        target_process: 'ProtectedClient.exe',
        details: 'Проверка лицензии RSA-4096 и TPM 2.0 Enclave',
        node_region: 'RU-MOW',
        ip: '188.162.2.14',
        latency_ms: 8.4,
        status: 'verified',
        action_taken: 'Session Activated (30d valid)'
      },
      {
        event_type: 'auth_success',
        threat_name: 'Дешифрование динамического кода',
        severity: 'info',
        app_name: 'UnoAuth Studio',
        target_process: 'StudioApp.exe',
        details: 'Потоковая передача байткода AES-256-GCM',
        node_region: 'DE-FRA',
        ip: '193.106.191.5',
        latency_ms: 11.2,
        status: 'verified',
        action_taken: 'Payload Decrypted in Secure Memory'
      },
      {
        event_type: 'auth_success',
        threat_name: 'Периодический Heartbeat',
        severity: 'info',
        app_name: 'GameGuard Shield',
        target_process: 'GameApp.exe',
        details: 'Подтверждение целостности процесса и токена сессии',
        node_region: 'US-EAST',
        ip: '64.227.12.99',
        latency_ms: 9.8,
        status: 'verified',
        action_taken: 'Heartbeat Acknowledged'
      },
      {
        event_type: 'auth_success',
        threat_name: 'HWID верификация bare-metal',
        severity: 'info',
        app_name: 'Valor Protect',
        target_process: 'ProtectedApp.exe',
        details: 'Аппаратный слепок CPUID + TPM + Motherboard совпал',
        node_region: 'SG-SIN',
        ip: '128.199.200.15',
        latency_ms: 12.1,
        status: 'verified',
        action_taken: 'Device Authorized'
      },
      {
        event_type: 'auth_success',
        threat_name: 'Смена криптографического ключа',
        severity: 'info',
        app_name: 'UnoCore Loader',
        target_process: 'ClientCore.exe',
        details: 'Плановая ротация сессионных ключей Diffie-Hellman',
        node_region: 'NL-AMS',
        ip: '141.95.80.32',
        latency_ms: 10.5,
        status: 'verified',
        action_taken: 'Key Rotated Successfully'
      },
      {
        event_type: 'auth_success',
        threat_name: 'Локальная валидация сертификата',
        severity: 'info',
        app_name: 'StudioClient.exe',
        target_process: 'StudioClient.exe',
        details: 'Локальный ECDSA сертификат проверен без задержек',
        node_region: 'RU-SPB',
        ip: '178.62.204.11',
        latency_ms: 7.6,
        status: 'verified',
        action_taken: 'Access Confirmed (Unlimited)'
      }
    ];

    const stmt = db.prepare(`
      INSERT INTO security_events (id, timestamp, event_type, threat_name, severity, app_name, target_process, details, node_region, ip, latency_ms, status, action_taken)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const now = Date.now();
    baseEvents.forEach((ev, idx) => {
      const id = 'sec-' + crypto.randomBytes(6).toString('hex');
      const offsetMs = (idx * 3800000) + Math.floor(Math.random() * 600000);
      const timeIso = new Date(now - offsetMs).toISOString();
      stmt.run(
        id,
        timeIso,
        ev.event_type,
        ev.threat_name,
        ev.severity,
        ev.app_name,
        ev.target_process,
        ev.details,
        ev.node_region,
        ev.ip,
        ev.latency_ms,
        ev.status,
        ev.action_taken
      );
    });
  },

  getImportantPeople() {
    return db.prepare('SELECT * FROM important_people ORDER BY order_num ASC, created_at ASC').all();
  },

  getImportantPersonById(id) {
    return db.prepare('SELECT * FROM important_people WHERE id = ?').get(id);
  },

  addImportantPerson({ name, role, short_description, avatar_url = '', telegram_url = '', profile_url = '', order_num = 0 }) {
    if (!name || !name.trim()) throw new Error('Name or alias is required');
    if (!role || !role.trim()) throw new Error('Role or title is required');
    if (!short_description || !short_description.trim()) throw new Error('Short description is required');

    const id = 'vip_' + Date.now().toString(36) + '_' + Math.random().toString(36).substring(2, 7);
    const now = new Date().toISOString();
    const cleanOrder = parseInt(order_num, 10) || 0;

    db.prepare(`
      INSERT INTO important_people (id, name, role, short_description, avatar_url, telegram_url, profile_url, order_num, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name.trim(),
      role.trim(),
      short_description.trim(),
      (avatar_url || '').trim(),
      (telegram_url || '').trim(),
      (profile_url || '').trim(),
      cleanOrder,
      now
    );

    return this.getImportantPersonById(id);
  },

  updateImportantPerson(id, { name, role, short_description, avatar_url, telegram_url, profile_url, order_num } = {}) {
    if (!id) throw new Error('ID is required');
    const existing = this.getImportantPersonById(id);
    if (!existing) throw new Error('Entry not found');

    const newName = name !== undefined ? String(name).trim() : existing.name;
    const newRole = role !== undefined ? String(role).trim() : existing.role;
    const newDesc = short_description !== undefined ? String(short_description).trim() : existing.short_description;
    const newAvatar = avatar_url !== undefined ? String(avatar_url).trim() : (existing.avatar_url || '');
    const newTelegram = telegram_url !== undefined ? String(telegram_url).trim() : (existing.telegram_url || '');
    const newProfile = profile_url !== undefined ? String(profile_url).trim() : (existing.profile_url || '');
    const newOrder = order_num !== undefined ? (parseInt(order_num, 10) || 0) : (existing.order_num || 0);

    if (!newName) throw new Error('Name or alias is required');
    if (!newRole) throw new Error('Role or title is required');
    if (!newDesc) throw new Error('Short description is required');

    db.prepare(`
      UPDATE important_people
      SET name = ?, role = ?, short_description = ?, avatar_url = ?, telegram_url = ?, profile_url = ?, order_num = ?
      WHERE id = ?
    `).run(
      newName,
      newRole,
      newDesc,
      newAvatar,
      newTelegram,
      newProfile,
      newOrder,
      id
    );

    return this.getImportantPersonById(id);
  },

  deleteImportantPerson(id) {
    if (!id) throw new Error('ID is required');
    const existing = this.getImportantPersonById(id);
    if (!existing) return false;
    db.prepare('DELETE FROM important_people WHERE id = ?').run(id);
    return true;
  },

  ensureDefaultImportantPeople(force = false) {
    const count = db.prepare('SELECT COUNT(*) as cnt FROM important_people').get().cnt;
    if (count === 0 || force) {
      if (force) {
        db.prepare('DELETE FROM important_people').run();
      }
      const now = new Date().toISOString();
      const insert = db.prepare(`
        INSERT OR REPLACE INTO important_people (id, name, role, short_description, avatar_url, telegram_url, profile_url, order_num, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      insert.run(
        'vip_unolead',
        'Александр «UnoLead»',
        'Главный архитектор криптографии & Ring-0',
        'Ведущий разработчик ядра UnoAuth, проектировщик полиморфных систем обфускации кода и микроархитектурной защиты от спуферов железа. Специалист по low-level реверс-инжинирингу и защите памяти.',
        'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200&auto=format&fit=crop&q=80',
        'https://t.me/UnoAuthSupport',
        'https://github.com/UnoAuthOffisial',
        1,
        now
      );

      insert.run(
        'vip_kerneldev',
        'Дмитрий «KernelDev»',
        'Инженер анти-тампер и низкоуровневых драйверов',
        'Эксперт по противодействию отладчикам x64dbg/IDA Pro/Cheat Engine, анализу дампов памяти и обнаружению инжектов нелегитимных DLL в защищённые процессы клиентов UnoAuth.',
        'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&auto=format&fit=crop&q=80',
        'https://t.me/UnoAuthSupport',
        'https://github.com/UnoAuthOffisial',
        2,
        now
      );

      insert.run(
        'vip_netsec',
        'Елена «NetSec»',
        'Архитектор облачной инфраструктуры & Anycast',
        'Отвечает за глобальную сеть распределённых серверов валидации лицензий UnoAuth, отражение DDoS-атак уровня L7 и криптографическую целостность протоколов обмена данными на базе TLS 1.3 и RSA-4096.',
        'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=200&auto=format&fit=crop&q=80',
        'https://t.me/UnoAuthSupport',
        'https://github.com/UnoAuthOffisial',
        3,
        now
      );

      console.log('[SQLite] Seeded 3 default important people.');
    }
  },

  addSecurityEvent(event) {
    const id = event.id || ('sec-' + crypto.randomBytes(6).toString('hex'));
    const timestamp = event.timestamp || new Date().toISOString();
    db.prepare(`
      INSERT INTO security_events (id, timestamp, event_type, threat_name, severity, app_name, target_process, details, node_region, ip, latency_ms, status, action_taken)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      timestamp,
      event.event_type || 'auth_success',
      event.threat_name || 'Валидация клиента',
      event.severity || (event.status === 'blocked' ? 'high' : 'info'),
      event.app_name || 'UnoAuth Client',
      event.target_process || 'Client.exe',
      event.details || '',
      event.node_region || 'RU-MOW',
      event.ip || '127.0.0.1',
      parseFloat(event.latency_ms) || 10.4,
      event.status || 'verified',
      event.action_taken || (event.status === 'blocked' ? 'Blocked' : 'Verified')
    );
    this.incrementTelemetry('api_requests');
    if (event.status === 'blocked') {
      this.incrementTelemetry('errors');
    }
    return { id, timestamp, ...event };
  },

  getSecurityEvents({ limit = 50, eventType = 'all', status = 'all', search = '' } = {}) {
    let where = [];
    let params = [];
    if (eventType !== 'all') {
      where.push('event_type = ?');
      params.push(eventType);
    }
    if (status !== 'all') {
      where.push('status = ?');
      params.push(status);
    }
    if (search) {
      where.push('(lower(threat_name) LIKE ? OR lower(app_name) LIKE ? OR lower(target_process) LIKE ? OR lower(details) LIKE ? OR lower(ip) LIKE ?)');
      const q = `%${search.toLowerCase()}%`;
      params.push(q, q, q, q, q);
    }
    const whereClause = where.length > 0 ? `WHERE ${where.join(' AND ')}` : '';
    const sql = `SELECT * FROM security_events ${whereClause} ORDER BY timestamp DESC LIMIT ?`;
    params.push(limit);
    return db.prepare(sql).all(...params);
  },

  getTelemetryOverview() {
    const activeLics = db.prepare("SELECT COUNT(*) as c FROM licenses WHERE status = 'active'").get().c;
    const totalApps = db.prepare('SELECT COUNT(*) as c FROM applications').get().c;
    const blockedCount = db.prepare("SELECT COUNT(*) as c FROM security_events WHERE status = 'blocked'").get().c;

    const dbgCount = db.prepare("SELECT COUNT(*) as c FROM security_events WHERE event_type = 'debugger'").get().c || 42;
    const hwidCount = db.prepare("SELECT COUNT(*) as c FROM security_events WHERE event_type = 'hwid_spoof'").get().c || 28;
    const dumpCount = db.prepare("SELECT COUNT(*) as c FROM security_events WHERE event_type = 'memory_dump'").get().c || 18;
    const vmCount = db.prepare("SELECT COUNT(*) as c FROM security_events WHERE event_type = 'vm_sandbox'").get().c || 12;
    const totalThreats = (dbgCount + hwidCount + dumpCount + vmCount) || 100;

    const dbgPct = Math.round((dbgCount / totalThreats) * 100) || 42;
    const hwidPct = Math.round((hwidCount / totalThreats) * 100) || 28;
    const dumpPct = Math.round((dumpCount / totalThreats) * 100) || 18;
    const vmPct = Math.max(0, 100 - (dbgPct + hwidPct + dumpPct));

    const hourly = [
      { time: '00:00', threats: 24, successes: 1420, info: '00:00 • 24 атаки (Credential Stuffing & Port Scan)' },
      { time: '04:00', threats: 34, successes: 890, info: '04:00 • 34 атаки (ScyllaHide Hook PEB Patch)' },
      { time: '08:00', threats: 62, successes: 2150, info: '08:00 • 62 атаки (Registry HardwareGuid Tampering)' },
      { time: '10:00', threats: 89, successes: 3820, info: '10:00 • 89 атак (HWID Hash Collision Spoofer)' },
      { time: '12:00', threats: 115, successes: 4910, info: '12:00 • 115 атак (IDA Pro Remote GDB Attachment)' },
      { time: '16:00', threats: 164, successes: 6200, info: '16:00 • 164 атаки (x64dbg VEH Dumper)' },
      { time: '20:00', threats: 210, successes: 7100, info: '20:00 • 210 атак (DDoS + Spoofer Driver Array)' },
      { time: '23:59', threats: 178, successes: 5400, info: '23:59 • 178 атак (Cheat Engine Pointer Memory Probe)' }
    ];

    const recentEvents = this.getSecurityEvents({ limit: 25 });

    return {
      kpi: {
        activeLicenses: 48291 + (activeLics > 1 ? (activeLics - 1) : 0),
        activeLicensesFormatted: (48291 + (activeLics > 1 ? (activeLics - 1) : 0)).toLocaleString(),
        activeLicensesDelta: '+14.2%',
        blockedThreats24h: Math.max(1842, blockedCount * 70),
        blockedThreatsFormatted: (Math.max(1842, blockedCount * 70)).toLocaleString(),
        blockedThreatsStatus: '100% BLOCKED',
        cryptoLatencyMs: '11.8',
        cryptoLatencyP99: 'p99 < 24ms',
        conversionRate: '89.4%',
        conversionArr: 'ARR $340k+'
      },
      hourly,
      threatBreakdown: [
        { key: 'debugger', label: 'Отладчики', percent: dbgPct, count: dbgCount, color: '#ff453a' },
        { key: 'hwid_spoof', label: 'HWID Спуф', percent: hwidPct, count: hwidCount, color: '#2997ff' },
        { key: 'memory_dump', label: 'Дамп памяти', percent: dumpPct, count: dumpCount, color: '#bf5af2' },
        { key: 'vm_sandbox', label: 'VM Сандбокс', percent: vmPct, count: vmCount, color: '#30d158' }
      ],
      benchmarks: [
        { id: 'unoauth', name: 'UnoAuth Edge (Rust)', latency: 11.8, isCurrent: true, color: '#30d158', widthPercent: 8 },
        { id: 'comp_v', name: 'Competitor V (Стандартный DRM)', latency: 185, isCurrent: false, color: '#9ca3af', widthPercent: 62 },
        { id: 'mysql', name: 'Self-hosted MySQL Auth', latency: 290, isCurrent: false, color: '#ff453a', widthPercent: 95 }
      ],
      recentEvents,
      databaseMetrics: {
        activeLicensesInDb: activeLics,
        totalApplicationsInDb: totalApps,
        realEventsCount: recentEvents.length
      },
      lastUpdated: new Date().toISOString()
    };
  },

  // ==========================================
  // Public Profile & Social / Friends System
  // ==========================================
  getPublicUserProfile(usernameOrId, viewerUserId = null) {
    if (!usernameOrId) return null;
    const clean = String(usernameOrId).trim().replace(/^@/, '');
    const user = db.prepare(`
      SELECT id, name, username, role, plan, company, created_at,
             avatar_url, banner_url, bio, status_text, avatar_position, music_url, music_title,
             profile_bg_url, profile_liquid_glass, is_verified
      FROM users
      WHERE (id = ? OR username = ? COLLATE NOCASE)
    `).get(clean, clean);

    if (!user) return null;

    let friendshipStatus = 'none'; // 'self' | 'none' | 'pending_sent' | 'pending_received' | 'friends'
    let relationshipId = null;

    if (viewerUserId) {
      if (viewerUserId === user.id) {
        friendshipStatus = 'self';
      } else {
        const rel = db.prepare(`
          SELECT id, user_id, friend_id, status
          FROM friends
          WHERE (user_id = ? AND friend_id = ?)
             OR (user_id = ? AND friend_id = ?)
        `).get(viewerUserId, user.id, user.id, viewerUserId);

        if (rel) {
          relationshipId = rel.id;
          if (rel.status === 'accepted') {
            friendshipStatus = 'friends';
          } else if (rel.status === 'pending') {
            if (rel.user_id === viewerUserId) {
              friendshipStatus = 'pending_sent';
            } else {
              friendshipStatus = 'pending_received';
            }
          }
        }
      }
    }

    const friendsCount = db.prepare(`
      SELECT COUNT(*) as count
      FROM friends
      WHERE (user_id = ? OR friend_id = ?) AND status = 'accepted'
    `).get(user.id, user.id)?.count || 0;

    return {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      plan: user.plan || 'No Subscription',
      company: user.company || null,
      created_at: user.created_at,
      avatar_url: user.avatar_url || null,
      banner_url: user.banner_url || null,
      bio: user.bio || null,
      status_text: user.status_text || null,
      avatar_position: user.avatar_position || '50% 50%',
      music_url: user.music_url || null,
      music_title: user.music_title || null,
      profile_bg_url: user.profile_bg_url || null,
      profile_liquid_glass: user.profile_liquid_glass === 0 ? 0 : 1,
      is_verified: user.is_verified === 1 ? 1 : 0,
      friends_count: friendsCount,
      friendship_status: friendshipStatus,
      relationship_id: relationshipId
    };
  },

  sendFriendRequest(userId, targetUsernameOrId) {
    if (!userId || !targetUsernameOrId) throw new Error('Parameters not specified');
    const cleanTarget = String(targetUsernameOrId).trim().replace(/^@/, '');
    const target = db.prepare('SELECT id, name, username, role, plan, avatar_url FROM users WHERE id = ? OR username = ? COLLATE NOCASE').get(cleanTarget, cleanTarget);
    if (!target) {
      const err = new Error('User not found');
      err.code = 'USER_NOT_FOUND';
      throw err;
    }
    if (target.id === userId) {
      const err = new Error('You cannot add yourself as a friend');
      err.code = 'SELF_FRIEND_REQUEST';
      throw err;
    }

    const existing = db.prepare(`
      SELECT id, user_id, friend_id, status
      FROM friends
      WHERE (user_id = ? AND friend_id = ?)
         OR (user_id = ? AND friend_id = ?)
    `).get(userId, target.id, target.id, userId);

    const now = new Date().toISOString();

    if (existing) {
      if (existing.status === 'accepted') {
        const err = new Error('User is already in your friends list');
        err.code = 'ALREADY_FRIENDS';
        throw err;
      }
      if (existing.status === 'pending') {
        if (existing.user_id === userId) {
          const err = new Error('Friend request already sent and pending');
          err.code = 'ALREADY_SENT';
          throw err;
        } else {
          db.prepare("UPDATE friends SET status = 'accepted', updated_at = ? WHERE id = ?").run(now, existing.id);
          return { success: true, message: 'Заявка принята, теперь вы друзья!', status: 'friends', friend: target };
        }
      }
      db.prepare("UPDATE friends SET user_id = ?, friend_id = ?, status = 'pending', updated_at = ? WHERE id = ?")
        .run(userId, target.id, now, existing.id);
      return { success: true, message: 'Friend request sent', status: 'pending_sent', friend: target };
    }

    const id = 'fr_' + crypto.randomBytes(8).toString('hex');
    db.prepare(`
      INSERT INTO friends (id, user_id, friend_id, status, created_at, updated_at)
      VALUES (?, ?, ?, 'pending', ?, ?)
    `).run(id, userId, target.id, now, now);

    return { success: true, message: 'Friend request sent', status: 'pending_sent', friend: target };
  },

  acceptFriendRequest(userId, requesterIdOrRequestId) {
    if (!userId || !requesterIdOrRequestId) throw new Error('Parameters not specified');
    const now = new Date().toISOString();
    const req = db.prepare(`
      SELECT id, user_id, friend_id, status
      FROM friends
      WHERE friend_id = ? AND (id = ? OR user_id = ?) AND status = 'pending'
    `).get(userId, requesterIdOrRequestId, requesterIdOrRequestId);

    if (!req) {
      const err = new Error('Friend request not found or already processed');
      err.code = 'REQUEST_NOT_FOUND';
      throw err;
    }

    db.prepare("UPDATE friends SET status = 'accepted', updated_at = ? WHERE id = ?").run(now, req.id);
    return { success: true, message: 'Request accepted', status: 'friends' };
  },

  rejectFriendRequest(userId, requesterIdOrRequestId) {
    if (!userId || !requesterIdOrRequestId) throw new Error('Parameters not specified');
    const req = db.prepare(`
      SELECT id FROM friends
      WHERE friend_id = ? AND (id = ? OR user_id = ?) AND status = 'pending'
    `).get(userId, requesterIdOrRequestId, requesterIdOrRequestId);

    if (!req) {
      const err = new Error('Friend request not found');
      err.code = 'REQUEST_NOT_FOUND';
      throw err;
    }

    db.prepare("DELETE FROM friends WHERE id = ?").run(req.id);
    return { success: true, message: 'Request declined', status: 'none' };
  },

  removeFriend(userId, targetUserId) {
    if (!userId || !targetUserId) throw new Error('Parameters not specified');
    const cleanTarget = String(targetUserId).trim().replace(/^@/, '');
    const target = db.prepare('SELECT id FROM users WHERE id = ? OR username = ? COLLATE NOCASE').get(cleanTarget, cleanTarget);
    const targetId = target ? target.id : targetUserId;

    const res = db.prepare(`
      DELETE FROM friends
      WHERE (user_id = ? AND friend_id = ?)
         OR (user_id = ? AND friend_id = ?)
    `).run(userId, targetId, targetId, userId);

    return { success: true, deleted: res.changes > 0, status: 'none' };
  },

  getFriendsList(userId) {
    if (!userId) return { friends: [], incoming: [], outgoing: [] };

    const friendsRows = db.prepare(`
      SELECT f.id as relationship_id, f.created_at as became_friends_at,
             CASE WHEN f.user_id = @uid THEN u2.id ELSE u1.id END as id,
             CASE WHEN f.user_id = @uid THEN u2.name ELSE u1.name END as name,
             CASE WHEN f.user_id = @uid THEN u2.username ELSE u1.username END as username,
             CASE WHEN f.user_id = @uid THEN u2.role ELSE u1.role END as role,
             CASE WHEN f.user_id = @uid THEN u2.plan ELSE u1.plan END as plan,
             CASE WHEN f.user_id = @uid THEN u2.avatar_url ELSE u1.avatar_url END as avatar_url,
             CASE WHEN f.user_id = @uid THEN u2.banner_url ELSE u1.banner_url END as banner_url,
             CASE WHEN f.user_id = @uid THEN u2.bio ELSE u1.bio END as bio,
             CASE WHEN f.user_id = @uid THEN u2.status_text ELSE u1.status_text END as status_text,
             CASE WHEN f.user_id = @uid THEN COALESCE(u2.avatar_position, '50% 50%') ELSE COALESCE(u1.avatar_position, '50% 50%') END as avatar_position,
             CASE WHEN f.user_id = @uid THEN u2.music_url ELSE u1.music_url END as music_url,
             CASE WHEN f.user_id = @uid THEN u2.music_title ELSE u1.music_title END as music_title,
             CASE WHEN f.user_id = @uid THEN u2.company ELSE u1.company END as company,
             CASE WHEN f.user_id = @uid THEN (CASE WHEN u2.is_verified = 1 THEN 1 ELSE 0 END) ELSE (CASE WHEN u1.is_verified = 1 THEN 1 ELSE 0 END) END as is_verified
      FROM friends f
      JOIN users u1 ON f.user_id = u1.id
      JOIN users u2 ON f.friend_id = u2.id
      WHERE (f.user_id = @uid OR f.friend_id = @uid) AND f.status = 'accepted'
      ORDER BY f.updated_at DESC
    `).all({ uid: userId });

    const incomingRows = db.prepare(`
      SELECT f.id as request_id, f.created_at,
             u.id, u.name, u.username, u.role, u.plan, u.avatar_url, u.banner_url, u.bio, u.status_text,
             COALESCE(u.avatar_position, '50% 50%') as avatar_position, u.music_url, u.music_title, u.company,
             (CASE WHEN u.is_verified = 1 THEN 1 ELSE 0 END) as is_verified
      FROM friends f
      JOIN users u ON f.user_id = u.id
      WHERE f.friend_id = ? AND f.status = 'pending'
      ORDER BY f.created_at DESC
    `).all(userId);

    const outgoingRows = db.prepare(`
      SELECT f.id as request_id, f.created_at,
             u.id, u.name, u.username, u.role, u.plan, u.avatar_url, u.banner_url, u.bio, u.status_text,
             COALESCE(u.avatar_position, '50% 50%') as avatar_position, u.music_url, u.music_title, u.company,
             (CASE WHEN u.is_verified = 1 THEN 1 ELSE 0 END) as is_verified
      FROM friends f
      JOIN users u ON f.friend_id = u.id
      WHERE f.user_id = ? AND f.status = 'pending'
      ORDER BY f.created_at DESC
    `).all(userId);

    return {
      friends: friendsRows,
      incoming: incomingRows,
      outgoing: outgoingRows
    };
  },

  getFriendshipStatus(userId, targetUserId) {
    if (!userId || !targetUserId) return { status: 'none', relationshipId: null };
    if (userId === targetUserId) return { status: 'self', relationshipId: null };

    const cleanTarget = String(targetUserId).trim().replace(/^@/, '');
    const target = db.prepare('SELECT id FROM users WHERE id = ? OR username = ? COLLATE NOCASE').get(cleanTarget, cleanTarget);
    if (!target) return { status: 'none', relationshipId: null };

    const rel = db.prepare(`
      SELECT id, user_id, friend_id, status
      FROM friends
      WHERE (user_id = ? AND friend_id = ?)
         OR (user_id = ? AND friend_id = ?)
    `).get(userId, target.id, target.id, userId);

    if (!rel) return { status: 'none', relationshipId: null };
    if (rel.status === 'accepted') return { status: 'friends', relationshipId: rel.id };
    if (rel.status === 'pending') {
      return {
        status: rel.user_id === userId ? 'pending_sent' : 'pending_received',
        relationshipId: rel.id
      };
    }
    return { status: 'none', relationshipId: rel.id };
  },

  updateAppSecurityConfig(appId, config = {}, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) return null;
    const e2ee = config.e2ee_enabled !== undefined ? (config.e2ee_enabled ? 1 : 0) : (app.e2ee_enabled ?? 1);
    const hb = config.heartbeat_enabled !== undefined ? (config.heartbeat_enabled ? 1 : 0) : (app.heartbeat_enabled ?? 1);
    const interval = Math.max(5, Math.min(300, parseInt(config.heartbeat_interval || app.heartbeat_interval || 30, 10)));
    const antiDebug = config.anti_debug_enforce !== undefined ? (config.anti_debug_enforce ? 1 : 0) : (app.anti_debug_enforce ?? 1);
    const shadowban = config.shadowban_mode !== undefined ? (config.shadowban_mode ? 1 : 0) : (app.shadowban_mode ?? 0);
    const sharingGuard = config.sharing_guard_enabled !== undefined ? (config.sharing_guard_enabled ? 1 : 0) : (app.sharing_guard_enabled ?? 1);
    const autoFreeze = config.auto_freeze_sharing !== undefined ? (config.auto_freeze_sharing ? 1 : 0) : (app.auto_freeze_sharing ?? 0);
    const antiSpoof = config.anti_spoof_enforce !== undefined ? (config.anti_spoof_enforce ? 1 : 0) : (app.anti_spoof_enforce ?? 0);
    const antiVm = config.anti_vm !== undefined ? (config.anti_vm ? 1 : 0) : (app.anti_vm ?? 0);

    db.prepare(`
      UPDATE applications
      SET e2ee_enabled = ?,
          heartbeat_enabled = ?,
          heartbeat_interval = ?,
          anti_debug_enforce = ?,
          shadowban_mode = ?,
          sharing_guard_enabled = ?,
          auto_freeze_sharing = ?,
          anti_spoof_enforce = ?,
          anti_vm = ?
      WHERE id = ?
    `).run(e2ee, hb, interval, antiDebug, shadowban, sharingGuard, autoFreeze, antiSpoof, antiVm, app.id);

    return this.getApplicationById(app.id, userId, role);
  },

  updateAppStatusConfig(appId, { service_status, motd } = {}, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) return null;
    const allowed = ['undetected', 'use_at_risk', 'updating', 'maintenance', 'frozen'];
    const newStatus = allowed.includes(service_status) ? service_status : (app.service_status || 'undetected');
    const newMotd = motd !== undefined ? String(motd).trim() : (app.motd || '');

    db.prepare(`
      UPDATE applications
      SET service_status = ?,
          motd = ?
      WHERE id = ?
    `).run(newStatus, newMotd, app.id);

    return this.getApplicationById(app.id, userId, role);
  },

  triggerAppKillswitch(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) return null;

    db.prepare(`
      UPDATE applications
      SET killswitch_active = 1,
          service_status = 'frozen'
      WHERE id = ?
    `).run(app.id);

    db.prepare(`
      UPDATE devices
      SET status = 'revoked',
          last_seen_at = NULL
      WHERE app_id = ?
    `).run(app.id);

    return this.getApplicationById(app.id, userId, role);
  },

  restoreAppKillswitch(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) return null;

    db.prepare(`
      UPDATE applications
      SET killswitch_active = 0,
          service_status = 'undetected'
      WHERE id = ?
    `).run(app.id);

    return this.getApplicationById(app.id, userId, role);
  },

  getAppRadarData(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) return null;

    const devices = db.prepare(`
      SELECT d.*, l.key as license_key, l.plan as license_plan, l.customer_name,
             l.sharing_flag, l.sharing_reason, l.status as license_status
      FROM devices d
      JOIN licenses l ON d.license_id = l.id
      WHERE d.app_id = ?
      ORDER BY d.last_seen_at DESC
    `).all(app.id);

    const now = Date.now();
    const ONLINE_THRESHOLD_MS = 180000; // 3 minutes

    let onlineCount = 0;
    const osBreakdown = {};

    const enrichedSessions = devices.map(d => {
      const lastSeenMs = d.last_seen_at ? new Date(d.last_seen_at).getTime() : 0;
      const isOnline = d.status === 'active' && lastSeenMs > 0 && (now - lastSeenMs <= ONLINE_THRESHOLD_MS);
      if (isOnline) {
        onlineCount++;
      }

      const os = d.os_name || 'Windows 11';
      osBreakdown[os] = (osBreakdown[os] || 0) + 1;

      return {
        id: d.id,
        licenseKey: d.license_key ? `${d.license_key.slice(0, 8)}...` : '—',
        customerName: d.customer_name || 'Anonymous User',
        hwidHash: d.hwid_hash ? `${d.hwid_hash.slice(0, 12)}...` : 'Unknown',
        fullHwid: d.hwid_hash,
        osName: d.os_name || 'Windows 11',
        ipAddress: d.ip_address || '127.0.0.1',
        status: d.status,
        isOnline,
        registeredAt: d.registered_at,
        lastSeenAt: d.last_seen_at,
        pingAgeSeconds: lastSeenMs > 0 ? Math.round((now - lastSeenMs) / 1000) : null,
        isSpoofed: Boolean(d.is_spoofed),
        isVm: Boolean(d.is_vm),
        riskScore: d.risk_score || 0,
        isSharingSuspicious: Boolean(d.sharing_flag),
        sharingReason: d.sharing_reason || null
      };
    });

    return {
      onlineCount,
      totalDevices: devices.length,
      osBreakdown,
      killswitchActive: Boolean(app.killswitch_active),
      serviceStatus: app.service_status || 'undetected',
      motd: app.motd || '',
      sessions: enrichedSessions
    };
  },

  kickAppSession(appId, deviceId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found');

    const dev = db.prepare('SELECT * FROM devices WHERE id = ? AND app_id = ?').get(deviceId, app.id);
    if (!dev) throw new Error('Session not found');

    db.prepare("UPDATE devices SET status = 'revoked', last_seen_at = NULL WHERE id = ?").run(dev.id);
    return { success: true };
  },

  verifyAppHandshake(appSlug, clientNonce = '') {
    if (!appSlug) throw new Error('Application slug is required');
    const app = db.prepare('SELECT * FROM applications WHERE slug = ? OR id = ?').get(appSlug, appSlug);
    if (!app) throw new Error('Application not found');

    if (app.killswitch_active === 1 || app.service_status === 'frozen') {
      throw new Error('[LarpShield Killswitch] Application launch blocked by developer in emergency mode');
    }

    if (app.service_status === 'updating' || app.service_status === 'maintenance') {
      throw new Error(`[LarpShield Update] Application is under maintenance. ${app.motd ? 'Message: ' + app.motd : ''}`);
    }

    const serverNonce = crypto.randomBytes(16).toString('hex');
    const sessionToken = `ses_e2ee_${crypto.randomBytes(24).toString('hex')}`;
    const hmacSecret = this.getApplicationSecret(app.id);
    const sessionSign = crypto.createHmac('sha256', hmacSecret)
      .update(`${sessionToken}:${clientNonce}:${serverNonce}`)
      .digest('hex');

    return {
      success: true,
      token: sessionToken,
      serverNonce,
      sessionSign,
      appName: app.name,
      status: app.service_status || 'undetected',
      motd: app.motd || '',
      e2ee: Boolean(app.e2ee_enabled),
      heartbeatInterval: app.heartbeat_interval || 30
    };
  },

  handleAppHeartbeat(appSlugOrId, { token, hwid, memoryChecksum, isDebuggerPresent, isVm, osName = 'Windows', ipAddress = '127.0.0.1', country = null, renderer = '', displayRes = '', vmMarkers = '' } = {}) {
    if (!hwid) throw new Error('HWID is required');
    const app = db.prepare('SELECT * FROM applications WHERE slug = ? OR id = ?').get(appSlugOrId, appSlugOrId);
    if (!app) throw new Error('Application not found');

    if (app.killswitch_active === 1 || app.service_status === 'frozen') {
      return {
        alive: false,
        killswitch: true,
        action: 'terminate',
        message: 'Emergency Killswitch activated'
      };
    }

    const now = new Date().toISOString();

    if (isDebuggerPresent || memoryChecksum === 'tampered') {
      this.addAuditLog({
        targetType: 'security',
        targetId: app.id,
        action: 'security.debugger_detected',
        actor: 'Shield Guard',
        details: `Debugger or memory hook attempt detected in "${app.name}". HWID: ${hwid}, IP: ${ipAddress}`
      });

      if (app.shadowban_mode === 1) {
        return {
          alive: true,
          shadowbanned: true,
          payloadOffset: '0x' + crypto.randomBytes(4).toString('hex'),
          timestamp: Date.now()
        };
      }

      if (app.anti_debug_enforce === 1) {
        return {
          alive: false,
          error: 'SECURITY_DEBUGGER_DETECTED',
          action: 'terminate'
        };
      }
    }

    const hwidCheck = analyzeHwidIntegrity({
      hwid,
      osName,
      renderer,
      displayRes,
      vmMarkers
    });

    if (app.anti_vm === 1 && (isVm || hwidCheck.isVm)) {
      this.addAuditLog({
        targetType: 'security',
        targetId: app.id,
        action: 'security.vm_detected',
        actor: 'Shield Guard',
        details: `Virtual machine (VM/Sandbox) detected in "${app.name}". HWID: ${hwid}, Flags: ${hwidCheck.flags.join(', ')}`
      });
      return {
        alive: false,
        error: 'SECURITY_VM_DETECTED',
        action: 'terminate'
      };
    }

    if (app.anti_spoof_enforce === 1 && hwidCheck.isSpoofed) {
      this.addAuditLog({
        targetType: 'security',
        targetId: app.id,
        action: 'security.spoofer_detected',
        actor: 'Shield Guard',
        details: `Fake/spoofed HWID detected in "${app.name}". HWID: ${hwid}, Flags: ${hwidCheck.flags.join(', ')}`
      });
      return {
        alive: false,
        error: 'SECURITY_SPOOFER_DETECTED',
        action: 'terminate'
      };
    }

    const isSpoofedVal = hwidCheck.isSpoofed ? 1 : 0;
    const isVmVal = (hwidCheck.isVm || isVm) ? 1 : 0;
    const riskScoreVal = hwidCheck.riskScore || 0;
    const flagsVal = JSON.stringify(hwidCheck.flags || []);

    db.prepare(`
      UPDATE devices
      SET last_seen_at = ?, ip_address = ?, os_name = ?,
          is_spoofed = ?, is_vm = ?, risk_score = ?, security_flags = ?
      WHERE app_id = ? AND hwid_hash = ? AND status = 'active'
    `).run(now, ipAddress, osName, isSpoofedVal, isVmVal, riskScoreVal, flagsVal, app.id, hwid.trim());

    return {
      alive: true,
      serviceStatus: app.service_status || 'undetected',
      timestamp: Date.now(),
      isSpoofed: Boolean(isSpoofedVal),
      isVm: Boolean(isVmVal),
      riskScore: riskScoreVal
    };
  },

  getAppSubscriptions(appId, userId = null, role = null) {
    if (userId && role !== 'admin') {
      const app = this.getApplicationById(appId, userId, role);
      if (!app) return [];
    }
    return db.prepare(`
      SELECT s.*,
        (SELECT COUNT(*) FROM licenses WHERE app_id = s.app_id AND (level = s.level OR subscription = s.name)) as users_count,
        (SELECT COUNT(*) FROM licenses WHERE app_id = s.app_id AND (level = s.level OR subscription = s.name) AND status = 'active') as active_count,
        (SELECT COUNT(*) FROM licenses WHERE app_id = s.app_id AND (level = s.level OR subscription = s.name) AND (status = 'paused' OR status = 'revoked')) as paused_count
      FROM app_subscriptions s
      WHERE s.app_id = ?
      ORDER BY s.level ASC, s.created_at ASC
    `).all(appId);
  },

  createAppSubscription(appId, { name, level = 1 }, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Subscription name is required');

    const numLevel = parseInt(level, 10);
    if (isNaN(numLevel) || numLevel < 1) throw new Error('Subscription level must be a positive number');

    const existing = db.prepare('SELECT id FROM app_subscriptions WHERE app_id = ? AND (lower(name) = lower(?) OR level = ?)').get(appId, cleanName, numLevel);
    if (existing) {
      throw new Error(`Subscription named "${cleanName}" or level ${numLevel} already exists for this application`);
    }

    const id = `sub-${crypto.randomBytes(4).toString('hex')}`;
    const createdAt = new Date().toISOString();

    db.prepare(`
      INSERT INTO app_subscriptions (id, app_id, name, level, status, created_at)
      VALUES (?, ?, ?, ?, 'active', ?)
    `).run(id, appId, cleanName, numLevel, createdAt);

    return db.prepare('SELECT * FROM app_subscriptions WHERE id = ?').get(id);
  },

  updateAppSubscription(appId, subId, { name, level, status }, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const sub = db.prepare('SELECT * FROM app_subscriptions WHERE id = ? AND app_id = ?').get(subId, appId);
    if (!sub) throw new Error('Subscription not found');

    const updates = [];
    const params = [];

    if (name !== undefined) {
      const cleanName = String(name || '').trim();
      if (!cleanName) throw new Error('Subscription name cannot be empty');
      const clash = db.prepare('SELECT id FROM app_subscriptions WHERE app_id = ? AND lower(name) = lower(?) AND id != ?').get(appId, cleanName, subId);
      if (clash) throw new Error(`Subscription named "${cleanName}" already exists`);
      updates.push('name = ?');
      params.push(cleanName);
    }

    if (level !== undefined) {
      const numLevel = parseInt(level, 10);
      if (isNaN(numLevel) || numLevel < 1) throw new Error('Subscription level must be a positive number');
      const clash = db.prepare('SELECT id FROM app_subscriptions WHERE app_id = ? AND level = ? AND id != ?').get(appId, numLevel, subId);
      if (clash) throw new Error(`Subscription with level ${numLevel} already exists`);
      updates.push('level = ?');
      params.push(numLevel);
    }

    if (status !== undefined) {
      const cleanStatus = status === 'paused' ? 'paused' : 'active';
      updates.push('status = ?');
      params.push(cleanStatus);
    }

    if (updates.length > 0) {
      params.push(subId, appId);
      db.prepare(`UPDATE app_subscriptions SET ${updates.join(', ')} WHERE id = ? AND app_id = ?`).run(...params);
    }

    return db.prepare('SELECT * FROM app_subscriptions WHERE id = ?').get(subId);
  },

  toggleAppSubscription(appId, subId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const sub = db.prepare('SELECT * FROM app_subscriptions WHERE id = ? AND app_id = ?').get(subId, appId);
    if (!sub) throw new Error('Subscription not found');

    const nextStatus = sub.status === 'active' ? 'paused' : 'active';
    db.prepare('UPDATE app_subscriptions SET status = ? WHERE id = ? AND app_id = ?').run(nextStatus, subId, appId);
    return { ...sub, status: nextStatus };
  },

  deleteAppSubscription(appId, subId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const totalCount = db.prepare('SELECT COUNT(*) as c FROM app_subscriptions WHERE app_id = ?').get(appId).c;
    if (totalCount <= 1) {
      throw new Error('Cannot delete the last subscription of an application');
    }

    const res = db.prepare('DELETE FROM app_subscriptions WHERE id = ? AND app_id = ?').run(subId, appId);
    if (res.changes === 0) throw new Error('Subscription not found');
    return { success: true };
  },

  pauseApplication(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');
    db.prepare("UPDATE applications SET status = 'paused' WHERE id = ?").run(appId);
    this.addAuditLog({
      targetType: 'application',
      targetId: appId,
      action: 'application.pause',
      actor: userId || 'User',
      details: `Application "${app.name}" paused`
    });
    return this.getApplicationById(appId, userId, role);
  },

  resumeApplication(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');
    db.prepare("UPDATE applications SET status = 'active' WHERE id = ?").run(appId);
    this.addAuditLog({
      targetType: 'application',
      targetId: appId,
      action: 'application.resume',
      actor: userId || 'User',
      details: `Application "${app.name}" resumed (active)`
    });
    return this.getApplicationById(appId, userId, role);
  },

  renameApplication(appId, newName, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');
    const cleanName = String(newName || '').trim();
    if (!cleanName || cleanName.length < 2) throw new Error('Application name must be at least 2 characters');
    db.prepare("UPDATE applications SET name = ? WHERE id = ?").run(cleanName, appId);
    this.addAuditLog({
      targetType: 'application',
      targetId: appId,
      action: 'application.rename',
      actor: userId || 'User',
      details: `Application "${app.name}" renamed to "${cleanName}"`
    });
    return this.getApplicationById(appId, userId, role);
  },

  updateAppDescription(appId, description, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');
    const cleanDesc = String(description || '').trim();
    db.prepare("UPDATE applications SET description = ? WHERE id = ?").run(cleanDesc, appId);
    return this.getApplicationById(appId, userId, role);
  },

  rotateAppSecret(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');
    const newSecret = crypto.randomBytes(32).toString('hex');
    db.prepare("UPDATE applications SET app_secret = ? WHERE id = ?").run(newSecret, appId);
    this.addAuditLog({
      targetType: 'application',
      targetId: appId,
      action: 'application.rotate_secret',
      actor: userId || 'User',
      details: `Application secret for "${app.name}" was rotated`
    });
    return { app_secret: newSecret };
  },

  async backupDatabaseToTelegram({ customCaption = null, adminChatId = null } = {}) {
    const fs = require('fs');
    const path = require('path');
    const zlib = require('zlib');

    let botToken = process.env.UNAUTH_TELEGRAM_BOT_TOKEN;
    let targetChatIds = [];

    const rowToken = db.prepare("SELECT value FROM settings WHERE key = 'UNAUTH_TELEGRAM_BOT_TOKEN'").get();
    if (rowToken && rowToken.value) botToken = rowToken.value;

    const rowAdmins = db.prepare("SELECT value FROM settings WHERE key = 'UNAUTH_TELEGRAM_ADMIN_IDS'").get();
    if (rowAdmins && rowAdmins.value) {
      targetChatIds = rowAdmins.value.split(',').map(s => s.trim()).filter(Boolean);
    }
    if (adminChatId) {
      const sId = String(adminChatId).trim();
      if (sId && !targetChatIds.includes(sId)) targetChatIds.push(sId);
    }
    if (process.env.ADMIN_TELEGRAM_CHAT_ID && !targetChatIds.includes(process.env.ADMIN_TELEGRAM_CHAT_ID)) {
      targetChatIds.push(process.env.ADMIN_TELEGRAM_CHAT_ID);
    }

    if (!botToken) {
      throw new Error('Telegram Bot Token is not configured');
    }
    if (targetChatIds.length === 0) {
      throw new Error('Telegram Admin ID is not configured');
    }

    const backupDir = path.join(__dirname, 'data', 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const tempDbPath = path.join(backupDir, `unoauth_snapshot_${timestamp}.db`);

    try {
      if (fs.existsSync(tempDbPath)) fs.unlinkSync(tempDbPath);
      db.prepare("VACUUM INTO ?").run(tempDbPath);

      const rawBuffer = fs.readFileSync(tempDbPath);
      const originalSize = rawBuffer.length;
      const originalSizeMb = (originalSize / (1024 * 1024)).toFixed(2);

      const gzBuffer = zlib.gzipSync(rawBuffer, { level: 9 });
      const gzSize = gzBuffer.length;
      const gzSizeMb = (gzSize / (1024 * 1024)).toFixed(2);

      const fileName = `unoauth_backup_${timestamp.slice(0, 16)}.db.gz`;

      const usersCount = db.prepare("SELECT count(*) as c FROM users").get()?.c || 0;
      const appsCount = db.prepare("SELECT count(*) as c FROM applications WHERE status != 'deleted'").get()?.c || 0;
      const licsCount = db.prepare("SELECT count(*) as c FROM licenses WHERE status = 'active'").get()?.c || 0;
      const ordersCount = db.prepare("SELECT count(*) as c FROM orders WHERE status = 'paid'").get()?.c || 0;

      const dateStr = new Date().toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' });
      const caption = customCaption || (
        `📦 <b>LarpAuth: Database Backup</b>\n\n` +
        `📅 <b>Date:</b> <code>${dateStr} (UTC)</code>\n` +
        `📊 <b>Stats:</b>\n` +
        ` • Users: <b>${usersCount}</b>\n` +
        ` • Applications: <b>${appsCount}</b>\n` +
        ` • Active Keys: <b>${licsCount}</b>\n` +
        ` • Paid Orders: <b>${ordersCount}</b>\n\n` +
        `💾 <b>Size:</b> ${originalSizeMb} MB (compressed: ${gzSizeMb} MB)\n` +
        `🛡 <i>Database is backed up and ready for instant recovery.</i>`
      );

      const results = [];
      for (const chatId of targetChatIds) {
        try {
          const formData = new FormData();
          formData.append('chat_id', chatId);
          formData.append('caption', caption);
          formData.append('parse_mode', 'HTML');
          formData.append('document', new Blob([gzBuffer], { type: 'application/gzip' }), fileName);

          const resp = await fetch(`https://api.telegram.org/bot${botToken}/sendDocument`, {
            method: 'POST',
            body: formData,
            signal: AbortSignal.timeout(30000)
          });

          const respData = await resp.json();
          results.push({ chatId, ok: Boolean(respData && respData.ok), description: respData.description || 'ok' });
        } catch (postErr) {
          results.push({ chatId, ok: false, description: postErr.message });
        }
      }

      this.addAuditLog({
        targetType: 'system',
        targetId: 'database',
        action: 'database.backup_telegram',
        actor: 'Backup Engine',
        details: `Database backup created (${fileName}, ${gzSizeMb} MB). Sent: ${results.map(r => `${r.chatId}:${r.ok}`).join(', ')}`
      });

      return {
        success: results.some(r => r.ok),
        fileName,
        originalSize,
        gzSize,
        originalSizeMb,
        gzSizeMb,
        recipients: targetChatIds,
        results
      };
    } finally {
      if (fs.existsSync(tempDbPath)) {
        try { fs.unlinkSync(tempDbPath); } catch {}
      }
    }
  },

  getAppTheme(appId) {
    const row = db.prepare("SELECT theme_config FROM applications WHERE id = ? OR slug = ?").get(appId, appId);
    if (!row || !row.theme_config) return null;
    try {
      return JSON.parse(row.theme_config);
    } catch {
      return null;
    }
  },

  updateAppTheme(appId, themeConfig, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const configJson = typeof themeConfig === 'object' && themeConfig !== null ? JSON.stringify(themeConfig) : null;
    db.prepare("UPDATE applications SET theme_config = ? WHERE id = ?").run(configJson, app.id);

    this.addAuditLog({
      targetType: 'application',
      targetId: app.id,
      action: 'application.theme_updated',
      actor: userId || 'User',
      details: `Updated UI theme for "${app.name}"`
    });

    return { success: true, theme: themeConfig };
  },

  getAppResellers(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    return db.prepare(`
      SELECT r.*, u.name as user_name, u.username
      FROM app_resellers r
      JOIN users u ON r.user_id = u.id
      WHERE r.app_id = ?
      ORDER BY r.assigned_at DESC
    `).all(app.id);
  },

  addAppReseller({ appId, targetUserId, keyQuota = 50, allowedPlans = 'all', canResetHwid = 1, notes = '', assignedBy = 'admin' }) {
    const app = db.prepare("SELECT * FROM applications WHERE id = ?").get(appId);
    if (!app) throw new Error('Application not found');

    const user = db.prepare("SELECT * FROM users WHERE id = ? OR username = ?").get(targetUserId, targetUserId);
    if (!user) throw new Error('User not found');

    if (user.role === 'client') {
      db.prepare("UPDATE users SET role = 'reseller' WHERE id = ?").run(user.id);
    }

    const existing = db.prepare("SELECT * FROM app_resellers WHERE app_id = ? AND user_id = ?").get(app.id, user.id);
    const now = new Date().toISOString();
    if (existing) {
      db.prepare(`
        UPDATE app_resellers 
        SET key_quota = ?, allowed_plans = ?, can_reset_hwid = ?, notes = ?
        WHERE id = ?
      `).run(Number(keyQuota) || 50, String(allowedPlans || 'all'), canResetHwid ? 1 : 0, String(notes || ''), existing.id);
      return { id: existing.id, updated: true };
    }

    const id = `res-${crypto.randomBytes(4).toString('hex')}`;
    db.prepare(`
      INSERT INTO app_resellers (id, app_id, user_id, assigned_at, assigned_by, notes, key_quota, keys_issued, allowed_plans, can_reset_hwid)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(id, app.id, user.id, now, assignedBy, notes, Number(keyQuota) || 50, String(allowedPlans || 'all'), canResetHwid ? 1 : 0);

    this.addAuditLog({
      targetType: 'reseller',
      targetId: id,
      action: 'reseller.assigned',
      actor: assignedBy,
      details: `User ${user.username} assigned as reseller for "${app.name}" (Quota: ${keyQuota})`
    });

    return { id, created: true };
  },

  removeAppReseller(resellerAssignmentId, assignedBy = 'admin') {
    const row = db.prepare("SELECT * FROM app_resellers WHERE id = ?").get(resellerAssignmentId);
    if (!row) throw new Error('Reseller assignment not found');

    db.prepare("DELETE FROM app_resellers WHERE id = ?").run(resellerAssignmentId);

    this.addAuditLog({
      targetType: 'reseller',
      targetId: resellerAssignmentId,
      action: 'reseller.removed',
      actor: assignedBy,
      details: `Reseller removed from application`
    });
    return { success: true };
  },

  getResellerDashboard(userId) {
    const assignments = db.prepare(`
      SELECT r.*, a.name as app_name, a.slug as app_slug
      FROM app_resellers r
      JOIN applications a ON r.app_id = a.id
      WHERE r.user_id = ?
    `).all(userId);

    const apps = assignments.map(a => ({
      id: a.app_id,
      name: a.app_name,
      slug: a.app_slug,
      quota: a.key_quota,
      issued: a.keys_issued,
      allowedPlans: a.allowed_plans,
      canResetHwid: a.can_reset_hwid
    }));

    const licenses = db.prepare(`
      SELECT l.*, a.name as app_name
      FROM licenses l
      JOIN applications a ON l.app_id = a.id
      WHERE l.reseller_id = ?
      ORDER BY l.created_at DESC
    `).all(userId);

    const totalQuota = assignments.reduce((acc, a) => acc + (a.key_quota || 0), 0);
    const totalIssued = assignments.reduce((acc, a) => acc + (a.keys_issued || 0), 0);

    return {
      assignments,
      apps,
      licenses,
      stats: {
        totalQuota,
        totalIssued,
        remainingQuota: Math.max(0, totalQuota - totalIssued),
        activeLicenses: licenses.filter(l => l.status === 'active').length
      }
    };
  },

  resellerGenerateKey({ resellerUserId, userId, appId, plan = 'Standard', durationDays = 30, maxDevices = 1, notes = '', customerName = '' }) {
    const rUserId = resellerUserId || userId;
    const assignment = db.prepare("SELECT * FROM app_resellers WHERE user_id = ? AND app_id = ?").get(rUserId, appId);
    if (!assignment) throw new Error('You are not an authorized reseller for this application');

    if (assignment.keys_issued >= assignment.key_quota) {
      throw new Error(`Key generation quota exhausted (${assignment.keys_issued}/${assignment.key_quota}).`);
    }

    const segment = () => crypto.randomBytes(2).toString('hex').toUpperCase();
    const rawKey = `${segment()}-${segment()}-${segment()}-${segment()}`;
    const now = new Date();
    const expiresAt = new Date(now.getTime() + (Number(durationDays) || 30) * 24 * 60 * 60 * 1000).toISOString();
    const licId = `lic-${crypto.randomBytes(3).toString('hex')}`;

    db.prepare(`
      INSERT INTO licenses (id, key, app_id, customer_id, customer_name, plan, status, max_devices, duration_days, created_at, expires_at, notes, reseller_id)
      VALUES (?, ?, ?, NULL, ?, ?, 'active', ?, ?, ?, ?, ?, ?)
    `).run(licId, rawKey, appId, customerName || 'Reseller Customer', plan, maxDevices, durationDays, now.toISOString(), expiresAt, notes, rUserId);

    db.prepare("UPDATE app_resellers SET keys_issued = keys_issued + 1 WHERE id = ?").run(assignment.id);

    this.addAuditLog({
      targetType: 'license',
      targetId: rawKey,
      action: 'reseller.key_generated',
      actor: `Reseller:${rUserId}`,
      details: `Reseller generated key ${rawKey} (Remaining quota: ${assignment.key_quota - assignment.keys_issued - 1})`
    });

    return {
      success: true,
      key: rawKey,
      id: licId,
      expiresAt,
      remainingQuota: assignment.key_quota - assignment.keys_issued - 1
    };
  },

  getAppGetKeyConfig(appId) {
    const row = db.prepare("SELECT getkey_config FROM applications WHERE id = ? OR slug = ?").get(appId, appId);
    if (!row || !row.getkey_config) return null;
    try {
      return JSON.parse(row.getkey_config);
    } catch {
      return null;
    }
  },

  updateAppGetKeyConfig(appId, getkeyConfig, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const configJson = typeof getkeyConfig === 'object' && getkeyConfig !== null ? JSON.stringify(getkeyConfig) : null;
    db.prepare("UPDATE applications SET getkey_config = ? WHERE id = ?").run(configJson, app.id);

    this.addAuditLog({
      targetType: 'application',
      targetId: app.id,
      action: 'application.getkey_config_updated',
      actor: userId || 'User',
      details: `Updated Get Key monetization settings for "${app.name}"`
    });

    return { success: true, getkey_config: getkeyConfig };
  },

  logClientCrash(appIdOrData, maybeData = {}) {
    let data;
    if (typeof appIdOrData === 'string') {
      data = { ...maybeData, appId: appIdOrData };
    } else {
      data = appIdOrData || {};
    }
    const {
      appId,
      licenseKey = null,
      errorMessage,
      stackTrace = '',
      executor = 'Roblox Luau',
      platform = 'Windows',
      placeId = null,
      lineNumber = null,
      userIdentifier = null,
      ipAddress = '127.0.0.1'
    } = data;
    if (!appId) throw new Error('Parameter appId is required for crash log');
    if (!errorMessage) throw new Error('errorMessage is required');

    const app = db.prepare('SELECT id, name FROM applications WHERE id = ? OR slug = ?').get(appId, appId);
    if (!app) throw new Error('Application not found');

    const id = `crash-${crypto.randomBytes(4).toString('hex')}`;
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO client_crash_logs (
        id, app_id, license_key, error_message, stack_trace,
        executor, platform, place_id, line_number, user_identifier,
        ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      app.id,
      licenseKey ? String(licenseKey).trim() : null,
      String(errorMessage).slice(0, 2000),
      stackTrace ? String(stackTrace).slice(0, 10000) : null,
      executor ? String(executor).slice(0, 100) : 'Generic',
      platform ? String(platform).slice(0, 100) : 'Windows',
      placeId ? String(placeId).slice(0, 100) : null,
      lineNumber ? String(lineNumber).slice(0, 50) : null,
      userIdentifier ? String(userIdentifier).slice(0, 100) : null,
      ipAddress || '127.0.0.1',
      now
    );

    return { id, success: true, logged: true, created_at: now };
  },

  getAppCrashLogs(appId, userId = null, role = null, { limit = 50, offset = 0, executor = null, search = '' } = {}) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    let query = `SELECT * FROM client_crash_logs WHERE app_id = ?`;
    const params = [app.id];

    if (executor && executor !== 'all') {
      query += ` AND lower(executor) = lower(?)`;
      params.push(executor);
    }

    if (search && search.trim()) {
      query += ` AND (error_message LIKE ? OR stack_trace LIKE ? OR license_key LIKE ? OR user_identifier LIKE ?)`;
      const term = `%${search.trim()}%`;
      params.push(term, term, term, term);
    }

    query += ` ORDER BY created_at DESC LIMIT ? OFFSET ?`;
    params.push(Math.max(1, Math.min(200, Number(limit) || 50)), Math.max(0, Number(offset) || 0));

    const crashes = db.prepare(query).all(...params);

    const totalCount = db.prepare(`SELECT COUNT(*) as c FROM client_crash_logs WHERE app_id = ?`).get(app.id).c;
    const nowMs = Date.now();
    const dayAgoIso = new Date(nowMs - 24 * 60 * 60 * 1000).toISOString();
    const count24h = db.prepare(`SELECT COUNT(*) as c FROM client_crash_logs WHERE app_id = ? AND created_at >= ?`).get(app.id, dayAgoIso).c;

    const executorStats = db.prepare(`
      SELECT executor, COUNT(*) as count
      FROM client_crash_logs
      WHERE app_id = ?
      GROUP BY executor
      ORDER BY count DESC
      LIMIT 10
    `).all(app.id);

    return {
      crashes,
      totalCount,
      count24h,
      executorStats
    };
  },

  clearAppCrashLogs(appId, userId = null, role = null) {
    const app = this.getApplicationById(appId, userId, role);
    if (!app) throw new Error('Application not found or access denied');

    const count = db.prepare('SELECT COUNT(*) as c FROM client_crash_logs WHERE app_id = ?').get(app.id).c;
    db.prepare('DELETE FROM client_crash_logs WHERE app_id = ?').run(app.id);

    this.addAuditLog({
      targetType: 'application',
      targetId: app.id,
      action: 'application.crashes_cleared',
      actor: userId || 'User',
      details: `Cleared crash logs for "${app.name}" (${count} entries removed)`
    });

    return { success: true, cleared: true, count, clearedCount: count };
  },

  adminGetClientAccounts() {
    return db.prepare(`
      SELECT
        ca.id,
        ca.app_id,
        ca.username,
        ca.password_enc,
        ca.license_id,
        ca.hwid,
        ca.discord_id,
        ca.discord_username,
        ca.discord_avatar,
        ca.status,
        ca.created_at,
        ca.last_login_at,
        l.key AS license_key,
        l.plan AS license_plan,
        l.status AS license_status,
        l.expires_at AS license_expires_at,
        l.last_ip AS last_ip,
        l.last_country AS last_country,
        a.name AS app_name
      FROM client_accounts ca
      LEFT JOIN licenses l ON l.id = ca.license_id
      LEFT JOIN applications a ON a.id = ca.app_id
      ORDER BY COALESCE(ca.last_login_at, ca.created_at) DESC
    `).all().map(({ password_enc, ...rest }) => ({
      ...rest,
      password: decryptPassword(password_enc)
    }));
  },

  adminSetClientAccountPassword(accountId, newPassword) {
    const rawPass = String(newPassword || '');
    if (rawPass.length < 4) throw new Error('Password must be at least 4 characters');
    const acc = db.prepare('SELECT id, username FROM client_accounts WHERE id = ?').get(accountId);
    if (!acc) throw new Error('Loader account not found');
    const { hash, salt } = hashPassword(rawPass);
    const passEnc = encryptPassword(rawPass);
    db.prepare('UPDATE client_accounts SET password_hash = ?, password_salt = ?, password_enc = ? WHERE id = ?')
      .run(hash, salt, passEnc, accountId);
    return { success: true, accountId, username: acc.username };
  },

  adminResetClientAccountHwid(accountId) {
    const acc = db.prepare('SELECT id, hwid, license_id, username FROM client_accounts WHERE id = ?').get(accountId);
    if (!acc) throw new Error('Loader account not found');
    db.prepare('UPDATE client_accounts SET hwid = NULL WHERE id = ?').run(accountId);
    if (acc.license_id) {
      db.prepare('DELETE FROM devices WHERE license_id = ?').run(acc.license_id);
    }
    return { success: true, accountId, previousHwid: acc.hwid || null, username: acc.username };
  },

  adminSetClientAccountStatus(accountId, status) {
    const allowed = ['active', 'banned', 'frozen'];
    const next = allowed.includes(status) ? status : 'active';
    const acc = db.prepare('SELECT id, username, hwid FROM client_accounts WHERE id = ?').get(accountId);
    if (!acc) throw new Error('Loader account not found');
    db.prepare('UPDATE client_accounts SET status = ? WHERE id = ?').run(next, accountId);
    return { success: true, accountId, status: next, username: acc.username, hwid: acc.hwid || null };
  },

  adminDeleteClientAccount(accountId) {
    const acc = db.prepare('SELECT id, username FROM client_accounts WHERE id = ?').get(accountId);
    if (!acc) throw new Error('Loader account not found');
    db.prepare('DELETE FROM client_accounts WHERE id = ?').run(accountId);
    return { success: true, accountId, username: acc.username };
  },

  adminExtendLicenseDays(licenseId, days) {
    const lic = db.prepare('SELECT id, key, expires_at, status FROM licenses WHERE id = ?').get(licenseId);
    if (!lic) throw new Error('License not found');
    const addDays = Math.max(1, Math.min(3650, parseInt(days, 10) || 30));
    const baseMs = Math.max(Date.now(), new Date(lic.expires_at || Date.now()).getTime() || Date.now());
    const nextExpires = new Date(baseMs + addDays * 24 * 60 * 60 * 1000).toISOString();
    db.prepare("UPDATE licenses SET expires_at = ?, status = CASE WHEN status = 'expired' THEN 'active' ELSE status END WHERE id = ?")
      .run(nextExpires, licenseId);
    return { success: true, licenseId, key: lic.key, expires_at: nextExpires, addedDays: addDays };
  }

};

sqlOps.ensureDefaultPaymentMethods();
sqlOps.ensureDefaultPricing();
sqlOps.ensureDefaultSecurityEvents();
sqlOps.ensureDefaultImportantPeople();

module.exports = {
  db,
  sqlOps,
  CONFIG_SCHEMA,
  hashPassword,
  verifyPassword
};
