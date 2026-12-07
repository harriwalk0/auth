const { sqlOps } = require('./db.js');

let isPolling = false;
let pollingAbortController = null;
let currentOffset = 0;
let botInfo = null;
let pollLoopId = 0;

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getBotToken() {
  const settings = sqlOps.getSettings();
  return (process.env.UNAUTH_TELEGRAM_BOT_TOKEN || settings.UNAUTH_TELEGRAM_BOT_TOKEN || '').trim();
}

async function callTelegram(method, body = {}, customSignal = null) {
  const token = getBotToken();
  if (!token) {
    throw new Error('Telegram Bot Token not configured');
  }

  const url = `https://api.telegram.org/bot${token}/${method}`;
  let signal = AbortSignal.timeout(35000);
  if (customSignal) {
    signal = typeof AbortSignal.any === 'function'
      ? AbortSignal.any([customSignal, signal])
      : customSignal;
  }
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal
  });

  const data = await response.json();
  if (!data.ok) {
    throw new Error(data.description || `Telegram API error: ${method}`);
  }
  return data.result;
}

async function sendMessage(chatId, text, replyMarkup = null) {
  const body = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML'
  };
  if (replyMarkup) {
    body.reply_markup = replyMarkup;
  }
  return callTelegram('sendMessage', body);
}

async function editMessageText(chatId, messageId, text, replyMarkup = null) {
  const body = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML'
  };
  if (replyMarkup !== null) {
    body.reply_markup = replyMarkup;
  }
  return callTelegram('editMessageText', body);
}

async function answerCallbackQuery(callbackQueryId, text = '', showAlert = false) {
  return callTelegram('answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert
  });
}

function formatClientDevice(userAgent) {
  if (!userAgent) return 'Web browser';
  let os = 'Unknown OS';
  if (/windows/i.test(userAgent)) os = 'Windows';
  else if (/macintosh|mac os/i.test(userAgent)) os = 'macOS';
  else if (/android/i.test(userAgent)) os = 'Android';
  else if (/iphone|ipad|ipod/i.test(userAgent)) os = 'iOS';
  else if (/linux/i.test(userAgent)) os = 'Linux';

  let browser = 'Browser';
  if (/edg/i.test(userAgent)) browser = 'Edge';
  else if (/chrome|crios/i.test(userAgent)) browser = 'Chrome';
  else if (/firefox|fxios/i.test(userAgent)) browser = 'Firefox';
  else if (/safari/i.test(userAgent)) browser = 'Safari';

  return `${browser} (${os})`;
}

async function sendLoginAttemptNotification(attempt, user) {
  if (!user || !user.telegram_id) {
    throw new Error('The user has no Telegram linked');
  }

  const reqDate = new Date(attempt.created_at || Date.now());
  const dateStr = reqDate.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = reqDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const codeSection = attempt.code ? [
    '',
    `🔢 <b>Confirmation code:</b> <code>${escapeHtml(attempt.code)}</code>`,
    '<i>You can press the button below or enter the 6-digit code on the site.</i>'
  ] : [];

  const lines = [
    '🔐 <b>New UnoAuth sign-in attempt</b>',
    '',
    `<b>Account:</b> <code>${escapeHtml(user.username || user.name)}</code>`,
    '',
    `<b>Browser:</b> ${escapeHtml(attempt.browser || 'Unknown')}`,
    `<b>OS:</b> ${escapeHtml(attempt.os || 'Unknown')}`,
    `<b>Device:</b> ${escapeHtml(attempt.device || 'Unknown')}`,
    '',
    `<b>Approximate location:</b> ${escapeHtml(attempt.location || 'Unknown location')}`,
    `<b>IP:</b> <code>${escapeHtml(attempt.ip || attempt.ip_address || '127.0.0.1')}</code>`,
    `<b>Time:</b> ${dateStr}, ${timeStr}`,
    ...codeSection,
    '',
    'If this is you, confirm the sign-in.'
  ];

  const keyboard = {
    inline_keyboard: [
      [
        { text: '✅ Confirm sign-in', callback_data: `tg2fa_approve:${attempt.id}` },
        { text: '❌ Deny sign-in', callback_data: `tg2fa_reject:${attempt.id}` }
      ]
    ]
  };

  return sendMessage(user.telegram_id, lines.join('\n'), keyboard);
}

