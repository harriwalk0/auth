'use strict';
/**
 * UnoAuth Enterprise - Turnkey Cloud Shop & Telegram Bot Engine
 *
 * Runs 24/7 cloud polling instances for all seller shops configured in UnoAuth.
 * Handles:
 *   - /start with product catalogs and custom welcome messages
 *   - /mykeys for instant self-service access to active license keys
 *   - Telegram Stars payments via native sendInvoice (currency: XTR)
 *   - Instant & Crypto payments (CryptoBot integration)
 *   - Automatic key generation in SQLite via sqlOps.createLicense
 *   - Discord Webhook rich embed notifications for purchases
 *   - Multi-tenant isolation: faults in one shop bot do not affect others
 */

const { db, sqlOps } = require('./db.js');

const activeBots = new Map(); // shopId -> { abortController, pollLoopId, shop, botInfo, offset }

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function calculateStarsPrice(price, currency = 'RUB') {
  const num = Number(price) || 1;
  const curr = String(currency || 'RUB').toUpperCase();
  if (curr === 'STARS') return Math.max(1, Math.round(num));
  if (curr === 'USD') return Math.max(1, Math.round(num * 50));
  if (curr === 'EUR') return Math.max(1, Math.round(num * 55));
  // For RUB, 1 Telegram Star ≈ 1.5 - 2 RUB
  return Math.max(1, Math.round(num / 1.5));
}

async function callTelegramApi(token, method, body = {}, customSignal = null) {
  if (!token) throw new Error('Telegram Bot Token не указан');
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

  const data = await response.json().catch(() => ({ ok: false, description: 'Invalid JSON response from Telegram' }));
  if (!data.ok) {
    const err = new Error(data.description || `Telegram API error: ${method}`);
    err.errorCode = data.error_code;
    throw err;
  }
  return data.result;
}

async function sendShopMessage(token, chatId, text, replyMarkup = null) {
  const body = {
    chat_id: chatId,
    text,
    parse_mode: 'HTML'
  };
  if (replyMarkup) {
    body.reply_markup = replyMarkup;
  }
  return callTelegramApi(token, 'sendMessage', body);
}

async function editShopMessageText(token, chatId, messageId, text, replyMarkup = null) {
  const body = {
    chat_id: chatId,
    message_id: messageId,
    text,
    parse_mode: 'HTML'
  };
  if (replyMarkup !== null) {
    body.reply_markup = replyMarkup;
  }
  return callTelegramApi(token, 'editMessageText', body);
}

async function answerShopCallbackQuery(token, callbackQueryId, text = '', showAlert = false) {
  return callTelegramApi(token, 'answerCallbackQuery', {
    callback_query_id: callbackQueryId,
    text,
    show_alert: showAlert
  });
}

async function sendShopDiscordNotification(shop, data = {}) {
  const url = shop?.discord_webhook_url;
  if (!url || typeof url !== 'string' || !url.startsWith('http')) return;

  try {
    const payload = {
      username: `${shop.name || 'UnoAuth'} Sales Bot`,
      embeds: [{
        title: data.title || '🎉 Новая покупка в магазине!',
        description: data.description || `Покупатель приобрел **${data.productName || 'Товар'}**`,
        color: 0x10b981,
        fields: [
          { name: '📦 Товар', value: String(data.productName || 'Подписка'), inline: true },
          { name: '💰 Стоимость', value: `${data.price || 0} ${shop.currency || 'RUB'}`, inline: true },
          { name: '⏳ Срок', value: `${data.durationDays || '—'} дн.`, inline: true },
          { name: '🔑 Ключ', value: `\`${data.key || '—'}\``, inline: false },
          { name: '👤 Покупатель', value: String(data.buyer || 'Telegram User'), inline: true },
          { name: '⚡ Метод оплаты', value: String(data.method || 'Telegram Bot'), inline: true }
        ],
        footer: { text: `UnoAuth Cloud Shop Engine • ${shop.name || 'Store'}` },
        timestamp: new Date().toISOString()
      }]
    };

    await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000)
    });
  } catch (err) {
    console.warn(`[Shop Bot Manager] Discord notification error (${shop.name}):`, err.message);
  }
}

