(function () {
  'use strict';

  // Full phrases first (sorted longest-first below).
  const PHRASES = [
    ['UnoAuth — Бескомпромиссная защита и лицензирование софта нового поколения', 'LarpAuth — Private Software Licensing & Protection'],
    ['UnoAuth Studio — Корпоративная панель управления защитой и лицензированием', 'LarpAuth Studio — Private Licensing Dashboard'],
    ['© 2026 UnoAuth Technologies Inc. Все системы защищены.', '© 2026 LarpAuth. All systems protected.'],
    ['© 2026 UnoAuth Technologies Inc. Все права защищены.', '© 2026 LarpAuth. All rights reserved.'],
    ['Все системы функционируют в штатном режиме (99.99%)', 'All systems operational (99.99%)'],
    ['Реестр ваших защищаемых программных продуктов и SDK-интеграций', 'Registry of your protected software products and SDK integrations'],
    ['Создайте первое приложение, чтобы начать выпуск защитных ключей.', 'Create your first application to start issuing license keys.'],
    ['Приложений пока нет', 'No applications yet'],
    ['Создать приложение', 'Create Application'],
    ['Создать новое приложение', 'Create New Application'],
    ['Удалить приложение', 'Delete Application'],
    ['Выберите приложение', 'Select Application'],
    ['Приложения (Applications)', 'Applications'],
    ['Приложения под защитой', 'Protected Applications'],
    ['Приложений под защитой', 'Protected Applications'],
    ['Доступных приложений', 'Available Applications'],
    ['Все приложения →', 'All Applications →'],
    ['Все приложения', 'All Applications'],
    ['Приложение *', 'Application *'],
    ['Приложение UnoAuth', 'LarpAuth Application'],
    ['Привязка к вашему приложению в UnoAuth', 'Link to your LarpAuth application'],
    ['Привязка к приложению UnoAuth', 'Link to LarpAuth application'],
    ['0 приложений (создайте первое)', '0 applications (create your first)'],
    ['1 приложение в базе', '1 application in database'],
    ['Выпуск лицензионного ключа', 'Generate License Key'],
    ['ВЫПУСК ЛИЦЕНЗИИ', 'GENERATE LICENSE'],
    ['Генерация ключа и сохранение в базе данных UnoAuth API', 'Generate key and save in LarpAuth API database'],
    ['Количество ключей (1–500) *', 'Key Count (1–500) *'],
    ['Ключи успешно сгенерированы!', 'Keys generated successfully!'],
    ['Пакетная генерация', 'Batch Generation'],
    ['Сгенерировать лицензию', 'Generate License'],
    ['Сгенерировать ключ реселлера', 'Generate Reseller Key'],
    ['Сгенерировать ключ', 'Generate Key'],
    ['Сгенерировать партию', 'Generate Batch'],
    ['Создать ключ', 'Create Key'],
    ['Создано 0 лицензий', '0 licenses created'],
    ['Выданные мной лицензии', 'Licenses Issued by Me'],
    ['Продлить действие лицензии', 'Extend License'],
    ['История аудита лицензии', 'License Audit History'],
    ['Операций с лицензиями', 'License Operations'],
    ['Срок действия (дней)', 'Duration (days)'],
    ['Оставьте пустым для бессрочного', 'Leave empty for lifetime'],
    ['Префикс ключа', 'Key Prefix'],
    ['Название ключа', 'Key Name'],
    ['Название продукта', 'Product Name'],
    ['Ключ лицензии', 'License Key'],
    ['Вставьте секретный ключ API', 'Paste secret API key'],
    ['Ключи доступа для серверных интеграций, SDK, ботов и CI/CD с контролем разрешений (scopes)', 'Access keys for server integrations, SDKs, bots, and CI/CD with scoped permissions'],
    ['Ключи хранятся в БД исключительно в виде SHA-256 хэшей. Передавайте ключ в заголовке', 'Keys are stored in the DB exclusively as SHA-256 hashes. Pass the key in the header'],
    ['Сохраните ваш API Ключ', 'Save your API Key'],
    ['никогда не будет показан повторно', 'will never be shown again'],
    ['Настройте разрешения (scopes), срок действия и лимиты для нового ключа', 'Configure scopes, expiration, and limits for the new key'],
    ['Создание API Ключа', 'Create API Key'],
    ['Создать API Ключ', 'Create API Key'],
    ['Загрузка API ключей...', 'Loading API keys...'],
    ['Загрузка журнала аудита...', 'Loading audit log...'],
    ['Загрузка информации о входах...', 'Loading login info...'],
    ['Загрузка прав доступа...', 'Loading entitlements...'],
    ['Загрузка приложений...', 'Loading applications...'],
    ['Загрузка хаба...', 'Loading hub...'],
    ['Активаций ПО пока нет', 'No software activations yet'],
    ['Всего активаций в БД', 'Total activations in DB'],
    ['Успешных входов (Auth Success)', 'Successful Logins (Auth Success)'],
    ['Фактических HTTP-запросов к API', 'Actual HTTP API requests'],
    ['Всего событий (Total Events)', 'Total Events'],
    ['Сессии авторизации', 'Auth Sessions'],
    ['Активных лицензий', 'Active Licenses'],
    ['Активных сессий', 'Active Sessions'],
    ['Активных софтов', 'Active Apps'],
    ['Активны и не просрочены', 'Active & not expired'],
    ['Авторизованные продукты', 'Authorized Products'],
    ['Авторизовано токенов', 'Authorized Tokens'],
    ['Защищенные софты', 'Protected Apps'],
    ['Защищенных софтов пока нет', 'No protected apps yet'],
    ['Каталог защищенных софтов', 'Protected Apps Catalog'],
    ['Устройства (Devices)', 'Devices'],
    ['Устройства (HWID)', 'Devices (HWID)'],
    ['0 устройств привязано', '0 devices bound'],
    ['активное устройство', 'active device'],
    ['активных устройств', 'active devices'],
    ['активных устройства', 'active devices'],
    ['Сброс HWID', 'Reset HWID'],
    ['Сбросить HWID', 'Reset HWID'],
    ['HWID успешно сброшен!', 'HWID reset successfully!'],
    ['Введите отпечаток HWID...', 'Enter HWID fingerprint...'],
    ['Значение (HWID хэш)', 'Value (HWID hash)'],
    ['Значение (HWID хэш устройства)', 'Value (Device HWID hash)'],
    ['Внести в черный список (Ban)', 'Add to Blacklist (Ban)'],
    ['Черный список (Bans)', 'Blacklist (Bans)'],
    ['Черный список', 'Blacklist'],
    ['Блокировка устройства по HWID, IP или учетной записи пользователя', 'Block devices by HWID, IP, or user account'],
    ['Причина блокировки', 'Ban Reason'],
    ['Тип блокировки', 'Ban Type'],
    ['Панель администратора (Admin Control Center)', 'Admin Control Center'],
    ['Панель администратора', 'Admin Panel'],
    ['Централизованное управление учетными записями, ролями, сессиями и обслуживанием SQLite', 'Centralized management of accounts, roles, sessions, and SQLite maintenance'],
    ['Пользователей в БД', 'Users in DB'],
    ['Пользователи и роли', 'Users & Roles'],
    ['Пользователь (Логин / Username)', 'User (Username)'],
    ['Создать пользователя', 'Create User'],
    ['Создать учетную запись', 'Create Account'],
    ['Добавление нового пользователя в базу данных UnoAuth', 'Add a new user to the LarpAuth database'],
    ['Пароль (мин. 6 символов)', 'Password (min. 6 chars)'],
    ['Текущий пароль аккаунта *', 'Current account password *'],
    ['Введите текущий пароль', 'Enter current password'],
    ['Настройки аккаунта и безопасности (Settings)', 'Account & Security Settings'],
    ['Безопасность и сессии пользователя', 'User Security & Sessions'],
    ['Выйти из аккаунта', 'Sign Out'],
    ['Выход из системы', 'Sign Out'],
    ['Привязка Telegram (2FA)', 'Link Telegram (2FA)'],
    ['Отвязать Telegram (Отключение 2FA)', 'Unlink Telegram (Disable 2FA)'],
    ['Отвязать Telegram', 'Unlink Telegram'],
    ['Бэкап БД в Telegram', 'Telegram DB Backup'],
    ['Подключение / SDK', 'Integration / SDK'],
    ['Документация интеграции (Documentation)', 'Integration Documentation'],
    ['Быстрый старт с библиотеками UnoShield для C++, C#, Rust, Python', 'Quick start with LarpShield SDKs for C++, C#, Rust, Python'],
    ['Не удалось соединиться с API UnoAuth.', 'Failed to connect to LarpAuth API.'],
    ['События безопасности (Live Audit)', 'Security Events (Live Audit)'],
    ['События лицензирования и безопасности для внешних CRM/ботов', 'Licensing and security events for external CRMs/bots'],
    ['Неизменяемый журнал безопасности и бизнес-событий ядра с фильтрацией и контролем доступа', 'Immutable security and core business event log with filtering and access control'],
    ['Журнал аудита (Security &amp; Audit Logs)', 'Security & Audit Logs'],
    ['Журнал аудита (Security & Audit Logs)', 'Security & Audit Logs'],
    ['Журнал аудита', 'Audit Log'],
    ['Журнал аудита обновлен', 'Audit log refreshed'],
    ['Действие (Action)', 'Action'],
    ['Инициатор (Actor)', 'Actor'],
    ['Объект (Target)', 'Target'],
    ['Клиент (IP / UA)', 'Client (IP / UA)'],
    ['Время (UTC/Local)', 'Time (UTC/Local)'],
    ['Детали события', 'Event Details'],
    ['Все действия (All)', 'All Actions'],
    ['Все типы объектов', 'All Target Types'],
    ['Все статусы', 'All Statuses'],
    ['Все каналы', 'All Channels'],
    ['Все тарифы (All)', 'All Plans'],
    ['Все тарифы', 'All Plans'],
    ['Только активные', 'Active Only'],
    ['Только чтение', 'Read Only'],
    ['Послед. активность', 'Last Activity'],
    ['Посл. активность', 'Last Activity'],
    ['Последние 7 дней', 'Last 7 days'],
    ['Последние 30 дней', 'Last 30 days'],
    ['За все время', 'All Time'],
    ['За сегодня', 'Today'],
    ['Создан / Истекает', 'Created / Expires'],
    ['Истекает', 'Expires'],
    ['Истекшие', 'Expired'],
    ['Отозванные', 'Revoked'],
    ['Бессрочно (Never)', 'Lifetime (Never)'],
    ['1 день (Тестовый триал)', '1 day (Trial)'],
    ['1 день (Триал)', '1 day (Trial)'],
    ['7 дней (Неделя)', '7 days (Week)'],
    ['30 дней (Месяц)', '30 days (Month)'],
    ['90 дней (3 месяца)', '90 days (3 months)'],
    ['365 дней (1 год)', '365 days (1 year)'],
    ['365 дней (Год)', '365 days (Year)'],
    ['5 лет (Долгосрочный)', '5 years (Long-term)'],
    ['Аналитика (Analytics)', 'Analytics'],
    ['Биллинг (Billing)', 'Billing'],
    ['Вебхуки (Webhooks)', 'Webhooks'],
    ['Клиенты (Customers)', 'Customers'],
    ['Права доступа (Entitlements)', 'Entitlements'],
    ['Новое право доступа (Entitlement)', 'New Entitlement'],
    ['Создать право', 'Create Entitlement'],
    ['Включить права доступа (Entitlements)', 'Enable Entitlements'],
    ['Ключ фичи (Feature Key) *', 'Feature Key *'],
    ['Название модуля / фичи *', 'Module / Feature Name *'],
    ['Флаги функциональности для приложений (aimbot, esp, radar, spoofer) и модульный доступ', 'Feature flags for applications (aimbot, esp, radar, spoofer) and modular access'],
    ['Новый релиз (Release)', 'New Release'],
    ['Новый релиз', 'New Release'],
    ['Статус релиза', 'Release Status'],
    ['Канал обновления', 'Update Channel'],
    ['Версия (SemVer) *', 'Version (SemVer) *'],
    ['Контрольная сумма SHA-256', 'SHA-256 Checksum'],
    ['Обязательное обновление (Mandatory):', 'Mandatory Update:'],
    ['Ченджлог / Заметки к релизу (Release Notes)', 'Changelog / Release Notes'],
    ['Опубликован (Published)', 'Published'],
    ['Черновик (Draft)', 'Draft'],
    ['Защищенные бинарные сборки, каналы обновлений (Stable/Beta) и контрольные суммы SHA-256', 'Protected binary builds, update channels (Stable/Beta), and SHA-256 checksums'],
    ['Подтверждение действия', 'Confirm Action'],
    ['Сохранить настройки', 'Save Settings'],
    ['Сохранить и опубликовать', 'Save & Publish'],
    ['Сбросить по умолчанию', 'Reset to Defaults'],
    ['Настройки и справка', 'Settings & Help'],
    ['Конфигурация ядра (Config)', 'Core Config'],
    ['База данных & Движок', 'Database & Engine'],
    ['Целостность SQLite', 'SQLite Integrity'],
    ['Зарегистрировано в SQLite', 'Registered in SQLite'],
    ['Отправить запрос', 'Send Request'],
    ['Выбрать все', 'Select All'],
    ['Скопировать все', 'Copy All'],
    ['Копировать код', 'Copy Code'],
    ['Копировать JSON', 'Copy JSON'],
    ['Копировать Loadstring', 'Copy Loadstring'],
    ['Скачать .TXT', 'Download .TXT'],
    ['Экспорт .CSV', 'Export .CSV'],
    ['Данные экспортированы в .CSV', 'Data exported to .CSV'],
    ['Все ключи скопированы в буфер обмена!', 'All keys copied to clipboard!'],
    ['JSON скопирован в буфер обмена', 'JSON copied to clipboard'],
    ['App ID скопирован!', 'App ID copied!'],
    ['Account ID скопирован!', 'Account ID copied!'],
    ['Owner ID скопирован!', 'Owner ID copied!'],
    ['API ключ скопирован в буфер обмена', 'API key copied to clipboard'],
    ['API ключ успешно создан', 'API key created'],
    ['API ключ отозван', 'API key revoked'],
    ['API ключ удален', 'API key deleted'],
    ['Вебхук создан', 'Webhook created'],
    ['Вебхук обновлен', 'Webhook updated'],
    ['Вебхук удален', 'Webhook deleted'],
    ['Назначить реселлера', 'Assign Reseller'],
    ['+ Назначить нового реселлера', '+ Assign Reseller'],
    ['+ Защитить новый', '+ Protect New'],
    ['Кабинет Реселлеров (Reseller Sub-panel)', 'Reseller Sub-panel'],
    ['Кабинет Реселлеров', 'Reseller Panel'],
    ['Друзья и сообщество (Community)', 'Community & Friends'],
    ['Друзья и сообщество', 'Community & Friends'],
    ['Специальное предложение: скидка на тарифы', 'Special Offer'],
    ['Выбрать тариф →', 'View Plans →'],
    ['Доступность Edge Cloud', 'Edge Cloud Uptime'],
    ['Средняя скорость валидации', 'Avg. Validation Speed'],
    ['Отраженных атак реверса', 'Blocked Reverse Attacks'],
    ['Zero-Trust Шифрование', 'Zero-Trust Encryption'],
    ['Аппаратный HWID', 'Hardware ID'],
    ['Защита памяти', 'Memory Protection'],
    ['Матрица лицензий', 'License Matrix'],
    ['Анти-отладка ядра', 'Kernel Anti-Debug'],
    ['Архитектура шифрования', 'Encryption Architecture'],
    ['Тарифные планы', 'Plans'],
    ['Компания & Сообщество', 'Company & Community'],
    ['Условия обслуживания', 'Terms of Service'],
    ['Политика конфиденциальности', 'Privacy Policy'],
    ['Статус серверов', 'Server Status'],
    ['Логин разработчика', 'Admin Login'],
    ['Забыли пароль?', 'Forgot password?'],
    ['Запомнить меня', 'Remember me'],
    ['Ожидание подтверждения (180с)...', 'Waiting for confirmation (180s)...'],
    ['Ожидание сообщения в боте (300с)...', 'Waiting for bot message (300s)...'],
    ['Вы действительно хотите завершить сеанс в UnoAuth Studio?', 'Are you sure you want to log out of LarpAuth Studio?'],
    ['Доступ запрещен: требуются права администратора', 'Access denied: admin privileges required'],
    ['(выпуск/сброс/отзыв)', '(issue/reset/revoke)'],
    ['(журнал аудита)', '(audit log)'],
    ['(клиенты и профиль)', '(customers & profile)'],
    ['(просмотр лицензий)', '(view licenses)'],
    ['(создание/удаление)', '(create/delete)'],
    ['(список ключей)', '(key list)'],
    ['(список приложений)', '(app list)'],
    ['(управление вебхуками)', '(manage webhooks)'],
    ['(чтение вебхуков)', '(read webhooks)'],
    ['0 — без ограничения кол-ва', '0 — unlimited'],
    ['Массовая генерация лицензий', 'Bulk License Generation'],
    ['Создание партии ключей для продажи на FunPay, Plati и выгрузки реселлерам', 'Generate a batch of license keys'],
    ['Создать право доступа', 'Create Entitlement'],
    ['Монетизация', 'Monetization'],
    ['Мой Магазин (Боты)', 'My Shop (Bots)'],
    ['Права доступа', 'Entitlements'],
    ['Срок действия', 'Expiration'],
    ['Лицензий', 'Licenses'],
    ['Приложений', 'Applications'],
    ['Устройств', 'Devices'],
    ['Пользователей', 'Users'],
    ['Сессий', 'Sessions'],
    ['Событий', 'Events'],
    ['Вход в панель управления защитой софта', 'Private Licensing & Protection Control Panel'],
    ['Выберите изображение для подтверждения', 'Select the matching image to verify'],
    ['Выберите изображение:', 'Select image:'],
    ['Передвиньте все 3 ползунка вправо', 'Slide all 3 sliders to the right'],
    ['Передвиньте ползунки вправо', 'Slide the sliders to the right'],
    ['Пожалуйста, введите логин и пароль', 'Please enter your username and password'],
    ['Проверка входа...', 'Verifying login...'],
    ['Перенаправление…', 'Redirecting...'],
    ['Ошибка входа в систему', 'Login failed'],
    ['Ошибка соединения с сервером', 'Server connection error'],
    ['Не удалось получить капчу', 'Failed to load captcha'],
    ['Не удалось завершить вход', 'Failed to complete login'],
    ['Скрыть пароль', 'Hide password'],
    ['Вариант подтверждения', 'Verification option'],
    ['Выбрано', 'Selected']
  ];

  // Whole-word Russian replacements (safe inside Cyrillic text).
  const WORDS = [
    ['Обзор', 'Overview'],
    ['Приложения', 'Applications'],
    ['Приложение', 'Application'],
    ['Лицензии', 'Licenses'],
    ['Лицензия', 'License'],
    ['Ключи', 'Keys'],
    ['Вебхуки', 'Webhooks'],
    ['Вебхук', 'Webhook'],
    ['Пользователи', 'Users'],
    ['Пользователь', 'User'],
    ['Сессии', 'Sessions'],
    ['Сессия', 'Session'],
    ['Настройки', 'Settings'],
    ['Профиль', 'Profile'],
    ['Аналитика', 'Analytics'],
    ['Биллинг', 'Billing'],
    ['Платежи', 'Payments'],
    ['Промокоды', 'Promo Codes'],
    ['Администрирование', 'Administration'],
    ['Администратор', 'Admin'],
    ['Разработчик', 'Developer'],
    ['Клиенты', 'Customers'],
    ['Сообщество', 'Community'],
    ['Друзья', 'Friends'],
    ['Выход', 'Logout'],
    ['Выйти', 'Log out'],
    ['Войти', 'Sign In'],
    ['Вход', 'Login'],
    ['Регистрация', 'Register'],
    ['Пароль', 'Password'],
    ['Подтвердить', 'Confirm'],
    ['Подтверждение', 'Confirmation'],
    ['Отмена', 'Cancel'],
    ['Сохранить', 'Save'],
    ['Удалить', 'Delete'],
    ['Создать', 'Create'],
    ['Создан', 'Created'],
    ['Обновлено', 'Updated'],
    ['Сгенерировать', 'Generate'],
    ['Генерация', 'Generating'],
    ['Копировать', 'Copy'],
    ['Скопировать', 'Copy'],
    ['Скопировано', 'Copied'],
    ['Обновить', 'Refresh'],
    ['Поиск', 'Search'],
    ['Фильтр', 'Filter'],
    ['Статус', 'Status'],
    ['Закрыть', 'Close'],
    ['Активен', 'Active'],
    ['Активна', 'Active'],
    ['Неактивен', 'Inactive'],
    ['Истек', 'Expired'],
    ['Заблокирован', 'Banned'],
    ['Заморожен', 'Frozen'],
    ['Отозвать', 'Revoke'],
    ['Продлить', 'Extend'],
    ['Экспорт', 'Export'],
    ['Загрузить', 'Upload'],
    ['Загрузка', 'Loading'],
    ['Скачать', 'Download'],
    ['Релизы', 'Releases'],
    ['Документация', 'Documentation'],
    ['Поддержка', 'Support'],
    ['Реселлер', 'Reseller'],
    ['Навсегда', 'Lifetime'],
    ['Безлимит', 'Unlimited'],
    ['Устройства', 'Devices'],
    ['Действия', 'Actions'],
    ['Описание', 'Description'],
    ['Название', 'Name'],
    ['Версия', 'Version'],
    ['Валюта', 'Currency'],
    ['Компания', 'Company'],
    ['Заметка', 'Note'],
    ['Основное', 'General'],
    ['Инфраструктура', 'Infrastructure'],
    ['Ошибка', 'Error'],
    ['Успешно', 'Success'],
    ['Пусто', 'Empty'],
    ['ВКЛ', 'ON'],
    ['ВЫКЛ', 'OFF'],
    ['ВЫКЛЮЧЕНО', 'DISABLED'],
    ['или', 'or'],
    ['мс', 'ms']
  ];

  PHRASES.sort((a, b) => b[0].length - a[0].length);
  const WORD_RULES = WORDS
    .sort((a, b) => b[0].length - a[0].length)
    .map(([ru, en]) => [
      new RegExp('(?<![\\u0400-\\u04FF])' + ru.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\u0400-\\u04FF])', 'g'),
      en
    ]);

  function translateText(str) {
    if (!str) return str;
    let out = str;
    if (out.indexOf('UnoAuth') !== -1) out = out.split('UnoAuth').join('LarpAuth');
    if (out.indexOf('UnoShield') !== -1) out = out.split('UnoShield').join('LarpShield');
    if (!/[\u0400-\u04FF]/.test(out)) return out;
    for (let i = 0; i < PHRASES.length; i++) {
      if (out.indexOf(PHRASES[i][0]) !== -1) {
        out = out.split(PHRASES[i][0]).join(PHRASES[i][1]);
      }
    }
    if (/[\u0400-\u04FF]/.test(out)) {
      for (let i = 0; i < WORD_RULES.length; i++) {
        out = out.replace(WORD_RULES[i][0], WORD_RULES[i][1]);
      }
    }
    return out;
  }

  function processNode(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      const orig = node.nodeValue;
      const next = translateText(orig);
      if (next !== orig) node.nodeValue = next;
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE') return;

    const attrs = ['placeholder', 'title', 'aria-label', 'data-tooltip'];
    for (let i = 0; i < attrs.length; i++) {
      if (node.hasAttribute(attrs[i])) {
        const v = node.getAttribute(attrs[i]);
        const nv = translateText(v);
        if (nv !== v) node.setAttribute(attrs[i], nv);
      }
    }
    if (tag === 'INPUT' && (node.type === 'button' || node.type === 'submit')) {
      const nv = translateText(node.value);
      if (nv !== node.value) node.value = nv;
    }

    for (let c = node.firstChild; c; c = c.nextSibling) {
      processNode(c);
    }
  }

  const origAlert = window.alert;
  window.alert = function (msg) { return origAlert.call(window, translateText(String(msg))); };
  const origConfirm = window.confirm;
  window.confirm = function (msg) { return origConfirm.call(window, translateText(String(msg))); };

  function run() {
    document.documentElement.lang = 'en';
    document.title = translateText(document.title);
    processNode(document.body);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', run);
  } else {
    run();
  }

  const obs = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'characterData') {
        processNode(m.target);
      } else if (m.addedNodes) {
        for (let j = 0; j < m.addedNodes.length; j++) {
          processNode(m.addedNodes[j]);
        }
      }
    }
  });

  const startObs = () => {
    if (document.body) {
      obs.observe(document.body, { childList: true, subtree: true, characterData: true });
    }
  };
  if (document.body) startObs();
  else document.addEventListener('DOMContentLoaded', startObs);
})();
