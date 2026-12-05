'use strict';
/**
 * UnoAuth Webhooks — SSRF protection + safe HTTP delivery.
 *
 * A user-controlled webhook URL must NEVER be fetched blindly. This module:
 *  1. Allows only http/https schemes (blocks file://, ftp://, javascript://, data://, etc.)
 *  2. Rejects dangerous hostnames BEFORE any DNS/network activity.
 *  3. Resolves DNS and validates EVERY resolved IP (v4+v6) against blocklists.
 *  4. Pins the connection to a validated IP (custom `lookup`) to defeat DNS rebinding.
 *  5. Follows redirects MANUALLY (max 3), re-validating each hop (redirect-SSRF safe).
 *  6. Enforces a reasonable timeout and response size cap.
 *
 * Blocked: localhost, 127.0.0.0/8, ::1, private IPv4/IPv6, link-local,
 * cloud metadata endpoints, internal/reserved hostnames, non-HTTP(S) schemes.
 */

const dns = require('node:dns').promises;
const http = require('node:http');
const https = require('node:https');
const net = require('node:net');

const DEFAULT_TIMEOUT_MS = 10000;
const MAX_REDIRECTS = 3;
const MAX_RESPONSE_BYTES = 512 * 1024; // 512 KiB preview cap

// Well-known cloud metadata IPs that must never be contacted.
const METADATA_IPV4 = new Set([
  '169.254.169.254', // AWS/GCP/Azure link-local metadata
  '100.100.100.200', // Alibaba Cloud metadata
  '192.0.0.192', // Oracle Cloud metadata (some regions)
]);

const METADATA_HOSTNAMES = new Set([
  'metadata.google.internal',
  'metadata.google.com',
  'metadata.goog',
  'instance-data',
  'instance-data.compute.internal',
  'metadata.azure.com',
  'metadata.aws.internal',
]);

const BLOCKED_TLDS = new Set(['localhost', 'local', 'internal', 'lan', 'home', 'corp', 'intranet', 'invalid', 'test']);

function allowPrivateOverride() {
  // Test-only escape hatch. Production must NOT set this.
  return (
    process.env.UNAUTH_WEBHOOK_ALLOW_PRIVATE === '1' ||
    process.env.UNAUTH_WEBHOOK_ALLOW_LOOPBACK === '1'
  );
}

function ipv4ToInt(ip) {
  const parts = ip.split('.').map((p) => Number(p));
  if (parts.length !== 4 || parts.some((p) => !Number.isInteger(p) || p < 0 || p > 255)) return null;
  return ((parts[0] * 256 + parts[1]) * 256 + parts[2]) * 256 + parts[3];
}

function inCidr(ip, cidr) {
  const [base, bitsStr] = cidr.split('/');
  const bits = Number(bitsStr);
  const ipInt = ipv4ToInt(ip);
  const baseInt = ipv4ToInt(base);
  if (ipInt === null || baseInt === null) return false;
  if (bits === 0) return true;
  const mask = bits === 32 ? 0xffffffff : (0xffffffff << (32 - bits)) >>> 0;
  return ((ipInt & mask) >>> 0) === ((baseInt & mask) >>> 0);
}

// IPv4 ranges that must never receive webhook traffic.
const BLOCKED_IPV4_CIDRS = [
  '0.0.0.0/8', // software scope / unspecified
  '10.0.0.0/8', // RFC1918 private
  '100.64.0.0/10', // CGNAT shared space
  '127.0.0.0/8', // loopback
  '169.254.0.0/16', // link-local (incl. cloud metadata)
  '172.16.0.0/12', // RFC1918 private
  '192.0.0.0/24', // IETF reserved
  '192.0.2.0/24', // TEST-NET-1 documentation
  '192.168.0.0/16', // RFC1918 private
  '198.18.0.0/15', // benchmarking
  '198.51.100.0/24', // TEST-NET-2 documentation
  '203.0.113.0/24', // TEST-NET-3 documentation
  '224.0.0.0/4', // multicast
  '240.0.0.0/4', // reserved
  '255.255.255.255/32', // broadcast
];

function isBlockedIPv4(ip) {
  if (METADATA_IPV4.has(ip)) return 'cloud metadata IP';
  for (const cidr of BLOCKED_IPV4_CIDRS) {
    if (inCidr(ip, cidr)) {
      if (cidr === '127.0.0.0/8' && allowPrivateOverride()) {
        continue;
      }
      return `blocked range ${cidr}`;
    }
  }
  return null;
}