function buildCatalogKeyboard(shop) {
  const products = Array.isArray(shop.products) ? shop.products : [];
  const curr = shop.currency || 'RUB';
  const rows = [];

  for (const p of products) {
    rows.push([
      {
        text: `⚡ ${p.name} — ${p.price} ${curr}`,
        callback_data: `buy_${p.id}`
      }
    ]);
  }

  rows.push([
    { text: '🔑 Мои покупки', callback_data: 'my_keys' },
    { text: 'ℹ️ О магазине', callback_data: 'shop_info' }
  ]);

  return { inline_keyboard: rows };
}

function buildCatalogText(shop) {
  const greeting = shop.description && shop.description.trim()
    ? escapeHtml(shop.description.trim())
    : 'Выберите подходящий тариф подписки ниже.\nЛицензионный ключ выдается моментально сразу после подтверждения оплаты.';

  return `👋 <b>Добро пожаловать в официальный магазин ${escapeHtml(shop.name)}!</b>\n\n${greeting}`;
}

async function handleShopStart(shop, chatId, text, from) {
  const token = shop.telegram_bot_token;
  const parts = (text || '').trim().split(/\s+/);
  const param = parts[1] || '';

  if (param.startsWith('buy_')) {
    const prodId = param.replace('buy_', '');
    const products = Array.isArray(shop.products) ? shop.products : [];
    const product = products.find(p => p.id === prodId);
    if (product) {
      return handleProductSelected(shop, chatId, null, product, from);
    }
  }

  if (param === 'mykeys') {
    return handleMyKeys(shop, chatId, from);
  }

  const welcomeText = buildCatalogText(shop);
  const keyboard = buildCatalogKeyboard(shop);
  return sendShopMessage(token, chatId, welcomeText, keyboard);
}

async function handleMyKeys(shop, chatId, from, messageId = null) {
  const token = shop.telegram_bot_token;
  const userIdStr = String(from.id);
  const usernameStr = from.username ? `@${from.username}` : '';
  const searchPattern = `%${userIdStr}%`;

  let rows = [];
  try {
    rows = db.prepare(`
      SELECT * FROM licenses 
      WHERE app_id = ? 
        AND (customer_name LIKE ? OR notes LIKE ?)
      ORDER BY created_at DESC 
      LIMIT 10
    `).all(shop.app_id, searchPattern, searchPattern);
  } catch (err) {
    console.warn('[Shop Bot Manager] Error fetching licenses:', err.message);
  }

  let text;
  if (!rows || rows.length === 0) {
    text = `🔑 <b>Ваши покупки в магазине «${escapeHtml(shop.name)}»:</b>\n\n` +
      `У вас пока нет купленных лицензий для приложения <b>${escapeHtml(shop.name)}</b>.\n\n` +
      `<i>Нажмите кнопку ниже, чтобы открыть каталог и выбрать тариф.</i>`;
  } else {
    const lines = [
      `🔑 <b>Ваши приобретенные лицензии («${escapeHtml(shop.name)}»):</b>\n`
    ];
    rows.forEach((lic, i) => {
      const isExpired = lic.expires_at && new Date(lic.expires_at) < new Date();
      const statusIcon = lic.status === 'active' && !isExpired ? '🟢' : '🔴';
      const statusText = lic.status === 'active' && !isExpired ? 'Активна' : (isExpired ? 'Истекла' : lic.status);
      const expiresStr = lic.expires_at ? new Date(lic.expires_at).toLocaleDateString('ru-RU') : 'Бессрочно';

      lines.push(
        `<b>${i + 1}. Тариф:</b> ${escapeHtml(lic.plan)} (${statusIcon} ${statusText})\n` +
        `🔑 <b>Ключ:</b> <code>${escapeHtml(lic.key)}</code>\n` +
        `⏳ <b>Действует до:</b> ${expiresStr}\n`
      );
    });
    lines.push('<i>Нажмите на ключ выше, чтобы скопировать его в буфер обмена.</i>');
    text = lines.join('\n');
  }

  const keyboard = {
    inline_keyboard: [
      [{ text: '🛒 Каталог товаров', callback_data: 'catalog' }]
    ]
  };

  if (messageId) {
    return editShopMessageText(token, chatId, messageId, text, keyboard);
  }
  return sendShopMessage(token, chatId, text, keyboard);
}

