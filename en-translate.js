(function () {
  'use strict';

  // Full multi-word / sentence translations (longest matched first, safe substring).
  const PHRASES = [
    ['UnoAuth — Бескомпромиссная защита и лицензирование софта нового поколения', 'LarpAuth — Private Software Licensing & Protection'],
    ['UnoAuth Studio — Корпоративная панель управления защитой и лицензированием', 'LarpAuth Studio — Private Licensing Dashboard'],
    ['© 2026 UnoAuth Technologies Inc. Все системы защищены.', '© 2026 LarpAuth. All systems protected.'],
    ['© 2026 UnoAuth Technologies Inc. Все права защищены.', '© 2026 LarpAuth. All rights reserved.'],
    ['Все системы функционируют в штатном режиме (99.99%)', 'All systems operational (99.99%)'],
    ['Защита софта C++, C#, Rust, Python, Go', 'Software Protection for C++, C#, Rust, Python, Go'],
    ['Многовекторная привязка к железу HWID, мгновенная блокировка дамперов и отладчиков, криптографическое рукопожатие с облаком за 12 мс. Защитите свой софт от взлома и пиратства.', 'Multi-vector HWID locking, instant anti-dump & anti-debug protection, and 12 ms cloud cryptographic handshake. Protect your software from cracking and piracy.'],
    ['Инженерия защиты, доведенная до идеала.', 'Protection engineering perfected.'],
    ['Каждый компонент UnoAuth спроектирован так, чтобы сломать экономику взлома: время, затраченное на анализ вашего софта, превысит любую выгоду.', 'Every UnoAuth component is engineered to break the economics of cracking: the time spent analyzing your software will exceed any reward.'],
    ['Многофакторная привязка железа (HWID)', 'Multi-Factor Hardware Locking (HWID)'],
    ['Мы не верим одному MAC-адресу или серийнику диска. UnoAuth собирает композитный аппаратный хэш из микрокода процессора, физических серийных номеров NVMe, UUID материнской платы и аппаратного модуля TPM 2.0.', 'We do not trust a single MAC address or disk serial. UnoAuth builds a composite hardware hash from CPU microcode, NVMe physical serials, motherboard UUID, and TPM 2.0.'],
    ['Анти-отладка и Anti-Dump', 'Anti-Debug & Anti-Dump'],
    ['Мгновенное обнаружение точек останова (Hardware & Software Breakpoints), ScyllaHide, скрытых хуков и перехватчиков IAT.', 'Instant detection of hardware & software breakpoints, ScyllaHide, hidden hooks, and IAT detours.'],
    ['Глобальный Edge на Rust', 'Global Edge on Rust'],
    ['Серверы валидации развернуты в 18 точках мира. Ваши пользователи даже не заметят проверки: авторизация занимает менее 15 мс.', 'Validation servers deployed in 18 regions worldwide. Users will not even notice the check: authorization takes under 15 ms.'],
    ['Не оставляйте ключевой функционал в бинарнике. Критические функции загружаются из защищенного облака в зашифрованную память только после успешного входа.', 'Do not leave core logic in the binary. Critical functions stream from the protected cloud into encrypted memory only after a valid login.'],
    ['Матрица лицензий', 'License Matrix'],
    ['Lifetime-ключи, подписки на дни/месяцы, автоматический кулдаун на сброс HWID, бан подозрительных сессий и интеграция с любым биллингом через Webhooks.', 'Lifetime keys, day/month subscriptions, automatic HWID reset cooldowns, suspicious session bans, and billing integration via Webhooks.'],
    ['Прозрачные условия', 'Transparent Pricing'],
    ['Тарифы, масштабируемые вместе с вами.', 'Plans that scale with you.'],
    ['Никаких скрытых комиссий. Оплата за реальные активные проверки и инфраструктуру защиты.', 'No hidden fees. Pay only for real active checks and protection infrastructure.'],
    ['Для инди-разработчиков', 'For Indie Developers'],
    ['Базовая защита от базового взлома и пиратства', 'Essential protection against cracking and piracy'],
    ['До 500 активных пользователей', 'Up to 500 active users'],
    ['Стандартная привязка HWID (SMBIOS + CPU)', 'Standard HWID locking (SMBIOS + CPU)'],
    ['Анти-отладка (x64dbg / Cheat Engine)', 'Anti-Debug (x64dbg / Cheat Engine)'],
    ['Веб-панель управления ключами', 'Web key management dashboard'],
    ['Купить Starter Core — от 990 ₽', 'Buy Starter Core — from 990 RUB'],
    ['Рекомендуемый выбор', 'Recommended'],
    ['Для коммерческого софта', 'For Commercial Software'],
    ['Полный арсенал защиты и неограниченный масштаб', 'Full protection arsenal and unlimited scale'],
    ['Неограниченное число лицензий', 'Unlimited licenses'],
    ['Code-on-Demand (шифрование критических функций)', 'Code-on-Demand (critical function encryption)'],
    ['Защита от виртуальных машин и гипервизоров', 'Virtual machine & hypervisor protection'],
    ['Webhooks для биллинга (Stripe, Crypto, СБП)', 'Billing webhooks (Stripe, Crypto, SBP)'],
    ['Купить Developer Pro — от 2 490 ₽', 'Buy Developer Pro — from 2,490 RUB'],
    ['Корпорациям и Студиям', 'For Studios & Enterprise'],
    ['Выделенная инфраструктура и кастомные протекторы', 'Dedicated infrastructure and custom protectors'],
    ['Выделенный Anycast Edge кластер', 'Dedicated Anycast Edge cluster'],
    ['Индивидуальный алгоритм обфускации байткода', 'Custom bytecode obfuscation algorithm'],
    ['SLA доступности 99.999% с юридической гарантией', '99.999% uptime SLA with legal guarantee'],
    ['Персональный реверс-инженер для пентеста', 'Dedicated reverse engineer for pentesting'],
    ['Купить Enterprise Studio — от 7 990 ₽', 'Buy Enterprise Studio — from 7,990 RUB'],
    ['Ответы на вопросы', 'FAQ'],
    ['Все, что разработчики спрашивают о UnoAuth', 'Everything developers ask about UnoAuth'],
    ['Спасет ли UnoAuth от анализа в IDA Pro и Ghidra?', 'Does UnoAuth protect against IDA Pro and Ghidra analysis?'],
    ['Как работает защита от спуферов железа (HWID Spoofer)?', 'How does HWID Spoofer protection work?'],
    ['Что произойдет, если у пользователя временно пропадет интернет?', 'What happens if a user temporarily loses internet access?'],
    ['Будут ли антивирусы ругаться ложными срабатываниями (False Positive)?', 'Will antivirus software trigger false positives?'],
    ['Ключевые персоны', 'Key People'],
    ['Важные люди экосистемы UnoAuth', 'Key members of the UnoAuth ecosystem'],
    ['Архитекторы безопасности, ключевые разработчики и партнёры платформы. Нажмите на профиль, чтобы узнать подробнее.', 'Security architects, core developers, and platform partners. Click a profile to learn more.'],
    ['Главный архитектор криптографии & Ring-0', 'Chief Cryptography & Ring-0 Architect'],
    ['Инженер анти-тампер и низкоуровневых драйверов', 'Anti-Tamper & Low-Level Driver Engineer'],
    ['Архитектор облачной инфраструктуры & Anycast', 'Cloud Infrastructure & Anycast Architect'],
    ['Защитите свой труд уже сегодня.', 'Protect your work today.'],
    ['Подключите UnoAuth к своей программе за 5 минут. Начните с бесплатного пробного периода без привязки банковской карты.', 'Integrate UnoAuth into your app in 5 minutes. Start with a free trial, no card required.'],
    ['Создать аккаунт разработчика', 'Create Developer Account'],
    ['Частые вопросы', 'FAQ'],
    ['Технологическая основа', 'Technology Stack'],
    ['Доступность Edge Cloud', 'Edge Cloud Uptime'],
    ['Средняя скорость валидации', 'Avg. Validation Speed'],
    ['Отраженных атак реверса', 'Blocked Reverse Attacks'],
    ['Выбрать тариф →', 'Choose Plan →'],
    ['Выбрать тариф', 'Choose Plan'],
    ['Возможности защиты', 'Protection Features'],
    ['Открыть профиль', 'Open Profile'],
    ['Защита памяти', 'Memory Protection'],
    ['Тарифные планы', 'Pricing Plans'],
    ['Компания & Сообщество', 'Company & Community'],
    ['Telegram Бот (@UnoAUTHOffisial_bot)', 'Telegram Bot (@UnoAUTHOffisial_bot)'],
    ['Telegram Поддержка (24/7)', 'Telegram Support (24/7)'],
    ['Условия обслуживания', 'Terms of Service'],
    ['Политика конфиденциальности', 'Privacy Policy'],
    ['Статус серверов', 'Server Status'],
    ['Вернуться на главную', 'Back to Home'],
    ['← На главную', '← Home'],
    ['Личный кабинет', 'Dashboard'],
    ['Панель управления', 'Dashboard'],
    ['Логин разработчика', 'Developer Login'],
    ['Начать защиту', 'Start Protecting'],
    ['Открыть меню', 'Open Menu'],
    ['Закрыть окно', 'Close Window'],
    ['Запомнить меня', 'Remember me'],
    ['Забыли пароль?', 'Forgot password?'],
    ['Показать пароль', 'Show password'],
    ['Создать аккаунт', 'Create Account'],
    ['Имя пользователя', 'Username'],
    ['Имя или Название Студии', 'Name or Studio Name'],
    ['Пароль защиты (мин. 8 символов)', 'Password (min. 8 chars)'],
    ['Код подтверждения', 'Verification Code'],
    ['6-значный код подтверждения', '6-digit verification code'],
    ['Подтверждение в Telegram', 'Telegram Verification'],
    ['Ожидание подтверждения (180с)...', 'Waiting for confirmation (180s)...'],
    ['Оформление подписки UnoAuth', 'UnoAuth Subscription Checkout'],
    ['Выбранный тариф:', 'Selected Plan:'],
    ['Способ оплаты:', 'Payment Method:'],
    ['Способ оплаты', 'Payment Method'],
    ['Введите промокод (не обязательно)', 'Enter promo code (optional)'],
    ['Купить / Оплатить через Platega', 'Pay via Platega'],
    ['Безопасная оплата через шлюз Platega.io', 'Secure payment via Platega.io'],
    ['Платежи защищены 256-битным шифрованием', 'Payments protected by 256-bit encryption'],
    ['Загрузка доступных способов оплаты...', 'Loading payment methods...'],
    ['Загрузка профилей...', 'Loading profiles...'],
    ['Авторизованные продукты', 'Authorized Products'],
    ['Авторизовано токенов', 'Authorized Tokens'],
    ['Активных лицензий', 'Active Licenses'],
    ['Активных сессий', 'Active Sessions'],
    ['Активных софтов', 'Active Apps'],
    ['Активны и не просрочены', 'Active & not expired'],
    ['+ Защитить новый', '+ Protect New'],
    ['+ Назначить нового реселлера', '+ Assign Reseller'],
    ['Анти-отладка ядра', 'Kernel Anti-Debug'],
    ['Анти-дамп и Anti-Hook', 'Anti-Dump & Anti-Hook'],
    ['Zero-Trust Шифрование', 'Zero-Trust Encryption'],
    ['Архитектура шифрования', 'Encryption Architecture'],
    ['Аппаратный HWID', 'Hardware ID'],
    ['HWID устройств онлайн', 'Online HWID Devices'],
    ['HWID Статус', 'HWID Status'],
    ['HWID (Аппаратный отпечаток ПК)', 'HWID (PC Hardware Fingerprint)'],
    ['IP-адрес (Сетевой адрес)', 'IP Address'],
    ['API Ключи (Developer API Keys)', 'Developer API Keys'],
    ['API Ключи', 'API Keys'],
    ['Лицензионный ключ', 'License Key'],
    ['Сбросить HWID', 'Reset HWID'],
    ['Бессрочно (Never)', 'Lifetime (Never)'],
    ['1 день (Тестовый триал)', '1 day (Trial)'],
    ['1 день (Триал)', '1 day (Trial)'],
    ['7 дней (Неделя)', '7 days (Week)'],
    ['30 дней (Месяц)', '30 days (Month)'],
    ['90 дней (3 месяца)', '90 days (3 months)'],
    ['365 дней (1 год)', '365 days (1 year)'],
    ['365 дней (Год)', '365 days (Year)'],
    ['5 лет (Долгосрочный)', '5 years (Long-term)'],
    ['₽ / месяц', 'RUB / mo'],
    ['admin (Администратор)', 'admin (Admin)'],
    ['developer (Разработчик)', 'developer (Developer)'],
    ['User (Пользователь)', 'User'],
    ['Application (Приложение)', 'Application'],
    ['License (Лицензия)', 'License'],
    ['Session (Сессия)', 'Session'],
    ['Settings (Настройки)', 'Settings'],
    ['Webhook (Вебхук)', 'Webhook'],
    ['System (Система)', 'System'],
    ['Blacklist (Черный список)', 'Blacklist'],
    ['Аналитика (Analytics)', 'Analytics'],
    ['Биллинг (Billing)', 'Billing'],
    ['Вебхуки (Webhooks)', 'Webhooks'],
    ['Администрирование', 'Administration'],
    ['Журнал аудита', 'Audit Log'],
    ['Черный список', 'Blacklist'],
    ['Блокировка устройства по HWID, IP или учетной записи пользователя', 'Block devices by HWID, IP, or user account'],
    ['Брендинг и заголовок', 'Branding & Title'],
    ['База данных & Движок', 'Database & Engine'],
    ['Верифицированный аккаунт (Verified)', 'Verified Account'],
    ['Верифицированный профиль экосистемы', 'Verified Ecosystem Profile']
  ];

  // Whole-word Russian replacements (never match inside longer Cyrillic words!).
  const WORDS = [
    ['Продукт', 'Product'],
    ['Платформы', 'Platforms'],
    ['Безопасность', 'Security'],
    ['Возможности', 'Features'],
    ['Тарифы', 'Pricing'],
    ['Приложения', 'Applications'],
    ['Лицензии', 'Licenses'],
    ['Ключи', 'Keys'],
    ['Вебхуки', 'Webhooks'],
    ['Пользователи', 'Users'],
    ['Сессии', 'Sessions'],
    ['Настройки', 'Settings'],
    ['Профиль', 'Profile'],
    ['Аналитика', 'Analytics'],
    ['Биллинг', 'Billing'],
    ['Промокоды', 'Promo Codes'],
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
    ['Сгенерировать', 'Generate'],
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
    ['Ошибка', 'Error'],
    ['Успешно', 'Success'],
    ['Пусто', 'Empty'],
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