async function handleStartCommand(chatId, text, from) {
  const parts = text.trim().split(/\s+/);
  const param = parts[1] || '';

  if (param === 'login') {
    await handleLoginCommand(chatId, from);
    return;
  }

  let token = param.startsWith('auth_') ? param.slice(5).trim() : null;
  let authReq = token ? sqlOps.getTelegramAuthRequest(token) : null;

  if (authReq) {
    if (authReq.status === 'expired') {
      await sendMessage(
        chatId,
        '⏰ <b>The request has expired</b>\n\nThe confirmation wait time (5 minutes) has elapsed. Please request a new sign-in on the site.'
      );
      return;
    }

    if (authReq.status === 'approved') {
      await sendMessage(
        chatId,
        'ℹ️ <b>The request is already confirmed</b>\n\nYou have already confirmed this sign-in.'
      );
      return;
    }

    if (authReq.status === 'rejected') {
      await sendMessage(
        chatId,
        'ℹ️ <b>The request was denied</b>\n\nThis request was denied earlier.'
      );
      return;
    }

    if (authReq.status === 'pending') {
      const deviceStr = formatClientDevice(authReq.user_agent);
      const reqDate = new Date(authReq.created_at);
      const timeStr = reqDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const dateStr = reqDate.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

      const msg = [
        '🔐 <b>Sign-in request to UnoAuth Studio</b>',
        '',
        `🌐 <b>IP-request address:</b> <code>${escapeHtml(authReq.ip_address)}</code>`,
        `💻 <b>Device / Browser:</b> ${escapeHtml(deviceStr)}`,
        `⏱ <b>Request time:</b> ${dateStr} at ${timeStr}`,
        '',
        'Do you confirm authorisation on the site?'
      ].join('\n');

      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Confirm sign-in', callback_data: `tgauth_approve:${token}` },
            { text: '❌ Deny', callback_data: `tgauth_reject:${token}` }
          ]
        ]
      };

      await sendMessage(chatId, msg, keyboard);
      return;
    }
  }

  // Generic /start when no pending request is active
  await sendMessage(
    chatId,
    `👋 Hello, <b>${escapeHtml(from.first_name || 'developer')}</b>!\n\n` +
    'I am the official security bot <b>UnoAuth Enterprise</b>.\n' +
    'With my help you can sign in to the software control panel securely without a password.\n\n' +
    '👉 Press the button below or send the command <b>/login</b>, to get a link for instant sign-in to the control panel!',
    {
      inline_keyboard: [
        [
          { text: '🔐 Sign in to UnoAuth Studio (/login)', callback_data: 'tgcmd_login' }
        ]
      ]
    }
  );
}

function getBaseUrls() {
  let tailscaleUrl = null;
  try {
    const { execSync } = require('node:child_process');
    const stdout = execSync('tailscale status --json', { encoding: 'utf8', timeout: 1500, stdio: ['pipe', 'pipe', 'ignore'] });
    const data = JSON.parse(stdout);
    const dns = (data.Self?.DNSName || '').replace(/\.$/, '');
    if (dns) tailscaleUrl = `https://${dns}`;
  } catch (e) {}

  let lanIp = null;
  try {
    const os = require('os');
    const nets = os.networkInterfaces();
    const adapterNames = Object.keys(nets);
    const isVirtual = name => /tun|tap|vpn|radmin|vethernet|loopback|pseudo/i.test(name);
    const sortedNames = adapterNames.filter(n => !isVirtual(n)).concat(adapterNames.filter(isVirtual));

    // Only detect RFC1918 private IPv4 addresses (10.x.x.x, 172.16-31.x.x, 192.168.x.x)
    const isPrivateIp = ip => {
      if (!ip) return false;
      if (ip.startsWith('10.')) return true;
      if (ip.startsWith('192.168.')) return true;
      const match = ip.match(/^172\.(\d+)\./);
      if (match) {
        const second = parseInt(match[1], 10);
        return second >= 16 && second <= 31;
      }
      return false;
    };

    for (const name of sortedNames) {
      for (const net of nets[name]) {
        if (net.family === 'IPv4' && !net.internal && isPrivateIp(net.address)) {
          lanIp = net.address;
          break;
        }
      }
      if (lanIp) break;
    }
  } catch (e) {}

  const settings = sqlOps.getSettings();
  let publicUrl = (process.env.UNAUTH_PUBLIC_URL || settings.UNAUTH_PUBLIC_URL || '').trim();
  // Default to https://unoauth.su if missing or points to localhost/127.0.0.1
  if (!publicUrl || publicUrl.includes('127.0.0.1') || publicUrl.includes('localhost')) {
    publicUrl = 'https://unoauth.su';
  }
  publicUrl = publicUrl.replace(/\/+$/, '');

  const port = process.env.PORT || settings.UNAUTH_PORT || 3000;

  return {
    local: `http://127.0.0.1:${port}`,
    localhost: `http://localhost:${port}`,
    lan: lanIp ? `http://${lanIp}:${port}` : null,
    tailscale: tailscaleUrl ? `${tailscaleUrl}` : null,
    public: publicUrl
  };
}