async function handleProductSelected(shop, chatId, messageId, product, from) {
  const token = shop.telegram_bot_token;
  const curr = shop.currency || 'RUB';
  const starsAmount = calculateStarsPrice(product.price, curr);
  const gateways = shop.payment_gateways || {};

  const text = 
    `💎 <b>${escapeHtml(product.name)}</b>\n\n` +
    `📝 ${escapeHtml(product.description || 'Лицензионный доступ к приложению')}\n` +
    `⏳ <b>Срок действия:</b> <b>${product.duration_days} дней</b>\n` +
    `💰 <b>Стоимость:</b> <b>${product.price} ${escapeHtml(curr)}</b>\n\n` +
    `<i>Выберите удобный способ оплаты. После оплаты ключ выдается моментально:</i>`;

  const inlineKeyboard = [];

  // Telegram Stars (default & zero-config in Telegram)
  if (gateways.telegram_stars?.enabled !== false) {
    inlineKeyboard.push([
      { text: `⭐️ Оплатить Telegram Stars (${starsAmount} ⭐️)`, callback_data: `pay_stars_${product.id}` }
    ]);
  }

  // CryptoBot
  if (gateways.cryptobot?.enabled && gateways.cryptobot?.token) {
    inlineKeyboard.push([
      { text: `💎 CryptoBot (USDT, TON, BTC)`, callback_data: `pay_crypto_${product.id}` }
    ]);
  }

  // Instant / Test / Demo payment option
  inlineKeyboard.push([
    { text: `⚡ Быстрая выдача ключа (Тест / СБП)`, callback_data: `pay_instant_${product.id}` }
  ]);

  // Back button
  inlineKeyboard.push([
    { text: `⬅️ Назад в каталог`, callback_data: 'catalog' }
  ]);

  const keyboard = { inline_keyboard: inlineKeyboard };

  if (messageId) {
    return editShopMessageText(token, chatId, messageId, text, keyboard);
  }
  return sendShopMessage(token, chatId, text, keyboard);
}

