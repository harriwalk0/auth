/**
 * UnoAuth Enterprise — Device, Browser, OS, IP & Location Detector
 * 
 * Safely extracts client metadata without trusting unverified proxy headers.
 */

function getClientIp(req) {
  const socketIp = req.socket?.remoteAddress || '127.0.0.1';
  const normalizedSocketIp = socketIp.startsWith('::ffff:') ? socketIp.slice(7) : socketIp;

  // Verify whether the immediate peer is a trusted reverse proxy
  const trustedProxies = (process.env.UNAUTH_TRUSTED_PROXIES || '127.0.0.1,::1')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  const isTrusted = trustedProxies.includes(normalizedSocketIp) ||
                    normalizedSocketIp === '127.0.0.1' ||
                    normalizedSocketIp === '::1';

  if (isTrusted && req.headers['x-forwarded-for']) {
    const rawFwd = req.headers['x-forwarded-for'];
    const parts = (Array.isArray(rawFwd) ? rawFwd[0] : rawFwd)
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    if (parts.length > 0) {
      const clientIp = parts[0].startsWith('::ffff:') ? parts[0].slice(7) : parts[0];
      // Basic sanity check on IP format
      if (/^[0-9a-fA-F:.]+$/.test(clientIp)) {
        return clientIp;
      }
    }
  }

  return normalizedSocketIp;
}