async function handleLoginCommand(chatId, from) {
  const settings = sqlOps.getSettings();
  const adminIds = String(settings.UNAUTH_TELEGRAM_ADMIN_IDS || '')
    .split(',')
    .map(s => s.trim())
    .filter(Boolean);

  let user = sqlOps.findOrCreateTelegramUser(from, adminIds);

  const sessionToken = sqlOps.createSession(user.id, 30, 'Telegram', `Telegram (@${from.username || from.id})`);
  const urls = getBaseUrls();
  const magicPath = `/api/auth/magic?token=${sessionToken}`;
  const pubMagicUrl = urls.public ? `${urls.public}${magicPath}` : null;
  const localMagicUrl = `${urls.local}${magicPath}`;
  const localhostMagicUrl = `${urls.localhost}${magicPath}`;
  const lanMagicUrl = urls.lan ? `${urls.lan}${magicPath}` : null;
  const tsMagicUrl = urls.tailscale ? `${urls.tailscale}${magicPath}` : null;

  sqlOps.addAuditLog({
    targetType: 'user',
    targetId: user.id,
    action: 'user.telegram_magic_link_issued',
    actor: user.name,
    details: `A personal instant sign-in link was issued via the command /login (@${from.username || from.id})`,
    ip: '127.0.0.1'
  });

  const lines = [
    '🔐 <b>Personal sign-in link to UnoAuth Studio</b>',
    '',
    `👤 <b>Account:</b> <code>${escapeHtml(user.username || user.name)}</code>`,
    `🛡 <b>Role:</b> <code>${escapeHtml(user.role.toUpperCase())}</code> (${escapeHtml(user.plan || 'Enterprise')})`,
    '⏱ <b>Validity:</b> 30 days',
    ''
  ];

  const inlineKeyboard = [];

  if (pubMagicUrl) {
    lines.push('👇 <b>Instant sign-in link:</b>');
    lines.push(`<a href="${pubMagicUrl}">${pubMagicUrl}</a>`);
    lines.push('');
    lines.push('<i>Press the button below or follow the link — and you will be signed in to the control panel instantly!</i>');
    inlineKeyboard.push([{ text: '🚀 Sign in to UnoAuth Studio', url: pubMagicUrl }]);
  } else {
    lines.push('👇 <b>Tap the sign-in link:</b>');
    if (lanMagicUrl) {
      lines.push(`📱 <b>From a phone / tablet (Wi-Fi):</b>\n<a href="${lanMagicUrl}">${lanMagicUrl}</a>\n`);
      inlineKeyboard.push([{ text: '📱 Open over Wi-Fi', url: lanMagicUrl }]);
    }
    lines.push(`💻 <b>On this PC:</b>\n<a href="${localhostMagicUrl}">${localhostMagicUrl}</a>`);
    lines.push(`(or via IP: <a href="${localMagicUrl}">${localMagicUrl}</a>)`);
    inlineKeyboard.push([{ text: '🚀 Open on this PC', url: localMagicUrl }]);
  }

  if (tsMagicUrl && !pubMagicUrl) {
    lines.push('');
    lines.push(`🌐 <b>Via Tailscale:</b>\n<a href="${tsMagicUrl}">${tsMagicUrl}</a>`);
    inlineKeyboard.push([{ text: '🌐 Open via Tailscale', url: tsMagicUrl }]);
  }

  try {
    await sendMessage(chatId, lines.join('\n'), { inline_keyboard: inlineKeyboard });
  } catch (sendErr) {
    if (sendErr.message && (sendErr.message.includes('BUTTON_URL_INVALID') || sendErr.message.includes('wrong HTTP URL'))) {
      await sendMessage(chatId, lines.join('\n'));
    } else {
      throw sendErr;
    }
  }
}