function expandIPv6(ip) {
  // Expand :: shorthand to 8 hextets. Returns array of 8 numbers or null.
  try {
    let head = '';
    let tail = '';
    if (ip.includes('::')) {
      const idx = ip.indexOf('::');
      head = ip.slice(0, idx);
      tail = ip.slice(idx + 2);
    } else {
      head = ip;
    }
    const headParts = head ? head.split(':') : [];
    const tailParts = tail ? tail.split(':') : [];
    // Handle embedded IPv4 (e.g. ::ffff:1.2.3.4)
    const parsePart = (p) => {
      if (p.includes('.')) {
        const n = ipv4ToInt(p);
        if (n === null) return null;
        return [(n >>> 16) & 0xffff, n & 0xffff];
      }
      if (!/^[0-9a-fA-F]{0,4}$/.test(p)) return null;
      return [parseInt(p || '0', 16)];
    };
    let nums = [];
    for (const p of headParts) {
      const v = parsePart(p);
      if (!v) return null;
      nums.push(...v);
    }
    const tailNums = [];
    for (const p of tailParts) {
      const v = parsePart(p);
      if (!v) return null;
      tailNums.push(...v);
    }
    const zeros = 8 - nums.length - tailNums.length;
    if (zeros < 0) return null;
    nums = nums.concat(new Array(zeros).fill(0), tailNums);
    if (nums.length !== 8) return null;
    return nums;
  } catch (_) {
    return null;
  }
}

// Dangerous non-HTTP ports to protect against inter-protocol attacks (e.g. SMTP/Redis/SSH injection)
const BLOCKED_PORTS = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 79, 87, 95,
  101, 102, 103, 104, 109, 110, 111, 113, 115, 117, 119, 123, 135, 137, 138, 139,
  143, 161, 162, 179, 389, 427, 465, 512, 513, 514, 515, 520, 526, 530, 531, 532,
  540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 992, 993, 995, 1080, 1128, 1129,
  1433, 1434, 1521, 2049, 2375, 2376, 2379, 2380, 3306, 3389, 5000, 5432, 5672,
  5900, 5984, 6379, 7000, 7001, 8500, 8888, 9042, 9092, 9200, 9300, 11211, 27017, 27018, 28017
]);

