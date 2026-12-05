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
    throw new Error('Telegram Bot Token не настроен');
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
  if (!userAgent) return 'Веб-браузер';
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
    throw new Error('У пользователя не привязан Telegram');
  }

  const reqDate = new Date(attempt.created_at || Date.now());
  const dateStr = reqDate.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = reqDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

  const codeSection = attempt.code ? [
    '',
    `🔢 <b>Код подтверждения:</b> <code>${escapeHtml(attempt.code)}</code>`,
    '<i>Вы можете нажать кнопку ниже или ввести 6-значный код на сайте.</i>'
  ] : [];

  const lines = [
    '🔐 <b>Новая попытка входа в UnoAuth</b>',
    '',
    `<b>Аккаунт:</b> <code>${escapeHtml(user.username || user.name)}</code>`,
    '',
    `<b>Браузер:</b> ${escapeHtml(attempt.browser || 'Unknown')}`,
    `<b>ОС:</b> ${escapeHtml(attempt.os || 'Неизвестно')}`,
    `<b>Устройство:</b> ${escapeHtml(attempt.device || 'Unknown')}`,
    '',
    `<b>Примерное местоположение:</b> ${escapeHtml(attempt.location || 'Unknown location')}`,
    `<b>IP:</b> <code>${escapeHtml(attempt.ip || attempt.ip_address || '127.0.0.1')}</code>`,
    `<b>Время:</b> ${dateStr}, ${timeStr}`,
    ...codeSection,
    '',
    'Если это вы, подтвердите вход.'
  ];

  const keyboard = {
    inline_keyboard: [
      [
        { text: '✅ Подтвердить вход', callback_data: `tg2fa_approve:${attempt.id}` },
        { text: '❌ Отклонить вход', callback_data: `tg2fa_reject:${attempt.id}` }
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
        '⏰ <b>Срок действия запроса истёк</b>\n\nВремя ожидания подтверждения (5 минут) вышло. Пожалуйста, запросите новый вход на сайте.'
      );
      return;
    }

    if (authReq.status === 'approved') {
      await sendMessage(
        chatId,
        'ℹ️ <b>Запрос уже подтверждён</b>\n\nВы уже подтвердили этот вход ранее.'
      );
      return;
    }

    if (authReq.status === 'rejected') {
      await sendMessage(
        chatId,
        'ℹ️ <b>Запрос был отклонён</b>\n\nЭтот запрос был отклонён ранее.'
      );
      return;
    }

    if (authReq.status === 'pending') {
      const deviceStr = formatClientDevice(authReq.user_agent);
      const reqDate = new Date(authReq.created_at);
      const timeStr = reqDate.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      const dateStr = reqDate.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric' });

      const msg = [
        '🔐 <b>Запрос на вход в UnoAuth Studio</b>',
        '',
        `🌐 <b>IP-адрес запроса:</b> <code>${escapeHtml(authReq.ip_address)}</code>`,
        `💻 <b>Устройство / Браузер:</b> ${escapeHtml(deviceStr)}`,
        `⏱ <b>Время запроса:</b> ${dateStr} в ${timeStr}`,
        '',
        'Подтверждаете авторизацию на сайте?'
      ].join('\n');

      const keyboard = {
        inline_keyboard: [
          [
            { text: '✅ Подтвердить вход', callback_data: `tgauth_approve:${token}` },
            { text: '❌ Отклонить', callback_data: `tgauth_reject:${token}` }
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
    `👋 Привет, <b>${escapeHtml(from.first_name || 'разработчик')}</b>!\n\n` +
    'Я официальный бот безопасности <b>UnoAuth Enterprise</b>.\n' +
    'С моей помощью вы можете безопасно входить в панель управления софта без ввода пароля.\n\n' +
    '👉 Нажмите кнопку ниже или отправьте команду <b>/login</b>, чтобы получить ссылку для мгновенного входа в панель управления!',
    {
      inline_keyboard: [
        [
          { text: '🔐 Войти в UnoAuth Studio (/login)', callback_data: 'tgcmd_login' }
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
    details: `Выпущена персональная ссылка мгновенного входа через команду /login (@${from.username || from.id})`,
    ip: '127.0.0.1'
  });

  const lines = [
    '🔐 <b>Персональная ссылка для входа в UnoAuth Studio</b>',
    '',
    `👤 <b>Аккаунт:</b> <code>${escapeHtml(user.username || user.name)}</code>`,
    `🛡 <b>Роль:</b> <code>${escapeHtml(user.role.toUpperCase())}</code> (${escapeHtml(user.plan || 'Enterprise')})`,
    '⏱ <b>Срок действия:</b> 30 дней',
    ''
  ];

  const inlineKeyboard = [];

  if (pubMagicUrl) {
    lines.push('👇 <b>Ссылка для мгновенного входа:</b>');
    lines.push(`<a href="${pubMagicUrl}">${pubMagicUrl}</a>`);
    lines.push('');
    lines.push('<i>Нажмите кнопку ниже или перейдите по ссылке — вы моментально войдете в панель управления!</i>');
    inlineKeyboard.push([{ text: '🚀 Войти в UnoAuth Studio', url: pubMagicUrl }]);
  } else {
    lines.push('👇 <b>Нажмите на ссылку для входа:</b>');
    if (lanMagicUrl) {
      lines.push(`📱 <b>С телефона / планшета (Wi-Fi):</b>\n<a href="${lanMagicUrl}">${lanMagicUrl}</a>\n`);
      inlineKeyboard.push([{ text: '📱 Открыть по Wi-Fi', url: lanMagicUrl }]);
    }
    lines.push(`💻 <b>На этом ПК:</b>\n<a href="${localhostMagicUrl}">${localhostMagicUrl}</a>`);
    lines.push(`(или через IP: <a href="${localMagicUrl}">${localMagicUrl}</a>)`);
    inlineKeyboard.push([{ text: '🚀 Открыть на этом ПК', url: localMagicUrl }]);
  }

  if (tsMagicUrl && !pubMagicUrl) {
    lines.push('');
    lines.push(`🌐 <b>Через Tailscale:</b>\n<a href="${tsMagicUrl}">${tsMagicUrl}</a>`);
    inlineKeyboard.push([{ text: '🌐 Открыть через Tailscale', url: tsMagicUrl }]);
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
    await answerCallbackQuery(id, 'Генерируем персональную ссылку для входа...');
    await handleLoginCommand(message.chat.id, from);
    return;
  }

  if (data === 'tgcmd_stats') {
    await answerCallbackQuery(id, 'Загружаем статистику...');
    const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
    if (!user) {
      await sendMessage(message.chat.id, '❌ Ваш Telegram-аккаунт еще не привязан к UnoAuth. Выполните привязку в настройках профиля.');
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
      `👤 <b>Пользователь:</b> <code>${escapeHtml(user.name || user.username)}</code> (${escapeHtml(user.role.toUpperCase())})\n` +
      `📦 <b>Приложений:</b> <b>${apps.length}</b>\n` +
      `🔑 <b>Активных лицензий:</b> <b>${licCount}</b>\n` +
      `💻 <b>Онлайн устройств:</b> <b>${activeDevices}</b>\n` +
      `👥 <b>Клиентов:</b> <b>${customersCount}</b>\n` +
      `🚀 <b>Опубликовано релизов:</b> <b>${releasesCount}</b>\n\n` +
      `<i>Статус облака: Защищено Zero-Trust Edge Cloud</i> 🛡️`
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
      await answerCallbackQuery(id, 'Запрос более не активен или уже обработан', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        '⚠️ <b>Запрос устарел или уже обработан</b>\n\nПожалуйста, запросите новый вход на сайте.',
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
        await answerCallbackQuery(id, 'Не удалось подтвердить вход. Попробуйте снова.', true);
        return;
      }

      sqlOps.addAuditLog({
        targetType: 'user',
        targetId: user.id,
        action: 'user.telegram_login',
        actor: user.name,
        details: `Успешная авторизация через Telegram (@${from.username || from.id}) с IP ${authReq.ip_address}`,
        ip: authReq.ip_address
      });

      await answerCallbackQuery(id, '✅ Вход успешно подтверждён!');

      const approvedMsg = [
        '✅ <b>Вход успешно подтверждён!</b>',
        '',
        `🌐 <b>IP-адрес:</b> <code>${escapeHtml(authReq.ip_address)}</code>`,
        `👤 <b>Пользователь:</b> <code>${escapeHtml(user.username || user.name)}</code>`,
        `🛡 <b>Тариф:</b> ${escapeHtml(user.plan || 'Developer Pro')}`,
        '',
        '✨ Вы можете вернуться в браузер — сайт уже открывает панель управления.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, approvedMsg, { inline_keyboard: [] });
    } catch (err) {
      console.error('[Telegram Bot] Approval error:', err);
      await answerCallbackQuery(id, `Ошибка: ${err.message}`, true);
    }
  } else if (action === 'tgauth_reject') {
    const authReq = sqlOps.getTelegramAuthRequest(token);

    if (!authReq || authReq.status !== 'pending') {
      await answerCallbackQuery(id, 'Запрос более не активен или уже обработан', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        '⚠️ <b>Запрос устарел или уже обработан</b>',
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
        details: `Пользователь отклонил запрос на вход с IP ${authReq.ip_address}`,
        ip: authReq.ip_address
      });

      await answerCallbackQuery(id, '❌ Вход отклонён');

      const rejectedMsg = [
        '⛔️ <b>Вход отклонён</b>',
        '',
        `🌐 <b>IP-адрес:</b> <code>${escapeHtml(authReq.ip_address)}</code>`,
        '',
        'Запрос на вход с этого IP-адреса был заблокирован.',
        'Если вы не отправляли данный запрос, рекомендуем сменить пароли ваших сервисов.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, rejectedMsg, { inline_keyboard: [] });
    } catch (err) {
      console.error('[Telegram Bot] Rejection error:', err);
      await answerCallbackQuery(id, `Ошибка: ${err.message}`, true);
    }
  } else if (action === 'tg2fa_approve' || action === 'tg2fa_reject') {
    const attempt = sqlOps.getLoginAttempt(token);

    if (!attempt) {
      await answerCallbackQuery(id, 'Попытка входа не найдена или недействительна', true);
      return;
    }

    if (attempt.status === 'expired') {
      await answerCallbackQuery(id, '⏰ Срок действия попытки истёк', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        '⏰ <b>Срок действия попытки истёк</b>\n\nВремя ожидания подтверждения вышло. Повторите попытку входа на сайте.',
        { inline_keyboard: [] }
      );
      return;
    }

    if (attempt.status !== 'pending') {
      await answerCallbackQuery(id, 'ℹ️ Попытка уже обработана', true);
      await editMessageText(
        message.chat.id,
        message.message_id,
        'ℹ️ <b>Попытка уже обработана</b>\n\nЭтот запрос был обработан ранее.',
        { inline_keyboard: [] }
      );
      return;
    }

    const user = sqlOps.getUserById(attempt.user_id);
    if (!user || String(user.telegram_id) !== String(from.id)) {
      await answerCallbackQuery(id, '⛔ Запрещено: это чужая попытка входа!', true);
      return;
    }

    if (action === 'tg2fa_approve') {
      const ok = sqlOps.resolveLoginAttempt(token, 'approved', from.id);
      if (!ok) {
        await answerCallbackQuery(id, 'Попытка уже была обработана', true);
        return;
      }

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.2fa.approved',
        targetType: 'login_attempt',
        targetId: token,
        details: `Вход подтвержден через Telegram (@${from.username || from.id}) с IP ${attempt.ip_address}`,
        ip: attempt.ip_address,
        userAgent: attempt.user_agent
      });

      await answerCallbackQuery(id, '✅ Вход успешно подтверждён!');
      const approvedMsg = [
        '✅ <b>Вход успешно подтверждён!</b>',
        '',
        `🌐 <b>IP:</b> <code>${escapeHtml(attempt.ip_address)}</code>`,
        `💻 <b>Устройство:</b> ${escapeHtml(attempt.browser)} (${escapeHtml(attempt.os)})`,
        `👤 <b>Аккаунт:</b> <code>${escapeHtml(user.username)}</code>`,
        '',
        '✨ Браузер уже завершает авторизацию в панель управления.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, approvedMsg, { inline_keyboard: [] });
      return;
    }

    if (action === 'tg2fa_reject') {
      const ok = sqlOps.resolveLoginAttempt(token, 'rejected', from.id);
      if (!ok) {
        await answerCallbackQuery(id, 'Попытка уже была обработана', true);
        return;
      }

      sqlOps.addAuditLog({
        actorId: user.id,
        actorName: user.name,
        actorRole: user.role,
        action: 'auth.2fa.rejected',
        targetType: 'login_attempt',
        targetId: token,
        details: `Вход отклонен через Telegram (@${from.username || from.id}) с IP ${attempt.ip_address}`,
        ip: attempt.ip_address,
        userAgent: attempt.user_agent
      });

      await answerCallbackQuery(id, '❌ Вход отклонён');
      const rejectedMsg = [
        '⛔ <b>Вход отклонён!</b>',
        '',
        `🌐 <b>IP:</b> <code>${escapeHtml(attempt.ip_address)}</code>`,
        `💻 <b>Устройство:</b> ${escapeHtml(attempt.browser)} (${escapeHtml(attempt.os)})`,
        '',
        'Запрос на вход был заблокирован.',
        'Если вы не отправляли данный запрос, рекомендуем немедленно сменить пароль.'
      ].join('\n');

      await editMessageText(message.chat.id, message.message_id, rejectedMsg, { inline_keyboard: [] });
      return;
    }
  }
}

async function processUpdate(update) {
  if (update.message && update.message.text) {
    const { chat, text, from } = update.message;
    console.log(`[Telegram Bot] 📩 Сообщение от @${from.username || from.id} (${from.first_name || ''}): "${text}"`);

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
          details: `Telegram аккаунт (@${from.username || from.id}) успешно привязан по кодовому слову`,
          ip: '127.0.0.1'
        });

        await sendMessage(
          chat.id,
          `✅ <b>Telegram успешно привязан!</b>\n\n` +
          `👤 <b>Аккаунт:</b> <code>${escapeHtml(boundUser.username || boundUser.name)}</code>\n` +
          `🛡 <b>Тариф:</b> ${escapeHtml(boundUser.plan || 'Developer')}\n\n` +
          `Двухфакторная аутентификация (2FA) активирована. Теперь при каждом входе в систему вы будете получать запрос на подтверждение в этот чат.`
        );
        return;
      } catch (bindErr) {
        await sendMessage(
          chat.id,
          `❌ <b>Ошибка привязки Telegram:</b>\n${escapeHtml(bindErr.message)}\n\nПожалуйста, запросите новый код в настройках безопасности на сайте.`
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
          details: `Вход подтвержден кодом из сообщения Telegram (@${from.username || from.id}) с IP ${attempt.ip_address}`,
          ip: attempt.ip_address,
          userAgent: attempt.user_agent
        });

        await sendMessage(
          chat.id,
          `✅ <b>Код подтверждён!</b>\n\nВход в аккаунт <code>${escapeHtml(user.username || user.name)}</code> успешно разрешён.\nБраузер уже завершает вход в UnoAuth Studio.`
        );
        return;
      }
    }

    // 3. /login, /войти, /auth, /link, or simple text equivalents (INVITE COMMANDS REMOVED)
    if (cmd === '/login' || cmd === '/auth' || cmd === '/войти' || cmd === '/link' ||
        clean.toLowerCase() === 'логин' || clean.toLowerCase() === 'войти' || clean.toLowerCase() === 'login') {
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
        'Команды:\n' +
        '• <b>/login</b> — получить персональную ссылку мгновенного входа в UnoAuth Studio\n' +
        '• <b>/stats</b> — сводная статистика по приложениям, лицензиям и устройствам\n' +
        '• <b>/genkey &lt;дни&gt;</b> — быстрая генерация лицензионного ключа (напр. /genkey 30)\n' +
        '• <b>/ban &lt;hwid/ip&gt;</b> — экстренная блокировка нарушителя в черном списке\n' +
        '• <b>/status</b> — проверка связи и состояния шлюза\n\n' +
        'Бот также запрашивает подтверждение входа при 2FA и принимает 6-значный проверочный код.\n' +
        'Статус: <b>Онлайн</b> ✅',
        {
          inline_keyboard: [
            [
              { text: '🔐 Войти в UnoAuth Studio (/login)', callback_data: 'tgcmd_login' },
              { text: '📊 Статистика (/stats)', callback_data: 'tgcmd_stats' }
            ]
          ]
        }
      );
      return;
    }

    // 4. /stats
    if (cmd === '/stats' || clean.toLowerCase() === 'статистика') {
      const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
      if (!user) {
        await sendMessage(chat.id, '❌ Ваш Telegram-аккаунт еще не привязан к UnoAuth. Выполните привязку в настройках профиля.');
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
        `👤 <b>Пользователь:</b> <code>${escapeHtml(user.name || user.username)}</code> (${escapeHtml(user.role.toUpperCase())})\n` +
        `📦 <b>Приложений:</b> <b>${apps.length}</b>\n` +
        `🔑 <b>Активных лицензий:</b> <b>${licCount}</b>\n` +
        `💻 <b>Онлайн устройств:</b> <b>${activeDevices}</b>\n` +
        `👥 <b>Клиентов:</b> <b>${customersCount}</b>\n` +
        `🚀 <b>Опубликовано релизов:</b> <b>${releasesCount}</b>\n\n` +
        `<i>Статус облака: Защищено Zero-Trust Edge Cloud</i> 🛡️`
      );
      return;
    }

    // 5. /genkey [days]
    if (cmd === '/genkey' || cmd === '/gen') {
      const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
      if (!user) {
        await sendMessage(chat.id, '❌ Ваш Telegram-аккаунт еще не привязан к UnoAuth.');
        return;
      }
      const apps = sqlOps.getUserAccessibleApps(user.id, user.role);
      if (apps.length === 0) {
        await sendMessage(chat.id, '⚠️ У вас нет ни одного приложения для выпуска лицензии. Создайте приложение в панели управления.');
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
          notes: `Выпущен через Telegram бот (@${from.username || from.id})`,
          userId: user.id,
          userRole: user.role
        });
        const licKey = createdLic.license.key;

        await sendMessage(
          chat.id,
          `✅ <b>Лицензия успешно создана!</b>\n\n` +
          `📱 <b>Приложение:</b> ${escapeHtml(targetApp.name)}\n` +
          `⏳ <b>Срок:</b> <b>${days} дней</b>\n` +
          `🔑 <b>Ключ:</b>\n<code>${licKey}</code>\n\n` +
          `<i>Нажмите на ключ выше, чтобы скопировать его.</i>`
        );
      } catch (err) {
        await sendMessage(chat.id, `❌ Ошибка генерации ключа: ${escapeHtml(err.message)}`);
      }
      return;
    }

    // 6. /ban <hwid_or_ip>
    if (cmd === '/ban') {
      const user = db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(String(from.id));
      if (!user || (user.role !== 'admin' && user.role !== 'developer')) {
        await sendMessage(chat.id, '❌ Недостаточно прав для выполнения команды блокировки.');
        return;
      }

      const parts = clean.split(/\s+/);
      const target = (parts[1] || '').trim();
      if (!target) {
        await sendMessage(chat.id, '⚠️ Формат: <code>/ban &lt;HWID_или_IP&gt; [причина]</code>');
        return;
      }

      const reason = parts.slice(2).join(' ') || `Заблокировано через Telegram Bot (@${from.username || from.id})`;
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
          `⛔ <b>Успешно заблокировано в UnoShield Blacklist</b>\n\n` +
          `🎯 <b>Тип:</b> <code>${banType.toUpperCase()}</code>\n` +
          `🔒 <b>Значение:</b> <code>${escapeHtml(target)}</code>\n` +
          `📝 <b>Причина:</b> ${escapeHtml(reason)}`
        );
      } catch (err) {
        await sendMessage(chat.id, `❌ Ошибка добавления в черный список: ${escapeHtml(err.message)}`);
      }
      return;
    }

    // 4. Any other text - show prompt and available actions
    await sendMessage(
      chat.id,
      `👋 Здравствуйте, <b>${escapeHtml(from.first_name || 'пользователь')}</b>!\n\n` +
      '• Чтобы получить персональную ссылку для входа в панель управления, отправьте <b>/login</b> или нажмите кнопку ниже.\n' +
      '• Чтобы подтвердить вход, инициированный в браузере, используйте официальную ссылку <b>«Войти через Telegram»</b> на сайте.',
      {
        inline_keyboard: [
          [
            { text: '🔐 Войти в UnoAuth Studio (/login)', callback_data: 'tgcmd_login' }
          ]
        ]
      }
    );
  } else if (update.callback_query) {
    const { from, data } = update.callback_query;
    console.log(`[Telegram Bot] 🔘 Нажатие кнопки от @${from.username || from.id}: ${data}`);
    await handleCallbackQuery(update.callback_query);
  }
}