async function handleCallbackQuery(callbackQuery) {
  const { id, from, data, message } = callbackQuery;
  if (!data || !message) return;

  if (data === 'tgcmd_login') {
    await answerCallbackQuery(id, 'Generating a personal sign-in link...');
    await handleLoginCommand(message.chat.id, from);
    return;
  }

  if (data === 'tgcmd_stats') {
    await answerCallbackQuery(id, 'Loading statistics...');
    const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
    if (!user) {
      await sendMessage(message.chat.id, '❌ Your Telegram account is not linked to UnoAuth yet. Link it in the profile settings.');
      return;
    }
    const apps = sqlOps.getUserAccessibleApps(user.id, user.role);
    const licCount = sqlOps.getUserLicensesCount(user.id, user.role);
    const customersCount = db.prepare('SELECT COUNT(*) as c FROM customers').get().c;
    const releasesCount = db.prepare('SELECT COUNT(*) as c FROM releases').get().c;
    const activeDevices = db.prepare("SELECT COUNT(*) as c FROM devices WHERE status = 'active'").get().c;

    await sendMessage(
      message.chat.id,
      `📊 <b>UnoAuth Security Statistics</b>\n\n` +
      `👤 <b>User:</b> <code>${escapeHtml(user.name || user.username)}</code> (${escapeHtml(user.role.toUpperCase())})\n` +
      `📦 <b>Applications:</b> <b>${apps.length}</b>\n` +
      `🔑 <b>Active licences:</b> <b>${licCount}</b>\n` +
      `💻 <b>Online devices:</b> <b>${activeDevices}</b>\n` +
      `👥 <b>Clients:</b> <b>${customersCount}</b>\n` +
      `🚀 <b>Releases published:</b> <b>${releasesCount}</b>\n\n` +
      `<i>Cloud status: Secured by Zero-Trust Edge Cloud</i> 🛡️`
    );
    return;
  }

  const colonIdx = data.indexOf(':');
  if (colonIdx === -1) return;

  const action = data.slice(0, colonIdx);
  const token = data.slice(colonIdx + 1);

  if (action === 'tgauth_approve') {
    const authReq = sqlOps.getTelegramAuthRequest(token);

    if (!authReq || authReq.status !== 'pending') {
      await answerCallbackQuery(id, 'The request is no longer active or has already been processed', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        '⚠️ <b>The request is outdated or has already been processed</b>\n\nPlease request a new sign-in on the site.',
        { inline_keyboard: [] }
      );
      return;
    }

    try {
      const settings = sqlOps.getSettings();
      const adminIds = String(settings.UNAUTH_TELEGRAM_ADMIN_IDS || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);

      const user = sqlOps.findOrCreateTelegramUser(from, adminIds);

      const sessionToken = sqlOps.createSession(user.id, 30, authReq.ip_address || 'Telegram', `Telegram (@${from.username || from.id})`);
      const updated = sqlOps.resolveTelegramAuthRequest(token, 'approved', from, sessionToken, user.id);

      if (!updated) {
        await answerCallbackQuery(id, 'Failed to confirm the sign-in. Try again.', true);
        return;
      }

      sqlOps.addAuditLog({
        targetType: 'user',
        targetId: user.id,
        action: 'user.telegram_login',
        actor: user.name,
        details: `Successful authorisation via Telegram (@${from.username || from.id}) from IP ${authReq.ip_address}`,
        ip: authReq.ip_address
      });

      await answerCallbackQuery(id, '✅ Sign-in confirmed successfully!');

      const approvedMsg = [
        '✅ <b>Sign-in confirmed successfully!</b>',
        '',
        `🌐 <b>IP-address:</b> <code>${escapeHtml(authReq.ip_address)}</code>`,
        `👤 <b>User:</b> <code>${escapeHtml(user.username || user.name)}</code>`,
        `🛡 <b>Plan:</b> ${escapeHtml(user.plan || 'Developer Pro')}`,
        '',
        '✨ You can return to the browser — the site is already opening the control panel.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, approvedMsg, { inline_keyboard: [] });
    } catch (err) {
      console.error('[Telegram Bot] Approval error:', err);
      await answerCallbackQuery(id, `Error: ${err.message}`, true);
    }
  } else if (action === 'tgauth_reject') {
    const authReq = sqlOps.getTelegramAuthRequest(token);

    if (!authReq || authReq.status !== 'pending') {
      await answerCallbackQuery(id, 'The request is no longer active or has already been processed', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        '⚠️ <b>The request is outdated or has already been processed</b>',
        { inline_keyboard: [] }
      );
      return;
    }

    try {
      sqlOps.resolveTelegramAuthRequest(token, 'rejected', from, null, null);

      sqlOps.addAuditLog({
        targetType: 'auth',
        targetId: token,
        action: 'user.telegram_login_rejected',
        actor: from.username || String(from.id),
        details: `The user denied the sign-in request from IP ${authReq.ip_address}`,
        ip: authReq.ip_address
      });

      await answerCallbackQuery(id, '❌ Sign-in denied');

      const rejectedMsg = [
        '⛔️ <b>Sign-in denied</b>',
        '',
        `🌐 <b>IP-address:</b> <code>${escapeHtml(authReq.ip_address)}</code>`,
        '',
        'A sign-in request from this IP address has been blocked.',
        'If you did not send this request, change the passwords of your services.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, rejectedMsg, { inline_keyboard: [] });
    } catch (err) {
      console.error('[Telegram Bot] Rejection error:', err);
      await answerCallbackQuery(id, `Error: ${err.message}`, true);
    }
  } else if (action === 'tg2fa_approve' || action === 'tg2fa_reject') {
    const attempt = sqlOps.getLoginAttempt(token);

    if (!attempt) {
      await answerCallbackQuery(id, 'Sign-in attempt not found or invalid', true);
      return;
    }

    if (attempt.status === 'expired') {
      await answerCallbackQuery(id, '⏰ The attempt has expired', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        '⏰ <b>The attempt has expired</b>\n\nThe confirmation wait time has elapsed. Retry the sign-in on the site.',
        { inline_keyboard: [] }
      );
      return;
    }

    if (attempt.status !== 'pending') {
      await answerCallbackQuery(id, 'ℹ️ The attempt has already been processed', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        'ℹ️ <b>The attempt has already been processed</b>\n\nThis request was processed earlier.',
        { inline_keyboard: [] }
      );
      return;
    }

    const user = sqlOps.getUserById(attempt.user_id);
    if (!user || String(user.telegram_id) !== String(from.id)) {
      await answerCallbackQuery(id, "⛔ Forbidden: this is someone else's sign-in attempt!", true);
      return;
    }

    if (action === 'tg2fa_approve') {
      const ok = sqlOps.resolveLoginAttempt(token, 'approved', from.id);
      if (!ok) {
        await answerCallbackQuery(id, 'The attempt has already been processed', true);
        return;
      }

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.2fa.approved',
        targetType: 'login_attempt',
        targetId: token,
        details: `Sign-in confirmed via Telegram (@${from.username || from.id}) from IP ${attempt.ip_address}`,
        ip: attempt.ip_address,
        userAgent: attempt.user_agent
      });

      await answerCallbackQuery(id, '✅ Sign-in confirmed successfully!');
      const approvedMsg = [
        '✅ <b>Sign-in confirmed successfully!</b>',
        '',
        `🌐 <b>IP:</b> <code>${escapeHtml(attempt.ip_address)}</code>`,
        `💻 <b>Device:</b> ${escapeHtml(attempt.browser)} (${escapeHtml(attempt.os)})`,
        `👤 <b>Account:</b> <code>${escapeHtml(user.username)}</code>`,
        '',
        '✨ The browser is already completing authorisation to the control panel.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, approvedMsg, { inline_keyboard: [] });
      return;
    }

    if (action === 'tg2fa_reject') {
      const ok = sqlOps.resolveLoginAttempt(token, 'rejected', from.id);
      if (!ok) {
        await answerCallbackQuery(id, 'The attempt has already been processed', true);
        return;
      }

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.2fa.rejected',
        targetType: 'login_attempt',
        targetId: token,
        details: `Sign-in denied via Telegram (@${from.username || from.id}) from IP ${attempt.ip_address}`,
        ip: attempt.ip_address,
        userAgent: attempt.user_agent
      });

      await answerCallbackQuery(id, '❌ Sign-in denied');
      const rejectedMsg = [
        '⛔ <b>Sign-in denied!</b>',
        '',
        `🌐 <b>IP:</b> <code>${escapeHtml(attempt.ip_address)}</code>`,
        `💻 <b>Device:</b> ${escapeHtml(attempt.browser)} (${escapeHtml(attempt.os)})`,
        '',
        'The sign-in request has been blocked.',
        'If you did not send this request, change your password immediately.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, rejectedMsg, { inline_keyboard: [] });
      return;
    }
  }
}