function isBlockedIPv6(ip) {
  const low = ip.toLowerCase();
  if (low === '::1' || low === '::ffff:127.0.0.1') {
    if (allowPrivateOverride()) return null;
    return 'IPv6 loopback';
  }
  if (low === '::' || low === '::0') return 'IPv6 unspecified';
  const nums = expandIPv6(low);
  if (!nums) return 'malformed IPv6';

  // Helper to extract embedded IPv4 from nums[6] and nums[7]
  const extractTailIPv4 = () => `${(nums[6] >>> 8) & 0xff}.${nums[6] & 0xff}.${(nums[7] >>> 8) & 0xff}.${nums[7] & 0xff}`;

  // ::ffff:0:0/96 — IPv4-mapped
  if (nums[0] === 0 && nums[1] === 0 && nums[2] === 0 && nums[3] === 0 && nums[4] === 0 && nums[5] === 0xffff) {
    const v4 = extractTailIPv4();
    const reason = isBlockedIPv4(v4);
    if (reason) return `IPv4-mapped ${reason}`;
    return null;
  }

  // ::0:0/96 — IPv4-compatible
  if (nums[0] === 0 && nums[1] === 0 && nums[2] === 0 && nums[3] === 0 && nums[4] === 0 && nums[5] === 0) {
    if (nums[6] !== 0 || nums[7] !== 0) {
      const v4 = extractTailIPv4();
      const reason = isBlockedIPv4(v4);
      if (reason) return `IPv4-compatible ${reason}`;
    }
  }

  // 64:ff9b::/96 (Well-Known NAT64 Prefix RFC 6052)
  if (nums[0] === 0x0064 && nums[1] === 0xff9b && nums[2] === 0 && nums[3] === 0 && nums[4] === 0 && nums[5] === 0) {
    const v4 = extractTailIPv4();
    const reason = isBlockedIPv4(v4);
    if (reason) return `NAT64 ${reason}`;
    return null;
  }

  // 64:ff9b:1::/48 (Local-use NAT64 Prefix RFC 8215)
  if (nums[0] === 0x0064 && nums[1] === 0xff9b && nums[2] === 0x0001 && nums[3] === 0 && nums[4] === 0 && nums[5] === 0) {
    const v4 = extractTailIPv4();
    const reason = isBlockedIPv4(v4);
    if (reason) return `Local-NAT64 ${reason}`;
    return null;
  }

  // ::ffff:0:0:0/96 (SIIT IPv4-translated RFC 2765 / 6145)
  if (nums[0] === 0 && nums[1] === 0 && nums[2] === 0 && nums[3] === 0 && nums[4] === 0xffff && nums[5] === 0) {
    const v4 = extractTailIPv4();
    const reason = isBlockedIPv4(v4);
    if (reason) return `SIIT ${reason}`;
    return null;
  }

  // 2002::/16 (6to4 RFC 3056) — embeds IPv4 in bits 16..47 (nums[1], nums[2])
  if (nums[0] === 0x2002) {
    const v4 = `${(nums[1] >>> 8) & 0xff}.${nums[1] & 0xff}.${(nums[2] >>> 8) & 0xff}.${nums[2] & 0xff}`;
    const reason = isBlockedIPv4(v4);
    if (reason) return `6to4 ${reason}`;
  }

  // 2001:0::/32 (Teredo RFC 4380) — client IPv4 is in nums[6], nums[7] XORed with 0xffff
  if (nums[0] === 0x2001 && nums[1] === 0x0000) {
    const v4 = `${((nums[6] ^ 0xffff) >>> 8) & 0xff}.${(nums[6] ^ 0xffff) & 0xff}.${((nums[7] ^ 0xffff) >>> 8) & 0xff}.${(nums[7] ^ 0xffff) & 0xff}`;
    const reason = isBlockedIPv4(v4);
    if (reason) return `Teredo ${reason}`;
  }

  // fe80::/10 link-local
  if ((nums[0] & 0xffc0) === 0xfe80) return 'IPv6 link-local fe80::/10';
  // fc00::/7 unique local
  if ((nums[0] & 0xfe00) === 0xfc00) return 'IPv6 private fc00::/7';
  // ff00::/8 multicast
  if ((nums[0] & 0xff00) === 0xff00) return 'IPv6 multicast';
  // 100::/64 discard, 2001:db8::/32 documentation
  if (nums[0] === 0x0100 && nums[1] === 0 && nums[2] === 0 && nums[3] === 0) return 'IPv6 discard 100::/64';
  if (nums[0] === 0x2001 && nums[1] === 0x0db8) return 'IPv6 documentation 2001:db8::/32';
  return null;
}

function isBlockedIp(ip) {
  const kind = net.isIP(ip);
  if (kind === 4) return isBlockedIPv4(ip);
  if (kind === 6) return isBlockedIPv6(ip);
  return 'not an IP literal';
}

function validateHostname(hostname) {
  const host = String(hostname || '').toLowerCase().replace(/\.$/, '');
  if (!host) return 'empty hostname';
  if (host === 'localhost') {
    if (allowPrivateOverride()) return null;
    return 'localhost blocked';
  }
  if (METADATA_HOSTNAMES.has(host)) return 'cloud metadata hostname blocked';
  // Block invalid hostname format (consecutive dots, leading dot)
  if (host.includes('..') || host.startsWith('.')) return 'invalid hostname format';
  // Block single-label names (internal DNS, NetBIOS, k8s svc names, etc.)
  if (!host.includes('.') && net.isIP(host) === 0) return 'single-label hostname blocked';
  const tld = host.split('.').pop();
  if (BLOCKED_TLDS.has(tld)) {
    if (tld === 'localhost' && allowPrivateOverride()) return null;
    return `blocked TLD .${tld}`;
  }
  if (host.endsWith('.internal') || host.endsWith('.local') || host.endsWith('.localhost')) {
    if (host.endsWith('.localhost') && allowPrivateOverride()) return null;
    return 'internal hostname blocked';
  }
  // Block userinfo smuggling attempts and illegal characters
  if (host.includes('@') || host.includes(' ') || host.includes('\\') || host.includes(':')) return 'invalid hostname';
  return null;
}

/**
 * Synchronous pre-checks: scheme, hostname, literal IPs. No network I/O.
 * Throws on violation, returns parsed URL otherwise.
 */