async function startPolling() {
  if (isPolling) return;

  const token = getBotToken();
  if (!token) {
    console.log('[Telegram Bot] Токен бота не задан. Авторизация через Telegram ожидает настройки токена.');
    return;
  }

  try {
    botInfo = await callTelegram('getMe');
    console.log(`[Telegram Bot] Авторизован как @${botInfo.username} (${botInfo.first_name})`);

    try {
      await callTelegram('deleteWebhook', { drop_pending_updates: false });
    } catch (e) {}
  } catch (err) {
    console.warn('[Telegram Bot] Ошибка проверки токена бота:', err.message);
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
              console.error('[Telegram Bot] Ошибка обработки обновления:', procErr.message);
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
    `💳 <b>Новое поступление оплаты!</b>\n\n` +
    `📦 <b>Тариф:</b> <code>${escapeHtml(plan || 'Подписка')}</code>\n` +
    `💰 <b>Сумма:</b> <b>${amount} ${currency}</b>\n` +
    `👤 <b>Пользователь:</b> <code>${escapeHtml(username || 'Клиент')}</code>\n` +
    `⚡ <b>Шлюз:</b> ${escapeHtml(method)}\n` +
    `🧾 <b>Заказ:</b> <code>${escapeHtml(orderId || '—')}</code>\n` +
    `⏱ <b>Время:</b> ${new Date().toLocaleString('ru-RU')}`;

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