async function processUpdate(update) {
  if (update.message && update.message.text) {
    const { chat, text, from } = update.message;
    console.log(`[Telegram Bot] 📩 Message from @${from.username || from.id} (${from.first_name || ''}): "${text}"`);

    const clean = text.trim();
    const cmd = clean.split(/\s+/)[0].toLowerCase().replace(/@\w+$/, '');

    // 1. Check for Telegram 2FA binding code word (e.g. UNO-8492-BIND or UNO-A1B2 or /bind <code>)
    const bindMatch = clean.match(/^(?:\/bind\s+)?(UNO-[A-Z0-9]+)$/i);
    if (bindMatch) {
      const codeWord = bindMatch[1].toUpperCase();
      try {
        const boundUser = sqlOps.useTelegramBindingToken(codeWord, from);
        sqlOps.addAuditLog({
          actorId: boundUser.id,
          actorName: boundUser.name,
          actorRole: boundUser.role,
          action: 'user.telegram_bound',
          targetType: 'user',
          targetId: boundUser.id,
          details: `Telegram account (@${from.username || from.id}) linked successfully with the code word`,
          ip: '127.0.0.1'
        });

        await sendMessage(
          chat.id,
          `✅ <b>Telegram linked successfully!</b>\n\n` +
          `👤 <b>Account:</b> <code>${escapeHtml(boundUser.username || boundUser.name)}</code>\n` +
          `🛡 <b>Plan:</b> ${escapeHtml(boundUser.plan || 'Developer')}\n\n` +
          `Two-factor authentication (2FA) is activated. From now on, every sign-in to the system sends a confirmation request to this chat.`
        );
        return;
      } catch (bindErr) {
        await sendMessage(
          chat.id,
          `❌ <b>Telegram linking error:</b>\n${escapeHtml(bindErr.message)}\n\nPlease request a new code in the security settings on the site.`
        );
        return;
      }
    }

    // 2. Check for 6-digit confirmation code (e.g. 482910)
    if (/^\d{6}$/.test(clean)) {
      const resolved = sqlOps.resolveLoginAttemptByCode(from.id, clean);
      if (resolved) {
        const { attempt, user } = resolved;
        sqlOps.addAuditLog({
          actorId: user.id,
          actorName: user.name,
          actorRole: user.role,
          action: 'auth.2fa.approved_by_code',
          targetType: 'login_attempt',
          targetId: attempt.id,
          details: `Sign-in confirmed with the code from the Telegram message (@${from.username || from.id}) from IP ${attempt.ip_address}`,
          ip: attempt.ip_address,
          userAgent: attempt.user_agent
        });

        await sendMessage(
          chat.id,
          `✅ <b>Code confirmed!</b>\n\nSign-in to the account <code>${escapeHtml(user.username || user.name)}</code> granted successfully.\nThe browser is already completing sign-in to UnoAuth Studio.`
        );
        return;
      }
    }

    // 3. /login, /sign in, /auth, /link, or simple text equivalents (INVITE COMMANDS REMOVED)
    if (cmd === '/login' || cmd === '/auth' || cmd === '/sign in' || cmd === '/link' ||
        clean.toLowerCase() === 'login' || clean.toLowerCase() === 'sign in' || clean.toLowerCase() === 'login') {
      await handleLoginCommand(chat.id, from);
      return;
    }

    // 2. /start [param]
    if (cmd === '/start') {
      const parts = clean.split(/\s+/);
      const param = parts[1] || '';
      if (param === 'login') {
        await handleLoginCommand(chat.id, from);
        return;
      }
      await handleStartCommand(chat.id, clean, from);
      return;
    }

    // 3. /help, /status
    if (cmd === '/help' || cmd === '/status') {
      await sendMessage(
        chat.id,
        '🛡 <b>UnoAuth Enterprise Security Bot</b>\n\n' +
        'Commands:\n' +
        '• <b>/login</b> — get a personal instant sign-in link to UnoAuth Studio\n' +
        '• <b>/stats</b> — summary statistics for applications, licences, and devices\n' +
        '• <b>/genkey &lt;days&gt;</b> — quick licence key generation (e.g. /genkey 30)\n' +
        '• <b>/ban &lt;hwid/ip&gt;</b> — emergency blacklisting of an offender\n' +
        '• <b>/status</b> — connectivity and gateway health check\n\n' +
        'The bot also requests sign-in confirmation for 2FA and accepts the 6-digit verification code.\n' +
        'Status: <b>Online</b> ✅',
        {
          inline_keyboard: [
            [
              { text: '🔐 Sign in to UnoAuth Studio (/login)', callback_data: 'tgcmd_login' },
              { text: '📊 Statistics (/stats)', callback_data: 'tgcmd_stats' }
            ]
          ]
        }
      );
      return;
    }

    // 4. /stats
    if (cmd === '/stats' || clean.toLowerCase() === 'statistics') {
      const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
      if (!user) {
        await sendMessage(chat.id, '❌ Your Telegram account is not linked to UnoAuth yet. Link it in the profile settings.');
        return;
      }
      const apps = sqlOps.getUserAccessibleApps(user.id, user.role);
      const licCount = sqlOps.getUserLicensesCount(user.id, user.role);
      const customersCount = db.prepare('SELECT COUNT(*) as c FROM customers').get().c;
      const releasesCount = db.prepare('SELECT COUNT(*) as c FROM releases').get().c;
      const activeDevices = db.prepare("SELECT COUNT(*) as c FROM devices WHERE status = 'active'").get().c;

      await sendMessage(
        chat.id,
        `📊 <b>UnoAuth Security Statistics</b>\n\n` +
        `👤 <b>User:</b> <code>${escapeHtml(user.name || user.username)}</code> (${escapeHtml(user.role.toUpperCase())})\n` +
        `📦 <b>Applications:</b> <b>${apps.length}</b>\n` +
        `🔑 <b>Active licences:</b> <b>${licCount}</b>\n` +
        `💻 <b>Online devices:</b> <b>${activeDevices}</b>\n` +
        `👥 <b>Clients:</b> <b>${customersCount}</b>\n` +
        `🚀 <b>Releases published:</b> <b>${releasesCount}</b>\n\n` +
        `<i>Cloud status: Secured by Zero-Trust Edge Cloud</i> 🛡️`
      );
      return;
    }

    // 5. /genkey [days]
    if (cmd === '/genkey' || cmd === '/gen') {
      const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
      if (!user) {
        await sendMessage(chat.id, '❌ Your Telegram account is not linked to UnoAuth yet.');
        return;
      }
      const apps = sqlOps.getUserAccessibleApps(user.id, user.role);
      if (apps.length === 0) {
        await sendMessage(chat.id, '⚠️ You have no applications to issue a licence for. Create an application in the control panel.');
        return;
      }

      const parts = clean.split(/\s+/);
      const days = parseInt(parts[1], 10) || 30;
      const targetApp = apps[0];

      try {
        const createdLic = sqlOps.createLicense({
          appId: targetApp.id,
          plan: 'Developer Pro',
          durationDays: days,
          notes: `Issued via the Telegram bot (@${from.username || from.id})`,
          userId: user.id,
          userRole: user.role
        });
        const licKey = createdLic.license.key;

        await sendMessage(
          chat.id,
          `✅ <b>Licence created successfully!</b>\n\n` +
          `📱 <b>Application:</b> ${escapeHtml(targetApp.name)}\n` +
          `⏳ <b>Term:</b> <b>${days} days</b>\n` +
          `🔑 <b>Key:</b>\n<code>${licKey}</code>\n\n` +
          `<i>Tap the key above to copy it.</i>`
        );
      } catch (err) {
        await sendMessage(chat.id, `❌ Key generation error: ${escapeHtml(err.message)}`);
      }
      return;
    }

    // 6. /ban <hwid_or_ip>
    if (cmd === '/ban') {
      const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
      if (!user || (user.role !== 'admin' && user.role !== 'developer')) {
        await sendMessage(chat.id, '❌ Insufficient permissions to run the blocking command.');
        return;
      }

      const parts = clean.split(/\s+/);
      const target = (parts[1] || '').trim();
      if (!target) {
        await sendMessage(chat.id, '⚠️ Format: <code>/ban &lt;HWID_or_IP&gt; [reason]</code>');
        return;
      }

      const reason = parts.slice(2).join(' ') || `Blocked via Telegram Bot (@${from.username || from.id})`;
      const isIp = /^(\d{1,3}\.){3}\d{1,3}$/.test(target);
      const banType = isIp ? 'ip' : 'hwid';

      try {
        sqlOps.addToBlacklist({
          type: banType,
          value: target,
          reason,
          addedBy: user.name || user.username
        });
        await sendMessage(
          chat.id,
          `⛔ <b>Successfully blacklisted in UnoShield Blacklist</b>\n\n` +
          `🎯 <b>Type:</b> <code>${banType.toUpperCase()}</code>\n` +
          `🔒 <b>Value:</b> <code>${escapeHtml(target)}</code>\n` +
          `📝 <b>Reason:</b> ${escapeHtml(reason)}`
        );
      } catch (err) {
        await sendMessage(chat.id, `❌ Blacklist addition error: ${escapeHtml(err.message)}`);
      }
      return;
    }

    // 4. Any other text - show prompt and available actions
    await sendMessage(
      chat.id,
      `👋 Hello, <b>${escapeHtml(from.first_name || 'user')}</b>!\n\n` +
      '• To get a personal sign-in link to the control panel, send <b>/login</b> or press the button below.\n' +
      '• To confirm a sign-in initiated in the browser, use the official link <b>«Sign in via Telegram”</b> on the site.',
      {
        inline_keyboard: [
          [
            { text: '🔐 Sign in to UnoAuth Studio (/login)', callback_data: 'tgcmd_login' }
          ]
        ]
      }
    );
  } else if (update.callback_query) {
    const { from, data } = update.callback_query;
    console.log(`[Telegram Bot] 🔘 Button press from @${from.username || from.id}: ${data}`);
    await handleCallbackQuery(update.callback_query);
  }
}