async function handleShopCallbackQuery(shop, callbackQuery) {
  const token = shop.telegram_bot_token;
  const { id, data, message, from } = callbackQuery;
  if (!data || !message) return;

  const chatId = message.chat.id;
  const messageId = message.message_id;

  // 1. Return to catalog
  if (data === 'catalog' || data === 'start_menu') {
    await answerShopCallbackQuery(token, id);
    const welcomeText = buildCatalogText(shop);
    const keyboard = buildCatalogKeyboard(shop);
    return editShopMessageText(token, chatId, messageId, welcomeText, keyboard);
  }

  // 2. View keys
  if (data === 'my_keys') {
    await answerShopCallbackQuery(token, id);
    return handleMyKeys(shop, chatId, from, messageId);
  }

  // 3. Shop info
  if (data === 'shop_info') {
    await answerShopCallbackQuery(token, id);
    const products = Array.isArray(shop.products) ? shop.products : [];
    const infoText = 
      `ℹ️ <b>О магазине «${escapeHtml(shop.name)}»</b>\n\n` +
      `📦 <b>Приложение:</b> ${escapeHtml(shop.name)}\n` +
      `⚡ <b>Доступно тарифов:</b> ${products.length}\n` +
      `🛡️ <b>Защита UnoAuth:</b> Активна (Zero-Trust Cloud)\n\n` +
      `<i>Все лицензионные ключи генерируются сертифицированным ядром UnoAuth в реальном времени.</i>`;
    const keyboard = {
      inline_keyboard: [
        [{ text: '🛒 В каталог', callback_data: 'catalog' }]
      ]
    };
    return editShopMessageText(token, chatId, messageId, infoText, keyboard);
  }

  // 4. Product details: buy_{id}
  if (data.startsWith('buy_')) {
    const prodId = data.replace('buy_', '');
    const products = Array.isArray(shop.products) ? shop.products : [];
    const product = products.find(p => p.id === prodId) || products[0];

    if (!product) {
      await answerShopCallbackQuery(token, id, 'Товар не найден', true);
      return;
    }

    await answerShopCallbackQuery(token, id);
    return handleProductSelected(shop, chatId, messageId, product, from);
  }

  // 5. Pay with Telegram Stars: pay_stars_{id}
  if (data.startsWith('pay_stars_')) {
    const prodId = data.replace('pay_stars_', '');
    const products = Array.isArray(shop.products) ? shop.products : [];
    const product = products.find(p => p.id === prodId) || products[0];

    if (!product) {
      await answerShopCallbackQuery(token, id, 'Товар не найден', true);
      return;
    }

    const starsAmount = calculateStarsPrice(product.price, shop.currency);
    await answerShopCallbackQuery(token, id, 'Формируем счет Telegram Stars...');

    try {
      await callTelegramApi(token, 'sendInvoice', {
        chat_id: chatId,
        title: `${shop.name}: ${product.name}`,
        description: product.description || `Подписка на ${product.duration_days} дн. Ключ выдается моментально.`,
        payload: JSON.stringify({
          shopId: shop.id,
          appId: shop.app_id,
          productId: product.id,
          userId: from.id,
          username: from.username || ''
        }),
        currency: 'XTR',
        prices: [{ label: product.name, amount: starsAmount }]
      });
    } catch (err) {
      console.error('[Shop Bot Manager] Failed to send Stars invoice:', err.message);
      await sendShopMessage(token, chatId, `⚠️ Ошибка выставления счета Telegram Stars: ${escapeHtml(err.message)}`);
    }
    return;
  }

  // 6. Pay with CryptoBot: pay_crypto_{id}
  if (data.startsWith('pay_crypto_')) {
    const prodId = data.replace('pay_crypto_', '');
    const products = Array.isArray(shop.products) ? shop.products : [];
    const product = products.find(p => p.id === prodId) || products[0];

    const cryptoToken = shop.payment_gateways?.cryptobot?.token;
    if (!cryptoToken) {
      await answerShopCallbackQuery(token, id, 'Оплата CryptoBot настраивается владельцем. Выберите Telegram Stars или быструю выдачу.', true);
      return;
    }

    await answerShopCallbackQuery(token, id, 'Создаем счет CryptoBot...');
    try {
      const cryptoRes = await fetch('https://pay.crypt.bot/api/createInvoice', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Crypto-Pay-API-Token': cryptoToken
        },
        body: JSON.stringify({
          asset: 'USDT',
          amount: (Math.max(1, (Number(product.price) || 10) / (shop.currency === 'USD' ? 1 : 95))).toFixed(2),
          description: `${shop.name} — ${product.name}`,
          payload: JSON.stringify({ shopId: shop.id, productId: product.id, userId: from.id })
        }),
        signal: AbortSignal.timeout(8000)
      });

      const cryptoData = await cryptoRes.json();
      if (cryptoData.ok && cryptoData.result?.bot_invoice_url) {
        await sendShopMessage(
          token,
          chatId,
          `💎 <b>Счет в CryptoBot готов к оплате!</b>\n\n` +
          `📦 <b>Товар:</b> ${escapeHtml(product.name)}\n` +
          `💰 <b>Сумма:</b> <b>${cryptoData.result.amount} ${cryptoData.result.asset}</b>\n\n` +
          `<i>После завершения оплаты в CryptoBot бот моментально пришлет ваш лицензионный ключ.</i>`,
          {
            inline_keyboard: [
              [{ text: '💳 Оплатить в @CryptoBot ↗', url: cryptoData.result.bot_invoice_url }],
              [{ text: '⬅️ Назад в каталог', callback_data: 'catalog' }]
            ]
          }
        );
      } else {
        throw new Error(cryptoData.description || 'Не удалось создать счет в CryptoBot');
      }
    } catch (err) {
      console.warn('[Shop Bot Manager] CryptoBot API error:', err.message);
      await sendShopMessage(token, chatId, `⚠️ Не удалось связаться с CryptoBot: ${escapeHtml(err.message)}. Попробуйте оплатить через Telegram Stars.`);
    }
    return;
  }

  // 7. Instant / Test checkout: pay_instant_{id}
  if (data.startsWith('pay_instant_')) {
    const prodId = data.replace('pay_instant_', '');
    const products = Array.isArray(shop.products) ? shop.products : [];
    const product = products.find(p => p.id === prodId) || products[0];

    if (!product) {
      await answerShopCallbackQuery(token, id, 'Товар не найден', true);
      return;
    }

    await answerShopCallbackQuery(token, id, 'Генерируем лицензионный ключ...');

    try {
      const owner = db.prepare('SELECT role FROM users WHERE id = ?').get(shop.user_id);
      const licRes = sqlOps.createLicense({
        appId: shop.app_id,
        plan: product.plan || 'Standard',
        durationDays: Number(product.duration_days) || 30,
        customerName: `@${from.username || from.id} (TG: ${from.id})`,
        notes: `Выдано через Telegram-бота магазина "${shop.name}" (@${from.username || from.id})`,
        userId: shop.user_id,
        userRole: owner?.role || 'admin'
      });

      const key = licRes.license.key;

      await sendShopMessage(
        token,
        chatId,
        `🎉 <b>Ключ успешно сформирован!</b>\n\n` +
        `📦 <b>Товар:</b> ${escapeHtml(product.name)}\n` +
        `⏳ <b>Срок действия:</b> <b>${product.duration_days} дней</b>\n\n` +
        `🔑 <b>Ваш лицензионный ключ:</b>\n` +
        `<code>${key}</code>\n\n` +
        `<i>Нажмите на ключ выше, чтобы скопировать его. Спасибо за использование UnoAuth!</i>`,
        {
          inline_keyboard: [
            [{ text: '🔑 Мои покупки', callback_data: 'my_keys' }],
            [{ text: '🛒 Каталог товаров', callback_data: 'catalog' }]
          ]
        }
      );

      // Trigger Discord notification
      sendShopDiscordNotification(shop, {
        title: '🎉 Новая выдача ключа в магазине!',
        productName: product.name,
        price: product.price,
        durationDays: product.duration_days,
        key,
        buyer: `@${from.username || from.id} (ID: ${from.id})`,
        method: 'Быстрая выдача / Telegram Bot'
      });
    } catch (err) {
      console.error('[Shop Bot Manager] Instant license generation error:', err.message);
      await sendShopMessage(token, chatId, `❌ Ошибка генерации ключа: ${escapeHtml(err.message)}`);
    }
  }
}

