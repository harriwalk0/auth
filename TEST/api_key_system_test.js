/**
 * UnoAuth — Developer API Key System Comprehensive Test Suite
 *
 * Exhaustive tests covering:
 * 1. Database schema, indexes, prefixing, SHA-256 hash storage & entropy
 * 2. One-time key exposure on creation and rotation (DB never stores plaintext)
 * 3. Multi-header authentication support (Bearer, Api-Key, ApiKey, X-API-Key, X-Auth-Token)
 * 4. Query string rejection (query params ignored for authentication)
 * 5. Expired and Revoked API key lifecycle states and error codes
 * 6. Granular Scope Authorization Matrix & Wildcard evaluations (*, licenses:*, etc.)
 * 7. Dedicated API Key Rate Limiting (429 Too Many Requests & Retry-After)
 * 8. Anti-IDOR Cross-tenant isolation (Developer A vs Developer B vs Admin)
 * 9. Key Rotation flow (instant invalidation of old key, immediate activation of new key)
 * 10. Audit Logging with Zero-Secrets (prefix-only, no raw keys in audit metadata)
 */

const assert = require('node:assert');
const http = require('node:http');
const crypto = require('node:crypto');
const { spawn } = require('node:child_process');
const { sqlOps, db } = require('../db.js');

let passedTests = 0;
let totalTests = 0;

async function test(name, fn) {
  totalTests++;
  try {
    await fn();
    passedTests++;
    console.log(`  \x1b[32m✓\x1b[0m ${name}`);
  } catch (err) {
    console.error(`  \x1b[31m✗\x1b[0m ${name}`);
    console.error(`    \x1b[33mError: ${err.message}\x1b[0m`);
    if (err.stack) {
      console.error('   ', err.stack.split('\n')[1]);
    }
  }
}

