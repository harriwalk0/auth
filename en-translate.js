(function () {
  'use strict';

  const PHRASES = [
    ['UnoAuth — Бескомпромиссная защита и лицензирование софта нового поколения', 'UnoAuth — Next-Gen Software Protection & Licensing'],
    ['UnoAuth Studio — Корпоративная панель управления защитой и лицензированием', 'UnoAuth Studio — Software Protection & Licensing Dashboard'],
    ['© 2026 UnoAuth Technologies Inc. Все системы защищены.', '© 2026 UnoAuth Technologies Inc. All systems protected.'],
    ['Анти-отладка (x64dbg / Cheat Engine)', 'Anti-Debug (x64dbg / Cheat Engine)'],
    ['Анти-дамп и Anti-Hook', 'Anti-Dump & Anti-Hook'],
    ['Анти-отладка ядра', 'Kernel Anti-Debug'],
    ['Zero-Trust Шифрование', 'Zero-Trust Encryption'],
    ['Архитектура шифрования', 'Encryption Architecture'],
    ['Аппаратный отпечаток ПК', 'PC Hardware Fingerprint'],
    ['Аппаратный HWID', 'Hardware ID'],
    ['HWID устройств онлайн', 'Online HWID Devices'],
    ['HWID Статус', 'HWID Status'],
    ['Панель управления', 'Dashboard'],
    ['Вернуться на главную', 'Back to Home'],
    ['← На главную', '← Home'],
    ['Авторизованные продукты', 'Authorized Products'],
    ['Авторизовано токенов', 'Authorized Tokens'],
    ['Активных лицензий', 'Active Licenses'],
    ['Активных сессий', 'Active Sessions'],
    ['Активных софтов', 'Active Apps'],
    ['Активны и не просрочены', 'Active & not expired'],
    ['Администрирование', 'Administration'],
    ['Аналитика', 'Analytics'],
    ['Приложения', 'Applications'],
    ['Лицензии', 'Licenses'],
    ['Ключи', 'Keys'],
    ['API Ключи', 'API Keys'],
    ['Вебхуки', 'Webhooks'],
    ['Пользователи', 'Users'],
    ['Сессии', 'Sessions'],
    ['Черный список', 'Blacklist'],
    ['Журнал аудита', 'Audit Log'],
    ['Настройки', 'Settings'],
    ['Профиль', 'Profile'],
    ['Биллинг', 'Billing'],
    ['Тарифы', 'Plans'],
    ['Промокоды', 'Promo Codes'],
    ['Выход', 'Logout'],
    ['Выйти', 'Log out'],
    ['Войти', 'Sign In'],
    ['Вход', 'Login'],
    ['Регистрация', 'Register'],
    ['Создать аккаунт', 'Create Account'],
    ['Пароль', 'Password'],
    ['Показать пароль', 'Show password'],
    ['Имя пользователя', 'Username'],
    ['Электронная почта', 'Email'],
    ['Почта', 'Email'],
    ['Подтвердить', 'Confirm'],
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
    ['Активен', 'Active'],
    ['Активна', 'Active'],
    ['Неактивен', 'Inactive'],
    ['Истек', 'Expired'],
    ['Заблокирован', 'Banned'],
    ['Заморожен', 'Frozen'],
    ['Сбросить HWID', 'Reset HWID'],
    ['Отозвать', 'Revoke'],
    ['Продлить', 'Extend'],
    ['Экспорт', 'Export'],
    ['Загрузить', 'Upload'],
    ['Скачать', 'Download'],
    ['Релизы', 'Releases'],
    ['Документация', 'Documentation'],
    ['Поддержка', 'Support'],
    ['Защитить новый', 'Protect New'],
    ['Назначить нового реселлера', 'Assign New Reseller'],
    ['Реселлер', 'Reseller'],
    ['Срок действия', 'Expiration'],
    ['Навсегда', 'Lifetime'],
    ['Безлимит', 'Unlimited'],
    ['день', 'day'],
    ['дня', 'days'],
    ['дней', 'days'],
    ['месяц', 'month'],
    ['месяца', 'months'],
    ['год', 'year'],
    ['лет', 'years'],
    ['Разработчик', 'Developer'],
    ['Администратор', 'Admin'],
    ['Пользователь', 'User'],
    ['Приложение', 'Application'],
    ['Лицензия', 'License'],
    ['Сессия', 'Session'],
    ['Вебхук', 'Webhook'],
    ['Система', 'System'],
    ['Тестирование', 'Beta'],
    ['Основной', 'Stable'],
    ['Экспериментальный', 'Nightly'],
    ['Светлая тема', 'Light Theme'],
    ['Тёмная тема', 'Dark Theme'],
    ['Темная тема', 'Dark Theme'],
    ['Создано', 'Created'],
    ['Обновлено', 'Updated'],
    ['Действия', 'Actions'],
    ['Описание', 'Description'],
    ['Название', 'Name'],
    ['Версия', 'Version'],
    ['Устройства', 'Devices'],
    ['Максимум устройств', 'Max Devices'],
    ['Лицензионный ключ', 'License Key'],
    ['Ошибка', 'Error'],
    ['Успешно', 'Success'],
    ['Загрузка...', 'Loading...'],
    ['Нет данных', 'No data'],
    ['Пусто', 'Empty']
  ];

  // Longest phrases first
  PHRASES.sort((a, b) => b[0].length - a[0].length);

  function translateText(str) {
    if (!str || !/[\u0400-\u04FF]/.test(str)) return str;
    let out = str;
    for (let i = 0; i < PHRASES.length; i++) {
      if (out.indexOf(PHRASES[i][0]) !== -1) {
        out = out.split(PHRASES[i][0]).join(PHRASES[i][1]);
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