async function processShopUpdate(shop, update) {
  const token = shop.telegram_bot_token;
  if (!token) return;

  // 1. Message
  if (update.message) {
    const msg = update.message;
    const chatId = msg.chat?.id;
    const from = msg.from || {};

    // 1.1 Successful Telegram Stars Payment
    if (msg.successful_payment) {
      const payment = msg.successful_payment;
      let payloadObj = {};
      try {
        payloadObj = JSON.parse(payment.invoice_payload || '{}');
      } catch (_) {}

      const prodId = payloadObj.productId || payloadObj.product_id;
      const products = Array.isArray(shop.products) ? shop.products : [];
      const product = products.find(p => p.id === prodId) || products[0] || {
        name: 'Подписка',
        duration_days: 30,
        plan: 'Standard'
      };

      try {
        const owner = db.prepare('SELECT role FROM users WHERE id = ?').get(shop.user_id);
        const licRes = sqlOps.createLicense({
          appId: shop.app_id,
          plan: product.plan || 'Standard',
          durationDays: Number(product.duration_days) || 30,
          customerName: `@${from.username || from.id} (TG: ${from.id})`,
          notes: `Telegram Stars (${payment.total_amount} XTR, charge_id: ${payment.telegram_payment_charge_id}) в магазине "${shop.name}"`,
          userId: shop.user_id,
          userRole: owner?.role || 'admin'
        });

        const key = licRes.license.key;

        await sendShopMessage(
          token,
          chatId,
          `🎉 <b>Оплата Telegram Stars успешно получена!</b>\n\n` +
          `📦 <b>Товар:</b> ${escapeHtml(product.name)}\n` +
          `⏳ <b>Срок подписки:</b> <b>${product.duration_days} дней</b>\n\n` +
          `🔑 <b>Ваш лицензионный ключ:</b>\n` +
          `<code>${key}</code>\n\n` +
          `<i>Нажмите на ключ выше, чтобы скопировать. Спасибо за покупку!</i>`,
          {
            inline_keyboard: [
              [{ text: '🔑 Мои покупки', callback_data: 'my_keys' }],
              [{ text: '🛒 Каталог товаров', callback_data: 'catalog' }]
            ]
          }
        );

        sendShopDiscordNotification(shop, {
          title: '⭐️ Оплата Telegram Stars получена!',
          productName: product.name,
          price: `${payment.total_amount} XTR`,
          durationDays: product.duration_days,
          key,
          buyer: `@${from.username || from.id} (ID: ${from.id})`,
          method: 'Telegram Stars (XTR)'
        });
      } catch (err) {
        console.error('[Shop Bot Manager] Error creating license on successful Stars payment:', err.message);
        await sendShopMessage(token, chatId, `⚠️ Оплата получена, но возникла ошибка выпуска ключа: ${escapeHtml(err.message)}. Свяжитесь с поддержкой.`);
      }
      return;
    }

    // 1.2 Text Commands
    if (msg.text) {
      const clean = msg.text.trim();
      const cmd = clean.split(/\s+/)[0].toLowerCase().split('@')[0];

      if (cmd === '/start') {
        return handleShopStart(shop, chatId, clean, from);
      }
      if (cmd === '/mykeys' || cmd === '/keys') {
        return handleMyKeys(shop, chatId, from);
      }
      if (cmd === '/help') {
        const text = 
          `ℹ️ <b>Магазин «${escapeHtml(shop.name)}»</b>\n\n` +
          `• <b>/start</b> — Открыть каталог товаров и тарифов\n` +
          `• <b>/mykeys</b> — Список ваших активных лицензионных ключей\n` +
          `• <b>/help</b> — Справка по работе с ботом\n\n` +
          `<i>Все ключи выдаются автоматически после подтверждения оплаты.</i>`;
        return sendShopMessage(token, chatId, text, {
          inline_keyboard: [
            [{ text: '🛒 Открыть каталог', callback_data: 'catalog' }]
          ]
        });
      }

      // Default message: show catalog
      const welcomeText = buildCatalogText(shop);
      const keyboard = buildCatalogKeyboard(shop);
      return sendShopMessage(token, chatId, welcomeText, keyboard);
    }
  }

  // 2. Pre-checkout query (Telegram Stars mandatory response within 10s)
  if (update.pre_checkout_query) {
    const qId = update.pre_checkout_query.id;
    try {
      await callTelegramApi(token, 'answerPreCheckoutQuery', {
        pre_checkout_query_id: qId,
        ok: true
      });
    } catch (err) {
      console.warn('[Shop Bot Manager] answerPreCheckoutQuery error:', err.message);
    }
    return;
  }

  // 3. Callback query
  if (update.callback_query) {
    return handleShopCallbackQuery(shop, update.callback_query);
  }
}