function prevalidateUrl(urlStr) {
  if (typeof urlStr !== 'string' || urlStr.length === 0) throw new Error('webhook url is required');
  if (urlStr.length > 2048) throw new Error('webhook url too long');
  const raw = urlStr.trim();
  // Reject spaces and backslashes in raw webhook URLs to prevent parsing ambiguity and injection
  if (/[\s\\]/.test(raw)) throw new Error('invalid characters in webhook url');
  let u;
  try {
    u = new URL(raw);
  } catch (_) {
    throw new Error('invalid webhook url');
  }
  const proto = u.protocol.toLowerCase();
  if (proto !== 'http:' && proto !== 'https:') {
    throw new Error(`disallowed url scheme: ${u.protocol}`);
  }
  if (u.username || u.password) throw new Error('url credentials are not allowed');
  const hostErr = validateHostname(u.hostname);
  if (hostErr) throw new Error(`blocked webhook host: ${hostErr}`);
  const kind = net.isIP(u.hostname);
  if (kind !== 0) {
    const reason = isBlockedIp(u.hostname);
    if (reason) throw new Error(`blocked webhook IP: ${reason}`);
  }
  const port = u.port ? Number(u.port) : proto === 'https:' ? 443 : 80;
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('invalid url port');
  if (BLOCKED_PORTS.has(port)) {
    throw new Error(`blocked dangerous port: ${port}`);
  }
  return u;
}

/**
 * Resolve hostname and validate every returned address.
 * Returns { addresses } or throws.
 */
async function resolveAndValidate(parsedUrl, dnsLookup = dns.lookup) {
  const host = parsedUrl.hostname;
  if (net.isIP(host) !== 0) {
    const reason = isBlockedIp(host);
    if (reason) throw new Error(`blocked webhook IP: ${reason}`);
    return { addresses: [{ address: host, family: net.isIP(host) }], pinned: host };
  }
  let records;
  try {
    records = await dnsLookup(host, { all: true });
  } catch (e) {
    throw new Error(`webhook host DNS resolution failed: ${e && e.message ? e.message : e}`);
  }
  if (!records || records.length === 0) throw new Error('webhook host resolved to no addresses');
  for (const r of records) {
    const reason = isBlockedIp(r.address);
    if (reason) throw new Error(`blocked webhook destination IP ${r.address}: ${reason}`);
  }
  // Pin to the first validated address to defeat DNS rebinding between
  // validation and connect. Re-resolved on every attempt/redirect.
  return { addresses: records, pinned: records[0].address };
}

function doSingleRequest({ urlObj, pinnedIp, rawBody, headers, timeoutMs }) {
  return new Promise((resolve) => {
    const isHttps = urlObj.protocol === 'https:';
    const lib = isHttps ? https : http;
    const port = urlObj.port ? Number(urlObj.port) : isHttps ? 443 : 80;
    // SNI must use the original hostname; connection goes to the pinned IP.
    const options = {
      host: pinnedIp,
      port,
      path: `${urlObj.pathname || '/'}${urlObj.search || ''}`,
      method: 'POST',
      servername: isHttps ? urlObj.hostname : undefined,
      headers: {
        'User-Agent': 'UnoAuth-Webhooks/1.0 (+https://unoauth.su)',
        ...headers,
        Host: urlObj.host,
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(rawBody),
        Connection: 'close',
      },
      // Pin DNS: ignore later re-resolution, always use validated IP.
      lookup: (hostname, opts, cb) => {
        let callback = cb;
        let all = false;
        if (typeof opts === 'function') {
          callback = opts;
        } else if (opts && typeof opts === 'object') {
          all = Boolean(opts.all);
        }
        const family = net.isIP(pinnedIp);
        if (all) {
          callback(null, [{ address: pinnedIp, family }]);
        } else {
          callback(null, pinnedIp, family);
        }
      },
      timeout: timeoutMs,
    };
    let settled = false;
    const done = (result) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    let req;
    try {
      req = lib.request(options, (res) => {
        const chunks = [];
        let bytes = 0;
        res.on('data', (c) => {
          bytes += c.length;
          if (bytes <= MAX_RESPONSE_BYTES) {
            chunks.push(c);
          } else {
            // Destroy stream immediately to prevent resource exhaustion from infinite responses
            const preview = Buffer.concat(chunks).toString('utf8').slice(0, 2000);
            done({
              statusCode: res.statusCode || 0,
              headers: res.headers || {},
              bodyPreview: preview,
            });
            res.destroy();
          }
        });
        res.on('end', () => {
          const preview = Buffer.concat(chunks).toString('utf8').slice(0, 2000);
          done({
            statusCode: res.statusCode || 0,
            headers: res.headers || {},
            bodyPreview: preview,
          });
        });
        res.on('error', (e) => done({ statusCode: 0, error: `response error: ${e.message}` }));
      });
    } catch (e) {
      done({ statusCode: 0, error: `request setup failed: ${e.message}` });
      return;
    }
    req.on('timeout', () => {
      req.destroy(new Error(`webhook delivery timeout after ${timeoutMs}ms`));
    });
    req.on('error', (e) => done({ statusCode: 0, error: e.message || 'request error' }));
    try {
      req.write(rawBody);
      req.end();
    } catch (e) {
      done({ statusCode: 0, error: `request write failed: ${e.message}` });
    }
    // Hard fallback in case neither timeout nor error fires.
    setTimeout(() => done({ statusCode: 0, error: `webhook delivery timeout after ${timeoutMs}ms` }), timeoutMs + 2000).unref?.();
  });
}