async function startPolling() {
  if (isPolling) return;

  const token = getBotToken();
  if (!token) {
    console.log('[Telegram Bot] The bot token is not set. Telegram authorisation is waiting for token configuration.');
    return;
  }

  try {
    botInfo = await callTelegram('getMe');
    console.log(`[Telegram Bot] Authorised as @${botInfo.username} (${botInfo.first_name})`);

    try {
      await callTelegram('deleteWebhook', { drop_pending_updates: false });
    } catch (e) {}
  } catch (err) {
    console.warn('[Telegram Bot] Bot token check error:', err.message);
    return;
  }

  isPolling = true;
  pollingAbortController = new AbortController();
  const currentLoopId = ++pollLoopId;
  const loopSignal = pollingAbortController.signal;

  (async () => {
    while (isPolling && currentLoopId === pollLoopId) {
      try {
        const updates = await callTelegram('getUpdates', {
          offset: currentOffset,
          timeout: 25,
          allowed_updates: ['message', 'callback_query']
        }, loopSignal);

        if (currentLoopId !== pollLoopId) break;

        if (Array.isArray(updates)) {
          for (const update of updates) {
            if (update.update_id >= currentOffset) {
              currentOffset = update.update_id + 1;
            }
            try {
              await processUpdate(update);
            } catch (procErr) {
              console.error('[Telegram Bot] Update handling error:', procErr.message);
            }
          }
        }
      } catch (err) {
        if (!isPolling || currentLoopId !== pollLoopId || err.name === 'AbortError') break;
        await new Promise(res => setTimeout(res, 3000));
      }
    }
  })();
}