async function startShopBot(shop) {
  if (!shop || !shop.id || !shop.telegram_bot_token) return;

  const existing = activeBots.get(shop.id);
  if (existing) {
    stopShop(shop.id);
  }

  let botInfo = null;
  try {
    botInfo = await callTelegramApi(shop.telegram_bot_token, 'getMe');
    console.log(`[Shop Bot Manager] 🚀 Запущен бот для магазина "${shop.name}" (@${botInfo.username})`);
    try {
      await callTelegramApi(shop.telegram_bot_token, 'deleteWebhook', { drop_pending_updates: false });
    } catch (_) {}
  } catch (err) {
    console.warn(`[Shop Bot Manager] ❌ Ошибка проверки токена бота для магазина "${shop.name}":`, err.message);
    if (err.errorCode === 401 || err.message.includes('Unauthorized') || err.message.includes('Not Found')) {
      sqlOps.updateShopBotStatus(shop.id, 'error');
    }
    return;
  }

  const abortController = new AbortController();
  const loopSignal = abortController.signal;
  const loopId = Date.now();

  const botState = {
    abortController,
    pollLoopId: loopId,
    shop,
    botInfo,
    offset: 0
  };

  activeBots.set(shop.id, botState);

  (async () => {
    while (!loopSignal.aborted) {
      try {
        const updates = await callTelegramApi(shop.telegram_bot_token, 'getUpdates', {
          offset: botState.offset,
          timeout: 25,
          allowed_updates: ['message', 'callback_query', 'pre_checkout_query']
        }, loopSignal);

        if (loopSignal.aborted) break;

        if (Array.isArray(updates)) {
          for (const update of updates) {
            if (update.update_id >= botState.offset) {
              botState.offset = update.update_id + 1;
            }
            try {
              // Refresh shop config periodically in case products or gateways changed
              const freshShop = sqlOps.getShopById(shop.id) || shop;
              await processShopUpdate(freshShop, update);
            } catch (procErr) {
              console.error(`[Shop Bot Manager] Ошибка обработки обновления (${shop.name}):`, procErr.message);
            }
          }
        }
      } catch (err) {
        if (loopSignal.aborted || err.name === 'AbortError') break;

        if (err.errorCode === 401 || err.message.includes('Unauthorized')) {
          console.warn(`[Shop Bot Manager] 401 Unauthorized для магазина "${shop.name}". Остановка бота.`);
          sqlOps.updateShopBotStatus(shop.id, 'error');
          stopShop(shop.id);
          break;
        }

        // Backoff for network glitches
        await new Promise(res => setTimeout(res, 3000));
      }
    }
  })();
}