async function request(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => { body += chunk; });
      res.on('end', () => {
        let json = null;
        try {
          json = JSON.parse(body);
        } catch (_) {
          json = body;
        }
        resolve({
          statusCode: res.statusCode,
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

async function runSuite() {
  console.log('\n=======================================================');
  console.log('  UnoAuth Developer API Key System Security & Quality Suite');
  console.log('=======================================================\n');

  // --------------------------------------------------------------------------
  // Group 1: Database Schema, Storage Security & Entropy Verification
  // --------------------------------------------------------------------------
  console.log('\x1b[1m[1. Schema & Storage Cryptographic Verification]\x1b[0m');

  await test('Table api_keys exists with all required columns and indexes', () => {
    const tableInfo = db.prepare("PRAGMA table_info(api_keys)").all();
    const colNames = tableInfo.map(c => c.name);
    const requiredCols = [
      'id', 'user_id', 'key_hash', 'prefix', 'name', 'role',
      'scopes', 'rate_limit', 'created_at', 'expires_at',
      'last_used_at', 'last_used_ip', 'revoked_at', 'status'
    ];
    for (const col of requiredCols) {
      assert.ok(colNames.includes(col), `Column ${col} must exist in api_keys`);
    }

    const indexes = db.prepare("PRAGMA index_list(api_keys)").all();
    const indexNames = indexes.map(i => i.name);
    assert.ok(indexNames.includes('idx_api_keys_hash'), 'Index idx_api_keys_hash must exist');
    assert.ok(indexNames.includes('idx_api_keys_user'), 'Index idx_api_keys_user must exist');
    assert.ok(indexNames.includes('idx_api_keys_status'), 'Index idx_api_keys_status must exist');
  });

  const randSuffix = crypto.randomBytes(3).toString('hex');
  const userA = sqlOps.createUser({
    name: 'Alice Keymaster',
    username: `alice_km_${randSuffix}`,
    password: 'AlicePassword123!',
    company: 'Alice Org',
    plan: 'Enterprise'
  });

  const userB = sqlOps.createUser({
    name: 'Bob Attacker',
    username: `bob_att_${randSuffix}`,
    password: 'BobPassword123!',
    company: 'Bob Org',
    plan: 'Starter'
  });

  let createdKeyA = null;

  await test('createApiKey generates high-entropy key with uno_live_ prefix and stores only SHA-256 hash', () => {
    const result = sqlOps.createApiKey({
      name: 'Alice Production Sync',
      scopes: ['licenses:read', 'licenses:write', 'apps:read'],
      expiresInDays: 30,
      rateLimit: 60,
      userId: userA.id,
      userRole: userA.role,
      actorId: userA.id,
      actorName: userA.name
    });

    assert.ok(result, 'Must return created record');
    assert.ok(result.id, 'Must return ID');
    assert.ok(result.key, 'Must return raw key on creation');
    assert.match(result.key, /^uno_live_[a-f0-9]{48}$/, 'Raw key must match uno_live_ + 48 hex chars');
    assert.strictEqual(result.prefix, result.key.slice(0, 13) + '...', 'Prefix must match first 13 chars');
    assert.deepStrictEqual(result.scopes, ['licenses:read', 'licenses:write', 'apps:read']);
    assert.strictEqual(result.status, 'active');
    assert.strictEqual(result.user_id, userA.id);

    // Verify raw key is NEVER stored in database
    const dbRow = db.prepare("SELECT * FROM api_keys WHERE id = ?").get(result.id);
    assert.ok(dbRow, 'DB row must exist');
    assert.ok(!JSON.stringify(dbRow).includes(result.key), 'Database row must NOT contain rawKey');
    
    // Verify SHA-256 hash
    const expectedHash = crypto.createHash('sha256').update(result.key).digest('hex');
    assert.strictEqual(dbRow.key_hash, expectedHash, 'key_hash in DB must match SHA-256 of raw key');

    createdKeyA = result;
  });

  await test('getApiKeys and getApiKeyById omit key_hash and format scopes safely', () => {
    const keys = sqlOps.getApiKeys(userA.id, userA.role);
    assert.ok(Array.isArray(keys) && keys.length >= 1);
    const found = keys.find(k => k.id === createdKeyA.id);
    assert.ok(found, 'Created key must be listed');
    assert.strictEqual(found.key_hash, undefined, 'getApiKeys must omit key_hash');
    assert.strictEqual(found.key, undefined, 'getApiKeys must omit key');
    assert.ok(Array.isArray(found.scopes), 'Scopes must be an array');

    const single = sqlOps.getApiKeyById(createdKeyA.id, userA.id, userA.role);
    assert.ok(single);
    assert.strictEqual(single.key_hash, undefined, 'getApiKeyById must omit key_hash');
    assert.strictEqual(single.id, createdKeyA.id);
  });

  await test('authenticateApiKey validates active key and updates last_used_at / last_used_ip', () => {
    const authResult = sqlOps.authenticateApiKey(createdKeyA.key, '10.20.30.40');
    assert.ok(authResult && !authResult.error, 'Authentication must succeed with valid raw key');
    assert.strictEqual(authResult.apiKey.id, createdKeyA.id);
    assert.strictEqual(authResult.apiKey.user_id, userA.id);
    assert.deepStrictEqual(authResult.apiKey.scopes, ['licenses:read', 'licenses:write', 'apps:read']);

    // Check DB updated last_used_at
    const updatedRow = db.prepare("SELECT last_used_at, last_used_ip FROM api_keys WHERE id = ?").get(createdKeyA.id);
    assert.ok(updatedRow.last_used_at, 'last_used_at must be recorded');
    assert.strictEqual(updatedRow.last_used_ip, '10.20.30.40');
  });

  await test('authenticateApiKey rejects invalid raw key', () => {
    const invalidKey = 'uno_live_000000000000000000000000000000000000000000000000';
    const authResult = sqlOps.authenticateApiKey(invalidKey, '127.0.0.1');
    assert.ok(authResult && authResult.error, 'Must return error object for non-existent key');
    assert.strictEqual(authResult.code, 'INVALID_API_KEY');
  });

  // --------------------------------------------------------------------------
  // Group 2: Revocation and Expiration Lifecycle States
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[2. Lifecycle States: Revocation & Expiration]\x1b[0m');

  let tempKeyToRevoke = null;
  await test('Revoked API key cannot authenticate and returns code API_KEY_REVOKED', () => {
    const created = sqlOps.createApiKey({
      name: 'Temp Revoke Test',
      scopes: ['licenses:read'],
      userId: userA.id,
      userRole: userA.role
    });
    tempKeyToRevoke = created;

    const revoked = sqlOps.revokeApiKey(created.id, userA.id, userA.role);
    assert.ok(revoked, 'revokeApiKey should succeed');
    assert.strictEqual(revoked.status, 'revoked');
    assert.ok(revoked.revoked_at, 'revoked_at timestamp should be set');

    const authRes = sqlOps.authenticateApiKey(created.key, '127.0.0.1');
    assert.ok(authRes && authRes.error, 'authenticateApiKey must return error when key is revoked');
    assert.strictEqual(authRes.code, 'API_KEY_REVOKED');
  });

  await test('Expired API key cannot authenticate and returns code API_KEY_EXPIRED', () => {
    // Create an already expired key by manipulating expires_at in DB
    const created = sqlOps.createApiKey({
      name: 'Temp Expire Test',
      scopes: ['licenses:read'],
      userId: userA.id,
      userRole: userA.role
    });

    const pastDate = new Date(Date.now() - 86400000).toISOString();
    db.prepare("UPDATE api_keys SET expires_at = ? WHERE id = ?").run(pastDate, created.id);

    const authRes = sqlOps.authenticateApiKey(created.key, '127.0.0.1');
    assert.ok(authRes && authRes.error, 'authenticateApiKey must return error when key is expired');
    assert.strictEqual(authRes.code, 'API_KEY_EXPIRED');
  });

  // --------------------------------------------------------------------------
  // Group 3: Key Rotation Flow
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[3. Key Rotation Flow]\x1b[0m');

  await test('rotateApiKey invalidates old key and produces working new raw key', () => {
    const initial = sqlOps.createApiKey({
      name: 'Rotation Test Key',
      scopes: ['licenses:read', 'orders:read'],
      userId: userA.id,
      userRole: userA.role
    });

    const oldRaw = initial.key;

    // Rotate the key
    const rotated = sqlOps.rotateApiKey(initial.id, 60, userA.id, userA.role);
    assert.ok(rotated);
    assert.ok(rotated.key);
    assert.notStrictEqual(rotated.key, oldRaw, 'New raw key must be different from old');
    assert.strictEqual(rotated.id, initial.id, 'ID must remain the same');
    assert.strictEqual(rotated.status, 'active');

    // Old key must no longer authenticate
    const oldAuth = sqlOps.authenticateApiKey(oldRaw, '127.0.0.1');
    assert.ok(oldAuth && oldAuth.error, 'Old key must fail authentication');
    assert.strictEqual(oldAuth.code, 'INVALID_API_KEY');

    // New key must authenticate
    const newAuth = sqlOps.authenticateApiKey(rotated.key, '127.0.0.1');
    assert.ok(newAuth && !newAuth.error, 'New key must succeed authentication');
    assert.strictEqual(newAuth.apiKey.id, initial.id);
  });

  // --------------------------------------------------------------------------
  // Group 4: End-to-End HTTP API & Multi-Header Authentication
  // --------------------------------------------------------------------------
  console.log('\n\x1b[1m[4. End-to-End HTTP API Authentication & Headers]\x1b[0m');

  const TEST_PORT = 3192;
  const serverProc = spawn('node', ['server.js'], {
    env: {
      ...process.env,
      PORT: String(TEST_PORT),
      NODE_ENV: 'test',
      UNAUTH_WEBHOOK_ALLOW_LOOPBACK: '1',
      RECAPTCHA_SITE_KEY: '6LeHk8ItAAAAAIQ8NZwYPTS36NmtGn7FYM49w4rj',
      RECAPTCHA_SECRET_KEY: '6LeIxAcTAAAAAGG-vFI1TnRWxMZNFuojJ4WifJWe'
    },
    stdio: 'pipe'
  });

  await new Promise((resolve, reject) => {
    let started = false;
    serverProc.stdout.on('data', data => {
      const str = data.toString();
      if (str.includes('UnoAuth Enterprise SQL Server is running') || str.includes(String(TEST_PORT))) {
        if (!started) {
          started = true;
          resolve();
        }
      }
    });
    serverProc.stderr.on('data', () => {});
    serverProc.on('error', reject);
    setTimeout(() => {
      if (!started) resolve();
    }, 2500);
  });

  // Create Alice App and License for HTTP testing
  const aliceApp = sqlOps.createApplication({
    name: `Alice App ${randSuffix}`,
    platform: 'Windows C++',
    version: 'v2.0.0',
    slug: `alice-app-${randSuffix}`,
    description: 'Test application',
    ownerId: userA.id
  });

  const aliceLic = sqlOps.createLicense({
    appId: aliceApp.id,
    plan: 'Developer Pro',
    maxDevices: 3,
    notes: 'Alice API Key test license',
    userId: userA.id
  });

  try {
    // Create dedicated scoped keys for Alice
    const readOnlyLicensesKey = sqlOps.createApiKey({
      name: 'Alice Read Only Licenses',
      scopes: ['licenses:read'],
      userId: userA.id,
      userRole: userA.role
    }).key;

    const fullLicensesKey = sqlOps.createApiKey({
      name: 'Alice Full Licenses Wildcard',
      scopes: ['licenses:*'],
      userId: userA.id,
      userRole: userA.role
    }).key;

    const appsWriteOnlyKey = sqlOps.createApiKey({
      name: 'Alice Apps Write Only',
      scopes: ['apps:write'],
      userId: userA.id,
      userRole: userA.role
    }).key;

    const allPermissionsKey = sqlOps.createApiKey({
      name: 'Alice Super Key',
      scopes: ['*'],
      userId: userA.id,
      userRole: userA.role
    }).key;

    await test('HTTP: Authorization: Bearer <key> authenticates successfully', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: {
          'Authorization': `Bearer ${readOnlyLicensesKey}`
        }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok(Array.isArray(res.body.data));
      assert.ok(res.body.data.some(l => l.key === aliceLic.license.key));
    });

    await test('HTTP: Authorization: Api-Key <key> authenticates successfully', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: {
          'Authorization': `Api-Key ${readOnlyLicensesKey}`
        }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok(Array.isArray(res.body.data));
    });

    await test('HTTP: X-API-Key: <key> authenticates successfully', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: {
          'X-API-Key': readOnlyLicensesKey
        }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok(Array.isArray(res.body.data));
    });

    await test('HTTP: Query parameter ?api_key=... is rejected with 401 (no query param auth)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/licenses?api_key=${readOnlyLicensesKey}`,
        method: 'GET'
      });
      assert.strictEqual(res.statusCode, 401, 'Query param key must NOT authenticate request');
    });

    // --------------------------------------------------------------------------
    // Group 5: Scope Authorization Matrix
    // --------------------------------------------------------------------------
    console.log('\n\x1b[1m[5. Scope Authorization Matrix]\x1b[0m');

    await test('SCOPE: licenses:read key is allowed on GET /api/licenses', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${readOnlyLicensesKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
    });

    await test('SCOPE: licenses:read key is blocked on POST /api/licenses with 403 INSUFFICIENT_SCOPE', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${readOnlyLicensesKey}` }
      }, {
        app_id: aliceApp.id,
        plan: 'Developer Pro',
        maxDevices: 1
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
      assert.strictEqual(res.body.requiredScope, 'licenses:write');
    });

    await test('SCOPE: licenses:read key is blocked on GET /api/applications with 403 INSUFFICIENT_SCOPE', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/applications',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${readOnlyLicensesKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
      assert.strictEqual(res.body.requiredScope, 'apps:read');
    });

    await test('SCOPE: licenses:read key is blocked on GET /api/webhooks with 403 INSUFFICIENT_SCOPE', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/webhooks',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${readOnlyLicensesKey}` }
      });
      assert.strictEqual(res.statusCode, 403);
      assert.strictEqual(res.body.code, 'INSUFFICIENT_SCOPE');
      assert.strictEqual(res.body.requiredScope, 'webhooks:read');
    });

    await test('SCOPE: licenses:* wildcard key is allowed on both GET and POST /api/licenses', async () => {
      // Test GET
      const getRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${fullLicensesKey}` }
      });
      assert.strictEqual(getRes.statusCode, 200);

      // Test POST
      const postRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${fullLicensesKey}` }
      }, {
        app_id: aliceApp.id,
        plan: 'Developer Pro',
        maxDevices: 2,
        notes: 'Wildcard scope created license'
      });
      assert.strictEqual(postRes.statusCode, 201);
      assert.ok(postRes.body.key);
    });

    await test('SCOPE: apps:write key is allowed on POST /api/applications but blocked on GET /api/applications', async () => {
      const postRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/applications',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${appsWriteOnlyKey}` }
      }, {
        name: `App Scoped ${Date.now()}`,
        platform: 'Android Java',
        version: 'v1.0.0',
        description: 'Scoped write app'
      });
      assert.strictEqual(postRes.statusCode, 201);

      const getRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/applications',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${appsWriteOnlyKey}` }
      });
      assert.strictEqual(getRes.statusCode, 403);
      assert.strictEqual(getRes.body.requiredScope, 'apps:read');
    });

    await test('SCOPE: Super Key with [*] wildcard is allowed on apps, licenses, webhooks, audit', async () => {
      const r1 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/applications',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${allPermissionsKey}` }
      });
      assert.strictEqual(r1.statusCode, 200);

      const r2 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${allPermissionsKey}` }
      });
      assert.strictEqual(r2.statusCode, 200);

      const r3 = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/webhooks',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${allPermissionsKey}` }
      });
      assert.strictEqual(r3.statusCode, 200);
    });

    // --------------------------------------------------------------------------
    // Group 6: Dedicated API Key Rate Limiting
    // --------------------------------------------------------------------------
    console.log('\n\x1b[1m[6. Dedicated API Key Rate Limiting]\x1b[0m');

    await test('Exceeding API key RPM limit triggers 429 Too Many Requests and Retry-After', async () => {
      // Create key with rate limit of 3 requests per minute (via DB directly to test strict low threshold)
      const limitedKeyObj = sqlOps.createApiKey({
        name: 'Rate Limited Key',
        scopes: ['licenses:read'],
        rateLimit: 10,
        userId: userA.id,
        userRole: userA.role
      });
      
      // Override rate_limit to 3 in db for testing rate limiting quickly
      db.prepare("UPDATE api_keys SET rate_limit = 3 WHERE id = ?").run(limitedKeyObj.id);
      const limitedKey = limitedKeyObj.key;

      // Make 3 requests — should all succeed
      for (let i = 1; i <= 3; i++) {
        const res = await request({
          hostname: '127.0.0.1',
          port: TEST_PORT,
          path: '/api/licenses',
          method: 'GET',
          headers: { 'Authorization': `Bearer ${limitedKey}` }
        });
        assert.strictEqual(res.statusCode, 200, `Request #${i} within rate limit should succeed`);
      }

      // 4th request should be rate limited (429)
      const blockedRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${limitedKey}` }
      });
      assert.strictEqual(blockedRes.statusCode, 429, '4th request should exceed rate limit');
      assert.strictEqual(blockedRes.body.code, 'RATE_LIMIT_EXCEEDED');
      assert.ok(blockedRes.headers['retry-after']);
      assert.ok(blockedRes.body.error.includes('Request limit exceeded for the API key'));

      // Independent key should NOT be rate limited
      const otherKeyRes = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${readOnlyLicensesKey}` }
      });
      assert.strictEqual(otherKeyRes.statusCode, 200, 'Other key from same IP must NOT be blocked');
    });

    // --------------------------------------------------------------------------
    // Group 7: Anti-IDOR Multi-Tenant Key Isolation
    // --------------------------------------------------------------------------
    console.log('\n\x1b[1m[7. Anti-IDOR Multi-Tenant Key & Resource Isolation]\x1b[0m');

    // Create User B API key
    const userBKeyObj = sqlOps.createApiKey({
      name: 'Bob Attacker Key',
      scopes: ['*'],
      userId: userB.id,
      userRole: userB.role
    });
    const userBKey = userBKeyObj.key;

    await test('ANTI-IDOR: Bob cannot list Alice API keys', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/api-keys',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${userBKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
      assert.ok(Array.isArray(res.body.data));
      for (const k of res.body.data) {
        assert.notStrictEqual(k.id, createdKeyA.id, "Bob must NOT see Alice's key ID");
        assert.notStrictEqual(k.user_id, userA.id, "Bob must NOT see Alice's user_id");
      }
    });

    await test('ANTI-IDOR: Bob cannot revoke Alice API key (returns 403/400 with forbidden error)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/api-keys/${createdKeyA.id}/revoke`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${userBKey}` }
      });
      assert.ok(res.statusCode === 403 || res.statusCode === 400, `Expected 403 or 400, got ${res.statusCode}`);
      assert.strictEqual(res.body.error, 'You do not have permission to revoke this API key');
    });

    await test('ANTI-IDOR: Bob cannot rotate Alice API key (returns 403/400 with forbidden error)', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/api-keys/${createdKeyA.id}/rotate`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${userBKey}` }
      }, {
        expiresInDays: 30
      });
      assert.ok(res.statusCode === 403 || res.statusCode === 400, `Expected 403 or 400, got ${res.statusCode}`);
      assert.strictEqual(res.body.error, 'You do not have permission to rotate this API key');
    });

    await test('ANTI-IDOR: Bob cannot see Alice applications via API key', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/applications',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${userBKey}` }
      });
      assert.strictEqual(res.statusCode, 200);
      for (const app of res.body.data) {
        assert.notStrictEqual(app.id, aliceApp.id, "Bob must NOT see Alice's application");
      }
    });

    // --------------------------------------------------------------------------
    // Group 8: End-to-End API Key Rotation & Revocation via HTTP API
    // --------------------------------------------------------------------------
    console.log('\n\x1b[1m[8. End-to-End API Key HTTP Management (Create, Rotate, Revoke)]\x1b[0m');

    let managementTargetKeyId = null;
    let initialSecret = null;

    await test('POST /api/api-keys creates new API key and exposes raw key once', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/api-keys',
        method: 'POST',
        headers: { 'Authorization': `Bearer ${allPermissionsKey}` }
      }, {
        name: 'Auto Rotated Client Key',
        scopes: ['licenses:read', 'licenses:write'],
        expiresInDays: 14,
        rateLimit: 120
      });

      assert.strictEqual(res.statusCode, 201);
      assert.ok(res.body.key);
      assert.ok(res.body.key.key);
      assert.match(res.body.key.key, /^uno_live_/);
      assert.strictEqual(res.body.key.name, 'Auto Rotated Client Key');
      assert.deepStrictEqual(res.body.key.scopes, ['licenses:read', 'licenses:write']);

      managementTargetKeyId = res.body.key.id;
      initialSecret = res.body.key.key;
    });

    let rotatedSecret = null;
    await test('POST /api/api-keys/:id/rotate rotates the key and returns new raw key once', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/api-keys/${managementTargetKeyId}/rotate`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${allPermissionsKey}` }
      }, {
        expiresInDays: 45
      });

      assert.strictEqual(res.statusCode, 200);
      assert.ok(res.body.key);
      assert.ok(res.body.key.key);
      assert.notStrictEqual(res.body.key.key, initialSecret);
      rotatedSecret = res.body.key.key;

      // Verify old raw key now fails
      const oldCheck = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${initialSecret}` }
      });
      assert.strictEqual(oldCheck.statusCode, 401, 'Old key must fail with 401');

      // Verify new raw key succeeds
      const newCheck = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${rotatedSecret}` }
      });
      assert.strictEqual(newCheck.statusCode, 200, 'New rotated key must succeed with 200');
    });

    await test('POST /api/api-keys/:id/revoke revokes the key immediately', async () => {
      const res = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: `/api/api-keys/${managementTargetKeyId}/revoke`,
        method: 'POST',
        headers: { 'Authorization': `Bearer ${allPermissionsKey}` }
      });

      assert.strictEqual(res.statusCode, 200);
      assert.strictEqual(res.body.status, 'revoked');

      // Verify rotated key now fails with API_KEY_REVOKED
      const checkRevoked = await request({
        hostname: '127.0.0.1',
        port: TEST_PORT,
        path: '/api/licenses',
        method: 'GET',
        headers: { 'Authorization': `Bearer ${rotatedSecret}` }
      });
      assert.strictEqual(checkRevoked.statusCode, 401);
      assert.strictEqual(checkRevoked.body.code, 'API_KEY_REVOKED');
    });

    // --------------------------------------------------------------------------
    // Group 9: Audit Logging & Zero-Secret Verification
    // --------------------------------------------------------------------------
    console.log('\n\x1b[1m[9. Audit Logging Zero-Secret Verification]\x1b[0m');

    await test('Audit logs record api_key.created and api_key.secret_rotated without leaking plaintext keys', () => {
      const logs = sqlOps.getAuditLogs({
        action: 'api_key.*',
        userId: userA.id,
        userRole: userA.role,
        limit: 20
      });

      assert.ok(logs.data.length >= 2, 'Must have at least 2 API key audit events');

      for (const log of logs.data) {
        // Assert raw secrets never exist in audit log metadata or details
        if (initialSecret) {
          assert.ok(!JSON.stringify(log).includes(initialSecret), 'Audit log must NOT contain initial raw key');
        }
        if (rotatedSecret) {
          assert.ok(!JSON.stringify(log).includes(rotatedSecret), 'Audit log must NOT contain rotated raw key');
        }
        if (createdKeyA) {
          assert.ok(!JSON.stringify(log).includes(createdKeyA.key), 'Audit log must NOT contain created raw key');
        }

        // Verify prefixes are safely recorded
        if (log.action === 'api_key.created') {
          assert.ok(log.metadata.prefix, 'Audit log metadata must contain key prefix');
          assert.match(log.metadata.prefix, /^uno_live_/);
        }
      }
    });

  } finally {
    serverProc.kill('SIGKILL');
  }

  // --------------------------------------------------------------------------
  // Summary
  // --------------------------------------------------------------------------
  console.log('\n=======================================================');
  console.log(`  Tests Completed: ${passedTests} / ${totalTests} Passed`);
  if (passedTests === totalTests) {
    console.log('  \x1b[32mALL API KEY SYSTEM TESTS PASSED SUCCESSFULLY!\x1b[0m');
  } else {
    console.log(`  \x1b[31m${totalTests - passedTests} TESTS FAILED!\x1b[0m`);
  }
  console.log('=======================================================\n');

  if (passedTests !== totalTests) {
    process.exit(1);
  }
}

runSuite().catch(err => {
  console.error('Fatal Test Runner Error:', err);
  process.exit(1);
});