function stopPolling() {
  isPolling = false;
  pollLoopId++;
  if (pollingAbortController) {
    try {
      pollingAbortController.abort();
    } catch (e) {}
    pollingAbortController = null;
  }
  botInfo = null;
}

function getBotStatus() {
  const token = getBotToken();
  const settings = sqlOps.getSettings();
  const configuredUsername = settings.UNAUTH_TELEGRAM_BOT_USERNAME || 'UnoAUTHOffisial_bot';
  const supportUrl = settings.UNAUTH_SUPPORT_URL || 'https://t.me/unoauth_support';
  return {
    isConfigured: !!token,
    isPolling,
    botUsername: botInfo?.username || configuredUsername,
    botName: botInfo?.first_name || 'UnoAuth Bot',
    supportUrl,
    termsUrl: settings.UNAUTH_TERMS_URL || '/terms.html'
  };
}

async function sendPaymentSuccessNotification({ amount, currency = 'RUB', plan, username, orderId, method = 'Platega.io' }) {
  const token = getBotToken();
  if (!token) return;

  const settings = sqlOps.getSettings ? sqlOps.getSettings() : {};
  const adminIdsStr = String(settings.UNAUTH_TELEGRAM_ADMIN_IDS || process.env.UNAUTH_TELEGRAM_ADMIN_IDS || '').trim();
  const adminIds = adminIdsStr.split(',').map(s => s.trim()).filter(Boolean);

  if (!adminIds.length) return;

  const text = 
    `💳 <b>New payment received!</b>\n\n` +
    `📦 <b>Plan:</b> <code>${escapeHtml(plan || 'Subscription')}</code>\n` +
    `💰 <b>Amount:</b> <b>${amount} ${currency}</b>\n` +
    `👤 <b>User:</b> <code>${escapeHtml(username || 'Client')}</code>\n` +
    `⚡ <b>Gateway:</b> ${escapeHtml(method)}\n` +
    `🧾 <b>Order:</b> <code>${escapeHtml(orderId || '—')}</code>\n` +
    `⏱ <b>Time:</b> ${new Date().toLocaleString('ru-RU')}`;

  for (const chatId of adminIds) {
    try {
      await callTelegram('sendMessage', {
        chat_id: chatId,
        text,
        parse_mode: 'HTML'
      });
    } catch (err) {
      console.warn(`[Telegram] Failed to send payment alert to ${chatId}:`, err.message);
    }
  }
}

module.exports = {
  startPolling,
  stopPolling,
  getBotStatus,
  callTelegram,
  formatClientDevice,
  handleStartCommand,
  handleCallbackQuery,
  handleLoginCommand,
  sendLoginAttemptNotification,
  sendPaymentSuccessNotification
};