function stopShop(shopId) {
  if (!shopId) return;
  const state = activeBots.get(shopId);
  if (state) {
    try {
      state.abortController.abort();
    } catch (_) {}
    activeBots.delete(shopId);
    console.log(`[Shop Bot Manager] 🛑 Остановлен бот для магазина ID: ${shopId}`);
  }
}

async function startOrRestartShop(shopId) {
  stopShop(shopId);
  const shop = sqlOps.getShopById(shopId);
  if (!shop) return;
  if (shop.telegram_bot_status === 'running' && shop.telegram_bot_token) {
    await startShopBot(shop);
  }
}

async function startAll() {
  const runningShops = sqlOps.getRunningShops();
  console.log(`[Shop Bot Manager] Инициализация ботов автопродаж (настроено в базе: ${runningShops.length})`);
  for (const shop of runningShops) {
    startShopBot(shop).catch(err => {
      console.warn(`[Shop Bot Manager] Ошибка запуска бота для магазина "${shop.name}":`, err.message);
    });
  }
}

function stopAll() {
  console.log(`[Shop Bot Manager] Остановка всех активных ботов (${activeBots.size})...`);
  for (const [id] of activeBots) {
    stopShop(id);
  }
  activeBots.clear();
}

function getActiveBots() {
  const list = [];
  for (const [id, state] of activeBots) {
    list.push({
      shopId: id,
      shopName: state.shop?.name,
      botUsername: state.botInfo?.username,
      botName: state.botInfo?.first_name
    });
  }
  return list;
}

module.exports = {
  startAll,
  startOrRestartShop,
  stopShop,
  stopAll,
  getActiveBots,
  processShopUpdate,
  callTelegramApi,
  calculateStarsPrice,
  sendShopDiscordNotification
};