/**
 * POST JSON to a user-controlled URL with full SSRF protection.
 * Follows up to MAX_REDIRECTS redirects, validating each hop.
 */
async function safePostJson(urlStr, rawBody, headers = {}, opts = {}) {
  const timeoutMs = Math.min(Math.max(Number(opts.timeoutMs) || DEFAULT_TIMEOUT_MS, 1000), 30000);
  const maxRedirects = Math.min(Number(opts.maxRedirects) || MAX_REDIRECTS, 5);
  const dnsLookup = opts.dnsLookup || dns.lookup;

  let current = String(urlStr);
  let redirects = 0;
  // eslint-disable-next-line no-constant-condition
  while (true) {
    let parsed;
    try {
      parsed = prevalidateUrl(current);
    } catch (e) {
      return { ok: false, statusCode: 0, error: e.message, redirects };
    }
    let pinned;
    try {
      const r = await resolveAndValidate(parsed, dnsLookup);
      pinned = r.pinned;
    } catch (e) {
      return { ok: false, statusCode: 0, error: e.message, redirects };
    }
    // eslint-disable-next-line no-await-in-loop
    const res = await doSingleRequest({ urlObj: parsed, pinnedIp: pinned, rawBody, headers, timeoutMs });
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers && res.headers.location && redirects < maxRedirects) {
      let next;
      try {
        next = new URL(res.headers.location, parsed.toString()).toString();
      } catch (_) {
        return { ok: false, statusCode: res.statusCode, error: 'invalid redirect location', redirects, bodyPreview: res.bodyPreview };
      }
      // Reject HTTPS -> HTTP downgrade on redirect to prevent credential / signature sniffing
      if (parsed.protocol === 'https:' && next.startsWith('http:')) {
        return { ok: false, statusCode: res.statusCode, error: 'blocked redirect: https to http downgrade disallowed', redirects, bodyPreview: res.bodyPreview };
      }
      // Pre-validate redirect target BEFORE following (redirect-SSRF safe).
      try {
        prevalidateUrl(next);
      } catch (e) {
        return { ok: false, statusCode: res.statusCode, error: `blocked redirect target: ${e.message}`, redirects, bodyPreview: res.bodyPreview };
      }
      current = next;
      redirects += 1;
      continue;
    }
    if (res.statusCode >= 300 && res.statusCode < 400 && redirects >= maxRedirects) {
      return { ok: false, statusCode: res.statusCode, error: 'too many redirects', redirects, bodyPreview: res.bodyPreview };
    }
    const ok = res.statusCode >= 200 && res.statusCode < 300;
    if (res.error && !res.statusCode) {
      return { ok: false, statusCode: 0, error: res.error, redirects };
    }
    return {
      ok,
      statusCode: res.statusCode,
      error: ok ? null : `unexpected status ${res.statusCode}`,
      redirects,
      bodyPreview: res.bodyPreview,
    };
  }
}

module.exports = {
  DEFAULT_TIMEOUT_MS,
  MAX_REDIRECTS,
  BLOCKED_PORTS,
  prevalidateUrl,
  resolveAndValidate,
  safePostJson,
  isBlockedIp,
  isBlockedIPv4,
  isBlockedIPv6,
  validateHostname,
  allowPrivateOverride,
};