function detectBrowser(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return 'Unknown Browser';
  const ua = userAgent.trim();

  // Edge
  const edgeMatch = ua.match(/(?:edg|edge|edgios|edga)\/(\d+(\.\d+)?)/i);
  if (edgeMatch) return `Edge ${Math.floor(parseFloat(edgeMatch[1]))}`;

  // Opera
  const operaMatch = ua.match(/(?:opr|opera)\/(\d+(\.\d+)?)/i);
  if (operaMatch) return `Opera ${Math.floor(parseFloat(operaMatch[1]))}`;

  // Chrome / Chromium (ensure not Edge or Opera)
  const chromeMatch = ua.match(/(?:chrome|crios)\/(\d+(\.\d+)?)/i);
  if (chromeMatch) return `Chrome ${Math.floor(parseFloat(chromeMatch[1]))}`;

  // Firefox
  const firefoxMatch = ua.match(/(?:firefox|fxios)\/(\d+(\.\d+)?)/i);
  if (firefoxMatch) return `Firefox ${Math.floor(parseFloat(firefoxMatch[1]))}`;

  // Safari (ensure not Chrome)
  const safariMatch = ua.match(/version\/(\d+(\.\d+)?).*safari/i);
  if (safariMatch) return `Safari ${Math.floor(parseFloat(safariMatch[1]))}`;

  if (/curl\//i.test(ua)) return 'cURL';
  if (/postman/i.test(ua)) return 'Postman';
  if (/python/i.test(ua)) return 'Python HTTP Client';

  return 'Unknown Browser';
}

function detectOS(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return 'Неизвестно';
  const ua = userAgent.trim();

  if (/windows nt 10\.0/i.test(ua)) return 'Windows 10/11';
  if (/windows nt 6\.3/i.test(ua)) return 'Windows 8.1';
  if (/windows nt 6\.2/i.test(ua)) return 'Windows 8';
  if (/windows nt 6\.1/i.test(ua)) return 'Windows 7';
  if (/windows/i.test(ua)) return 'Windows';

  if (/macintosh|mac os x/i.test(ua)) {
    const macMatch = ua.match(/mac os x (\d+[._]\d+)/i);
    return macMatch ? `macOS ${macMatch[1].replace('_', '.')}` : 'macOS';
  }

  if (/iphone/i.test(ua)) return 'iOS (iPhone)';
  if (/ipad/i.test(ua)) return 'iPadOS (iPad)';
  if (/android/i.test(ua)) {
    const androidMatch = ua.match(/android (\d+(\.\d+)?)/i);
    return androidMatch ? `Android ${androidMatch[1]}` : 'Android';
  }

  if (/linux/i.test(ua)) return 'Linux';

  return 'Неизвестно';
}

function detectDevice(userAgent) {
  if (!userAgent || typeof userAgent !== 'string') return 'Unknown';
  const ua = userAgent.trim();

  if (/ipad|tablet|(android(?!.*mobile))/i.test(ua)) {
    return 'Tablet';
  }
  if (/mobile|iphone|ipod|android/i.test(ua)) {
    return 'Mobile';
  }
  if (/windows|macintosh|linux/i.test(ua)) {
    return 'Desktop';
  }
  return 'Unknown';
}

function detectLocation(req, ip) {
  // Check if trusted proxy provided verified location headers (e.g. Cloudflare / Nginx GeoIP)
  const isPrivate = (addr) => {
    if (!addr) return false;
    if (addr === '127.0.0.1' || addr === '::1' || addr === 'localhost') return true;
    if (addr.startsWith('10.') || addr.startsWith('192.168.')) return true;
    if (/^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(addr)) return true;
    if (addr.startsWith('169.254.')) return true;
    if (addr.startsWith('fc00:') || addr.startsWith('fe80:')) return true;
    return false;
  };

  if (isPrivate(ip)) {
    return 'Локальная сеть';
  }

  const socketIp = req.socket?.remoteAddress || '';
  const isTrusted = socketIp === '127.0.0.1' || socketIp === '::1' ||
    (process.env.UNAUTH_TRUSTED_PROXIES || '').split(',').map(s => s.trim()).includes(socketIp);

  if (isTrusted) {
    const country = req.headers['cf-ipcountry'] || req.headers['x-country-code'] || req.headers['x-country-name'];
    const city = req.headers['x-city'] || req.headers['x-real-ip-city'];
    if (country && city) {
      return `${country}, ${city}`;
    }
    if (country) {
      return `${country}, Unknown city`;
    }
  }

  return 'Unknown location';
}

function parseClientInfo(req) {
  const userAgent = req.headers['user-agent'] || 'Unknown';
  const ip = getClientIp(req);
  const browser = detectBrowser(userAgent);
  const os = detectOS(userAgent);
  const device = detectDevice(userAgent);
  const location = detectLocation(req, ip);

  return {
    ip,
    userAgent,
    browser,
    os,
    device,
    location
  };
}

function detectCountry(req, maybeIp) {
  let ip = maybeIp;
  const headers = req && req.headers ? req.headers : null;

  if (typeof req === 'string' && !maybeIp) {
    ip = req;
  }

  if (ip) {
    const cleanIp = String(ip).replace(/^::ffff:/, '').trim();
    if (cleanIp === '127.0.0.1' || cleanIp === '::1' || cleanIp === 'localhost' ||
        cleanIp.startsWith('10.') || cleanIp.startsWith('192.168.') || /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(cleanIp)) {
      return 'LOCAL';
    }
  }

  if (headers) {
    const rawCountry = headers['cf-ipcountry'] || headers['x-country-code'] || headers['x-country-name'];
    if (rawCountry && String(rawCountry).trim()) {
      return String(rawCountry).toUpperCase().trim();
    }
  }

  return null;
}

function calculateShannonEntropy(str) {
  if (!str || typeof str !== 'string') return 0;
  const len = str.length;
  if (len === 0) return 0;
  const freqs = {};
  for (let i = 0; i < len; i++) {
    const ch = str[i];
    freqs[ch] = (freqs[ch] || 0) + 1;
  }
  let entropy = 0;
  for (const ch in freqs) {
    const p = freqs[ch] / len;
    entropy -= p * Math.log2(p);
  }
  return entropy;
}

function analyzeHwidIntegrity(input, extra = {}) {
  let hwid, osName, renderer, displayRes, vmMarkers, isVmExplicit;
  if (typeof input === 'string') {
    hwid = input;
    osName = extra.osName || '';
    renderer = extra.renderer || '';
    displayRes = extra.displayRes || '';
    vmMarkers = Array.isArray(extra.vmMarkers) ? extra.vmMarkers.join(' ') : (extra.vmMarkers || '');
    isVmExplicit = Boolean(extra.isVm);
  } else if (input && typeof input === 'object') {
    hwid = input.hwid;
    osName = input.osName || '';
    renderer = input.renderer || '';
    displayRes = input.displayRes || '';
    vmMarkers = Array.isArray(input.vmMarkers) ? input.vmMarkers.join(' ') : (input.vmMarkers || '');
    isVmExplicit = Boolean(input.isVm);
  } else {
    hwid = '';
    osName = '';
    renderer = '';
    displayRes = '';
    vmMarkers = '';
    isVmExplicit = false;
  }

  const flags = [];
  let riskScore = 0;
  const cleanHwid = String(hwid || '').trim().toLowerCase();
  const cleanOs = String(osName || '').toLowerCase();
  const cleanRenderer = String(renderer || '').toLowerCase();
  const cleanVmMarkers = String(vmMarkers || '').toLowerCase();

  // 1. Trivial HWID & Known Spoofer dummy signatures
  const dummyPatterns = [
    /^0+$/,
    /^1+$/,
    /^f+$/,
    /^a+$/,
    /^(.)\1{7,}$/, // 8+ repeated characters like "xxxxxxxx"
    /00000000-0000-0000-0000-000000000000/,
    /11111111-1111-1111-1111-111111111111/,
    /ffffffff-ffff-ffff-ffff-ffffffffffff/,
    /12345678/,
    /test_hwid|fake_hwid|dummy_hwid|null_device/
  ];

  let dummyMatched = false;
  for (const pat of dummyPatterns) {
    if (pat.test(cleanHwid)) {
      dummyMatched = true;
      flags.push('SPOOFER_DUMMY_HWID');
      riskScore += 70;
      break;
    }
  }

  // 2. Entropy analysis (only for IDs of reasonable length >= 8)
  if (cleanHwid.length >= 8) {
    const entropy = calculateShannonEntropy(cleanHwid);
    if (entropy < 2.1) {
      flags.push('LOW_ENTROPY_HWID');
      riskScore += 40;
    }
  }

  // 3. VM & Hypervisor Detection
  const vmKeywords = [
    'vmware', 'virtualbox', 'vbox', 'qemu', 'kvm', 'hyper-v',
    'parallels', 'xen', 'sandboxie', 'wine', 'bochs',
    'llvmpipe', 'standard vga', 'microsoft basic render driver',
    'bhyve', 'virtio'
  ];

  let vmDetected = isVmExplicit;
  if (isVmExplicit) {
    flags.push('VM_EXPLICIT_MARKER');
    riskScore += 60;
  }

  const combinedContext = `${cleanHwid} ${cleanOs} ${cleanRenderer} ${cleanVmMarkers}`;
  for (const kw of vmKeywords) {
    if (combinedContext.includes(kw)) {
      vmDetected = true;
      flags.push(`VM_DETECTED_${kw.toUpperCase().replace(/[\s-]/g, '_')}`);
      riskScore += 50;
      break;
    }
  }

  // 4. Abnormal display resolution (headless/sandbox environments)
  if (displayRes && (displayRes === '0x0' || displayRes === '1x1' || displayRes === '800x600')) {
    flags.push('ANOMALOUS_RESOLUTION');
    riskScore += 15;
  }

  const isSpoofed = dummyMatched || (flags.includes('LOW_ENTROPY_HWID') && riskScore >= 40);
  const isVm = vmDetected;

  return {
    isSpoofed,
    isVm,
    riskScore: Math.min(100, riskScore),
    flags
  };
}

function evaluateImpossibleTravel({
  lastIp,
  lastSeenAt,
  currentIp,
  currentCountry = null,
  lastCountry = null,
  now = Date.now()
}) {
  if (!lastIp || !currentIp) {
    return { impossibleTravel: false, sharingSuspicious: false, isSuspicious: false, reason: null };
  }

  const ip1 = String(lastIp).replace(/^::ffff:/, '').trim();
  const ip2 = String(currentIp).replace(/^::ffff:/, '').trim();

  if (ip1 === ip2) {
    return { impossibleTravel: false, sharingSuspicious: false, isSuspicious: false, reason: null };
  }

  const isPrivate = (addr) => {
    if (!addr) return true;
    return addr === '127.0.0.1' || addr === '::1' || addr === 'localhost' ||
      addr.startsWith('10.') || addr.startsWith('192.168.') ||
      /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(addr);
  };

  if (isPrivate(ip1) && isPrivate(ip2) && !lastCountry && !currentCountry) {
    return { impossibleTravel: false, sharingSuspicious: false, isSuspicious: false, reason: null };
  }

  const prevTime = lastSeenAt ? new Date(lastSeenAt).getTime() : 0;
  if (!prevTime) {
    return { impossibleTravel: false, sharingSuspicious: false, isSuspicious: false, reason: null };
  }

  const diffMs = Math.max(0, now - prevTime);
  const diffMinutes = diffMs / (1000 * 60);

  // 1. Explicit Country Mismatch Check
  if (lastCountry && currentCountry && lastCountry !== currentCountry && lastCountry !== 'LOCAL' && currentCountry !== 'LOCAL') {
    if (diffMinutes < 90) {
      return {
        impossibleTravel: true,
        sharingSuspicious: true,
        isSuspicious: true,
        reason: `Смена страны с ${lastCountry} на ${currentCountry} за ${Math.round(diffMinutes)} мин (Невозможное географическое перемещение)`
      };
    }
  }

  // 2. IP Octet / Subnet Velocity Heuristics
  const parts1 = ip1.split('.');
  const parts2 = ip2.split('.');

  if (parts1.length === 4 && parts2.length === 4) {
    const isMajorSubnetChange = (parts1[0] !== parts2[0]) || (parts1[0] === parts2[0] && parts1[1] !== parts2[1]);

    // Concurrent multi-IP usage within 2 minutes on the same single key/device:
    if (diffMinutes <= 2) {
      return {
        impossibleTravel: true,
        sharingSuspicious: true,
        isSuspicious: true,
        reason: `Одновременная активность с двух разных сетей (${ip1} и ${ip2}) за ${Math.round(diffMinutes * 60)} сек (Мульти-клиент шеринг)`
      };
    }

    // Completely different subnet within 15 minutes:
    if (isMajorSubnetChange && diffMinutes < 15) {
      return {
        impossibleTravel: true,
        sharingSuspicious: true,
        isSuspicious: true,
        reason: `Резкая смена сети с ${ip1} на ${ip2} за ${Math.round(diffMinutes)} мин (Физически невозможное перемещение)`
      };
    }
  }

  return { impossibleTravel: false, sharingSuspicious: false, isSuspicious: false, reason: null };
}

module.exports = {
  getClientIp,
  detectBrowser,
  detectOS,
  detectDevice,
  detectLocation,
  detectCountry,
  parseClientInfo,
  calculateShannonEntropy,
  analyzeHwidIntegrity,
  evaluateImpossibleTravel
};
