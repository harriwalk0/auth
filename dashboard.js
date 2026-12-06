document.addEventListener('DOMContentLoaded', () => {
  initDashboardApp();
});

function initDashboardApp() {

  const state = {
    currentView: 'dashboard',
    activeAppId: null,
    activeAppTab: 'overview',
    applications: [],
    licensesPagination: {
      page: 1,
      limit: 10,
      total: 0,
      totalPages: 1
    },
    licensesFilters: {
      search: '',
      status: 'all',
      plan: 'all',
      appId: 'all'
    },
    auditPagination: {
      page: 1,
      limit: 15,
      total: 0,
      totalPages: 1
    },
    auditFilters: {
      search: '',
      action: 'all',
      targetType: 'all',
      dateRange: 'all'
    },
    confirmAction: null,
    extendTargetLicId: null,
    currentUser: null
  };

  const UI_ICONS = {
    package: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/></svg>`,
    shield: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>`,
    mobile: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`,
    key: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="7.5" cy="15.5" r="4.5"/><path d="m21 3-9.5 9.5"/><path d="m15.5 7.5 3 3L21 8"/></svg>`,
    laptop: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`,
    webhook: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 16.98h-5.99c-1.1 0-1.95.94-2.48 1.9A4 4 0 0 1 2 17c.01-.7.2-1.4.57-2"/><path d="m6 17 3.13-5.78c.53-.97.1-2.18-.5-3.1"/><circle cx="12" cy="5" r="3"/><circle cx="19" cy="17" r="3"/><circle cx="5" cy="19" r="3"/></svg>`,
    tag: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2H2v10l9.29 9.29c.94.94 2.48.94 3.42 0l6.58-6.58c.94-.94.94-2.48 0-3.42L12 2Z"/><path d="M7 7h.01"/></svg>`,
    copy: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>`,
    bolt: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`,
    lock: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`,
    refresh: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>`,
    warning: `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`,
    card: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="1" y="4" width="22" height="16" rx="2"/><line x1="1" y1="10" x2="23" y2="10"/></svg>`,
    chart: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/></svg>`,
    signal: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 20h.01"/><path d="M7 20v-4"/><path d="M12 20v-8"/><path d="M17 20V4"/></svg>`,
    edit: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 3a2.85 2.83 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/></svg>`,
    trash: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    gear: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.32 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`,
    user: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
    telegram: `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`,
    info: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`,
    search: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`,
    save: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>`,
    globe: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>`,
    ticket: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z"/><path d="M13 5v2"/><path d="M13 17v2"/><path d="M13 11v2"/></svg>`,
    play: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="5 3 19 12 5 21 5 3"/></svg>`,
    pause: `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/></svg>`
  };

  const VIEW_LABELS = {
    dashboard: 'Overview',
    applications: 'Applications',
    licenses: 'Licenses',
    customers: 'Customers',
    devices: 'Devices (HWID)',
    shop: 'My Shop (Bots)',
    payments: 'Payments',
    analytics: 'Analytics',
    billing: 'Billing',
    webhooks: 'Webhooks',
    releases: 'Releases',
    protector: 'Script Protector (Lua)',
    'theme-builder': 'Ophyn UI Theme Builder',
    resellers: 'Reseller Panel',
    entitlements: 'Entitlements',
    'api-keys': 'API Keys',
    logs: 'Audit Log',
    documentation: 'Documentation',
    friends: 'Community & Friends',
    settings: 'Settings',
    admin: 'Administration'
  };

  function setButtonLoading(btn, isLoading, loadingText) {
    if (!btn) return;
    if (isLoading) {
      if (btn.dataset.originalHtml === undefined) {
        btn.dataset.originalHtml = btn.innerHTML;
      }
      btn.disabled = true;
      btn.setAttribute('aria-busy', 'true');
      btn.innerHTML = `<span class="ua-spinner" style="width:14px;height:14px;border-width:2px;"></span><span>${loadingText || 'Loading…'}</span>`;
    } else {
      btn.disabled = false;
      btn.removeAttribute('aria-busy');
      if (btn.dataset.originalHtml !== undefined) {
        btn.innerHTML = btn.dataset.originalHtml;
        delete btn.dataset.originalHtml;
      }
    }
  }

  function tokenStorage() {
    if (localStorage.getItem('unoauth_token')) return localStorage;
    if (sessionStorage.getItem('unoauth_token')) return sessionStorage;
    return null;
  }

  const sidebar = document.getElementById('dashboard-sidebar');
  const btnToggleSidebar = document.getElementById('btn-toggle-sidebar');
  const btnCloseSidebar = document.getElementById('btn-close-sidebar');
  const topbarCurrentView = document.getElementById('topbar-current-view');
  const globalErrorBanner = document.getElementById('global-error-banner');
  const globalErrorText = document.getElementById('global-error-text');
  const btnRetryApi = document.getElementById('btn-retry-api');
  const sysStatusDot = document.getElementById('sys-status-dot');
  const sysStatusText = document.getElementById('sys-status-text');
  const sysPingText = document.getElementById('sys-ping-text');
  const toastContainer = document.getElementById('toast-container');

  const confirmModal = document.getElementById('confirm-modal');
  const confirmTitle = document.getElementById('confirm-title');
  const confirmMessage = document.getElementById('confirm-message');
  const btnConfirmCancel = document.getElementById('btn-confirm-cancel');
  const btnConfirmProceed = document.getElementById('btn-confirm-proceed');

  const modalCreateLicense = document.getElementById('modal-create-license');
  const formCreateLicense = document.getElementById('form-create-license');
  const btnCloseCreateLic = document.getElementById('btn-close-create-lic');
  const btnOpenCreateLic = document.getElementById('btn-open-create-lic-modal');
  const btnQuickNewLic = document.getElementById('btn-quick-new-lic');

  const modalExtendLic = document.getElementById('modal-extend-lic');
  const formExtendLic = document.getElementById('form-extend-lic');
  const btnCloseExtendLic = document.getElementById('btn-close-extend-lic');
  const extendLicKeyTitle = document.getElementById('extend-lic-key-title');

  const modalAuditLic = document.getElementById('modal-audit-lic');
  const btnCloseAuditModal = document.getElementById('btn-close-audit-modal');
  const auditModalKey = document.getElementById('audit-modal-key');
  const auditModalTimeline = document.getElementById('audit-modal-timeline');

  const modalCreateApp = document.getElementById('modal-create-app');
  const formCreateApp = document.getElementById('form-create-app');
  const btnCloseCreateApp = document.getElementById('btn-close-create-app');
  const btnCreateAppModal = document.getElementById('btn-create-app-modal');

  async function apiFetch(endpoint, options = {}) {
    const startTime = performance.now();
    const token = localStorage.getItem('unoauth_token') || sessionStorage.getItem('unoauth_token');
    let res;
    try {
      const fetchOpts = { ...options };
      if (fetchOpts.body && typeof fetchOpts.body === 'object' && !(typeof FormData !== 'undefined' && fetchOpts.body instanceof FormData)) {
        fetchOpts.body = JSON.stringify(fetchOpts.body);
      }
      res = await fetch(endpoint, {
        ...fetchOpts,
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          ...(options.headers || {})
        }
      });
    } catch (networkErr) {
      console.warn(`Network/Server connection error on [${endpoint}]:`, networkErr.message);
      if (sysStatusDot) sysStatusDot.className = 'ua-dot ua-dot-bad';
      if (sysStatusText) sysStatusText.textContent = 'Server offline';
      if (globalErrorBanner) {
        globalErrorBanner.classList.remove('hidden');
        if (globalErrorText) globalErrorText.textContent = `Connection error with LarpAuth server (${networkErr.message}).`;
      }
      throw networkErr;
    }

    const ping = Math.round(performance.now() - startTime);
    if (sysPingText) sysPingText.textContent = `${ping}ms`;
    if (sysStatusDot) sysStatusDot.className = 'ua-dot ua-dot-ok';
    if (sysStatusText) sysStatusText.textContent = 'Server online';
    if (globalErrorBanner) globalErrorBanner.classList.add('hidden');

    if (res.status === 401) {
      localStorage.removeItem('unoauth_token');
      sessionStorage.removeItem('unoauth_token');
      window.location.href = '/index.html?auth=login';
      throw new Error('Authorization required');
    }

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP ${res.status}`);
    }

    return await res.json();
  }

  function showToast(message, type = 'success') {
    if (!toastContainer) return;
    const toast = document.createElement('div');
    const colors = {
      success: 'bg-[#141420] border-accent-security/30 text-accent-security',
      error: 'bg-[#141420] border-accent-crimson/30 text-accent-crimson',
      info: 'bg-[#141420] border-brand-blue/30 text-brand-blue'
    };

    toast.className = `p-3.5 rounded-2xl border shadow-2xl flex items-center gap-2.5 text-xs font-semibold backdrop-blur-xl transition-all duration-300 transform translate-y-2 opacity-0 pointer-events-auto ${colors[type] || colors.info}`;
    toast.innerHTML = `
      <span class="flex-shrink-0">${type === 'success' ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>' : type === 'error' ? '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>' : UI_ICONS.info}</span>
      <span class="text-white">${message}</span>
    `;

    toastContainer.appendChild(toast);
    requestAnimationFrame(() => {
      toast.classList.remove('translate-y-2', 'opacity-0');
    });

    setTimeout(() => {
      toast.classList.add('opacity-0', 'translate-y-2');
      setTimeout(() => toast.remove(), 300);
    }, 3200);
  }

  function showConfirmDialog(title, message, onProceed) {
    if (!confirmModal) {
      if (window.confirm(`${title}\n\n${message}`)) {
        onProceed();
      }
      return;
    }
    if (confirmTitle) confirmTitle.textContent = title;
    if (confirmMessage) confirmMessage.textContent = message;
    state.confirmAction = onProceed;
    confirmModal.classList.remove('hidden');
    confirmModal.style.display = 'flex';
  }

  function closeConfirmDialog() {
    if (confirmModal) {
      confirmModal.classList.add('hidden');
      confirmModal.style.display = 'none';
    }
    state.confirmAction = null;
  }

  btnConfirmCancel?.addEventListener('click', closeConfirmDialog);

  btnConfirmProceed?.addEventListener('click', async () => {
    if (state.confirmAction) {
      const action = state.confirmAction;
      closeConfirmDialog();
      await action();
    }
  });

  function getPlanLimits(plan, role) {
    if (role === 'admin') {
      return {
        maxApplications: 999999,
        maxLicenses: 999999,
        allowedViews: ['dashboard', 'applications', 'licenses', 'customers', 'devices', 'shop', 'payments', 'analytics', 'webhooks', 'releases', 'protector', 'theme-builder', 'resellers', 'entitlements', 'api-keys', 'logs', 'friends', 'billing', 'documentation', 'settings', 'admin']
      };
    }

    if (role === 'reseller') {
      return {
        maxApplications: 999999,
        maxLicenses: 999999,
        allowedViews: ['resellers', 'dashboard', 'documentation', 'settings']
      };
    }

    const p = (plan || '').toLowerCase();

    if (p.includes('enterprise') || p.includes('ultra')) {
      return {
        maxApplications: 999999,
        maxLicenses: 999999,
        allowedViews: ['dashboard', 'applications', 'licenses', 'customers', 'devices', 'shop', 'analytics', 'friends', 'billing', 'webhooks', 'releases', 'protector', 'theme-builder', 'resellers', 'entitlements', 'api-keys', 'logs', 'documentation', 'settings']
      };
    }

    if (p.includes('pro') || p.includes('developer')) {
      return {
        maxApplications: 15,
        maxLicenses: 5000,
        allowedViews: ['dashboard', 'applications', 'licenses', 'customers', 'devices', 'shop', 'analytics', 'friends', 'billing', 'webhooks', 'releases', 'protector', 'theme-builder', 'resellers', 'entitlements', 'api-keys', 'logs', 'documentation', 'settings']
      };
    }

    if (p.includes('starter') || p.includes('basic')) {
      return {
        maxApplications: 3,
        maxLicenses: 200,
        allowedViews: ['dashboard', 'applications', 'licenses', 'customers', 'devices', 'shop', 'releases', 'protector', 'theme-builder', 'resellers', 'entitlements', 'friends', 'billing', 'documentation', 'settings']
      };
    }

    // "Без подписки": 1 приложение, 20 ключей
    return {
      maxApplications: 1,
      maxLicenses: 20,
      allowedViews: ['dashboard', 'applications', 'licenses', 'shop', 'releases', 'protector', 'theme-builder', 'resellers', 'entitlements', 'friends', 'billing', 'documentation', 'settings']
    };
  }

  function switchView(viewName) {
    window.switchView = switchView;
    const user = state.currentUser || (() => {
      try {
        return JSON.parse(localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user') || '{}');
      } catch(e) { return {}; }
    })();

    if (viewName === 'admin') {
      if (!user || user.role !== 'admin') {
        showToast('Access denied: admin privileges required', 'error');
        if (state.currentView !== 'dashboard') {
          switchView('dashboard');
        }
        return;
      }
    }

    const limits = getPlanLimits(user ? user.plan : null, user ? user.role : null);
    if (limits.allowedViews && !limits.allowedViews.includes(viewName)) {
      showToast(`Section unavailable on plan «${user?.plan || 'No Subscription'}».`, 'warning');
      if (state.currentView !== 'dashboard') {
        switchView('dashboard');
      }
      return;
    }
    state.currentView = viewName;

    document.querySelectorAll('.sidebar-nav-item').forEach(item => {
      if (item.getAttribute('data-view') === viewName) {
        item.classList.add('active');
      } else {
        item.classList.remove('active');
      }
    });

    if (topbarCurrentView) {
      topbarCurrentView.textContent = VIEW_LABELS[viewName] || viewName;
    }

    document.querySelectorAll('.view-panel').forEach(panel => {
      panel.classList.add('hidden');
    });

    const targetPanel = document.getElementById(`view-${viewName}`);
    if (targetPanel) {
      targetPanel.classList.remove('hidden');
    }

    if (viewName !== 'settings') {
      stopBindTgPolling();
    }

    loadViewData(viewName);

    closeSidebar();
  }

  function loadViewData(viewName) {
    switch (viewName) {
      case 'dashboard':
        loadDashboardStats();
        break;
      case 'applications':
        loadApplicationsView();
        break;
      case 'licenses':
        loadLicensesView();
        break;
      case 'customers':
        loadCustomersView();
        break;
      case 'devices':
        loadDevicesView();
        break;
      case 'shop':
        loadShopView();
        break;
      case 'payments':
        loadPaymentsView();
        break;
      case 'analytics':
        loadAnalyticsView();
        break;
      case 'webhooks':
        loadWebhooksView();
        break;
      case 'releases':
        loadReleasesView();
        break;
      case 'protector':
        loadProtectorView();
        break;
      case 'theme-builder':
        switchView('protector');
        switchProtectorSubView('theme');
        break;
      case 'resellers':
        loadResellersView();
        break;
      case 'entitlements':
        loadEntitlementsView();
        break;
      case 'api-keys':
        loadApiKeysView();
        break;
      case 'logs':
        loadLogsView();
        break;
      case 'billing':
        loadBillingView();
        break;
      case 'documentation':
        loadDocumentationView();
        break;
      case 'friends':
        loadFriendsView();
        break;
      case 'settings':
        loadSettingsView();
        break;
      case 'admin':
        loadAdminView();
        break;
    }
  }



  document.querySelectorAll('.sidebar-nav-item').forEach(item => {
    item.addEventListener('click', (e) => {
      const view = item.getAttribute('data-view');
      if (view) {
        e.preventDefault();
        window.location.hash = view;
        switchView(view);
        if (window.innerWidth < 1024) {
          closeSidebar();
        }
      } else {
        const href = item.getAttribute('href');
        if (href && href !== '#' && !href.startsWith('javascript:')) {
          if (item.getAttribute('target') === '_blank') {
            e.preventDefault();
            window.open(href, '_blank', 'noopener,noreferrer');
          }
          if (window.innerWidth < 1024) {
            closeSidebar();
          }
        }
      }
    });
  });

  const sidebarScrim = document.getElementById('sidebar-backdrop') || document.getElementById('ua-sidebar-scrim');

  function openSidebar() {
    sidebar?.classList.add('open');
    if (sidebarScrim) {
      sidebarScrim.hidden = false;
      sidebarScrim.classList.remove('hidden', 'opacity-0');
      sidebarScrim.classList.add('opacity-100');
    }
  }

  function closeSidebar() {
    sidebar?.classList.remove('open');
    if (sidebarScrim) {
      sidebarScrim.classList.remove('opacity-100');
      sidebarScrim.classList.add('opacity-0');
      setTimeout(() => {
        if (!sidebar?.classList.contains('open')) {
          sidebarScrim.classList.add('hidden');
          sidebarScrim.hidden = true;
        }
      }, 250);
    }
  }

  btnToggleSidebar?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (sidebar?.classList.contains('open')) {
      closeSidebar();
    } else {
      openSidebar();
    }
  });

  btnCloseSidebar?.addEventListener('click', closeSidebar);

  sidebarScrim?.addEventListener('click', closeSidebar);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && sidebar?.classList.contains('open')) {
      closeSidebar();
    }
  });

  // Quick-start / panel deep links inside the dashboard
  document.querySelectorAll('[data-ua-goto]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      const target = el.getAttribute('data-ua-goto');
      if (target) {
        window.location.hash = target;
        switchView(target);
      }
    });
  });

  btnRetryApi?.addEventListener('click', () => {
    loadViewData(state.currentView);
  });

  document.getElementById('btn-welcome-refresh')?.addEventListener('click', (e) => {
    const btn = e.currentTarget;
    setButtonLoading(btn, true, 'Refreshing…');
    Promise.resolve(loadDashboardStats()).finally(() => setButtonLoading(btn, false));
  });

  async function loadDashboardStats() {
    try {
      const welcomeName = document.getElementById('welcome-user-name');
      if (welcomeName) {
        const u = state.currentUser || {};
        welcomeName.textContent = u.name || u.username || 'Developer';
      }

      const stats = await apiFetch('/api/stats');

      document.getElementById('kpi-total-apps').textContent = stats.totalApplications;
      const appsSub = document.getElementById('kpi-apps-sub');
      if (appsSub) {
        appsSub.textContent = stats.totalApplications > 0
          ? (stats.totalApplications === 1 ? '1 application in database' : `${stats.totalApplications} apps in database`)
          : '0 applications (create your first)';
      }

      document.getElementById('kpi-active-licenses').textContent = stats.activeLicenses;
      const licsSub = document.getElementById('kpi-licenses-sub');
      if (licsSub) {
        licsSub.textContent = stats.activeLicenses > 0
          ? `${stats.activeLicenses} active keys`
          : 'No keys created yet';
      }

      document.getElementById('kpi-activations').textContent = stats.activations;
      const actSub = document.getElementById('kpi-activations-sub');
      if (actSub) {
        actSub.textContent = stats.activations > 0
          ? `${stats.activations} activations in DB`
          : 'No software activations yet';
      }

      document.getElementById('kpi-active-devices').textContent = stats.activeDevices;
      const devSub = document.getElementById('kpi-devices-sub');
      if (devSub) {
        devSub.textContent = stats.activeDevices > 0
          ? `${stats.activeDevices} HWID online`
          : '0 devices bound';
      }

      document.getElementById('kpi-revenue').textContent = `$${stats.revenue.toLocaleString()}`;
      const revSub = document.getElementById('kpi-revenue-sub');
      if (revSub) {
        revSub.textContent = stats.revenue > 0
          ? `Revenue (USD)`
          : 'No revenue ($0.00)';
      }

      document.getElementById('kpi-api-requests').textContent = stats.apiRequests.toLocaleString();
      document.getElementById('kpi-errors').textContent = stats.errors;
      document.getElementById('kpi-webhook-failures').textContent = stats.webhookFailures;

      const kpiStatus = document.getElementById('kpi-system-status');
      if (kpiStatus) {
        const isOk = stats.systemStatus === 'Operational';
        const statusLabel = isOk ? 'Operational' : (stats.systemStatus || 'Unknown');
        kpiStatus.innerHTML = `
          <span class="ua-dot ${isOk ? 'ua-dot-ok' : 'ua-dot-warn'}"></span>
          <span>${escapeHtml(statusLabel)}</span>
        `;
      }

      const sysSub = document.getElementById('kpi-system-sub');
      if (sysSub && stats.systemInfo) {
        sysSub.textContent = `Uptime: ${stats.systemInfo.uptime} • RAM: ${stats.systemInfo.memoryMb} MB • SQLite (WAL)`;
      }

      const badgeApps = document.getElementById('badge-apps-count');
      if (badgeApps) badgeApps.textContent = stats.totalApplications;

      const badgeLics = document.getElementById('badge-licenses-count');
      if (badgeLics) badgeLics.textContent = stats.activeLicenses;

      if (stats.lastUpdated) {
        const timeStr = new Date(stats.lastUpdated).toLocaleTimeString('ru-RU');
        document.getElementById('stats-last-updated').textContent = timeStr;
      }

      const appsData = await apiFetch('/api/applications');
      state.applications = appsData.data || [];
      updateAppsSelectorDropdown();

      const appsList = document.getElementById('dashboard-apps-list');
      if (appsList) {
        if (state.applications.length === 0) {
          appsList.innerHTML = `
            <div class="ua-state">
              <div class="ua-state-icon">${UI_ICONS.package}</div>
              <div class="ua-state-title">No applications yet</div>
              <div class="ua-state-text">Create your first application to start issuing protected licenses.</div>
              <div class="ua-state-actions">
                <button type="button" class="ua-btn ua-btn-primary" data-ua-goto="applications">Create Application</button>
              </div>
            </div>`;
          appsList.querySelector('[data-ua-goto]')?.addEventListener('click', (e) => {
            e.preventDefault();
            window.location.hash = 'applications';
            switchView('applications');
          });
        } else {
          appsList.innerHTML = state.applications.slice(0, 6).map(app => `
            <div class="ua-list-row">
              <div class="ua-list-row-main">
                <div class="ua-list-row-title">${escapeHtml(app.name)}</div>
                <div class="ua-list-row-sub">${escapeHtml(app.platform || '')}${app.version ? ' • ' + escapeHtml(app.version) : ''}</div>
              </div>
              <button type="button" class="ua-panel-link btn-goto-app" data-id="${escapeHtml(app.id)}">
                Open →
              </button>
            </div>
          `).join('');

          appsList.querySelectorAll('.btn-goto-app').forEach(btn => {
            btn.addEventListener('click', () => {
              state.activeAppId = btn.getAttribute('data-id');
              switchView('applications');
            });
          });
        }
      }

      // Блок событий безопасности — только для admin
      const auditBlock = document.getElementById('dashboard-audit-block');
      const auditList = document.getElementById('dashboard-audit-list');
      const isAdminUser = (state.currentUser || {}).role === 'admin';

      if (auditBlock) {
        auditBlock.style.display = isAdminUser ? '' : 'none';
      }

      if (isAdminUser && auditList) {
        const logsData = await apiFetch('/api/audit-logs?limit=5');
        const items = (logsData.data || []).slice(0, 5);
        if (items.length === 0) {
          auditList.innerHTML = `
            <div class="ua-state">
              <div class="ua-state-icon">${UI_ICONS.shield}</div>
              <div class="ua-state-title">Activity feed is empty</div>
              <div class="ua-state-text">Security and license activity events will appear here.</div>
            </div>`;
        } else {
          auditList.innerHTML = items.map(item => `
            <div class="ua-list-row">
              <div class="ua-list-row-main">
                <div class="ua-list-row-title">${escapeHtml(item.details || item.action || 'Event')}</div>
                <div class="ua-list-row-sub">${new Date(item.timestamp).toLocaleString('ru-RU')}</div>
              </div>
              <span class="ua-pill">${escapeHtml(item.ip || '127.0.0.1')}</span>
            </div>
          `).join('');
        }
      }

    } catch (err) {
      console.error('Failed to load dashboard stats:', err);
    }
  }
  async function loadApplicationsView() {
    try {
      const res = await apiFetch('/api/applications');
      state.applications = res.data || [];
      updateAppsSelectorDropdown();

      const grid = document.getElementById('apps-cards-grid');
      if (grid) {
        if (state.applications.length === 0) {
          grid.innerHTML = `
            <div class="col-span-3 empty-state">
              <div class="empty-state-icon">${UI_ICONS.mobile}</div>
              <h3 class="text-sm font-bold text-white mb-1">No applications yet</h3>
              <p class="text-xs text-secondary mb-4">Create your first application to start issuing license keys.</p>
              <button class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold" onclick="document.getElementById('btn-create-app-modal').click()">
                + Add Application
              </button>
            </div>
          `;
          document.getElementById('app-detail-container')?.classList.add('hidden');
          return;
        }

        document.getElementById('app-detail-container')?.classList.remove('hidden');

        if (!state.activeAppId || !state.applications.some(a => a.id === state.activeAppId)) {
          state.activeAppId = state.applications[0].id;
        }

        grid.innerHTML = state.applications.map(app => {
          const isSelected = app.id === state.activeAppId;
          return `
            <div class="p-5 rounded-2xl cursor-pointer transition-all duration-200 border relative group ${isSelected ? 'bg-[#141424] border-brand-blue shadow-glow-sm' : 'bg-[#0e0e16] border-white/[0.08] hover:border-white/20'} app-select-card" data-id="${app.id}">
              <div class="flex items-center justify-between mb-2">
                <span class="font-bold text-sm text-white">${app.name}</span>
                <div class="flex items-center gap-1.5">
                  <span class="badge-status badge-active text-[10px]">${app.status}</span>
                  <button class="btn-card-delete-app p-1 rounded-lg border border-transparent hover:border-accent-crimson/30 hover:bg-accent-crimson/15 text-secondary hover:text-accent-crimson transition-colors" data-id="${app.id}" data-name="${app.name}" title="Delete Application">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                      <polyline points="3 6 5 6 21 6"/>
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>
                      <line x1="10" y1="11" x2="10" y2="17"/>
                      <line x1="14" y1="11" x2="14" y2="17"/>
                    </svg>
                  </button>
                </div>
              </div>
              <div class="text-xs text-secondary font-mono">${app.platform}</div>
              <div class="text-[11px] text-secondary/70 mt-3 truncate">${app.description || 'UnoShield Protected'}</div>
            </div>
          `;
        }).join('');

        grid.querySelectorAll('.app-select-card').forEach(card => {
          card.addEventListener('click', () => {
            state.activeAppId = card.getAttribute('data-id');
            loadApplicationsView();
          });
        });

        grid.querySelectorAll('.btn-card-delete-app').forEach(btn => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const id = btn.getAttribute('data-id');
            const name = btn.getAttribute('data-name');
            showConfirmDialog(
              `Delete Application ${name}?`,
              `Are you sure you want to permanently delete "${name}"? All linked licenses, devices, and releases will be deleted.`,
              async () => {
                try {
                  await apiFetch(`/api/applications/${id}`, { method: 'DELETE' });
                  showToast(`Application ${name} deleted`, 'success');
                  if (state.activeAppId === id) {
                    state.activeAppId = null;
                  }
                  await loadApplicationsView();
                  await loadDashboardStats();
                } catch (err) {
                  showToast(`Error: ${err.message}`, 'error');
                }
              }
            );
          });
        });
      }

      if (state.activeAppId) {
        await loadAppDetail(state.activeAppId);
      }

    } catch (err) {
      console.error('Failed to load applications view:', err);
    }
  }

  async function loadAppDetail(appId) {
    try {
      const data = await apiFetch(`/api/applications/${appId}`);
      const app = data.application;

      document.getElementById('detail-app-name').textContent = app.name;
      document.getElementById('detail-app-platform').textContent = `${app.platform} • Version ${app.version}`;
      document.getElementById('detail-app-status').textContent = app.status.toUpperCase();

      const ownerId = state.currentUser?.id || app.owner_id || 'usr-xxxx';
      const headerKeys = document.getElementById('detail-app-header-keys');
      if (headerKeys) {
        headerKeys.innerHTML = `
          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-secondary">
            <span class="text-[10px] uppercase font-semibold text-white/50">App ID:</span>
            <span class="text-brand-blue font-bold font-mono">${escapeHtml(app.id)}</span>
            <button class="ml-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(app.id)}'); showToast('App ID copied!', 'success')" title="Copy App ID"><i class="bi bi-clipboard mr-1"></i> Copy</button>
          </div>
          <div class="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-black/60 border border-white/10 text-secondary">
            <span class="text-[10px] uppercase font-semibold text-white/50">Owner ID:</span>
            <span class="text-accent-security font-bold font-mono">${escapeHtml(ownerId)}</span>
            <button class="ml-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(ownerId)}'); showToast('Owner ID copied!', 'success')" title="Copy Owner ID"><i class="bi bi-clipboard mr-1"></i> Copy</button>
          </div>
        `;
      }

      const btnGotoIntegration = document.getElementById('btn-goto-integration-tab');
      if (btnGotoIntegration) {
        btnGotoIntegration.onclick = () => {
          document.querySelectorAll('#app-detail-container .app-tab').forEach(t => t.classList.remove('active'));
          const integrationTab = document.querySelector('#app-detail-container .app-tab[data-tab="integration"]');
          if (integrationTab) integrationTab.classList.add('active');
          state.activeAppTab = 'integration';
          renderAppSubTab(data);
        };
      }

      document.querySelectorAll('#app-detail-container .app-tab').forEach(tab => {
        const tabKey = tab.getAttribute('data-tab');
        if (tabKey === (state.activeAppTab || 'overview')) {
          tab.classList.add('active');
        } else {
          tab.classList.remove('active');
        }

        tab.onclick = () => {
          document.querySelectorAll('#app-detail-container .app-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          state.activeAppTab = tab.getAttribute('data-tab');
          renderAppSubTab(data);
        };
      });

      renderAppSubTab(data);

      const btnDeleteApp = document.getElementById('btn-delete-app');
      if (btnDeleteApp) {
        if (window.resetHoldButton) {
          window.resetHoldButton(btnDeleteApp, 'Hold 2s to delete');
        }
        if (window.attachHoldButton) {
          window.attachHoldButton(btnDeleteApp, async () => {
            try {
              await apiFetch(`/api/applications/${app.id}`, { method: 'DELETE' });
              showToast(`Application ${app.name} deleted`, 'success');
              state.activeAppId = null;
              await loadApplicationsView();
              await loadDashboardStats();
            } catch (err) {
              showToast(`Error: ${err.message}`, 'error');
              if (window.resetHoldButton) {
                window.resetHoldButton(btnDeleteApp, 'Hold 2s to delete');
              }
            }
          });
        } else {
          btnDeleteApp.onclick = () => {
            showConfirmDialog(
              `Delete Application ${app.name}?`,
              `Are you sure you want to permanently delete "${app.name}"? All linked licenses and releases will be deleted.`,
              async () => {
                try {
                  await apiFetch(`/api/applications/${app.id}`, { method: 'DELETE' });
                  showToast(`Application ${app.name} deleted`, 'success');
                  state.activeAppId = null;
                  await loadApplicationsView();
                  await loadDashboardStats();
                } catch (err) {
                  showToast(`Error: ${err.message}`, 'error');
                }
              }
            );
          };
        }
      }

    } catch (err) {
      console.error('Failed to load app detail:', err);
    }
  }

  function renderAppSubTab(appData) {
    const container = document.getElementById('app-tab-content');
    if (!container) return;

    state.currentAppData = appData;

    const allowedTabs = ['overview', 'integration', 'security', 'status', 'resellers', 'settings'];
    if (!allowedTabs.includes(state.activeAppTab)) {
      state.activeAppTab = 'overview';
    }

    document.querySelectorAll('#app-detail-container .app-tab').forEach(el => {
      if (el.getAttribute('data-tab') === state.activeAppTab) {
        el.classList.add('active');
      } else {
        el.classList.remove('active');
      }
    });

    const tab = state.activeAppTab;
    const { application, licenses, devices, releases, webhooks, entitlements, customers, stats } = appData;

    switch (tab) {
      case 'overview':
        container.innerHTML = `
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-6">
            <div class="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <div class="text-xs text-secondary">Product Licenses</div>
              <div class="text-xl font-bold font-mono text-white mt-1">${stats.totalLicenses}</div>
            </div>
            <div class="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <div class="text-xs text-secondary">Active Sessions</div>
              <div class="text-xl font-bold font-mono text-accent-security mt-1">${stats.activeLicenses}</div>
            </div>
            <div class="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <div class="text-xs text-secondary">Bound HWIDs</div>
              <div class="text-xl font-bold font-mono text-white mt-1">${stats.activeDevices}</div>
            </div>
            <div class="p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
              <div class="text-xs text-secondary">Releases</div>
              <div class="text-xl font-bold font-mono text-accent-purple mt-1">${stats.releasesCount}</div>
            </div>
          </div>
          <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-xs text-secondary leading-relaxed">
            <div class="font-bold text-white mb-1">Integration Info:</div>
            <div>App Slug: <span class="font-mono text-brand-blue">${application.slug}</span></div>
            <div>Platform: <span class="font-mono text-white">${application.platform}</span></div>
            <div>Created: <span class="font-mono text-white">${new Date(application.created_at).toLocaleDateString()}</span></div>
          </div>
        `;
        break;

      case 'licenses':
        if (licenses.length === 0) {
          container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${UI_ICONS.key}</div><div class="text-xs text-secondary">No licenses found for this application</div></div>`;
        } else {
          container.innerHTML = `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-mono">
                <thead>
                  <tr class="text-secondary border-b border-white/[0.06] pb-2">
                    <th class="py-2">Key</th>
                    <th class="py-2">Status</th>
                    <th class="py-2">Plan</th>
                    <th class="py-2">Expires</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.04]">
                  ${licenses.map(l => `
                    <tr>
                      <td class="py-2 text-white font-bold">${l.key}</td>
                      <td class="py-2"><span class="badge-status ${l.status === 'active' ? 'badge-active' : 'badge-revoked'}">${l.status}</span></td>
                      <td class="py-2 text-secondary">${l.plan}</td>
                      <td class="py-2 text-secondary">${new Date(l.expires_at).toLocaleDateString()}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `;
        }
        break;

      case 'customers':
        if (customers.length === 0) {
          container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${UI_ICONS.user}</div><div class="text-xs text-secondary">No customers bound to licenses for this application yet</div></div>`;
        } else {
          container.innerHTML = `
            <div class="space-y-2">
              ${customers.map(c => `
                <div class="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between text-xs">
                  <div>
                    <div class="font-bold text-white">${c.name}</div>
                    <div class="text-secondary font-mono">${c.username || c.company || '—'}</div>
                  </div>
                  <span class="text-secondary">${c.company || '—'}</span>
                </div>
              `).join('')}
            </div>
          `;
        }
        break;

      case 'devices':
        if (devices.length === 0) {
          container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${UI_ICONS.laptop}</div><div class="text-xs text-secondary">No registered HWID devices for this application</div></div>`;
        } else {
          container.innerHTML = `
            <div class="space-y-2">
              ${devices.map(d => `
                <div class="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between text-xs font-mono">
                  <div>
                    <div class="text-brand-blue font-bold">${d.hwid_hash}</div>
                    <div class="text-secondary text-[11px]">${d.os_name} • ${d.ip_address}</div>
                  </div>
                  <span class="badge-status ${d.status === 'active' ? 'badge-active' : 'badge-revoked'}">${d.status}</span>
                </div>
              `).join('')}
            </div>
          `;
        }
        break;

      case 'analytics':
        const activeLicsCount = licenses.filter(l => l.status === 'active').length;
        const totalDevSlots = licenses.reduce((sum, l) => sum + (Number(l.max_devices) || 1), 0);
        const activeDevCount = devices.filter(d => d.status === 'active').length;
        container.innerHTML = `
          <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-xs">
            <h4 class="font-bold text-white mb-3">Application Validation Telemetry:</h4>
            <div class="space-y-3 font-mono">
              <div class="flex items-center justify-between">
                <span class="text-secondary">License Pool:</span>
                <span class="text-accent-security font-bold">${activeLicsCount} active / ${licenses.length} total</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-secondary">Activated HWID Devices:</span>
                <span class="text-white font-bold">${activeDevCount} / ${totalDevSlots} slots</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-secondary">Server Latency:</span>
                <span class="text-brand-blue font-bold">${sysPingText ? sysPingText.textContent : '1-3 ms'}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-secondary">Verification Protocol:</span>
                <span class="text-accent-security font-bold">API v1 (/api/v1/license/activate)</span>
              </div>
            </div>
          </div>
        `;
        break;

      case 'releases':
        container.innerHTML = `
          <div class="flex items-center justify-between mb-4">
            <div>
              <h4 class="font-bold text-white text-sm">Builds & Releases (${releases.length})</h4>
              <p class="text-xs text-secondary mt-0.5">Application files for auto-updates and downloads</p>
            </div>
            <button id="btn-app-open-create-release" class="btn-apple-glow px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <span>+ Publish Release</span>
            </button>
          </div>
          ${releases.length === 0 ? `
            <div class="empty-state">
              <div class="empty-state-icon">${UI_ICONS.package}</div>
              <div class="text-xs text-secondary mb-3">No releases published for this application yet</div>
              <button id="btn-app-first-release" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                + Publish First Release
              </button>
            </div>
          ` : `
            <div class="space-y-3 font-mono text-xs">
              ${releases.map(r => `
                <div class="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-4">
                  <div class="min-w-0">
                    <div class="font-bold text-white flex items-center gap-2">
                      <span>v${escapeHtml(r.version)}</span>
                      <span class="text-[10px] text-brand-blue uppercase px-2 py-0.5 rounded bg-brand-blue/10 border border-brand-blue/20">${escapeHtml(r.channel || 'stable')}</span>
                      <span class="text-[10px] ${r.status === 'published' ? 'text-emerald-400 bg-emerald-500/10 border border-emerald-500/20' : 'text-secondary bg-white/5'} px-2 py-0.5 rounded">${r.status === 'published' ? 'Published' : 'Draft'}</span>
                      ${r.is_mandatory ? '<span class="text-[10px] text-rose-400 bg-rose-500/10 border border-rose-500/20 px-2 py-0.5 rounded">Mandatory</span>' : ''}
                    </div>
                    <div class="text-secondary text-[11px] truncate max-w-md mt-1">${escapeHtml(r.notes || r.checksum || 'No description')}</div>
                  </div>
                  <div class="flex items-center gap-3 shrink-0">
                    <div class="text-right">
                      <div class="text-white">${r.download_count || 0} downloads</div>
                      <div class="text-[10px] text-secondary">${new Date(r.created_at).toLocaleDateString()}</div>
                    </div>
                    <a href="/api/releases/${r.id}/download" target="_blank" class="p-1.5 rounded-lg bg-brand-blue/15 hover:bg-brand-blue/25 text-brand-blue transition-colors cursor-pointer" title="Download">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                    </a>
                    <button class="btn-app-del-release p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors cursor-pointer" data-id="${r.id}" data-version="${escapeHtml(r.version)}" title="Delete">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        `;
        document.getElementById('btn-app-open-create-release')?.addEventListener('click', () => openCreateReleaseModal(application.id));
        document.getElementById('btn-app-first-release')?.addEventListener('click', () => openCreateReleaseModal(application.id));
        container.querySelectorAll('.btn-app-del-release').forEach(btn => {
          btn.onclick = () => {
            const id = btn.getAttribute('data-id');
            const ver = btn.getAttribute('data-version');
            showConfirmDialog('Delete Release', `Delete release v${ver}?`, async () => {
              try {
                await apiFetch(`/api/releases/${id}`, { method: 'DELETE' });
                showToast(`Release v${ver} deleted`, 'success');
                loadApplicationDetails(application.id);
              } catch (e) {
                showToast(e.message, 'error');
              }
            });
          };
        });
        break;

      case 'webhooks':
        if (webhooks.length === 0) {
          container.innerHTML = `<div class="empty-state"><div class="empty-state-icon">${UI_ICONS.webhook}</div><div class="text-xs text-secondary">No webhooks registered for this application</div></div>`;
        } else {
          container.innerHTML = `
            <div class="space-y-3 font-mono text-xs">
              ${webhooks.map(w => {
                const evts = Array.isArray(w.events) ? w.events : [];
                return `
                <div class="p-3 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
                  <div class="min-w-0">
                    <div class="text-white font-bold break-all">${escapeHtml(w.url)}</div>
                    <div class="text-secondary text-[11px]">${evts.map(e => escapeHtml(e)).join(', ') || '—'}</div>
                  </div>
                  <div class="text-right shrink-0">
                    <span class="badge-status ${w.enabled ? 'badge-active' : 'badge-neutral'}">${w.enabled ? 'enabled' : 'disabled'}</span>
                    <span class="badge-status ${(w.failure_count || 0) > 0 ? 'badge-revoked' : 'badge-neutral'} ml-2">fails: ${w.failure_count || 0}</span>
                  </div>
                </div>
              `; }).join('')}
            </div>
          `;
        }
        break;

      case 'entitlements':
        container.innerHTML = `
          <div class="flex items-center justify-between mb-4">
            <div>
              <h4 class="font-bold text-white text-sm">Entitlements & Feature Flags (${entitlements.length})</h4>
              <p class="text-xs text-secondary mt-0.5">Modular feature flags in your app (Aimbot, ESP, Radar)</p>
            </div>
            <button id="btn-app-open-create-entitlement" class="btn-apple-glow px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <span>+ Create Feature Flag</span>
            </button>
          </div>
          ${entitlements.length === 0 ? `
            <div class="empty-state">
              <div class="empty-state-icon">${UI_ICONS.tag}</div>
              <div class="text-xs text-secondary mb-3">No entitlements configured for this application yet</div>
              <button id="btn-app-first-entitlement" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                + Add First Entitlement
              </button>
            </div>
          ` : `
            <div class="space-y-3 text-xs">
              ${entitlements.map(e => `
                <div class="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-4">
                  <div>
                    <div class="font-bold text-white flex items-center gap-2">
                      <span>${escapeHtml(e.name)}</span>
                      <span class="font-mono text-accent-purple text-[11px] bg-accent-purple/15 border border-accent-purple/30 px-2 py-0.5 rounded">(${escapeHtml(e.feature_key)})</span>
                      <span class="text-[10px] text-secondary font-mono px-2 py-0.5 rounded bg-white/[0.04]">${escapeHtml(e.plan_level || 'All')}</span>
                    </div>
                    <div class="text-secondary text-[11px] mt-1">${escapeHtml(e.description || 'No description')}</div>
                  </div>
                  <div class="flex items-center gap-2 shrink-0">
                    <button class="btn-app-copy-ent p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-secondary hover:text-white transition-colors cursor-pointer" data-key="${escapeHtml(e.feature_key)}" title="Copy check code">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    </button>
                    <button class="btn-app-del-ent p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors cursor-pointer" data-id="${e.id}" data-name="${escapeHtml(e.name)}" title="Delete">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                  </div>
                </div>
              `).join('')}
            </div>
          `}
        `;
        document.getElementById('btn-app-open-create-entitlement')?.addEventListener('click', () => openCreateEntitlementModal(application.id));
        document.getElementById('btn-app-first-entitlement')?.addEventListener('click', () => openCreateEntitlementModal(application.id));
        container.querySelectorAll('.btn-app-copy-ent').forEach(btn => {
          btn.onclick = () => {
            const key = btn.getAttribute('data-key');
            navigator.clipboard.writeText(`auth.HasEntitlement("${key}")`);
            showToast(`Copied auth.HasEntitlement("${key}")!`, 'success');
          };
        });
        container.querySelectorAll('.btn-app-del-ent').forEach(btn => {
          btn.onclick = () => {
            const id = btn.getAttribute('data-id');
            const name = btn.getAttribute('data-name');
            showConfirmDialog('Delete Entitlement', `Delete entitlement "${name}"?`, async () => {
              try {
                await apiFetch(`/api/entitlements/${id}`, { method: 'DELETE' });
                showToast(`Entitlement "${name}" deleted`, 'success');
                loadApplicationDetails(application.id);
              } catch (e) {
                showToast(e.message, 'error');
              }
            });
          };
        });
        break;

      case 'resellers':
        const appResellers = appData.resellers || [];
        container.innerHTML = `
          <div class="flex items-center justify-between mb-4">
            <div>
              <h4 class="font-bold text-white text-sm">App Resellers (${appResellers.length})</h4>
              <p class="text-xs text-secondary mt-0.5">Partners with a key generation quota</p>
            </div>
            <button id="btn-open-assign-reseller" class="btn-apple-glow px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
              <span>+ Assign Reseller</span>
            </button>
          </div>

          ${appResellers.length === 0 ? `
            <div class="empty-state py-8">
              <div class="empty-state-icon"><i class="bi bi-people"></i></div>
              <div class="text-xs text-secondary">No resellers assigned to this application yet</div>
              <p class="text-[11px] text-secondary/70 mt-1 max-w-sm text-center">Allocate a quota to any partner so they can generate keys.</p>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-mono">
                <thead>
                  <tr class="text-secondary border-b border-white/[0.06] pb-2 text-[11px] uppercase">
                    <th class="py-2.5">Partner (Reseller)</th>
                    <th class="py-2.5">Key Quota</th>
                    <th class="py-2.5">Plans</th>
                    <th class="py-2.5">Reset HWID</th>
                    <th class="py-2.5">Assigned</th>
                    <th class="py-2.5">Note</th>
                    <th class="py-2.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.04]">
                  ${appResellers.map(r => `
                    <tr>
                      <td class="py-3">
                        <div class="font-bold text-white">${escapeHtml(r.user_name || r.username || 'Reseller')}</div>
                        <div class="text-[10px] text-secondary font-mono">${escapeHtml(r.username || r.user_id)}</div>
                      </td>
                      <td class="py-3 font-mono">
                        <span class="text-emerald-400 font-bold">${r.keys_issued || 0}</span> <span class="text-secondary">/ ${r.key_quota || 50}</span>
                      </td>
                      <td class="py-3 text-secondary text-[11px]">
                        ${escapeHtml(r.allowed_plans || 'All Plans')}
                      </td>
                      <td class="py-3">
                        <span class="badge-status ${r.can_reset_hwid !== 0 ? 'badge-active' : 'badge-revoked'} text-[10px]">
                          ${r.can_reset_hwid !== 0 ? 'Allowed' : 'Denied'}
                        </span>
                      </td>
                      <td class="py-3 text-secondary">
                        <div>${new Date(r.assigned_at).toLocaleDateString()}</div>
                        <div class="text-[10px] text-secondary/60">By: ${escapeHtml(r.assigned_by || 'Owner')}</div>
                      </td>
                      <td class="py-3 text-white/80">${escapeHtml(r.notes || '—')}</td>
                      <td class="py-3 text-right">
                        <button class="btn-revoke-reseller px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-sans cursor-pointer" data-id="${r.id}" data-user-id="${r.user_id}" data-name="${escapeHtml(r.user_name || r.username)}">
                          Revoke
                        </button>
                      </td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          `}
        `;

        document.getElementById('btn-open-assign-reseller')?.addEventListener('click', () => {
          const selApp = document.getElementById('assign-reseller-app-id');
          if (selApp) selApp.value = appData.application.id;
          const container = document.getElementById('assign-reseller-app-select-container');
          if (container) container.classList.add('hidden');
          const assignResellerAppSubtitle = document.getElementById('assign-reseller-app-subtitle');
          if (assignResellerAppSubtitle) {
            assignResellerAppSubtitle.textContent = `Application: ${appData.application.name}`;
          }
          const modalAssignReseller = document.getElementById('modal-assign-reseller');
          modalAssignReseller?.classList.remove('hidden');
          if (modalAssignReseller) modalAssignReseller.style.display = 'flex';
        });

        container.querySelectorAll('.btn-revoke-reseller').forEach(btn => {
          btn.addEventListener('click', () => {
            const rId = btn.getAttribute('data-id');
            const uName = btn.getAttribute('data-name');
            showConfirmDialog(
              `Revoke reseller permissions for ${uName}?`,
              `User will lose access to creating and viewing licenses for "${appData.application.name}".`,
              async () => {
                try {
                  await apiFetch(`/api/v1/resellers/${rId}`, { method: 'DELETE' });
                  showToast(`Revoked reseller permissions for ${uName}`, 'success');
                  await loadAppDetail(appData.application.id);
                } catch (err) {
                  showToast(err.message, 'error');
                }
              }
            );
          });
        });
        break;

      case 'theme': {
        container.innerHTML = `
          <div class="space-y-6">
            <div class="p-6 rounded-2xl bg-gradient-to-r from-purple-500/10 via-transparent to-emerald-500/10 border border-purple-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <span class="p-1.5 rounded-lg bg-purple-500/20 text-purple-400"><i class="bi bi-palette-fill"></i></span>
                  <h3 class="font-bold text-white text-base">Ophyn UI Theme Customization</h3>
                </div>
                <p class="text-xs text-secondary mt-1 max-w-xl">
                  Customize colors, title, and logo for «${escapeHtml(application.name)}».
                </p>
              </div>
              <button id="btn-goto-full-theme-builder" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0">
                <i class="bi bi-magic"></i>
                <span>Open Full Visual Editor</span>
              </button>
            </div>
            <div id="app-theme-quick-editor" class="rounded-2xl bg-white/[0.02] border border-white/[0.08] p-5">
              <div class="text-xs text-secondary">Loading application theme...</div>
            </div>
          </div>
        `;

        document.getElementById('btn-goto-full-theme-builder')?.addEventListener('click', () => {
          switchView('protector');
          switchProtectorSubView('theme');
          setTimeout(() => {
            const sel = document.getElementById('theme-builder-app-select');
            if (sel) {
              sel.value = application.id;
              sel.dispatchEvent(new Event('change'));
            }
          }, 100);
        });

        initAppThemeQuickEditor(application.id);
        break;
      }

      case 'monetization': {
        container.innerHTML = `
          <div class="space-y-6 text-xs">
            <div class="p-6 rounded-2xl bg-gradient-to-r from-amber-500/10 via-transparent to-emerald-500/10 border border-amber-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <span class="p-1.5 rounded-lg bg-amber-500/20 text-amber-400"><i class="bi bi-cash-coin"></i></span>
                  <h3 class="font-bold text-white text-base">Monetization «Get Key» (LootLabs / Linkvertise / Work.ink)</h3>
                </div>
                <p class="text-xs text-secondary mt-1 max-w-xl">
                  Allows users to obtain a temporary key bound to their HWID.
                </p>
              </div>
              <button id="btn-save-monetization-config" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                <span>Save Settings</span>
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Карточка настроек -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-4">
                <div class="flex items-center justify-between">
                  <span class="font-bold text-white text-sm">Enable Get Key Gateway</span>
                  <label class="toggle-switch shrink-0"><input type="checkbox" id="monetize-toggle-enabled"><span class="toggle-slider"></span></label>
                </div>
                <div>
                  <label class="block text-secondary text-[11px] mb-1">Checkpoint Provider</label>
                  <select id="monetize-provider-select" class="apple-select w-full px-3 py-2 rounded-xl bg-[#141420] border border-white/10 text-white text-xs">
                    <option value="lootlabs">LootLabs (Loot-link.com)</option>
                    <option value="linkvertise">Linkvertise (Link-target.net)</option>
                    <option value="workink">Work.ink</option>
                    <option value="custom">Custom URL / Direct Link</option>
                  </select>
                </div>
                <div>
                  <label class="block text-secondary text-[11px] mb-1">Target Link / API Token</label>
                  <input type="text" id="monetize-target-url" placeholder="https://loot-link.com/s?xxxx" class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400 font-mono">
                  <p class="text-[10px] text-secondary mt-1">URL opened when user clicks "Get Key".</p>
                </div>
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-secondary text-[11px] mb-1">Key Duration (hours)</label>
                    <input type="number" id="monetize-duration-hours" min="1" max="720" value="24" class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400 font-mono font-bold">
                  </div>
                  <div>
                    <label class="block text-secondary text-[11px] mb-1">Plan</label>
                    <input type="text" id="monetize-plan-name" value="Free Checkpoint" class="w-full px-3.5 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white focus:outline-none focus:border-amber-400 font-mono">
                  </div>
                </div>
              </div>

              <!-- Карточка шлюза и интеграции -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between space-y-4">
                <div>
                  <div class="font-bold text-white text-sm mb-1">Public Key Portal URL</div>
                  <p class="text-secondary text-xs">
                    This URL is opened when clicking <b>Get Key</b>.
                  </p>
                  <div class="p-3 mt-3 rounded-xl bg-black/60 border border-white/10 font-mono text-[11px] text-amber-300 break-all" id="monetize-portal-url-display">
                    ${window.location.origin}/portal/getkey?app=${application.id}
                  </div>
                </div>
                <div class="flex items-center gap-2 pt-2">
                  <button type="button" id="btn-copy-portal-url" class="flex-1 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white font-semibold transition-colors flex items-center justify-center gap-1.5 border border-white/10 cursor-pointer">
                    <i class="bi bi-clipboard"></i>
                    <span>Copy Link</span>
                  </button>
                  <button type="button" id="btn-open-portal-url" class="px-4 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 font-semibold transition-colors flex items-center gap-1.5 border border-amber-500/30 cursor-pointer">
                    <i class="bi bi-box-arrow-up-right"></i>
                    <span>Open Portal (Test)</span>
                  </button>
                </div>
                <div class="p-3 rounded-xl bg-amber-500/5 border border-amber-500/20 text-[11px] text-amber-200/80">
                  <i class="bi bi-check2-circle text-amber-400 mr-1"></i> Key binds to HWID automatically.
                </div>
              </div>
            </div>
          </div>
        `;

        initAppMonetizationEditor(application.id);
        break;
      }

      case 'integration': {
        const ownerId = state.currentUser?.id || application.owner_id || 'usr-xxxx';
        container.innerHTML = `
          <div class="space-y-6 text-xs">
            <div class="p-5 rounded-2xl bg-brand-blue/10 border border-brand-blue/30">
              <div class="flex items-center gap-2 font-bold text-white text-sm mb-1">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="text-brand-blue"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                LarpAuth SDK Integration
              </div>
              <p class="text-secondary text-xs">
                Copy the SDK class into your project to collect HWID and verify keys.
              </p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 font-mono text-[11px]">
                <div class="p-3 rounded-xl bg-black/60 border border-white/10 flex items-center justify-between">
                  <div>
                    <span class="text-white/50 block text-[10px] uppercase font-semibold">Account ID (Owner ID)</span>
                    <span class="text-accent-security font-bold">${escapeHtml(ownerId)}</span>
                  </div>
                  <button class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(ownerId)}'); showToast('Account ID copied!', 'success')"><i class="bi bi-clipboard mr-1"></i> Copy</button>
                </div>
                <div class="p-3 rounded-xl bg-black/60 border border-white/10 flex items-center justify-between">
                  <div>
                    <span class="text-white/50 block text-[10px] uppercase font-semibold">Application ID (App ID)</span>
                    <span class="text-brand-blue font-bold">${escapeHtml(application.id)}</span>
                  </div>
                  <button class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(application.id)}'); showToast('App ID copied!', 'success')"><i class="bi bi-clipboard mr-1"></i> Copy</button>
                </div>
              </div>
            </div>

            <!-- Табы выбора языка SDK -->
            <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
              <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-4 pb-3 border-b border-white/[0.06]">
                <div>
                  <h3 class="text-sm font-bold text-white">Select Language</h3>
                  <p class="text-secondary text-[11px]">Ready-to-use license & HWID validation examples</p>
                </div>
                <div class="flex items-center gap-1.5 p-1 rounded-xl bg-black/60 border border-white/10" id="sdk-lang-switcher">
                  <button class="px-3 py-1 rounded-lg text-xs font-semibold bg-brand-blue text-white sdk-tab-btn cursor-pointer" data-lang="python">Python</button>
                  <button class="px-3 py-1 rounded-lg text-xs font-semibold text-secondary hover:text-white sdk-tab-btn cursor-pointer" data-lang="csharp">C# (.NET)</button>
                  <button class="px-3 py-1 rounded-lg text-xs font-semibold text-secondary hover:text-white sdk-tab-btn cursor-pointer" data-lang="cpp">C++</button>
                  <button class="px-3 py-1 rounded-lg text-xs font-semibold text-rose-400 hover:text-white sdk-tab-btn cursor-pointer" data-lang="roblox"><i class="bi bi-code-slash mr-1 text-rose-400"></i> Lua (Roblox)</button>
                </div>
              </div>

              <!-- Python -->
              <div id="sdk-code-python" class="sdk-code-block">
                <div class="flex justify-end mb-2">
                  <button class="btn-copy-sdk-code px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-brand-blue text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <i class="bi bi-clipboard mr-1.5"></i> Copy Python Code
                  </button>
                </div>
                <pre class="p-4 rounded-xl bg-black/60 font-mono text-[11px] text-accent-security overflow-x-auto leading-relaxed">import sys
# pip install requests cryptography
from license_sdk import UnoAuth, LicenseError, TamperingDetectedError

# === YOUR APP ===
try:
    app = UnoAuth(
        name="${escapeHtml(application.name)}",
        ownerid="${escapeHtml(ownerId)}",
        app_id="${escapeHtml(application.id)}",
        server_url="https://unoauth.su",
        verify_tls=True
    )
    app.init()
    print("[OK] Secure connection to LarpAuth established")

    key = input("Enter license key: ").strip()
    app.license(key)

    print(f"[OK] Welcome! Plan: {app.user_data.get('plan')}, Days: {app.user_data.get('daysLeft')}")
except TamperingDetectedError as e:
    print("[CRITICAL] TAMPER / MITM DETECTED:", e)
    sys.exit(1)
except LicenseError as e:
    print("[ERROR] License error:", e)
    sys.exit(1)</pre>
              </div>

              <!-- C# -->
              <div id="sdk-code-csharp" class="sdk-code-block hidden">
                <div class="flex justify-end mb-2">
                  <button class="btn-copy-sdk-code px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-brand-blue text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <i class="bi bi-clipboard mr-1.5"></i> Copy C# Code
                  </button>
                </div>
                <pre class="p-4 rounded-xl bg-black/60 font-mono text-[11px] text-accent-security overflow-x-auto leading-relaxed">using System;
using System.Net.Http;
using System.Net.Http.Json;
using System.Threading.Tasks;

class Program
{
    static async Task Main()
    {
        var client = new HttpClient();
        string appId = "${escapeHtml(application.id)}";
        string ownerId = "${escapeHtml(ownerId)}";

        Console.Write("Enter key: ");
        string key = Console.ReadLine();

        var res = await client.PostAsJsonAsync("https://unoauth.su/api/v1/license/activate", new {
            key = key.Trim(),
            hwid = Environment.MachineName,
            appId = appId,
            ownerId = ownerId
        });

        dynamic data = await res.Content.ReadFromJsonAsync&lt;dynamic&gt;();
        Console.WriteLine("[OK] Access granted!");
    }
}</pre>
              </div>

              <!-- C++ -->
              <div id="sdk-code-cpp" class="sdk-code-block hidden">
                <div class="flex justify-end mb-2">
                  <button class="btn-copy-sdk-code px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-brand-blue text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                    <i class="bi bi-clipboard mr-1.5"></i> Copy C++ Code
                  </button>
                </div>
                <pre class="p-4 rounded-xl bg-black/60 font-mono text-[11px] text-brand-blue overflow-x-auto leading-relaxed">#include &lt;windows.h&gt;
#include &lt;wininet.h&gt;
#include &lt;iostream&gt;
#include &lt;string&gt;

#pragma comment(lib, "wininet.lib")

bool CheckLicense(const std::string&amp; key) {
    std::string appId = "${escapeHtml(application.id)}";
    std::string ownerId = "${escapeHtml(ownerId)}";
    std::string json = "{\"key\":\"" + key + "\",\"hwid\":\"WIN32-PC\",\"appId\":\"" + appId + "\",\"ownerId\":\"" + ownerId + "\"}";

    HINTERNET hNet = InternetOpenA("UnoAuth", INTERNET_OPEN_TYPE_DIRECT, NULL, NULL, 0);
    HINTERNET hConn = InternetConnectA(hNet, "unoauth.su", 443, NULL, NULL, INTERNET_SERVICE_HTTP, 0, 0);
    HINTERNET hReq = HttpOpenRequestA(hConn, "POST", "/api/v1/license/activate", NULL, NULL, NULL, INTERNET_FLAG_SECURE, 0);

    std::string h = "Content-Type: application/json\\r\\n";
    HttpSendRequestA(hReq, h.c_str(), (DWORD)h.length(), (LPVOID)json.c_str(), (DWORD)json.length());

    DWORD status = 0, size = sizeof(status);
    HttpQueryInfoA(hReq, HTTP_QUERY_STATUS_CODE | HTTP_QUERY_FLAG_NUMBER, &amp;status, &amp;size, NULL);

    InternetCloseHandle(hReq); InternetCloseHandle(hConn); InternetCloseHandle(hNet);
    return status == 200;
}</pre>
              </div>

              <!-- Lua (Roblox) -->
              <div id="sdk-code-roblox" class="sdk-code-block hidden">
                <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div class="flex items-center gap-2">
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30">Roblox Luau</span>
                    <span class="text-white text-xs font-semibold">Wave, Synapse, Solara, Delta, Fluxus, KRNL</span>
                  </div>
                  <div class="flex items-center gap-2">
                    <button class="btn-copy-sdk-code px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                      <i class="bi bi-clipboard mr-1.5"></i> Copy Lua Script
                    </button>
                    <a href="/api/sdk/download?lang=lua" download="UnoAuth.lua" class="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-white border border-white/10 text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                      <i class="bi bi-download mr-1.5"></i> Download UnoAuth.lua
                    </a>
                  </div>
                </div>

                <div class="p-3 mb-3 rounded-xl bg-rose-950/20 border border-rose-500/20 text-rose-200 text-[11px] leading-relaxed">
                  <i class="bi bi-lightbulb-fill text-amber-400 mr-1.5"></i> <b>Quick start 1-line loadstring:</b><br>
                  <code class="text-rose-300 font-mono select-all">local UnoAuth = loadstring(game:HttpGet("https://unoauth.su/api/v1/roblox/sdk.lua"))()</code>
                </div>

                <pre class="p-4 rounded-xl bg-black/60 font-mono text-[11px] text-rose-300 overflow-x-auto leading-relaxed border border-white/5">--[[
    UnoAuth Roblox Script Protection &amp; License Verification
    Application: ${escapeHtml(application.name)}
    App ID: ${escapeHtml(application.id)}
]]

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")

-- Auto-detect HTTP request function
local request = (syn and syn.request)
    or (http and http.request)
    or http_request
    or request
    or (fluxus and fluxus.request)
    or (krnl and krnl.request)

local function getHwid()
    if gethwid then return gethwid() end
    if get_hwid then return get_hwid() end
    if syn and syn.get_hwid then return syn.get_hwid() end
    if fluxus and fluxus.get_hwid then return fluxus.get_hwid() end
    local ok, cid = pcall(function() return game:GetService("RbxAnalyticsService"):GetClientId() end)
    if ok and cid and #cid &gt; 0 then return cid end
    return "RBX-" .. tostring(Players.LocalPlayer and Players.LocalPlayer.UserId or 0)
end

local function authenticateUnoAuth(licenseKey)
    local localPlayer = Players.LocalPlayer
    local hwid = getHwid()
    local executorName = (identifyexecutor and identifyexecutor()) or "Unknown Executor"

    local payload = HttpService:JSONEncode({
        key = licenseKey:gsub("%s+", ""),
        hwid = hwid,
        appId = "${escapeHtml(application.id)}",
        roblox_user = localPlayer and localPlayer.Name or "Unknown",
        roblox_id = localPlayer and localPlayer.UserId or 0,
        executor = executorName
    })

    local response = request({
        Url = "https://unoauth.su/api/v1/roblox/activate",
        Method = "POST",
        Headers = { ["Content-Type"] = "application/json" },
        Body = payload
    })

    local data = HttpService:JSONDecode(response.Body)
    if data and (data.valid or data.success) then
        print("[LarpAuth] Access granted! Plan: " .. tostring(data.plan) .. " | Days: " .. tostring(data.daysLeft or 0))
        return true, data
    else
        local errMsg = (data and data.error) or "Invalid license key"
        warn("[LarpAuth] License error: " .. errMsg)
        return false, errMsg
    end
end

-- === LICENSE CHECK ON STARTUP ===
local myKey = "UNO-XXXX-XXXX-XXXX" -- Insert key or use UI prompt
local success, authData = authenticateUnoAuth(myKey)

if not success then
    -- Block execution on failure
    game.Players.LocalPlayer:Kick("UnoAuth: " .. tostring(authData))
    return
end

-- =======================================================
-- YOUR PROTECTED SCRIPT STARTS HERE
-- =======================================================
print("Welcome to " .. authData.appName .. "!")
game.StarterGui:SetCore("SendNotification", {
    Title = "${escapeHtml(application.name)}",
    Text = "Login successful! Plan: " .. authData.plan,
    Duration = 5
})
</pre>
              </div>
            </div>
          </div>
        `;

        container.querySelectorAll('.sdk-tab-btn').forEach(btn => {
          btn.onclick = () => {
            container.querySelectorAll('.sdk-tab-btn').forEach(b => {
              b.classList.remove('bg-brand-blue', 'text-white');
              b.classList.add('text-secondary');
            });
            btn.classList.add('bg-brand-blue', 'text-white');
            btn.classList.remove('text-secondary');
            const lang = btn.getAttribute('data-lang');
            container.querySelectorAll('.sdk-code-block').forEach(blk => blk.classList.add('hidden'));
            const target = container.querySelector(`#sdk-code-${lang}`);
            if (target) target.classList.remove('hidden');
          };
        });

        container.querySelectorAll('.btn-copy-sdk-code').forEach(btn => {
          btn.onclick = () => {
            const pre = btn.closest('.sdk-code-block').querySelector('pre');
            if (pre) {
              navigator.clipboard.writeText(pre.innerText);
              showToast('Code copied to clipboard!', 'success');
            }
          };
        });
        break;
      }

      case 'settings': {
        const ownerId = state.currentUser?.id || application.owner_id || 'usr-xxxx';

        container.innerHTML = `
          <div class="space-y-6 text-xs">
            <!-- Блок ключей интеграции прямо в настройках -->
            <div class="p-5 rounded-2xl bg-brand-blue/10 border border-brand-blue/30">
              <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-3">
                <div class="font-bold text-white flex items-center gap-2 text-sm">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
                  Application Integration Keys (LarpAuth SDK)
                </div>
                <button id="btn-settings-open-sdk" class="btn-apple-glow px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer">
                  <i class="bi bi-lightning-charge-fill mr-1.5 text-accent-security"></i> Open SDK Code
                </button>
              </div>
              <p class="text-secondary text-xs mb-3">Use these IDs in your client:</p>
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div class="p-3 rounded-xl bg-black/60 border border-white/10 flex items-center justify-between">
                  <div>
                    <div class="text-[10px] text-secondary uppercase font-semibold">Account ID (Owner ID)</div>
                    <div class="font-mono text-xs text-accent-security font-bold mt-0.5">${escapeHtml(ownerId)}</div>
                  </div>
                  <button class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(ownerId)}'); showToast('Account ID copied!', 'success')"><i class="bi bi-clipboard mr-1"></i> Copy</button>
                </div>
                <div class="p-3 rounded-xl bg-black/60 border border-white/10 flex items-center justify-between">
                  <div>
                    <div class="text-[10px] text-secondary uppercase font-semibold">Application ID (App ID)</div>
                    <div class="font-mono text-xs text-brand-blue font-bold mt-0.5">${escapeHtml(application.id)}</div>
                  </div>
                  <button class="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(application.id)}'); showToast('App ID copied!', 'success')"><i class="bi bi-clipboard mr-1"></i> Copy</button>
                </div>
              </div>
            </div>

            <!-- Дополнительные параметры безопасности -->
            <div class="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
              <div>
                <div class="font-bold text-white">Direct Syscall Terminate (Anti-Debug)</div>
                <div class="text-secondary text-[11px]">Auto-terminate on IDA / x64dbg attach</div>
              </div>
              <label class="toggle-switch"><input type="checkbox" checked><span class="toggle-slider"></span></label>
            </div>
            <div class="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between">
              <div>
                <div class="font-bold text-white">TPM 2.0 PCR Integrity Lock</div>
                <div class="text-secondary text-[11px]">Block launch on HWID spoof</div>
              </div>
              <label class="toggle-switch"><input type="checkbox" checked><span class="toggle-slider"></span></label>
            </div>
          </div>
        `;

        document.getElementById('btn-settings-open-sdk')?.addEventListener('click', () => {
          document.querySelectorAll('#app-detail-container .app-tab').forEach(t => t.classList.remove('active'));
          const integrationTab = document.querySelector('#app-detail-container .app-tab[data-tab="integration"]');
          if (integrationTab) integrationTab.classList.add('active');
          state.activeAppTab = 'integration';
          renderAppSubTab(appData);
        });
        break;
      }

      case 'security': {
        const isE2ee = application.e2ee_enabled !== 0;
        const isHb = application.heartbeat_enabled !== 0;
        const hbInterval = application.heartbeat_interval || 30;
        const isAntiDebug = application.anti_debug_enforce !== 0;
        const isShadowban = application.shadowban_mode === 1;
        const isSharingGuard = application.sharing_guard_enabled !== 0;
        const isAutoFreezeSharing = application.auto_freeze_sharing === 1;
        const isAntiSpoof = application.anti_spoof_enforce === 1;
        const isAntiVm = application.anti_vm === 1;

        container.innerHTML = `
          <div class="space-y-6">
            <div class="p-6 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-transparent to-blue-500/10 border border-emerald-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <span class="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-400">${UI_ICONS.shield}</span>
                  <h3 class="font-bold text-white text-base">Cryptographic Shield & Antifraud</h3>
                </div>
                <p class="text-xs text-secondary mt-1 max-w-xl">
                  Session encryption, integrity heartbeat, sharing guard, anti-spoof, and anti-VM.
                </p>
              </div>
              <button id="btn-save-security-config" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                <span>Save Settings</span>
              </button>
            </div>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
              <!-- Карточка 1: E2EE Handshake -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-start justify-between gap-4">
                <div>
                  <div class="font-bold text-white text-sm flex items-center gap-2">
                    <span>End-to-End Encryption (E2EE Handshake)</span>
                    <span class="px-2 py-0.5 rounded text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-mono">HMAC-SHA256</span>
                  </div>
                  <div class="text-xs text-secondary mt-1 leading-relaxed">
                    One-time session token per launch.
                  </div>
                </div>
                <label class="toggle-switch shrink-0"><input type="checkbox" id="sec-toggle-e2ee" ${isE2ee ? 'checked' : ''}><span class="toggle-slider"></span></label>
              </div>

              <!-- Карточка 2: Heartbeat Pulse -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between gap-3">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <div class="font-bold text-white text-sm flex items-center gap-2">
                      <span>Integrity Pulse (Heartbeat)</span>
                      <span class="px-2 py-0.5 rounded text-[10px] bg-brand-blue/10 text-brand-blue border border-brand-blue/20 font-mono">Heartbeat</span>
                    </div>
                    <div class="text-xs text-secondary mt-1 leading-relaxed">
                      Periodic background heartbeat from loader.
                    </div>
                  </div>
                  <label class="toggle-switch shrink-0"><input type="checkbox" id="sec-toggle-heartbeat" ${isHb ? 'checked' : ''}><span class="toggle-slider"></span></label>
                </div>
                <div class="pt-2 border-t border-white/[0.04] flex items-center justify-between text-xs font-mono">
                  <span class="text-secondary">Heartbeat interval:</span>
                  <div class="flex items-center gap-1.5">
                    <input type="number" id="sec-input-hb-interval" value="${hbInterval}" min="5" max="300" class="w-16 px-2 py-1 rounded-lg bg-black/50 border border-white/10 text-right text-white text-xs font-mono">
                    <span class="text-secondary">sec</span>
                  </div>
                </div>
              </div>

              <!-- Карточка 3: Anti-Debug & Hook Detect -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-start justify-between gap-4">
                <div>
                  <div class="font-bold text-white text-sm flex items-center gap-2">
                    <span>Enforce Anti-Debug Lock</span>
                    <span class="px-2 py-0.5 rounded text-[10px] bg-purple-500/10 text-purple-300 border border-purple-500/20 font-mono">Process Exit</span>
                  </div>
                  <div class="text-xs text-secondary mt-1 leading-relaxed">
                    Checks debugger flags and hardware breakpoints.
                  </div>
                </div>
                <label class="toggle-switch shrink-0"><input type="checkbox" id="sec-toggle-anti-debug" ${isAntiDebug ? 'checked' : ''}><span class="toggle-slider"></span></label>
              </div>

              <!-- Карточка 4: Shadowban Poisoning -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex items-start justify-between gap-4">
                <div>
                  <div class="font-bold text-white text-sm flex items-center gap-2">
                    <span>Shadowban Poisoning</span>
                    <span class="px-2 py-0.5 rounded text-[10px] bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">Deception</span>
                  </div>
                  <div class="text-xs text-secondary mt-1 leading-relaxed">
                    Returns dummy offsets instead of a hard ban.
                  </div>
                </div>
                <label class="toggle-switch shrink-0"><input type="checkbox" id="sec-toggle-shadowban" ${isShadowban ? 'checked' : ''}><span class="toggle-slider"></span></label>
              </div>

              <!-- Карточка 5: Impossible Travel & Sharing Guard -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between gap-3">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <div class="font-bold text-white text-sm flex items-center gap-2">
                      <span>Impossible Travel & Sharing Guard</span>
                      <span class="px-2 py-0.5 rounded text-[10px] bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-mono">Geo & Subnet</span>
                    </div>
                    <div class="text-xs text-secondary mt-1 leading-relaxed">
                      Detects key sharing across locations/subnets.
                    </div>
                  </div>
                  <label class="toggle-switch shrink-0"><input type="checkbox" id="sec-toggle-sharing-guard" ${isSharingGuard ? 'checked' : ''}><span class="toggle-slider"></span></label>
                </div>
                <div class="pt-2 border-t border-white/[0.04] flex items-center justify-between text-xs">
                  <div class="flex items-center gap-2">
                    <input type="checkbox" id="sec-toggle-auto-freeze-sharing" ${isAutoFreezeSharing ? 'checked' : ''} class="rounded border-white/20 bg-black/40 text-brand-blue focus:ring-0 cursor-pointer">
                    <label for="sec-toggle-auto-freeze-sharing" class="text-secondary cursor-pointer select-none">Auto-suspend key on detection</label>
                  </div>
                  <span class="text-[10px] font-mono text-cyan-400">GUARD ACTIVE</span>
                </div>
              </div>

              <!-- Карточка 6: HWID Anti-Spoof & VM Detection -->
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08] flex flex-col justify-between gap-3">
                <div class="flex items-start justify-between gap-4">
                  <div>
                    <div class="font-bold text-white text-sm flex items-center gap-2">
                      <span>HWID Anti-Spoofing & Entropy Lock</span>
                      <span class="px-2 py-0.5 rounded text-[10px] bg-rose-500/10 text-rose-300 border border-rose-500/20 font-mono">Shannon Entropy</span>
                    </div>
                    <div class="text-xs text-secondary mt-1 leading-relaxed">
                      Blocks dummy/spoofed HWID patterns.
                    </div>
                  </div>
                  <label class="toggle-switch shrink-0"><input type="checkbox" id="sec-toggle-anti-spoof" ${isAntiSpoof ? 'checked' : ''}><span class="toggle-slider"></span></label>
                </div>
                <div class="pt-2 border-t border-white/[0.04] flex items-center justify-between text-xs">
                  <div class="flex items-center gap-2">
                    <input type="checkbox" id="sec-toggle-anti-vm" ${isAntiVm ? 'checked' : ''} class="rounded border-white/20 bg-black/40 text-brand-blue focus:ring-0 cursor-pointer">
                    <label for="sec-toggle-anti-vm" class="text-secondary cursor-pointer select-none">Block virtual machines (VMware, VBox, QEMU)</label>
                  </div>
                  <span class="text-[10px] font-mono text-purple-400">VM SHIELD</span>
                </div>
              </div>
            </div>

            <!-- Инструкция и пример кода для разработчика -->
            <div class="p-6 rounded-2xl bg-[#09090f] border border-white/[0.08]">
              <div class="flex items-center justify-between mb-3">
                <h4 class="font-bold text-white text-sm flex items-center gap-2">
                  <span class="inline-flex items-center gap-1.5"><i class="bi bi-cpu"></i> E2EE Handshake Integration</span>
                </h4>
                <span class="text-xs text-brand-blue font-mono">API: /api/v1/security/handshake</span>
              </div>
              <div class="bg-black/70 p-4 rounded-xl border border-white/10 text-xs font-mono text-secondary overflow-x-auto leading-relaxed">
<span class="text-purple-400">// 1. Handshake on startup (C++ WinINet / libcurl)</span>
<span class="text-blue-400">auto</span> res = UnoAuth::Security::Handshake(<span class="text-emerald-400">"${escapeHtml(application.slug)}"</span>);
<span class="text-rose-400">if</span> (!res.allowedToRun) {
    MessageBoxA(NULL, res.motd.c_str(), <span class="text-emerald-400">"UnoAuth Status"</span>, MB_ICONWARNING);
    ExitProcess(0);
}

<span class="text-purple-400">// 2. Background Heartbeat thread (every ${hbInterval}s)</span>
std::thread([&]() {
    <span class="text-rose-400">while</span> (g_bRunning) {
        std::this_thread::sleep_for(std::chrono::seconds(${hbInterval}));
        UnoAuth::Security::SendHeartbeat(res.token, GetCurrentHWID());
    }
}).detach();
              </div>
            </div>
          </div>
        `;

        document.getElementById('btn-save-security-config')?.addEventListener('click', async () => {
          const btn = document.getElementById('btn-save-security-config');
          setButtonLoading(btn, true, 'Saving...');
          try {
            const res = await apiFetch(`/api/applications/${application.id}/security-config`, {
              method: 'PUT',
              body: JSON.stringify({
                e2ee_enabled: document.getElementById('sec-toggle-e2ee')?.checked ? 1 : 0,
                heartbeat_enabled: document.getElementById('sec-toggle-heartbeat')?.checked ? 1 : 0,
                heartbeat_interval: parseInt(document.getElementById('sec-input-hb-interval')?.value || '30', 10),
                anti_debug_enforce: document.getElementById('sec-toggle-anti-debug')?.checked ? 1 : 0,
                shadowban_mode: document.getElementById('sec-toggle-shadowban')?.checked ? 1 : 0,
                sharing_guard_enabled: document.getElementById('sec-toggle-sharing-guard')?.checked ? 1 : 0,
                auto_freeze_sharing: document.getElementById('sec-toggle-auto-freeze-sharing')?.checked ? 1 : 0,
                anti_spoof_enforce: document.getElementById('sec-toggle-anti-spoof')?.checked ? 1 : 0,
                anti_vm: document.getElementById('sec-toggle-anti-vm')?.checked ? 1 : 0
              })
            });
            if (res.success && res.application) {
              Object.assign(application, res.application);
              showToast('Security settings updated!', 'success');
            }
          } catch (err) {
            showToast(err.message || 'Save error', 'error');
          } finally {
            setButtonLoading(btn, false);
          }
        });
        break;
      }

      case 'radar': {
        container.innerHTML = `
          <div class="space-y-6">
            <div class="p-6 rounded-2xl bg-gradient-to-r from-blue-500/10 via-transparent to-cyan-500/10 border border-blue-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <span class="p-1.5 rounded-lg bg-brand-blue/20 text-brand-blue">${UI_ICONS.signal}</span>
                  <h3 class="font-bold text-white text-base">Live User Radar (Online)</h3>
                </div>
                <p class="text-xs text-secondary mt-1 max-w-xl">
                  Track active clients in real time. Active heartbeats are highlighted green.
                </p>
              </div>
              <button id="btn-refresh-radar" class="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
                <span>Refresh Radar</span>
              </button>
            </div>

            <!-- Верхние метрики + Визуальный радар -->
            <div class="grid grid-cols-1 lg:grid-cols-3 gap-6 items-center">
              <div class="lg:col-span-1 flex flex-col items-center justify-center p-6 rounded-2xl bg-[#09090f] border border-white/[0.08] relative overflow-hidden">
                <!-- Circular Radar SVG Animation -->
                <div class="w-44 h-44 relative flex items-center justify-center">
                  <div class="absolute inset-0 rounded-full border border-brand-blue/20"></div>
                  <div class="absolute inset-6 rounded-full border border-brand-blue/25"></div>
                  <div class="absolute inset-12 rounded-full border border-brand-blue/30"></div>
                  <div class="absolute inset-0 rounded-full radar-ping-ring bg-brand-blue/5 pointer-events-none"></div>
                  <!-- Sweeping line -->
                  <div class="absolute inset-0 radar-sweep-beam flex items-center justify-center pointer-events-none">
                    <div class="w-1/2 h-full bg-gradient-to-r from-transparent to-brand-blue/30 origin-right" style="clip-path: polygon(100% 50%, 0 0, 0 100%);"></div>
                  </div>
                  <!-- Center dot -->
                  <div class="w-3 h-3 rounded-full bg-brand-blue shadow-[0_0_12px_#2997ff] z-10"></div>
                  <!-- Ping blip -->
                  <div class="absolute top-10 right-12 w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-ping"></div>
                </div>
                <div class="mt-4 text-center">
                  <div class="text-xs text-secondary">Scan Status:</div>
                  <div class="font-mono text-xs text-emerald-400 font-bold flex items-center gap-1.5 justify-center mt-1">
                    <span class="w-2 h-2 rounded-full bg-emerald-400 inline-block animate-pulse"></span>
                    <span>ACTIVE MONITORING</span>
                  </div>
                </div>
              </div>

              <!-- Метрики онлайна -->
              <div class="lg:col-span-2 grid grid-cols-2 gap-4">
                <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
                  <div class="text-xs text-secondary">Online Now:</div>
                  <div class="text-3xl font-extrabold font-mono text-emerald-400 mt-2" id="radar-val-online">0</div>
                  <div class="text-[11px] text-secondary mt-1">Clients with active Heartbeat</div>
                </div>
                <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
                  <div class="text-xs text-secondary">Total Devices:</div>
                  <div class="text-3xl font-extrabold font-mono text-white mt-2" id="radar-val-total">0</div>
                  <div class="text-[11px] text-secondary mt-1">Bound HWIDs in DB</div>
                </div>
                <div class="col-span-2 p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
                  <div class="text-xs text-secondary mb-2">OS Distribution:</div>
                  <div id="radar-os-bars" class="space-y-2 font-mono text-xs">
                    <!-- Populated dynamically -->
                  </div>
                </div>
              </div>
            </div>

            <!-- Таблица живых сессий -->
            <div class="rounded-2xl bg-[#09090f] border border-white/[0.08] p-5 overflow-hidden">
              <div class="flex items-center justify-between mb-4">
                <h4 class="font-bold text-white text-sm">Active Clients & Sessions</h4>
                <span class="text-xs text-secondary font-mono" id="radar-sessions-count">0 sessions</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs font-mono">
                  <thead>
                    <tr class="text-secondary border-b border-white/[0.06] pb-2 text-[11px] uppercase">
                      <th class="py-2.5 px-3">Status</th>
                      <th class="py-2.5 px-3">HWID Hash</th>
                      <th class="py-2.5 px-3">OS</th>
                      <th class="py-2.5 px-3">IP Address</th>
                      <th class="py-2.5 px-3">Ping</th>
                      <th class="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody id="radar-sessions-tbody" class="divide-y divide-white/[0.04]">
                    <tr><td colspan="6" class="text-center py-6 text-secondary">Loading radar data...</td></tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        `;

        async function fetchRadarData() {
          try {
            const data = await apiFetch(`/api/applications/${application.id}/radar`);
            const onlineEl = document.getElementById('radar-val-online');
            const totalEl = document.getElementById('radar-val-total');
            const countEl = document.getElementById('radar-sessions-count');
            const osEl = document.getElementById('radar-os-bars');
            const tbody = document.getElementById('radar-sessions-tbody');

            if (onlineEl) onlineEl.textContent = data.onlineCount || 0;
            if (totalEl) totalEl.textContent = data.totalDevices || 0;
            if (countEl) countEl.textContent = `${data.sessions?.length || 0} sessions`;

            if (osEl) {
              const osEntries = Object.entries(data.osBreakdown || {});
              if (osEntries.length === 0) {
                osEl.innerHTML = '<span class="text-secondary text-[11px]">No OS data</span>';
              } else {
                osEl.innerHTML = osEntries.map(([os, count]) => {
                  const pct = Math.round((count / (data.totalDevices || 1)) * 100);
                  return `
                    <div>
                      <div class="flex justify-between text-[11px] mb-1">
                        <span class="text-white">${escapeHtml(os)}</span>
                        <span class="text-secondary">${count} (${pct}%)</span>
                      </div>
                      <div class="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                        <div class="h-full bg-brand-blue rounded-full" style="width: ${pct}%"></div>
                      </div>
                    </div>
                  `;
                }).join('');
              }
            }

            if (tbody) {
              if (!data.sessions || data.sessions.length === 0) {
                tbody.innerHTML = `<tr><td colspan="6" class="text-center py-6 text-secondary">No sessions registered for this application</td></tr>`;
              } else {
                tbody.innerHTML = data.sessions.map(s => {
                  const statusBadge = s.isOnline
                    ? `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 font-bold"><span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span> ONLINE</span>`
                    : `<span class="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] bg-white/5 text-secondary border border-white/10">OFFLINE</span>`;

                  const pingText = s.pingAgeSeconds !== null
                    ? (s.pingAgeSeconds < 60 ? `${s.pingAgeSeconds}s ago` : `${Math.round(s.pingAgeSeconds / 60)}m ago`)
                    : '—';

                  let threatBadges = '';
                  if (s.isSharingSuspicious) {
                    threatBadges += `<span class="px-1.5 py-0.5 rounded text-[9px] bg-amber-500/15 text-amber-300 border border-amber-500/30 font-semibold" title="${escapeHtml(s.sharingReason || 'Suspected key sharing')}">⚠️ SHARING</span>`;
                  }
                  if (s.isSpoofed) {
                    threatBadges += `<span class="px-1.5 py-0.5 rounded text-[9px] bg-rose-500/15 text-rose-300 border border-rose-500/30 font-semibold" title="Spoofed or dummy HWID">🚫 SPOOFED</span>`;
                  }
                  if (s.isVm) {
                    threatBadges += `<span class="px-1.5 py-0.5 rounded text-[9px] bg-purple-500/15 text-purple-300 border border-purple-500/30 font-semibold" title="Virtual machine">👾 VM</span>`;
                  }
                  if (s.riskScore && s.riskScore > 0) {
                    threatBadges += `<span class="px-1.5 py-0.5 rounded text-[9px] bg-red-500/10 text-rose-400 font-mono">Risk ${s.riskScore}%</span>`;
                  }

                  return `
                    <tr class="hover:bg-white/[0.02]">
                      <td class="py-2.5 px-3">${statusBadge}</td>
                      <td class="py-2.5 px-3">
                        <div class="text-white font-bold flex items-center gap-1.5" title="${escapeHtml(s.fullHwid)}">
                          <span>${escapeHtml(s.hwidHash)}</span>
                          ${threatBadges ? `<div class="flex items-center gap-1">${threatBadges}</div>` : ''}
                        </div>
                        <div class="text-[10px] text-secondary font-sans mt-0.5">${escapeHtml(s.customerName)} (${escapeHtml(s.licenseKey)})</div>
                      </td>
                      <td class="py-2.5 px-3 text-secondary">${escapeHtml(s.osName)}</td>
                      <td class="py-2.5 px-3 text-brand-blue">${escapeHtml(s.ipAddress)}</td>
                      <td class="py-2.5 px-3 text-secondary text-[11px]">${pingText}</td>
                      <td class="py-2.5 px-3 text-right">
                        <button class="btn-radar-kick px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/25 border border-rose-500/20 text-rose-400 text-[11px] font-semibold transition-colors cursor-pointer" data-id="${s.id}">
                          <i class="bi bi-lightning-charge-fill mr-1"></i> Kick
                        </button>
                      </td>
                    </tr>
                  `;
                }).join('');

                tbody.querySelectorAll('.btn-radar-kick').forEach(btn => {
                  btn.onclick = async () => {
                    const devId = btn.getAttribute('data-id');
                    btn.disabled = true;
                    btn.textContent = 'Kicking...';
                    try {
                      await apiFetch(`/api/applications/${application.id}/radar/kick`, {
                        method: 'POST',
                        body: JSON.stringify({ deviceId: devId })
                      });
                      showToast('Session force-terminated!', 'success');
                      fetchRadarData();
                    } catch (e) {
                      showToast(e.message || 'Disconnect error', 'error');
                      btn.disabled = false;
                      btn.textContent = '<i class="bi bi-lightning-charge-fill mr-1"></i> Kick';
                    }
                  };
                });
              }
            }
          } catch (e) {
            console.error('Radar error:', e);
          }
        }

        fetchRadarData();
        document.getElementById('btn-refresh-radar')?.addEventListener('click', fetchRadarData);
        break;
      }

      case 'crashes': {
        container.innerHTML = `
          <div class="space-y-6">
            <!-- Верхняя шапка -->
            <div class="p-6 rounded-2xl bg-gradient-to-r from-rose-500/10 via-transparent to-red-500/10 border border-rose-500/20 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <span class="p-1.5 rounded-lg bg-rose-500/20 text-rose-400"><i class="bi bi-bug-fill text-lg"></i></span>
                  <h3 class="font-bold text-white text-base">Live Crash Logs & Error Analytics</h3>
                </div>
                <p class="text-xs text-secondary mt-1 max-w-xl">
                  Automatic client crash & stacktrace collection (<code class="text-rose-300">xpcall</code>), injector names, and line numbers.
                </p>
              </div>
              <div class="flex items-center gap-2">
                <button id="btn-refresh-crashes" class="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 12a9 9 0 0 0-9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/><path d="M3 12a9 9 0 0 0 9 9 9.75 9.75 0 0 0 6.74-2.74L21 16"/><path d="M16 21h5v-5"/></svg>
                  <span>Refresh</span>
                </button>
                <button id="btn-clear-crashes" class="px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors">
                  <i class="bi bi-trash3"></i>
                  <span>Clear Logs</span>
                </button>
              </div>
            </div>

            <!-- Метрики ошибок -->
            <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
                <div class="text-xs text-secondary">Total Crashes:</div>
                <div class="text-3xl font-extrabold font-mono text-white mt-2" id="crash-val-total">0</div>
                <div class="text-[11px] text-secondary mt-1">Client crashes</div>
              </div>
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
                <div class="text-xs text-secondary">Crashes (24h):</div>
                <div class="text-3xl font-extrabold font-mono text-rose-400 mt-2" id="crash-val-24h">0</div>
                <div class="text-[11px] text-secondary mt-1">Recent incidents</div>
              </div>
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
                <div class="text-xs text-secondary mb-2">Top environments:</div>
                <div id="crash-executor-pills" class="flex flex-wrap gap-1.5">
                  <span class="text-secondary text-[11px]">No data</span>
                </div>
              </div>
            </div>

            <!-- Filterы и поиск -->
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col md:flex-row items-center justify-between gap-3">
              <div class="relative w-full md:w-80">
                <input type="text" id="crash-search-input" placeholder="Search by error, key, user..." class="w-full px-3.5 py-2 pl-9 rounded-xl bg-black/40 border border-white/10 text-white text-xs font-mono placeholder:text-secondary focus:outline-none focus:border-brand-blue">
                <svg class="absolute left-3 top-2.5 text-secondary pointer-events-none" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              </div>
              <div class="flex items-center gap-3 w-full md:w-auto">
                <select id="crash-executor-filter" class="px-3 py-2 rounded-xl bg-black/40 border border-white/10 text-white text-xs font-mono focus:outline-none focus:border-brand-blue">
                  <option value="all">All environments</option>
                </select>
                <span class="text-xs font-mono text-secondary shrink-0" id="crash-logs-count">0 logs</span>
              </div>
            </div>

            <!-- Список краш-логов -->
            <div class="rounded-2xl bg-[#09090f] border border-white/[0.08] p-5 overflow-hidden">
              <div id="crashes-list-container" class="space-y-3">
                <div class="text-center py-8 text-secondary text-xs">Loading crash logs...</div>
              </div>
            </div>
          </div>
        `;

        let currentSearch = '';
        let currentExecutor = 'all';

        async function fetchCrashLogs() {
          try {
            const params = new URLSearchParams();
            if (currentSearch) params.set('search', currentSearch);
            if (currentExecutor && currentExecutor !== 'all') params.set('executor', currentExecutor);
            params.set('limit', '50');

            const data = await apiFetch(`/api/applications/${application.id}/crashes?${params.toString()}`);
            const totalEl = document.getElementById('crash-val-total');
            const count24El = document.getElementById('crash-val-24h');
            const pillsEl = document.getElementById('crash-executor-pills');
            const listEl = document.getElementById('crashes-list-container');
            const countEl = document.getElementById('crash-logs-count');
            const filterEl = document.getElementById('crash-executor-filter');

            if (totalEl) totalEl.textContent = data.totalCount || 0;
            if (count24El) count24El.textContent = data.count24h || 0;
            if (countEl) countEl.textContent = `${data.crashes?.length || 0} shown`;

            if (filterEl && (!filterEl.options || filterEl.options.length <= 1)) {
              (data.executorStats || []).forEach(st => {
                if (st.executor) {
                  const opt = document.createElement('option');
                  opt.value = st.executor;
                  opt.textContent = `${st.executor} (${st.count})`;
                  filterEl.appendChild(opt);
                }
              });
            }

            if (pillsEl) {
              if (!data.executorStats || data.executorStats.length === 0) {
                pillsEl.innerHTML = '<span class="text-secondary text-[11px]">No incidents</span>';
              } else {
                pillsEl.innerHTML = data.executorStats.map(st => `
                  <span class="px-2 py-0.5 rounded-lg bg-rose-500/10 border border-rose-500/20 text-rose-300 text-[10px] font-mono">
                    ${escapeHtml(st.executor)}: <b>${st.count}</b>
                  </span>
                `).join('');
              }
            }

            if (listEl) {
              if (!data.crashes || data.crashes.length === 0) {
                listEl.innerHTML = `
                  <div class="text-center py-12 text-secondary space-y-2">
                    <div class="w-12 h-12 mx-auto rounded-full bg-emerald-500/10 text-emerald-400 flex items-center justify-center text-xl">
                      <i class="bi bi-check2-circle"></i>
                    </div>
                    <div class="text-white font-bold text-sm">No crashes found</div>
                    <div class="text-xs">All clients running cleanly.</div>
                  </div>
                `;
              } else {
                listEl.innerHTML = data.crashes.map(c => {
                  const dateStr = c.created_at ? new Date(c.created_at).toLocaleString() : '—';
                  const stackHtml = c.stack_trace
                    ? `<details class="mt-2 text-xs">
                         <summary class="cursor-pointer text-brand-blue hover:underline font-mono text-[11px] select-none">
                           Show Callstack
                         </summary>
                         <pre class="mt-2 p-3 rounded-xl bg-black/80 border border-white/10 text-rose-300 font-mono text-[11px] overflow-x-auto leading-relaxed whitespace-pre-wrap">${escapeHtml(c.stack_trace)}</pre>
                       </details>`
                    : '';

                  return `
                    <div class="p-4 rounded-xl bg-white/[0.02] border border-white/[0.06] hover:border-white/10 transition-colors">
                      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.04] pb-2.5 mb-2.5">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="px-2 py-0.5 rounded text-[10px] bg-rose-500/15 text-rose-400 border border-rose-500/20 font-bold font-mono">
                            ${escapeHtml(c.executor || 'Generic')}
                          </span>
                          <span class="text-xs font-mono text-secondary">
                            ${dateStr}
                          </span>
                          ${c.place_id ? `<span class="px-1.5 py-0.5 rounded text-[10px] bg-white/5 text-secondary font-mono">Place: ${escapeHtml(c.place_id)}</span>` : ''}
                          ${c.line_number ? `<span class="px-1.5 py-0.5 rounded text-[10px] bg-white/5 text-amber-300 font-mono">Line: ${escapeHtml(c.line_number)}</span>` : ''}
                        </div>
                        <div class="text-[11px] font-mono text-secondary flex items-center gap-2">
                          ${c.license_key ? `<span class="text-white font-semibold">Key: ${escapeHtml(c.license_key.slice(0, 10))}...</span>` : ''}
                          ${c.user_identifier ? `<span class="text-cyan-300">ID: ${escapeHtml(c.user_identifier)}</span>` : ''}
                          <span class="text-secondary">${escapeHtml(c.ip_address || '127.0.0.1')}</span>
                        </div>
                      </div>
                      <div class="text-sm font-mono text-rose-300 font-bold leading-snug">
                        ${escapeHtml(c.error_message)}
                      </div>
                      ${stackHtml}
                    </div>
                  `;
                }).join('');
              }
            }
          } catch (e) {
            console.error('Crashes error:', e);
            const listEl = document.getElementById('crashes-list-container');
            if (listEl) {
              listEl.innerHTML = `<div class="text-center py-6 text-rose-400 text-xs font-mono">Error loading logs: ${escapeHtml(e.message)}</div>`;
            }
          }
        }

        fetchCrashLogs();

        document.getElementById('btn-refresh-crashes')?.addEventListener('click', fetchCrashLogs);

        document.getElementById('crash-search-input')?.addEventListener('input', (e) => {
          currentSearch = e.target.value;
          fetchCrashLogs();
        });

        document.getElementById('crash-executor-filter')?.addEventListener('change', (e) => {
          currentExecutor = e.target.value;
          fetchCrashLogs();
        });

        document.getElementById('btn-clear-crashes')?.addEventListener('click', async () => {
          if (!confirm('Are you sure you want to delete all crash logs for this application?')) return;
          try {
            await apiFetch(`/api/applications/${application.id}/crashes`, { method: 'DELETE' });
            showToast('Crash logs cleared!', 'success');
            fetchCrashLogs();
          } catch (e) {
            showToast(e.message || 'Error clearing logs', 'error');
          }
        });
        break;
      }

      case 'status': {
        const curStatus = application.service_status || 'undetected';
        const isKillswitch = Boolean(application.killswitch_active);
        const curMotd = application.motd || '';

        container.innerHTML = `
          <div class="space-y-6">
            <!-- Экстренный Killswitch баннер -->
            <div class="p-6 rounded-2xl ${isKillswitch ? 'bg-gradient-to-r from-rose-950/80 via-red-900/40 to-black border-2 border-rose-500 shadow-[0_0_35px_rgba(244,63,94,0.4)]' : 'bg-gradient-to-r from-red-500/10 via-transparent to-amber-500/10 border border-rose-500/20'} flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div class="flex items-center gap-2">
                  <span class="p-1.5 rounded-lg bg-rose-500/20 text-rose-400 font-bold text-lg"><i class="bi bi-shield-slash-fill"></i></span>
                  <div>
                    <h3 class="font-bold text-white text-base">Emergency Application Killswitch</h3>
                    <div class="text-xs text-rose-400 font-mono mt-0.5">
                      ${isKillswitch ? '<i class="bi bi-exclamation-triangle-fill text-accent-crimson mr-1"></i> KILLSWITCH ACTIVE — ALL CLIENTS BLOCKED' : 'Status: ready for emergency shutdown'}
                    </div>
                  </div>
                </div>
                <p class="text-xs text-secondary mt-2 max-w-xl">
                  Immediately disconnects all active clients and blocks new launches.
                </p>
              </div>

              ${isKillswitch ? `
                <button id="btn-restore-killswitch" class="px-4 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all shadow-lg shadow-emerald-500/25 shrink-0">
                  <span class="inline-flex items-center gap-1.5"><i class="bi bi-check-lg text-emerald-400"></i> Restore Normal Operation</span>
                </button>
              ` : `
                <button id="btn-trigger-killswitch" class="killswitch-active-btn px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition-all shrink-0">
                  <span class="inline-flex items-center gap-1.5"><i class="bi bi-exclamation-octagon-fill text-rose-400"></i> ACTIVATE KILLSWITCH</span>
                </button>
              `}
            </div>

            <!-- Селектор статуса софта -->
            <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08]">
              <div class="flex items-center justify-between mb-4">
                <div>
                  <h4 class="font-bold text-white text-sm">Current Product Status</h4>
                  <p class="text-xs text-secondary mt-0.5">Broadcast to all client loaders before launch</p>
                </div>
                <button id="btn-save-status-config" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer">
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
                  <span>Save Status & MOTD</span>
                </button>
              </div>

              <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
                <label class="status-option-card p-3.5 rounded-xl border cursor-pointer transition-all ${curStatus === 'undetected' ? 'bg-emerald-500/10 border-emerald-500 text-white shadow-glow-sm' : 'bg-white/[0.02] border-white/10 text-secondary hover:border-white/20'}">
                  <input type="radio" name="app-service-status" value="undetected" ${curStatus === 'undetected' ? 'checked' : ''} class="hidden">
                  <div class="font-bold text-emerald-400 text-xs flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-emerald-400 inline-block"></span>
                    <span>Undetected</span>
                  </div>
                  <div class="text-[11px] text-secondary mt-1">Normal</div>
                </label>

                <label class="status-option-card p-3.5 rounded-xl border cursor-pointer transition-all ${curStatus === 'use_at_risk' ? 'bg-amber-500/10 border-amber-500 text-white shadow-glow-sm' : 'bg-white/[0.02] border-white/10 text-secondary hover:border-white/20'}">
                  <input type="radio" name="app-service-status" value="use_at_risk" ${curStatus === 'use_at_risk' ? 'checked' : ''} class="hidden">
                  <div class="font-bold text-amber-400 text-xs flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-amber-400 inline-block"></span>
                    <span>Use At Own Risk</span>
                  </div>
                  <div class="text-[11px] text-secondary mt-1">Detection risk</div>
                </label>

                <label class="status-option-card p-3.5 rounded-xl border cursor-pointer transition-all ${curStatus === 'updating' ? 'bg-blue-500/10 border-brand-blue text-white shadow-glow-sm' : 'bg-white/[0.02] border-white/10 text-secondary hover:border-white/20'}">
                  <input type="radio" name="app-service-status" value="updating" ${curStatus === 'updating' ? 'checked' : ''} class="hidden">
                  <div class="font-bold text-brand-blue text-xs flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-brand-blue inline-block"></span>
                    <span>Updating</span>
                  </div>
                  <div class="text-[11px] text-secondary mt-1">Game update</div>
                </label>

                <label class="status-option-card p-3.5 rounded-xl border cursor-pointer transition-all ${curStatus === 'frozen' ? 'bg-rose-500/10 border-rose-500 text-white shadow-glow-sm' : 'bg-white/[0.02] border-white/10 text-secondary hover:border-white/20'}">
                  <input type="radio" name="app-service-status" value="frozen" ${curStatus === 'frozen' ? 'checked' : ''} class="hidden">
                  <div class="font-bold text-rose-400 text-xs flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-rose-400 inline-block"></span>
                    <span>Frozen</span>
                  </div>
                  <div class="text-[11px] text-secondary mt-1">Launch disabled</div>
                </label>
              </div>

              <!-- MOTD (Message of the Day) -->
              <div>
                <label class="block text-xs font-semibold text-white mb-1.5">Loader Announcement (MOTD):</label>
                <textarea id="input-app-motd" rows="3" placeholder="e.g. Game patch released. Client updating." class="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-blue placeholder:text-secondary/50 font-sans">${escapeHtml(curMotd)}</textarea>
                <div class="text-[11px] text-secondary mt-1.5">
                  Clients fetch this via <span class="font-mono text-brand-blue">/api/v1/app-status/${escapeHtml(application.slug)}</span>
                </div>
              </div>
            </div>
          </div>
        `;

        // Radio card styles
        container.querySelectorAll('input[name="app-service-status"]').forEach(radio => {
          radio.addEventListener('change', () => {
            container.querySelectorAll('.status-option-card').forEach(c => {
              c.classList.remove('bg-emerald-500/10', 'border-emerald-500', 'bg-amber-500/10', 'border-amber-500', 'bg-blue-500/10', 'border-brand-blue', 'bg-rose-500/10', 'border-rose-500', 'shadow-glow-sm');
              c.classList.add('bg-white/[0.02]', 'border-white/10');
            });
            const card = radio.closest('.status-option-card');
            const val = radio.value;
            const borderColors = {
              undetected: 'bg-emerald-500/10 border-emerald-500',
              use_at_risk: 'bg-amber-500/10 border-amber-500',
              updating: 'bg-blue-500/10 border-brand-blue',
              frozen: 'bg-rose-500/10 border-rose-500'
            };
            if (card) {
              card.classList.remove('bg-white/[0.02]', 'border-white/10');
              card.classList.add(...(borderColors[val] || 'bg-brand-blue/10 border-brand-blue').split(' '), 'shadow-glow-sm');
            }
          });
        });

        // Save status & MOTD
        document.getElementById('btn-save-status-config')?.addEventListener('click', async () => {
          const btn = document.getElementById('btn-save-status-config');
          setButtonLoading(btn, true, 'Saving...');
          const selectedRadio = container.querySelector('input[name="app-service-status"]:checked');
          const statusVal = selectedRadio ? selectedRadio.value : curStatus;
          const motdVal = document.getElementById('input-app-motd')?.value || '';

          try {
            const res = await apiFetch(`/api/applications/${application.id}/status-config`, {
              method: 'PUT',
              body: JSON.stringify({ service_status: statusVal, motd: motdVal })
            });
            if (res.success && res.application) {
              Object.assign(application, res.application);
              showToast('Status and MOTD saved!', 'success');
            }
          } catch (e) {
            showToast(e.message || 'Save error', 'error');
          } finally {
            setButtonLoading(btn, false);
          }
        });

        // Trigger Killswitch
        document.getElementById('btn-trigger-killswitch')?.addEventListener('click', () => {
          showConfirmDialog(
            'ACTIVATE KILLSWITCH',
            `Are you sure you want to emergency-disable "${application.name}"? All active sessions will be terminated!`,
            async () => {
              try {
                const res = await apiFetch(`/api/applications/${application.id}/killswitch`, { method: 'POST' });
                if (res.success && res.application) {
                  Object.assign(application, res.application);
                  showToast('Emergency Killswitch activated!', 'error');
                  renderAppSubTab(appData);
                }
              } catch (e) {
                showToast(e.message || 'Activation error', 'error');
              }
            }
          );
        });

        // Restore Killswitch
        document.getElementById('btn-restore-killswitch')?.addEventListener('click', async () => {
          try {
            const res = await apiFetch(`/api/applications/${application.id}/killswitch/restore`, { method: 'POST' });
            if (res.success && res.application) {
              Object.assign(application, res.application);
              showToast('Application restored to normal operation!', 'success');
              renderAppSubTab(appData);
            }
          } catch (e) {
            showToast(e.message || 'Restore error', 'error');
          }
        });

        break;
      }

      default:
        break;
    }
  }

  async function loadLicensesView() {
    const tableBody = document.getElementById('licenses-table-body');
    const paginationContainer = document.getElementById('licenses-pagination');
    if (!tableBody) return;

    tableBody.innerHTML = `
      <tr>
        <td colspan="9" class="p-4">
          <div class="skeleton skeleton-text w-full mb-3"></div>
          <div class="skeleton skeleton-text w-full mb-3"></div>
          <div class="skeleton skeleton-text w-full"></div>
        </td>
      </tr>
    `;

    const { page, limit } = state.licensesPagination;
    const { search, status, plan, appId } = state.licensesFilters;

    const queryParams = new URLSearchParams({
      page,
      limit,
      search,
      status,
      plan,
      appId
    });

    try {
      const res = await apiFetch(`/api/licenses?${queryParams.toString()}`);
      const licenses = res.data || [];
      state.licensesPagination = res.pagination;

      if (licenses.length === 0) {
        tableBody.innerHTML = `
          <tr>
            <td colspan="9">
              <div class="empty-state my-6">
                <div class="empty-state-icon">${UI_ICONS.key}</div>
                <h3 class="text-sm font-bold text-white mb-1">No licenses found</h3>
                <p class="text-xs text-secondary mb-4">No licenses match your filters.</p>
                <button class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold" onclick="document.getElementById('btn-open-create-lic-modal').click()">
                  + Generate Key
                </button>
              </div>
            </td>
          </tr>
        `;
        if (paginationContainer) paginationContainer.innerHTML = '';
        return;
      }

      tableBody.innerHTML = licenses.map(lic => {
        const isActive = lic.status === 'active';
        const isRevoked = lic.status === 'revoked';
        const statusBadge = isActive
          ? `<span class="badge-status badge-active">● Active</span>`
          : isRevoked
          ? `<span class="badge-status badge-revoked">● Revoked</span>`
          : `<span class="badge-status badge-expired">● Expired</span>`;

        const expiresDate = lic.expires_at ? new Date(lic.expires_at).toLocaleDateString() : 'Lifetime';
        const createdDate = lic.created_at ? new Date(lic.created_at).toLocaleDateString() : '—';
        const lastActivation = lic.last_activated_at ? new Date(lic.last_activated_at).toLocaleDateString() : 'Pending';
        const lastSeen = lic.last_seen_at ? new Date(lic.last_seen_at).toLocaleTimeString() : '—';

        return `
          <tr class="hover:bg-white/[0.02] transition-colors">
            <td class="py-3 px-3">
              <div class="flex items-center gap-2">
                <span class="font-bold text-white tracking-wide">${lic.key}</span>
                <button class="btn-copy-key text-secondary hover:text-white flex items-center justify-center" data-key="${lic.key}" title="Copy Key">
                  ${UI_ICONS.copy}
                </button>
              </div>
              <div class="text-[10px] text-secondary mt-0.5 truncate max-w-[160px]">${escapeHtml(lic.customer_name || lic.notes || '')}</div>
              ${lic.account_username ? `
                <div class="text-[10px] text-white/70 font-mono mt-0.5 flex items-center gap-1.5 flex-wrap">
                  <span>User: <span class="text-white font-semibold">${escapeHtml(lic.account_username)}</span></span>
                  ${lic.account_password ? `
                    <span class="text-secondary">• Pass:</span>
                    <span class="pass-mask text-amber-300" data-pass="${escapeHtml(lic.account_password)}" data-shown="0">••••••••</span>
                    <button type="button" class="btn-toggle-pass text-secondary hover:text-white cursor-pointer" title="Show/Hide password"><i class="bi bi-eye"></i></button>
                    <button type="button" class="btn-copy-key text-secondary hover:text-white cursor-pointer" data-key="${escapeHtml(lic.account_password)}" title="Copy password">${UI_ICONS.copy}</button>
                  ` : (lic.account_id ? `<span class="text-secondary/60">• Pass: (set new)</span>` : '')}
                  ${lic.account_id ? `<button type="button" class="btn-set-loader-pass text-[10px] text-brand-blue hover:underline cursor-pointer" data-acc-id="${escapeHtml(lic.account_id)}" data-user="${escapeHtml(lic.account_username)}">Set</button>` : ''}
                </div>
              ` : ''}
              ${lic.hwid ? `<div class="text-[9px] text-white/40 font-mono truncate max-w-[160px]" title="${escapeHtml(lic.hwid)}">HWID: ${escapeHtml(lic.hwid.slice(0, 14))}…</div>` : ''}
            </td>
            <td class="py-3 px-3">${statusBadge}</td>
            <td class="py-3 px-3 text-secondary">${lic.plan}</td>
            <td class="py-3 px-3 text-secondary">${createdDate}</td>
            <td class="py-3 px-3 text-secondary">${expiresDate}</td>
            <td class="py-3 px-3 text-brand-blue font-bold">${lic.devices_count || 0} / ${lic.max_devices || 3}</td>
            <td class="py-3 px-3 text-secondary text-[11px]">${lastActivation}</td>
            <td class="py-3 px-3 text-secondary text-[11px]">${lastSeen}</td>
            <td class="py-3 px-3 text-right">
              <div class="inline-flex items-center gap-1.5 flex-wrap justify-end">
                <button class="btn-extend-lic text-[11px] px-2 py-1 rounded bg-white/[0.05] hover:bg-white/10 text-secondary hover:text-white" data-id="${lic.id}" data-key="${lic.key}" title="Extend">
                  Extend
                </button>
                <button class="btn-reset-device text-[11px] px-2 py-1 rounded bg-white/[0.05] hover:bg-white/10 text-secondary hover:text-white" data-id="${lic.id}" data-key="${lic.key}" title="Reset HWID">
                  Reset HWID
                </button>
                ${lic.hwid_ban_id
                  ? `<button class="btn-unban-lic-hwid text-[11px] px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25" data-ban-id="${lic.hwid_ban_id}" data-hwid="${escapeHtml(lic.hwid || '')}" title="Unban bound HWID">Unban HWID</button>`
                  : `<button class="btn-ban-lic-hwid text-[11px] px-2 py-1 rounded ${lic.hwid ? 'bg-amber-500/15 text-amber-300 hover:bg-amber-500/25' : 'opacity-30 cursor-not-allowed bg-white/[0.04] text-secondary'}" data-hwid="${escapeHtml(lic.hwid || '')}" data-key="${lic.key}" ${lic.hwid ? '' : 'disabled'} title="${lic.hwid ? 'Ban bound HWID' : 'No HWID bound'}">Ban HWID</button>`}
                <button class="btn-revoke-lic text-[11px] px-2 py-1 rounded ${isRevoked ? 'opacity-30 cursor-not-allowed' : 'bg-accent-crimson/15 text-accent-crimson hover:bg-accent-crimson/25'}" data-id="${lic.id}" data-key="${lic.key}" ${isRevoked ? 'disabled' : ''} title="Revoke license">
                  Revoke
                </button>
                <button class="btn-audit-lic text-[11px] px-2 py-1 rounded bg-white/[0.05] hover:bg-white/10 text-brand-blue" data-id="${lic.id}" data-key="${lic.key}" title="Audit history">
                  Audit
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      bindLicensesTableEvents();
      renderLicensesPagination(state.licensesPagination);

    } catch (err) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="9" class="p-4 text-center text-xs text-accent-crimson">
            Failed to load licenses (${err.message}).
          </td>
        </tr>
      `;
    }
  }

  function bindLicensesTableEvents() {

    document.querySelectorAll('.btn-copy-key').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = btn.getAttribute('data-key');
        navigator.clipboard.writeText(key).then(() => {
          btn.innerHTML = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>';
          showToast(`Copied to clipboard`);
          setTimeout(() => btn.innerHTML = UI_ICONS.copy, 1500);
        });
      });
    });

    document.querySelectorAll('.btn-toggle-pass').forEach(btn => {
      btn.addEventListener('click', () => {
        const mask = btn.parentElement?.querySelector('.pass-mask');
        if (!mask) return;
        const shown = mask.getAttribute('data-shown') === '1';
        mask.textContent = shown ? '••••••••' : (mask.getAttribute('data-pass') || '');
        mask.setAttribute('data-shown', shown ? '0' : '1');
        btn.innerHTML = shown ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
      });
    });

    document.querySelectorAll('.btn-set-loader-pass').forEach(btn => {
      btn.addEventListener('click', async () => {
        const accId = btn.getAttribute('data-acc-id');
        const uname = btn.getAttribute('data-user');
        const pw = prompt(`Set new password for loader user "${uname}" (min 4 chars):`);
        if (!pw) return;
        try {
          await apiFetch(`/api/admin/loader-accounts/${accId}/password`, {
            method: 'POST',
            body: JSON.stringify({ password: pw })
          });
          showToast(`Password updated for ${uname}`, 'success');
          loadLicensesView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    });

    document.querySelectorAll('.btn-revoke-lic').forEach(btn => {
      btn.addEventListener('click', () => {
        const licId = btn.getAttribute('data-id');
        const key = btn.getAttribute('data-key');
        showConfirmDialog(
          `Revoke license ${key}?`,
          `Revoke license "${key}"? All bound devices will immediately lose access.`,
          async () => {
            await apiFetch(`/api/licenses/${licId}/revoke`, { method: 'POST' });
            showToast(`License ${key} revoked`, 'error');
            loadLicensesView();
          }
        );
      });
    });

    document.querySelectorAll('.btn-reset-device').forEach(btn => {
      btn.addEventListener('click', () => {
        const licId = btn.getAttribute('data-id');
        const key = btn.getAttribute('data-key');
        showConfirmDialog(
          `Reset HWID for ${key}?`,
          `Reset all hardware bindings for "${key}"? The user can bind a new device.`,
          async () => {
            const res = await apiFetch(`/api/licenses/${licId}/reset-device`, { method: 'POST' });
            showToast(`HWID reset for ${key} (unbound: ${res.removedCount})`, 'info');
            loadLicensesView();
          }
        );
      });
    });

    document.querySelectorAll('.btn-unban-lic-hwid').forEach(btn => {
      btn.addEventListener('click', () => {
        const banId = btn.getAttribute('data-ban-id');
        const hwid = btn.getAttribute('data-hwid');
        if (!banId) return;
        showConfirmDialog(
          `Unban HWID?`,
          `Remove "${hwid}" from the hardware blacklist?`,
          async () => {
            await apiFetch(`/api/blacklist/${banId}`, { method: 'DELETE' });
            showToast(`HWID ${hwid.slice(0, 12)}... unbanned`, 'success');
            loadLicensesView();
          }
        );
      });
    });

    document.querySelectorAll('.btn-ban-lic-hwid').forEach(btn => {
      btn.addEventListener('click', () => {
        const hwid = btn.getAttribute('data-hwid');
        const key = btn.getAttribute('data-key');
        if (!hwid) return;
        showConfirmDialog(
          `Ban HWID for ${key}?`,
          `Blacklist hardware ID "${hwid}"? All future activations and logins from this PC will be blocked.`,
          async () => {
            await apiFetch('/api/blacklist', {
              method: 'POST',
              body: JSON.stringify({ type: 'hwid', value: hwid, reason: `Banned from license ${key}` })
            });
            showToast(`HWID ${hwid.slice(0, 12)}... blacklisted`, 'error');
            loadLicensesView();
          }
        );
      });
    });

    document.querySelectorAll('.btn-extend-lic').forEach(btn => {
      btn.addEventListener('click', () => {
        state.extendTargetLicId = btn.getAttribute('data-id');
        if (extendLicKeyTitle) extendLicKeyTitle.textContent = btn.getAttribute('data-key');
        modalExtendLic?.classList.remove('hidden');
      });
    });

    document.querySelectorAll('.btn-audit-lic').forEach(btn => {
      btn.addEventListener('click', async () => {
        const licId = btn.getAttribute('data-id');
        const key = btn.getAttribute('data-key');
        if (auditModalKey) auditModalKey.textContent = key;
        modalAuditLic?.classList.remove('hidden');
        if (auditModalTimeline) auditModalTimeline.innerHTML = `<div class="text-xs text-secondary py-4 text-center">Loading history...</div>`;

        try {
          const licData = await apiFetch(`/api/licenses/${licId}`);
          const audit = licData.auditHistory || [];
          if (audit.length === 0) {
            auditModalTimeline.innerHTML = `<div class="empty-state my-4"><div class="text-xs text-secondary">No audit events for this license yet</div></div>`;
          } else {
            auditModalTimeline.innerHTML = `
              <div class="audit-timeline">
                ${audit.map(item => `
                  <div class="audit-item">
                    <div class="audit-dot"></div>
                    <div class="flex items-center justify-between text-[11px] font-mono mb-1">
                      <span class="text-brand-blue font-bold">${item.action}</span>
                      <span class="text-secondary">${new Date(item.timestamp).toLocaleString()}</span>
                    </div>
                    <div class="text-xs text-white leading-relaxed">${item.details}</div>
                    <div class="text-[10px] text-secondary mt-0.5">Actor: ${item.actor} • IP: ${item.ip}</div>
                  </div>
                `).join('')}
              </div>
            `;
          }
        } catch (e) {
          auditModalTimeline.innerHTML = `<div class="text-xs text-accent-crimson py-4 text-center">Error loading audit</div>`;
        }
      });
    });
  }

  function renderLicensesPagination({ page, totalPages, total, limit }) {
    const container = document.getElementById('licenses-pagination');
    if (!container) return;

    container.innerHTML = `
      <div class="text-secondary">
        Total: <span class="text-white font-mono font-bold">${total}</span> licenses (Page ${page} of ${totalPages})
      </div>
      <div class="flex items-center gap-2">
        <button class="pagination-btn" id="btn-lic-prev" ${page <= 1 ? 'disabled' : ''}>
          ← Back
        </button>
        <span class="font-mono text-xs px-2 text-white">${page} / ${totalPages}</span>
        <button class="pagination-btn" id="btn-lic-next" ${page >= totalPages ? 'disabled' : ''}>
          Next →
        </button>
      </div>
    `;

    document.getElementById('btn-lic-prev')?.addEventListener('click', () => {
      if (state.licensesPagination.page > 1) {
        state.licensesPagination.page -= 1;
        loadLicensesView();
      }
    });

    document.getElementById('btn-lic-next')?.addEventListener('click', () => {
      if (state.licensesPagination.page < state.licensesPagination.totalPages) {
        state.licensesPagination.page += 1;
        loadLicensesView();
      }
    });
  }

  let searchDebounce = null;
  const searchInput = document.getElementById('lic-search-input');
  searchInput?.addEventListener('input', (e) => {
    clearTimeout(searchDebounce);
    searchDebounce = setTimeout(() => {
      state.licensesFilters.search = e.target.value.trim();
      state.licensesPagination.page = 1;
      loadLicensesView();
    }, 250);
  });

  document.getElementById('lic-filter-status')?.addEventListener('change', (e) => {
    state.licensesFilters.status = e.target.value;
    state.licensesPagination.page = 1;
    loadLicensesView();
  });

  document.getElementById('lic-filter-plan')?.addEventListener('change', (e) => {
    state.licensesFilters.plan = e.target.value;
    state.licensesPagination.page = 1;
    loadLicensesView();
  });

  document.getElementById('lic-filter-app')?.addEventListener('change', (e) => {
    state.licensesFilters.appId = e.target.value;
    state.licensesPagination.page = 1;
    loadLicensesView();
  });

  function updateAppsSelectorDropdown() {
    const filterApp = document.getElementById('lic-filter-app');
    const createLicApp = document.getElementById('create-lic-app');

    if (filterApp) {
      filterApp.innerHTML = `
        <option value="all">All Applications</option>
        ${state.applications.map(a => `<option value="${a.id}">${a.name}</option>`).join('')}
      `;
    }

    if (createLicApp) {
      createLicApp.innerHTML = state.applications.map(a => `
        <option value="${a.id}">${a.name} (${a.platform})</option>
      `).join('');
    }

    const protectorAppSelect = document.getElementById('protector-app-select');
    if (protectorAppSelect) {
      const cur = protectorAppSelect.value;
      if (state.applications.length === 0) {
        protectorAppSelect.innerHTML = '<option value="">No applications (create your first)</option>';
      } else {
        protectorAppSelect.innerHTML = state.applications.map(a => `
          <option value="${a.id}" data-name="${encodeURIComponent(a.name)}">${a.name} (${a.id})</option>
        `).join('');
        if (cur && Array.from(protectorAppSelect.options).some(o => o.value === cur)) {
          protectorAppSelect.value = cur;
        } else if (state.activeAppId && Array.from(protectorAppSelect.options).some(o => o.value === state.activeAppId)) {
          protectorAppSelect.value = state.activeAppId;
        }
      }
    }

    const shopAppSelect = document.getElementById('shop-app-select');
    if (shopAppSelect) {
      const cur = shopAppSelect.value;
      if (state.applications.length === 0) {
        shopAppSelect.innerHTML = '<option value="">No applications</option>';
      } else {
        shopAppSelect.innerHTML = state.applications.map(a => `
          <option value="${a.id}">${a.name} (${a.id})</option>
        `).join('');
        if (cur && Array.from(shopAppSelect.options).some(o => o.value === cur)) {
          shopAppSelect.value = cur;
        } else if (state.activeAppId && Array.from(shopAppSelect.options).some(o => o.value === state.activeAppId)) {
          shopAppSelect.value = state.activeAppId;
        }
      }
    }

    const badgeApps = document.getElementById('badge-apps-count');
    if (badgeApps) badgeApps.textContent = state.applications.length;
  }

  const handleOpenCreateLic = () => {
    const user = state.currentUser || (() => {
      try { return JSON.parse(localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user') || '{}'); } catch(e) { return {}; }
    })();
    const limits = getPlanLimits(user?.plan, user?.role);
    const totalLics = state.licensesPagination?.total || (state.licenses ? state.licenses.length : 0);
    if (totalLics >= limits.maxLicenses) {
      showToast(`License limit reached (${totalLics}/${limits.maxLicenses}) on plan «${user?.plan || 'No Subscription'}».`, 'warning');
      return;
    }
    modalCreateLicense?.classList.remove('hidden');
  };
  btnOpenCreateLic?.addEventListener('click', handleOpenCreateLic);
  btnQuickNewLic?.addEventListener('click', handleOpenCreateLic);
  btnCloseCreateLic?.addEventListener('click', () => modalCreateLicense?.classList.add('hidden'));

  formCreateLicense?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const app_id = document.getElementById('create-lic-app').value;
    const plan = document.getElementById('create-lic-plan')?.value || 'Developer Pro';
    const durationDays = document.getElementById('create-lic-duration').value;
    const customer_name = document.getElementById('create-lic-customer').value || 'New Customer';
    const prefix = (document.getElementById('create-lic-prefix')?.value || '').trim();
    const max_devices = document.getElementById('create-lic-max-devices').value || 3;

    try {
      const newLic = await apiFetch('/api/licenses', {
        method: 'POST',
        body: JSON.stringify({
          app_id,
          plan,
          durationDays,
          customer_name,
          prefix,
          max_devices
        })
      });

      modalCreateLicense?.classList.add('hidden');
      formCreateLicense.reset();
      showToast(`Key ${newLic.key} generated and saved`);
      loadLicensesView();
      loadDashboardStats();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  btnCloseExtendLic?.addEventListener('click', () => modalExtendLic?.classList.add('hidden'));
  formExtendLic?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.extendTargetLicId) return;

    const days = document.getElementById('extend-days-select').value;
    try {
      await apiFetch(`/api/licenses/${state.extendTargetLicId}/extend`, {
        method: 'POST',
        body: JSON.stringify({ days })
      });

      modalExtendLic?.classList.add('hidden');
      showToast(`License extended by ${days} days`);
      state.extendTargetLicId = null;
      loadLicensesView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  btnCloseAuditModal?.addEventListener('click', () => modalAuditLic?.classList.add('hidden'));

  btnCreateAppModal?.addEventListener('click', () => {
    const user = state.currentUser || (() => {
      try { return JSON.parse(localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user') || '{}'); } catch(e) { return {}; }
    })();
    const limits = getPlanLimits(user?.plan, user?.role);
    if (state.applications.length >= limits.maxApplications) {
      showToast(`Application limit reached (${state.applications.length}/${limits.maxApplications}) on plan «${user?.plan || 'No Subscription'}».`, 'warning');
      return;
    }
    modalCreateApp?.classList.remove('hidden');
  });
  btnCloseCreateApp?.addEventListener('click', () => modalCreateApp?.classList.add('hidden'));

  formCreateApp?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('app-name-input').value;
    const platform = document.getElementById('app-platform-input').value;
    const version = document.getElementById('app-version-input').value;
    const description = document.getElementById('app-desc-input').value;

    try {
      const newApp = await apiFetch('/api/applications', {
        method: 'POST',
        body: JSON.stringify({ name, platform, version, description })
      });

      modalCreateApp?.classList.add('hidden');
      formCreateApp.reset();
      showToast(`Application "${newApp.name}" registered`);
      state.activeAppId = newApp.id;
      loadApplicationsView();
      loadDashboardStats();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });


  const formRenameApp = document.getElementById('form-rename-app');
  formRenameApp?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const appId = document.getElementById('rename-app-id').value;
    const name = document.getElementById('rename-app-name-input').value.trim();
    try {
      await apiFetch(`/api/applications/${appId}/rename`, {
        method: 'PUT',
        body: JSON.stringify({ name })
      });
      closeDialog('modal-rename-app');
      showToast(`Application renamed to "${name}"`, 'success');
      await loadApplicationsView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const formEditDescApp = document.getElementById('form-edit-desc-app');
  formEditDescApp?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const appId = document.getElementById('edit-desc-app-id').value;
    const description = document.getElementById('edit-desc-input').value.trim();
    try {
      await apiFetch(`/api/applications/${appId}/description`, {
        method: 'PUT',
        body: JSON.stringify({ description })
      });
      closeDialog('modal-edit-desc-app');
      showToast('Application description updated', 'success');
      await loadApplicationsView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  async function ensureApplicationsLoaded() {
    if (!state.applications || state.applications.length === 0) {
      try {
        const res = await apiFetch('/api/applications');
        state.applications = res.data || [];
      } catch (_) {}
    }
    return state.applications || [];
  }

  async function openCreateReleaseModal(defaultAppId = null) {
    const apps = await ensureApplicationsLoaded();
    const select = document.getElementById('create-rel-app');
    const targetApp = defaultAppId || state.activeAppId;
    if (select) {
      if (apps.length === 0) {
        select.innerHTML = '<option value="" disabled selected>Register an application first</option>';
      } else {
        select.innerHTML = apps.map(a => `<option value="${a.id}" ${targetApp === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
      }
    }
    const modal = document.getElementById('modal-create-release');
    if (modal) {
      modal.classList.remove('hidden');
      modal.style.display = 'flex';
    }
  }

  function closeCreateReleaseModal() {
    const modal = document.getElementById('modal-create-release');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }
  }

  async function openCreateEntitlementModal(defaultAppId = null) {
    const apps = await ensureApplicationsLoaded();
    const select = document.getElementById('create-ent-app');
    const targetApp = defaultAppId || state.activeAppId;
    if (select) {
      if (apps.length === 0) {
        select.innerHTML = '<option value="" disabled selected>Register an application first</option>';
      } else {
        select.innerHTML = apps.map(a => `<option value="${a.id}" ${targetApp === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
      }
    }
    const modal = document.getElementById('modal-create-entitlement');
    if (modal) {
      modal.classList.remove('hidden');
      modal.style.display = 'flex';
    }
  }

  function closeCreateEntitlementModal() {
    const modal = document.getElementById('modal-create-entitlement');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }
  }

  let generatedBulkLicenses = [];

  async function openBulkLicensesModal(defaultAppId = null) {
    const user = state.currentUser || (() => {
      try { return JSON.parse(localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user') || '{}'); } catch(e) { return {}; }
    })();
    const limits = getPlanLimits(user?.plan, user?.role);
    const totalLics = state.licensesPagination?.total || (state.licenses ? state.licenses.length : 0);
    if (totalLics >= limits.maxLicenses) {
      showToast(`License limit reached (${totalLics}/${limits.maxLicenses}) on plan «${user?.plan || 'No Subscription'}».`, 'warning');
      return;
    }

    const apps = await ensureApplicationsLoaded();
    const select = document.getElementById('bulk-lic-app');
    const targetApp = defaultAppId || state.activeAppId;
    if (select) {
      if (apps.length === 0) {
        select.innerHTML = '<option value="" disabled selected>Register an application first</option>';
      } else {
        select.innerHTML = apps.map(a => `<option value="${a.id}" ${targetApp === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
      }
    }

    const entContainer = document.getElementById('bulk-lic-entitlements-container');
    if (entContainer) {
      entContainer.innerHTML = '<span class="text-secondary text-[11px]">Loading entitlements...</span>';
      try {
        const res = await apiFetch('/api/entitlements');
        const entitlements = res.data || [];
        if (entitlements.length === 0) {
          entContainer.innerHTML = '<span class="text-secondary text-[11px]">No entitlements created yet. "Entitlements"</span>';
        } else {
          entContainer.innerHTML = entitlements.map(e => `
            <label class="flex items-center gap-2 p-1.5 rounded-lg hover:bg-white/[0.04] cursor-pointer select-none">
              <input type="checkbox" name="bulk-entitlements" value="${e.id}" class="rounded bg-black/40 border-white/20 text-brand-blue focus:ring-0">
              <span class="font-mono text-white text-[11px] font-bold text-accent-security">${escapeHtml(e.feature_key)}</span>
              <span class="text-secondary text-[11px] truncate">(${escapeHtml(e.name)})</span>
            </label>
          `).join('');
        }
      } catch (_) {
        entContainer.innerHTML = '<span class="text-secondary text-[11px]">Entitlements unavailable on current plan</span>';
      }
    }

    const bulkPlanSelect = document.getElementById('bulk-lic-plan');
    const bulkPrefixInput = document.getElementById('bulk-lic-prefix');
    if (bulkPlanSelect && bulkPrefixInput) {
      const p = (bulkPlanSelect.value || '').toLowerCase();
      const isFree = p.includes('starter') || p.includes('free');
      bulkPrefixInput.value = isFree ? 'UNO-' : '';

      bulkPlanSelect.onchange = () => {
        const curPlan = (bulkPlanSelect.value || '').toLowerCase();
        const curIsFree = curPlan.includes('starter') || curPlan.includes('free');
        if (curIsFree) {
          if (!bulkPrefixInput.value || bulkPrefixInput.value === '') {
            bulkPrefixInput.value = 'UNO-';
          }
        } else {
          if (bulkPrefixInput.value === 'UNO-') {
            bulkPrefixInput.value = '';
          }
        }
      };
    }

    const modal = document.getElementById('modal-bulk-licenses');
    if (modal) {
      modal.classList.remove('hidden');
      modal.style.display = 'flex';
    }
  }

  function closeBulkLicensesModal() {
    const modal = document.getElementById('modal-bulk-licenses');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }
  }

  function closeBulkResultModal() {
    const modal = document.getElementById('modal-bulk-result');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }
  }

  // --- Release Modal Listeners ---
  document.getElementById('btn-open-create-release')?.addEventListener('click', () => openCreateReleaseModal());
  document.getElementById('btn-close-create-release')?.addEventListener('click', closeCreateReleaseModal);
  document.getElementById('btn-refresh-releases')?.addEventListener('click', () => loadReleasesView(activeReleasesChannel));

  document.querySelectorAll('.release-channel-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const channel = btn.getAttribute('data-channel') || 'all';
      loadReleasesView(channel);
    });
  });

  document.getElementById('btn-gen-rel-checksum')?.addEventListener('click', () => {
    const array = new Uint8Array(32);
    (window.crypto || window.msCrypto).getRandomValues(array);
    const hex = Array.from(array).map(b => b.toString(16).padStart(2, '0')).join('');
    const input = document.getElementById('create-rel-checksum');
    if (input) input.value = hex;
    showToast('Generated valid SHA-256 hash', 'info');
  });

  const formCreateRelease = document.getElementById('form-create-release');
  formCreateRelease?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const app_id = document.getElementById('create-rel-app').value;
    const version = document.getElementById('create-rel-version').value.trim();
    const channel = document.getElementById('create-rel-channel').value;
    const download_url = document.getElementById('create-rel-url').value.trim() || null;
    const file_size = document.getElementById('create-rel-size').value.trim() || null;
    const status = document.getElementById('create-rel-status').value;
    const checksum = document.getElementById('create-rel-checksum').value.trim() || null;
    const is_mandatory = document.getElementById('create-rel-mandatory').checked ? 1 : 0;
    const notes = document.getElementById('create-rel-notes').value.trim() || '';

    if (!app_id) {
      showToast('Please select or create an application', 'warning');
      return;
    }

    try {
      await apiFetch('/api/releases', {
        method: 'POST',
        body: JSON.stringify({
          app_id,
          version,
          channel,
          download_url,
          file_size,
          status,
          checksum,
          is_mandatory,
          notes
        })
      });
      closeCreateReleaseModal();
      formCreateRelease.reset();
      showToast(`Release v${version} (${channel}) published!`, 'success');
      loadReleasesView(activeReleasesChannel);
      if (state.activeAppId === app_id) {
        loadApplicationDetails(app_id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // --- Entitlement Modal Listeners ---
  document.getElementById('btn-open-create-entitlement')?.addEventListener('click', () => openCreateEntitlementModal());
  document.getElementById('btn-close-create-ent')?.addEventListener('click', closeCreateEntitlementModal);
  document.getElementById('btn-refresh-entitlements')?.addEventListener('click', () => loadEntitlementsView());

  const formCreateEntitlement = document.getElementById('form-create-entitlement');
  formCreateEntitlement?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const app_id = document.getElementById('create-ent-app').value;
    const feature_key = document.getElementById('create-ent-key').value.trim();
    const name = document.getElementById('create-ent-name').value.trim();
    const description = document.getElementById('create-ent-desc').value.trim() || null;
    const plan_level = document.getElementById('create-ent-plan').value;

    if (!app_id) {
      showToast('Please select or create an application', 'warning');
      return;
    }

    try {
      await apiFetch('/api/entitlements', {
        method: 'POST',
        body: JSON.stringify({
          app_id,
          feature_key,
          name,
          description,
          plan_level
        })
      });
      closeCreateEntitlementModal();
      formCreateEntitlement.reset();
      showToast(`Entitlement "${name}" created!`, 'success');
      loadEntitlementsView();
      if (state.activeAppId === app_id) {
        loadApplicationDetails(app_id);
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  // --- Bulk Licenses Modal Listeners ---
  document.getElementById('btn-open-bulk-lic-modal')?.addEventListener('click', openBulkLicensesModal);

  const formBulkLicenses = document.getElementById('form-bulk-licenses');
  formBulkLicenses?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const submitBtn = document.getElementById('btn-submit-bulk-licenses');
    const origBtnHtml = submitBtn ? submitBtn.innerHTML : '';
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full mr-2"></span> Generating...';
    }

    const app_id = document.getElementById('bulk-lic-app').value;
    const count = parseInt(document.getElementById('bulk-lic-count').value, 10) || 10;
    const prefixVal = document.getElementById('bulk-lic-prefix').value.trim();
    const prefix = prefixVal || null;
    const plan = document.getElementById('bulk-lic-plan').value;
    const durationDays = parseInt(document.getElementById('bulk-lic-duration').value, 10) || 30;
    const max_devices = parseInt(document.getElementById('bulk-lic-max-devices').value, 10) || 1;
    const notes = document.getElementById('bulk-lic-notes').value.trim() || 'Batch Generation';

    const selectedEntitlements = Array.from(
      document.querySelectorAll('#bulk-lic-entitlements-container input[type="checkbox"]:checked')
    ).map(cb => cb.value);

    try {
      const res = await apiFetch('/api/licenses/bulk', {
        method: 'POST',
        body: JSON.stringify({
          app_id,
          count,
          prefix,
          plan,
          durationDays,
          max_devices,
          notes,
          entitlements: selectedEntitlements
        })
      });

      generatedBulkLicenses = res.licenses || [];
      closeBulkLicensesModal();
      formBulkLicenses.reset();

      // Populate & open result modal
      const summaryEl = document.getElementById('bulk-result-summary');
      const textarea = document.getElementById('bulk-result-keys-text');
      if (summaryEl) {
        summaryEl.textContent = `Created ${generatedBulkLicenses.length} licenses (${plan}, ${durationDays}d)`;
      }
      if (textarea) {
        textarea.value = generatedBulkLicenses.map(l => l.key).join('\n');
      }

      const resModal = document.getElementById('modal-bulk-result');
      if (resModal) {
        resModal.classList.remove('hidden');
        resModal.style.display = 'flex';
      }
      showToast(`Generated ${generatedBulkLicenses.length} keys!`, 'success');
      loadLicensesView();
      loadDashboardStats();
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = origBtnHtml;
      }
    }
  });

  // --- Bulk Result Modal Listeners ---
  document.getElementById('btn-close-bulk-lic')?.addEventListener('click', closeBulkLicensesModal);
  document.getElementById('btn-close-bulk-result')?.addEventListener('click', closeBulkResultModal);

  document.getElementById('btn-copy-bulk-keys')?.addEventListener('click', () => {
    const text = document.getElementById('bulk-result-keys-text')?.value;
    if (text) {
      navigator.clipboard.writeText(text);
      showToast('All keys copied to clipboard!', 'success');
    }
  });

  document.getElementById('btn-download-bulk-txt')?.addEventListener('click', () => {
    const text = document.getElementById('bulk-result-keys-text')?.value;
    if (!text) return;
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unoauth-keys-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Key list saved to .TXT', 'success');
  });

  document.getElementById('btn-download-bulk-csv')?.addEventListener('click', () => {
    if (!generatedBulkLicenses || generatedBulkLicenses.length === 0) {
      const text = document.getElementById('bulk-result-keys-text')?.value;
      if (!text) return;
      generatedBulkLicenses = text.split('\n').filter(Boolean).map(k => ({ key: k }));
    }
    const rows = [
      ['Key', 'Plan', 'DurationDays', 'MaxDevices', 'CreatedAt']
    ];
    for (const lic of generatedBulkLicenses) {
      rows.push([
        lic.key || '',
        lic.plan || '',
        lic.duration_days || lic.durationDays || '',
        lic.max_devices || 1,
        lic.created_at || new Date().toISOString()
      ]);
    }
    const csvContent = rows.map(r => r.map(f => `"${String(f).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `unoauth-keys-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Data exported to .CSV', 'success');
  });

  // Global handler for all dialog close buttons
  document.querySelectorAll('[data-dialog-close]').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-dialog-close');
      const modal = document.getElementById(targetId);
      if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      }
    });
  });

  // Modal backdrop click close
  ['modal-create-release', 'modal-create-entitlement', 'modal-bulk-licenses', 'modal-bulk-result'].forEach(id => {
    const modal = document.getElementById(id);
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) {
          modal.classList.add('hidden');
          modal.style.display = 'none';
        }
      });
    }
  });

  async function loadCustomersView() {
    const container = document.getElementById('customers-content');
    if (!container) return;
    try {
      const res = await apiFetch('/api/customers');
      const customers = res.data || [];
      if (customers.length === 0) {
        container.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="bi bi-people"></i></div><div class="text-xs text-secondary">No customers yet</div></div>`;
        return;
      }
      container.innerHTML = `
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs font-mono">
            <thead>
              <tr class="border-b border-white/10 text-secondary uppercase pb-2">
                <th class="py-2.5 px-2">Customer</th>
                <th class="py-2.5 px-2">License Key</th>
                <th class="py-2.5 px-2">HWID / IP</th>
                <th class="py-2.5 px-2">Plan / Status</th>
                <th class="py-2.5 px-2">Registered</th>
                <th class="py-2.5 px-2 text-right">Dev Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/[0.04]">
              ${customers.map(c => {
                const isRevoked = c.license_status === 'revoked';
                const statusCls = isRevoked ? 'badge-revoked' : (c.license_status === 'expired' ? 'badge-expired' : 'badge-active');
                return `
                <tr>
                  <td class="py-3 px-2">
                    <div class="flex items-center gap-2.5">
                      ${c.discord_avatar ? `<img src="${escapeHtml(c.discord_avatar)}" alt="" class="w-8 h-8 rounded-full border border-white/10 object-cover flex-shrink-0">` : `<div class="w-8 h-8 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-[11px] font-bold text-secondary flex-shrink-0">${escapeHtml((c.name || '?')[0].toUpperCase())}</div>`}
                      <div>
                        <div class="font-bold text-white">${escapeHtml(c.name || '—')}</div>
                        ${c.discord_username || c.discord_id
                          ? `<div class="text-[10px] text-indigo-300 font-mono">${escapeHtml(c.discord_username || 'Discord')}${c.discord_id ? ` • ${escapeHtml(c.discord_id)}` : ''}</div>`
                          : `<div class="text-[10px] text-secondary">${escapeHtml(c.company || 'LarpClient')}</div>`}
                        ${c.password ? `
                          <div class="text-[10px] text-white/70 font-mono mt-0.5 flex items-center gap-1.5">
                            <span class="text-secondary">Pass:</span>
                            <span class="pass-mask text-amber-300" data-pass="${escapeHtml(c.password)}" data-shown="0">••••••••</span>
                            <button type="button" class="btn-toggle-pass text-secondary hover:text-white cursor-pointer" title="Show/Hide password"><i class="bi bi-eye"></i></button>
                            <button type="button" class="btn-cust-copy text-secondary hover:text-white cursor-pointer" data-copy="${escapeHtml(c.password)}" title="Copy password">${UI_ICONS.copy}</button>
                          </div>
                        ` : ''}
                      </div>
                    </div>
                  </td>
                  <td class="py-3 px-2">
                    <div class="flex items-center gap-1.5">
                      <span class="text-white/90">${escapeHtml(c.username || '—')}</span>
                      ${c.username ? `<button class="btn-cust-copy text-secondary hover:text-white" data-copy="${escapeHtml(c.username)}" title="Copy key">${UI_ICONS.copy}</button>` : ''}
                    </div>
                  </td>
                  <td class="py-3 px-2">
                    <div class="flex items-center gap-1.5">
                      <span class="text-secondary truncate max-w-[130px]" title="${escapeHtml(c.hwid || '')}">${c.hwid ? escapeHtml(c.hwid.slice(0, 14)) + '…' : 'Unbound'}</span>
                      ${c.hwid ? `<button class="btn-cust-copy text-secondary hover:text-white" data-copy="${escapeHtml(c.hwid)}" title="Copy HWID">${UI_ICONS.copy}</button>` : ''}
                    </div>
                    ${c.last_ip ? `<div class="text-[10px] text-white/40">IP: ${escapeHtml(c.last_ip)}</div>` : ''}
                  </td>
                  <td class="py-3 px-2">
                    <span class="badge-status ${statusCls}">${escapeHtml(c.plan || 'Standard')}</span>
                    ${c.expires_at ? `<div class="text-[10px] text-secondary mt-0.5">Exp: ${new Date(c.expires_at).toLocaleDateString()}</div>` : ''}
                  </td>
                  <td class="py-3 px-2 text-secondary">
                    <div>${new Date(c.created_at).toLocaleDateString()}</div>
                    ${c.last_login_at ? `<div class="text-[10px] text-white/40">Seen: ${new Date(c.last_login_at).toLocaleDateString()}</div>` : ''}
                  </td>
                  <td class="py-3 px-2 text-right">
                    <div class="inline-flex items-center gap-1.5 flex-wrap justify-end">
                      ${c.license_id ? `
                        <button class="btn-cust-extend text-[11px] px-2 py-1 rounded bg-white/[0.05] hover:bg-white/10 text-secondary hover:text-white" data-id="${c.license_id}" data-key="${escapeHtml(c.username || '')}" title="Extend license">+30d</button>
                        <button class="btn-cust-reset-hwid text-[11px] px-2 py-1 rounded bg-white/[0.05] hover:bg-white/10 text-secondary hover:text-white" data-id="${c.license_id}" data-key="${escapeHtml(c.username || '')}" title="Reset HWID">Reset HWID</button>
                      ` : ''}
                      ${c.hwid ? (c.hwid_ban_id
                        ? `<button class="btn-cust-unban-hwid text-[11px] px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25" data-ban-id="${c.hwid_ban_id}" data-name="${escapeHtml(c.name || '')}" title="Unban HWID">Unban HWID</button>`
                        : `<button class="btn-cust-ban-hwid text-[11px] px-2 py-1 rounded bg-amber-500/15 text-amber-300 hover:bg-amber-500/25" data-hwid="${escapeHtml(c.hwid)}" data-name="${escapeHtml(c.name || '')}" title="Ban HWID">Ban HWID</button>`) : ''}
                      ${c.license_id ? `<button class="btn-cust-revoke text-[11px] px-2 py-1 rounded ${isRevoked ? 'opacity-30 cursor-not-allowed' : 'bg-accent-crimson/15 text-accent-crimson hover:bg-accent-crimson/25'}" data-id="${c.license_id}" data-key="${escapeHtml(c.username || '')}" ${isRevoked ? 'disabled' : ''} title="Revoke license">Revoke</button>` : ''}
                      ${c.name ? (c.user_ban_id
                        ? `<button class="btn-cust-unban-user text-[11px] px-2 py-1 rounded bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25" data-ban-id="${c.user_ban_id}" data-user="${escapeHtml(c.name)}" title="Unban username">Unban User</button>`
                        : `<button class="btn-cust-ban-user text-[11px] px-2 py-1 rounded bg-rose-500/15 text-rose-300 hover:bg-rose-500/25" data-user="${escapeHtml(c.name)}" title="Ban username">Ban User</button>`) : ''}
                    </div>
                  </td>
                </tr>
              `;
              }).join('')}
            </tbody>
          </table>
        </div>
      `;

      container.querySelectorAll('.btn-cust-copy').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-copy');
          navigator.clipboard.writeText(val).then(() => showToast(`Copied ${val.slice(0, 16)}`, 'info'));
        });
      });

      container.querySelectorAll('.btn-toggle-pass').forEach(btn => {
        btn.addEventListener('click', () => {
          const mask = btn.parentElement?.querySelector('.pass-mask');
          if (!mask) return;
          const shown = mask.getAttribute('data-shown') === '1';
          mask.textContent = shown ? '••••••••' : (mask.getAttribute('data-pass') || '');
          mask.setAttribute('data-shown', shown ? '0' : '1');
          btn.innerHTML = shown ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
        });
      });

      container.querySelectorAll('.btn-cust-extend').forEach(btn => {
        btn.addEventListener('click', () => {
          state.extendTargetLicId = btn.getAttribute('data-id');
          if (extendLicKeyTitle) extendLicKeyTitle.textContent = btn.getAttribute('data-key');
          modalExtendLic?.classList.remove('hidden');
        });
      });

      container.querySelectorAll('.btn-cust-reset-hwid').forEach(btn => {
        btn.addEventListener('click', () => {
          const licId = btn.getAttribute('data-id');
          const key = btn.getAttribute('data-key');
          showConfirmDialog(`Reset HWID for ${key}?`, `Unbind hardware ID for "${key}"?`, async () => {
            const r = await apiFetch(`/api/licenses/${licId}/reset-device`, { method: 'POST' });
            showToast(`HWID reset (unbound: ${r.removedCount})`, 'info');
            loadCustomersView();
          });
        });
      });

      container.querySelectorAll('.btn-cust-unban-hwid').forEach(btn => {
        btn.addEventListener('click', () => {
          const banId = btn.getAttribute('data-ban-id');
          const name = btn.getAttribute('data-name');
          showConfirmDialog(`Unban HWID for ${name}?`, `Remove this HWID from the blacklist?`, async () => {
            await apiFetch(`/api/blacklist/${banId}`, { method: 'DELETE' });
            showToast(`HWID unbanned`, 'success');
            loadCustomersView();
          });
        });
      });

      container.querySelectorAll('.btn-cust-ban-hwid').forEach(btn => {
        btn.addEventListener('click', () => {
          const hwid = btn.getAttribute('data-hwid');
          const name = btn.getAttribute('data-name');
          showConfirmDialog(`Ban HWID for ${name}?`, `Blacklist HWID "${hwid}"?`, async () => {
            await apiFetch('/api/blacklist', {
              method: 'POST',
              body: JSON.stringify({ type: 'hwid', value: hwid, reason: `Banned customer ${name}` })
            });
            showToast(`HWID blacklisted`, 'error');
            loadCustomersView();
          });
        });
      });

      container.querySelectorAll('.btn-cust-revoke').forEach(btn => {
        btn.addEventListener('click', () => {
          const licId = btn.getAttribute('data-id');
          const key = btn.getAttribute('data-key');
          showConfirmDialog(`Revoke ${key}?`, `Revoke license "${key}"?`, async () => {
            await apiFetch(`/api/licenses/${licId}/revoke`, { method: 'POST' });
            showToast(`License ${key} revoked`, 'error');
            loadCustomersView();
          });
        });
      });

      container.querySelectorAll('.btn-cust-unban-user').forEach(btn => {
        btn.addEventListener('click', () => {
          const banId = btn.getAttribute('data-ban-id');
          const uname = btn.getAttribute('data-user');
          showConfirmDialog(`Unban user ${uname}?`, `Remove "${uname}" from the blacklist?`, async () => {
            await apiFetch(`/api/blacklist/${banId}`, { method: 'DELETE' });
            showToast(`User ${uname} unbanned`, 'success');
            loadCustomersView();
          });
        });
      });

      container.querySelectorAll('.btn-cust-ban-user').forEach(btn => {
        btn.addEventListener('click', () => {
          const uname = btn.getAttribute('data-user');
          showConfirmDialog(`Ban user ${uname}?`, `Add username "${uname}" to the blacklist?`, async () => {
            await apiFetch('/api/blacklist', {
              method: 'POST',
              body: JSON.stringify({ type: 'user', value: uname, reason: `Banned from Customers` })
            });
            showToast(`User ${uname} banned`, 'error');
            loadCustomersView();
          });
        });
      });
    } catch (e) {
      container.innerHTML = `<div class="text-accent-crimson text-xs">Error loading customers</div>`;
    }
  }

  async function loadDevicesView() {
    const container = document.getElementById('devices-content');
    if (!container) return;
    try {
      const res = await apiFetch('/api/devices');
      const devices = res.data || [];
      if (devices.length === 0) {
        container.innerHTML = `<div class="empty-state"><div class="empty-state-icon"><i class="bi bi-laptop"></i></div><div class="text-xs text-secondary">No devices online</div></div>`;
        return;
      }
      container.innerHTML = `
        <div class="overflow-x-auto">
          <table class="w-full text-left text-xs font-mono">
            <thead>
              <tr class="border-b border-white/10 text-secondary uppercase pb-2">
                <th class="py-2.5">HWID Hash</th>
                <th class="py-2.5">Operating System</th>
                <th class="py-2.5">IP Address</th>
                <th class="py-2.5">Status</th>
                <th class="py-2.5">Last Activity</th>
                <th class="py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-white/[0.04]">
              ${devices.map(d => `
                <tr>
                  <td class="py-3 font-bold text-brand-blue">${d.hwid_hash}</td>
                  <td class="py-3 text-white/80">${d.os_name}</td>
                  <td class="py-3 text-secondary">${d.ip_address}</td>
                  <td class="py-3"><span class="badge-status ${d.status === 'active' ? 'badge-active' : 'badge-revoked'}">${d.status}</span></td>
                  <td class="py-3 text-secondary">${new Date(d.last_seen_at).toLocaleString()}</td>
                  <td class="py-3 text-right">
                    ${d.status === 'banned' ? `
                      <span class="badge-status badge-revoked text-[10px]">BANNED</span>
                    ` : `
                      <button class="btn-device-ban-hwid px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-sans" data-hwid="${d.hwid_hash}">
                        Ban HWID
                      </button>
                    `}
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
      container.querySelectorAll('.btn-device-ban-hwid').forEach(btn => {
        btn.addEventListener('click', () => {
          const hwid = btn.getAttribute('data-hwid');
          openAddBanModal('hwid', hwid);
        });
      });
    } catch (e) {
      container.innerHTML = `<div class="text-accent-crimson text-xs">Error loading devices</div>`;
    }
  }

  // ============================================================================
  // AUTO-SELL STORE & TELEGRAM/DISCORD BOTS MANAGER
  // ============================================================================

  const shopState = {
    initialized: false,
    shop: null,
    products: []
  };

  function generateStandaloneBotScript(shop) {
    const origin = window.location.origin || 'https://unoauth.su';
    const botToken = shop.telegram_bot_token || 'YOUR_TELEGRAM_BOT_TOKEN';
    const appId = shop.app_id || 'YOUR_APP_ID';
    const shopName = shop.name || 'My Store';
    const currency = shop.currency || 'RUB';
    const products = shop.products || [];

    return `/**
 * UnoAuth Turnkey Telegram Sales Bot
 * Store: ${shopName} (App ID: ${appId})
 * Requirements: Node.js 18+ (zero dependencies, uses native fetch)
 * Run: node bot.js
 */

const BOT_TOKEN = process.env.TELEGRAM_BOT_TOKEN || "${botToken}";
const SERVER_URL = "${origin}";
const APP_ID = "${appId}";
const CURRENCY = "${currency}";

const PRODUCTS = ${JSON.stringify(products, null, 2)};

async function callTelegram(method, body = {}) {
  const res = await fetch(\`https://api.telegram.org/bot\${BOT_TOKEN}/\${method}\`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body)
  });
  return res.json();
}

let offset = 0;

async function poll() {
  try {
    const data = await callTelegram("getUpdates", { offset, timeout: 25 });
    if (data.ok && Array.isArray(data.result)) {
      for (const update of data.result) {
        offset = update.update_id + 1;
        await handleUpdate(update);
      }
    }
  } catch (err) {
    console.error("[Bot Poll Error]:", err.message);
  }
  setTimeout(poll, 1000);
}

async function handleUpdate(update) {
  if (update.message && update.message.text) {
    const chatId = update.message.chat.id;
    const text = update.message.text.trim();

    if (text === "/start") {
      const keyboard = PRODUCTS.map(p => ([{
        text: \`\${p.name} — \${p.price} \${CURRENCY}\`,
        callback_data: \`buy_\${p.id}\`
      }]));

      await callTelegram("sendMessage", {
        chat_id: chatId,
        text: \`**Welcome to официальный магазин ${shopName}!**\\n\\nВыберите нужный тариф подписки:\\nКлюч выдается автоматически сразу после оплаты.\`,
        parse_mode: "Markdown",
        reply_markup: { inline_keyboard: keyboard }
      });
    }
  }

  if (update.callback_query) {
    const cq = update.callback_query;
    const chatId = cq.message.chat.id;
    const data = cq.data || "";

    if (data.startsWith("buy_")) {
      const prodId = data.replace("buy_", "");
      const prod = PRODUCTS.find(p => p.id === prodId) || PRODUCTS[0];

      await callTelegram("answerCallbackQuery", { callback_query_id: cq.id });

      await callTelegram("sendMessage", {
        chat_id: chatId,
        text: \`**Оплата тарифа: \${prod.name}**\\n\\nAmount к оплате: **\${prod.price} \${CURRENCY}**\\nСрок лицензии: **\${prod.duration_days} дней**\\n\\nВыберите способ оплаты:\`,
        parse_mode: "Markdown",
        reply_markup: {
          inline_keyboard: [
            [{ text: "Оплатить Telegram Stars", callback_data: \`pay_stars_\${prod.id}\` }],
            [{ text: "Оплатить CryptoBot (USDT, TON)", callback_data: \`pay_crypto_\${prod.id}\` }],
            [{ text: "Карты РФ / СБП", callback_data: \`pay_card_\${prod.id}\` }],
            [{ text: "Назад", callback_data: "start_menu" }]
          ]
        }
      });
    }
  }
}

console.log("[UnoAuth Sales Bot] Запущен для магазина: ${shopName}");
poll();
`;
  }

  async function loadShopView() {
    const botTokenInput = document.getElementById('shop-bot-token');
    const btnCheckBot = document.getElementById('btn-check-bot-token');
    const botCheckResult = document.getElementById('shop-bot-check-result');
    const shopNameInput = document.getElementById('shop-name-input');
    const shopDescInput = document.getElementById('shop-desc-input');
    const shopAppSelect = document.getElementById('shop-app-select');
    const shopDiscordInput = document.getElementById('shop-discord-webhook');
    const shopBotEnabled = document.getElementById('shop-bot-enabled');
    const shopCurrencySelect = document.getElementById('shop-currency-select');
    const productsContainer = document.getElementById('shop-products-list');
    const webLinkInput = document.getElementById('shop-web-link');
    const botCodePreview = document.getElementById('shop-bot-code-preview');
    const botIndicator = document.getElementById('shop-bot-indicator');
    const botStatusText = document.getElementById('shop-bot-status-text');
    const botUsernameText = document.getElementById('shop-bot-username-text');
    const gatewaysPill = document.getElementById('shop-gateways-active-text');
    const productsPill = document.getElementById('shop-products-count-text');
    const btnSaveShop = document.getElementById('btn-save-shop');
    const btnTestBuy = document.getElementById('btn-shop-test-buy');

    if (!shopNameInput) return;

    if (!state.applications || state.applications.length === 0) {
      try {
        const res = await apiFetch('/api/applications');
        state.applications = res.data || [];
        updateAppsSelectorDropdown();
      } catch (e) {
        console.error('Error fetching applications for shop:', e);
      }
    }

    if (state.applications && state.applications.length > 0) {
      const cur = shopAppSelect.value;
      shopAppSelect.innerHTML = state.applications.map(a => `
        <option value="${a.id}">${a.name} (${a.id})</option>
      `).join('');
      if (cur && Array.from(shopAppSelect.options).some(o => o.value === cur)) {
        shopAppSelect.value = cur;
      } else if (state.activeAppId) {
        shopAppSelect.value = state.activeAppId;
      }
    }

    try {
      const res = await apiFetch('/api/v1/shop');
      if (res && res.shop) {
        shopState.shop = res.shop;
        const s = res.shop;

        shopNameInput.value = s.name || 'My Shop';
        shopDescInput.value = s.description || 'Official key store';
        botTokenInput.value = s.telegram_bot_token || '';
        shopDiscordInput.value = s.discord_webhook_url || '';
        shopCurrencySelect.value = s.currency || 'RUB';
        shopBotEnabled.checked = s.telegram_bot_status === 'running' || Boolean(s.telegram_bot_token);

        if (s.app_id && Array.from(shopAppSelect.options).some(o => o.value === s.app_id)) {
          shopAppSelect.value = s.app_id;
        }

        const gw = s.payment_gateways || {};
        document.getElementById('gw-stars-enabled').checked = gw.telegram_stars?.enabled !== false;
        document.getElementById('gw-cryptobot-enabled').checked = Boolean(gw.cryptobot?.enabled);
        document.getElementById('gw-cryptobot-token').value = gw.cryptobot?.token || '';
        document.getElementById('gw-crystalpay-enabled').checked = Boolean(gw.crystalpay?.enabled);
        document.getElementById('gw-crystalpay-login').value = gw.crystalpay?.login || '';
        document.getElementById('gw-crystalpay-secret').value = gw.crystalpay?.secret || '';
        document.getElementById('gw-aaio-enabled').checked = Boolean(gw.aaio?.enabled);
        document.getElementById('gw-aaio-merchant').value = gw.aaio?.merchant_id || '';
        document.getElementById('gw-aaio-secret').value = gw.aaio?.secret || '';
        document.getElementById('gw-lava-enabled').checked = Boolean(gw.lava?.enabled);
        document.getElementById('gw-lava-shop-id').value = gw.lava?.shop_id || '';
        document.getElementById('gw-lava-secret').value = gw.lava?.secret || '';

        shopState.products = Array.isArray(s.products) && s.products.length > 0 ? s.products : [
          { id: 'p_1d', name: '1 Day', duration_days: 1, price: 99, plan: 'Standard' },
          { id: 'p_7d', name: '7 Days', duration_days: 7, price: 299, plan: 'Standard' },
          { id: 'p_30d', name: '30 Days (Popular)', duration_days: 30, price: 699, plan: 'Standard' },
          { id: 'p_lt', name: 'Lifetime (Lifetime)', duration_days: 3650, price: 1999, plan: 'Lifetime' }
        ];

        if (s.telegram_bot_username) {
          botUsernameText.textContent = s.telegram_bot_username;
          botStatusText.textContent = 'Running';
          botIndicator.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
          botCheckResult.textContent = `Connected: ${s.telegram_bot_username} (ready)`;
          botCheckResult.className = 'text-[10px] text-emerald-400 mt-1';
        } else {
          botUsernameText.textContent = 'Not Connected';
          botStatusText.textContent = 'Stopped';
          botIndicator.className = 'w-2 h-2 rounded-full bg-slate-500';
        }

        renderShopProducts();
        updateWebLinkAndBotCode();
      }
    } catch (err) {
      console.error('Error loading shop view:', err);
    }

    function renderShopProducts() {
      if (!productsContainer) return;
      const curr = shopCurrencySelect.value || 'RUB';
      const symbol = curr === 'RUB' ? '₽' : curr === 'USD' ? '$' : curr === 'STARS' ? '⭐️' : '₮';

      productsPill.textContent = `${shopState.products.length} plans`;

      productsContainer.innerHTML = shopState.products.map((p, idx) => `
        <div class="flex items-center justify-between p-3 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:border-white/10 transition-colors">
          <div class="flex items-center gap-3">
            <div class="w-7 h-7 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 font-bold text-xs">
              ${idx + 1}
            </div>
            <div>
              <div class="text-xs font-bold text-white">${escapeHtml(p.name)}</div>
              <div class="text-[10px] text-secondary font-mono">${p.duration_days}d • Plan: ${escapeHtml(p.plan || 'Standard')}</div>
            </div>
          </div>
          <div class="flex items-center gap-3">
            <span class="text-xs font-bold text-emerald-400 font-mono">${p.price} ${symbol}</span>
            <button type="button" class="btn-remove-shop-prod text-secondary hover:text-rose-400 p-1 transition-colors cursor-pointer" data-idx="${idx}" title="Delete">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
            </button>
          </div>
        </div>
      `).join('');

      productsContainer.querySelectorAll('.btn-remove-shop-prod').forEach(btn => {
        btn.addEventListener('click', (e) => {
          const idx = parseInt(btn.getAttribute('data-idx'), 10);
          if (!isNaN(idx)) {
            shopState.products.splice(idx, 1);
            renderShopProducts();
            updateWebLinkAndBotCode();
          }
        });
      });
    }

    function updateWebLinkAndBotCode() {
      const origin = window.location.origin || 'https://unoauth.su';
      const targetApp = shopAppSelect.value || 'my-app';
      webLinkInput.value = `${origin}/api/v1/shop/public/${targetApp}`;

      const activeGateways = [];
      if (document.getElementById('gw-stars-enabled')?.checked) activeGateways.push('Stars');
      if (document.getElementById('gw-cryptobot-enabled')?.checked) activeGateways.push('CryptoBot');
      if (document.getElementById('gw-crystalpay-enabled')?.checked) activeGateways.push('CrystalPAY');
      if (document.getElementById('gw-aaio-enabled')?.checked) activeGateways.push('Aaio');
      if (document.getElementById('gw-lava-enabled')?.checked) activeGateways.push('Lava');
      gatewaysPill.textContent = activeGateways.length > 0 ? activeGateways.join(', ') : 'None selected';

      const script = generateStandaloneBotScript({
        telegram_bot_token: botTokenInput.value.trim(),
        app_id: shopAppSelect.value,
        name: shopNameInput.value.trim() || 'My Shop',
        currency: shopCurrencySelect.value,
        products: shopState.products
      });
      botCodePreview.value = script;
    }

    if (!shopState.initialized) {
      shopState.initialized = true;

      btnCheckBot?.addEventListener('click', async () => {
        const token = botTokenInput.value.trim();
        if (!token) {
          showToast('Enter bot token from @BotFather', 'warning');
          return;
        }

        setButtonLoading(btnCheckBot, true, 'Checking…');
        try {
          const res = await apiFetch('/api/v1/shop/test-bot', {
            method: 'POST',
            body: JSON.stringify({ token })
          });
          if (res && res.success && res.bot) {
            botUsernameText.textContent = res.bot.username || res.bot.firstName;
            botStatusText.textContent = 'Running';
            botIndicator.className = 'w-2 h-2 rounded-full bg-emerald-500 animate-pulse';
            botCheckResult.textContent = `Success: @${res.bot.username || res.bot.firstName} (ID: ${res.bot.id})`;
            botCheckResult.className = 'text-[10px] text-emerald-400 mt-1';
            showToast(`Bot @${res.bot.username} verified!`, 'success');
            updateWebLinkAndBotCode();
          } else {
            throw new Error(res.error || 'Verification error');
          }
        } catch (err) {
          botCheckResult.textContent = `Error: ${err.message}`;
          botCheckResult.className = 'text-[10px] text-rose-400 mt-1';
          showToast(err.message, 'error');
        } finally {
          setButtonLoading(btnCheckBot, false);
        }
      });

      document.getElementById('btn-add-shop-product')?.addEventListener('click', () => {
        const name = prompt('Name тарифа (например: "14 Days" или "VIP 30 Days"):', '14 Days');
        if (!name) return;
        const days = parseInt(prompt('Длительность в днях (число, например: 14):', '14'), 10) || 14;
        const price = parseFloat(prompt('Стоимость тарифа (число):', '499')) || 499;

        shopState.products.push({
          id: 'p_' + Date.now(),
          name,
          duration_days: days,
          price,
          plan: 'Standard'
        });

        renderShopProducts();
        updateWebLinkAndBotCode();
        showToast('Plan added to storefront', 'success');
      });

      btnTestBuy?.addEventListener('click', async () => {
        if (shopState.products.length === 0) {
          showToast('Add at least one plan to storefront', 'warning');
          return;
        }

        setButtonLoading(btnTestBuy, true, 'Simulating…');
        try {
          const firstProd = shopState.products[0];
          const res = await apiFetch('/api/v1/shop/test-buy', {
            method: 'POST',
            body: JSON.stringify({
              productId: firstProd.id,
              buyerName: 'TestBuyer_TG'
            })
          });

          if (res && res.success && res.key) {
            openGenericModal(
              'Test purchase successful!',
              `<div class="space-y-4 text-xs">
                <p class="text-secondary">Sales bot processed order and generated key:</p>
                <div class="p-4 rounded-2xl bg-white/[0.04] border border-emerald-500/30 space-y-2">
                  <div class="text-[11px] font-mono text-secondary uppercase">License Key:</div>
                  <div class="text-base font-mono font-bold text-emerald-400 select-all">${res.key}</div>
                  <div class="text-[11px] text-secondary">Plan: <b>${res.productName}</b> (${res.durationDays}d) • Amount: <b>${res.price} ${res.currency}</b></div>
                </div>
                <p class="text-[11px] text-secondary">This key appeared in your <b>«Licenses»</b> tab and is ready to use!</p>
              </div>`,
              [{ text: 'Great', class: 'btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold text-white', close: true }]
            );
            showToast('Key created and sent!', 'success');
          } else {
            throw new Error(res.error || 'Simulation error');
          }
        } catch (err) {
          showToast('Purchase simulation error: ' + err.message, 'error');
        } finally {
          setButtonLoading(btnTestBuy, false);
        }
      });

      document.getElementById('btn-test-discord-webhook')?.addEventListener('click', async () => {
        const url = shopDiscordInput.value.trim();
        if (!url || !url.startsWith('http')) {
          showToast('Enter a valid Discord webhook URL', 'warning');
          return;
        }
        try {
          await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              username: 'UnoAuth Sales Sentinel',
              content: '**Test notification**: sales bot connected to your Discord server!'
            })
          });
          showToast('Test message sent to Discord!', 'success');
        } catch (err) {
          showToast('Failed to send webhook: ' + err.message, 'error');
        }
      });

      btnSaveShop?.addEventListener('click', async () => {
        setButtonLoading(btnSaveShop, true, 'Saving…');
        try {
          const body = {
            name: shopNameInput.value.trim() || 'My Shop',
            description: shopDescInput.value.trim(),
            appId: shopAppSelect.value,
            telegram_bot_token: botTokenInput.value.trim(),
            telegram_bot_username: botUsernameText.textContent.startsWith('@') ? botUsernameText.textContent : '',
            telegram_bot_status: shopBotEnabled.checked ? 'running' : 'stopped',
            discord_webhook_url: shopDiscordInput.value.trim(),
            currency: shopCurrencySelect.value,
            payment_gateways: {
              telegram_stars: { enabled: document.getElementById('gw-stars-enabled').checked },
              cryptobot: { enabled: document.getElementById('gw-cryptobot-enabled').checked, token: document.getElementById('gw-cryptobot-token').value.trim() },
              crystalpay: { enabled: document.getElementById('gw-crystalpay-enabled').checked, login: document.getElementById('gw-crystalpay-login').value.trim(), secret: document.getElementById('gw-crystalpay-secret').value.trim() },
              aaio: { enabled: document.getElementById('gw-aaio-enabled').checked, merchant_id: document.getElementById('gw-aaio-merchant').value.trim(), secret: document.getElementById('gw-aaio-secret').value.trim() },
              lava: { enabled: document.getElementById('gw-lava-enabled').checked, shop_id: document.getElementById('gw-lava-shop-id').value.trim(), secret: document.getElementById('gw-lava-secret').value.trim() }
            },
            products: shopState.products
          };

          const res = await apiFetch('/api/v1/shop', {
            method: 'POST',
            body: JSON.stringify(body)
          });

          if (res && res.success) {
            showToast('Shop settings saved!', 'success');
            updateWebLinkAndBotCode();
          } else {
            throw new Error(res.error || 'Save error');
          }
        } catch (err) {
          showToast('Error: ' + err.message, 'error');
        } finally {
          setButtonLoading(btnSaveShop, false);
        }
      });

      document.getElementById('btn-copy-shop-link')?.addEventListener('click', () => {
        navigator.clipboard.writeText(webLinkInput.value).then(() => {
          showToast('Shop link copied!', 'success');
        });
      });

      document.getElementById('btn-copy-bot-script')?.addEventListener('click', () => {
        navigator.clipboard.writeText(botCodePreview.value).then(() => {
          showToast('bot.js copied to clipboard!', 'success');
        });
      });

      document.getElementById('btn-download-bot-script')?.addEventListener('click', () => {
        const blob = new Blob([botCodePreview.value], { type: 'application/javascript;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = 'bot.js';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast('bot.js downloaded!', 'success');
      });

      [shopNameInput, shopDescInput, shopCurrencySelect, shopAppSelect].forEach(el => {
        el?.addEventListener('change', updateWebLinkAndBotCode);
      });
    }
  }

  async function loadPaymentsView() {
    const container = document.getElementById('payments-content');
    if (!container) return;

    container.innerHTML = `
      <div class="flex items-center gap-2 border-b border-white/[0.08] pb-1 mb-6" role="tablist">
        <button id="tab-pm-gateways" class="admin-tab active inline-flex items-center gap-1.5"><i class="bi bi-credit-card-2-front"></i> Payment Methods (Gateways)</button>
        <button id="tab-pm-history" class="admin-tab inline-flex items-center gap-1.5"><i class="bi bi-bar-chart-line"></i> Revenue History</button>
      </div>
      <div id="payments-subtab-container"></div>
    `;

    const subContainer = document.getElementById('payments-subtab-container');
    const tabGateways = document.getElementById('tab-pm-gateways');
    const tabHistory = document.getElementById('tab-pm-history');

    tabGateways.onclick = () => {
      tabGateways.classList.add('active');
      tabHistory.classList.remove('active');
      renderPaymentMethodsTab(subContainer);
    };

    tabHistory.onclick = async () => {
      tabHistory.classList.add('active');
      tabGateways.classList.remove('active');
      try {
        const res = await apiFetch('/api/payments');
        const payments = res.data || [];
        if (payments.length === 0) {
          subContainer.innerHTML = `
            <div class="empty-state my-8">
              <div class="empty-state-icon"><i class="bi bi-credit-card-2-front"></i></div>
              <h3 class="text-sm font-bold text-white mb-1">No revenue yet</h3>
              <p class="text-xs text-secondary mb-4">No completed transactions yet.</p>
            </div>
          `;
          return;
        }
        subContainer.innerHTML = `
          <div class="flex items-center justify-between mb-6 p-4 rounded-2xl bg-white/[0.03] border border-white/[0.06]">
            <div>
              <div class="text-xs text-secondary">Total Revenue</div>
              <div class="text-2xl font-bold font-mono text-emerald-400 mt-1">${res.totalRevenue.toLocaleString()} USD</div>
            </div>
            <span class="badge-status badge-active">Transaction Log</span>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs font-mono">
              <thead>
                <tr class="border-b border-white/10 text-secondary uppercase pb-2">
                  <th class="py-2.5">Invoice</th>
                  <th class="py-2.5">Customer</th>
                  <th class="py-2.5">Amount</th>
                  <th class="py-2.5">Method</th>
                  <th class="py-2.5">Status</th>
                  <th class="py-2.5">Date</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/[0.04]">
                ${payments.map(p => `
                  <tr>
                    <td class="py-3 font-bold text-white">${p.invoice_id}</td>
                    <td class="py-3 text-white/80">${p.customer_name}</td>
                    <td class="py-3 font-bold text-emerald-400">${p.amount} ${p.currency}</td>
                    <td class="py-3 text-secondary">${p.method}</td>
                    <td class="py-3"><span class="badge-status badge-active">${p.status}</span></td>
                    <td class="py-3 text-secondary">${new Date(p.created_at).toLocaleDateString()}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        `;
      } catch (e) {
        subContainer.innerHTML = `<div class="text-accent-crimson text-xs">Error loading payment history</div>`;
      }
    };

    renderPaymentMethodsTab(subContainer);
  }

  async function loadAnalyticsView() {
    const container = document.getElementById('analytics-content');
    if (!container) return;
    try {
      const res = await apiFetch('/api/analytics');
      const planEntries = Object.entries(res.planBreakdown || {});
      const appEntries = Object.entries(res.appBreakdown || {});

      container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
            <h3 class="text-sm font-bold text-white mb-4">Distribution by Plan</h3>
            <div class="space-y-3 font-mono text-xs">
              ${planEntries.length === 0 ? '<div class="text-secondary text-xs">No licenses issued</div>' : planEntries.map(([plan, count]) => `
                <div class="flex items-center justify-between">
                  <span class="text-secondary">${plan}</span>
                  <span class="font-bold text-white">${count} keys</span>
                </div>
              `).join('')}
            </div>
          </div>
          <div class="p-6 rounded-2xl bg-white/[0.02] border border-white/[0.06]">
            <h3 class="text-sm font-bold text-white mb-4">Licenses by Product</h3>
            <div class="space-y-3 font-mono text-xs">
              ${appEntries.length === 0 ? '<div class="text-secondary text-xs">No product bindings</div>' : appEntries.map(([app, count]) => `
                <div class="flex items-center justify-between">
                  <span class="text-secondary">${app}</span>
                  <span class="font-bold text-brand-blue">${count}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
      `;
    } catch (e) {
      container.innerHTML = `<div class="text-accent-crimson text-xs">Analytics error</div>`;
    }
  }

  async function loadWebhooksView() {
    const container = document.getElementById('webhooks-content');
    if (!container) return;

    let eventCatalog = [];
    try {
      const evRes = await apiFetch('/api/webhook-events');
      eventCatalog = evRes.events || [];
    } catch (e) { eventCatalog = []; }

    let items = [];
    try {
      const res = await apiFetch('/api/webhooks');
      items = res.data || [];
    } catch (e) {
      container.innerHTML = `<div class="text-accent-crimson text-xs">Error loading webhooks: ${escapeHtml(e.message)}</div>`;
      return;
    }

    const statusBadge = (d) => {
      const map = {
        delivered: 'badge-active',
        pending: 'badge-neutral',
        processing: 'badge-neutral',
        retrying: 'badge-expired',
        failed: 'badge-revoked',
        cancelled: 'badge-neutral'
      };
      return `<span class="badge-status ${map[d.status] || 'badge-neutral'}">${escapeHtml(d.status)} • try ${d.attempt_count}</span>`;
    };

    container.innerHTML = `
      <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 mb-5">
        <div>
          <div class="text-sm font-bold text-white">Webhooks (${items.length})</div>
          <div class="text-[11px] text-secondary mt-0.5">HMAC-SHA256 signature • exponential backoff • SSRF protection</div>
        </div>
        <button id="btn-wh-create" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold">+ Create Webhook</button>
      </div>
      <div id="wh-secret-once" class="hidden mb-4 p-4 rounded-2xl border border-accent-amber/40 bg-accent-amber/10"></div>
      <div class="space-y-3" id="wh-list">
        ${items.length === 0 ? `<div class="empty-state"><div class="empty-state-icon"><i class="bi bi-link-45deg"></i></div><div class="text-xs text-secondary">No webhooks registered yet.</div></div>` : items.map(w => {
          const isDiscord = /discord(?:app)?\.com\/api\/webhooks\//i.test(w.url);
          return `
          <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06]" data-wh-id="${escapeHtml(w.id)}">
            <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div class="min-w-0">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="font-mono font-bold text-white text-xs break-all">${escapeHtml(w.url)}</span>
                  ${isDiscord ? `<span class="px-2 py-0.5 rounded-lg bg-[#5865F2]/20 border border-[#5865F2]/40 text-[#5865F2] text-[10px] font-semibold inline-flex items-center gap-1"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.929 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.894.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg> Discord Embeds</span>` : ''}
                  <span class="badge-status ${w.enabled ? 'badge-active' : 'badge-neutral'}">${w.enabled ? 'enabled' : 'disabled'}</span>
                </div>
                <div class="flex items-center gap-1.5 flex-wrap mt-2">
                  ${(w.events || []).map(e => `<span class="px-2 py-0.5 rounded-lg bg-white/[0.05] border border-white/10 text-[10px] font-mono text-brand-blue">${escapeHtml(e)}</span>`).join('')}
                </div>
                <div class="text-[10px] text-secondary font-mono mt-2">
                  id ${escapeHtml(w.id)} • secret ${escapeHtml(w.secret_hint || '****')} • fails ${w.failure_count || 0}
                  ${w.last_delivery_at ? ` • last delivery ${escapeHtml(w.last_delivery_at)}` : ''}
                  ${w.last_success_at ? ` • last success ${escapeHtml(w.last_success_at)}` : ''}
                </div>
              </div>
              <div class="flex items-center gap-2 flex-wrap shrink-0">
                <button class="wh-btn px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] text-white flex items-center gap-1" data-act="deliveries"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14.5 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7.5L14.5 2z"/><polyline points="14 2 14 8 20 8"/></svg> History</button>
                <button class="wh-btn px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] text-white flex items-center gap-1" data-act="test">${UI_ICONS.signal} Test</button>
                <button class="wh-btn px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] text-white flex items-center justify-center" data-act="edit" title="Edit">${UI_ICONS.edit}</button>
                <button class="wh-btn px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] text-white" data-act="toggle">${w.enabled ? '⏸ Disable' : '▶ Enable'}</button>
                <button class="wh-btn px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/10 text-[11px] text-accent-amber flex items-center gap-1" data-act="rotate">${UI_ICONS.key} Secret</button>
                <button class="wh-btn px-2.5 py-1.5 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-[11px] text-accent-crimson flex items-center justify-center" data-act="delete" title="Delete">${UI_ICONS.trash}</button>
              </div>
            </div>
            <div class="wh-deliveries hidden mt-3 pt-3 border-t border-white/[0.06]"></div>
          </div>
        `}).join('')}
      </div>
      <div id="wh-modal" class="hidden fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-2xl">
        <div class="relative w-full max-w-lg p-6 rounded-3xl border border-white/15 bg-[#0d0d14] shadow-2xl max-h-[90vh] overflow-y-auto">
          <h3 class="text-base font-bold text-white" id="wh-modal-title">New Webhook</h3>
          <p class="text-[11px] text-secondary mt-1 mb-4">Supports standard HTTP(S) JSON endpoints and <b>Discord Webhooks</b> (auto Embeds). Private IPs and localhost are blocked.</p>
          <div class="space-y-3">
            <div>
              <label class="block text-[11px] text-secondary mb-1">Delivery URL (POST application/json or Discord Webhook)</label>
              <input id="wh-field-url" type="url" placeholder="https://discord.com/api/webhooks/..." class="w-full px-3.5 py-2.5 rounded-xl bg-[#141420] border border-white/10 text-xs text-white font-mono focus:border-brand-blue focus:outline-none">
            </div>
            <div>
              <label class="block text-[11px] text-secondary mb-1">App (optional — empty = all apps)</label>
              <select id="wh-field-app" class="apple-select w-full px-3.5 py-2.5 rounded-xl bg-[#141420] border border-white/10 text-xs text-white">
                <option value="">— All Applications —</option>
              </select>
            </div>
            <div>
              <label class="block text-[11px] text-secondary mb-1">Subscribed Events</label>
              <div id="wh-field-events" class="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-56 overflow-y-auto p-2 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                ${eventCatalog.map(e => `<label class="flex items-center gap-2 text-[11px] font-mono text-white/90 px-2 py-1.5 rounded-lg hover:bg-white/[0.04] cursor-pointer"><input type="checkbox" value="${escapeHtml(e)}" class="accent-[#2997ff]"> ${escapeHtml(e)}</label>`).join('') || '<div class="text-[11px] text-secondary">Event catalog unavailable</div>'}
              </div>
            </div>
            <label class="flex items-center gap-2 text-[11px] text-white/90 cursor-pointer"><input id="wh-field-enabled" type="checkbox" checked class="accent-[#30d158]"> Enabled immediately</label>
          </div>
          <div class="flex items-center justify-end gap-2.5 mt-5">
            <button id="wh-modal-cancel" class="px-4 py-2 rounded-xl text-xs font-semibold text-secondary hover:text-white bg-white/[0.05]">Cancel</button>
            <button id="wh-modal-save" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold">Save</button>
          </div>
        </div>
      </div>
    `;

    const listEl = container.querySelector('#wh-list');
    const modal = container.querySelector('#wh-modal');
    const urlInput = container.querySelector('#wh-field-url');
    const appSelect = container.querySelector('#wh-field-app');
    const eventsBox = container.querySelector('#wh-field-events');
    const enabledInput = container.querySelector('#wh-field-enabled');
    const modalTitle = container.querySelector('#wh-modal-title');
    const secretOnce = container.querySelector('#wh-secret-once');
    let editingId = null;

    try {
      const appsRes = await apiFetch('/api/applications');
      (appsRes.data || []).forEach(a => {
        const opt = document.createElement('option');
        opt.value = a.id;
        opt.textContent = `${a.name} (${a.id})`;
        appSelect.appendChild(opt);
      });
    } catch (e) { /* app scope optional */ }

    function showSecretOnce(secret, contextMsg) {
      secretOnce.classList.remove('hidden');
      secretOnce.innerHTML = `
        <div class="text-xs font-bold text-accent-amber mb-1 flex items-center gap-1.5">${UI_ICONS.key} <span>${escapeHtml(contextMsg)} — copy now, it will not be shown again</span></div>
        <div class="flex items-center gap-2">
          <code class="flex-1 px-3 py-2 rounded-xl bg-black/50 border border-accent-amber/30 text-[11px] font-mono text-white break-all select-all">${escapeHtml(secret)}</code>
          <button id="wh-secret-copy" class="px-3 py-2 rounded-xl bg-accent-amber/20 hover:bg-accent-amber/30 text-accent-amber text-xs font-bold shrink-0">Copy</button>
          <button id="wh-secret-hide" class="px-3 py-2 rounded-xl bg-white/[0.05] hover:bg-white/10 text-secondary text-xs shrink-0">Hide</button>
        </div>`;
      container.querySelector('#wh-secret-copy').onclick = () => {
        navigator.clipboard?.writeText(secret).then(() => showToast('Secret copied', 'success')).catch(() => showToast('Failed to copy', 'error'));
      };
      container.querySelector('#wh-secret-hide').onclick = () => secretOnce.classList.add('hidden');
    }

    function openModal(wh) {
      editingId = wh ? wh.id : null;
      modalTitle.textContent = wh ? `Edit Webhook` : 'New Webhook';
      urlInput.value = wh ? wh.url : '';
      appSelect.value = wh && wh.app_id ? wh.app_id : '';
      enabledInput.checked = wh ? !!wh.enabled : true;
      eventsBox.querySelectorAll('input[type=checkbox]').forEach(cb => {
        cb.checked = wh ? (wh.events || []).includes(cb.value) : false;
      });
      modal.classList.remove('hidden');
    }
    function closeModal() { modal.classList.add('hidden'); editingId = null; }
    container.querySelector('#btn-wh-create').onclick = () => openModal(null);
    container.querySelector('#wh-modal-cancel').onclick = closeModal;
    modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); });

    container.querySelector('#wh-modal-save').onclick = async () => {
      const checkedEvents = [...eventsBox.querySelectorAll('input[type=checkbox]:checked')].map(cb => cb.value);
      if (!urlInput.value.trim()) { showToast('Enter URL', 'error'); return; }
      if (checkedEvents.length === 0) { showToast('Select at least one event', 'error'); return; }
      const payload = {
        url: urlInput.value.trim(),
        events: checkedEvents,
        app_id: appSelect.value || null,
        enabled: enabledInput.checked
      };
      try {
        if (editingId) {
          await apiFetch(`/api/webhooks/${encodeURIComponent(editingId)}`, { method: 'PUT', body: JSON.stringify(payload) });
          showToast('Webhook updated', 'success');
        } else {
          const created = await apiFetch('/api/webhooks', { method: 'POST', body: JSON.stringify(payload) });
          showToast('Webhook created', 'success');
          if (created && created.secret) showSecretOnce(created.secret, 'New Webhook Secret');
        }
        closeModal();
        loadWebhooksView();
      } catch (e) {
        showToast(e.message, 'error');
      }
    };

    listEl.querySelectorAll('[data-wh-id]').forEach(card => {
      const id = card.getAttribute('data-wh-id');
      const wh = items.find(x => x.id === id);
      card.querySelectorAll('.wh-btn').forEach(btn => {
        btn.onclick = async () => {
          const act = btn.getAttribute('data-act');
          try {
            if (act === 'delete') {
              showConfirmDialog('Delete webhook?', `Deliveries to ${(wh && wh.url) || id} will stop.`, async () => {
                await apiFetch(`/api/webhooks/${encodeURIComponent(id)}`, { method: 'DELETE' });
                showToast('Webhook deleted', 'success');
                loadWebhooksView();
              });
            } else if (act === 'toggle') {
              const target = wh && wh.enabled ? 'disable' : 'enable';
              await apiFetch(`/api/webhooks/${encodeURIComponent(id)}/${target}`, { method: 'POST' });
              showToast(`Webhook ${target === 'enable' ? 'enabled' : 'disabled'}`, 'success');
              loadWebhooksView();
            } else if (act === 'rotate') {
              showConfirmDialog('Rotate secret?', 'The old secret will stop working immediately. The new one will be shown once.', async () => {
                const r = await apiFetch(`/api/webhooks/${encodeURIComponent(id)}/rotate-secret`, { method: 'POST' });
                if (r && r.secret) showSecretOnce(r.secret, 'New secret (old invalidated)');
                showToast('Secret rotated', 'success');
                loadWebhooksView();
              });
            } else if (act === 'edit') {
              openModal(wh);
            } else if (act === 'test') {
              const r = await apiFetch(`/api/webhooks/${encodeURIComponent(id)}/test`, { method: 'POST' });
              showToast(`Test delivery queued (${(r.delivery_ids || []).length})`, 'success');
              const box = card.querySelector('.wh-deliveries');
              box.classList.remove('hidden');
              setTimeout(() => loadDeliveriesBox(box, id), 2500);
            } else if (act === 'deliveries') {
              const box = card.querySelector('.wh-deliveries');
              box.classList.toggle('hidden');
              if (!box.classList.contains('hidden')) loadDeliveriesBox(box, id);
            }
          } catch (e) {
            showToast(e.message, 'error');
          }
        };
      });
    });

    async function loadDeliveriesBox(box, webhookId) {
      box.innerHTML = `<div class="text-[11px] text-secondary">Loading delivery history…</div>`;
      try {
        const r = await apiFetch(`/api/webhooks/${encodeURIComponent(webhookId)}/deliveries?limit=20`);
        const ds = r.data || [];
        if (ds.length === 0) {
          box.innerHTML = `<div class="text-[11px] text-secondary">No deliveries yet.</div>`;
          return;
        }
        box.innerHTML = `
          <div class="space-y-2">
            ${ds.map(d => `
              <div class="p-2.5 rounded-xl bg-black/30 border border-white/[0.06] font-mono text-[11px]">
                <div class="flex items-center justify-between gap-2 flex-wrap">
                  <div class="flex items-center gap-2">
                    ${statusBadge(d)}
                    <span class="text-brand-blue">${escapeHtml(d.event)}</span>
                    <span class="text-secondary">${escapeHtml(d.id)}</span>
                  </div>
                  ${(d.status === 'failed' || d.status === 'retrying' || d.status === 'cancelled') ? `<button class="wh-retry px-2 py-1 rounded-lg bg-white/[0.06] hover:bg-white/10 text-white text-[10px]" data-delivery="${escapeHtml(d.id)}">↻ Retry</button>` : ''}
                </div>
                <div class="text-secondary mt-1">
                  ${d.last_status_code !== null && d.last_status_code !== undefined ? `HTTP ${escapeHtml(String(d.last_status_code))} • ` : ''}${d.last_error ? escapeHtml(d.last_error) : 'ok'}${d.next_retry_at ? ` • retry at ${escapeHtml(d.next_retry_at)}` : ''} • ${escapeHtml(d.created_at)}
                </div>
              </div>
            `).join('')}
          </div>`;
        box.querySelectorAll('.wh-retry').forEach(b => {
          b.onclick = async (ev) => {
            ev.stopPropagation();
            try {
              await apiFetch(`/api/webhooks/deliveries/${encodeURIComponent(b.getAttribute('data-delivery'))}/retry`, { method: 'POST' });
              showToast('Delivery re-queued', 'success');
              loadDeliveriesBox(box, webhookId);
            } catch (e) { showToast(e.message, 'error'); }
          };
        });
      } catch (e) {
        box.innerHTML = `<div class="text-accent-crimson text-[11px]">History error: ${escapeHtml(e.message)}</div>`;
      }
    }
  }

  let activeReleasesChannel = 'all';

  async function loadReleasesView(channel = activeReleasesChannel) {
    activeReleasesChannel = channel;
    const container = document.getElementById('releases-content');
    if (!container) return;

    // Update filter tabs UI
    document.querySelectorAll('.release-channel-btn').forEach(btn => {
      const btnChannel = btn.getAttribute('data-channel') || 'all';
      if (btnChannel === channel) {
        btn.classList.add('active', 'bg-white/10', 'text-white');
        btn.classList.remove('text-secondary');
      } else {
        btn.classList.remove('active', 'bg-white/10', 'text-white');
        btn.classList.add('text-secondary');
      }
    });

    container.innerHTML = `
      <div class="py-12 text-center text-secondary">
        <div class="animate-spin inline-block w-6 h-6 border-2 border-brand-blue border-t-transparent rounded-full mb-2"></div>
        <div class="text-xs">Loading releases...</div>
      </div>
    `;

    try {
      await ensureApplicationsLoaded();
      const url = channel && channel !== 'all' ? `/api/releases?channel=${encodeURIComponent(channel)}` : '/api/releases';
      const res = await apiFetch(url);
      const releases = res.data || [];

      if (releases.length === 0) {
        container.innerHTML = `
          <div class="py-12 text-center text-secondary">
            <div class="text-3xl mb-2 text-brand-blue"><i class="bi bi-rocket-takeoff"></i></div>
            <div class="text-sm font-semibold text-white">No releases found${channel !== 'all' ? ` in channel "${channel}"` : ''}</div>
            <div class="text-xs text-secondary mt-1">Publish a new version for client updates</div>
            <button id="btn-create-first-release" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold text-white mt-4 inline-flex items-center gap-1.5 cursor-pointer">
              <span>+ New Release</span>
            </button>
          </div>
        `;
        document.getElementById('btn-create-first-release')?.addEventListener('click', openCreateReleaseModal);
        return;
      }

      container.innerHTML = `
        <div class="space-y-4">
          ${releases.map(r => {
            const channelBadge = r.channel === 'stable'
              ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">Stable</span>'
              : (r.channel === 'beta'
                ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">Beta</span>'
                : '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-purple-500/15 text-purple-400 border border-purple-500/30">Nightly</span>');

            const statusBadge = r.status === 'published'
              ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-500/15 text-blue-400 border border-blue-500/30">Published</span>'
              : '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-secondary border border-white/10">Draft</span>';

            const mandatoryBadge = r.is_mandatory
              ? '<span class="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/15 text-rose-400 border border-rose-500/30">Mandatory</span>'
              : '';

            const appObj = state.applications.find(a => a.id === r.app_id || a.id === r.application_id);
            const appDisplayName = r.app_name || (appObj ? appObj.name : 'Application');

            return `
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-white/[0.12] transition-colors" data-release-id="${r.id}">
                <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
                  <div class="space-y-2 flex-1 min-w-0">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="px-2.5 py-0.5 rounded-lg bg-brand-blue/10 border border-brand-blue/20 text-brand-blue font-bold text-xs">${escapeHtml(appDisplayName)}</span>
                      <span class="text-base font-extrabold text-white font-mono">v${escapeHtml(r.version)}</span>
                      ${channelBadge}
                      ${statusBadge}
                      ${mandatoryBadge}
                    </div>

                    ${r.notes ? `
                      <div class="text-xs text-secondary/90 bg-black/40 border border-white/5 rounded-xl p-3 max-w-2xl whitespace-pre-line">${escapeHtml(r.notes)}</div>
                    ` : ''}

                    <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-secondary">
                      <span>Size: <b class="text-white">${escapeHtml(r.file_size || 'N/A')}</b></span>
                      <span>•</span>
                      <span>Downloads: <b class="text-emerald-400">${r.download_count || 0}</b></span>
                      <span>•</span>
                      <span>Created: <b class="text-white">${new Date(r.created_at).toLocaleDateString()}</b></span>
                      ${r.download_url ? `<span>•</span> <a href="${escapeHtml(r.download_url)}" target="_blank" class="text-brand-blue hover:underline truncate max-w-xs">${escapeHtml(r.download_url)}</a>` : ''}
                    </div>

                    ${r.checksum ? `
                      <div class="flex items-center gap-2 pt-1">
                        <span class="text-[10px] text-secondary uppercase font-semibold font-mono">SHA-256:</span>
                        <code class="px-2 py-0.5 rounded bg-black/50 border border-white/10 text-[10px] font-mono text-secondary truncate max-w-md">${escapeHtml(r.checksum)}</code>
                        <button class="btn-copy-checksum text-[10px] text-brand-blue hover:underline cursor-pointer" data-checksum="${escapeHtml(r.checksum)}">Copy</button>
                      </div>
                    ` : ''}
                  </div>

                  <div class="flex flex-wrap items-center gap-2 self-start lg:self-center">
                    <a href="/api/releases/${r.id}/download" target="_blank" class="px-3.5 py-2 rounded-xl bg-brand-blue/15 hover:bg-brand-blue/25 border border-brand-blue/30 text-brand-blue text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                      <span>Download</span>
                    </a>
                    ${r.status === 'draft' ? `
                      <button class="btn-publish-release px-3.5 py-2 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer" data-id="${r.id}">
                        <span>Publish</span>
                      </button>
                    ` : ''}
                    <button class="btn-delete-release px-3.5 py-2 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/20 text-rose-400 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer" data-id="${r.id}" data-version="${escapeHtml(r.version)}">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      container.querySelectorAll('.btn-copy-checksum').forEach(btn => {
        btn.onclick = () => {
          const sum = btn.getAttribute('data-checksum');
          if (sum) {
            navigator.clipboard.writeText(sum);
            showToast('SHA-256 Checksum copied!', 'success');
          }
        };
      });

      container.querySelectorAll('.btn-publish-release').forEach(btn => {
        btn.onclick = async () => {
          const id = btn.getAttribute('data-id');
          try {
            await apiFetch(`/api/releases/${id}/publish`, { method: 'POST' });
            showToast('Release published!', 'success');
            loadReleasesView(activeReleasesChannel);
          } catch (e) {
            showToast(e.message, 'error');
          }
        };
      });

      container.querySelectorAll('.btn-delete-release').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-id');
          const ver = btn.getAttribute('data-version');
          showConfirmDialog(
            'Delete Release',
            `Delete release v${ver}? This cannot be undone.`,
            async () => {
              try {
                await apiFetch(`/api/releases/${id}`, { method: 'DELETE' });
                showToast(`Release v${ver} deleted`, 'success');
                loadReleasesView(activeReleasesChannel);
              } catch (e) {
                showToast(e.message, 'error');
              }
            }
          );
        };
      });

    } catch (e) {
      container.innerHTML = `
        <div class="py-8 text-center text-accent-crimson text-xs">
          Error loading releases: ${escapeHtml(e.message)}
        </div>
      `;
    }
  }

  // ============================================================================
  // 1-CLICK ROBLOX / LUAU SCRIPT PROTECTOR & OBFUSCATOR
  // ============================================================================

  const protectorState = {
    initialized: false,
    rawCode: '',
    protectedCode: '',
    cloudLoadstring: '',
    activeTab: 'loadstring', // 'loadstring' | 'full'
    currentSubView: 'generator', // 'generator' | 'list'
    protectedScripts: [],
    searchTerm: ''
  };

  function generateProtectedLuaScript(opts) {
    const isPublicHttps = window.location.protocol === 'https:' && !window.location.hostname.includes('localhost') && !window.location.hostname.includes('127.0.0.1');
    const defaultOrigin = isPublicHttps ? window.location.origin : 'https://unoauth.su';

    const {
      appId = 'app-demo',
      appName = 'MyHub',
      appTitle = 'MyHub - Combat & Utilities',
      serverUrl = defaultOrigin,
      getKeyUrl = 'https://unoauth.su',
      theme = 'Plant-Dark',
      discordLink = '',
      autoLogin = true,
      virtualize = true,
      antiTamper = true,
      minify = true,
      rawCode = ''
    } = opts;

    let codeToProtect = rawCode.trim();
    if (!codeToProtect) {
      throw new Error('Script code cannot be empty');
    }

    // Auto-detect and unwrap if user pasted a script that already has UnoAuth:PromptKey wrapper
    const promptMatch = codeToProtect.match(/:\s*PromptKey\s*\([^,]+,\s*function\s*\([^)]*\)([\s\S]*?)\n\s*end\s*\)/);
    if (promptMatch && promptMatch[1]) {
      codeToProtect = promptMatch[1].trim();
    }

    if (minify) {
      // Strip multi-line comments --[[ ... ]]
      codeToProtect = codeToProtect.replace(/--\[\[[\s\S]*?\]\]/g, '');
      // Strip lines starting with --
      const lines = codeToProtect.split(/\r?\n/);
      const cleaned = lines.map(line => {
        const trimmed = line.trim();
        if (trimmed.startsWith('--')) return '';
        return line;
      }).filter(l => l.length > 0);
      codeToProtect = cleaned.join('\n');
    }

    const timestamp = new Date().toISOString();
    let payloadExecution = '';

    if (virtualize) {
      const enc = new TextEncoder();
      const bytes = enc.encode(codeToProtect);
      const xorKey = Math.floor(Math.random() * 190) + 35; // 35..224

      const chunkSize = 120;
      const chunkStrings = [];
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const slice = bytes.slice(i, i + chunkSize);
        let chunkEscaped = '';
        for (let j = 0; j < slice.length; j++) {
          const xored = slice[j] ^ xorKey;
          chunkEscaped += '\\' + String(xored).padStart(3, '0');
        }
        chunkStrings.push(`        "${chunkEscaped}"`);
      }

      const varChunks = '_c' + Math.random().toString(36).substring(2, 7);
      const varKey = '_k' + Math.random().toString(36).substring(2, 7);
      const varBxor = '_bx' + Math.random().toString(36).substring(2, 7);
      const varOut = '_o' + Math.random().toString(36).substring(2, 7);
      const varLoader = '_ld' + Math.random().toString(36).substring(2, 7);
      const varErr = '_err' + Math.random().toString(36).substring(2, 7);

      payloadExecution = `    -- [UnoShield Virtualized Execution Layer]
    local ${varKey} = ${xorKey}
    local ${varChunks} = {
${chunkStrings.join(',\n')}
    }

    local ${varBxor} = (bit32 and bit32.bxor) or (bit and bit.bxor) or function(a, b)
        local r, m = 0, 1
        while a > 0 or b > 0 do
            if (a % 2) ~= (b % 2) then r = r + m end
            a = math.floor(a / 2)
            b = math.floor(b / 2)
            m = m * 2
        end
        return r
    end

    local ${varOut} = {}
    for _idx = 1, #${varChunks} do
        local _chk = ${varChunks}[_idx]
        local _buf = {}
        for _i = 1, #_chk do
            _buf[_i] = string.char(${varBxor}(string.byte(_chk, _i), ${varKey}))
        end
        ${varOut}[#${varOut} + 1] = table.concat(_buf)
    end

    local ${varLoader}, ${varErr} = (loadstring or load)(table.concat(${varOut}))
    if ${varLoader} then
        local _ok, _runErr = pcall(${varLoader})
        if not _ok then
            warn("[LarpAuth] Protected code execution error: " .. tostring(_runErr))
        end
    else
        warn("[LarpAuth] Bytecode parse error: " .. tostring(${varErr}))
    end`;
    } else {
      const indented = codeToProtect.split(/\r?\n/).map(l => '    ' + l).join('\n');
      payloadExecution = indented;
    }

    let antiTamperBlock = '';
    if (antiTamper) {
      antiTamperBlock = `    -- Anti-Tamper & Session Integrity Verification
    if not _auth or not _auth.IsValid then
        local lp = game:GetService("Players").LocalPlayer
        if lp and lp.Kick then
            lp:Kick("UnoAuth: Security Integrity Violation")
        end
        return
    end
`;
    }

    // Always ensure HTTPS for Roblox HttpGet
    const effectiveServerUrl = serverUrl.startsWith('http://') ? serverUrl.replace('http://', 'https://') : serverUrl;

    return `-- ============================================================================
-- Protected by UnoAuth (https://unoauth.su)
-- Application: ${appName} | App ID: ${appId}
-- Build: ${timestamp} | Mode: ${virtualize ? 'UnoShield Virtualized Bytecode' : 'UnoAuth Wrapped'}
-- ============================================================================

local _UnoAuthSDK = loadstring(game:HttpGet("${effectiveServerUrl}/api/v1/roblox/sdk.lua"))()

local _auth = _UnoAuthSDK.new({
    AppId = "${appId}",
    ServerUrl = "${effectiveServerUrl}",
    AppName = "${appName.replace(/"/g, '\\"')}"
})

_auth:PromptKey({
    Title = "${appTitle.replace(/"/g, '\\"')}",
    Description = "Key System",
    Theme = "${(theme || 'Plant-Dark').replace(/"/g, '\\"')}",
    AutoLogin = ${autoLogin ? 'true' : 'false'},
    GetKeyUrl = "${getKeyUrl.replace(/"/g, '\\"')}",
    DiscordLink = "${(discordLink || '').replace(/"/g, '\\"')}",
    WebsiteLink = "${effectiveServerUrl}"
}, function(licenseData)
    local auth = _auth
    local UnoAuth = _UnoAuthSDK
    local LicenseData = licenseData
${antiTamperBlock}
${payloadExecution}
end, function(err)
    warn("[UnoAuth] License error: " .. tostring(err))
end)
`;
  }

  async function loadProtectorView() {
    const appSelect = document.getElementById('protector-app-select');
    const appTitleInput = document.getElementById('protector-app-title');
    const inputCode = document.getElementById('protector-input-code');
    const outputCode = document.getElementById('protector-output-code');
    const charsStat = document.getElementById('protector-stats-chars');
    const linesStat = document.getElementById('protector-stats-lines');
    const rawSizeMetric = document.getElementById('metric-raw-size');
    const protSizeMetric = document.getElementById('metric-prot-size');
    const layerMetric = document.getElementById('metric-layer');
    const statusBadge = document.getElementById('protector-status-badge');
    const tabLoadstring = document.getElementById('tab-prot-loadstring');
    const tabFull = document.getElementById('tab-prot-full');
    const btnProtect = document.getElementById('btn-run-protect');

    if (!appSelect) return;

    // Load applications if missing
    if (!state.applications || state.applications.length === 0) {
      try {
        const res = await apiFetch('/api/applications');
        state.applications = res.data || [];
        updateAppsSelectorDropdown();
      } catch (e) {
        console.error('Error fetching applications for protector:', e);
      }
    }

    // Populate app select
    if (state.applications && state.applications.length > 0) {
      const cur = appSelect.value;
      appSelect.innerHTML = state.applications.map(a => `
        <option value="${a.id}" data-name="${encodeURIComponent(a.name)}">${a.name} (${a.id})</option>
      `).join('');
      if (cur && Array.from(appSelect.options).some(o => o.value === cur)) {
        appSelect.value = cur;
      } else if (state.activeAppId && Array.from(appSelect.options).some(o => o.value === state.activeAppId)) {
        appSelect.value = state.activeAppId;
      }
    } else {
      appSelect.innerHTML = '<option value="">No applications (create your first)</option>';
    }

    // Auto set app title if empty
    const updateTitleFromApp = () => {
      const selected = appSelect.options[appSelect.selectedIndex];
      if (selected && selected.value) {
        const appName = decodeURIComponent(selected.dataset.name || '');
        if (appName && (!appTitleInput.value || appTitleInput.dataset.autoFilled === 'true')) {
          appTitleInput.value = appName;
          appTitleInput.dataset.autoFilled = 'true';
        }
      }
    };

    if (!appTitleInput.value) {
      updateTitleFromApp();
    }

    // Try to load any existing saved script from server for this app
    if (appSelect.value) {
      try {
        const savedRes = await apiFetch(`/api/v1/roblox/protected/${appSelect.value}`);
        if (savedRes && savedRes.script) {
          const s = savedRes.script;
          if (!inputCode.value && s.raw_code) {
            inputCode.value = s.raw_code;
            charsStat.textContent = s.raw_code.length;
            linesStat.textContent = s.raw_code.split(/\r?\n/).length;
          }
          if (s.protected_code) {
            protectorState.protectedCode = s.protected_code;
            const origin = window.location.origin || 'https://unoauth.su';
            protectorState.cloudLoadstring = `loadstring(game:HttpGet("${origin}/api/v1/roblox/raw/${s.app_id}"))()`;
            
            rawSizeMetric.textContent = ((s.raw_code || '').length / 1024).toFixed(1) + ' KB';
            protSizeMetric.textContent = ((s.protected_code || '').length / 1024).toFixed(1) + ' KB';
            statusBadge.innerHTML = '<i class="bi bi-cloud-check mr-1"></i> Saved in cloud';
            statusBadge.className = 'text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20';

            if (protectorState.activeTab === 'loadstring') {
              outputCode.value = protectorState.cloudLoadstring;
            } else {
              outputCode.value = protectorState.protectedCode;
            }
          }
        }
      } catch (e) {
        // Silent
      }
    }

    // Event listeners (bind once)
    if (!protectorState.initialized) {
      protectorState.initialized = true;

      // Sub-tabs switcher (1-Click Generator vs Protected Softwares list vs Theme Builder)
      document.getElementById('tab-protector-view-generator')?.addEventListener('click', () => {
        switchProtectorSubView('generator');
      });
      document.getElementById('tab-protector-view-list')?.addEventListener('click', () => {
        switchProtectorSubView('list');
      });
      document.getElementById('tab-protector-view-theme')?.addEventListener('click', () => {
        switchProtectorSubView('theme');
      });
      document.getElementById('btn-create-new-script')?.addEventListener('click', () => {
        switchProtectorSubView('generator');
      });
      document.getElementById('btn-empty-goto-protect')?.addEventListener('click', () => {
        switchProtectorSubView('generator');
      });
      document.getElementById('btn-refresh-protected-scripts')?.addEventListener('click', async () => {
        await loadProtectedScriptsList();
        showToast('Protected scripts list refreshed', 'info');
      });
      document.getElementById('protector-search-input')?.addEventListener('input', (e) => {
        protectorState.searchTerm = e.target.value;
        renderProtectedScriptsList();
      });

      appSelect.addEventListener('change', () => {
        updateTitleFromApp();
        if (appSelect.value) {
          apiFetch(`/api/v1/roblox/protected/${appSelect.value}`).then(res => {
            if (res && res.script && res.script.raw_code && !inputCode.value) {
              inputCode.value = res.script.raw_code;
              charsStat.textContent = inputCode.value.length;
              linesStat.textContent = inputCode.value.split(/\r?\n/).length;
            }
          }).catch(() => {});
        }
      });

      appTitleInput.addEventListener('input', () => {
        appTitleInput.dataset.autoFilled = 'false';
      });

      inputCode.addEventListener('input', () => {
        const val = inputCode.value;
        charsStat.textContent = val.length;
        linesStat.textContent = val ? val.split(/\r?\n/).length : 0;
      });

      // Quick Templates
      document.getElementById('btn-protector-tpl-simple')?.addEventListener('click', () => {
        inputCode.value = `-- Simple Combat & Movement Script Example
local Players = game:GetService("Players")
local UserInputService = game:GetService("UserInputService")
local RunService = game:GetService("RunService")
local Workspace = game:GetService("Workspace")

local player = Players.LocalPlayer
local camera = Workspace.CurrentCamera

print("UnoAuth: Simple Combat Script Loaded for " .. tostring(player.Name))

-- FOV Circle
local fovCircle = Drawing.new("Circle")
fovCircle.Thickness = 1.5
fovCircle.NumSides = 60
fovCircle.Radius = 150
fovCircle.Filled = false
fovCircle.Transparency = 0.8
fovCircle.Color = Color3.fromRGB(16, 185, 129)
fovCircle.Visible = true

RunService.RenderStepped:Connect(function()
    local mouse = UserInputService:GetMouseLocation()
    fovCircle.Position = Vector2.new(mouse.X, mouse.Y)
end)
`;
        charsStat.textContent = inputCode.value.length;
        linesStat.textContent = inputCode.value.split(/\r?\n/).length;
        showToast('Sample script inserted', 'info');
      });

      document.getElementById('btn-protector-tpl-luna')?.addEventListener('click', () => {
        inputCode.value = `-- Luna Interface Suite Hub Template
local Luna = loadstring(game:HttpGet("https://raw.githubusercontent.com/Nebula-Softworks/Luna-Interface-Suite/refs/heads/main/source.lua", true))()

local Window = Luna:CreateWindow({
    Name = "MyHub - Combat & Utilities",
    Subtitle = "Protected by UnoAuth",
    LogoID = "82795327169782",
    LoadingEnabled = true,
    LoadingTitle = "Loading hub...",
    LoadingSubtitle = "Plan: " .. tostring(_auth:GetPlan()),
    ConfigSettings = {
        RootFolder = nil,
        ConfigFolder = "MyHubConfigs"
    },
    KeySystem = false
})

local CombatTab = Window:CreateTab({ Name = "Aimbot", Icon = "gps_fixed", ImageSource = "Material", ShowTitle = true })
local EspTab = Window:CreateTab({ Name = "ESP", Icon = "visibility", ImageSource = "Material", ShowTitle = true })
local UtilsTab = Window:CreateTab({ Name = "Utilities", Icon = "view_in_ar", ImageSource = "Material", ShowTitle = true })

CombatTab:CreateToggle({
    Name = "Enable Aimbot",
    CurrentValue = false,
    Callback = function(val)
        print("Aimbot:", val)
    end
})

EspTab:CreateToggle({
    Name = "ESP Box (Players)",
    CurrentValue = false,
    Callback = function(val)
        print("ESP Box:", val)
    end
})
`;
        charsStat.textContent = inputCode.value.length;
        linesStat.textContent = inputCode.value.split(/\r?\n/).length;
        showToast('UI template inserted', 'info');
      });

      document.getElementById('btn-protector-clear')?.addEventListener('click', () => {
        inputCode.value = '';
        charsStat.textContent = '0';
        linesStat.textContent = '0';
      });

      // Tab Switching
      const setTab = (tab) => {
        protectorState.activeTab = tab;
        if (tab === 'loadstring') {
          tabLoadstring.className = 'flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-white transition-all cursor-pointer';
          tabFull.className = 'flex-1 py-1.5 rounded-lg text-xs font-semibold text-secondary hover:text-white transition-all cursor-pointer';
          outputCode.value = protectorState.cloudLoadstring || (protectorState.protectedCode ? '-- 1-Click Loadstring:\nloadstring(...)()' : '');
        } else {
          tabFull.className = 'flex-1 py-1.5 rounded-lg text-xs font-semibold bg-white/10 text-white transition-all cursor-pointer';
          tabLoadstring.className = 'flex-1 py-1.5 rounded-lg text-xs font-semibold text-secondary hover:text-white transition-all cursor-pointer';
          outputCode.value = protectorState.protectedCode || '';
        }
      };

      tabLoadstring?.addEventListener('click', () => setTab('loadstring'));
      tabFull?.addEventListener('click', () => setTab('full'));

      // Protect Action Button
      btnProtect?.addEventListener('click', async () => {
        const raw = inputCode.value.trim();
        if (!raw) {
          showToast('Please paste raw Lua code to protect', 'warning');
          inputCode.focus();
          return;
        }

        const selectedApp = appSelect.options[appSelect.selectedIndex];
        if (!selectedApp || !selectedApp.value) {
          showToast('Please select a LarpAuth application', 'warning');
          return;
        }

        const appId = selectedApp.value;
        const appName = decodeURIComponent(selectedApp.dataset.name || 'MyHub');
        const appTitle = appTitleInput.value.trim() || appName;
        const getKeyUrl = document.getElementById('protector-get-key-url')?.value.trim() || 'https://unoauth.su';
        const theme = document.getElementById('protector-theme-select')?.value || 'Plant-Dark';
        const discordLink = document.getElementById('protector-discord-url')?.value.trim() || '';
        const autoLogin = document.getElementById('protector-opt-autologin')?.checked !== false;
        const virtualize = document.getElementById('protector-opt-virtualize')?.checked !== false;
        const antiTamper = document.getElementById('protector-opt-antitamper')?.checked !== false;
        const minify = document.getElementById('protector-opt-minify')?.checked !== false;
        const cloud = document.getElementById('protector-opt-cloud')?.checked !== false;

        setButtonLoading(btnProtect, true, 'Protecting & encrypting…');

        try {
          const isPublicHttps = window.location.protocol === 'https:' && !window.location.hostname.includes('localhost') && !window.location.hostname.includes('127.0.0.1');
          const effectiveOrigin = isPublicHttps ? window.location.origin : 'https://unoauth.su';

          const protectedCode = generateProtectedLuaScript({
            appId,
            appName,
            appTitle,
            serverUrl: effectiveOrigin,
            getKeyUrl,
            theme,
            discordLink,
            autoLogin,
            virtualize,
            antiTamper,
            minify,
            rawCode: raw
          });

          protectorState.protectedCode = protectedCode;
          protectorState.rawCode = raw;

          const defaultLoadstring = `loadstring(game:HttpGet("${effectiveOrigin}/api/v1/roblox/raw/${appId}"))()`;
          protectorState.cloudLoadstring = defaultLoadstring;

          let cloudSaved = false;
          let cloudError = null;

          // Save to cloud if enabled
          if (cloud) {
            try {
              const res = await apiFetch('/api/v1/roblox/protect', {
                method: 'POST',
                body: JSON.stringify({
                  appId,
                  title: appTitle,
                  rawCode: raw,
                  protectedCode,
                  autoLogin,
                  virtualized: virtualize,
                  antiTamper
                })
              });
              if (res && res.loadstring) {
                protectorState.cloudLoadstring = res.loadstring;
                cloudSaved = true;
              } else if (res && res.error) {
                cloudError = res.error;
              }
            } catch (err) {
              cloudError = err.message;
              console.warn('Could not save to cloud loader:', err);
            }
          }

          // Update metrics
          rawSizeMetric.textContent = (raw.length / 1024).toFixed(1) + ' KB';
          protSizeMetric.textContent = (protectedCode.length / 1024).toFixed(1) + ' KB';
          layerMetric.textContent = virtualize ? 'XOR-Bytecode' : 'Auth-Wrapped';

          statusBadge.innerHTML = cloudSaved ? '<i class="bi bi-cloud-check mr-1"></i> In Cloud (LarpShield)' : '<i class="bi bi-shield-check mr-1"></i> Protected (Local)';
          statusBadge.className = 'text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20';

          if (cloud && !cloudSaved) {
            setTab('full');
            showToast('Failed to save to cloud (' + (cloudError || 'server unavailable') + '). Copy the full code (.lua)', 'warning');
          } else {
            setTab('loadstring');
            showToast('Script protected and saved to cloud! 1-Click Loadstring ready.', 'success');
            loadProtectedScriptsList();
          }
        } catch (e) {
          showToast('Error protecting script: ' + e.message, 'error');
        } finally {
          setButtonLoading(btnProtect, false);
        }
      });

      // Copy buttons
      document.getElementById('btn-copy-loadstring')?.addEventListener('click', () => {
        if (!protectorState.cloudLoadstring && !protectorState.protectedCode) {
          showToast('Protect a script first', 'warning');
          return;
        }
        const textToCopy = protectorState.cloudLoadstring || outputCode.value;
        navigator.clipboard.writeText(textToCopy).then(() => {
          showToast('1-Click Loadstring copied to clipboard!', 'success');
        }).catch(() => {
          outputCode.select();
          document.execCommand('copy');
          showToast('Loadstring copied!', 'success');
        });
      });

      document.getElementById('btn-copy-full-code')?.addEventListener('click', () => {
        if (!protectorState.protectedCode) {
          showToast('Protect a script first', 'warning');
          return;
        }
        navigator.clipboard.writeText(protectorState.protectedCode).then(() => {
          showToast('Full protected Lua code copied!', 'success');
        }).catch(() => {
          outputCode.value = protectorState.protectedCode;
          outputCode.select();
          document.execCommand('copy');
          showToast('Code copied!', 'success');
        });
      });

      document.getElementById('btn-download-lua')?.addEventListener('click', () => {
        if (!protectorState.protectedCode) {
          showToast('Protect a script first', 'warning');
          return;
        }
        const title = (appTitleInput.value.trim() || 'protected_script').replace(/[^a-zA-Z0-9_\-]/g, '_');
        const blob = new Blob([protectorState.protectedCode], { type: 'text/plain;charset=utf-8' });
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = `${title}.lua`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        showToast(`File ${title}.lua downloaded!`, 'success');
      });
    }

    // Ensure correct sub-view is displayed and protected scripts / badges are updated
    switchProtectorSubView(protectorState.currentSubView || 'generator');
    loadProtectedScriptsList();
  }

  function switchProtectorSubView(subView) {
    protectorState.currentSubView = subView;
    const tabGen = document.getElementById('tab-protector-view-generator');
    const tabList = document.getElementById('tab-protector-view-list');
    const tabTheme = document.getElementById('tab-protector-view-theme');
    const panelGen = document.getElementById('protector-subpanel-generator');
    const panelList = document.getElementById('protector-subpanel-list');
    const panelTheme = document.getElementById('protector-subpanel-theme');

    if (!panelGen || !panelList) return;

    const activeClass = 'px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 bg-brand-blue text-white shadow-lg cursor-pointer';
    const inactiveClass = 'px-4 py-2 rounded-xl text-xs font-semibold text-secondary hover:text-white transition-all flex items-center gap-2 hover:bg-white/[0.05] cursor-pointer';

    if (tabGen) tabGen.className = inactiveClass;
    if (tabList) tabList.className = inactiveClass;
    if (tabTheme) tabTheme.className = inactiveClass;

    panelGen.classList.add('hidden');
    panelList.classList.add('hidden');
    if (panelTheme) panelTheme.classList.add('hidden');

    if (subView === 'list') {
      panelList.classList.remove('hidden');
      if (tabList) tabList.className = activeClass;
      loadProtectedScriptsList();
    } else if (subView === 'theme') {
      if (panelTheme) panelTheme.classList.remove('hidden');
      if (tabTheme) tabTheme.className = activeClass;
      loadThemeBuilderView();
    } else {
      panelGen.classList.remove('hidden');
      if (tabGen) tabGen.className = activeClass;
    }
  }

  async function loadProtectedScriptsList() {
    const container = document.getElementById('protector-scripts-list-container');
    const emptyState = document.getElementById('protector-scripts-empty');
    const countBadge = document.getElementById('protector-list-count-badge');
    const summaryBadge = document.getElementById('prot-summary-badge');
    const statActiveCount = document.getElementById('stat-active-scripts-count');

    try {
      const res = await apiFetch('/api/v1/roblox/protected');
      const scripts = (res && res.scripts) ? res.scripts : [];
      protectorState.protectedScripts = scripts;

      const total = scripts.length;
      if (countBadge) countBadge.textContent = total;
      if (summaryBadge) {
        const noun = total === 1 ? 'SCRIPT' : (total >= 2 && total <= 4 ? 'SCRIPTS' : 'SCRIPTS');
        summaryBadge.textContent = `${total} ${noun}`;
      }
      if (statActiveCount) statActiveCount.textContent = total;

      renderProtectedScriptsList();
    } catch (err) {
      console.error('Error fetching protected scripts list:', err);
      if (container) {
        container.innerHTML = `
          <div class="rounded-3xl bg-[#0e0e16] border border-red-500/20 p-6 text-center text-xs text-red-400">
            Error loading scripts: ${escapeHtml(err.message || 'Network error')}
          </div>
        `;
      }
    }
  }

  function renderProtectedScriptsList() {
    const container = document.getElementById('protector-scripts-list-container');
    const emptyState = document.getElementById('protector-scripts-empty');
    if (!container) return;

    const term = (protectorState.searchTerm || '').trim().toLowerCase();
    const scripts = protectorState.protectedScripts || [];

    const filtered = scripts.filter(s => {
      if (!term) return true;
      const title = (s.title || '').toLowerCase();
      const appName = (s.app_name || '').toLowerCase();
      const appId = (s.app_id || '').toLowerCase();
      const appSlug = (s.app_slug || '').toLowerCase();
      return title.includes(term) || appName.includes(term) || appId.includes(term) || appSlug.includes(term);
    });

    if (scripts.length === 0) {
      if (emptyState) emptyState.classList.remove('hidden');
      container.innerHTML = '';
      return;
    }

    if (emptyState) emptyState.classList.add('hidden');

    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-12 text-center text-secondary text-xs">
          No results for "<span class="text-white">${escapeHtml(term)}</span>"
        </div>
      `;
      return;
    }

    container.innerHTML = filtered.map(s => {
      const createdDate = s.created_at ? new Date(s.created_at).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Recently';
      const updatedDate = s.updated_at ? new Date(s.updated_at).toLocaleDateString('ru-RU', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : createdDate;
      const title = s.title || s.app_name || 'UnoAuth Protected Script';
      const loadstringCode = s.loadstring || `loadstring(game:HttpGet("${s.cloudUrl}"))()`;
      const protSizeKb = s.protected_size ? (s.protected_size / 1024).toFixed(1) : (s.raw_size ? (s.raw_size / 1024).toFixed(1) : '1.5');
      const rawSizeKb = s.raw_size ? (s.raw_size / 1024).toFixed(1) : '—';
      const isVirtualized = s.virtualized === 1 || s.virtualized === true;
      const hasAutoLogin = s.auto_login === 1 || s.auto_login === true;
      const hasAntiTamper = s.anti_tamper === 1 || s.anti_tamper === true;

      return `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-5 hover:border-white/[0.15] transition-all group" data-script-id="${escapeHtml(s.id)}" data-app-id="${escapeHtml(s.app_id)}">
          <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            
            <!-- LEFT: INFO & BADGES -->
            <div class="flex items-start gap-3.5 min-w-0">
              <div class="w-12 h-12 rounded-2xl bg-gradient-to-br from-brand-blue/20 to-emerald-500/20 border border-white/10 flex items-center justify-center text-xl shrink-0 group-hover:scale-105 transition-transform">
                <i class="bi bi-shield-lock-fill text-brand-blue"></i>
              </div>
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <h3 class="text-sm font-bold text-white truncate">${escapeHtml(title)}</h3>
                  <span class="px-2 py-0.5 rounded-lg bg-white/[0.06] border border-white/10 text-secondary font-mono text-[10px] font-semibold">${escapeHtml(s.app_id)}</span>
                  <span class="px-2 py-0.5 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[10px] font-bold flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                    <span>Cloud Loader</span>
                  </span>
                </div>

                <div class="flex flex-wrap items-center gap-2 mt-2 text-[11px] text-secondary">
                  <span>Updated: <span class="text-white">${escapeHtml(updatedDate)}</span></span>
                  <span class="text-white/20">•</span>
                  <span>Application: <span class="text-white">${escapeHtml(s.app_name || s.app_id)}</span></span>
                  <span class="text-white/20">•</span>
                  <span>Size: <span class="text-emerald-400 font-mono">${protSizeKb} KB</span></span>
                  ${rawSizeKb !== '—' ? `<span class="text-white/40 font-mono">(${rawSizeKb} KB source)</span>` : ''}
                </div>

                <div class="flex flex-wrap items-center gap-1.5 mt-2.5">
                  <span class="px-2 py-0.5 rounded-md ${isVirtualized ? 'bg-purple-500/15 border-purple-500/30 text-purple-300' : 'bg-white/[0.04] border-white/10 text-secondary'} border text-[10px] font-mono">
                    ${isVirtualized ? '<i class="bi bi-lightning-charge-fill text-amber-400 mr-1"></i> XOR-Bytecode' : '<i class="bi bi-shield-check text-emerald-400 mr-1"></i> Auth-Wrap'}
                  </span>
                  ${hasAutoLogin ? `
                    <span class="px-2 py-0.5 rounded-md bg-blue-500/15 border border-blue-500/30 text-blue-300 text-[10px] font-mono">
                      <i class="bi bi-key-fill text-amber-400 mr-1"></i> Auto-Login
                    </span>
                  ` : ''}
                  ${hasAntiTamper ? `
                    <span class="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[10px] font-mono">
                      <i class="bi bi-shield-lock-fill text-rose-400 mr-1"></i> Anti-Tamper
                    </span>
                  ` : ''}
                </div>
              </div>
            </div>

            <!-- RIGHT: ACTIONS -->
            <div class="flex flex-wrap items-center gap-2 w-full lg:w-auto justify-end">
              <button type="button" class="btn-copy-card-loadstring px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-white font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer shadow-lg active:scale-95" data-loadstring="${encodeURIComponent(loadstringCode)}" title="Copy 1-Click Loadstring">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
                <span>Copy Loadstring</span>
              </button>

              <button type="button" class="btn-edit-protected-script px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer" data-app-id="${escapeHtml(s.app_id)}" title="Open in generator">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                <span>Edit</span>
              </button>

              <button type="button" class="btn-download-card-lua px-3 py-2 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer" data-app-id="${escapeHtml(s.app_id)}" data-title="${encodeURIComponent(title)}" title="Download encrypted .lua file">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>.lua</span>
              </button>

              <button type="button" class="btn-delete-protected-script p-2 rounded-xl bg-white/[0.02] hover:bg-red-500/10 border border-white/5 hover:border-red-500/30 text-secondary hover:text-red-400 transition-colors cursor-pointer" data-script-id="${escapeHtml(s.id)}" data-app-id="${escapeHtml(s.app_id)}" data-title="${encodeURIComponent(title)}" title="Delete from cloud">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>
              </button>
            </div>

          </div>

          <!-- LOADSTRING PREVIEW BAR -->
          <div class="mt-4 pt-3.5 border-t border-white/[0.05] flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div class="text-[10px] text-secondary font-mono uppercase whitespace-nowrap shrink-0">1-Click Loadstring:</div>
            <div class="flex-1 min-w-0 bg-[#08080c] border border-white/10 rounded-xl px-3 py-1.5 flex items-center justify-between gap-2">
              <span class="font-mono text-[11px] text-emerald-400 truncate select-all">${escapeHtml(loadstringCode)}</span>
              <button type="button" class="btn-inline-copy-loadstring text-secondary hover:text-white p-1 rounded transition-colors shrink-0 cursor-pointer" data-loadstring="${encodeURIComponent(loadstringCode)}" title="Copy Link">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>
              </button>
            </div>
            <a href="${escapeHtml(s.cloudUrl)}" target="_blank" class="px-2.5 py-1.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-secondary hover:text-white text-[11px] font-mono flex items-center justify-center gap-1 transition-colors shrink-0" title="Open raw source">
              <span>Raw</span>
              <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
            </a>
          </div>
        </div>
      `;
    }).join('');

    bindProtectedScriptsItemEvents();
  }

  function bindProtectedScriptsItemEvents() {
    document.querySelectorAll('.btn-copy-card-loadstring, .btn-inline-copy-loadstring').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const loadstr = decodeURIComponent(btn.dataset.loadstring || '');
        if (!loadstr) return;
        navigator.clipboard.writeText(loadstr).then(() => {
          showToast('1-Click Loadstring copied to clipboard!', 'success');
        }).catch(() => {
          showToast('Failed to copy', 'error');
        });
      });
    });

    document.querySelectorAll('.btn-download-card-lua').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const appId = btn.dataset.appId;
        const title = decodeURIComponent(btn.dataset.title || '');
        downloadScriptFile(appId, title);
      });
    });

    document.querySelectorAll('.btn-edit-protected-script').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const appId = btn.dataset.appId;
        editProtectedScript(appId);
      });
    });

    document.querySelectorAll('.btn-delete-protected-script').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const scriptId = btn.dataset.scriptId || btn.dataset.appId;
        const title = decodeURIComponent(btn.dataset.title || 'Script');
        deleteProtectedScriptItem(scriptId, title);
      });
    });
  }

  async function downloadScriptFile(appId, title) {
    try {
      const res = await apiFetch(`/api/v1/roblox/protected/${appId}`);
      if (!res || !res.script || !res.script.protected_code) {
        throw new Error('Script code not found in database');
      }
      const code = res.script.protected_code;
      const cleanTitle = (title || res.script.title || 'protected_script').replace(/[^a-zA-Z0-9_\-]/g, '_');
      const blob = new Blob([code], { type: 'text/plain;charset=utf-8' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${cleanTitle}.lua`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      showToast(`File ${cleanTitle}.lua downloaded!`, 'success');
    } catch (err) {
      showToast('Download error: ' + err.message, 'error');
    }
  }

  async function editProtectedScript(appId) {
    switchProtectorSubView('generator');
    const appSelect = document.getElementById('protector-app-select');
    const appTitleInput = document.getElementById('protector-app-title');
    const inputCode = document.getElementById('protector-input-code');
    const outputCode = document.getElementById('protector-output-code');
    const charsStat = document.getElementById('protector-stats-chars');
    const linesStat = document.getElementById('protector-stats-lines');
    const statusBadge = document.getElementById('protector-status-badge');

    if (appSelect) {
      appSelect.value = appId;
    }

    try {
      const res = await apiFetch(`/api/v1/roblox/protected/${appId}`);
      if (res && res.script) {
        const s = res.script;
        if (appTitleInput) appTitleInput.value = s.title || '';
        if (inputCode && s.raw_code) {
          inputCode.value = s.raw_code;
          if (charsStat) charsStat.textContent = s.raw_code.length;
          if (linesStat) linesStat.textContent = s.raw_code.split(/\r?\n/).length;
        }
        if (s.protected_code) {
          protectorState.protectedCode = s.protected_code;
          const origin = window.location.origin || 'https://unoauth.su';
          protectorState.cloudLoadstring = `loadstring(game:HttpGet("${origin}/api/v1/roblox/raw/${s.app_id}"))()`;
          if (outputCode) {
            outputCode.value = protectorState.activeTab === 'loadstring' ? protectorState.cloudLoadstring : protectorState.protectedCode;
          }
          if (statusBadge) {
            statusBadge.innerHTML = '<i class="bi bi-cloud-check mr-1"></i> In Cloud (LarpShield)';
            statusBadge.className = 'text-[11px] font-mono text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20';
          }
        }
        if (document.getElementById('protector-opt-autologin')) {
          document.getElementById('protector-opt-autologin').checked = s.auto_login === 1 || s.auto_login === true;
        }
        if (document.getElementById('protector-opt-virtualize')) {
          document.getElementById('protector-opt-virtualize').checked = s.virtualized === 1 || s.virtualized === true;
        }
        if (document.getElementById('protector-opt-antitamper')) {
          document.getElementById('protector-opt-antitamper').checked = s.anti_tamper === 1 || s.anti_tamper === true;
        }
        showToast(`Script "${s.title || appId}" opened in generator`, 'info');
      }
    } catch (e) {
      console.warn('Error loading script for editing:', e);
    }
  }

  async function deleteProtectedScriptItem(scriptId, title) {
    if (!confirm(`Delete protected script "${title}" from cloud?`)) {
      return;
    }
    try {
      await apiFetch(`/api/v1/roblox/protected/${scriptId}`, { method: 'DELETE' });
      showToast(`Script "${title}" deleted from cloud`, 'success');
      await loadProtectedScriptsList();
    } catch (err) {
      showToast('Delete error: ' + err.message, 'error');
    }
  }

  async function loadEntitlementsView() {
    const container = document.getElementById('entitlements-content');
    if (!container) return;

    container.innerHTML = `
      <div class="py-12 text-center text-secondary">
        <div class="animate-spin inline-block w-6 h-6 border-2 border-accent-purple border-t-transparent rounded-full mb-2"></div>
        <div class="text-xs">Loading entitlements...</div>
      </div>
    `;

    try {
      await ensureApplicationsLoaded();
      const res = await apiFetch('/api/entitlements');
      const items = res.data || [];

      if (items.length === 0) {
        container.innerHTML = `
          <div class="py-12 text-center text-secondary">
            <div class="text-3xl mb-2 text-emerald-400"><i class="bi bi-shield-check"></i></div>
            <div class="text-sm font-semibold text-white">No entitlements created yet</div>
            <div class="text-xs text-secondary mt-1">Create feature flags for modular access control</div>
            <button id="btn-create-first-entitlement" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold text-white mt-4 inline-flex items-center gap-1.5 cursor-pointer">
              <span>+ Create Entitlement</span>
            </button>
          </div>
        `;
        document.getElementById('btn-create-first-entitlement')?.addEventListener('click', openCreateEntitlementModal);
        return;
      }

      container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          ${items.map(e => {
            const appObj = state.applications.find(a => a.id === e.app_id);
            const appDisplayName = e.app_name || (appObj ? appObj.name : 'Application');

            return `
              <div class="p-5 rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-accent-purple/30 transition-all flex flex-col justify-between" data-entitlement-id="${e.id}">
                <div>
                  <div class="flex items-center justify-between gap-2 mb-3">
                    <span class="px-2.5 py-0.5 rounded-lg bg-accent-purple/15 border border-accent-purple/30 text-accent-purple font-mono font-bold text-xs truncate max-w-[200px]">${escapeHtml(e.feature_key)}</span>
                    <span class="text-[10px] text-secondary font-mono px-2 py-0.5 rounded bg-white/[0.04] border border-white/5">${escapeHtml(e.plan_level || 'All')}</span>
                  </div>

                  <h4 class="text-sm font-bold text-white mb-1">${escapeHtml(e.name)}</h4>
                  <p class="text-xs text-secondary mb-3 line-clamp-2">${escapeHtml(e.description || 'No description')}</p>
                </div>

                <div class="pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 mt-2">
                  <div class="text-[10px] text-secondary truncate">
                    Application: <b class="text-white">${escapeHtml(appDisplayName)}</b>
                  </div>
                  <div class="flex items-center gap-1.5">
                    <button class="btn-copy-ent-code p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] text-secondary hover:text-white transition-colors cursor-pointer" title="Copy C++/C# check" data-key="${escapeHtml(e.feature_key)}">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    </button>
                    <button class="btn-delete-entitlement p-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-400 transition-colors cursor-pointer" title="Delete entitlement" data-id="${e.id}" data-name="${escapeHtml(e.name)}">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                    </button>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      container.querySelectorAll('.btn-copy-ent-code').forEach(btn => {
        btn.onclick = () => {
          const key = btn.getAttribute('data-key');
          navigator.clipboard.writeText(`auth.HasEntitlement("${key}")`);
          showToast(`Copied auth.HasEntitlement("${key}")!`, 'success');
        };
      });

      container.querySelectorAll('.btn-delete-entitlement').forEach(btn => {
        btn.onclick = () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          showConfirmDialog(
            'Delete Entitlement',
            `Delete entitlement "${name}"? Clients with this flag will lose access.`,
            async () => {
              try {
                await apiFetch(`/api/entitlements/${id}`, { method: 'DELETE' });
                showToast(`Entitlement "${name}" deleted`, 'success');
                loadEntitlementsView();
              } catch (e) {
                showToast(e.message, 'error');
              }
            }
          );
        };
      });

    } catch (e) {
      container.innerHTML = `
        <div class="py-8 text-center text-accent-crimson text-xs">
          Error loading entitlements: ${escapeHtml(e.message)}
        </div>
      `;
    }
  }

  async function loadApiKeysView() {
    const tbody = document.getElementById('api-keys-table-body');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-secondary">Loading API keys...</td></tr>`;

    try {
      const res = await apiFetch('/api/api-keys');
      const keys = res.data || [];

      if (keys.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" class="py-12 text-center text-secondary">
              <div class="text-3xl mb-2 text-amber-400"><i class="bi bi-key"></i></div>
              <div class="text-sm font-semibold text-white">No API keys created</div>
              <div class="text-xs text-secondary mt-1">Create your first API key</div>
              <button id="btn-create-first-api-key" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold text-white mt-4 inline-flex items-center gap-1.5">
                <span>+ Create API Key</span>
              </button>
            </td>
          </tr>
        `;
        const btnFirst = document.getElementById('btn-create-first-api-key');
        if (btnFirst) btnFirst.addEventListener('click', openCreateApiKeyModal);
        setupApiKeyStaticEvents();
        return;
      }

      tbody.innerHTML = keys.map(k => {
        let statusBadge = '';
        if (k.status === 'active') {
          statusBadge = `<span class="px-2 py-0.5 rounded-full bg-accent-security/15 text-accent-security border border-accent-security/30 font-bold text-[10px]">АКТИВЕН</span>`;
        } else if (k.status === 'revoked') {
          statusBadge = `<span class="px-2 py-0.5 rounded-full bg-accent-crimson/15 text-accent-crimson border border-accent-crimson/30 font-bold text-[10px]">ОТОЗВАН</span>`;
        } else if (k.status === 'expired') {
          statusBadge = `<span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-amber-400 border border-amber-500/30 font-bold text-[10px]">ИСТЕК</span>`;
        } else {
          statusBadge = `<span class="px-2 py-0.5 rounded-full bg-white/10 text-secondary border border-white/20 font-bold text-[10px]">${escapeHtml(k.status)}</span>`;
        }

        const scopesList = Array.isArray(k.scopes) ? k.scopes : [];
        let scopesHtml = '';
        if (scopesList.includes('*')) {
          scopesHtml = `<span class="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold text-[10px]">Full Access (*)</span>`;
        } else {
          scopesHtml = scopesList.slice(0, 3).map(s => `<span class="px-1.5 py-0.5 rounded bg-white/[0.06] text-white/90 border border-white/10 text-[10px] mr-1 mb-1 inline-block">${escapeHtml(s)}</span>`).join('');
          if (scopesList.length > 3) {
            scopesHtml += `<span class="px-1.5 py-0.5 rounded bg-brand-blue/20 text-brand-blue text-[10px] font-bold" title="${escapeHtml(scopesList.join(', '))}">+${scopesList.length - 3}</span>`;
          }
        }

        const createdDate = k.created_at ? new Date(k.created_at).toLocaleDateString() : '—';
        const expiresDate = k.expires_at ? new Date(k.expires_at).toLocaleDateString() : 'Never';
        const lastUsed = k.last_used_at ? `${new Date(k.last_used_at).toLocaleDateString()} ${new Date(k.last_used_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : 'Never';

        return `
          <tr class="hover:bg-white/[0.02] transition-colors">
            <td class="py-3 px-4">
              <div class="font-bold text-white">${escapeHtml(k.name || 'API Key')}</div>
              <div class="text-[11px] text-brand-blue flex items-center gap-1.5 mt-0.5">
                <span>${escapeHtml(k.prefix || 'uno_live_...')}</span>
                <button class="btn-copy-prefix text-secondary hover:text-white" data-prefix="${escapeHtml(k.prefix)}" title="Copy prefix"><i class="bi bi-clipboard"></i></button>
              </div>
            </td>
            <td class="py-3 px-4">
              <div class="flex flex-wrap items-center">${scopesHtml}</div>
            </td>
            <td class="py-3 px-4 text-secondary text-[11px]">
              ${k.rate_limit || 60} req/min
            </td>
            <td class="py-3 px-4">
              ${statusBadge}
            </td>
            <td class="py-3 px-4 text-[11px]">
              <div class="text-white/90">${createdDate}</div>
              <div class="text-secondary text-[10px]">Until: ${expiresDate}</div>
            </td>
            <td class="py-3 px-4 text-[11px] text-secondary">
              ${lastUsed}
            </td>
            <td class="py-3 px-4 text-right">
              <div class="flex items-center justify-end gap-1.5">
                <button class="btn-rotate-key px-2.5 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 border border-white/10 text-white text-[11px] flex items-center gap-1 transition-colors" data-id="${k.id}" data-name="${escapeHtml(k.name)}" title="Rotate key">
                  <span><i class="bi bi-arrow-repeat"></i></span>
                  <span class="hidden sm:inline">Rotate</span>
                </button>
                ${k.status === 'active' ? `
                  <button class="btn-revoke-key px-2.5 py-1.5 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/20 text-amber-300 text-[11px] flex items-center gap-1 transition-colors" data-id="${k.id}" data-name="${escapeHtml(k.name)}" title="Revoke key">
                    <span><i class="bi bi-slash-circle"></i></span>
                    <span class="hidden sm:inline">Revoke</span>
                  </button>
                ` : ''}
                <button class="btn-delete-key px-2 py-1.5 rounded-lg bg-accent-crimson/10 hover:bg-accent-crimson/20 border border-accent-crimson/20 text-accent-crimson text-[11px] transition-colors" data-id="${k.id}" data-name="${escapeHtml(k.name)}" title="Delete key">
                  <span><i class="bi bi-trash3"></i></span>
                </button>
              </div>
            </td>
          </tr>
        `;
      }).join('');

      bindApiKeyActionButtons();
      setupApiKeyStaticEvents();

    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-accent-crimson font-medium">Error loading API keys: ${e.message}</td></tr>`;
    }
  }

  let apiKeyEventsConfigured = false;
  function setupApiKeyStaticEvents() {
    if (apiKeyEventsConfigured) return;
    apiKeyEventsConfigured = true;

    const btnOpenCreate = document.getElementById('btn-open-create-api-key');
    if (btnOpenCreate) btnOpenCreate.addEventListener('click', openCreateApiKeyModal);

    const btnRefresh = document.getElementById('btn-refresh-api-keys');
    if (btnRefresh) btnRefresh.addEventListener('click', () => loadApiKeysView());

    const btnCloseCreate = document.getElementById('btn-close-create-api-key-modal');
    if (btnCloseCreate) btnCloseCreate.addEventListener('click', closeCreateApiKeyModal);

    const btnCancelCreate = document.getElementById('btn-cancel-create-api-key');
    if (btnCancelCreate) btnCancelCreate.addEventListener('click', closeCreateApiKeyModal);

    const btnCloseShow = document.getElementById('btn-close-show-api-key');
    if (btnCloseShow) btnCloseShow.addEventListener('click', closeShowApiKeyModal);

    const btnCopyRaw = document.getElementById('btn-copy-displayed-raw-key');
    if (btnCopyRaw) {
      btnCopyRaw.addEventListener('click', () => {
        const input = document.getElementById('input-displayed-raw-key');
        if (input && input.value) {
          navigator.clipboard.writeText(input.value);
          showToast('API key copied to clipboard', 'success');
        }
      });
    }

    // Scope preset buttons
    const btnPresetAll = document.getElementById('btn-scope-preset-all');
    if (btnPresetAll) {
      btnPresetAll.addEventListener('click', () => {
        document.querySelectorAll('input[name="api_scope"]').forEach(cb => { cb.checked = true; });
      });
    }

    const btnPresetRo = document.getElementById('btn-scope-preset-ro');
    if (btnPresetRo) {
      btnPresetRo.addEventListener('click', () => {
        document.querySelectorAll('input[name="api_scope"]').forEach(cb => {
          cb.checked = cb.value.endsWith(':read');
        });
      });
    }

    const btnPresetLic = document.getElementById('btn-scope-preset-lic');
    if (btnPresetLic) {
      btnPresetLic.addEventListener('click', () => {
        document.querySelectorAll('input[name="api_scope"]').forEach(cb => {
          cb.checked = cb.value.startsWith('licenses:') || cb.value === 'apps:read';
        });
      });
    }

    // Form submit
    const formCreate = document.getElementById('form-create-api-key');
    if (formCreate) {
      formCreate.addEventListener('submit', async (e) => {
        e.preventDefault();
        const name = (document.getElementById('input-api-key-name')?.value || '').trim();
        const expiryDays = parseInt(document.getElementById('select-api-key-expiry')?.value, 10) || null;
        const rateLimit = parseInt(document.getElementById('select-api-key-rate-limit')?.value, 10) || 60;

        const checkedScopes = Array.from(document.querySelectorAll('input[name="api_scope"]:checked')).map(cb => cb.value);

        if (checkedScopes.length === 0) {
          showToast('Select at least one scope', 'error');
          return;
        }

        try {
          const res = await apiFetch('/api/api-keys', {
            method: 'POST',
            body: JSON.stringify({
              name,
              scopes: checkedScopes,
              expiresInDays: expiryDays,
              rateLimit
            })
          });

          closeCreateApiKeyModal();
          showToast('API key created', 'success');

          if (res.key && res.key.key) {
            openShowApiKeyModal(res.key.name, res.key.prefix, res.key.key, 'Created New API Key');
          }

          loadApiKeysView();
        } catch (err) {
          showToast(`Error creating key: ${err.message}`, 'error');
        }
      });
    }
  }

  function openCreateApiKeyModal() {
    const modal = document.getElementById('modal-create-api-key');
    if (!modal) return;
    const inputName = document.getElementById('input-api-key-name');
    if (inputName) inputName.value = '';
    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }

  function closeCreateApiKeyModal() {
    const modal = document.getElementById('modal-create-api-key');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
  }

  function openShowApiKeyModal(name, prefix, rawKey, title = 'Save your API Key') {
    const modal = document.getElementById('modal-show-api-key');
    if (!modal) return;
    const titleEl = document.getElementById('show-key-modal-title');
    const nameLabel = document.getElementById('show-key-name-label');
    const prefixLabel = document.getElementById('show-key-prefix-label');
    const inputKey = document.getElementById('input-displayed-raw-key');

    if (titleEl) titleEl.textContent = title;
    if (nameLabel) nameLabel.textContent = name || 'API Key';
    if (prefixLabel) prefixLabel.textContent = prefix || '';
    if (inputKey) inputKey.value = rawKey || '';

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }

  function closeShowApiKeyModal() {
    const modal = document.getElementById('modal-show-api-key');
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
    const inputKey = document.getElementById('input-displayed-raw-key');
    if (inputKey) inputKey.value = '';
  }

  function bindApiKeyActionButtons() {
    // Copy prefix
    document.querySelectorAll('.btn-copy-prefix').forEach(btn => {
      btn.addEventListener('click', (e) => {
        const prefix = e.currentTarget.getAttribute('data-prefix');
        if (prefix) {
          navigator.clipboard.writeText(prefix);
          showToast(`Prefix ${prefix} copied`, 'success');
        }
      });
    });

    // Rotate key
    document.querySelectorAll('.btn-rotate-key').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const keyId = e.currentTarget.getAttribute('data-id');
        const keyName = e.currentTarget.getAttribute('data-name') || 'key';
        if (!confirm(`Rotate API key "${keyName}"?\n\nThe previous key will stop working immediately.`)) {
          return;
        }

        try {
          const res = await apiFetch(`/api/api-keys/${keyId}/rotate`, { method: 'POST', body: JSON.stringify({}) });
          showToast('Key rotated successfully', 'success');
          if (res.key && res.key.key) {
            openShowApiKeyModal(res.key.name, res.key.prefix, res.key.key, 'Key rotated successfully');
          }
          loadApiKeysView();
        } catch (err) {
          showToast(`Rotation error: ${err.message}`, 'error');
        }
      });
    });

    // Revoke key
    document.querySelectorAll('.btn-revoke-key').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const keyId = e.currentTarget.getAttribute('data-id');
        const keyName = e.currentTarget.getAttribute('data-name') || 'key';
        if (!confirm(`Revoke API key "${keyName}"?\n\nAccess with this key will be blocked immediately.`)) {
          return;
        }

        try {
          await apiFetch(`/api/api-keys/${keyId}/revoke`, { method: 'POST' });
          showToast('API key revoked', 'success');
          loadApiKeysView();
        } catch (err) {
          showToast(`Revoke error: ${err.message}`, 'error');
        }
      });
    });

    // Delete key
    document.querySelectorAll('.btn-delete-key').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        const keyId = e.currentTarget.getAttribute('data-id');
        const keyName = e.currentTarget.getAttribute('data-name') || 'key';
        if (!confirm(`Delete API key "${keyName}"?`)) {
          return;
        }

        try {
          await apiFetch(`/api/api-keys/${keyId}`, { method: 'DELETE' });
          showToast('API key deleted', 'success');
          loadApiKeysView();
        } catch (err) {
          showToast(`Delete error: ${err.message}`, 'error');
        }
      });
    });
  }

  let auditSearchTimeout = null;
  let auditActionsLoaded = false;

  async function loadLogsView(page = 1) {
    state.auditPagination.page = page;

    // Load stats in parallel
    loadAuditStatsKPIs();

    // Populate actions dropdown once
    if (!auditActionsLoaded) {
      loadAuditActionsDropdown();
    }

    const tbody = document.getElementById('audit-table-body');
    if (!tbody) return;

    tbody.innerHTML = `<tr><td colspan="7" class="py-8 text-center text-secondary">Loading audit log...</td></tr>`;

    try {
      // Calculate date filters
      let startDate = null;
      let endDate = null;
      const now = new Date();
      if (state.auditFilters.dateRange === 'today') {
        const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        startDate = start.toISOString();
      } else if (state.auditFilters.dateRange === '7days') {
        const start = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        startDate = start.toISOString();
      } else if (state.auditFilters.dateRange === '30days') {
        const start = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        startDate = start.toISOString();
      }

      const params = new URLSearchParams({
        page: state.auditPagination.page,
        limit: state.auditPagination.limit,
        action: state.auditFilters.action || 'all',
        targetType: state.auditFilters.targetType || 'all',
        search: state.auditFilters.search || ''
      });
      if (startDate) params.append('startDate', startDate);
      if (endDate) params.append('endDate', endDate);

      const res = await apiFetch(`/api/audit-logs?${params.toString()}`);
      const logs = res.data || [];
      const pagination = res.pagination || { total: logs.length, page: 1, limit: state.auditPagination.limit, totalPages: 1 };

      state.auditPagination = pagination;

      renderAuditTable(logs);
      renderAuditPagination(pagination);
      setupAuditFilterEvents();

    } catch (e) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-accent-crimson font-medium">Error loading audit log: ${e.message}</td></tr>`;
    }
  }

  async function loadAuditStatsKPIs() {
    try {
      const stats = await apiFetch('/api/audit-logs/stats');
      const elTotal = document.getElementById('audit-kpi-total');
      const elSuccess = document.getElementById('audit-kpi-auth-success');
      const elFailed = document.getElementById('audit-kpi-auth-failed');
      const elLics = document.getElementById('audit-kpi-licenses');

      if (elTotal) elTotal.textContent = stats.totalEvents ?? '—';
      if (elSuccess) elSuccess.textContent = stats.authSuccessCount ?? '—';
      if (elFailed) elFailed.textContent = stats.authFailedCount ?? '—';
      if (elLics) elLics.textContent = stats.licensesEventCount ?? '—';
    } catch (_) {}
  }

  async function loadAuditActionsDropdown() {
    try {
      const res = await apiFetch('/api/audit-logs/actions');
      const actions = res.data || [];
      const select = document.getElementById('audit-filter-action');
      if (select) {
        select.innerHTML = '<option value="all">All Actions</option>';
        actions.forEach(act => {
          const opt = document.createElement('option');
          opt.value = act;
          opt.textContent = act;
          if (state.auditFilters.action === act) opt.selected = true;
          select.appendChild(opt);
        });
        auditActionsLoaded = true;
      }
    } catch (_) {}
  }

  function getActionBadgeHtml(action) {
    let colorClass = 'bg-brand-blue/15 text-brand-blue border-brand-blue/30';
    let icon = '<i class="bi bi-activity"></i>';

    if (action.includes('success') || action.includes('created') || action.includes('activated') || action.includes('extended')) {
      colorClass = 'bg-accent-security/15 text-accent-security border-accent-security/30';
      icon = '<i class="bi bi-check-lg"></i>';
    } else if (action.includes('failure') || action.includes('failed') || action.includes('deleted') || action.includes('revoked') || action.includes('blacklist_added')) {
      colorClass = 'bg-accent-crimson/15 text-accent-crimson border-accent-crimson/30';
      icon = '<i class="bi bi-x-lg"></i>';
    } else if (action.includes('mfa') || action.includes('password') || action.includes('key')) {
      colorClass = 'bg-accent-purple/15 text-accent-purple border-accent-purple/30';
      icon = '<i class="bi bi-shield-lock-fill"></i>';
    } else if (action.includes('reset') || action.includes('rotated') || action.includes('logout') || action.includes('settings')) {
      colorClass = 'bg-amber-500/15 text-amber-400 border-amber-500/30';
      icon = '<i class="bi bi-arrow-repeat"></i>';
    }

    return `<span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold border ${colorClass}"><span>${icon}</span><span>${action}</span></span>`;
  }

  function getTargetBadgeHtml(targetType, targetId) {
    if (!targetType) return '<span class="text-secondary">—</span>';
    const cleanType = targetType.toUpperCase();
    const shortId = targetId ? (targetId.length > 18 ? targetId.slice(0, 16) + '...' : targetId) : '';
    return `<div class="flex items-center gap-1.5"><span class="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[10px] text-secondary uppercase">${cleanType}</span>${shortId ? `<span class="text-white font-mono text-[11px]" title="${targetId}">${shortId}</span>` : ''}</div>`;
  }

  function renderAuditTable(logs) {
    const tbody = document.getElementById('audit-table-body');
    if (!tbody) return;

    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-12 text-center text-secondary text-xs">No events found. Adjust filters.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map(log => {
      const dateObj = new Date(log.timestamp);
      const timeStr = dateObj.toLocaleTimeString();
      const dateStr = dateObj.toLocaleDateString();
      const actorLabel = log.actor_name || log.actor || (log.actor_role === 'admin' ? 'Admin' : 'System');
      const actorRole = log.actor_role || 'user';
      const hasMeta = log.metadata && Object.keys(log.metadata).length > 0;
      const metaJsonStr = hasMeta ? encodeURIComponent(JSON.stringify(log.metadata)) : '';
      const logJsonStr = encodeURIComponent(JSON.stringify(log));

      return `
        <tr class="hover:bg-white/[0.02] transition-colors group">
          <td class="py-3 px-3 whitespace-nowrap text-secondary text-[11px]" title="${log.timestamp}">
            <div class="text-white font-medium">${timeStr}</div>
            <div class="text-[10px] text-secondary/80">${dateStr}</div>
          </td>
          <td class="py-3 px-3 whitespace-nowrap">
            <div class="flex items-center gap-2">
              <div class="w-6 h-6 rounded-full bg-white/[0.06] border border-white/10 flex items-center justify-center text-[10px] font-bold text-brand-blue flex-shrink-0">
                ${actorLabel.slice(0, 2).toUpperCase()}
              </div>
              <div>
                <div class="text-white text-xs font-medium">${actorLabel}</div>
                <div class="text-[10px] text-secondary uppercase font-mono">${actorRole}</div>
              </div>
            </div>
          </td>
          <td class="py-3 px-3 whitespace-nowrap">
            ${getActionBadgeHtml(log.action)}
          </td>
          <td class="py-3 px-3 whitespace-nowrap">
            ${getTargetBadgeHtml(log.target_type, log.target_id)}
          </td>
          <td class="py-3 px-3 whitespace-nowrap text-secondary text-[11px]">
            <div class="text-white/80 font-mono">${log.ip || '127.0.0.1'}</div>
            <div class="text-[10px] text-secondary truncate max-w-[140px]" title="${log.user_agent || 'Unknown'}">${log.user_agent || '—'}</div>
          </td>
          <td class="py-3 px-3 text-xs text-white/90 leading-normal max-w-xs break-words">
            ${log.details || '—'}
          </td>
          <td class="py-3 px-3 text-right whitespace-nowrap">
            ${hasMeta ? `
              <button class="btn-view-audit-meta px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-brand-blue/20 hover:text-brand-blue border border-white/10 text-[11px] font-semibold text-secondary transition-all" data-log="${logJsonStr}">
                { } JSON
              </button>
            ` : `
              <span class="text-secondary/40 text-[11px]">—</span>
            `}
          </td>
        </tr>
      `;
    }).join('');

    // Attach click handlers to metadata buttons
    tbody.querySelectorAll('.btn-view-audit-meta').forEach(btn => {
      btn.addEventListener('click', () => {
        try {
          const logData = JSON.parse(decodeURIComponent(btn.getAttribute('data-log')));
          openAuditMetadataModal(logData);
        } catch (e) {
          console.error('Failed to open metadata:', e);
        }
      });
    });
  }

  function renderAuditPagination(pagination) {
    const container = document.getElementById('audit-pagination');
    if (!container) return;

    const { page, totalPages, total, limit } = pagination;
    const from = total > 0 ? (page - 1) * limit + 1 : 0;
    const to = Math.min(page * limit, total);

    container.innerHTML = `
      <div class="text-xs text-secondary font-mono">
        Showing <span class="text-white font-bold">${from}–${to}</span> of <span class="text-white font-bold">${total}</span> entries
      </div>
      <div class="flex items-center gap-1.5">
        <button id="btn-audit-prev" class="px-3 py-1.5 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-medium text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors" ${page <= 1 ? 'disabled' : ''}>
          ← Back
        </button>
        <span class="px-3 py-1.5 text-xs text-secondary font-mono">Page ${page} of ${totalPages || 1}</span>
        <button id="btn-audit-next" class="px-3 py-1.5 rounded-xl border border-white/10 bg-white/[0.04] text-xs font-medium text-white hover:bg-white/10 disabled:opacity-30 disabled:pointer-events-none transition-colors" ${page >= totalPages ? 'disabled' : ''}>
          Next →
        </button>
      </div>
    `;

    document.getElementById('btn-audit-prev')?.addEventListener('click', () => {
      if (page > 1) loadLogsView(page - 1);
    });

    document.getElementById('btn-audit-next')?.addEventListener('click', () => {
      if (page < totalPages) loadLogsView(page + 1);
    });
  }

  function openAuditMetadataModal(log) {
    const modal = document.getElementById('modal-audit-metadata');
    if (!modal) return;

    const subTitle = document.getElementById('audit-meta-subtitle');
    const preContent = document.getElementById('audit-meta-json-content');

    if (subTitle) {
      subTitle.textContent = `Log ID: ${log.id} • Action: ${log.action} • Time: ${log.timestamp}`;
    }

    const jsonObj = {
      id: log.id,
      action: log.action,
      timestamp: log.timestamp,
      actor: {
        id: log.actor_id,
        name: log.actor_name,
        role: log.actor_role
      },
      target: {
        type: log.target_type,
        id: log.target_id
      },
      client: {
        ip: log.ip,
        userAgent: log.user_agent
      },
      details: log.details,
      metadata: log.metadata || {}
    };

    const formattedJson = JSON.stringify(jsonObj, null, 2);
    if (preContent) {
      preContent.textContent = formattedJson;
    }

    const btnCopy = document.getElementById('btn-copy-audit-meta');
    if (btnCopy) {
      btnCopy.onclick = () => {
        navigator.clipboard.writeText(formattedJson).then(() => {
          showToast('JSON copied to clipboard', 'success');
        });
      };
    }

    const btnClose = document.getElementById('btn-close-audit-meta-modal');
    const btnDone = document.getElementById('btn-done-audit-meta');
    const closeHandler = () => {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    };
    if (btnClose) btnClose.onclick = closeHandler;
    if (btnDone) btnDone.onclick = closeHandler;

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
  }

  function setupAuditFilterEvents() {
    const searchInput = document.getElementById('audit-search-input');
    if (searchInput && !searchInput.dataset.initialized) {
      searchInput.dataset.initialized = 'true';
      searchInput.addEventListener('input', (e) => {
        clearTimeout(auditSearchTimeout);
        auditSearchTimeout = setTimeout(() => {
          state.auditFilters.search = e.target.value.trim();
          loadLogsView(1);
        }, 300);
      });
    }

    const actionSelect = document.getElementById('audit-filter-action');
    if (actionSelect && !actionSelect.dataset.initialized) {
      actionSelect.dataset.initialized = 'true';
      actionSelect.addEventListener('change', (e) => {
        state.auditFilters.action = e.target.value;
        loadLogsView(1);
      });
    }

    const targetSelect = document.getElementById('audit-filter-target');
    if (targetSelect && !targetSelect.dataset.initialized) {
      targetSelect.dataset.initialized = 'true';
      targetSelect.addEventListener('change', (e) => {
        state.auditFilters.targetType = e.target.value;
        loadLogsView(1);
      });
    }

    const dateSelect = document.getElementById('audit-filter-date');
    if (dateSelect && !dateSelect.dataset.initialized) {
      dateSelect.dataset.initialized = 'true';
      dateSelect.addEventListener('change', (e) => {
        state.auditFilters.dateRange = e.target.value;
        loadLogsView(1);
      });
    }

    const btnRefresh = document.getElementById('btn-refresh-audit-logs');
    if (btnRefresh && !btnRefresh.dataset.initialized) {
      btnRefresh.dataset.initialized = 'true';
      btnRefresh.addEventListener('click', () => {
        loadLogsView(state.auditPagination.page);
        showToast('Audit log refreshed', 'info');
      });
    }
  }

  async function loadBillingView() {
    const container = document.getElementById('billing-content');
    if (!container) return;

    container.innerHTML = `<div class="ua-loading"><span class="ua-spinner"></span><span>Loading billing…</span></div>`;

    try {
      const billing = await apiFetch('/api/billing');
      const plan = billing.plan || 'No Subscription';
      const isPaid = billing.status === 'active' && plan !== 'No Subscription' && plan !== 'none';
      const limits = billing.limits || {};

      container.innerHTML = `
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div class="ua-panel" style="padding:22px;">
            <div class="text-xs text-secondary">Current Plan</div>
            <div class="text-xl font-bold mt-1" style="color:var(--ua-ink)">${escapeHtml(plan)}</div>
            <div class="mt-2">
              ${isPaid
                ? '<span class="ua-pill ua-pill-ok"><span class="ua-dot ua-dot-ok"></span>Subscription Active</span>'
                : '<span class="ua-pill ua-pill-off">No Active Subscription</span>'}
            </div>
            <p class="ua-hint mt-3">
              ${isPaid
                ? 'Your active account plan.'
                : 'No active subscription.'}
            </p>
            <div class="ua-settings-actions">
              <a class="ua-btn ua-btn-primary" href="index.html#pricing">View Plans</a>
            </div>
          </div>

          <div class="ua-panel" style="padding:22px;">
            <div class="text-sm font-bold mb-3" style="color:var(--ua-ink)">Usage Limits</div>
            <div class="space-y-2.5 font-mono text-xs">
              <div class="flex justify-between text-secondary">
                <span>Applications:</span>
                <span style="color:var(--ua-ink)">${Number(limits.currentApplications || 0)} / ${Number(limits.maxApplications || 0)}</span>
              </div>
              <div class="flex justify-between text-secondary">
                <span>License Keys:</span>
                <span style="color:var(--ua-ink)">${Number(limits.currentLicenses || 0)} / ${Number(limits.maxLicenses || 0)}</span>
              </div>
              <div class="flex justify-between text-secondary">
                <span>API Requests:</span>
                <span style="color:var(--ua-ink)">${Number(limits.currentApiRequests || 0)} / ${Number(limits.maxApiRequests || 0)}</span>
              </div>
              <div class="pt-3 mt-2 border-t border-white/[0.06] text-[11px] font-sans">
                ${!isPaid ? `
                  <div class="text-amber-400 font-semibold mb-1 flex items-center gap-1.5"><i class="bi bi-exclamation-triangle-fill"></i> No Subscription:</div>
                  <div class="text-secondary leading-relaxed">Limited to 1 app and 20 keys.</div>
                ` : `
                  <div class="text-accent-security font-semibold mb-1 flex items-center gap-1.5"><i class="bi bi-check-circle-fill"></i> Full Access:</div>
                  <div class="text-secondary leading-relaxed">Extended limits and all sections unlocked.</div>
                `}
              </div>
            </div>
          </div>
        </div>
      `;
    } catch (e) {
      container.innerHTML = `
        <div class="ua-state ua-state-error">
          <div class="ua-state-icon text-amber-400"><i class="bi bi-exclamation-triangle-fill"></i></div>
          <div class="ua-state-title">Failed to load billing</div>
          <div class="ua-state-text">${escapeHtml(e.message || 'Unknown error')}</div>
          <div class="ua-state-actions">
            <button type="button" class="ua-btn ua-btn-soft" id="btn-retry-billing">Retry</button>
          </div>
        </div>`;
      document.getElementById('btn-retry-billing')?.addEventListener('click', () => loadBillingView());
    }
  }

  let activeDocTab = 'cpp';

  function loadDocumentationView() {
    const container = document.getElementById('documentation-content');
    if (!container) return;
    const activeApp = state.applications.find(a => a.id === state.activeAppId) || state.applications[0] || { slug: 'my-app', name: 'Your App', id: 'app_demo' };
    const hostOrigin = window.location.origin;

    container.innerHTML = `
      <div class="space-y-6 text-xs leading-relaxed">
        <!-- Top Documentation Navigation Tabs -->
        <div class="flex flex-wrap items-center gap-2 p-1.5 rounded-2xl bg-white/[0.03] border border-white/[0.08] w-fit">
          <button class="doc-tab-btn px-4 py-2 rounded-xl font-semibold transition-all cursor-pointer ${activeDocTab === 'cpp' ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' : 'text-secondary hover:text-white'}" data-tab="cpp">
            <i class="bi bi-shield-check mr-1.5"></i> C++ (WinHTTP)
          </button>
          <button class="doc-tab-btn px-4 py-2 rounded-xl font-semibold transition-all cursor-pointer ${activeDocTab === 'cs' ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' : 'text-secondary hover:text-white'}" data-tab="cs">
            <i class="bi bi-code-slash mr-1.5"></i> C# (.NET)
          </button>
          <button class="doc-tab-btn px-4 py-2 rounded-xl font-semibold transition-all cursor-pointer ${activeDocTab === 'python' ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' : 'text-secondary hover:text-white'}" data-tab="python">
            <i class="bi bi-terminal mr-1.5"></i> Python SDK
          </button>
          <button class="doc-tab-btn px-4 py-2 rounded-xl font-semibold transition-all cursor-pointer ${activeDocTab === 'lua' ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' : 'text-secondary hover:text-white'}" data-tab="lua">
            <i class="bi bi-play-circle mr-1.5"></i> Lua (Roblox)
          </button>
          <button class="doc-tab-btn px-4 py-2 rounded-xl font-semibold transition-all cursor-pointer ${activeDocTab === 'rest' ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' : 'text-secondary hover:text-white'}" data-tab="rest">
            <i class="bi bi-globe mr-1.5"></i> REST API v1
          </button>
          <button class="doc-tab-btn px-4 py-2 rounded-xl font-semibold transition-all cursor-pointer ${activeDocTab === 'tg' ? 'bg-brand-blue text-white shadow-lg shadow-brand-blue/20' : 'text-secondary hover:text-white'}" data-tab="tg">
            <i class="bi bi-telegram mr-1.5"></i> Telegram Commands
          </button>
        </div>

        <!-- C++ Tab -->
        <div class="doc-tab-content space-y-6 ${activeDocTab === 'cpp' ? '' : 'hidden'}" id="doc-tab-cpp">
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div class="flex items-center gap-2 mb-1">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-blue/15 text-brand-blue border border-brand-blue/30">Header-Only</span>
                <span class="text-white font-bold text-base">UnoAuth.hpp (C++11 / C++17 / C++20)</span>
              </div>
              <p class="text-secondary text-xs">Windows-ориентированная библиотека защиты: WinHTTP HTTPS клиент, анти-дамп, анти-отладка (PEB BeingDebugged + NtGlobalFlag), генерация HWID отпечатка и автообновления.</p>
            </div>
            <a href="/api/sdk/download?lang=cpp" download="UnoAuth.hpp" class="btn-apple-glow px-4 py-2.5 rounded-xl font-semibold text-xs text-white inline-flex items-center gap-2 cursor-pointer flex-shrink-0">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download UnoAuth.hpp</span>
            </a>
          </div>

          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-bold text-white text-xs">C++ Integration Example (Visual Studio / CMake / MinGW)</span>
              <button class="btn-copy-doc-code px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer"><i class="bi bi-clipboard mr-1"></i> Copy</button>
            </div>
            <pre class="p-4 rounded-2xl bg-black/60 font-mono text-[11px] text-brand-blue overflow-x-auto leading-relaxed border border-white/10"><code>#include &quot;UnoAuth.hpp&quot;
#include &lt;iostream&gt;

int main() {
    // 1. Инициализация SDK с адресом сервера и slug вашего приложения
    UnoAuth::Client auth(&quot;${hostOrigin}&quot;, &quot;${escapeHtml(activeApp.slug)}&quot;, &quot;&quot;);

    // 2. Авторизация по лицензионному ключу с автоматической привязкой HWID железа
    std::cout &lt;&lt; &quot;[LarpAuth] Signing in...&quot; &lt;&lt; std::endl;
    auto login = auth.Login(&quot;UNO-XXXX-XXXX-XXXX&quot;);

    if (!login.success) {
        std::cerr &lt;&lt; &quot;[Error] &quot; &lt;&lt; login.errorMessage &lt;&lt; std::endl;
        MessageBoxA(NULL, login.errorMessage.c_str(), &quot;UnoAuth Protection&quot;, MB_ICONERROR);
        return 1;
    }

    std::cout &lt;&lt; &quot;[OK] License active! Plan: &quot; &lt;&lt; login.plan &lt;&lt; std::endl;
    std::cout &lt;&lt; &quot;[OK] Expires: &quot; &lt;&lt; login.expiresAt &lt;&lt; std::endl;

    // 3. Проверка прав доступа (Entitlements / Feature Flags)
    if (auth.HasEntitlement(&quot;aimbot_pro&quot;)) {
        std::cout &lt;&lt; &quot;[Module] Aimbot PRO unlocked&quot; &lt;&lt; std::endl;
    }

    // 4. Проверка обновлений (Auto-Updater)
    auto update = auth.CheckUpdate(&quot;1.0.0&quot;);
    if (update.updateAvailable) {
        std::cout &lt;&lt; &quot;[Update] New version available: &quot; &lt;&lt; update.latestVersion &lt;&lt; std::endl;
        std::cout &lt;&lt; &quot;[Update] URL: &quot; &lt;&lt; update.downloadUrl &lt;&lt; std::endl;
        if (update.isMandatory) {
            MessageBoxA(NULL, &quot;Update required to continue!&quot;, &quot;Update Required&quot;, MB_ICONWARNING);
            ShellExecuteA(NULL, &quot;open&quot;, update.downloadUrl.c_str(), NULL, NULL, SW_SHOWNORMAL);
            return 0;
        }
    }

    // 5. Запуск основного функционала защищенного софта
    std::cout &lt;&lt; &quot;[App] Protected by LarpAuth!&quot; &lt;&lt; std::endl;
    return 0;
}</code></pre>
          </div>
        </div>

        <!-- C# Tab -->
        <div class="doc-tab-content space-y-6 ${activeDocTab === 'cs' ? '' : 'hidden'}" id="doc-tab-cs">
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div class="flex items-center gap-2 mb-1">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">Single-File</span>
                <span class="text-white font-bold text-base">UnoAuth.cs (.NET 6 / 7 / 8 / 9 & Framework 4.6+)</span>
              </div>
              <p class="text-secondary text-xs">Асинхронный C# клиент с защитой от отладки (Debugger.IsAttached + Win32 CheckRemoteDebuggerPresent), генерацией уникального SHA-256 HWID отпечатка и поддержкой прав доступа.</p>
            </div>
            <a href="/api/sdk/download?lang=cs" download="UnoAuth.cs" class="btn-apple-glow px-4 py-2.5 rounded-xl font-semibold text-xs text-white inline-flex items-center gap-2 cursor-pointer flex-shrink-0">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download UnoAuth.cs</span>
            </a>
          </div>

          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-bold text-white text-xs">C# Integration Example (WPF / WinForms / Console)</span>
              <button class="btn-copy-doc-code px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer"><i class="bi bi-clipboard mr-1"></i> Copy</button>
            </div>
            <pre class="p-4 rounded-2xl bg-black/60 font-mono text-[11px] text-emerald-400 overflow-x-auto leading-relaxed border border-white/10"><code>using System;
using System.Threading.Tasks;
using UnoAuth;

class Program
{
    static async Task Main(string[] args)
    {
        // 1. Инициализация клиента UnoAuth
        var client = new UnoAuthClient(&quot;${hostOrigin}&quot;, &quot;${escapeHtml(activeApp.slug)}&quot;);

        // 2. Login по ключу
        Console.WriteLine(&quot;[LarpAuth] Checking license...&quot;);
        var result = await client.LoginAsync(&quot;UNO-XXXX-XXXX-XXXX&quot;);

        if (!result.Success)
        {
            Console.ForegroundColor = ConsoleColor.Red;
            Console.WriteLine($&quot;[Error] {result.ErrorMessage}&quot;);
            return;
        }

        Console.ForegroundColor = ConsoleColor.Green;
        Console.WriteLine($&quot;[OK] License active! Customer: {result.CustomerName}, Plan: {result.Plan}&quot;);
        Console.ResetColor();

        // 3. Проверка прав доступа (Entitlements)
        if (client.HasEntitlement(&quot;radar_esp&quot;))
        {
            Console.WriteLine(&quot;[Entitlement] Radar ESP unlocked!&quot;);
        }

        // 4. Проверка обновлений
        var update = await client.CheckUpdateAsync(&quot;1.0.0&quot;);
        if (update.UpdateAvailable)
        {
            Console.WriteLine($&quot;[Update] Available v{update.LatestVersion}: {update.DownloadUrl}&quot;);
        }

        // Запуск полезной нагрузки софта
        RunProtectedPayload();
    }

    static void RunProtectedPayload()
    {
        Console.WriteLine(&quot;[App] Launched successfully!&quot;);
    }
}</code></pre>
          </div>
        </div>

        <!-- Python Tab -->
        <div class="doc-tab-content space-y-6 ${activeDocTab === 'python' ? '' : 'hidden'}" id="doc-tab-python">
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div class="flex items-center gap-2 mb-1">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-amber-500/15 text-amber-400 border border-amber-500/30">Python 3.8+</span>
                <span class="text-white font-bold text-base">license_sdk.py (Enterprise Zero-Trust)</span>
              </div>
              <p class="text-secondary text-xs">Python SDK со встроенной защитой целостности, сбором хэша материнской платы и процессора, а также сессионной валидацией через REST API.</p>
            </div>
            <a href="/api/sdk/download?lang=python" download="license_sdk.py" class="btn-apple-glow px-4 py-2.5 rounded-xl font-semibold text-xs text-white inline-flex items-center gap-2 cursor-pointer flex-shrink-0">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
              <span>Download license_sdk.py</span>
            </a>
          </div>

          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div class="flex items-center justify-between">
              <span class="font-bold text-white text-xs">Python Integration Example</span>
              <button class="btn-copy-doc-code px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer"><i class="bi bi-clipboard mr-1"></i> Copy</button>
            </div>
            <pre class="p-4 rounded-2xl bg-black/60 font-mono text-[11px] text-amber-400 overflow-x-auto leading-relaxed border border-white/10"><code>from license_sdk import UnoAuthClient

auth = UnoAuthClient(
    server_url=&quot;${hostOrigin}&quot;,
    app_slug=&quot;${escapeHtml(activeApp.slug)}&quot;
)

# Activation and validation
res = auth.activate_license(&quot;UNO-XXXX-XXXX-XXXX&quot;)

if res.get(&quot;valid&quot;):
    print(f&quot;License valid! Plan: {res.get('plan')}&quot;)
    print(f&quot;Entitlements: {res.get('entitlements')}&quot;)
else:
    print(f&quot;Error: {res.get('error')}&quot;)
    exit(1)</code></pre>
          </div>
        </div>

        <!-- Lua (Roblox) Tab -->
        <div class="doc-tab-content space-y-6 ${activeDocTab === 'lua' ? '' : 'hidden'}" id="doc-tab-lua">
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
            <div>
              <div class="flex items-center gap-2 mb-1">
                <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-rose-500/15 text-rose-400 border border-rose-500/30">Roblox Luau SDK</span>
                <span class="text-white font-bold text-base">UnoAuth.lua (Wave, Synapse, Solara, Delta, Fluxus, KRNL)</span>
              </div>
              <p class="text-secondary text-xs">Универсальный Luau модуль для защиты приватных скриптов Roblox: автоматический сбор HWID клиента, валидация ключа через API, встроенный темный GUI-промпт, автосохранение через writefile и проверка прав (Entitlements).</p>
            </div>
            <div class="flex items-center gap-2 flex-shrink-0">
              <a href="/api/sdk/download?lang=lua" download="UnoAuth.lua" class="btn-apple-glow px-4 py-2.5 rounded-xl font-semibold text-xs text-white inline-flex items-center gap-2 cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                <span>Download UnoAuth.lua</span>
              </a>
            </div>
          </div>

          <!-- Вариант 1: Быстрый старт через loadstring -->
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <span class="font-bold text-white text-xs">Option 1: Quick Start via loadstring (Recommended)</span>
                <p class="text-secondary text-[11px] mt-0.5">Встроенный красивый GUI для ввода ключа, сохранение в файл и проверка прав доступа</p>
              </div>
              <button class="btn-copy-doc-code px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer"><i class="bi bi-clipboard mr-1"></i> Copy</button>
            </div>
            <pre class="p-4 rounded-2xl bg-black/60 font-mono text-[11px] text-rose-300 overflow-x-auto leading-relaxed border border-white/10"><code>-- Loading официального UnoAuth Roblox SDK в 1 строку
local UnoAuth = loadstring(game:HttpGet("${hostOrigin}/api/v1/roblox/sdk.lua"))()

-- Инициализация под ваше приложение
local auth = UnoAuth.new({
    AppId = "${escapeHtml(activeApp.id)}",
    AppName = "${escapeHtml(activeApp.name)}",
    ServerUrl = "${hostOrigin}"
})

-- Открываем премиальный Ophyn UI Key System (с авто-входом из файла unoauth_key.txt)
auth:PromptKey({
    Title = "${escapeHtml(activeApp.name)}",
    Description = "Key System",
    Theme = "Plant-Dark", -- Доступны темы: "Plant-Dark", "Carmim", "Violet", "Midnight", "Amethyst", "Amber", "Dark"
    AutoLogin = true -- если игрок уже вводил ключ ранее, пустит мгновенно
}, function(userData)
    print("[OK] Access granted! Welcome, " .. game.Players.LocalPlayer.Name)
    print("Plan: " .. auth:GetPlan() .. " | Days left: " .. auth:GetDaysLeft())

    -- Проверка прав на отдельные функции чита (Entitlements)
    if auth:HasEntitlement("silent_aim") then
        print("[Module] Silent Aim unlocked")
    end

    -- ==========================================
    -- ВАШ ОСНОВНОЙ КОД СКРИПТА / ХАБА
    -- ==========================================
end, function(err)
    -- Действие при отказе или закрытии окна
    game.Players.LocalPlayer:Kick("UnoAuth: Доступ запрещен (" .. tostring(err) .. ")")
end)</code></pre>
          </div>

          <!-- Вариант 2: Прямой скрипт без внешних зависимостей -->
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-3">
            <div class="flex items-center justify-between">
              <div>
                <span class="font-bold text-white text-xs">Вариант 2: Прямой запрос без SDK (Zero-Dependency для Rayfield / Orion / Solar)</span>
                <p class="text-secondary text-[11px] mt-0.5">Если вы встраиваете проверку ключа в интерфейс собственного хаба (Rayfield UI, Kavo UI и др.)</p>
              </div>
              <button class="btn-copy-doc-code px-3 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold transition-colors cursor-pointer"><i class="bi bi-clipboard mr-1"></i> Copy</button>
            </div>
            <pre class="p-4 rounded-2xl bg-black/60 font-mono text-[11px] text-amber-300 overflow-x-auto leading-relaxed border border-white/10"><code>local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")

local request = (syn and syn.request) or (http and http.request) or http_request or request

local function verifyKey(key)
    local hwid = (gethwid and gethwid()) or game:GetService("RbxAnalyticsService"):GetClientId()
    local response = request({
        Url = "${hostOrigin}/api/v1/roblox/activate",
        Method = "POST",
        Headers = { ["Content-Type"] = "application/json" },
        Body = HttpService:JSONEncode({
            key = key:gsub("%s+", ""),
            hwid = hwid,
            appId = "${escapeHtml(activeApp.id)}",
            roblox_user = Players.LocalPlayer.Name,
            roblox_id = Players.LocalPlayer.UserId,
            executor = (identifyexecutor and identifyexecutor()) or "Roblox"
        })
    })

    local data = HttpService:JSONDecode(response.Body)
    return data.valid == true, data
end

-- Пример использования:
local isValid, res = verifyKey("UNO-XXXX-XXXX-XXXX")
if isValid then
    print("Ключ верен! Plan: " .. res.plan)
    -- Запуск чита
else
    warn("Error: " .. (res.error or "Неверный ключ"))
end</code></pre>
          </div>
        </div>

        <!-- REST API v1 Tab -->
        <div class="doc-tab-content space-y-6 ${activeDocTab === 'rest' ? '' : 'hidden'}" id="doc-tab-rest">
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-4">
            <h3 class="text-sm font-bold text-white">Протокол активации и валидации (REST API v1)</h3>
            <p class="text-secondary text-xs">Для собственной интеграции на любом языке программирования (Rust, Go, C, Delphi, Java).</p>

            <div class="space-y-4">
              <div class="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded-lg bg-emerald-500/20 text-emerald-400 font-mono font-bold text-xs">POST</span>
                  <span class="font-mono text-white text-xs font-bold">/api/v1/license/activate</span>
                </div>
                <p class="text-secondary text-xs">Активация ключа и первая привязка HWID отпечатка.</p>
                <pre class="p-3 rounded-xl bg-black/60 font-mono text-[11px] text-brand-blue overflow-x-auto"><code>{
  &quot;key&quot;: &quot;UNO-XXXX-XXXX-XXXX&quot;,
  &quot;hwid&quot;: &quot;A8B1-7F02-C499-E5D3&quot;,
  &quot;os&quot;: &quot;Windows 11 Pro&quot;,
  &quot;appSlug&quot;: &quot;${escapeHtml(activeApp.slug)}&quot;
}</code></pre>
              </div>

              <div class="p-4 rounded-2xl bg-black/50 border border-white/10 space-y-2">
                <div class="flex items-center gap-2">
                  <span class="px-2 py-0.5 rounded-lg bg-brand-blue/20 text-brand-blue font-mono font-bold text-xs">GET</span>
                  <span class="font-mono text-white text-xs font-bold">/api/v1/update/check</span>
                </div>
                <p class="text-secondary text-xs">Проверка наличия обновлений ПО (Auto-Updater Endpoint).</p>
                <div class="font-mono text-xs text-white/80">Query: <code>?app_id=${escapeHtml(activeApp.id)}&amp;current_version=1.0.0&amp;channel=stable</code></div>
              </div>
            </div>
          </div>
        </div>

        <!-- Telegram Bot Tab -->
        <div class="doc-tab-content space-y-6 ${activeDocTab === 'tg' ? '' : 'hidden'}" id="doc-tab-tg">
          <div class="p-6 rounded-3xl bg-white/[0.02] border border-white/[0.06] space-y-4">
            <div class="flex items-center gap-2.5">
              <div class="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-500/30 flex items-center justify-center text-sky-400">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="22" y1="2" x2="11" y2="13"></line><polygon points="22 2 15 22 11 13 2 9 22 2"></polygon></svg>
              </div>
              <h3 class="text-base font-bold text-white">Команды официального Telegram Botа UnoAuth</h3>
            </div>
            <p class="text-secondary text-xs">Управляйте платформой прямо из мессенджера без входа на сайт. Бот мгновенно отправляет уведомления о покупках, новых релизах и входах.</p>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2">
              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                <div class="font-mono text-xs font-bold text-brand-blue">/stats</div>
                <div class="text-white text-xs font-semibold">Сводка системы и статистика</div>
                <div class="text-[11px] text-secondary">Выводит количество пользователей, активных лицензий, онлайн сессий и статус сервера.</div>
              </div>

              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                <div class="font-mono text-xs font-bold text-emerald-400">/genkey &lt;дни&gt;</div>
                <div class="text-white text-xs font-semibold">Мгновенная генерация ключа</div>
                <div class="text-[11px] text-secondary">Пример: <code>/genkey 30</code>. Создает лицензию на указанный срок и присылает ключ сообщением.</div>
              </div>

              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                <div class="font-mono text-xs font-bold text-rose-400">/ban &lt;HWID или IP&gt;</div>
                <div class="text-white text-xs font-semibold">Блокировка нарушителя</div>
                <div class="text-[11px] text-secondary">Пример: <code>/ban HWID-9F82...</code>. Моментально заносит железо или IP в черный список защиты.</div>
              </div>

              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                <div class="font-mono text-xs font-bold text-amber-400">/unbind &lt;ключ&gt;</div>
                <div class="text-white text-xs font-semibold">Сброс привязки железа (HWID Reset)</div>
                <div class="text-[11px] text-secondary">Отвязывает ключ от текущего компьютера клиента для повторной активации.</div>
              </div>

              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                <div class="font-mono text-xs font-bold text-purple-400">/find &lt;ключ&gt;</div>
                <div class="text-white text-xs font-semibold">Search и аудит лицензии</div>
                <div class="text-[11px] text-secondary">Показывает статус, клиента, дату истечения и список привязанных устройств.</div>
              </div>

              <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-1">
                <div class="font-mono text-xs font-bold text-white/80">/help</div>
                <div class="text-white text-xs font-semibold">Справка по всем командам</div>
                <div class="text-[11px] text-secondary">Полный перечень функций администрирования через Telegram.</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;

    // Tab buttons event listeners
    container.querySelectorAll('.doc-tab-btn').forEach(btn => {
      btn.onclick = () => {
        const tab = btn.getAttribute('data-tab');
        activeDocTab = tab;
        loadDocumentationView();
      };
    });

    // Copy code button event listeners
    container.querySelectorAll('.btn-copy-doc-code').forEach(btn => {
      btn.onclick = () => {
        const code = btn.closest('.p-6')?.querySelector('pre code')?.innerText;
        if (code) {
          navigator.clipboard.writeText(code);
          showToast('Code copied to clipboard!', 'success');
        }
      };
    });
  }

  let bindTgPollInterval = null;
  let bindTgCountdownInterval = null;

  function stopBindTgPolling() {
    if (bindTgPollInterval) {
      clearInterval(bindTgPollInterval);
      bindTgPollInterval = null;
    }
    if (bindTgCountdownInterval) {
      clearInterval(bindTgCountdownInterval);
      bindTgCountdownInterval = null;
    }
  }

  // --- Friends & Community Management ---
  let friendsViewInitialized = false;

  async function loadFriendsView() {
    const curUser = state.currentUser || {};
    const myProfileLink = `profile.html?u=${encodeURIComponent(curUser.username || '')}`;

    const myProfileBtn = document.getElementById('btn-my-public-profile');
    if (myProfileBtn) myProfileBtn.href = myProfileLink;

    const copyProfileBtn = document.getElementById('btn-copy-my-profile-link');
    if (copyProfileBtn && !copyProfileBtn.dataset.bound) {
      copyProfileBtn.dataset.bound = 'true';
      copyProfileBtn.addEventListener('click', async () => {
        const fullUrl = `${window.location.origin}/${myProfileLink}`;
        try {
          await navigator.clipboard.writeText(fullUrl);
          showToast('Profile link copied', 'success');
        } catch (_) {
          prompt('Your profile link:', fullUrl);
        }
      });
    }

    if (!friendsViewInitialized) {
      friendsViewInitialized = true;

      // Tab switching
      document.querySelectorAll('.friends-tab').forEach(tabBtn => {
        tabBtn.addEventListener('click', () => {
          const tab = tabBtn.getAttribute('data-tab');
          document.querySelectorAll('.friends-tab').forEach(b => {
            b.classList.remove('active', 'bg-white/10', 'text-white');
            b.classList.add('text-secondary');
          });
          tabBtn.classList.add('active', 'bg-white/10', 'text-white');
          tabBtn.classList.remove('text-secondary');

          document.querySelectorAll('.friends-tab-pane').forEach(p => p.classList.add('hidden'));
          document.getElementById(`friends-tab-${tab}`)?.classList.remove('hidden');
        });
      });

      // Add friend form
      const addForm = document.getElementById('form-add-friend');
      if (addForm) {
        addForm.addEventListener('submit', async (e) => {
          e.preventDefault();
          const input = document.getElementById('input-friend-username');
          const username = (input?.value || '').trim().replace(/^@/, '');
          if (!username) {
            showToast('Enter username', 'error');
            return;
          }
          if (curUser.username && username.toLowerCase() === curUser.username.toLowerCase()) {
            showToast('You cannot add yourself as a friend', 'error');
            return;
          }

          const submitBtn = addForm.querySelector('button[type="submit"]');
          setButtonLoading(submitBtn, true, 'Sending...');
          try {
            const res = await apiFetch('/api/friends/request', {
              method: 'POST',
              body: JSON.stringify({ target: username })
            });
            showToast(res.message || 'Friend request sent!', 'success');
            if (input) input.value = '';
            await renderFriendsLists();
          } catch (err) {
            showToast(err.message || 'Error sending request', 'error');
          } finally {
            setButtonLoading(submitBtn, false);
          }
        });
      }
    }

    await renderFriendsLists();
  }

  async function renderFriendsLists() {
    const listAll = document.getElementById('friends-list-all');
    const listIncoming = document.getElementById('friends-list-incoming');
    const listOutgoing = document.getElementById('friends-list-outgoing');
    if (!listAll || !listIncoming || !listOutgoing) return;

    try {
      const res = await apiFetch('/api/friends');
      const friends = (res && Array.isArray(res.friends)) ? res.friends : [];
      const incoming = (res && Array.isArray(res.incoming)) ? res.incoming : [];
      const outgoing = (res && Array.isArray(res.outgoing)) ? res.outgoing : [];

      // Update counters
      const countAll = document.getElementById('count-friends-all');
      const countIn = document.getElementById('count-friends-incoming');
      const countOut = document.getElementById('count-friends-outgoing');
      if (countAll) countAll.textContent = friends.length;
      if (countIn) countIn.textContent = incoming.length;
      if (countOut) countOut.textContent = outgoing.length;

      // Update sidebar badge
      const badgeEl = document.getElementById('badge-friends-incoming');
      if (badgeEl) {
        if (incoming.length > 0) {
          badgeEl.textContent = incoming.length;
          badgeEl.classList.remove('hidden');
        } else {
          badgeEl.textContent = '0';
          badgeEl.classList.add('hidden');
        }
      }

      // Render Friends
      if (friends.length === 0) {
        listAll.innerHTML = `
          <div class="col-span-full p-8 text-center rounded-2xl bg-white/[0.02] border border-white/[0.06] text-secondary text-xs">
            <div class="w-12 h-12 rounded-2xl bg-white/[0.04] text-secondary mx-auto flex items-center justify-center mb-3">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
            </div>
            <div class="font-bold text-white mb-1">Friends list is empty</div>
            <p class="max-w-md mx-auto">Enter a developer username above or share your profile link.</p>
          </div>
        `;
      } else {
        listAll.innerHTML = friends.map(f => {
          const avatarHtml = f.avatar_url
            ? `<img src="${escapeHtml(f.avatar_url)}" alt="Avatar" class="w-full h-full object-cover" style="object-position: ${escapeHtml(f.avatar_position || '50% 50%')}">`
            : `<div class="w-full h-full flex items-center justify-center font-bold text-xs text-brand-blue bg-brand-blue/20 font-mono">${escapeHtml((f.name || f.username || 'UA').slice(0, 2).toUpperCase())}</div>`;

          const bannerStyle = f.banner_url
            ? (f.banner_url.startsWith('linear-gradient') ? `background:${f.banner_url}` : `background-image:url('${escapeHtml(f.banner_url)}')`)
            : 'background: linear-gradient(135deg, rgba(0, 102, 255, 0.25) 0%, rgba(191, 90, 242, 0.2) 100%)';

          return `
            <div class="rounded-2xl bg-white/[0.02] border border-white/[0.06] hover:border-white/10 transition-colors overflow-hidden flex flex-col justify-between">
              <div>
                <div class="h-16 w-full relative bg-cover bg-center border-b border-white/[0.06]" style="${bannerStyle}">
                  <div class="absolute inset-0 bg-black/20"></div>
                </div>
                <div class="p-4 pt-0 -mt-7">
                  <div class="flex items-end justify-between mb-2">
                    <div class="w-12 h-12 rounded-xl border-2 border-[#0e0e16] bg-[#060609] overflow-hidden shadow-lg flex-shrink-0">
                      ${avatarHtml}
                    </div>
                    <span class="px-2 py-0.5 rounded-full text-[10px] font-mono ${f.role === 'admin' ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40 font-bold' : 'bg-brand-blue/15 text-brand-blue border border-brand-blue/30'}">
                      ${f.role === 'admin' ? 'Admin' : (f.plan || 'Dev')}
                    </span>
                  </div>
                  <div class="flex items-center gap-1.5 mb-0.5">
                    <div class="font-bold text-white text-xs truncate" title="${escapeHtml(f.name || f.username)}">${escapeHtml(f.name || f.username)}</div>
                    ${f.is_verified === 1 ? `
                      <svg class="w-3.5 h-3.5 text-sky-400 flex-shrink-0" viewBox="0 0 24 24" fill="none" title="Verified developer">
      <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
      <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
    </svg>
                    ` : ''}
                  </div>
                  <div class="text-[11px] text-secondary font-mono truncate">@${escapeHtml(f.username)}</div>
                  ${f.status_text ? `<div class="text-[11px] text-white/80 italic mt-2 line-clamp-1 flex items-center gap-1"><i class="bi bi-chat-quote"></i>${escapeHtml(f.status_text)}</div>` : ''}
                  ${f.company ? `<div class="text-[10px] text-secondary mt-1 truncate flex items-center gap-1"><i class="bi bi-building"></i>${escapeHtml(f.company)}</div>` : ''}
                </div>
              </div>
              <div class="p-3 border-t border-white/[0.04] bg-white/[0.01] flex items-center justify-between gap-2">
                <a href="profile.html?u=${encodeURIComponent(f.username)}" target="_blank" class="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/10 text-white text-[11px] font-semibold flex items-center gap-1.5 transition-colors">
                  <span>Profile</span>
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
                </a>
                <button type="button" class="btn-remove-friend-item px-2.5 py-1.5 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-[11px] font-semibold transition-colors cursor-pointer" data-id="${escapeHtml(f.id)}" data-name="${escapeHtml(f.name || f.username)}">
                  Delete
                </button>
              </div>
            </div>
          `;
        }).join('');
      }

      // Render Incoming
      if (incoming.length === 0) {
        listIncoming.innerHTML = `
          <div class="col-span-full p-8 text-center rounded-2xl bg-white/[0.02] border border-white/[0.06] text-secondary text-xs">
            No incoming friend requests
          </div>
        `;
      } else {
        listIncoming.innerHTML = incoming.map(req => {
          const avatarHtml = req.avatar_url
            ? `<img src="${escapeHtml(req.avatar_url)}" alt="Avatar" class="w-full h-full object-cover" style="object-position: ${escapeHtml(req.avatar_position || '50% 50%')}">`
            : `<div class="w-full h-full flex items-center justify-center font-bold text-xs text-brand-blue bg-brand-blue/20 font-mono">${escapeHtml((req.name || req.username || 'UA').slice(0, 2).toUpperCase())}</div>`;

          return `
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-11 h-11 rounded-xl bg-[#060609] border border-white/10 overflow-hidden flex-shrink-0">
                  ${avatarHtml}
                </div>
                <div class="min-w-0 flex-1">
                  <div class="font-bold text-white text-xs truncate">${escapeHtml(req.name || req.username)}</div>
                  <div class="text-[11px] text-secondary font-mono truncate">@${escapeHtml(req.username)}</div>
                  ${req.status_text ? `<div class="text-[10px] text-white/70 italic truncate mt-0.5">${escapeHtml(req.status_text)}</div>` : ''}
                </div>
              </div>
              <div class="flex items-center gap-2 pt-1 border-t border-white/[0.04]">
                <button type="button" class="btn-accept-request flex-1 py-1.5 rounded-lg bg-brand-blue hover:bg-brand-hover text-white text-[11px] font-semibold cursor-pointer transition-colors" data-id="${escapeHtml(req.id)}" data-request-id="${escapeHtml(req.request_id)}">
                  Accept
                </button>
                <button type="button" class="btn-reject-request flex-1 py-1.5 rounded-lg border border-white/10 hover:bg-white/5 text-secondary hover:text-white text-[11px] font-semibold cursor-pointer transition-colors" data-id="${escapeHtml(req.id)}" data-request-id="${escapeHtml(req.request_id)}">
                  Disableонить
                </button>
                <a href="profile.html?u=${encodeURIComponent(req.username)}" target="_blank" class="px-2 py-1.5 rounded-lg text-secondary hover:text-white text-[11px] font-semibold" title="Open Profile">↗</a>
              </div>
            </div>
          `;
        }).join('');
      }

      // Render Outgoing
      if (outgoing.length === 0) {
        listOutgoing.innerHTML = `
          <div class="col-span-full p-8 text-center rounded-2xl bg-white/[0.02] border border-white/[0.06] text-secondary text-xs">
            No outgoing pending requests
          </div>
        `;
      } else {
        listOutgoing.innerHTML = outgoing.map(req => {
          const avatarHtml = req.avatar_url
            ? `<img src="${escapeHtml(req.avatar_url)}" alt="Avatar" class="w-full h-full object-cover" style="object-position: ${escapeHtml(req.avatar_position || '50% 50%')}">`
            : `<div class="w-full h-full flex items-center justify-center font-bold text-xs text-brand-blue bg-brand-blue/20 font-mono">${escapeHtml((req.name || req.username || 'UA').slice(0, 2).toUpperCase())}</div>`;

          return `
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col justify-between gap-3">
              <div class="flex items-center gap-3">
                <div class="w-11 h-11 rounded-xl bg-[#060609] border border-white/10 overflow-hidden flex-shrink-0">
                  ${avatarHtml}
                </div>
                <div class="min-w-0 flex-1">
                  <div class="font-bold text-white text-xs truncate">${escapeHtml(req.name || req.username)}</div>
                  <div class="text-[11px] text-secondary font-mono truncate">@${escapeHtml(req.username)}</div>
                  <div class="text-[10px] text-secondary mt-0.5">Pending confirmation</div>
                </div>
              </div>
              <div class="flex items-center justify-between gap-2 pt-1 border-t border-white/[0.04]">
                <button type="button" class="btn-cancel-outgoing px-3 py-1.5 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-[11px] font-semibold cursor-pointer transition-colors" data-id="${escapeHtml(req.id)}" data-request-id="${escapeHtml(req.request_id)}">
                  Cancel запрос
                </button>
                <a href="profile.html?u=${encodeURIComponent(req.username)}" target="_blank" class="px-2 py-1.5 rounded-lg text-secondary hover:text-white text-[11px] font-semibold" title="Open Profile">Profile ↗</a>
              </div>
            </div>
          `;
        }).join('');
      }

      // Attach item action handlers
      listAll.querySelectorAll('.btn-remove-friend-item').forEach(btn => {
        btn.addEventListener('click', async () => {
          const friendId = btn.getAttribute('data-id');
          const friendName = btn.getAttribute('data-name');
          if (!confirm(`Remove ${friendName} from friends?`)) return;
          try {
            await apiFetch('/api/friends/remove', {
              method: 'POST',
              body: JSON.stringify({ friendId })
            });
            showToast('User removed from friends', 'info');
            await renderFriendsLists();
          } catch (err) {
            showToast(err.message || 'Error removing friend', 'error');
          }
        });
      });

      listIncoming.querySelectorAll('.btn-accept-request').forEach(btn => {
        btn.addEventListener('click', async () => {
          const requestId = btn.getAttribute('data-request-id') || btn.getAttribute('data-id');
          try {
            await apiFetch('/api/friends/accept', {
              method: 'POST',
              body: JSON.stringify({ requestId })
            });
            showToast('Friend request accepted!', 'success');
            await renderFriendsLists();
          } catch (err) {
            showToast(err.message || 'Error accepting request', 'error');
          }
        });
      });

      listIncoming.querySelectorAll('.btn-reject-request').forEach(btn => {
        btn.addEventListener('click', async () => {
          const requestId = btn.getAttribute('data-request-id') || btn.getAttribute('data-id');
          try {
            await apiFetch('/api/friends/reject', {
              method: 'POST',
              body: JSON.stringify({ requestId })
            });
            showToast('Friend request declined', 'info');
            await renderFriendsLists();
          } catch (err) {
            showToast(err.message || 'Error declining request', 'error');
          }
        });
      });

      listOutgoing.querySelectorAll('.btn-cancel-outgoing').forEach(btn => {
        btn.addEventListener('click', async () => {
          const friendId = btn.getAttribute('data-id');
          try {
            await apiFetch('/api/friends/remove', {
              method: 'POST',
              body: JSON.stringify({ friendId })
            });
            showToast('Friend request cancelled', 'info');
            await renderFriendsLists();
          } catch (err) {
            showToast(err.message || 'Error cancelling request', 'error');
          }
        });
      });

    } catch (err) {
      console.error('Error rendering friends:', err);
    }
  }

  async function updateFriendsBadge() {
    try {
      const res = await apiFetch('/api/friends');
      const incoming = (res && Array.isArray(res.incoming)) ? res.incoming : [];
      const badgeEl = document.getElementById('badge-friends-incoming');
      if (badgeEl) {
        if (incoming.length > 0) {
          badgeEl.textContent = incoming.length;
          badgeEl.classList.remove('hidden');
        } else {
          badgeEl.textContent = '0';
          badgeEl.classList.add('hidden');
        }
      }
    } catch (_) {}
  }

  /**
   * JellyRadio - Physics-based Radio/Tab Component (React Bits specification)
   * Implements multi-spring damped harmonic oscillator physics with squish/swell
   * jelly deformation, barge displacement, traveling stagger, and keyboard navigation.
   */
  function initJellyRadio(container, options = {}) {
    if (!container) return null;

    const DEFAULT_ITEMS = ['Off', 'Low', 'Medium', 'High', 'Max'];
    const SIZES = { sm: [28, 12, 12], md: [36, 13, 16], lg: [44, 14, 20] };

    const {
      items = DEFAULT_ITEMS,
      defaultValue,
      value,
      onChange,
      chipColor = '#27272a',
      activeColor = '#f5f5f5',
      textColor = '#f5f5f5',
      activeTextColor = '#18181b',
      size = 'md',
      gap = 8,
      radius = 18,
      swell = 0.2,
      barge = 6,
      shrink = 0.05,
      jelly = 1,
      bounce = 0.25,
      stagger = 22,
      stiffness = 580,
      disabled = false,
      ariaLabel = 'Options',
      className = ''
    } = options;

    const list = items.map(it => {
      if (typeof it === 'string') return { value: it, label: it };
      return {
        value: it.value !== undefined ? it.value : it.label,
        label: it.label !== undefined ? it.label : it.value,
        icon: it.icon || null,
        badge: it.badge || null,
        disabled: !!it.disabled
      };
    });

    const [h, font, px] = SIZES[size] || SIZES.md;
    let current = value !== undefined ? value : (defaultValue !== undefined ? defaultValue : list[0]?.value);
    let at = Math.max(0, list.findIndex(it => it.value === current));
    let applied = at;

    container.className = `jelly-radio ${className}`.trim();
    container.setAttribute('role', 'radiogroup');
    container.setAttribute('aria-label', ariaLabel);
    if (disabled) container.setAttribute('data-disabled', '');
    else container.removeAttribute('data-disabled');

    container.style.setProperty('--jr-chip', chipColor);
    container.style.setProperty('--jr-active', activeColor);
    container.style.setProperty('--jr-text', textColor);
    container.style.setProperty('--jr-active-text', activeTextColor);
    container.style.setProperty('--jr-gap', `${gap}px`);
    container.style.setProperty('--jr-radius', `${radius}px`);
    container.style.setProperty('--jr-h', `${h}px`);
    container.style.setProperty('--jr-font', `${font}px`);
    container.style.setProperty('--jr-px', `${px}px`);

    container.innerHTML = '';
    const chipEls = [];
    list.forEach((it, i) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'jelly-chip';
      btn.setAttribute('role', 'radio');
      const isSelected = i === at;
      btn.setAttribute('aria-checked', isSelected ? 'true' : 'false');
      btn.setAttribute('data-on', isSelected ? 'true' : 'false');
      btn.tabIndex = isSelected ? 0 : -1;
      if (disabled || it.disabled) btn.disabled = true;

      const inner = document.createElement('span');
      inner.className = 'jelly-chip-inner';

      if (it.icon) {
        const iconSpan = document.createElement('span');
        iconSpan.className = 'inline-flex items-center justify-center shrink-0';
        if (typeof it.icon === 'string') {
          iconSpan.innerHTML = it.icon;
        } else if (it.icon instanceof HTMLElement) {
          iconSpan.appendChild(it.icon);
        }
        inner.appendChild(iconSpan);
      }

      const labelSpan = document.createElement('span');
      labelSpan.className = 'jelly-radio__label';
      labelSpan.textContent = it.label;
      inner.appendChild(labelSpan);

      if (it.badge) {
        const badgeSpan = document.createElement('span');
        badgeSpan.className = 'inline-flex items-center justify-center shrink-0';
        if (typeof it.badge === 'string') {
          badgeSpan.innerHTML = it.badge;
        } else if (it.badge instanceof HTMLElement) {
          badgeSpan.appendChild(it.badge);
        }
        inner.appendChild(badgeSpan);
      }

      btn.appendChild(inner);
      container.appendChild(btn);
      chipEls.push(btn);
    });

    const mvs = list.map(() => ({
      x:  { current: 0, target: 0, v: 0, k: stiffness, m: 0.9, bounce, delay: 0 },
      sx: { current: 1, target: 1, v: 0, k: stiffness, m: 0.9, bounce, delay: 0 },
      sy: { current: 1, target: 1, v: 0, k: stiffness, m: 0.9, bounce, delay: 0 }
    }));

    let widths = [];
    const measure = () => {
      if (!container.isConnected) return;
      widths = chipEls.map(el => el.offsetWidth || 0);
      const chipH = chipEls[0]?.offsetHeight || h;
      const maxW = Math.max(0, ...widths);
      container.style.setProperty('--jr-pad-x', `${Math.ceil((maxW * swell * 1.3) / 2 + barge) + 2}px`);
      container.style.setProperty('--jr-pad-y', `${Math.ceil((chipH * swell) / 2) + 2}px`);
    };

    let rafId = null;
    let lastTime = null;

    const springStep = (s, dt) => {
      if (s.delay > 0) {
        s.delay = Math.max(0, s.delay - dt);
        return false;
      }
      const c = 2 * Math.sqrt(s.k * s.m) * (1 - s.bounce);
      const substeps = 3;
      const sdt = dt / substeps;
      for (let step = 0; step < substeps; step++) {
        const force = -s.k * (s.current - s.target) - c * s.v;
        const a = force / s.m;
        s.v += a * sdt;
        s.current += s.v * sdt;
      }
      if (Math.abs(s.current - s.target) < 0.0005 && Math.abs(s.v) < 0.0005) {
        s.current = s.target;
        s.v = 0;
        return true;
      }
      return false;
    };

    const tick = (time) => {
      if (!lastTime) lastTime = time;
      const dt = Math.min((time - lastTime) / 1000, 0.032);
      lastTime = time;

      let allSettled = true;
      for (let i = 0; i < list.length; i++) {
        const mv = mvs[i];
        const setX = springStep(mv.x, dt);
        const setSx = springStep(mv.sx, dt);
        const setSy = springStep(mv.sy, dt);

        if (!setX || !setSx || !setSy) {
          allSettled = false;
        }
        chipEls[i].style.transform = `translateX(${mv.x.current.toFixed(2)}px) scale(${mv.sx.current.toFixed(4)}, ${mv.sy.current.toFixed(4)})`;
      }

      if (!allSettled) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
        lastTime = null;
      }
    };

    const startLoop = () => {
      if (!rafId) {
        lastTime = null;
        rafId = requestAnimationFrame(tick);
      }
    };

    const apply = (sel, instant) => {
      if (widths.length === 0 || widths.every(w => w === 0)) measure();
      const rtl = getComputedStyle(container).direction === 'rtl';
      const push = ((widths[sel] || 0) * swell) / 2 + barge;
      const prefersReduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

      for (let i = 0; i < list.length; i++) {
        const mv = mvs[i];
        const on = i === sel;
        const far = Math.abs(i - sel);
        const dir = Math.sign(i - sel) * (rtl ? -1 : 1);
        const targetX = dir * push;
        const targetS = on ? (1 + swell) : (1 - shrink);

        chipEls[i].setAttribute('data-on', on ? 'true' : 'false');
        chipEls[i].setAttribute('aria-checked', on ? 'true' : 'false');
        chipEls[i].tabIndex = on ? 0 : -1;

        if (instant || prefersReduced) {
          mv.x.current = targetX;
          mv.x.target = targetX;
          mv.x.v = 0;
          mv.x.delay = 0;

          mv.sx.current = targetS;
          mv.sx.target = targetS;
          mv.sx.v = 0;
          mv.sx.delay = 0;

          mv.sy.current = targetS;
          mv.sy.target = targetS;
          mv.sy.v = 0;
          mv.sy.delay = 0;

          chipEls[i].style.transform = `translateX(${targetX}px) scale(${targetS}, ${targetS})`;
          continue;
        }

        const k = stiffness * (1 - 0.12 * Math.min(far, 3));
        const inFlight = Math.abs(mv.x.v) > 0.01 || Math.abs(mv.sx.v) > 0.01 || Math.abs(mv.sy.v) > 0.01;
        const baseDelay = inFlight ? 0 : (far * stagger) / 1000;
        const j = jelly;

        // X spring
        mv.x.target = targetX;
        mv.x.k = k;
        mv.x.m = 0.9;
        mv.x.bounce = bounce;
        mv.x.delay = baseDelay;

        // scaleX spring (swells first with jelly deformation)
        mv.sx.target = targetS;
        mv.sx.k = k * (1 + 0.24 * j);
        mv.sx.m = 0.9 - 0.1 * j;
        mv.sx.bounce = Math.min(0.85, bounce + 0.3 * j);
        mv.sx.delay = baseDelay;

        // scaleY spring (swells delayed by 50ms * jelly)
        mv.sy.target = targetS;
        mv.sy.k = k * (1 - 0.14 * j);
        mv.sy.m = 0.9 + 0.05 * j;
        mv.sy.bounce = bounce;
        mv.sy.delay = baseDelay + 0.05 * j;
      }

      if (!instant && !prefersReduced) {
        startLoop();
      }
    };

    const commit = (i, instant = false) => {
      if (disabled || i === at || !list[i] || list[i].disabled) return;
      at = i;
      applied = i;
      apply(i, instant);
      if (typeof onChange === 'function') {
        onChange(list[i].value, i);
      }
    };

    const stepFrom = (i, dir) => {
      const n = list.length;
      let j = i;
      for (let tries = 0; tries < n; tries++) {
        j = (j + dir + n) % n;
        if (!list[j].disabled) return j;
      }
      return i;
    };

    chipEls.forEach((btn, i) => {
      btn.addEventListener('click', (e) => {
        commit(i, e.detail === 0);
      });
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = stepFrom(i, 1);
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = stepFrom(i, -1);
        else if (e.key === 'Home') next = stepFrom(-1, 1);
        else if (e.key === 'End') next = stepFrom(list.length, -1);
        else if (e.key === ' ' || e.key === 'Enter') next = i;
        if (next !== null) {
          e.preventDefault();
          commit(next, false);
          chipEls[next]?.focus();
        }
      });
    });

    const settle = () => {
      measure();
      apply(applied, true);
    };

    settle();
    requestAnimationFrame(settle);

    let ro = null;
    if (window.ResizeObserver) {
      ro = new ResizeObserver(settle);
      ro.observe(container);
    }
    if (document.fonts?.ready) {
      document.fonts.ready.then(settle);
    }

    return {
      setValue: (val, instant = false) => {
        const idx = list.findIndex(it => it.value === val);
        if (idx !== -1 && idx !== at) {
          commit(idx, instant);
        }
      },
      getValue: () => list[at]?.value,
      destroy: () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (ro) ro.disconnect();
      }
    };
  }
  window.initJellyRadio = initJellyRadio;

  async function loadSettingsView() {
    const container = document.getElementById('settings-content');
    if (!container) return;

    stopBindTgPolling();

    container.innerHTML = `
      <div class="flex items-center justify-center p-12 text-secondary text-xs">
        <div class="flex items-center gap-2">
          <span class="w-2 h-2 rounded-full bg-brand-blue animate-pulse"></span>
          <span>Loading settings…</span>
        </div>
      </div>
    `;

    let curUser = state.currentUser || {};
    let secStatus = { telegram2faEnabled: false, telegramBound: false, recentAttempts: [] };
    let settings = {};

    try {
      const authData = await apiFetch('/api/auth/me').catch(() => ({ user: null }));
      if (authData && authData.user) curUser = authData.user;

      const isAdmin = curUser.role === 'admin';

      const [sec, admSettings] = await Promise.all([
        apiFetch('/api/auth/security/status').catch(() => null),
        apiFetch('/api/settings').catch(() => null)
      ]);

      if (sec) secStatus = sec;
      if (admSettings) settings = admSettings;

      const tgActive = !!(secStatus.telegramBound && secStatus.telegram2faEnabled);
      const attempts = Array.isArray(secStatus.recentAttempts) ? secStatus.recentAttempts : [];

      const attemptsRows = attempts.length > 0
        ? attempts.map(att => {
            let badge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-mono text-secondary bg-white/5 border border-white/10">Pending</span>';
            if (att.status === 'approved' || att.status === 'consumed') {
              badge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-accent-security/20 text-accent-security border border-accent-security/30">Confirmed</span>';
            } else if (att.status === 'rejected') {
              badge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-accent-crimson/20 text-accent-crimson border border-accent-crimson/30">Disableонён</span>';
            } else if (att.status === 'expired') {
              badge = '<span class="px-2 py-0.5 rounded-full text-[10px] font-mono text-secondary bg-white/5 border border-white/10">Expired</span>';
            }
            const d = new Date(att.created_at);
            const dStr = isNaN(d.getTime()) ? '—' : (d.toLocaleDateString('ru-RU') + ' ' + d.toLocaleTimeString('ru-RU'));
            return `
              <tr class="hover:bg-white/[0.02] transition-colors">
                <td class="p-3 font-mono text-white/80">${escapeHtml(dStr)}</td>
                <td class="p-3 font-mono">
                  <span class="text-white">${escapeHtml(att.ip_address || '—')}</span>
                  <div class="text-[10px] text-secondary">${escapeHtml(att.location || 'Unknown')}</div>
                </td>
                <td class="p-3">
                  <span class="text-white">${escapeHtml(att.browser || 'Browser')}</span>
                  <div class="text-[10px] text-secondary">${escapeHtml(att.os || '')} ${escapeHtml(att.device ? '• ' + att.device : '')}</div>
                </td>
                <td class="p-3">${badge}</td>
              </tr>
            `;
          }).join('')
        : `
            <tr>
              <td colspan="4" class="p-6 text-center text-secondary text-[11px]">
                No login attempts recorded
              </td>
            </tr>
          `;

      let posInitX = 50, posInitY = 50;
      if (curUser.avatar_position) {
        const parts = curUser.avatar_position.split(' ');
        if (parts.length >= 2) {
          posInitX = parseInt(parts[0]) || 50;
          posInitY = parseInt(parts[1]) || 50;
        }
      }
      const initialTab = window._activeSettingsTab || 'general';

      container.innerHTML = `
        <div class="space-y-6 max-w-4xl text-xs">

          <!-- Блок профиля -->
          <div class="p-5 sm:p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-5">
            <div class="border-b border-white/[0.06] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 class="font-bold text-sm text-white flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                  Developer Profile & Appearance
                </h3>
                <p class="text-[11px] text-secondary mt-0.5">Basic info, page theme, and background music</p>
              </div>
              <div class="flex items-center gap-2 flex-wrap">
                <span class="px-2.5 py-1 rounded-lg bg-brand-blue/10 border border-brand-blue/30 text-brand-blue font-mono text-[11px] font-semibold">${escapeHtml(curUser.plan || 'No Subscription')} • ${escapeHtml(curUser.role || 'developer')}</span>
                ${curUser.is_verified === 1 ? `
                  <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500/15 border border-sky-500/30 text-sky-400 font-mono text-[11px] font-semibold" title="Account verified">
                    <svg class="w-3.5 h-3.5 text-sky-400" viewBox="0 0 24 24" fill="none">
      <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
      <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
    </svg>
                    <span>Verified</span>
                  </span>
                ` : `
                  <span class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.06] text-secondary font-mono text-[11px]" title="Status: Not verified">
                    Not verified
                  </span>
                `}
              </div>
            </div>

            <!-- Enableадки навигации по профилю (JellyRadio Component) -->
            <div class="flex items-center overflow-x-auto max-w-full -mx-1 px-1 py-1">
              <div id="profile-settings-tabs" class="jelly-radio"></div>
            </div>

            <!-- ВКЛАДКА 1: ОСНОВНЫЕ ДАННЫЕ -->
            <div id="tab-pane-general" class="${initialTab === 'general' ? '' : 'hidden'} space-y-5">
              
              <!-- Аватар разработчика (Компактный Apple Card с раскрываемым фокусом) -->
              <div class="p-4 rounded-xl bg-black/40 border border-white/[0.08] space-y-3">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div class="flex items-center gap-3.5">
                    <div class="relative w-12 h-12 rounded-xl border border-white/10 bg-[#0e0e16] overflow-hidden flex-shrink-0 flex items-center justify-center text-base font-bold font-mono text-brand-blue shadow-md" id="preview-avatar-box-thumb">
                      ${curUser.avatar_url 
                        ? `<img src="${escapeHtml(curUser.avatar_url)}" alt="Avatar" class="w-full h-full object-cover transition-all duration-75" style="object-position: ${posInitX}% ${posInitY}%">`
                        : `<div class="w-full h-full flex items-center justify-center bg-brand-blue/10 text-brand-blue font-bold">${escapeHtml((curUser.name || curUser.username || 'UA').slice(0, 2).toUpperCase())}</div>`}
                      <span class="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0e0e16]" title="Online"></span>
                    </div>
                    <div>
                      <div class="flex items-center gap-2">
                        <span class="font-semibold text-white text-xs block">Profile Avatar</span>
                        <span id="avatar-action-wrapper">
                          ${curUser.avatar_url ? `
                            <button type="button" id="btn-remove-avatar" class="text-[11px] text-accent-crimson hover:underline cursor-pointer">Reset Avatar</button>
                          ` : ''}
                        </span>
                      </div>
                      <div class="text-[11px] text-secondary mt-0.5">Shown on profile and friend lists</div>
                    </div>
                  </div>

                  <div class="flex items-center gap-2 flex-wrap">
                    <input type="file" id="input-prof-avatar" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
                    <button type="button" id="btn-trigger-upload-avatar" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.04] border border-white/10 text-xs font-medium text-white transition-all cursor-pointer">
                      <svg class="w-3.5 h-3.5 text-white/70" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                      </svg>
                      <span>Choose Image</span>
                    </button>
                    ${curUser.avatar_url ? `
                      <button type="button" id="btn-toggle-avatar-focus" class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 text-xs font-medium text-secondary hover:text-white transition-all cursor-pointer">
                        <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>
                        <span>Adjust Focus</span>
                      </button>
                    ` : ''}
                  </div>
                </div>

                <!-- Раскрываемая панель позиционирования фокуса аватарки (Progressive Disclosure) -->
                <div class="pt-3 border-t border-white/[0.06] space-y-2.5 hidden" id="avatar-position-controls">
                  <div class="flex items-center justify-between">
                    <span class="text-[10px] text-secondary uppercase tracking-wider font-semibold">Thumbnail Focus</span>
                    <span class="font-mono text-[10px] text-brand-blue" id="val-avatar-position">${posInitX}% ${posInitY}%</span>
                  </div>
                  <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[10px]">
                    <div class="p-2 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                      <div class="text-secondary flex justify-between mb-1">
                        <span>Horizontal (X)</span>
                        <span id="label-pos-x" class="font-mono text-white/80">${posInitX}%</span>
                      </div>
                      <input type="range" id="range-avatar-x" min="0" max="100" value="${posInitX}" class="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-blue">
                    </div>
                    <div class="p-2 rounded-xl bg-white/[0.02] border border-white/[0.05]">
                      <div class="text-secondary flex justify-between mb-1">
                        <span>Vertical (Y)</span>
                        <span id="label-pos-y" class="font-mono text-white/80">${posInitY}%</span>
                      </div>
                      <input type="range" id="range-avatar-y" min="0" max="100" value="${posInitY}" class="w-full h-1.5 bg-white/10 rounded-lg appearance-none cursor-pointer accent-brand-blue">
                    </div>
                  </div>
                  <div class="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span class="text-[10px] text-secondary">Presets:</span>
                    <button type="button" class="btn-avatar-pos-preset px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] active:bg-white/[0.02] border border-white/10 text-[10px] text-white/90 cursor-pointer transition-colors" data-x="50" data-y="50">Center</button>
                    <button type="button" class="btn-avatar-pos-preset px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] active:bg-white/[0.02] border border-white/10 text-[10px] text-white/90 cursor-pointer transition-colors" data-x="50" data-y="10">Top</button>
                    <button type="button" class="btn-avatar-pos-preset px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] active:bg-white/[0.02] border border-white/10 text-[10px] text-white/90 cursor-pointer transition-colors" data-x="50" data-y="90">Bottom</button>
                    <button type="button" class="btn-avatar-pos-preset px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] active:bg-white/[0.02] border border-white/10 text-[10px] text-white/90 cursor-pointer transition-colors" data-x="10" data-y="50">Left</button>
                    <button type="button" class="btn-avatar-pos-preset px-2 py-0.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] active:bg-white/[0.02] border border-white/10 text-[10px] text-white/90 cursor-pointer transition-colors" data-x="90" data-y="50">Right</button>
                  </div>
                </div>
              </div>

              <!-- Ссылка на публичный профиль -->
              <div class="p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div class="truncate">
                  <span class="text-[10px] text-secondary uppercase font-semibold tracking-wider block">Your profile link:</span>
                  <span class="text-xs font-mono text-brand-blue truncate block mt-0.5" id="share-profile-url-text">${window.location.origin}/profile.html?u=${encodeURIComponent(curUser.username || '')}</span>
                </div>
                <div class="flex items-center gap-2 flex-shrink-0">
                  <button type="button" id="btn-copy-settings-profile-link" class="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5 cursor-pointer">
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
                    <span>Copy</span>
                  </button>
                  <a href="profile.html?u=${encodeURIComponent(curUser.username || '')}" target="_blank" class="px-3 py-1.5 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white flex items-center gap-1.5">
                    <span>Open ↗</span>
                  </a>
                </div>
              </div>

              <!-- Поля ввода данных профиля -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-[11px] text-secondary font-medium mb-1.5" for="prof-name">Display Name</label>
                  <input type="text" id="prof-name" value="${escapeHtml(curUser.name || '')}" placeholder="Display Name" class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:border-brand-blue focus:outline-none transition-colors">
                </div>
                <div>
                  <label class="block text-[11px] text-secondary font-medium mb-1.5" for="prof-company">Organization / Company</label>
                  <input type="text" id="prof-company" value="${escapeHtml(curUser.company || '')}" placeholder="Company Name" class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:border-brand-blue focus:outline-none transition-colors">
                </div>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-[11px] text-secondary font-medium mb-1.5" for="prof-status">Status (max 100 chars)</label>
                  <input type="text" id="prof-status" value="${escapeHtml(curUser.status_text || '')}" placeholder="e.g. Coding in C++ & Rust" maxlength="100" class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:border-brand-blue focus:outline-none transition-colors">
                </div>
                <div>
                  <label class="block text-[11px] text-secondary font-medium mb-1.5">Username</label>
                  <input type="text" value="${escapeHtml(curUser.username || curUser.email || '')}" disabled class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-secondary text-xs cursor-not-allowed">
                </div>
              </div>

              <div>
                <label class="block text-[11px] text-secondary font-medium mb-1.5" for="prof-bio">Bio (max 500 chars)</label>
                <textarea id="prof-bio" rows="2" placeholder="Tell others about your projects..." maxlength="500" class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:border-brand-blue focus:outline-none transition-colors resize-none">${escapeHtml(curUser.bio || '')}</textarea>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label class="block text-[11px] text-secondary font-medium mb-1.5" for="prof-password">New password (optional)</label>
                  <input type="password" id="prof-password" placeholder="Leave blank to keep current" class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:border-brand-blue focus:outline-none transition-colors">
                </div>
              </div>

              <div class="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <button id="btn-save-profile" class="btn-apple-glow px-5 py-2.5 rounded-xl font-semibold text-xs cursor-pointer">
                  Save Profile
                </button>
                <span class="text-[11px] text-secondary">Changes appear on your public profile immediately</span>
              </div>
            </div>

            <!-- ВКЛАДКА 2: ВНЕШНИЙ ВИД (Appearance & Unified Live Preview) -->
            <div id="tab-pane-appearance" class="${initialTab === 'appearance' ? '' : 'hidden'} space-y-4">
              <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 p-5 rounded-2xl bg-black/40 border border-white/[0.08]">
                <!-- Левая колонка: Settings баннера, фона и стекла -->
                <div class="lg:col-span-6 flex flex-col space-y-4">
                  <!-- Profile Banner -->
                  <div class="space-y-3">
                    <div class="flex items-center justify-between">
                      <div>
                        <span class="font-semibold text-white text-xs block">Profile Banner</span>
                        <div class="text-[11px] text-secondary mt-0.5">Wide banner at top of page</div>
                      </div>
                      <span id="banner-action-wrapper">
                        ${curUser.banner_url ? `
                          <button type="button" id="btn-remove-banner" class="text-[11px] text-accent-crimson hover:underline cursor-pointer">Reset Banner</button>
                        ` : ''}
                      </span>
                    </div>

                    <div class="flex items-center gap-2.5 flex-wrap">
                      <input type="file" id="input-prof-banner" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
                      <button type="button" id="btn-trigger-upload-banner" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.04] border border-white/10 text-xs font-medium text-white transition-all cursor-pointer">
                        <svg class="w-3.5 h-3.5 text-white/70" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                        <span>Choose Banner</span>
                      </button>
                      <span class="text-[10px] text-secondary font-mono">PNG, JPG, WebP up to 8 MB</span>
                    </div>

                    <div class="pt-1">
                      <div class="text-[10px] text-secondary uppercase tracking-wider font-semibold mb-2">Gradient Presets</div>
                      <div class="flex items-center gap-2.5 flex-wrap">
                        <button type="button" class="btn-preset-banner w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-gradient="linear-gradient(135deg, #0066FF 0%, #bf5af2 100%)" style="background: linear-gradient(135deg, #0066FF 0%, #bf5af2 100%)" title="Cyber"></button>
                        <button type="button" class="btn-preset-banner w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-gradient="linear-gradient(135deg, #0d1117 0%, #161b22 50%, #30d158 100%)" style="background: linear-gradient(135deg, #0d1117 0%, #30d158 100%)" title="Matrix"></button>
                        <button type="button" class="btn-preset-banner w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-gradient="linear-gradient(135deg, #ff453a 0%, #bf5af2 100%)" style="background: linear-gradient(135deg, #ff453a 0%, #bf5af2 100%)" title="Neon"></button>
                        <button type="button" class="btn-preset-banner w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-gradient="linear-gradient(135deg, #060609 0%, #1f2937 100%)" style="background: linear-gradient(135deg, #060609 0%, #1f2937 100%)" title="Dark"></button>
                        <button type="button" class="btn-preset-banner w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-gradient="linear-gradient(135deg, #3b82f6 0%, #8b5cf6 50%, #ec4899 100%)" style="background: linear-gradient(135deg, #3b82f6 0%, #ec4899 100%)" title="Sunset"></button>
                      </div>
                    </div>
                  </div>

                  <!-- Фон страницы -->
                  <div class="pt-3 border-t border-white/[0.06] space-y-3">
                    <div class="flex items-center justify-between">
                      <div>
                        <span class="font-semibold text-white text-xs block">Profile Page Background</span>
                        <div class="text-[11px] text-secondary mt-0.5">Displayed behind your profile page</div>
                      </div>
                      <span id="page-bg-action-wrapper">
                        ${curUser.profile_bg_url ? `
                          <button type="button" id="btn-remove-page-bg" class="text-[11px] text-accent-crimson hover:underline cursor-pointer">Reset Background</button>
                        ` : ''}
                      </span>
                    </div>

                    <div class="flex items-center gap-2.5 flex-wrap">
                      <input type="file" id="input-prof-page-bg" accept="image/png,image/jpeg,image/webp,image/gif" class="hidden">
                      <button type="button" id="btn-trigger-upload-page-bg" class="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] active:bg-white/[0.04] border border-white/10 text-xs font-medium text-white transition-all cursor-pointer">
                        <svg class="w-3.5 h-3.5 text-white/70" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12" />
                        </svg>
                        <span>Choose Image</span>
                      </button>
                      <span class="text-[10px] text-secondary font-mono">PNG, JPG, WebP up to 15 MB</span>
                    </div>

                    <div class="pt-1">
                      <div class="text-[10px] text-secondary uppercase tracking-wider font-semibold mb-2">Gradient Presets</div>
                      <div class="flex items-center gap-2.5 flex-wrap">
                        <button type="button" class="btn-preset-page-bg w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-bg="linear-gradient(135deg, #0052D4 0%, #4364F7 45%, #6FB1FC 75%, #00c6ff 100%)" style="background: linear-gradient(135deg, #0052D4 0%, #00c6ff 100%)" title="Aqua"></button>
                        <button type="button" class="btn-preset-page-bg w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-bg="linear-gradient(135deg, #7928CA 0%, #FF0080 50%, #4338CA 100%)" style="background: linear-gradient(135deg, #7928CA 0%, #FF0080 100%)" title="Neon"></button>
                        <button type="button" class="btn-preset-page-bg w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-bg="linear-gradient(135deg, #f72585 0%, #7209b7 40%, #3a0ca3 80%, #4361ee 100%)" style="background: linear-gradient(135deg, #f72585 0%, #4361ee 100%)" title="Sunset"></button>
                        <button type="button" class="btn-preset-page-bg w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-bg="linear-gradient(135deg, #0f172a 0%, #2e0854 45%, #0369a1 85%, #020617 100%)" style="background: linear-gradient(135deg, #0f172a 0%, #2e0854 100%)" title="Cyber"></button>
                        <button type="button" class="btn-preset-page-bg w-7 h-7 rounded-full border border-white/20 transition-all duration-150 hover:scale-110 active:scale-95 cursor-pointer shadow-sm relative focus:outline-none" data-bg="radial-gradient(ellipse at 50% 0%, #312e81 0%, #1e1b4b 40%, #030712 100%)" style="background: radial-gradient(ellipse at 50% 0%, #312e81 0%, #030712 100%)" title="Space"></button>
                      </div>
                    </div>
                  </div>

                  <!-- Glass effect -->
                  <div class="pt-3 border-t border-white/[0.06]">
                    <div class="flex items-center justify-between">
                      <div>
                        <span class="font-semibold text-white text-xs block">Glass Card Effect</span>
                        <div class="text-[11px] text-secondary mt-0.5">Translucent blur effect</div>
                      </div>
                      <label class="toggle-switch flex-shrink-0 ml-3">
                        <input type="checkbox" id="prof-liquid-glass" ${curUser.profile_liquid_glass === 0 ? '' : 'checked'}>
                        <span class="toggle-slider"></span>
                      </label>
                    </div>
                  </div>
                </div>

                <!-- Правая колонка: Единый интерактивный предпросмотр -->
                <div class="lg:col-span-6 flex flex-col justify-start space-y-2">
                  <div class="flex items-center justify-between mb-1">
                    <span class="text-xs font-semibold text-white/90">Interactive profile preview</span>
                    <span id="preview-mode-tag" class="text-[10px] font-mono px-2 py-0.5 rounded-full border ${curUser.profile_liquid_glass === 0 ? 'border-white/10 bg-white/[0.04] text-secondary' : 'border-sky-400/30 bg-sky-400/10 text-sky-300'} transition-all duration-200">
                      ${curUser.profile_liquid_glass === 0 ? 'Matte style' : 'Glass effect'}
                    </span>
                  </div>

                  <!-- Фон страницы с карточкой внутри -->
                  <div id="preview-page-bg-box" class="w-full rounded-2xl border border-white/10 overflow-hidden relative shadow-2xl bg-[#060609] bg-cover bg-center p-3.5 sm:p-4 transition-all duration-300" style="${curUser.profile_bg_url ? (curUser.profile_bg_url.startsWith('linear-gradient') || curUser.profile_bg_url.startsWith('radial-gradient') ? `background:${curUser.profile_bg_url}` : `background-image:url('${escapeHtml(curUser.profile_bg_url)}')`) : ''}">
                    <div class="absolute inset-0 bg-black/35 pointer-events-none"></div>

                    <!-- Карточка профиля с эффектом стекла -->
                    <div id="liquid-glass-preview-box" class="relative z-10 w-full rounded-xl border border-white/10 overflow-hidden shadow-lg transition-all duration-300">
                      <!-- Баннер -->
                      <div id="preview-banner-box" class="w-full h-24 sm:h-28 relative bg-cover bg-center transition-all duration-300 profile-banner-bg flex-shrink-0" style="${curUser.banner_url ? (curUser.banner_url.startsWith('linear-gradient') ? `background:${curUser.banner_url}` : `background-image:url('${escapeHtml(curUser.banner_url)}')`) : 'background: linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)'}">
                        <div class="absolute inset-0 bg-gradient-to-t from-[#060609]/90 via-transparent to-transparent"></div>
                      </div>

                      <!-- Аватарка + Инфо блок профиля -->
                      <div class="relative px-3.5 pb-3.5 -mt-7 sm:-mt-8 z-10 space-y-2">
                        <div class="flex items-end justify-between gap-2.5">
                          <div class="flex items-end gap-2.5 min-w-0">
                            <div class="relative w-14 h-14 sm:w-16 sm:h-16 rounded-2xl border-4 border-[#060609] bg-[#0e0e16] overflow-hidden flex-shrink-0 flex items-center justify-center text-lg font-bold font-mono text-brand-blue shadow-xl" id="preview-avatar-box">
                              ${curUser.avatar_url 
                                ? `<img src="${escapeHtml(curUser.avatar_url)}" alt="Avatar" class="w-full h-full object-cover transition-all duration-75" style="object-position: ${posInitX}% ${posInitY}%">`
                                : `<div class="w-full h-full flex items-center justify-center bg-brand-blue/10 text-brand-blue font-bold text-base">${escapeHtml((curUser.name || curUser.username || 'UA').slice(0, 2).toUpperCase())}</div>`}
                              <span class="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#060609]" title="Online"></span>
                            </div>
                            <div class="min-w-0 pb-0.5">
                              <div class="flex items-center gap-1.5 flex-wrap">
                                <span class="text-xs sm:text-sm font-bold text-white truncate leading-tight" id="preview-header-name">${escapeHtml(curUser.name || curUser.username || 'User')}</span>
                                ${(curUser.is_verified === 1 || curUser.verified) ? `
                                  <svg class="w-3.5 h-3.5 text-sky-400 flex-shrink-0" viewBox="0 0 24 24" fill="none">
      <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
      <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
    </svg>
                                ` : ''}
                                <span class="text-[8px] px-1 py-0.5 rounded bg-brand-blue/20 text-brand-blue font-mono font-semibold">PRO</span>
                              </div>
                              <div class="text-[10px] text-white/60 font-mono mt-0.5 truncate" id="preview-header-username">@${escapeHtml(curUser.username || 'user')}</div>
                            </div>
                          </div>
                        </div>

                        <!-- Status -->
                        <div class="pt-0.5">
                          <div class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/[0.06] text-[10px] text-white/90">
                            <span class="text-brand-blue font-bold"><i class="bi bi-chat-quote-fill"></i></span>
                            <span id="preview-header-status" class="italic truncate max-w-[200px]">${escapeHtml(curUser.status_text || 'Online in LarpAuth')}</span>
                          </div>
                        </div>

                        <!-- Статистика -->
                        <div class="grid grid-cols-2 gap-2 pt-1.5 border-t border-white/[0.06] text-[10px]">
                          <div class="p-1.5 rounded-lg bg-white/[0.02] border border-white/[0.04]">
                            <span class="text-secondary text-[8px] block">Organization</span>
                            <span class="font-semibold text-white truncate block text-[10px]" id="preview-header-company">${escapeHtml(curUser.company || 'UnoAuth Dev')}</span>
                          </div>
                          <div class="p-1.5 rounded-lg bg-white/[0.02] border border-white/[0.04]">
                            <span class="text-secondary text-[8px] block">Platform</span>
                            <span class="font-semibold text-accent-security flex items-center gap-1 text-[10px]">
                              <span class="w-1.5 h-1.5 rounded-full bg-accent-security animate-pulse"></span>
                              <span>Active Member</span>
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- ВКЛАДКА 3: МУЗЫКА ПРОФИЛЯ -->
            <div id="tab-pane-music" class="${initialTab === 'music' ? '' : 'hidden'} space-y-4">
              <div class="p-4 sm:p-5 rounded-xl bg-black/40 border border-white/[0.08] space-y-4">
                <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
                  <div>
                    <div class="font-semibold text-white text-xs flex items-center gap-2">
                      <svg class="w-4 h-4 text-brand-blue" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3" />
                      </svg>
                      <span>Profile Background Music</span>
                    </div>
                    <div class="text-[11px] text-secondary mt-0.5">Plays when visitors open your profile</div>
                  </div>
                  ${curUser.music_url ? `
                    <button type="button" id="btn-remove-music" class="px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-[10px] font-semibold text-accent-crimson transition-colors cursor-pointer self-start sm:self-auto">
                      Delete Track
                    </button>
                  ` : ''}
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label class="block text-[11px] text-secondary font-medium mb-1.5" for="prof-music-title">Track Title / Artist</label>
                    <input type="text" id="prof-music-title" value="${escapeHtml(curUser.music_title || '')}" placeholder="e.g. axxturel - 4evathuggin" maxlength="120" class="w-full px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-white text-xs focus:border-brand-blue focus:outline-none transition-colors">
                  </div>

                  <div>
                    <label class="block text-[11px] text-secondary font-medium mb-1.5">Audio File</label>
                    <div class="flex items-center gap-2">
                      <input type="file" id="input-prof-music" accept="audio/mpeg,audio/mp3,audio/wav,audio/ogg,audio/m4a,audio/aac,audio/flac" class="hidden">
                      <button type="button" id="btn-trigger-upload-music" class="flex-1 px-3.5 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-semibold text-white transition-colors cursor-pointer flex items-center justify-center gap-2 truncate">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
                        <span>${curUser.music_url ? 'Replace Audio' : 'Upload Audio (up to 15 MB)'}</span>
                      </button>
                    </div>
                    <div class="text-[10px] text-secondary mt-1">MP3, WAV, OGG, M4A, FLAC up to 15 MB</div>
                  </div>
                </div>

                <!-- Мини-плеер предпрослушивания в настройках с центровкой кнопки -->
                <div id="settings-audio-preview" class="${curUser.music_url ? '' : 'hidden'} p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06] flex items-center justify-between gap-3">
                  <div class="flex items-center gap-3 min-w-0">
                    <button type="button" id="btn-settings-preview-play" class="w-8 h-8 rounded-full bg-brand-blue/20 hover:bg-brand-blue/30 border border-brand-blue/40 text-brand-blue flex items-center justify-center flex-shrink-0 cursor-pointer p-0 m-0 leading-none">
                      <svg id="settings-audio-icon-play" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" class="m-auto translate-x-[0.5px]"><polygon points="6 4 18 12 6 20"/></svg>
                      <svg id="settings-audio-icon-pause" width="13" height="13" viewBox="0 0 24 24" fill="currentColor" class="hidden m-auto" style="display: none;"><rect x="5.5" y="4" width="4" height="16" rx="1.5"/><rect x="14.5" y="4" width="4" height="16" rx="1.5"/></svg>
                    </button>
                    <div class="min-w-0">
                      <div class="text-[10px] text-brand-blue font-semibold uppercase tracking-wider">Track Preview</div>
                      <div class="text-xs text-white font-medium truncate" id="settings-audio-title-display">${escapeHtml(curUser.music_title || 'Uploaded Track')}</div>
                    </div>
                  </div>
                  <audio id="settings-audio-el" src="${escapeHtml(curUser.music_url || '')}" preload="none" class="hidden"></audio>
                  <div class="text-[10px] font-mono text-accent-security bg-accent-security/15 px-2 py-0.5 rounded-full border border-accent-security/30 flex-shrink-0">
                    Ready to play
                  </div>
                </div>

                <div class="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-white/[0.04]">
                  <button type="button" class="btn-save-profile-trigger btn-apple-glow px-5 py-2 rounded-xl font-semibold text-xs cursor-pointer">
                    Save Changes
                  </button>
                  <span class="text-[11px] text-secondary">Don't forget to save track title</span>
                </div>
              </div>
            </div>

          </div>

          <!-- Блок Telegram 2FA -->
          <div class="p-5 sm:p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-4">
            <div class="border-b border-white/[0.06] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 class="font-bold text-sm text-white flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>
                  Two-Factor Authentication (Telegram 2FA)
                </h3>
                <p class="text-[11px] text-secondary mt-0.5">Interactive login confirmation via Telegram bot</p>
              </div>
              <div>
                ${tgActive
                  ? '<span class="px-2.5 py-1 rounded-lg bg-accent-security/15 border border-accent-security/30 text-accent-security font-mono text-[11px] font-bold flex items-center gap-1.5"><span class="w-2 h-2 rounded-full bg-accent-security animate-pulse"></span>2FA Active</span>'
                  : '<span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-secondary font-mono text-[11px]">2FA Disabled</span>'}
              </div>
            </div>

            ${secStatus.telegramBound ? `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <div>
                  <div class="font-bold text-white text-xs">Linked account: <span class="text-brand-blue font-mono">@${escapeHtml(secStatus.telegramUsername || secStatus.telegramId || 'ID')}</span></div>
                  <div class="text-secondary text-[11px] mt-0.5">Date привязки: ${escapeHtml(secStatus.telegramBoundAt ? new Date(secStatus.telegramBoundAt).toLocaleString('ru-RU') : 'not set')}</div>
                </div>
                <button type="button" id="btn-open-unbind-tg" class="px-4 py-2 rounded-xl border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-semibold transition-colors cursor-pointer">
                  Unlink Telegram
                </button>
              </div>
            ` : `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <div>
                  <div class="font-bold text-white text-xs">Telegram not linked</div>
                  <div class="text-secondary text-[11px] mt-0.5">Link your Telegram account to enable 2FA</div>
                </div>
                <button type="button" id="btn-open-bind-tg" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer">
                  Link Telegram
                </button>
              </div>
            `}

            <div class="mt-4 pt-4 border-t border-white/[0.06]">
              <div class="flex items-center justify-between mb-3">
                <span class="font-semibold text-white text-xs">Recent Login Attempts</span>
                <span class="text-secondary text-[11px]">Total: ${attempts.length}</span>
              </div>
              <div class="overflow-x-auto rounded-xl border border-white/[0.06] bg-black/40">
                <table class="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr class="border-b border-white/[0.06] text-secondary text-[11px]">
                      <th class="p-3 font-medium">Date / Время</th>
                      <th class="p-3 font-medium">IP / Location</th>
                      <th class="p-3 font-medium">Device / OS</th>
                      <th class="p-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-white/[0.04]">
                    ${attemptsRows}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          <!-- Блок активных сессий (Active Sessions) -->
          <div class="p-5 sm:p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-4" id="block-active-sessions">
            <div class="border-b border-white/[0.06] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 class="font-bold text-sm text-white flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>
                  Active Sessions
                </h3>
                <p class="text-[11px] text-secondary mt-0.5" id="user-sessions-count-subtitle">Devices and browsers signed in to your account</p>
              </div>
              <div class="flex items-center gap-2">
                <button type="button" id="btn-refresh-user-sessions" class="px-3 py-1.5 rounded-xl border border-white/10 hover:bg-white/5 text-secondary hover:text-white text-xs font-medium transition-colors flex items-center gap-1.5 cursor-pointer" title="Refresh list сессий">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2"/></svg>
                  <span>Refresh</span>
                </button>
                <button type="button" id="btn-revoke-other-sessions" class="px-3.5 py-1.5 rounded-xl border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M18.36 6.64a9 9 0 1 1-12.73 0"/><line x1="12" y1="2" x2="12" y2="12"/></svg>
                  <span>Terminate All Others</span>
                </button>
              </div>
            </div>

            <!-- Список сессий -->
            <div id="user-sessions-list-container" class="space-y-2.5">
              <div class="flex items-center justify-center p-6 text-secondary text-xs">
                <span class="w-2 h-2 rounded-full bg-brand-blue animate-pulse mr-2"></span>
                Loading active sessions…
              </div>
            </div>
          </div>

          <!-- Блок политик безопасности ядра -->
          <div class="p-5 sm:p-6 rounded-2xl bg-white/[0.02] border border-white/[0.08] space-y-4">
            <div class="border-b border-white/[0.06] pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 class="font-bold text-sm text-white flex items-center gap-2">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-accent-security"><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/></svg>
                  LarpShield Core Security Policies
                </h3>
                <p class="text-[11px] text-secondary mt-0.5">Global anti-debug, anti-dump, and protection settings</p>
              </div>
              <div>
                ${isAdmin
                  ? '<span class="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 font-mono text-[11px] font-bold">ROOT ADMIN</span>'
                  : '<span class="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-secondary font-mono text-[11px]">READ ONLY (ADMIN ONLY)</span>'}
              </div>
            </div>

            <div class="space-y-3">
              <div class="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <div>
                  <div class="font-bold text-white">Anti-Debug &amp; Hook Scanner</div>
                  <div class="text-secondary text-[11px]">Terminate process on ScyllaHide / x64dbg attach</div>
                </div>
                <label class="toggle-switch">
                  <input type="checkbox" id="set-anti-debug" ${settings.anti_debug ? 'checked' : ''} ${isAdmin ? '' : 'disabled'}>
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <div>
                  <div class="font-bold text-white">Anti-VM Protection</div>
                  <div class="text-secondary text-[11px]">Block execution in QEMU, VMware, Sandboxie</div>
                </div>
                <label class="toggle-switch">
                  <input type="checkbox" id="set-anti-vm" ${settings.anti_vm ? 'checked' : ''} ${isAdmin ? '' : 'disabled'}>
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <div>
                  <div class="font-bold text-white">Auto-ban on HWID spoofing</div>
                  <div class="text-secondary text-[11px]">Revoke license on TPM PCR mismatch</div>
                </div>
                <label class="toggle-switch">
                  <input type="checkbox" id="set-auto-ban" ${settings.auto_ban_spoofing ? 'checked' : ''} ${isAdmin ? '' : 'disabled'}>
                  <span class="toggle-slider"></span>
                </label>
              </div>

              <div class="flex items-center justify-between p-3.5 rounded-xl bg-white/[0.02] border border-white/[0.06]">
                <div>
                  <div class="font-bold text-white">Payload Streaming (Code-on-Demand)</div>
                  <div class="text-secondary text-[11px]">Decrypt critical bytecode in memory only after validation</div>
                </div>
                <label class="toggle-switch">
                  <input type="checkbox" id="set-payload" ${settings.payload_streaming ? 'checked' : ''} ${isAdmin ? '' : 'disabled'}>
                  <span class="toggle-slider"></span>
                </label>
              </div>
            </div>

            ${isAdmin ? `
              <div class="pt-2">
                <button type="button" id="btn-save-settings" class="btn-apple-glow px-5 py-2.5 rounded-xl font-semibold text-xs cursor-pointer">
                  Save Security Policies
                </button>
              </div>
            ` : `
              <div class="p-3.5 rounded-xl bg-brand-blue/5 border border-brand-blue/20 text-secondary text-[11px] flex items-center gap-2">
                <span>ℹ️</span>
                <span>Configured by administrator.</span>
              </div>
            `}
          </div>

        </div>
      `;

      // --- Tab Switching Logic (JellyRadio Component) ---
      function switchSettingsTab(tabName) {
        window._activeSettingsTab = tabName;
        ['general', 'appearance', 'music'].forEach(t => {
          const pane = document.getElementById(`tab-pane-${t}`);
          if (pane) {
            if (t === tabName) {
              pane.classList.remove('hidden');
            } else {
              pane.classList.add('hidden');
            }
          }
        });
      }

      const tabsEl = document.getElementById('profile-settings-tabs');
      if (tabsEl) {
        initJellyRadio(tabsEl, {
          items: [
            {
              value: 'general',
              label: 'Basic Info',
              icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="opacity-90"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>'
            },
            {
              value: 'appearance',
              label: 'Appearance',
              icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="opacity-90"><circle cx="12" cy="12" r="10"/><path d="m4.93 4.93 4.24 4.24"/><path d="m14.83 9.17 4.24-4.24"/><path d="m14.83 14.83 4.24 4.24"/><path d="m9.17 14.83-4.24 4.24"/></svg>'
            },
            {
              value: 'music',
              label: 'Music',
              icon: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="opacity-90"><path d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"/></svg>',
              badge: curUser.music_url ? '<span class="w-1.5 h-1.5 rounded-full bg-brand-blue ml-0.5" title="Track set"></span>' : ''
            }
          ],
          defaultValue: initialTab,
          onChange: (value) => {
            switchSettingsTab(value);
          },
          chipColor: '#27272a',
          activeColor: '#f5f5f5',
          textColor: '#f5f5f5',
          activeTextColor: '#18181b',
          size: 'md',
          gap: 8,
          radius: 18,
          swell: 0.2,
          barge: 6,
          shrink: 0.05,
          jelly: 1,
          bounce: 0.25,
          stagger: 22,
          stiffness: 580
        });
      }

      // --- Avatar upload & focus controls ---
      const inputAvatar = document.getElementById('input-prof-avatar');
      const btnTriggerAvatar = document.getElementById('btn-trigger-upload-avatar');
      const avatarBox = document.getElementById('preview-avatar-box');
      const btnToggleFocus = document.getElementById('btn-toggle-avatar-focus');
      const focusControls = document.getElementById('avatar-position-controls');

      btnToggleFocus?.addEventListener('click', () => {
        if (focusControls) {
          const isHidden = focusControls.classList.contains('hidden');
          if (isHidden) {
            focusControls.classList.remove('hidden');
            btnToggleFocus.classList.add('bg-white/[0.12]', 'text-white');
            btnToggleFocus.classList.remove('text-secondary');
          } else {
            focusControls.classList.add('hidden');
            btnToggleFocus.classList.remove('bg-white/[0.12]', 'text-white');
            btnToggleFocus.classList.add('text-secondary');
          }
        }
      });

      btnTriggerAvatar?.addEventListener('click', () => inputAvatar?.click());

      inputAvatar?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 5 * 1024 * 1024) {
          showToast('File size exceeds 5 MB', 'error');
          inputAvatar.value = '';
          return;
        }

        const allowed = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif'];
        if (!allowed.includes(file.type.toLowerCase())) {
          showToast('Only PNG, JPG, WebP, and GIF supported', 'error');
          inputAvatar.value = '';
          return;
        }

        setButtonLoading(btnTriggerAvatar, true, 'Loading…');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const base64Data = reader.result;
            const res = await apiFetch('/api/upload/avatar', {
              method: 'POST',
              body: JSON.stringify({ image: base64Data })
            });
            if (res && res.avatar_url) {
              curUser.avatar_url = res.avatar_url;
              state.currentUser = { ...state.currentUser, avatar_url: res.avatar_url };
              const storage = tokenStorage() || localStorage;
              storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
              updateProfileSidebar(state.currentUser);

              if (avatarBox) {
                avatarBox.innerHTML = `
                  <img src="${escapeHtml(res.avatar_url)}" alt="Avatar" class="w-full h-full object-cover transition-all duration-75" style="object-position: ${posInitX}% ${posInitY}%">
                  <span class="absolute bottom-1 right-1 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#060609]"></span>
                `;
              }
              const thumbBox = document.getElementById('preview-avatar-box-thumb');
              if (thumbBox) {
                thumbBox.innerHTML = `
                  <img src="${escapeHtml(res.avatar_url)}" alt="Avatar" class="w-full h-full object-cover transition-all duration-75" style="object-position: ${posInitX}% ${posInitY}%">
                  <span class="absolute bottom-0.5 right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-400 border-2 border-[#0e0e16]"></span>
                `;
              }
              const miniImg = document.querySelector('#liquid-glass-preview-box img');
              if (miniImg) miniImg.src = res.avatar_url;
              showToast('Avatar uploaded!', 'success');
              loadSettingsView();
            }
          } catch (err) {
            showToast(err.message || 'Error uploading avatar', 'error');
          } finally {
            setButtonLoading(btnTriggerAvatar, false);
            inputAvatar.value = '';
          }
        };
        reader.onerror = () => {
          showToast('Error reading file', 'error');
          setButtonLoading(btnTriggerAvatar, false);
          inputAvatar.value = '';
        };
        reader.readAsDataURL(file);
      });

      async function onRemoveAvatar() {
        try {
          await apiFetch('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ avatar_url: '' })
          });
          curUser.avatar_url = null;
          state.currentUser = { ...state.currentUser, avatar_url: null };
          const storage = tokenStorage() || localStorage;
          storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
          updateProfileSidebar(state.currentUser);
          showToast('Avatar reset', 'info');
          loadSettingsView();
        } catch (err) {
          showToast(err.message || 'Error resetting avatar', 'error');
        }
      }
      document.getElementById('btn-remove-avatar')?.addEventListener('click', onRemoveAvatar);

      // --- Avatar position sliders and presets ---
      const rangeX = document.getElementById('range-avatar-x');
      const rangeY = document.getElementById('range-avatar-y');
      const valPosBadge = document.getElementById('val-avatar-position');
      const labelPosX = document.getElementById('label-pos-x');
      const labelPosY = document.getElementById('label-pos-y');

      function updateAvatarPositionPreview(x, y) {
        const previewImg = avatarBox?.querySelector('img');
        if (previewImg) {
          previewImg.style.objectPosition = `${x}% ${y}%`;
        }
        const thumbImg = document.querySelector('#preview-avatar-box-thumb img');
        if (thumbImg) {
          thumbImg.style.objectPosition = `${x}% ${y}%`;
        }
        const bottomMiniImg = document.querySelector('#liquid-glass-preview-box img');
        if (bottomMiniImg) {
          bottomMiniImg.style.objectPosition = `${x}% ${y}%`;
        }
        if (valPosBadge) valPosBadge.textContent = `${x}% ${y}%`;
        if (labelPosX) labelPosX.textContent = `${x}%`;
        if (labelPosY) labelPosY.textContent = `${y}%`;
        if (rangeX) rangeX.value = x;
        if (rangeY) rangeY.value = y;
      }

      rangeX?.addEventListener('input', () => {
        updateAvatarPositionPreview(rangeX.value, rangeY?.value || 50);
      });
      rangeY?.addEventListener('input', () => {
        updateAvatarPositionPreview(rangeX?.value || 50, rangeY.value);
      });

      document.querySelectorAll('.btn-avatar-pos-preset').forEach(btn => {
        btn.addEventListener('click', () => {
          const x = parseInt(btn.getAttribute('data-x')) || 50;
          const y = parseInt(btn.getAttribute('data-y')) || 50;
          updateAvatarPositionPreview(x, y);
        });
      });

      // --- Banner upload & presets handlers ---
      const inputBanner = document.getElementById('input-prof-banner');
      const btnTriggerBanner = document.getElementById('btn-trigger-upload-banner');
      const bannerBox = document.getElementById('preview-banner-box');

      function updateBannerPresetHighlight(currentBanner) {
        document.querySelectorAll('.btn-preset-banner').forEach(btn => {
          const grad = btn.getAttribute('data-gradient');
          const isSelected = grad && currentBanner === grad;
          btn.style.boxShadow = isSelected ? '0 0 0 2px #0c0d14, 0 0 0 4px #2997ff' : '';
          btn.style.transform = isSelected ? 'scale(1.15)' : '';
        });
      }
      updateBannerPresetHighlight(curUser.banner_url);

      btnTriggerBanner?.addEventListener('click', () => inputBanner?.click());

      inputBanner?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 8 * 1024 * 1024) {
          showToast('Banner size exceeds 8 MB', 'error');
          inputBanner.value = '';
          return;
        }

        setButtonLoading(btnTriggerBanner, true, 'Loading…');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const base64Data = reader.result;
            const res = await apiFetch('/api/upload/banner', {
              method: 'POST',
              body: JSON.stringify({ image: base64Data })
            });
            if (res && res.banner_url) {
              curUser.banner_url = res.banner_url;
              state.currentUser = { ...state.currentUser, banner_url: res.banner_url };
              const storage = tokenStorage() || localStorage;
              storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
              if (bannerBox) {
                bannerBox.style.background = '';
                bannerBox.style.backgroundImage = `url('${escapeHtml(res.banner_url)}')`;
              }
              updateBannerPresetHighlight(null);
              showToast('Banner saved!', 'success');
              loadSettingsView();
            }
          } catch (err) {
            showToast(err.message || 'Error uploading banner', 'error');
          } finally {
            setButtonLoading(btnTriggerBanner, false);
            inputBanner.value = '';
          }
        };
        reader.onerror = () => {
          showToast('Error reading file', 'error');
          setButtonLoading(btnTriggerBanner, false);
          inputBanner.value = '';
        };
        reader.readAsDataURL(file);
      });

      document.querySelectorAll('.btn-preset-banner').forEach(presetBtn => {
        presetBtn.addEventListener('click', async () => {
          const gradient = presetBtn.getAttribute('data-gradient');
          if (!gradient) return;
          try {
            await apiFetch('/api/auth/profile', {
              method: 'PUT',
              body: JSON.stringify({ banner_url: gradient })
            });
            curUser.banner_url = gradient;
            state.currentUser = { ...state.currentUser, banner_url: gradient };
            const storage = tokenStorage() || localStorage;
            storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
            if (bannerBox) {
              bannerBox.style.backgroundImage = '';
              bannerBox.style.background = gradient;
            }
            updateBannerPresetHighlight(gradient);
            const bannerActionWrapper = document.getElementById('banner-action-wrapper');
            if (bannerActionWrapper && !document.getElementById('btn-remove-banner')) {
              bannerActionWrapper.innerHTML = `<button type="button" id="btn-remove-banner" class="text-[11px] text-accent-crimson hover:underline cursor-pointer">Reset Banner</button>`;
              document.getElementById('btn-remove-banner')?.addEventListener('click', onRemoveBanner);
            }
            showToast('Background color applied!', 'success');
          } catch (err) {
            showToast(err.message || 'Error saving background', 'error');
          }
        });
      });

      async function onRemoveBanner() {
        try {
          await apiFetch('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ banner_url: '' })
          });
          curUser.banner_url = null;
          state.currentUser = { ...state.currentUser, banner_url: null };
          const storage = tokenStorage() || localStorage;
          storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
          if (bannerBox) {
            bannerBox.style.backgroundImage = '';
            bannerBox.style.background = 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 100%)';
          }
          updateBannerPresetHighlight(null);
          showToast('Banner reset', 'info');
          loadSettingsView();
        } catch (err) {
          showToast(err.message || 'Error resetting banner', 'error');
        }
      }
      document.getElementById('btn-remove-banner')?.addEventListener('click', onRemoveBanner);

      // Живой предпросмотр при вводе имени, статуса и компании
      document.getElementById('prof-name')?.addEventListener('input', (e) => {
        const val = e.target.value.trim() || curUser.username || 'User';
        const namePreview = document.getElementById('preview-header-name');
        if (namePreview) namePreview.textContent = val;
      });

      document.getElementById('prof-status')?.addEventListener('input', (e) => {
        const val = e.target.value.trim() || 'Online in LarpAuth';
        const statusPreview = document.getElementById('preview-header-status');
        if (statusPreview) statusPreview.textContent = val;
      });

      document.getElementById('prof-company')?.addEventListener('input', (e) => {
        const val = e.target.value.trim() || 'UnoAuth Dev';
        const compPreview = document.getElementById('preview-header-company');
        if (compPreview) compPreview.textContent = val;
      });

      // --- Page Background & Liquid Glass handlers ---
      const inputPageBg = document.getElementById('input-prof-page-bg');
      const btnTriggerPageBg = document.getElementById('btn-trigger-upload-page-bg');
      const pageBgBox = document.getElementById('preview-page-bg-box');
      const toggleLiquidGlass = document.getElementById('prof-liquid-glass');
      let currentSelectedPageBg = curUser.profile_bg_url || null;

      function updatePageBgPreview(url) {
        currentSelectedPageBg = url ? String(url).trim() : null;
        if (pageBgBox) {
          if (currentSelectedPageBg && (currentSelectedPageBg.startsWith('linear-gradient') || currentSelectedPageBg.startsWith('radial-gradient'))) {
            pageBgBox.style.backgroundImage = '';
            pageBgBox.style.background = currentSelectedPageBg;
          } else if (currentSelectedPageBg) {
            pageBgBox.style.background = '';
            pageBgBox.style.backgroundImage = `url('${escapeHtml(currentSelectedPageBg)}')`;
          } else {
            pageBgBox.style.backgroundImage = '';
            pageBgBox.style.background = '#060609';
          }
        }
        const actionWrapper = document.getElementById('page-bg-action-wrapper');
        if (actionWrapper) {
          if (currentSelectedPageBg) {
            actionWrapper.innerHTML = `<button type="button" id="btn-remove-page-bg" class="text-[11px] text-accent-crimson hover:underline cursor-pointer">Reset Background</button>`;
            document.getElementById('btn-remove-page-bg')?.addEventListener('click', onRemovePageBg);
          } else {
            actionWrapper.innerHTML = '';
          }
        }
        // Highlight active preset swatch
        document.querySelectorAll('.btn-preset-page-bg').forEach(btn => {
          const bg = btn.getAttribute('data-bg');
          const isSelected = bg && currentSelectedPageBg === bg;
          btn.style.boxShadow = isSelected ? '0 0 0 2px #0c0d14, 0 0 0 4px #2997ff' : '';
          btn.style.transform = isSelected ? 'scale(1.15)' : '';
        });
      }

      async function onRemovePageBg() {
        try {
          await apiFetch('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ profile_bg_url: '' })
          });
          curUser.profile_bg_url = null;
          state.currentUser = { ...state.currentUser, profile_bg_url: null };
          const storage = tokenStorage() || localStorage;
          storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
          updatePageBgPreview(null);
          showToast('Background reset', 'info');
        } catch (err) {
          showToast(err.message || 'Error resetting background', 'error');
        }
      }

      document.getElementById('btn-remove-page-bg')?.addEventListener('click', onRemovePageBg);
      btnTriggerPageBg?.addEventListener('click', () => inputPageBg?.click());

      inputPageBg?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 15 * 1024 * 1024) {
          showToast('Background size exceeds 15 MB', 'error');
          inputPageBg.value = '';
          return;
        }

        setButtonLoading(btnTriggerPageBg, true, 'Loading…');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const base64Data = reader.result;
            const res = await apiFetch('/api/upload/background', {
              method: 'POST',
              body: JSON.stringify({ image: base64Data })
            });
            if (res && res.profile_bg_url) {
              curUser.profile_bg_url = res.profile_bg_url;
              state.currentUser = { ...state.currentUser, profile_bg_url: res.profile_bg_url };
              const storage = tokenStorage() || localStorage;
              storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
              updatePageBgPreview(res.profile_bg_url);
              showToast('Profile background uploaded', 'success');
            }
          } catch (err) {
            showToast(err.message || 'Error uploading background', 'error');
          } finally {
            setButtonLoading(btnTriggerPageBg, false);
            inputPageBg.value = '';
          }
        };
        reader.onerror = () => {
          showToast('Error reading file', 'error');
          setButtonLoading(btnTriggerPageBg, false);
          inputPageBg.value = '';
        };
        reader.readAsDataURL(file);
      });

      document.querySelectorAll('.btn-preset-page-bg').forEach(presetBtn => {
        presetBtn.addEventListener('click', async () => {
          const bg = presetBtn.getAttribute('data-bg');
          if (!bg) return;
          try {
            await apiFetch('/api/auth/profile', {
              method: 'PUT',
              body: JSON.stringify({ profile_bg_url: bg })
            });
            curUser.profile_bg_url = bg;
            state.currentUser = { ...state.currentUser, profile_bg_url: bg };
            const storage = tokenStorage() || localStorage;
            storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
            updatePageBgPreview(bg);
            showToast('Page background applied', 'success');
          } catch (err) {
            showToast(err.message || 'Error saving background', 'error');
          }
        });
      });

      function updateLiquidGlassPreview(enabled) {
        const previewBox = document.getElementById('liquid-glass-preview-box');
        const previewTag = document.getElementById('preview-mode-tag');
        if (!previewBox) return;
        if (enabled) {
          if (typeof window.applyGlassSurface === 'function') {
            window.applyGlassSurface(previewBox, {
              borderRadius: 16,
              displace: 0,
              distortionScale: -150,
              redOffset: -30,
              greenOffset: 15,
              blueOffset: 25,
              brightness: 60,
              opacity: 0.8,
              mixBlendMode: 'screen',
              backgroundOpacity: 0.08,
              blur: 11
            });
          } else {
            previewBox.style.background = 'linear-gradient(135deg, rgba(255, 255, 255, 0.22) 0%, rgba(255, 255, 255, 0.05) 50%, rgba(255, 255, 255, 0.12) 100%)';
            previewBox.style.border = '1px solid rgba(255, 255, 255, 0.35)';
            previewBox.style.boxShadow = 'inset 0 1px 1px 0 rgba(255, 255, 255, 0.7), inset 0 0 16px 0 rgba(255, 255, 255, 0.08), 0 12px 28px -4px rgba(0, 0, 0, 0.45)';
            previewBox.style.backdropFilter = 'blur(16px)';
            previewBox.style.webkitBackdropFilter = 'blur(16px)';
          }
          if (previewTag) {
            previewTag.textContent = 'Liquid Glass (GlassSurface)';
            previewTag.className = 'text-[10px] font-mono px-2 py-0.5 rounded-full border border-sky-400/30 bg-sky-400/10 text-sky-300 transition-all duration-200';
          }
        } else {
          if (typeof window.removeGlassSurface === 'function') {
            window.removeGlassSurface(previewBox);
          }
          previewBox.style.background = '#111116';
          previewBox.style.border = '1px solid rgba(255, 255, 255, 0.08)';
          previewBox.style.boxShadow = '0 10px 24px -4px rgba(0, 0, 0, 0.55)';
          previewBox.style.backdropFilter = 'none';
          previewBox.style.webkitBackdropFilter = 'none';
          if (previewTag) {
            previewTag.textContent = 'Matte style';
            previewTag.className = 'text-[10px] font-mono px-2 py-0.5 rounded-full border border-white/10 bg-white/[0.04] text-secondary transition-all duration-200';
          }
        }
      }

      // Initial state of liquid glass preview and background presets
      updateLiquidGlassPreview(curUser.profile_liquid_glass !== 0);
      updatePageBgPreview(curUser.profile_bg_url);

      toggleLiquidGlass?.addEventListener('change', async () => {
        const enabled = toggleLiquidGlass.checked ? 1 : 0;
        updateLiquidGlassPreview(Boolean(enabled));
        try {
          await apiFetch('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ profile_liquid_glass: enabled })
          });
          curUser.profile_liquid_glass = enabled;
          state.currentUser = { ...state.currentUser, profile_liquid_glass: enabled };
          const storage = tokenStorage() || localStorage;
          storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
          showToast(enabled ? 'Glass effect enabled' : 'Glass effect disabled', 'info');
        } catch (err) {
          showToast(err.message || 'Error updating effect', 'error');
          toggleLiquidGlass.checked = !enabled;
          updateLiquidGlassPreview(!enabled);
        }
      });

      // --- Profile Music handlers ---
      const inputMusic = document.getElementById('input-prof-music');
      const btnTriggerMusic = document.getElementById('btn-trigger-upload-music');
      const btnRemoveMusic = document.getElementById('btn-remove-music');
      const musicTitleInput = document.getElementById('prof-music-title');
      const audioPreviewBox = document.getElementById('settings-audio-preview');
      const audioPreviewEl = document.getElementById('settings-audio-el');
      const btnPreviewPlay = document.getElementById('btn-settings-preview-play');
      const iconPreviewPlay = document.getElementById('settings-audio-icon-play');
      const iconPreviewPause = document.getElementById('settings-audio-icon-pause');
      const titleDisplay = document.getElementById('settings-audio-title-display');

      let currentUploadedMusicUrl = curUser.music_url || null;

      btnTriggerMusic?.addEventListener('click', () => inputMusic?.click());

      inputMusic?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        if (file.size > 15 * 1024 * 1024) {
          showToast('Audio size exceeds 15 MB', 'error');
          inputMusic.value = '';
          return;
        }

        if (musicTitleInput && !musicTitleInput.value.trim()) {
          const cleanName = file.name.replace(/\.[^/.]+$/, '');
          musicTitleInput.value = cleanName;
        }

        setButtonLoading(btnTriggerMusic, true, 'Uploading audio…');
        const reader = new FileReader();
        reader.onload = async () => {
          try {
            const base64Data = reader.result;
            const res = await apiFetch('/api/upload/music', {
              method: 'POST',
              body: JSON.stringify({ audio: base64Data })
            });
            if (res && res.music_url) {
              currentUploadedMusicUrl = res.music_url;
              curUser.music_url = res.music_url;
              state.currentUser = { ...state.currentUser, music_url: res.music_url };
              if (musicTitleInput?.value.trim()) {
                curUser.music_title = musicTitleInput.value.trim();
                state.currentUser.music_title = musicTitleInput.value.trim();
              }
              const storage = tokenStorage() || localStorage;
              storage.setItem('unoauth_user', JSON.stringify(state.currentUser));

              if (audioPreviewEl) {
                audioPreviewEl.src = res.music_url;
              }
              if (titleDisplay) {
                titleDisplay.textContent = musicTitleInput?.value || file.name;
              }
              if (audioPreviewBox) {
                audioPreviewBox.classList.remove('hidden');
              }
              showToast('Audio track saved!', 'success');
              loadSettingsView();
            }
          } catch (err) {
            showToast(err.message || 'Error uploading audio', 'error');
          } finally {
            setButtonLoading(btnTriggerMusic, false);
            inputMusic.value = '';
          }
        };
        reader.onerror = () => {
          showToast('Error reading file', 'error');
          setButtonLoading(btnTriggerMusic, false);
          inputMusic.value = '';
        };
        reader.readAsDataURL(file);
      });

      function updateSettingsPreviewPlayState(playing) {
        if (iconPreviewPlay) {
          iconPreviewPlay.style.display = playing ? 'none' : 'block';
          if (playing) iconPreviewPlay.classList.add('hidden'); else iconPreviewPlay.classList.remove('hidden');
        }
        if (iconPreviewPause) {
          iconPreviewPause.style.display = playing ? 'block' : 'none';
          if (playing) iconPreviewPause.classList.remove('hidden'); else iconPreviewPause.classList.add('hidden');
        }
      }

      btnPreviewPlay?.addEventListener('click', () => {
        if (!audioPreviewEl) return;
        if (audioPreviewEl.paused) {
          audioPreviewEl.play().then(() => updateSettingsPreviewPlayState(true)).catch(() => {});
        } else {
          audioPreviewEl.pause();
          updateSettingsPreviewPlayState(false);
        }
      });

      audioPreviewEl?.addEventListener('play', () => updateSettingsPreviewPlayState(true));
      audioPreviewEl?.addEventListener('pause', () => updateSettingsPreviewPlayState(false));
      audioPreviewEl?.addEventListener('ended', () => updateSettingsPreviewPlayState(false));
      updateSettingsPreviewPlayState(false);

      btnRemoveMusic?.addEventListener('click', async () => {
        try {
          if (audioPreviewEl) {
            audioPreviewEl.pause();
            audioPreviewEl.currentTime = 0;
          }
          await apiFetch('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify({ music_url: '', music_title: '' })
          });
          curUser.music_url = null;
          curUser.music_title = null;
          currentUploadedMusicUrl = null;
          state.currentUser = { ...state.currentUser, music_url: null, music_title: null };
          const storage = tokenStorage() || localStorage;
          storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
          showToast('Profile music removed', 'info');
          loadSettingsView();
        } catch (err) {
          showToast(err.message || 'Error removing music', 'error');
        }
      });

      // Copy profile link in settings
      document.getElementById('btn-copy-settings-profile-link')?.addEventListener('click', async () => {
        const url = `${window.location.origin}/profile.html?u=${encodeURIComponent(curUser.username || '')}`;
        try {
          await navigator.clipboard.writeText(url);
          showToast('Profile link copied!', 'success');
        } catch (_) {
          prompt('Your profile link:', url);
        }
      });

      // Profile save handler
      document.getElementById('btn-save-profile')?.addEventListener('click', async () => {
        const name = (document.getElementById('prof-name')?.value || '').trim();
        const company = (document.getElementById('prof-company')?.value || '').trim();
        const status_text = (document.getElementById('prof-status')?.value || '').trim();
        const bio = (document.getElementById('prof-bio')?.value || '').trim();
        const pwd = document.getElementById('prof-password')?.value || '';
        const posX = document.getElementById('range-avatar-x')?.value || 50;
        const posY = document.getElementById('range-avatar-y')?.value || 50;
        const avatar_position = `${posX}% ${posY}%`;
        const music_title = (document.getElementById('prof-music-title')?.value || '').trim();

        if (!name) {
          showToast('Name cannot be empty', 'error');
          document.getElementById('prof-name')?.focus();
          return;
        }

        const profile_liquid_glass = document.getElementById('prof-liquid-glass')?.checked ? 1 : 0;
        const body = { name, company, status_text, bio, avatar_position, music_title, profile_liquid_glass };
        if (currentSelectedPageBg !== undefined) {
          body.profile_bg_url = currentSelectedPageBg || '';
        }
        if (currentUploadedMusicUrl !== undefined) {
          body.music_url = currentUploadedMusicUrl;
        }

        if (pwd) {
          if (pwd.length < 6) {
            showToast('New password must be at least 6 characters', 'error');
            document.getElementById('prof-password')?.focus();
            return;
          }
          body.password = pwd;
        }

        const saveBtn = document.getElementById('btn-save-profile');
        setButtonLoading(saveBtn, true, 'Saving…');
        try {
          const res = await apiFetch('/api/auth/profile', {
            method: 'PUT',
            body: JSON.stringify(body)
          });
          if (res && res.user) {
            state.currentUser = { ...state.currentUser, ...res.user };
            Object.assign(curUser, res.user);
            const storage = tokenStorage() || localStorage;
            storage.setItem('unoauth_user', JSON.stringify(state.currentUser));
            updateProfileSidebar(state.currentUser);
            showToast('Profile updated!', 'success');
            const pwdInput = document.getElementById('prof-password');
            if (pwdInput) pwdInput.value = '';
            if (pwd) {
              renderUserActiveSessions().catch(() => {});
            }
          }
        } catch (err) {
          showToast(err.message || 'Error saving profile', 'error');
        } finally {
          setButtonLoading(saveBtn, false);
        }
      });

      document.querySelectorAll('.btn-save-profile-trigger').forEach(btn => {
        btn.addEventListener('click', () => {
          document.getElementById('btn-save-profile')?.click();
        });
      });

      // --- Active Sessions Manager ---
      async function renderUserActiveSessions() {
        const listContainer = document.getElementById('user-sessions-list-container');
        const subtitleEl = document.getElementById('user-sessions-count-subtitle');
        const btnRevokeOthers = document.getElementById('btn-revoke-other-sessions');
        if (!listContainer) return;

        try {
          const res = await apiFetch('/api/sessions');
          const sessions = (res && Array.isArray(res.sessions)) ? res.sessions : [];

          if (subtitleEl) {
            const count = sessions.length;
            subtitleEl.textContent = `${count} ${count === 1 ? 'active device' : (count > 1 && count < 5 ? 'active devices' : 'active devices')} в вашей учётной записи`;
          }

          const hasOthers = sessions.some(s => !s.is_current);
          if (btnRevokeOthers) {
            btnRevokeOthers.style.display = hasOthers ? 'inline-flex' : 'none';
          }

          if (sessions.length === 0) {
            listContainer.innerHTML = `
              <div class="p-6 text-center text-secondary text-xs">
                No active sessions
              </div>
            `;
            return;
          }

          const formatTimeAgo = (iso) => {
            if (!iso) return '—';
            const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
            if (isNaN(diffSec) || diffSec < 0) return 'Just now';
            if (diffSec < 60) return 'Just now';
            const mins = Math.floor(diffSec / 60);
            if (mins < 60) return `${mins}m ago`;
            const hours = Math.floor(diffSec / 60);
            if (hours < 24) return `${hours}h ago`;
            const days = Math.floor(hours / 24);
            if (days < 30) return `${days}d ago`;
            return new Date(iso).toLocaleDateString('ru-RU');
          };

          const getDeviceIcon = (device) => {
            const d = String(device || '').toLowerCase();
            if (d.includes('mobile') || d.includes('phone')) {
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue shrink-0"><rect x="5" y="2" width="14" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`;
            }
            if (d.includes('tablet') || d.includes('ipad')) {
              return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue shrink-0"><rect x="4" y="2" width="16" height="20" rx="2"/><line x1="12" y1="18" x2="12.01" y2="18"/></svg>`;
            }
            return `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="text-brand-blue shrink-0"><rect x="2" y="3" width="20" height="14" rx="2"/><line x1="8" y1="21" x2="16" y2="21"/><line x1="12" y1="17" x2="12" y2="21"/></svg>`;
          };

          listContainer.innerHTML = sessions.map(s => {
            const isCurrent = !!s.is_current;
            const createdDate = s.created_at ? new Date(s.created_at).toLocaleString('ru-RU') : '—';
            const lastActiveDate = s.last_active_at ? new Date(s.last_active_at).toLocaleString('ru-RU') : createdDate;
            const timeAgo = formatTimeAgo(s.last_active_at || s.created_at);

            return `
              <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl ${isCurrent ? 'bg-brand-blue/[0.05] border border-brand-blue/30 shadow-sm' : 'bg-white/[0.02] border border-white/[0.06]'} transition-colors">
                <div class="flex items-center gap-3 min-w-0">
                  <div class="w-10 h-10 rounded-xl ${isCurrent ? 'bg-brand-blue/20 text-brand-blue' : 'bg-white/[0.04] text-secondary'} flex items-center justify-center shrink-0">
                    ${getDeviceIcon(s.device)}
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="font-bold text-white text-xs truncate">${escapeHtml(s.browser || 'Browser')}</span>
                      <span class="text-secondary text-[11px]">• ${escapeHtml(s.os || 'ОС')}</span>
                      ${isCurrent ? `
                        <span class="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-accent-security/20 text-accent-security border border-accent-security/30 flex items-center gap-1">
                          <span class="w-1.5 h-1.5 rounded-full bg-accent-security animate-pulse"></span>
                          Current device
                        </span>
                      ` : ''}
                    </div>
                    <div class="flex items-center gap-2 text-[11px] text-secondary mt-0.5 font-mono flex-wrap">
                      <span>IP: <span class="text-white/80">${escapeHtml(s.ip_address || '127.0.0.1')}</span></span>
                      <span>•</span>
                      <span title="Last active: ${escapeHtml(lastActiveDate)}">Activity: <span class="text-white/80">${escapeHtml(timeAgo)}</span></span>
                      <span>•</span>
                      <span class="hidden md:inline" title="Created: ${escapeHtml(createdDate)}">Login: ${escapeHtml(createdDate)}</span>
                    </div>
                  </div>
                </div>

                <div class="flex items-center gap-2 shrink-0 self-end sm:self-center">
                  ${!isCurrent ? `
                    <button type="button" class="btn-revoke-user-session px-3 py-1.5 rounded-xl border border-accent-crimson/30 hover:bg-accent-crimson/20 text-accent-crimson text-xs font-semibold transition-colors flex items-center gap-1.5 cursor-pointer" data-id="${escapeHtml(s.id)}" data-title="${escapeHtml(s.browser)} (${escapeHtml(s.os)})">
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
                      <span>Terminate</span>
                    </button>
                  ` : `
                    <span class="text-[11px] text-accent-security font-mono px-2 py-1 font-semibold">Active now</span>
                  `}
                </div>
              </div>
            `;
          }).join('');

          // Bind single session revocation handlers
          listContainer.querySelectorAll('.btn-revoke-user-session').forEach(btn => {
            btn.onclick = async () => {
              const sid = btn.dataset.id;
              const title = btn.dataset.title || 'session';
              if (!sid) return;
              if (!confirm(`Terminate ${title}? That device will be signed out.`)) {
                return;
              }
              setButtonLoading(btn, true, '…');
              try {
                await apiFetch(`/api/sessions/${sid}`, { method: 'DELETE' });
                showToast('Session terminated', 'success');
                await renderUserActiveSessions();
              } catch (err) {
                showToast(err.message || 'Error terminating session', 'error');
                setButtonLoading(btn, false);
              }
            };
          });

        } catch (err) {
          console.error('[Sessions] Failed to load active sessions:', err);
          listContainer.innerHTML = `
            <div class="p-4 rounded-xl bg-accent-crimson/10 border border-accent-crimson/20 text-accent-crimson text-xs text-center">
              Failed to load active sessions (${escapeHtml(err.message)})
            </div>
          `;
        }
      }

      // Initial render of active sessions
      renderUserActiveSessions();

      // Refresh button
      document.getElementById('btn-refresh-user-sessions')?.addEventListener('click', async () => {
        const btn = document.getElementById('btn-refresh-user-sessions');
        setButtonLoading(btn, true, '…');
        await renderUserActiveSessions();
        setButtonLoading(btn, false);
      });

      // Revoke all other sessions button
      document.getElementById('btn-revoke-other-sessions')?.addEventListener('click', async () => {
        const btn = document.getElementById('btn-revoke-other-sessions');
        if (!confirm('Terminate ALL other active sessions?')) {
          return;
        }
        setButtonLoading(btn, true, 'Terminating…');
        try {
          const res = await apiFetch('/api/sessions/other', { method: 'DELETE' });
          const count = res.revoked_count || 0;
          showToast(`Terminated all other sessions (${count})`, 'success');
          await renderUserActiveSessions();
        } catch (err) {
          showToast(err.message || 'Error terminating other sessions', 'error');
        } finally {
          setButtonLoading(btn, false);
        }
      });

      // Admin core settings save handler
      if (isAdmin) {
        document.getElementById('btn-save-settings')?.addEventListener('click', async () => {
          const body = {
            anti_debug: !!document.getElementById('set-anti-debug')?.checked,
            anti_vm: !!document.getElementById('set-anti-vm')?.checked,
            auto_ban_spoofing: !!document.getElementById('set-auto-ban')?.checked,
            payload_streaming: !!document.getElementById('set-payload')?.checked
          };
          const saveBtn = document.getElementById('btn-save-settings');
          setButtonLoading(saveBtn, true, 'Saving…');
          try {
            await apiFetch('/api/settings', { method: 'PUT', body: JSON.stringify(body) });
            showToast('Security policies updated', 'success');
          } catch (err) {
            showToast(err.message || 'Failed to save policies', 'error');
          } finally {
            setButtonLoading(saveBtn, false);
          }
        });
      }

      // Telegram 2FA modals & actions
      const modalBind = document.getElementById('modal-bind-telegram');
      const modalUnbind = document.getElementById('modal-unbind-telegram');

      const closeBindModal = () => {
        stopBindTgPolling();
        modalBind?.classList.add('hidden');
        if (modalBind) modalBind.style.display = 'none';
      };
      const closeUnbindModal = () => {
        modalUnbind?.classList.add('hidden');
        if (modalUnbind) modalUnbind.style.display = 'none';
      };

      const btnCloseBind = document.getElementById('btn-close-bind-tg-modal');
      if (btnCloseBind) btnCloseBind.onclick = closeBindModal;
      const btnCancelBind = document.getElementById('btn-cancel-bind-tg');
      if (btnCancelBind) btnCancelBind.onclick = closeBindModal;

      const btnCloseUnbind = document.getElementById('btn-close-unbind-tg-modal');
      if (btnCloseUnbind) btnCloseUnbind.onclick = closeUnbindModal;
      const btnCancelUnbind = document.getElementById('btn-cancel-unbind-tg');
      if (btnCancelUnbind) btnCancelUnbind.onclick = closeUnbindModal;

      const btnCopyBindCode = document.getElementById('btn-copy-bind-code');
      if (btnCopyBindCode) {
        btnCopyBindCode.onclick = () => {
          const code = document.getElementById('bind-tg-code-display')?.textContent.trim();
          if (!code) return;
          navigator.clipboard?.writeText(code)
            .then(() => showToast('Link code copied to clipboard', 'success'))
            .catch(() => showToast('Failed to copy', 'error'));
        };
      }

      const btnOpenBind = document.getElementById('btn-open-bind-tg');
      if (btnOpenBind) {
        btnOpenBind.onclick = async () => {
          btnOpenBind.disabled = true;
          try {
            const res = await apiFetch('/api/auth/telegram/bind-init', { method: 'POST' });
            if (!res || !res.codeWord) throw new Error('Failed to get link code');

            const codeEl = document.getElementById('bind-tg-code-display');
            if (codeEl) codeEl.textContent = res.codeWord;

            const botLink = document.getElementById('bind-tg-bot-link');
            if (botLink) {
              botLink.href = res.botUrl || `https://t.me/${res.botUsername}`;
              botLink.textContent = `@${res.botUsername}`;
            }

            modalBind?.classList.remove('hidden');
            if (modalBind) modalBind.style.display = 'flex';

            const timerEl = document.getElementById('bind-tg-timer');
            const expireTime = res.expiresAt ? new Date(res.expiresAt).getTime() : Date.now() + 300000;

            stopBindTgPolling();

            const updateBindTimer = () => {
              const rem = Math.max(0, Math.floor((expireTime - Date.now()) / 1000));
              if (timerEl) timerEl.textContent = `Waiting for bot message (${rem}s)…`;
              if (rem <= 0) {
                stopBindTgPolling();
                showToast('Code expired', 'error');
                modalBind?.classList.add('hidden');
                if (modalBind) modalBind.style.display = 'none';
              }
            };
            updateBindTimer();
            bindTgCountdownInterval = setInterval(updateBindTimer, 1000);

            bindTgPollInterval = setInterval(async () => {
              try {
                const statusRes = await apiFetch(`/api/auth/telegram/bind-status?token=${encodeURIComponent(res.token)}`);
                if (statusRes && statusRes.isBound) {
                  stopBindTgPolling();
                  modalBind?.classList.add('hidden');
                  if (modalBind) modalBind.style.display = 'none';
                  showToast('Telegram linked. 2FA enabled', 'success');
                  loadSettingsView();
                }
              } catch (e) { /* transient errors ignored */ }
            }, 2000);
          } catch (err) {
            showToast(err.message || 'Failed to start Telegram linking', 'error');
          } finally {
            btnOpenBind.disabled = false;
          }
        };
      }

      const btnOpenUnbind = document.getElementById('btn-open-unbind-tg');
      if (btnOpenUnbind) {
        btnOpenUnbind.onclick = () => {
          const pwdInput = document.getElementById('unbind-tg-password');
          if (pwdInput) pwdInput.value = '';
          modalUnbind?.classList.remove('hidden');
          if (modalUnbind) modalUnbind.style.display = 'flex';
        };
      }

      const formUnbind = document.getElementById('form-unbind-telegram');
      if (formUnbind) {
        formUnbind.onsubmit = async (e) => {
          e.preventDefault();
          const pwd = document.getElementById('unbind-tg-password')?.value;
          if (!pwd) {
            showToast('Enter current password', 'error');
            return;
          }
          const submitBtn = document.getElementById('btn-confirm-unbind-tg');
          setButtonLoading(submitBtn, true, 'Unlinking…');
          try {
            await apiFetch('/api/auth/telegram/unbind', {
              method: 'POST',
              body: JSON.stringify({ currentPassword: pwd })
            });
            closeUnbindModal();
            showToast('Telegram unlinked, 2FA disabled', 'success');
            loadSettingsView();
          } catch (err) {
            showToast(err.message || 'Failed to unlink Telegram', 'error');
          } finally {
            setButtonLoading(submitBtn, false);
          }
        };
      }

    } catch (e) {
      console.error('Failed to load settings view:', e);
      container.innerHTML = `
        <div class="p-8 rounded-2xl bg-white/[0.02] border border-white/[0.08] text-center space-y-3 max-w-md mx-auto">
          <div class="text-2xl text-amber-400"><i class="bi bi-exclamation-triangle-fill"></i></div>
          <div class="text-sm font-bold text-white">Failed to load settings</div>
          <div class="text-xs text-secondary">${escapeHtml(e.message || 'Unknown error')}</div>
          <div class="pt-2">
            <button type="button" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold" id="btn-retry-settings">Retry</button>
          </div>
        </div>
      `;
      document.getElementById('btn-retry-settings')?.addEventListener('click', () => loadSettingsView());
    }
  }

  let activeAdminTab = 'users';

  const modalAdminUserEdit = document.getElementById('modal-admin-user-edit');
  const btnCloseAdminEdit = document.getElementById('btn-close-admin-edit');
  const formAdminUserEdit = document.getElementById('form-admin-user-edit');
  const adminEditUserId = document.getElementById('admin-edit-user-id');
  const adminEditName = document.getElementById('admin-edit-name');
  const adminEditRole = document.getElementById('admin-edit-role');
  const adminEditPlan = document.getElementById('admin-edit-plan');
  const adminEditCompany = document.getElementById('admin-edit-company');
  const adminEditUserUsername = document.getElementById('admin-edit-user-username');
  const adminEditVerified = document.getElementById('admin-edit-verified');

  const modalAdminCreateUser = document.getElementById('modal-admin-create-user');
  const btnCloseAdminCreate = document.getElementById('btn-close-admin-create');
  const btnAdminAddUser = document.getElementById('btn-admin-add-user');
  const btnAdminBackupTg = document.getElementById('btn-admin-backup-tg');
  btnAdminBackupTg?.addEventListener('click', async () => {
    const originalText = btnAdminBackupTg.innerHTML;
    try {
      btnAdminBackupTg.disabled = true;
      btnAdminBackupTg.innerHTML = `<span class="inline-block animate-spin mr-1.5">⏳</span> Sending backup...`;

      const data = await apiFetch('/api/admin/backup/telegram', {
        method: 'POST',
        body: {}
      });

      showToast(`✅ Backup sent to Telegram! File: ${data.fileName || 'unoauth_backup.db.gz'} (${data.gzSizeMb || '0'} MB)`, 'success');
    } catch (err) {
      showToast(`❌ Backup error: ${err.message}`, 'error');
    } finally {
      btnAdminBackupTg.disabled = false;
      btnAdminBackupTg.innerHTML = originalText;
    }
  });
  const formAdminCreateUser = document.getElementById('form-admin-create-user');
  const adminCreateVerified = document.getElementById('admin-create-verified');

  btnCloseAdminEdit?.addEventListener('click', () => {
    modalAdminUserEdit?.classList.add('hidden');
    if (modalAdminUserEdit) modalAdminUserEdit.style.display = 'none';
  });

  btnCloseAdminCreate?.addEventListener('click', () => {
    modalAdminCreateUser?.classList.add('hidden');
    if (modalAdminCreateUser) modalAdminCreateUser.style.display = 'none';
  });

  btnAdminAddUser?.addEventListener('click', () => {
    formAdminCreateUser?.reset();
    if (adminCreateVerified) adminCreateVerified.checked = false;
    modalAdminCreateUser?.classList.remove('hidden');
    if (modalAdminCreateUser) modalAdminCreateUser.style.display = 'flex';
  });

  formAdminCreateUser?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const name = document.getElementById('admin-create-name').value.trim();
    const username = document.getElementById('admin-create-username').value.trim();
    const password = document.getElementById('admin-create-password').value;
    const role = document.getElementById('admin-create-role').value;
    const plan = document.getElementById('admin-create-plan').value;
    const company = document.getElementById('admin-create-company').value.trim();
    const is_verified = adminCreateVerified?.checked ? 1 : 0;

    try {
      await apiFetch('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({ name, username, password, role, plan, company, is_verified })
      });
      modalAdminCreateUser?.classList.add('hidden');
      if (modalAdminCreateUser) modalAdminCreateUser.style.display = 'none';
      showToast(`User ${username} created`, 'success');
      loadAdminView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  formAdminUserEdit?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const id = adminEditUserId.value;
    const name = adminEditName.value.trim();
    const role = adminEditRole.value;
    const plan = adminEditPlan.value;
    const company = adminEditCompany.value.trim();
    const is_verified = adminEditVerified?.checked ? 1 : 0;

    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ name, role, plan, company, is_verified })
      });
      modalAdminUserEdit?.classList.add('hidden');
      if (modalAdminUserEdit) modalAdminUserEdit.style.display = 'none';
      showToast('User account updated', 'success');
      loadAdminView();
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const modalAdminUserSessions = document.getElementById('modal-admin-user-sessions');
  const btnCloseAdminSessions = document.getElementById('btn-close-admin-sessions');
  const btnAdminRevokeAllUserSessions = document.getElementById('btn-admin-revoke-all-user-sessions');
  let currentInspectedUserId = null;
  let currentInspectedUserName = null;

  function formatUserAgent(ua) {
    if (!ua || ua === 'Unknown') return 'Unknown client';
    if (ua === 'Telegram' || ua.includes('TelegramBot')) return 'Telegram Bot';
    if (ua.includes('Postman')) return 'Postman API';
    if (ua.includes('curl/')) return 'cURL / CLI';
    let browser = 'Browser';
    if (ua.includes('Edg/')) browser = 'Edge';
    else if (ua.includes('Chrome/')) browser = 'Chrome';
    else if (ua.includes('Firefox/')) browser = 'Firefox';
    else if (ua.includes('Safari/') && !ua.includes('Chrome')) browser = 'Safari';
    else if (ua.includes('Opera/') || ua.includes('OPR/')) browser = 'Opera';

    let os = '';
    if (ua.includes('Windows NT 10')) os = 'Windows 10/11';
    else if (ua.includes('Windows')) os = 'Windows';
    else if (ua.includes('Mac OS X')) os = 'macOS';
    else if (ua.includes('Android')) os = 'Android';
    else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';
    else if (ua.includes('Linux')) os = 'Linux';

    return os ? `${browser} (${os})` : browser;
  }

  async function openUserSessionsAuditModal(userId, userName) {
    currentInspectedUserId = userId;
    currentInspectedUserName = userName || 'User';

    const modal = document.getElementById('modal-admin-user-sessions');
    const badge = document.getElementById('admin-user-sessions-badge');
    const subtitle = document.getElementById('admin-user-sessions-subtitle');
    const alertBox = document.getElementById('admin-user-sessions-alert');
    const content = document.getElementById('admin-user-sessions-content');

    if (!modal) return;

    if (badge) badge.textContent = `ID: ${userId}`;
    if (subtitle) subtitle.textContent = `Учетная запись: ${currentInspectedUserName} (загрузка данных безопасности...)`;
    if (alertBox) alertBox.innerHTML = '';
    if (content) {
      content.innerHTML = `
        <div class="py-12 text-center text-secondary text-xs">
          <div class="ua-spinner mx-auto mb-2" style="width:20px;height:20px;border-width:2px;"></div>
          Сбор данных об IP-адресах, сессиях и аудите входов...
        </div>
      `;
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';

    await refreshUserSessionsModalData();
  }

  async function refreshUserSessionsModalData() {
    if (!currentInspectedUserId) return;
    const userId = currentInspectedUserId;
    const userName = currentInspectedUserName;

    const subtitle = document.getElementById('admin-user-sessions-subtitle');
    const alertBox = document.getElementById('admin-user-sessions-alert');
    const content = document.getElementById('admin-user-sessions-content');

    try {
      const res = await apiFetch(`/api/admin/users/${userId}/sessions`);
      const user = res.user || {};
      const sessions = res.sessions || [];
      const uniqueIps = res.unique_ips || [];
      const hasConflict = res.has_ip_conflict;
      const history = res.login_history || [];

      if (subtitle) {
        subtitle.textContent = `User: ${user.name || userName} (@${user.username || '—'}) • Role: ${user.role || 'developer'} • Email: ${user.email || '—'}`;
      }

      // 1. IP Conflict Banner (Анализ взлома / компрометации)
      if (alertBox) {
        if (hasConflict) {
          alertBox.innerHTML = `
            <div class="p-4 rounded-2xl bg-accent-crimson/15 border border-accent-crimson/40 text-accent-crimson shadow-lg">
              <div class="flex items-start gap-3">
                <div class="text-2xl select-none text-amber-400"><i class="bi bi-exclamation-triangle-fill"></i></div>
                <div class="flex-1">
                  <div class="text-xs font-bold text-white tracking-wide uppercase">ВНИМАНИЕ: Обнаружен вход с разных IP-адресов!</div>
                  <div class="text-xs text-accent-crimson/95 mt-1 leading-relaxed">
                    У пользователя одновременно активны сессии с <span class="font-bold underline">${uniqueIps.length} различных IP-адресов</span>: 
                    <span class="font-mono font-bold text-white bg-black/40 px-1.5 py-0.5 rounded border border-accent-crimson/30">${uniqueIps.join(', ')}</span>.
                    Возможен несанкционированный доступ, компрометация токена или одновременная работа нескольких лиц. Рекомендуется проверить подозрительные сессии.
                  </div>
                </div>
              </div>
            </div>
          `;
        } else if (sessions.length > 0) {
          alertBox.innerHTML = `
            <div class="p-3.5 rounded-2xl bg-accent-security/10 border border-accent-security/30 text-accent-security flex items-center gap-3">
              <div class="text-lg select-none text-emerald-400"><i class="bi bi-shield-check"></i></div>
              <div class="text-xs">
                <span class="font-bold text-white">Стабильное окружение:</span>
                Все активные сессии созданы с одного IP-адреса:
                <span class="font-mono text-accent-security font-bold ml-1">${uniqueIps[0] || '127.0.0.1'}</span>. Подозрительных конфликтов IP не обнаружено.
              </div>
            </div>
          `;
        } else {
          alertBox.innerHTML = `
            <div class="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 text-secondary text-xs flex items-center gap-2">
              <span class="text-secondary mr-1"><i class="bi bi-shield-lock"></i></span><span>У пользователя нет действующих сессий (все токены истекли или были отозваны).</span>
            </div>
          `;
        }
      }

      // 2. Sessions list & Login history
      if (content) {
        let sessionsHtml = '';
        if (sessions.length === 0) {
          sessionsHtml = `
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] text-center text-secondary text-xs">
              Active Sessions нет
            </div>
          `;
        } else {
          sessionsHtml = `
            <div class="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <div class="p-3 border-b border-white/10 bg-white/[0.02] flex items-center justify-between">
                <div class="text-xs font-bold text-white flex items-center gap-2">
                  <span><i class="bi bi-key"></i></span>
                  <span>Активные токены сессий (${sessions.length})</span>
                </div>
                <span class="text-[11px] font-mono text-secondary">${uniqueIps.length} уникальных IP</span>
              </div>
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs font-mono">
                  <thead>
                    <tr class="border-b border-white/10 text-secondary text-[10px] uppercase">
                      <th class="py-2.5 px-3">IP-адрес</th>
                      <th class="py-2.5 px-3">Клиент / ОС</th>
                      <th class="py-2.5 px-3">Токен</th>
                      <th class="py-2.5 px-3">Created / Активность</th>
                      <th class="py-2.5 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-white/[0.04]">
                    ${sessions.map(s => {
                      const isMultiIp = uniqueIps.length > 1;
                      return `
                        <tr class="hover:bg-white/[0.02] transition-colors">
                          <td class="py-2.5 px-3">
                            <span class="px-2 py-0.5 rounded font-bold ${isMultiIp ? 'bg-accent-crimson/20 text-accent-crimson border border-accent-crimson/40' : 'bg-white/[0.06] text-white'}">
                              ${escapeHtml(s.ip_address || '127.0.0.1')}
                            </span>
                          </td>
                          <td class="py-2.5 px-3 font-sans text-secondary text-[11px] max-w-[170px] truncate" title="${escapeHtml(s.user_agent || '')}">
                            ${escapeHtml(formatUserAgent(s.user_agent))}
                          </td>
                          <td class="py-2.5 px-3">
                            <span class="text-brand-blue/80 text-[11px] font-bold">${s.token.slice(0, 8)}...${s.token.slice(-4)}</span>
                          </td>
                          <td class="py-2.5 px-3 font-sans text-secondary text-[10px]">
                            <div>Created: ${new Date(s.created_at).toLocaleString()}</div>
                            ${s.last_active_at ? `<div class="text-brand-blue/90 font-medium">Active: ${new Date(s.last_active_at).toLocaleString()}</div>` : ''}
                          </td>
                          <td class="py-2.5 px-3 text-right">
                            <button class="btn-revoke-single-session px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/20 text-accent-crimson text-[11px] font-sans transition-colors cursor-pointer" data-token="${s.token}">
                              Revoke
                            </button>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            </div>
          `;
        }

        let historyHtml = '';
        if (history.length > 0) {
          historyHtml = `
            <div class="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <div class="p-3 border-b border-white/10 bg-white/[0.02] flex items-center justify-between">
                <div class="text-xs font-bold text-white flex items-center gap-2">
                  <span><i class="bi bi-journal-text"></i></span>
                  <span>History авторизаций и входов (${history.length})</span>
                </div>
                <span class="text-[11px] text-secondary">Audit Log</span>
              </div>
              <div class="divide-y divide-white/[0.04] max-h-48 overflow-y-auto custom-scrollbar">
                ${history.map(h => `
                  <div class="p-2.5 px-3 text-xs flex items-center justify-between gap-2 hover:bg-white/[0.02]">
                    <div class="flex items-center gap-2 truncate">
                      <span class="text-brand-blue text-[11px] font-mono shrink-0">${new Date(h.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}</span>
                      <span class="text-white text-[11px] font-sans truncate">${escapeHtml(h.details || h.action)}</span>
                    </div>
                    <div class="flex items-center gap-2 font-mono text-[11px] shrink-0">
                      <span class="text-secondary/70">${new Date(h.timestamp).toLocaleDateString()}</span>
                      <span class="px-1.5 py-0.5 rounded bg-white/[0.04] text-secondary border border-white/5">${escapeHtml(h.ip || '127.0.0.1')}</span>
                    </div>
                  </div>
                `).join('')}
              </div>
            </div>
          `;
        } else {
          historyHtml = `
            <div class="rounded-2xl border border-white/10 bg-white/[0.02] p-3 text-xs text-secondary text-center">
              Записей истории авторизаций в журнале аудита не обнаружено.
            </div>
          `;
        }

        content.innerHTML = `
          <div class="space-y-4">
            ${sessionsHtml}
            ${historyHtml}
          </div>
        `;

        content.querySelectorAll('.btn-revoke-single-session').forEach(btn => {
          btn.addEventListener('click', async () => {
            const token = btn.getAttribute('data-token');
            try {
              await apiFetch(`/api/admin/sessions/${token}`, { method: 'DELETE' });
              showToast('Session Token отозван', 'success');
              await refreshUserSessionsModalData();
              loadAdminView();
            } catch (err) {
              showToast('Error: ' + err.message, 'error');
            }
          });
        });
      }
    } catch (err) {
      if (content) {
        content.innerHTML = `
          <div class="p-4 rounded-2xl bg-accent-crimson/10 border border-accent-crimson/30 text-accent-crimson text-xs">
            Не удалось загрузить данные сессий пользователя: ${escapeHtml(err.message)}
          </div>
        `;
      }
    }
  }

  function closeUserSessionsAuditModal() {
    const modal = document.getElementById('modal-admin-user-sessions');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }
    currentInspectedUserId = null;
    currentInspectedUserName = null;
  }

  btnCloseAdminSessions?.addEventListener('click', closeUserSessionsAuditModal);
  document.querySelectorAll('[data-dialog-close="modal-admin-user-sessions"]').forEach(btn => {
    btn.addEventListener('click', closeUserSessionsAuditModal);
  });

  btnAdminRevokeAllUserSessions?.addEventListener('click', () => {
    if (!currentInspectedUserId) return;
    const userId = currentInspectedUserId;
    const userName = currentInspectedUserName;

    showConfirmDialog(
      `Revoke ВСЕ сессии пользователя?`,
      `Вы уверены, что хотите принудительно аннулировать все токены пользователя ${userName}? User будет немедленно разлогинен со всех устройств.`,
      async () => {
        try {
          await apiFetch(`/api/admin/users/${userId}/sessions`, { method: 'DELETE' });
          showToast(`Все сессии пользователя ${userName} отозваны`, 'success');
          await refreshUserSessionsModalData();
          loadAdminView();
        } catch (err) {
          showToast('Error отзыва сессий: ' + err.message, 'error');
        }
      }
    );
  });

  async function loadAdminView() {
    const container = document.getElementById('admin-tab-content');
    if (!container) return;

    try {

      const [usersRes, sessionsRes, sysRes, blacklistRes, configRes, loaderAccRes] = await Promise.all([
        apiFetch('/api/admin/users'),
        apiFetch('/api/admin/sessions'),
        apiFetch('/api/admin/system'),
        apiFetch('/api/blacklist').catch(() => ({ data: [] })),
        apiFetch('/api/admin/config').catch(() => ({ schema: {}, settings: {}, categorized: {}, envText: '' })),
        apiFetch('/api/admin/loader-accounts').catch(() => ({ data: [] }))
      ]);

      const blacklist = blacklistRes.data || [];
      const users = usersRes.data || [];
      const sessions = sessionsRes.data || [];
      const dbInfo = sysRes.database || {};
      const configData = configRes || {};
      const loaderAccounts = loaderAccRes.data || [];

      const kpiUsers = document.getElementById('admin-kpi-users');
      if (kpiUsers) kpiUsers.textContent = users.length;

      const kpiSessions = document.getElementById('admin-kpi-sessions');
      if (kpiSessions) kpiSessions.textContent = sessions.length;

      const kpiDbSize = document.getElementById('admin-kpi-dbsize');
      if (kpiDbSize) {
        const totalKb = (dbInfo.totalSizeBytes / 1024).toFixed(1);
        kpiDbSize.textContent = `${totalKb} КБ`;
      }

      const kpiDbSub = document.getElementById('admin-kpi-dbsize-sub');
      if (kpiDbSub) {
        kpiDbSub.textContent = `Журнал: ${dbInfo.journalMode || 'WAL'} • ${dbInfo.tablesCount || 0} таблиц`;
      }

      const kpiIntegrity = document.getElementById('admin-kpi-integrity');
      if (kpiIntegrity) {
        const isOk = dbInfo.integrity === 'ok';
        kpiIntegrity.innerHTML = `
          <span class="w-2.5 h-2.5 rounded-full ${isOk ? 'bg-accent-security animate-pulse' : 'bg-accent-crimson'}"></span>
          <span>${isOk ? 'PRAGMA OK' : dbInfo.integrity}</span>
        `;
      }

      // Initialize Halloween Event Widget
      const halloweenToggle = document.getElementById('toggle-halloween-global');
      const halloweenBadge = document.getElementById('halloween-status-badge');
      const halloweenPreviewBtn = document.getElementById('btn-halloween-preview');

      function updateHalloweenBadge(active) {
        if (!halloweenBadge) return;
        if (active) {
          halloweenBadge.innerHTML = '<i class="bi bi-ghost mr-1"></i> АКТИВЕН';
          halloweenBadge.className = 'px-2.5 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/40 font-mono text-[10px] font-bold tracking-wider';
        } else {
          halloweenBadge.textContent = 'DISABLED';
          halloweenBadge.className = 'px-2.5 py-0.5 rounded-full bg-white/10 text-secondary border border-white/10 font-mono text-[10px] font-bold tracking-wider';
        }
      }

      const isHwActive = configData?.settings?.THEME_HALLOWEEN_ENABLED === 'true' ||
                         configData?.settings?.THEME_HALLOWEEN_ENABLED === true ||
                         configData?.settings?.THEME_HALLOWEEN_ENABLED === '1' ||
                         (window.UnoHalloween && window.UnoHalloween.isEnabled());

      if (halloweenToggle) {
        halloweenToggle.checked = !!isHwActive;
        updateHalloweenBadge(isHwActive);

        halloweenToggle.onchange = async () => {
          const checked = halloweenToggle.checked;
          updateHalloweenBadge(checked);
          try {
            if (window.UnoHalloween) {
              if (checked) window.UnoHalloween.enable();
              else window.UnoHalloween.disable();
            }
            const res = await apiFetch('/api/admin/theme', {
              method: 'PUT',
              body: JSON.stringify({ halloween: checked })
            });
            if (res.success) {
              showToast(checked ? 'Хэллоуинский режим успешно активирован на всей платформе!' : 'Хэллоуинский режим деактивирован', checked ? 'warning' : 'info');
            }
          } catch (err) {
            console.error('Failed to update Halloween theme:', err);
            showToast('Error обновления темы: ' + err.message, 'error');
            halloweenToggle.checked = !checked;
            updateHalloweenBadge(!checked);
          }
        };
      }

      if (halloweenPreviewBtn) {
        halloweenPreviewBtn.onclick = (e) => {
          if (window.UnoHalloween) {
            window.UnoHalloween.playSpookyChime();
            window.UnoHalloween.burstEmbers(e.clientX, e.clientY);
            showToast('Звуковой синтезатор и эффект искр активированы!', 'warning');
          }
        };
      }

      document.querySelectorAll('.admin-tab').forEach(tab => {
        const tabKey = tab.getAttribute('data-tab');
        if (tabKey === activeAdminTab) {
          tab.classList.add('active');
        } else {
          tab.classList.remove('active');
        }

        tab.onclick = () => {
          document.querySelectorAll('.admin-tab').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          activeAdminTab = tab.getAttribute('data-tab');
          renderAdminSubTab({ users, sessions, sysRes, blacklist, configData, loaderAccounts });
        };
      });

      renderAdminSubTab({ users, sessions, sysRes, blacklist, configData, loaderAccounts });

    } catch (err) {
      console.error('Failed to load admin view:', err);
      container.innerHTML = `
        <div class="p-6 rounded-2xl bg-accent-crimson/10 border border-accent-crimson/30 text-accent-crimson text-xs">
          Error загрузки панели администратора: ${err.message}.
        </div>
      `;
    }
  }

  function renderAdminSubTab({ users = [], sessions = [], sysRes = {}, blacklist = [], configData = {}, loaderAccounts = [] } = {}) {
    const container = document.getElementById('admin-tab-content');
    if (!container) return;

    if (activeAdminTab === 'users') {
      container.innerHTML = `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 overflow-hidden">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="text-sm font-bold text-white">Registered Users (${users.length})</h3>
              <p class="text-xs text-secondary mt-0.5">Manage roles, plans, and access</p>
            </div>
          </div>

          <div class="overflow-x-auto">
            <table class="w-full text-left text-xs font-mono">
              <thead>
                <tr class="border-b border-white/10 text-secondary text-[11px] uppercase tracking-wider">
                  <th class="py-3 px-3">Name / Username</th>
                  <th class="py-3 px-3">Role</th>
                  <th class="py-3 px-3">Plan</th>
                  <th class="py-3 px-3">Verified</th>
                  <th class="py-3 px-3">Company</th>
                  <th class="py-3 px-3">Sessions</th>
                  <th class="py-3 px-3">Created</th>
                  <th class="py-3 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/[0.04]">
                ${users.map(u => `
                  <tr>
                    <td class="py-3 px-3">
                      <div class="flex items-center gap-1.5 flex-wrap">
                        <span class="font-bold text-white">${escapeHtml(u.name)}</span>
                        ${u.is_verified ? `
                          <svg class="w-3.5 h-3.5 text-sky-400 flex-shrink-0" viewBox="0 0 24 24" fill="none" title="Verified account">
      <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
      <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
    </svg>
                        ` : ''}
                      </div>
                      <div class="text-[11px] text-secondary font-mono">${escapeHtml(u.username || u.name)}</div>
                    </td>
                    <td class="py-3 px-3">
                      <span class="badge-status ${u.role === 'admin' ? 'badge-revoked' : 'badge-active'}">
                        ${escapeHtml(u.role.toUpperCase())}
                      </span>
                    </td>
                    <td class="py-3 px-3 text-white font-sans">${escapeHtml(u.plan || 'Developer Pro')}</td>
                    <td class="py-3 px-3">
                      ${u.is_verified ? `
                        <button type="button" class="btn-admin-toggle-verify inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-sky-500/30 bg-sky-500/10 hover:bg-sky-500/20 text-sky-400 text-xs transition-colors cursor-pointer group" data-id="${u.id}" data-name="${escapeHtml(u.username || u.name)}" data-verified="1" title="Verified. Click to revoke">
                          <svg class="w-3.5 h-3.5 text-sky-400" viewBox="0 0 24 24" fill="none">
      <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
      <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
    </svg>
                          <span class="font-medium font-sans">Verified</span>
                        </button>
                      ` : `
                        <button type="button" class="btn-admin-toggle-verify inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 bg-white/[0.03] hover:border-sky-500/40 hover:bg-sky-500/10 text-secondary hover:text-sky-300 text-xs transition-colors cursor-pointer group" data-id="${u.id}" data-name="${escapeHtml(u.username || u.name)}" data-verified="0" title="Not verified. Click to verify">
                          <svg class="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 group-hover:text-sky-400" viewBox="0 0 24 24" fill="none">
      <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
      <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
    </svg>
                          <span class="font-sans">Not verified</span>
                        </button>
                      `}
                    </td>
                    <td class="py-3 px-3 text-secondary">${escapeHtml(u.company || '—')}</td>
                    <td class="py-3 px-3">
                      <button type="button" class="btn-user-sessions inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border border-white/10 hover:border-brand-blue/50 hover:bg-brand-blue/10 text-white text-xs transition-colors cursor-pointer group" data-id="${u.id}" data-name="${escapeHtml(u.name || u.username)}" title="Inspect user IPs and sessions">
                        <span class="text-accent-security font-bold">${u.active_sessions_count}</span>
                        <span class="text-secondary text-[11px] group-hover:text-white transition-colors">tokens</span>
                        <span class="text-brand-blue text-[11px] opacity-80 group-hover:opacity-100"><i class="bi bi-search"></i></span>
                      </button>
                    </td>
                    <td class="py-3 px-3 text-secondary">${new Date(u.created_at).toLocaleDateString()}</td>
                    <td class="py-3 px-3 text-right whitespace-nowrap">
                      <button class="btn-admin-edit px-2.5 py-1 rounded-lg border border-white/10 hover:bg-white/[0.06] text-white text-xs font-sans mr-1" data-user='${JSON.stringify(u)}'>
                        Edit
                      </button>
                      <button class="btn-admin-delete px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-sans" data-id="${u.id}" data-name="${escapeHtml(u.name || u.username)}">
                        Delete
                      </button>
                    </td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      `;

      container.querySelectorAll('.btn-admin-toggle-verify').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          const currentVerified = btn.getAttribute('data-verified') === '1';
          const newVerified = !currentVerified;

          btn.disabled = true;
          btn.style.opacity = '0.5';

          try {
            await apiFetch(`/api/admin/users/${id}/verify`, {
              method: 'POST',
              body: JSON.stringify({ is_verified: newVerified })
            });
            showToast(newVerified ? `Verified @${name}` : `Unverified @${name}`, 'success');
            loadAdminView();
          } catch (err) {
            btn.disabled = false;
            btn.style.opacity = '1';
            showToast(err.message, 'error');
          }
        });
      });

      container.querySelectorAll('.btn-user-sessions').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          openUserSessionsAuditModal(id, name);
        });
      });

      container.querySelectorAll('.btn-admin-edit').forEach(btn => {
        btn.addEventListener('click', () => {
          const user = JSON.parse(btn.getAttribute('data-user'));
          adminEditUserId.value = user.id;
          adminEditUserUsername.textContent = user.username || user.name;
          adminEditName.value = user.name || '';
          adminEditRole.value = user.role || 'developer';
          adminEditPlan.value = user.plan || 'Developer Pro';
          adminEditCompany.value = user.company || '';
          if (adminEditVerified) adminEditVerified.checked = user.is_verified === 1;

          modalAdminUserEdit?.classList.remove('hidden');
          if (modalAdminUserEdit) modalAdminUserEdit.style.display = 'flex';
        });
      });

      container.querySelectorAll('.btn-admin-delete').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          showConfirmDialog(
            `Delete user ${name}?`,
            `Are you sure you want to delete account "${name}"? All active sessions will be terminated.`,
            async () => {
              try {
                await apiFetch(`/api/admin/users/${id}`, { method: 'DELETE' });
                showToast(`User ${name} deleted`, 'success');
                loadAdminView();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          );
        });
      });

    } else if (activeAdminTab === 'sessions') {
      container.innerHTML = `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 overflow-hidden">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="text-sm font-bold text-white">Active Auth Sessions (${sessions.length})</h3>
              <p class="text-xs text-secondary mt-0.5">Bearer tokens for LarpAuth Studio</p>
            </div>
          </div>

          ${sessions.length === 0 ? `
            <div class="empty-state py-8">
              <div class="empty-state-icon"><i class="bi bi-shield-lock"></i></div>
              <div class="text-xs text-secondary">No active sessions found</div>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-mono">
                <thead>
                  <tr class="border-b border-white/10 text-secondary text-[11px] uppercase tracking-wider">
                    <th class="py-3 px-3">Session Token</th>
                    <th class="py-3 px-3">User</th>
                    <th class="py-3 px-3">IP-адрес</th>
                    <th class="py-3 px-3">Client / Device</th>
                    <th class="py-3 px-3">Role</th>
                    <th class="py-3 px-3">Created / Активность</th>
                    <th class="py-3 px-3">Expires</th>
                    <th class="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.04]">
                  ${sessions.map(s => {
                    const isExpired = new Date(s.expires_at) < new Date();
                    return `
                      <tr>
                        <td class="py-3 px-3">
                          <span class="text-brand-blue font-bold">${s.token.slice(0, 10)}...${s.token.slice(-6)}</span>
                        </td>
                        <td class="py-3 px-3">
                          <div class="text-white font-bold">${escapeHtml(s.user_name)}</div>
                          <div class="text-[10px] text-secondary font-mono">${escapeHtml(s.user_username || s.user_name)}</div>
                        </td>
                        <td class="py-3 px-3">
                          <span class="px-2 py-0.5 rounded-md bg-white/[0.04] border border-white/10 text-white font-mono font-medium text-[11px]">${escapeHtml(s.ip_address || '127.0.0.1')}</span>
                        </td>
                        <td class="py-3 px-3 font-sans text-secondary text-[11px] max-w-[170px] truncate" title="${escapeHtml(s.user_agent || 'Unknown')}">
                          ${escapeHtml(formatUserAgent(s.user_agent))}
                        </td>
                        <td class="py-3 px-3">
                          <span class="badge-status ${s.user_role === 'admin' ? 'badge-revoked' : 'badge-active'}">
                            ${s.user_role}
                          </span>
                        </td>
                        <td class="py-3 px-3 text-secondary font-sans text-[11px]">
                          <div>${new Date(s.created_at).toLocaleString()}</div>
                          ${s.last_active_at ? `<div class="text-brand-blue/80 text-[10px] mt-0.5">Active: ${new Date(s.last_active_at).toLocaleString()}</div>` : ''}
                        </td>
                        <td class="py-3 px-3 font-sans text-[11px]">
                          <span class="${isExpired ? 'text-accent-crimson' : 'text-accent-security'}">
                            ${new Date(s.expires_at).toLocaleString()} ${isExpired ? '(Expired)' : ''}
                          </span>
                        </td>
                        <td class="py-3 px-3 text-right">
                          <button class="btn-admin-revoke-session px-3 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-sans cursor-pointer transition-colors" data-token="${s.token}">
                            Revoke
                          </button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      container.querySelectorAll('.btn-admin-revoke-session').forEach(btn => {
        btn.addEventListener('click', () => {
          const sessionToken = btn.getAttribute('data-token');
          showConfirmDialog(
            'Revoke session?',
            'User will be signed out on next request.',
            async () => {
              try {
                await apiFetch(`/api/admin/sessions/${sessionToken}`, { method: 'DELETE' });
                showToast('Session revoked', 'success');
                loadAdminView();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          );
        });
      });

    } else if (activeAdminTab === 'database') {
      const dbInfo = sysRes.database || {};
      const proc = sysRes.process || {};
      container.innerHTML = `
        <div class="space-y-6">
          <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div class="p-5 rounded-2xl bg-[#0e0e16] border border-white/[0.08]">
              <div class="text-xs text-secondary font-medium mb-1">Database File</div>
              <div class="text-sm font-bold font-mono text-white truncate" title="${dbInfo.dbPath}">${dbInfo.dbPath}</div>
              <div class="text-xs text-secondary mt-2 font-mono">
                DB Size: <span class="text-white">${(dbInfo.dbSizeBytes / 1024).toFixed(1)} КБ</span><br>
                WAL Size: <span class="text-white">${(dbInfo.walSizeBytes / 1024).toFixed(1)} КБ</span>
              </div>
            </div>

            <div class="p-5 rounded-2xl bg-[#0e0e16] border border-white/[0.08]">
              <div class="text-xs text-secondary font-medium mb-1">SQLite Page Stats</div>
              <div class="text-sm font-bold font-mono text-white">
                Page size: ${dbInfo.pageSize} B
              </div>
              <div class="text-xs text-secondary mt-2 font-mono">
                Page count: <span class="text-white">${dbInfo.pageCount}</span><br>
                Journal mode: <span class="text-accent-security">${dbInfo.journalMode}</span>
              </div>
            </div>

            <div class="p-5 rounded-2xl bg-[#0e0e16] border border-white/[0.08]">
              <div class="text-xs text-secondary font-medium mb-1">Node.js Process (Server)</div>
              <div class="text-sm font-bold font-mono text-white">
                RAM RSS: ${proc.memoryMb} МБ
              </div>
              <div class="text-xs text-secondary mt-2 font-mono">
                Uptime: <span class="text-white">${proc.uptimeFormatted}</span><br>
                Node: <span class="text-brand-blue">${proc.nodeVersion} (PID: ${proc.pid})</span>
              </div>
            </div>
          </div>

          <div class="p-6 rounded-3xl bg-[#0e0e16] border border-white/[0.08]">
            <h4 class="text-sm font-bold text-white mb-3">SQLite Tables (${dbInfo.tablesCount}):</h4>
            <div class="flex flex-wrap gap-2 mb-6">
              ${(dbInfo.tablesList || []).map(t => `
                <span class="px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs font-mono text-white">
                  <i class="bi bi-folder2 mr-1.5 text-brand-blue"></i>${t}
                </span>
              `).join('')}
            </div>

            <div class="pt-4 border-t border-white/[0.08] flex flex-wrap items-center gap-3">
              <button id="btn-admin-vacuum" class="btn-apple-glow px-4 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                  <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>
                </svg>
                <span>Run VACUUM (Compact DB)</span>
              </button>

              <button id="btn-admin-check-integrity" class="px-4 py-2.5 rounded-xl border border-white/10 hover:bg-white/[0.06] text-xs font-semibold text-white transition-colors">
                <i class="bi bi-search mr-1.5"></i> Run Integrity Check
              </button>

              <button id="btn-admin-reset-errors" class="px-4 py-2.5 rounded-xl border border-accent-crimson/30 hover:bg-accent-crimson/15 text-xs font-semibold text-accent-crimson transition-colors">
                Reset API Error Counter
              </button>
            </div>
          </div>
        </div>
      `;

      document.getElementById('btn-admin-vacuum')?.addEventListener('click', async () => {
        try {
          const res = await apiFetch('/api/admin/system/vacuum', { method: 'POST' });
          showToast(`VACUUM completed. Reclaimed: ${res.reclaimedBytes} bytes`, 'success');
          loadAdminView();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      document.getElementById('btn-admin-check-integrity')?.addEventListener('click', async () => {
        try {
          const res = await apiFetch('/api/admin/system');
          const integrity = res.database.integrity;
          showToast(`Результат PRAGMA integrity_check: ${integrity}`, integrity === 'ok' ? 'success' : 'error');
        } catch (err) {
          showToast(err.message, 'error');
        }
      });

      document.getElementById('btn-admin-reset-errors')?.addEventListener('click', async () => {
        try {
          await apiFetch('/api/admin/system/reset-errors', { method: 'POST' });
          showToast('API error counter reset to 0', 'success');
          loadDashboardStats();
        } catch (err) {
          showToast(err.message, 'error');
        }
      });
    } else if (activeAdminTab === 'loader-accounts') {
      const accounts = loaderAccounts || [];
      const linkedCount = accounts.filter(a => a.discord_id).length;
      const boundCount = accounts.filter(a => a.hwid).length;
      const bannedCount = accounts.filter(a => a.status === 'banned').length;

      container.innerHTML = `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 overflow-hidden space-y-5">
          <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
            <div>
              <h3 class="text-sm font-bold text-white flex items-center gap-2">
                <i class="bi bi-discord text-[#5865F2]"></i>
                <span>Loader Accounts &amp; HWID Inspector (${accounts.length})</span>
              </h3>
              <p class="text-xs text-secondary mt-0.5">Manage registered loader users, linked Discord identities, HWID locks, and license extensions.</p>
            </div>
            <div class="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span class="px-2.5 py-1 rounded-lg bg-[#5865F2]/15 text-[#8ea1e1] border border-[#5865F2]/30">Discord Linked: ${linkedCount}</span>
              <span class="px-2.5 py-1 rounded-lg bg-brand-blue/15 text-brand-blue border border-brand-blue/30">HWID Bound: ${boundCount}</span>
              <span class="px-2.5 py-1 rounded-lg bg-accent-crimson/15 text-accent-crimson border border-accent-crimson/30">Banned: ${bannedCount}</span>
              <button id="btn-export-loader-csv" class="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/10 border border-white/10 text-white font-sans font-semibold cursor-pointer transition-colors">
                <i class="bi bi-download mr-1"></i> Export CSV
              </button>
            </div>
          </div>

          <div class="flex flex-col sm:flex-row gap-3">
            <div class="relative flex-1">
              <i class="bi bi-search absolute left-3.5 top-1/2 -translate-y-1/2 text-secondary text-xs"></i>
              <input type="text" id="loader-accounts-search" placeholder="Search username, Discord tag/ID, license key, HWID, or IP..." class="w-full pl-9 pr-4 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white placeholder-white/30 focus:outline-none focus:border-brand-blue/50">
            </div>
            <select id="loader-accounts-filter" class="px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs text-white focus:outline-none focus:border-brand-blue/50">
              <option value="all">All Statuses</option>
              <option value="active">Active Only</option>
              <option value="banned">Banned Only</option>
              <option value="unbound">No HWID Bound</option>
              <option value="discord">Discord Linked</option>
            </select>
          </div>

          ${accounts.length === 0 ? `
            <div class="empty-state py-10">
              <div class="empty-state-icon"><i class="bi bi-person-badge"></i></div>
              <div class="text-xs text-secondary">No loader accounts registered yet</div>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-mono" id="loader-accounts-table">
                <thead>
                  <tr class="border-b border-white/10 text-secondary text-[11px] uppercase tracking-wider">
                    <th class="py-3 px-3">Discord</th>
                    <th class="py-3 px-3">Loader User</th>
                    <th class="py-3 px-3">License &amp; Plan</th>
                    <th class="py-3 px-3">HWID / IP</th>
                    <th class="py-3 px-3">Status / Login</th>
                    <th class="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.04]" id="loader-accounts-tbody">
                  ${accounts.map(a => {
                    const discName = a.discord_username || 'Not linked';
                    const discId = a.discord_id || '';
                    const avatar = a.discord_avatar
                      ? `<img src="${escapeHtml(a.discord_avatar)}" class="w-8 h-8 rounded-full object-cover border border-white/15 shrink-0" alt="">`
                      : `<div class="w-8 h-8 rounded-full bg-[#5865F2]/20 border border-[#5865F2]/30 flex items-center justify-center text-[#8ea1e1] text-xs font-bold shrink-0"><i class="bi bi-discord"></i></div>`;
                    const hwidShort = a.hwid ? (a.hwid.length > 16 ? a.hwid.slice(0, 8) + '...' + a.hwid.slice(-6) : a.hwid) : 'Unbound';
                    const isBanned = a.status === 'banned';
                    const searchBlob = [a.username, a.discord_username, a.discord_id, a.license_key, a.hwid, a.last_ip, a.app_name].filter(Boolean).join(' ').toLowerCase();
                    return `
                      <tr class="loader-acc-row hover:bg-white/[0.02] transition-colors" data-search="${escapeHtml(searchBlob)}" data-status="${escapeHtml(a.status || 'active')}" data-has-hwid="${a.hwid ? '1' : '0'}" data-has-discord="${a.discord_id ? '1' : '0'}">
                        <td class="py-3 px-3">
                          <div class="flex items-center gap-2.5">
                            ${avatar}
                            <div class="min-w-0">
                              <div class="text-white font-sans font-semibold text-xs truncate">${escapeHtml(discName)}</div>
                              ${discId ? `<button type="button" class="btn-copy-val text-[10px] text-secondary hover:text-white cursor-pointer" data-copy="${escapeHtml(discId)}" title="Copy Discord ID">${escapeHtml(discId)}</button>` : '<span class="text-[10px] text-secondary/50">—</span>'}
                            </div>
                          </div>
                        </td>
                        <td class="py-3 px-3">
                          <div class="text-white font-bold">${escapeHtml(a.username)}</div>
                          <div class="text-[10px] text-secondary font-sans">${escapeHtml(a.app_name || a.app_id)}</div>
                          <div class="text-[10px] font-mono mt-0.5 flex items-center gap-1.5">
                            <span class="text-secondary">Pass:</span>
                            ${a.password
                              ? `<span class="pass-mask text-amber-300" data-pass="${escapeHtml(a.password)}" data-shown="0">••••••••</span>
                                 <button type="button" class="btn-toggle-pass text-secondary hover:text-white cursor-pointer" title="Show/Hide"><i class="bi bi-eye"></i></button>
                                 <button type="button" class="btn-copy-val text-secondary hover:text-white cursor-pointer" data-copy="${escapeHtml(a.password)}" title="Copy password"><i class="bi bi-clipboard"></i></button>`
                              : `<span class="text-secondary/60">(not cached)</span>`}
                            <button type="button" class="btn-loader-set-pass text-brand-blue hover:underline cursor-pointer" data-id="${escapeHtml(a.id)}" data-name="${escapeHtml(a.username)}">Set</button>
                          </div>
                        </td>
                        <td class="py-3 px-3">
                          ${a.license_key ? `<button type="button" class="btn-copy-val text-brand-blue hover:underline font-bold cursor-pointer" data-copy="${escapeHtml(a.license_key)}" title="Copy key">${escapeHtml(a.license_key)}</button>` : '<span class="text-secondary">—</span>'}
                          <div class="text-[10px] text-secondary font-sans">${escapeHtml(a.license_plan || 'Standard')} • ${a.license_expires_at ? new Date(a.license_expires_at).toLocaleDateString() : 'Never'}</div>
                        </td>
                        <td class="py-3 px-3">
                          ${a.hwid ? `<button type="button" class="btn-copy-val px-2 py-0.5 rounded bg-white/[0.05] border border-white/10 text-white text-[11px] hover:border-brand-blue/40 cursor-pointer" data-copy="${escapeHtml(a.hwid)}" title="${escapeHtml(a.hwid)}">${escapeHtml(hwidShort)}</button>` : '<span class="text-secondary/60 text-[11px]">Unbound</span>'}
                          <div class="text-[10px] text-secondary mt-0.5">${escapeHtml(a.last_ip || '—')}${a.last_country ? ' (' + escapeHtml(a.last_country) + ')' : ''}</div>
                        </td>
                        <td class="py-3 px-3">
                          <span class="badge-status ${isBanned ? 'badge-revoked' : 'badge-active'}">${escapeHtml(a.status || 'active')}</span>
                          <div class="text-[10px] text-secondary font-sans mt-1">${a.last_login_at ? new Date(a.last_login_at).toLocaleString() : 'Never'}</div>
                        </td>
                        <td class="py-3 px-3 text-right whitespace-nowrap space-x-1">
                          <button class="btn-loader-reset-hwid px-2.5 py-1 rounded-lg border border-brand-blue/30 hover:bg-brand-blue/15 text-brand-blue text-[11px] font-sans cursor-pointer" data-id="${escapeHtml(a.id)}" data-name="${escapeHtml(a.username)}" title="Reset HWID">Reset HWID</button>
                          ${a.license_id ? `<button class="btn-loader-extend px-2.5 py-1 rounded-lg border border-emerald-500/30 hover:bg-emerald-500/15 text-emerald-400 text-[11px] font-sans cursor-pointer" data-lic="${escapeHtml(a.license_id)}" data-name="${escapeHtml(a.username)}" title="Add 30 days">+30d</button>` : ''}
                          <button class="btn-loader-ban px-2.5 py-1 rounded-lg border ${isBanned ? 'border-accent-security/30 hover:bg-accent-security/15 text-accent-security' : 'border-amber-500/30 hover:bg-amber-500/15 text-amber-400'} text-[11px] font-sans cursor-pointer" data-id="${escapeHtml(a.id)}" data-name="${escapeHtml(a.username)}" data-banned="${isBanned ? '1' : '0'}">${isBanned ? 'Unban' : 'Ban'}</button>
                          <button class="btn-loader-delete px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-[11px] font-sans cursor-pointer" data-id="${escapeHtml(a.id)}" data-name="${escapeHtml(a.username)}">Delete</button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      const applyLoaderFilter = () => {
        const q = (document.getElementById('loader-accounts-search')?.value || '').trim().toLowerCase();
        const f = document.getElementById('loader-accounts-filter')?.value || 'all';
        container.querySelectorAll('.loader-acc-row').forEach(row => {
          const blob = row.getAttribute('data-search') || '';
          const st = row.getAttribute('data-status') || 'active';
          const hasHwid = row.getAttribute('data-has-hwid') === '1';
          const hasDisc = row.getAttribute('data-has-discord') === '1';
          let matchFilter = true;
          if (f === 'active') matchFilter = st === 'active';
          else if (f === 'banned') matchFilter = st === 'banned';
          else if (f === 'unbound') matchFilter = !hasHwid;
          else if (f === 'discord') matchFilter = hasDisc;
          const matchQuery = !q || blob.includes(q);
          row.style.display = (matchFilter && matchQuery) ? '' : 'none';
        });
      };

      document.getElementById('loader-accounts-search')?.addEventListener('input', applyLoaderFilter);
      document.getElementById('loader-accounts-filter')?.addEventListener('change', applyLoaderFilter);

      document.getElementById('btn-export-loader-csv')?.addEventListener('click', () => {
        const rows = [['Username', 'Discord Username', 'Discord ID', 'License Key', 'Plan', 'HWID', 'IP', 'Status', 'Last Login']];
        accounts.forEach(a => rows.push([a.username, a.discord_username || '', a.discord_id || '', a.license_key || '', a.license_plan || '', a.hwid || '', a.last_ip || '', a.status || 'active', a.last_login_at || '']));
        const csv = rows.map(r => r.map(v => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `loader-accounts-${new Date().toISOString().slice(0, 10)}.csv`;
        link.click();
        URL.revokeObjectURL(url);
        showToast('Exported loader accounts CSV', 'success');
      });

      container.querySelectorAll('.btn-copy-val').forEach(btn => {
        btn.addEventListener('click', () => {
          const val = btn.getAttribute('data-copy');
          if (!val) return;
          navigator.clipboard?.writeText(val).then(() => showToast(`Copied ${val.slice(0, 24)}`, 'success'));
        });
      });

      container.querySelectorAll('.btn-toggle-pass').forEach(btn => {
        btn.addEventListener('click', () => {
          const mask = btn.parentElement?.querySelector('.pass-mask');
          if (!mask) return;
          const shown = mask.getAttribute('data-shown') === '1';
          mask.textContent = shown ? '••••••••' : (mask.getAttribute('data-pass') || '');
          mask.setAttribute('data-shown', shown ? '0' : '1');
          btn.innerHTML = shown ? '<i class="bi bi-eye"></i>' : '<i class="bi bi-eye-slash"></i>';
        });
      });

      container.querySelectorAll('.btn-loader-set-pass').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          const pw = prompt(`Set new password for loader account "${name}" (min 4 chars):`);
          if (!pw) return;
          try {
            await apiFetch(`/api/admin/loader-accounts/${id}/password`, {
              method: 'POST',
              body: JSON.stringify({ password: pw })
            });
            showToast(`Password updated for ${name}`, 'success');
            loadAdminView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      container.querySelectorAll('.btn-loader-reset-hwid').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          try {
            await apiFetch(`/api/admin/loader-accounts/${id}/reset-hwid`, { method: 'POST' });
            showToast(`HWID reset for ${name}`, 'success');
            loadAdminView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      container.querySelectorAll('.btn-loader-extend').forEach(btn => {
        btn.addEventListener('click', async () => {
          const licId = btn.getAttribute('data-lic');
          const name = btn.getAttribute('data-name');
          try {
            await apiFetch(`/api/admin/licenses/${licId}/extend`, { method: 'POST', body: JSON.stringify({ days: 30 }) });
            showToast(`Added +30 days to ${name}'s license`, 'success');
            loadAdminView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      container.querySelectorAll('.btn-loader-ban').forEach(btn => {
        btn.addEventListener('click', async () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          const isBanned = btn.getAttribute('data-banned') === '1';
          const nextStatus = isBanned ? 'active' : 'banned';
          try {
            await apiFetch(`/api/admin/loader-accounts/${id}/status`, {
              method: 'POST',
              body: JSON.stringify({ status: nextStatus, banHwid: !isBanned })
            });
            showToast(isBanned ? `Unbanned ${name}` : `Banned ${name}`, isBanned ? 'success' : 'warning');
            loadAdminView();
          } catch (err) {
            showToast(err.message, 'error');
          }
        });
      });

      container.querySelectorAll('.btn-loader-delete').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          showConfirmDialog(
            `Delete loader account ${name}?`,
            `This permanently deletes "${name}" from client_accounts.`,
            async () => {
              try {
                await apiFetch(`/api/admin/loader-accounts/${id}`, { method: 'DELETE' });
                showToast(`Deleted loader account ${name}`, 'success');
                loadAdminView();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          );
        });
      });
    } else if (activeAdminTab === 'blacklist') {
      const bans = blacklist || [];
      container.innerHTML = `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 overflow-hidden">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-4">
            <div>
              <h3 class="text-sm font-bold text-white">Blacklist UnoShield (${bans.length})</h3>
              <p class="text-xs text-secondary mt-0.5">Instant block for HWID/IP/user</p>
            </div>
            <button id="btn-admin-add-ban" class="btn-apple-glow px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-2">
              <span>+ Add Ban</span>
            </button>
          </div>

          ${bans.length === 0 ? `
            <div class="empty-state py-8">
              <div class="empty-state-icon"><i class="bi bi-database-check"></i></div>
              <div class="text-xs text-secondary">Blacklist is empty</div>
              <p class="text-[11px] text-secondary/60 mt-1 max-w-sm text-center">No active bans.</p>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-mono">
                <thead>
                  <tr class="border-b border-white/10 text-secondary text-[11px] uppercase tracking-wider">
                    <th class="py-3 px-3">Ban Type</th>
                    <th class="py-3 px-3">Banned Value</th>
                    <th class="py-3 px-3">Ban Reason</th>
                    <th class="py-3 px-3">Автор / Date</th>
                    <th class="py-3 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.04]">
                  ${bans.map(b => {
                    const typeColors = {
                      hwid: 'bg-accent-crimson/15 text-accent-crimson border-accent-crimson/30',
                      ip: 'bg-accent-amber/15 text-accent-amber border-accent-amber/30',
                      user: 'bg-accent-purple/15 text-accent-purple border-accent-purple/30'
                    };
                    return `
                      <tr>
                        <td class="py-3 px-3">
                          <span class="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase border ${typeColors[b.type] || 'text-white'}">
                            ${b.type.toUpperCase()}
                          </span>
                        </td>
                        <td class="py-3 px-3">
                          <span class="text-white font-bold tracking-tight">${b.value}</span>
                        </td>
                        <td class="py-3 px-3 text-secondary font-sans">${b.reason}</td>
                        <td class="py-3 px-3 text-secondary">
                          <div>${new Date(b.banned_at).toLocaleDateString()} ${new Date(b.banned_at).toLocaleTimeString()}</div>
                          <div class="text-[10px] text-secondary/60">By: ${b.banned_by}</div>
                        </td>
                        <td class="py-3 px-3 text-right">
                          <button class="btn-admin-unban px-3 py-1 rounded-lg border border-accent-security/30 hover:bg-accent-security/15 text-accent-security text-xs font-sans" data-id="${b.id}" data-val="${b.value}">
                            Unban
                          </button>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      document.getElementById('btn-admin-add-ban')?.addEventListener('click', () => {
        openAddBanModal();
      });

      container.querySelectorAll('.btn-admin-unban').forEach(btn => {
        btn.addEventListener('click', () => {
          const banId = btn.getAttribute('data-id');
          const val = btn.getAttribute('data-val');
          showConfirmDialog(
            `Remove ban?`,
            `Remove ${val} from blacklist?`,
            async () => {
              try {
                await apiFetch(`/api/blacklist/${banId}`, { method: 'DELETE' });
                showToast(`Removed ban for ${val}`, 'success');
                loadAdminView();
              } catch (err) {
                showToast(err.message, 'error');
              }
            }
          );
        });
      });
    } else if (activeAdminTab === 'config') {
      renderConfigTab(container, configData);
    } else if (activeAdminTab === 'payments') {
      renderPaymentMethodsTab(container);
    } else if (activeAdminTab === 'tariffs') {
      renderTariffsPricingTab(container);
    } else if (activeAdminTab === 'promos') {
      renderPromosAndSalesTab(container);
    } else if (activeAdminTab === 'people') {
      renderImportantPeopleTab(container);
    }
  }

  function renderConfigTab(container, configData = {}) {
    const categorized = configData.categorized || {};
    const envText = configData.envText || '';

    const navPills = Object.entries(categorized).map(([secKey, sec]) => {
      const isPlatega = secKey === 'billing_platega';
      const renderSecIcon = (icon) => {
        if (!icon) return '<i class="bi bi-gear-fill"></i>';
        if (icon.startsWith('bi-') || icon.startsWith('bi ')) return `<i class="bi ${icon.replace(/^bi\s+/, '')}"></i>`;
        if (icon.includes('<i')) return icon;
        return `<span>${icon}</span>`;
      };
      const shortName = isPlatega ? 'Platega.io' : (sec.shortTitle || sec.title.split(' ')[0]);
      return `
        <a href="#sec-${secKey}" class="px-3 py-1.5 rounded-xl ${isPlatega ? 'bg-brand-blue/15 border-brand-blue/40 text-brand-blue font-semibold' : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/10 text-secondary hover:text-white'} border text-xs font-medium transition-colors flex items-center gap-1.5 whitespace-nowrap">
          <span>${renderSecIcon(sec.icon)}</span>
          <span>${shortName}</span>
        </a>
      `;
    }).join('');

    let sectionsHtml = '';
    for (const [secKey, sec] of Object.entries(categorized)) {
      sectionsHtml += `
        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 mb-6 shadow-xl scroll-mt-20" id="sec-${secKey}">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-4 mb-5 border-b border-white/[0.06]">
            <div class="flex items-center gap-3">
              <div class="w-10 h-10 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center justify-center text-lg shadow-inner">
                ${renderSecIcon(sec.icon)}
              </div>
              <div>
                <h4 class="text-sm font-bold text-white tracking-tight flex items-center gap-2">
                  ${sec.title}
                </h4>
                <p class="text-[11px] text-secondary mt-0.5">${sec.description || ''}</p>
              </div>
            </div>
            <span class="px-2.5 py-1 rounded-full bg-white/[0.04] border border-white/10 text-[10px] font-mono text-secondary font-medium">
              ${sec.items.length} settings
            </span>
          </div>

          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${sec.items.map(item => {
              const isSecret = item.secret || item.type === 'password';
              const isBool = item.type === 'boolean';
              const isNumber = item.type === 'number';

              if (isBool) {
                const checked = String(item.value) === 'true' || item.value === true;
                return `
                  <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:border-white/10 transition-colors flex items-center justify-between gap-4">
                    <div class="pr-2">
                      <div class="text-xs font-semibold text-white">${item.label}</div>
                      <div class="text-[10px] font-mono text-brand-blue/80 mt-0.5">${item.key}</div>
                      <div class="text-[11px] text-secondary mt-1 leading-relaxed">${item.desc || ''}</div>
                    </div>
                    <label class="relative inline-flex items-center cursor-pointer shrink-0">
                      <input type="checkbox" class="sr-only peer config-field-bool" data-config-key="${item.key}" ${checked ? 'checked' : ''}>
                      <div class="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-security"></div>
                    </label>
                  </div>
                `;
              }

              return `
                <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.05] hover:border-white/10 transition-colors flex flex-col justify-between">
                  <div>
                    <div class="flex items-center justify-between gap-2">
                      <label for="cfg_${item.key}" class="text-xs font-semibold text-white cursor-pointer">${item.label}</label>
                      <span class="text-[10px] font-mono text-secondary/60">${item.key}</span>
                    </div>
                    <p class="text-[11px] text-secondary mt-1 mb-3 leading-relaxed">${item.desc || ''}</p>
                  </div>

                  <div class="relative">
                    <input
                      type="${isSecret ? 'password' : (isNumber ? 'number' : 'text')}"
                      id="cfg_${item.key}"
                      data-config-key="${item.key}"
                      data-config-type="${item.type}"
                      value="${item.value !== undefined && item.value !== null ? String(item.value).replace(/"/g, '&quot;') : ''}"
                      class="config-field-input w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-white placeholder-white/20 focus:outline-none focus:border-brand-blue/50 ${isSecret ? 'pr-10' : ''}"
                      placeholder="${item.default}"
                    />
                    ${isSecret ? `
                      <button type="button" class="btn-toggle-secret absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-white p-1 text-xs" data-target="cfg_${item.key}" title="Show/Hide">
                        <i class="bi bi-eye"></i>
                      </button>
                    ` : ''}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    container.innerHTML = `
      <!-- Top Action Bar -->
      <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-5 sm:p-6 mb-6 shadow-xl">
        <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
          <div>
            <div class="flex items-center gap-2">
              <h3 class="text-base font-bold text-white tracking-tight">Core Configuration (.env / Config)</h3>
              <span class="px-2 py-0.5 rounded-full bg-brand-blue/15 border border-brand-blue/30 text-brand-blue font-mono text-[10px] font-semibold">SQLITE SYNC</span>
            </div>
            <p class="text-xs text-secondary mt-1">All settings are stored in the <code class="text-brand-blue font-mono">settings</code> SQLite table.</p>
          </div>

          <div class="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
            <button id="btn-save-admin-config" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
                <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
                <polyline points="17 21 17 13 7 13 7 21"/>
                <polyline points="7 3 7 8 15 8"/>
              </svg>
              <span>Save Config</span>
            </button>

            <button id="btn-copy-admin-env" class="px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-secondary hover:text-white border border-white/10 transition-colors flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <rect width="14" height="14" x="8" y="8" rx="2" ry="2"/>
                <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>
              </svg>
              <span>Copy .env</span>
            </button>

            <a id="btn-download-admin-env" href="/api/admin/config/env" download=".env" class="px-3.5 py-2 rounded-xl text-xs font-medium bg-white/[0.05] hover:bg-white/[0.1] text-secondary hover:text-white border border-white/10 transition-colors flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
                <polyline points="7 10 12 15 17 10"/>
                <line x1="12" y1="15" x2="12" y2="3"/>
              </svg>
              <span>Download .env</span>
            </a>

            <button id="btn-reset-admin-config" class="px-3.5 py-2 rounded-xl text-xs font-medium text-accent-crimson hover:bg-accent-crimson/10 border border-accent-crimson/30 transition-colors flex items-center gap-2">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/>
                <path d="M3 3v5h5"/>
              </svg>
              <span>Reset Defaults</span>
            </button>
          </div>
        </div>

        <!-- Quick navigation anchors -->
        <div class="flex items-center gap-2 overflow-x-auto pb-1 mt-4 pt-3 border-t border-white/[0.05]">
          ${navPills}
        </div>
      </div>

      <!-- Category Sections -->
      <div id="admin-config-sections">
        ${sectionsHtml}
      </div>
    `;

    container.querySelectorAll('.btn-toggle-secret').forEach(btn => {
      btn.onclick = () => {
        const targetId = btn.getAttribute('data-target');
        const input = document.getElementById(targetId);
        if (!input) return;
        if (input.type === 'password') {
          input.type = 'text';
          btn.innerHTML = '<i class="bi bi-eye-slash"></i>';
        } else {
          input.type = 'password';
          btn.innerHTML = '<i class="bi bi-eye"></i>';
        }
      };
    });

    const btnSave = document.getElementById('btn-save-admin-config');
    btnSave?.addEventListener('click', async () => {
      const payload = {};

      container.querySelectorAll('.config-field-input').forEach(input => {
        const key = input.getAttribute('data-config-key');
        const type = input.getAttribute('data-config-type');
        let val = input.value;
        if (type === 'number') {
          val = val === '' ? 0 : Number(val);
        }
        payload[key] = val;
      });

      container.querySelectorAll('.config-field-bool').forEach(chk => {
        const key = chk.getAttribute('data-config-key');
        payload[key] = chk.checked;
      });

      btnSave.disabled = true;
      btnSave.innerHTML = `
        <span class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span>
        <span>Saving...</span>
      `;

      try {
        await apiFetch('/api/admin/config', {
          method: 'PUT',
          body: JSON.stringify({ settings: payload })
        });
        showToast('Core config saved!', 'success');
        loadAdminView();
      } catch (err) {
        showToast('Save error: ' + err.message, 'error');
        btnSave.disabled = false;
        btnSave.innerHTML = `
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5">
            <path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/>
            <polyline points="17 21 17 13 7 13 7 21"/>
            <polyline points="7 3 7 8 15 8"/>
          </svg>
          <span>Save Config</span>
        `;
      }
    });

    const btnCopy = document.getElementById('btn-copy-admin-env');
    btnCopy?.addEventListener('click', () => {
      if (envText) {
        navigator.clipboard.writeText(envText)
          .then(() => showToast('.env config copied', 'success'))
          .catch(() => showToast('Failed to copy', 'error'));
      }
    });

    const btnReset = document.getElementById('btn-reset-admin-config');
    btnReset?.addEventListener('click', () => {
      showConfirmDialog(
        'Reset core config?',
        'Все параметры конфигурации и лимиты будут сброшены к значениям по умолчанию из unoauth-main. Все текущие изменения будут перезаписаны.',
        async () => {
          try {
            await apiFetch('/api/admin/config/reset', { method: 'POST' });
            showToast('Config reset to defaults', 'success');
            loadAdminView();
          } catch (err) {
            showToast('Reset error: ' + err.message, 'error');
          }
        }
      );
    });
  }

  const modalAssignReseller = document.getElementById('modal-assign-reseller');
  const formAssignReseller = document.getElementById('form-assign-reseller');
  const btnCloseAssignReseller = document.getElementById('btn-close-assign-reseller');
  const assignResellerUsername = document.getElementById('assign-reseller-username');
  const assignResellerNotes = document.getElementById('assign-reseller-notes');
  const assignResellerAppSubtitle = document.getElementById('assign-reseller-app-subtitle');

  btnCloseAssignReseller?.addEventListener('click', () => {
    modalAssignReseller?.classList.add('hidden');
    if (modalAssignReseller) modalAssignReseller.style.display = 'none';
  });

  formAssignReseller?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.activeAppId) return;
    const username = assignResellerUsername.value.trim();
    const notes = assignResellerNotes.value.trim();

    try {
      await apiFetch(`/api/applications/${state.activeAppId}/resellers`, {
        method: 'POST',
        body: JSON.stringify({ username, notes })
      });
      modalAssignReseller?.classList.add('hidden');
      if (modalAssignReseller) modalAssignReseller.style.display = 'none';
      formAssignReseller.reset();
      showToast(`User ${username} assigned as reseller!`, 'success');
      await loadAppDetail(state.activeAppId);
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const modalAddBan = document.getElementById('modal-add-ban');
  const formAddBan = document.getElementById('form-add-ban');
  const btnCloseAddBan = document.getElementById('btn-close-add-ban');
  const banTypeSelect = document.getElementById('ban-type-select');
  const banValueInput = document.getElementById('ban-value-input');
  const banValueLabel = document.getElementById('ban-value-label');
  const banReasonInput = document.getElementById('ban-reason-input');

  function openAddBanModal(preType = 'hwid', preVal = '') {
    if (banTypeSelect) banTypeSelect.value = preType;
    if (banValueInput) banValueInput.value = preVal;
    updateBanLabel();
    modalAddBan?.classList.remove('hidden');
    if (modalAddBan) modalAddBan.style.display = 'flex';
  }

  function updateBanLabel() {
    if (!banTypeSelect || !banValueLabel) return;
    const t = banTypeSelect.value;
    if (t === 'hwid') {
      banValueLabel.textContent = 'Value (Device HWID hash)';
      banValueInput.placeholder = 'Например: HWID-WIN-83719482...';
    } else if (t === 'ip') {
      banValueLabel.textContent = 'Значение (IP адрес)';
      banValueInput.placeholder = 'Например: 192.168.1.100';
    } else {
      banValueLabel.textContent = 'Значение (Логин пользователя)';
      banValueInput.placeholder = 'username';
    }
  }

  banTypeSelect?.addEventListener('change', updateBanLabel);

  btnCloseAddBan?.addEventListener('click', () => {
    modalAddBan?.classList.add('hidden');
    if (modalAddBan) modalAddBan.style.display = 'none';
  });

  formAddBan?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const type = banTypeSelect.value;
    const value = banValueInput.value.trim();
    const reason = banReasonInput.value.trim();

    try {
      await apiFetch('/api/blacklist', {
        method: 'POST',
        body: JSON.stringify({ type, value, reason })
      });
      modalAddBan?.classList.add('hidden');
      if (modalAddBan) modalAddBan.style.display = 'none';
      formAddBan.reset();
      showToast(`Ban [${type.toUpperCase()}] added`, 'success');

      if (state.currentView === 'admin') {
        loadAdminView();
      } else if (state.currentView === 'devices') {
        loadDevicesView();
      }
    } catch (err) {
      showToast(err.message, 'error');
    }
  });

  const urlParams = new URLSearchParams(window.location.search);
  const paramToken = urlParams.get('token');
  if (paramToken) {
    localStorage.setItem('unoauth_token', paramToken);
    window.history.replaceState({}, document.title, window.location.pathname + (window.location.hash || ''));
  }

  const token = localStorage.getItem('unoauth_token') || sessionStorage.getItem('unoauth_token');
  if (!token) {
    window.location.href = 'index.html';
    return;
  }

  function updateProfileSidebar(user) {
    if (!user) return;
    state.currentUser = user;
    const userDisplayName = document.getElementById('user-display-name');
    const userAvatarInitials = document.getElementById('user-avatar-initials');
    const userPlanBadge = document.getElementById('user-plan-badge');
    if (userDisplayName) {
      const displayName = escapeHtml(user.name || user.username || 'Developer');
      if (user.is_verified === 1) {
        userDisplayName.innerHTML = `<span class="inline-flex items-center gap-1">${displayName} <svg class="w-3.5 h-3.5 text-sky-400 fill-sky-400/20 inline-block flex-shrink-0" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2.5" title="Verified account"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01" fill="none"></polyline></svg></span>`;
      } else {
        userDisplayName.textContent = user.name || user.username || 'Developer';
      }
    }
    if (userPlanBadge) {
      if (user.role === 'admin') {
        userPlanBadge.textContent = 'ADMINISTRATOR';
        userPlanBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40';
      } else if (user.role === 'reseller') {
        userPlanBadge.textContent = 'RESELLER PARTNER';
        userPlanBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40';
      } else if (!user.plan || user.plan === 'No Subscription') {
        userPlanBadge.textContent = 'No Subscription';
        userPlanBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-mono text-secondary bg-white/5 border border-white/10';
      } else {
        userPlanBadge.textContent = user.plan;
        userPlanBadge.className = 'px-2 py-0.5 rounded-full text-[10px] font-mono text-brand-blue bg-brand-blue/10 border border-brand-blue/30';
      }
    }
    const welcomeNameEl = document.getElementById('welcome-user-name');
    if (welcomeNameEl) welcomeNameEl.textContent = user.name || user.username || 'Developer';
    if (userAvatarInitials) {
      if (user.avatar_url) {
        userAvatarInitials.innerHTML = `<img src="${escapeHtml(user.avatar_url)}" alt="Avatar" class="w-full h-full object-cover rounded-full" style="object-position: ${escapeHtml(user.avatar_position || '50% 50%')}">`;
        userAvatarInitials.classList.remove('bg-brand-blue/20', 'border-brand-blue/40');
      } else {
        const parts = (user.name || user.username || 'Dev').trim().split(' ');
        const initials = parts.length > 1 ? parts[0][0] + parts[1][0] : parts[0].slice(0, 2);
        userAvatarInitials.textContent = initials.toUpperCase();
        userAvatarInitials.classList.add('bg-brand-blue/20', 'border-brand-blue/40');
      }
    }

    const sidebarCatAdmin = document.getElementById('sidebar-cat-admin');
    const navItemAdmin = document.getElementById('nav-item-admin');
    if (user.role === 'admin') {
      if (sidebarCatAdmin) sidebarCatAdmin.classList.remove('hidden');
      if (navItemAdmin) navItemAdmin.classList.remove('hidden');
    } else {
      if (sidebarCatAdmin) sidebarCatAdmin.classList.add('hidden');
      if (navItemAdmin) navItemAdmin.classList.add('hidden');
    }

    const limits = getPlanLimits(user.plan, user.role);
    document.querySelectorAll('.sidebar-nav-item').forEach(item => {
      const v = item.getAttribute('data-view');
      if (!v || v === 'admin') return;
      let lockBadge = item.querySelector('.sidebar-lock-badge');
      if (limits.allowedViews && !limits.allowedViews.includes(v)) {
        item.classList.add('opacity-40');
        if (!lockBadge) {
          lockBadge = document.createElement('span');
          lockBadge.className = 'sidebar-lock-badge ml-auto text-[10px] text-secondary font-mono select-none';
          lockBadge.innerHTML = '<i class="bi bi-lock-fill text-amber-400/80"></i>';
          item.appendChild(lockBadge);
        }
      } else {
        item.classList.remove('opacity-40');
        if (lockBadge) lockBadge.remove();
      }
    });
  }

  const cachedUserStr = localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user');
  if (cachedUserStr) {
    try {
      const cachedUser = JSON.parse(cachedUserStr);
      updateProfileSidebar(cachedUser);
    } catch(e) {}
  }

  async function loadUserProfile() {
    try {
      const data = await apiFetch('/api/auth/me');
      if (data && data.user) {
        if (localStorage.getItem('unoauth_token')) {
          localStorage.setItem('unoauth_user', JSON.stringify(data.user));
        } else {
          sessionStorage.setItem('unoauth_user', JSON.stringify(data.user));
        }
        updateProfileSidebar(data.user);
        updateFriendsBadge().catch(() => {});
      }
    } catch (err) {
      console.warn('Session check failed, redirecting:', err);
      localStorage.removeItem('unoauth_token');
      sessionStorage.removeItem('unoauth_token');
      localStorage.removeItem('unoauth_user');
      sessionStorage.removeItem('unoauth_user');
      window.location.href = 'index.html';
    }
  }

  loadUserProfile();

  document.getElementById('btn-logout')?.addEventListener('click', () => {
    showConfirmDialog('Sign Out', 'Are you sure you want to log out of LarpAuth Studio?', async () => {
      try {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      } catch (e) {}
      localStorage.removeItem('unoauth_token');
      sessionStorage.removeItem('unoauth_token');
      localStorage.removeItem('unoauth_user');
      sessionStorage.removeItem('unoauth_user');
      window.location.href = 'index.html';
    });
  });

  const hash = window.location.hash.replace('#', '') || 'dashboard';
  switchView(hash);

  setInterval(async () => {
    if (document.visibilityState === 'visible') {
      try {
        await apiFetch('/api/health');
      } catch (e) {}
    }
  }, 10000);

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  let currentPaymentMethods = [];
  let pmSearchQuery = '';
  let pmStatusFilter = 'all';

  async function renderTariffsPricingTab(container) {
    if (!container) return;
    container.innerHTML = `
      <div class="p-12 text-center text-secondary text-xs flex flex-col items-center justify-center gap-2">
        <span class="w-6 h-6 border-2 border-[#0090ff] border-t-transparent rounded-full animate-spin"></span>
        <span>Loading тарифов и цен...</span>
      </div>
    `;

    try {
      const res = await apiFetch('/api/admin/pricing');
      const plans = (res && res.data) ? res.data : [];

      container.innerHTML = `
        <div class="space-y-6">
          <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div>
              <h3 class="text-base font-bold text-white flex items-center gap-2">
                <span><i class="bi bi-tag"></i></span>
                <span>Plans и ценообразование</span>
              </h3>
              <p class="text-xs text-secondary mt-0.5">
                Изменение цен в окне оплаты и на главной странице лендинга. Все цены сохраняются в SQLite.
              </p>
            </div>
            <button id="btn-reset-pricing" class="px-4 py-2 rounded-xl text-xs font-medium text-secondary hover:text-white bg-white/[0.05] hover:bg-white/10 border border-white/10 flex items-center gap-1.5 transition-colors cursor-pointer">
              <span><i class="bi bi-arrow-repeat"></i></span>
              <span>Сброс к заводским ценам</span>
            </button>
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-3 gap-6">
            ${plans.map(p => {
              const isPro = p.id === 'pro';
              return `
                <div class="rounded-3xl bg-[#0e0e16] border ${isPro ? 'border-[#0090ff]/50 shadow-[0_0_20px_rgba(0,144,255,0.15)]' : 'border-white/[0.08]'} p-6 flex flex-col justify-between" id="plan-card-${p.id}">
                  <div>
                    <div class="flex items-center justify-between mb-3">
                      <span class="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase ${isPro ? 'bg-[#0090ff]/20 text-[#5ca4ff] border border-[#0090ff]/40' : 'bg-white/10 text-secondary border border-white/10'}">
                        ${p.id.toUpperCase()}
                      </span>
                      <label class="relative inline-flex items-center cursor-pointer">
                        <input type="checkbox" class="sr-only peer plan-active-toggle" data-id="${p.id}" ${p.is_active ? 'checked' : ''}>
                        <div class="w-9 h-5 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0090ff]"></div>
                      </label>
                    </div>

                    <div class="space-y-3.5">
                      <div>
                        <label class="block text-[11px] font-medium text-secondary mb-1">Name тарифа</label>
                        <input type="text" id="plan-name-${p.id}" value="${p.name}" class="w-full px-3 py-2 rounded-xl bg-[#141420] border border-white/10 text-xs text-white font-bold focus:border-[#0090ff] focus:outline-none">
                      </div>

                      <div>
                        <label class="block text-[11px] font-medium text-secondary mb-1">Подзаголовок</label>
                        <input type="text" id="plan-tagline-${p.id}" value="${p.tagline || ''}" class="w-full px-3 py-2 rounded-xl bg-[#141420] border border-white/10 text-xs text-white focus:border-[#0090ff] focus:outline-none">
                      </div>

                      <div>
                        <label class="block text-[11px] font-medium text-secondary mb-1">Бейдж на карточке</label>
                        <input type="text" id="plan-badge-${p.id}" value="${p.badge || ''}" placeholder="Например: Рекомендуемый выбор" class="w-full px-3 py-2 rounded-xl bg-[#141420] border border-white/10 text-xs text-white focus:border-[#0090ff] focus:outline-none">
                      </div>

                      <div class="pt-2 border-t border-white/[0.06]">
                        <div class="text-[11px] font-bold text-white mb-2 flex items-center gap-1.5">
                          <span><i class="bi bi-credit-card-2-front"></i></span>
                          <span>Цены в окне оплаты</span>
                        </div>
                        <div class="space-y-2">
                          <div class="flex items-center justify-between gap-3">
                            <span class="text-xs text-secondary whitespace-nowrap">Период 30 дней:</span>
                            <div class="flex items-center gap-1">
                              <input type="number" id="plan-p30-${p.id}" value="${p.price_30}" min="0" class="w-28 px-2.5 py-1.5 rounded-lg bg-[#141420] border border-white/10 text-xs text-white font-mono text-right focus:border-[#0090ff] focus:outline-none">
                              <span class="text-xs text-secondary font-mono">₽</span>
                            </div>
                          </div>

                          <div class="flex items-center justify-between gap-3">
                            <span class="text-xs text-secondary whitespace-nowrap">Период 90 дней:</span>
                            <div class="flex items-center gap-1">
                              <input type="number" id="plan-p90-${p.id}" value="${p.price_90}" min="0" class="w-28 px-2.5 py-1.5 rounded-lg bg-[#141420] border border-white/10 text-xs text-white font-mono text-right focus:border-[#0090ff] focus:outline-none">
                              <span class="text-xs text-secondary font-mono">₽</span>
                            </div>
                          </div>

                          <div class="flex items-center justify-between gap-3">
                            <span class="text-xs text-secondary whitespace-nowrap">Lifetime (3650д):</span>
                            <div class="flex items-center gap-1">
                              <input type="number" id="plan-plife-${p.id}" value="${p.price_lifetime}" min="0" class="w-28 px-2.5 py-1.5 rounded-lg bg-[#141420] border border-white/10 text-xs text-white font-mono text-right focus:border-[#0090ff] focus:outline-none">
                              <span class="text-xs text-secondary font-mono">₽</span>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div class="pt-2 border-t border-white/[0.06]">
                        <div class="text-[11px] font-bold text-white mb-2 flex items-center gap-1.5">
                          <span><i class="bi bi-globe"></i></span>
                          <span>Цены на карточках лендинга</span>
                        </div>
                        <div class="space-y-2">
                          <div class="flex items-center justify-between gap-3">
                            <span class="text-xs text-secondary whitespace-nowrap">Помесячно:</span>
                            <div class="flex items-center gap-1">
                              <input type="number" id="plan-pmon-${p.id}" value="${p.price_monthly}" min="0" class="w-28 px-2.5 py-1.5 rounded-lg bg-[#141420] border border-white/10 text-xs text-white font-mono text-right focus:border-[#0090ff] focus:outline-none">
                              <span class="text-xs text-secondary font-mono">₽/мес</span>
                            </div>
                          </div>

                          <div class="flex items-center justify-between gap-3">
                            <span class="text-xs text-secondary whitespace-nowrap">Ежегодно:</span>
                            <div class="flex items-center gap-1">
                              <input type="number" id="plan-pyear-${p.id}" value="${p.price_yearly}" min="0" class="w-28 px-2.5 py-1.5 rounded-lg bg-[#141420] border border-white/10 text-xs text-white font-mono text-right focus:border-[#0090ff] focus:outline-none">
                              <span class="text-xs text-secondary font-mono">₽/мес</span>
                            </div>
                          </div>
                        </div>
                      </div>

                    </div>
                  </div>

                  <button type="button" class="btn-apple-glow w-full py-2.5 rounded-xl font-semibold text-xs mt-6 cursor-pointer flex items-center justify-center gap-1.5 btn-save-plan" data-id="${p.id}">
                    <span><i class="bi bi-floppy"></i></span>
                    <span>Save тариф</span>
                  </button>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      `;

      container.querySelectorAll('.btn-save-plan').forEach(btn => {
        btn.onclick = async () => {
          const planId = btn.getAttribute('data-id');
          const payload = {
            name: document.getElementById('plan-name-' + planId)?.value,
            tagline: document.getElementById('plan-tagline-' + planId)?.value,
            badge: document.getElementById('plan-badge-' + planId)?.value,
            price_30: document.getElementById('plan-p30-' + planId)?.value,
            price_90: document.getElementById('plan-p90-' + planId)?.value,
            price_lifetime: document.getElementById('plan-plife-' + planId)?.value,
            price_monthly: document.getElementById('plan-pmon-' + planId)?.value,
            price_yearly: document.getElementById('plan-pyear-' + planId)?.value,
            is_active: container.querySelector('.plan-active-toggle[data-id="' + planId + '"]')?.checked
          };

          btn.disabled = true;
          btn.innerHTML = '<span class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> <span>Saving...</span>';

          try {
            const upRes = await apiFetch('/api/admin/pricing/' + planId, {
              method: 'PUT',
              body: JSON.stringify(payload)
            });
            if (upRes && upRes.success) {
              showToast('Тариф «' + (upRes.plan?.name || planId) + '» успешно обновлен! Цены применены.', 'success');
            } else {
              showToast('Error при обновлении тарифа: ' + (upRes.error || 'Unknown'), 'error');
            }
          } catch (err) {
            showToast('Network error: ' + err.message, 'error');
          } finally {
            btn.disabled = false;
            btn.innerHTML = '<span class="inline-flex items-center gap-1.5"><i class="bi bi-floppy"></i> Save тариф</span>';
          }
        };
      });

      const btnReset = document.getElementById('btn-reset-pricing');
      if (btnReset) {
        btnReset.onclick = () => {
          showConfirmDialog(
            'Сброс тарифов к заводским ценам',
            'Вы уверены, что хотите сбросить цены всех тарифов к заводским значениям? Это перезапишет текущие настройки в базе данных.',
            async () => {
              try {
                await apiFetch('/api/admin/pricing/reset', { method: 'POST' });
                showToast('Цены тарифов успешно сброшены к заводским значениям!', 'success');
                renderTariffsPricingTab(container);
              } catch (err) {
                showToast('Reset error: ' + err.message, 'error');
              }
            }
          );
        };
      }

    } catch (err) {
      console.error('Failed to render tariffs pricing:', err);
      container.innerHTML = `
        <div class="p-6 rounded-2xl bg-accent-crimson/10 border border-accent-crimson/30 text-accent-crimson text-xs">
          Error загрузки тарифов: ${err.message}.
        </div>
      `;
    }
  }

  async function renderPromosAndSalesTab(container) {
    if (!container) return;
    container.innerHTML = `
      <div class="p-12 text-center text-secondary text-xs flex flex-col items-center justify-center gap-2">
        <span class="w-6 h-6 border-2 border-[#0090ff] border-t-transparent rounded-full animate-spin"></span>
        <span>Loading акций и промокодов...</span>
      </div>
    `;

    try {
      const [promoRes, codesRes] = await Promise.all([
        apiFetch('/api/admin/promotions'),
        apiFetch('/api/admin/promocodes')
      ]);

      const sale = (promoRes && promoRes.data) ? promoRes.data : {};
      const codes = (codesRes && codesRes.data) ? codesRes.data : [];

      container.innerHTML = `
        <div class="space-y-8">

          <!-- СЕКЦИЯ 1: ГЛОБАЛЬНАЯ РАСПРОДАЖА И АКЦИЯ НА САЙТЕ -->
          <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 sm:p-7">
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 class="text-base font-bold text-white flex items-center gap-2">
                  <span><i class="bi bi-fire text-amber-400"></i></span>
                  <span>Глобальная акция и промо-баннер на сайте</span>
                </h3>
                <p class="text-xs text-secondary mt-0.5">
                  Enableючение сезонной распродажи, скидки на все тарифы и рекламного баннера вверху сайта
                </p>
              </div>

              <div class="flex items-center gap-3 p-2 rounded-2xl bg-white/[0.03] border border-white/10">
                <span class="text-xs font-bold text-white">Status акции:</span>
                <label class="relative inline-flex items-center cursor-pointer">
                  <input type="checkbox" id="sale-is-active" class="sr-only peer" ${sale.is_active ? 'checked' : ''}>
                  <div class="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#0090ff]"></div>
                </label>
              </div>
            </div>

            <form id="global-sale-form" class="space-y-4">
              <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label class="block text-xs font-medium text-secondary mb-1.5">Name акции</label>
                  <input type="text" id="sale-title" value="${(sale.title || '').replace(/"/g, '&quot;')}" placeholder="Сезонная распродажа UnoAuth" class="w-full px-3.5 py-2.5 rounded-xl bg-[#141420] border border-white/10 text-xs text-white focus:border-[#0090ff] focus:outline-none">
                </div>

                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-medium text-secondary mb-1.5">Скидка акции (%)</label>
                    <input type="number" id="sale-discount-percent" value="${sale.discount_percent || 0}" min="0" max="99" class="w-full px-3.5 py-2.5 rounded-xl bg-[#141420] border border-white/10 text-xs text-white font-mono focus:border-[#0090ff] focus:outline-none">
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-secondary mb-1.5">Текст бейджа</label>
                    <input type="text" id="sale-badge-text" value="${(sale.badge_text || 'SALE -20%').replace(/"/g, '&quot;')}" placeholder="SALE -20%" class="w-full px-3.5 py-2.5 rounded-xl bg-[#141420] border border-white/10 text-xs text-white focus:border-[#0090ff] focus:outline-none">
                  </div>
                </div>
              </div>

              <div>
                <label class="block text-xs font-medium text-secondary mb-1.5">Текст рекламного баннера в шапке сайта</label>
                <input type="text" id="sale-banner-text" value="${(sale.banner_text || '').replace(/"/g, '&quot;')}" placeholder="Специальное предложение: скидка на все лицензии! Активируйте защиту прямо сейчас." class="w-full px-3.5 py-2.5 rounded-xl bg-[#141420] border border-white/10 text-xs text-white focus:border-[#0090ff] focus:outline-none">
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                <div class="flex items-center justify-between p-3 rounded-xl bg-white/[0.03] border border-white/10">
                  <div>
                    <div class="text-xs font-bold text-white">Отображать верхний промо-баннер</div>
                    <div class="text-[11px] text-secondary">Закрепленный баннер в самом верху лендинга</div>
                  </div>
                  <label class="relative inline-flex items-center cursor-pointer">
                    <input type="checkbox" id="sale-banner-enabled" class="sr-only peer" ${sale.banner_enabled ? 'checked' : ''}>
                    <div class="w-9 h-5 bg-white/10 rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-[#0090ff]"></div>
                  </label>
                </div>

                <div>
                  <label class="block text-xs font-medium text-secondary mb-1.5">Date окончания акции</label>
                  <input type="date" id="sale-expires-at" value="${sale.expires_at ? sale.expires_at.split('T')[0] : ''}" class="w-full px-3.5 py-2 rounded-xl bg-[#141420] border border-white/10 text-xs text-white focus:border-[#0090ff] focus:outline-none">
                </div>
              </div>

              <div class="pt-2 flex justify-end">
                <button type="submit" id="btn-save-sale" class="btn-apple-glow px-6 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer">
                  <span><i class="bi bi-floppy"></i></span>
                  <span>Save Settings акции</span>
                </button>
              </div>
            </form>
          </div>

          <!-- СЕКЦИЯ 2: УПРАВЛЕНИЕ ПРОМОКОДАМИ -->
          <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 sm:p-7">
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 class="text-base font-bold text-white flex items-center gap-2">
                  <span><i class="bi bi-ticket-perforated"></i></span>
                  <span>Promo Codes на скидку (${codes.length})</span>
                </h3>
                <p class="text-xs text-secondary mt-0.5">
                  Createdие персональных или публичных промокодов с ограничением по лимиту активаций и сроку действия
                </p>
              </div>

              <button id="btn-create-promocode" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer">
                <span><i class="bi bi-plus-lg"></i></span>
                <span>Create промокод</span>
              </button>
            </div>

            <div class="overflow-x-auto custom-scrollbar">
              <table class="w-full text-left border-collapse">
                <thead>
                  <tr class="border-b border-white/[0.08] text-[11px] font-mono uppercase text-secondary">
                    <th class="py-3 px-4">Код</th>
                    <th class="py-3 px-4">Размер скидки</th>
                    <th class="py-3 px-4">Использовано / Лимит</th>
                    <th class="py-3 px-4">Expiration</th>
                    <th class="py-3 px-4">Description</th>
                    <th class="py-3 px-4">Status</th>
                    <th class="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.05] text-xs">
                  ${codes.length === 0 ? `
                    <tr>
                      <td colspan="7" class="py-12 text-center text-secondary text-xs">
                        Promo Codes еще не созданы. Нажмите «Create промокод», чтобы добавить первый.
                      </td>
                    </tr>
                  ` : codes.map(c => {
                    const discountStr = c.discount_type === 'percent' ? `${c.discount_value}%` : `${c.discount_value} ₽`;
                    const usesStr = c.max_uses > 0 ? `${c.used_count} / ${c.max_uses}` : `${c.used_count} / ∞`;
                    const expiresStr = c.expires_at ? new Date(c.expires_at).toLocaleDateString('ru-RU') : 'Never';
                    const isActive = c.is_active === 1;

                    return `
                      <tr class="hover:bg-white/[0.02] transition-colors" data-id="${c.id}">
                        <td class="py-3.5 px-4 font-mono font-bold text-white tracking-wider">
                          ${c.code}
                        </td>
                        <td class="py-3.5 px-4">
                          <span class="px-2.5 py-1 rounded-lg text-xs font-bold font-mono ${c.discount_type === 'percent' ? 'bg-[#0090ff]/15 text-[#5ca4ff] border border-[#0090ff]/30' : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'}">
                            ${discountStr}
                          </span>
                        </td>
                        <td class="py-3.5 px-4 font-mono text-secondary tabular-nums">
                          ${usesStr}
                        </td>
                        <td class="py-3.5 px-4 text-secondary">
                          ${expiresStr}
                        </td>
                        <td class="py-3.5 px-4 text-secondary max-w-xs truncate">
                          ${c.description || '—'}
                        </td>
                        <td class="py-3.5 px-4">
                          <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${isActive ? 'bg-accent-security/15 text-accent-security border border-accent-security/30' : 'bg-white/10 text-secondary border border-white/10'}">
                            <span class="w-1.5 h-1.5 rounded-full ${isActive ? 'bg-accent-security' : 'bg-secondary'}"></span>
                            ${isActive ? 'Active' : 'Disableючен'}
                          </span>
                        </td>
                        <td class="py-3.5 px-4 text-right">
                          <div class="inline-flex items-center gap-1.5 justify-end">
                            <button class="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 text-secondary hover:text-white transition-colors btn-toggle-promo" data-id="${c.id}" title="${isActive ? 'Disableючить' : 'Enableючить'}">
                              ${isActive ? '<i class="bi bi-pause-fill"></i>' : '<i class="bi bi-play-fill"></i>'}
                            </button>
                            <button class="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/10 text-secondary hover:text-white transition-colors btn-edit-promo" data-id="${c.id}" title="Edit">
                              <i class="bi bi-pencil"></i>
                            </button>
                            <button class="p-1.5 rounded-lg bg-accent-crimson/15 hover:bg-accent-crimson/25 text-accent-crimson transition-colors btn-delete-promo" data-id="${c.id}" data-code="${c.code}" title="Delete">
                              <i class="bi bi-trash3"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>

        </div>
      `;

      const saleForm = document.getElementById('global-sale-form');
      if (saleForm) {
        saleForm.onsubmit = async (e) => {
          e.preventDefault();
          const btn = document.getElementById('btn-save-sale');
          btn.disabled = true;
          btn.innerHTML = '<span class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> <span>Saving...</span>';

          const payload = {
            is_active: document.getElementById('sale-is-active')?.checked,
            title: document.getElementById('sale-title')?.value,
            discount_percent: document.getElementById('sale-discount-percent')?.value,
            banner_enabled: document.getElementById('sale-banner-enabled')?.checked,
            banner_text: document.getElementById('sale-banner-text')?.value,
            badge_text: document.getElementById('sale-badge-text')?.value,
            expires_at: document.getElementById('sale-expires-at')?.value || null
          };

          try {
            const up = await apiFetch('/api/admin/promotions', {
              method: 'PUT',
              body: JSON.stringify(payload)
            });
            if (up && up.success) {
              showToast('Settings глобальной акции успешно сохранены!', 'success');
            } else {
              showToast('Save error: ' + (up.error || 'Unknown'), 'error');
            }
          } catch (err) {
            showToast('Network error: ' + err.message, 'error');
          } finally {
            btn.disabled = false;
            btn.innerHTML = '<span class="inline-flex items-center gap-1.5"><i class="bi bi-floppy"></i> Save Settings акции</span>';
          }
        };
      }

      const saleActiveToggle = document.getElementById('sale-is-active');
      if (saleActiveToggle) {
        saleActiveToggle.onchange = () => {
          saleForm?.dispatchEvent(new Event('submit'));
        };
      }

      const btnCreatePromo = document.getElementById('btn-create-promocode');
      const promoModal = document.getElementById('promocode-modal');
      const promoForm = document.getElementById('promocode-form');
      const btnClosePromoModal = document.getElementById('btn-close-promocode-modal');

      if (btnCreatePromo && promoModal && promoForm) {
        btnCreatePromo.onclick = () => {
          promoForm.reset();
          document.getElementById('promo-edit-id').value = '';
          document.getElementById('promocode-modal-title').textContent = 'Новый промокод';
          document.getElementById('promo-is-active').checked = true;
          promoModal.classList.remove('hidden');
        };
      }

      if (btnClosePromoModal && promoModal) {
        btnClosePromoModal.onclick = () => {
          promoModal.classList.add('hidden');
        };
      }

      container.querySelectorAll('.btn-toggle-promo').forEach(btn => {
        btn.onclick = async () => {
          const promoId = btn.getAttribute('data-id');
          try {
            await apiFetch('/api/admin/promocodes/' + promoId + '/toggle', { method: 'POST' });
            showToast('Status промокода успешно изменен', 'success');
            renderPromosAndSalesTab(container);
          } catch (err) {
            showToast('Error: ' + err.message, 'error');
          }
        };
      });

      container.querySelectorAll('.btn-edit-promo').forEach(btn => {
        btn.onclick = () => {
          const promoId = btn.getAttribute('data-id');
          const promo = codes.find(c => c.id === promoId);
          if (!promo || !promoModal) return;

          document.getElementById('promo-edit-id').value = promo.id;
          document.getElementById('promocode-modal-title').textContent = 'Edit промокод ' + promo.code;
          document.getElementById('promo-code').value = promo.code;
          document.getElementById('promo-discount-type').value = promo.discount_type;
          document.getElementById('promo-discount-value').value = promo.discount_value;
          document.getElementById('promo-max-uses').value = promo.max_uses || 0;
          document.getElementById('promo-expires-at').value = promo.expires_at ? promo.expires_at.split('T')[0] : '';
          document.getElementById('promo-description').value = promo.description || '';
          document.getElementById('promo-is-active').checked = promo.is_active === 1;

          promoModal.classList.remove('hidden');
        };
      });

      container.querySelectorAll('.btn-delete-promo').forEach(btn => {
        btn.onclick = () => {
          const promoId = btn.getAttribute('data-id');
          const promoCode = btn.getAttribute('data-code');
          showConfirmDialog(
            'Удаление промокода',
            'Вы действительно хотите безвозвратно удалить промокод «' + promoCode + '»?',
            async () => {
              try {
                await apiFetch('/api/admin/promocodes/' + promoId, { method: 'DELETE' });
                showToast('Промокод «' + promoCode + '» успешно удален!', 'success');
                renderPromosAndSalesTab(container);
              } catch (err) {
                showToast('Error удаления: ' + err.message, 'error');
              }
            }
          );
        };
      });

      if (promoForm) {
        promoForm.onsubmit = async (e) => {
          e.preventDefault();
          const editId = document.getElementById('promo-edit-id')?.value;
          const payload = {
            code: document.getElementById('promo-code')?.value,
            discount_type: document.getElementById('promo-discount-type')?.value,
            discount_value: document.getElementById('promo-discount-value')?.value,
            max_uses: document.getElementById('promo-max-uses')?.value,
            expires_at: document.getElementById('promo-expires-at')?.value || null,
            description: document.getElementById('promo-description')?.value,
            is_active: document.getElementById('promo-is-active')?.checked
          };

          const btnSave = document.getElementById('btn-save-promocode');
          btnSave.disabled = true;
          btnSave.innerHTML = '<span class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> <span>Saving...</span>';

          try {
            const url = editId ? '/api/admin/promocodes/' + editId : '/api/admin/promocodes';
            const method = editId ? 'PUT' : 'POST';
            const res = await apiFetch(url, {
              method,
              body: JSON.stringify(payload)
            });

            if (res && (res.success || res.data)) {
              showToast('Промокод успешно ' + (editId ? 'обновлен' : 'создан') + '!', 'success');
              promoModal.classList.add('hidden');
              renderPromosAndSalesTab(container);
            } else {
              showToast('Error: ' + (res.error || 'Не удалось сохранить'), 'error');
            }
          } catch (err) {
            showToast('Save error: ' + err.message, 'error');
          } finally {
            btnSave.disabled = false;
            btnSave.innerHTML = '<span class="inline-flex items-center gap-1.5"><i class="bi bi-floppy"></i> Save промокод</span>';
          }
        };
      }

    } catch (err) {
      console.error('Failed to render promos & sales tab:', err);
      container.innerHTML = `
        <div class="p-6 rounded-2xl bg-accent-crimson/10 border border-accent-crimson/30 text-accent-crimson text-xs">
          Error загрузки акций и промокодов: ${err.message}.
        </div>
      `;
    }
  }

  async function renderPaymentMethodsTab(container) {
    if (!container) return;
    container.innerHTML = `
      <div class="p-12 text-center text-secondary text-xs flex flex-col items-center gap-3">
        <div class="w-8 h-8 rounded-full border-2 border-[#0090ff] border-t-transparent animate-spin"></div>
        <span>Loading способов оплаты из базы данных...</span>
      </div>
    `;

    try {
      const [pmRes, cfgRes] = await Promise.all([
        apiFetch('/api/admin/payment-methods').catch(() => ({ data: [] })),
        apiFetch('/api/admin/config').catch(() => ({ settings: {} }))
      ]);
      currentPaymentMethods = pmRes.data || [];
      const activeCount = pmRes.activeCount || 0;
      const disabledCount = pmRes.disabledCount || 0;

      const pSettings = cfgRes.settings || {};
      const pMerchant = pSettings.PLATEGA_MERCHANT_ID || '';
      const pSecret = pSettings.PLATEGA_SECRET || '';
      const pApiUrl = pSettings.PLATEGA_API_URL || 'https://app.platega.io';
      const pEnabled = pSettings.PLATEGA_ENABLED !== undefined 
        ? (String(pSettings.PLATEGA_ENABLED) === 'true' || pSettings.PLATEGA_ENABLED === true)
        : true;
      const isConfigured = Boolean(pMerchant.trim() && pSecret.trim());

      const filtered = currentPaymentMethods.filter(m => {
        const matchesQuery = !pmSearchQuery || 
          m.title.toLowerCase().includes(pmSearchQuery.toLowerCase()) ||
          m.key.toLowerCase().includes(pmSearchQuery.toLowerCase()) ||
          (m.requisite && m.requisite.toLowerCase().includes(pmSearchQuery.toLowerCase())) ||
          m.currency.toLowerCase().includes(pmSearchQuery.toLowerCase());

        if (pmStatusFilter === 'active') return matchesQuery && m.is_active === 1;
        if (pmStatusFilter === 'disabled') return matchesQuery && m.is_active === 0;
        return matchesQuery;
      });

      const currentOrigin = window.location.origin || (window.location.protocol + '//' + window.location.host);
      const webhookUrl = `${currentOrigin}/api/webhooks/platega`;

      container.innerHTML = `
        <!-- Карточка настройки официального шлюза Platega.io -->
        <div class="rounded-3xl bg-gradient-to-b from-[#101026] via-[#0c0c1a] to-[#080810] border ${isConfigured ? 'border-brand-blue/40 shadow-brand-blue/10' : 'border-accent-amber/50 shadow-accent-amber/10'} p-6 mb-6 shadow-2xl relative overflow-hidden">
          <div class="absolute -right-16 -top-16 w-60 h-60 bg-brand-blue/10 rounded-full blur-3xl pointer-events-none"></div>

          <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-5 mb-5 border-b border-white/[0.08] relative z-10">
            <div class="flex items-center gap-3.5">
              <div class="w-12 h-12 rounded-2xl bg-brand-blue/15 border border-brand-blue/30 flex items-center justify-center text-2xl shadow-inner shrink-0 text-brand-blue">
                <i class="bi bi-credit-card-2-front"></i>
              </div>
              <div>
                <div class="flex items-center gap-2.5 flex-wrap">
                  <h3 class="text-base font-bold text-white tracking-tight">Платёжный шлюз Platega.io</h3>
                  ${isConfigured ? `
                    <span class="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-mono text-[11px] font-semibold flex items-center gap-1.5">
                      <span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
                      ШЛЮЗ НАСТРОЕН
                    </span>
                  ` : `
                    <span class="px-2.5 py-0.5 rounded-full bg-accent-amber/15 border border-accent-amber/30 text-accent-amber font-mono text-[11px] font-semibold flex items-center gap-1.5">
                      <span class="w-1.5 h-1.5 rounded-full bg-accent-amber animate-pulse"></span>
                      ТРЕБУЕТСЯ ВВОД КЛЮЧЕЙ
                    </span>
                  `}
                  <span class="px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/10 text-secondary font-mono text-[10px]">API v2</span>
                </div>
                <p class="text-xs text-secondary mt-1 leading-relaxed">
                  Официальный эквайринг: СБП (QR-код), банковские карты МИР/Visa/Mastercard, SberPay и криптовалюта.
                </p>
              </div>
            </div>

            <div class="flex items-center gap-3 shrink-0">
              <label class="relative inline-flex items-center cursor-pointer">
                <input type="checkbox" id="platega-quick-enabled" class="sr-only peer" ${pEnabled ? 'checked' : ''}>
                <div class="w-11 h-6 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-accent-security"></div>
                <span class="ml-2.5 text-xs font-semibold text-white">Прием включен</span>
              </label>
            </div>
          </div>

          <!-- Поля ввода Merchant ID, API Secret, Webhook URL -->
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4 relative z-10">
            <!-- Merchant ID -->
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label for="platega-quick-merchant" class="text-xs font-semibold text-white cursor-pointer">Merchant ID (UUID)</label>
                  <span class="text-[10px] font-mono text-brand-blue font-semibold">X-MerchantId</span>
                </div>
                <p class="text-[11px] text-secondary mb-2.5">Идентификатор мерчанта из личного кабинета Platega.io</p>
              </div>
              <input 
                type="text" 
                id="platega-quick-merchant" 
                value="${escapeHtml(pMerchant)}" 
                placeholder="например: a1b2c3d4-e5f6-7890-abcd-ef1234567890" 
                class="w-full px-3.5 py-2 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-white placeholder-white/20 focus:outline-none focus:border-brand-blue/50"
              />
            </div>

            <!-- API Secret -->
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label for="platega-quick-secret" class="text-xs font-semibold text-white cursor-pointer">API Secret (Secretный ключ)</label>
                  <span class="text-[10px] font-mono text-brand-blue font-semibold">X-Secret</span>
                </div>
                <p class="text-[11px] text-secondary mb-2.5">Secretный ключ из настроек мерчанта в Platega</p>
              </div>
              <div class="relative">
                <input 
                  type="password" 
                  id="platega-quick-secret" 
                  value="${escapeHtml(pSecret)}" 
                  placeholder="Paste secret API key" 
                  class="w-full px-3.5 py-2 pr-10 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-white placeholder-white/20 focus:outline-none focus:border-brand-blue/50"
                />
                <button type="button" class="btn-toggle-secret absolute right-2.5 top-1/2 -translate-y-1/2 text-secondary hover:text-white p-1 text-xs" data-target="platega-quick-secret" title="Show/Hide">
                  <i class="bi bi-eye"></i>
                </button>
              </div>
            </div>

            <!-- Webhook URL -->
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <span class="text-xs font-semibold text-white">URL Webhookа (Callback URL)</span>
                  <span class="text-[10px] font-mono text-emerald-400 font-semibold">POST HTTP</span>
                </div>
                <p class="text-[11px] text-secondary mb-2.5">Укажите этот адрес в личном кабинете Platega в поле Webhook / Callback</p>
              </div>
              <div class="flex items-center gap-2">
                <input 
                  type="text" 
                  readonly 
                  id="platega-quick-webhook" 
                  value="${escapeHtml(webhookUrl)}" 
                  class="w-full px-3 py-2 rounded-xl bg-black/50 border border-white/10 text-[11px] font-mono text-brand-blue select-all focus:outline-none"
                />
                <button type="button" id="btn-copy-platega-webhook" class="px-3 py-2 rounded-xl bg-white/[0.06] hover:bg-white/10 text-secondary hover:text-white text-xs font-semibold border border-white/10 shrink-0 flex items-center gap-1.5 transition-colors cursor-pointer" title="Copy URL вебхука">
                  <i class="bi bi-clipboard"></i>
                  <span>Копия</span>
                </button>
              </div>
            </div>

            <!-- Save & API URL -->
            <div class="p-4 rounded-2xl bg-white/[0.02] border border-white/[0.06] flex flex-col justify-between">
              <div>
                <div class="flex items-center justify-between mb-1.5">
                  <label for="platega-quick-api-url" class="text-xs font-semibold text-white">API URL шлюза Platega</label>
                  <span class="text-[10px] font-mono text-secondary">по умолчанию</span>
                </div>
                <input 
                  type="text" 
                  id="platega-quick-api-url" 
                  value="${escapeHtml(pApiUrl)}" 
                  class="w-full px-3.5 py-1.5 rounded-xl bg-black/40 border border-white/10 text-xs font-mono text-white/70 focus:outline-none focus:text-white"
                />
              </div>

              <div class="flex items-center justify-end gap-2.5 mt-3 pt-3 border-t border-white/[0.05]">
                <button type="button" id="btn-save-platega-quick" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 shadow-lg cursor-pointer">
                  <span><i class="bi bi-floppy"></i></span>
                  <span>Save Settings Platega.io</span>
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 shadow-xl">
          <!-- Верхняя плашка управления -->
          <div class="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 pb-6 border-b border-white/[0.06]">
            <div>
              <div class="flex items-center gap-2.5">
                <h3 class="text-base font-bold text-white tracking-tight">Способы оплаты и шлюзы (Payment Gateways)</h3>
                <span class="px-2 py-0.5 rounded-full bg-blue-500/15 text-brand-blue text-[11px] font-bold font-mono">
                  Всего: ${currentPaymentMethods.length}
                </span>
                <span class="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[11px] font-bold font-mono">
                  Активно: ${activeCount}
                </span>
                ${disabledCount > 0 ? `
                  <span class="px-2 py-0.5 rounded-full bg-amber-500/15 text-accent-amber text-[11px] font-bold font-mono">
                    Disableючено: ${disabledCount}
                  </span>
                ` : ''}
              </div>
              <p class="text-xs text-secondary mt-1">
                Enableючайте и отключайте платежные шлюзы в 1 клик. Disableюченные способы мгновенно скрываются из окна оплаты на сайте.
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-2.5">
              <button id="btn-pm-add" class="btn-apple-glow px-4 py-2 rounded-xl text-xs font-semibold flex items-center gap-2 cursor-pointer shadow-md">
                <span><i class="bi bi-plus-lg"></i></span>
                <span>Добавить способ</span>
              </button>
              <button id="btn-pm-reset" class="px-3 py-2 rounded-xl text-xs font-semibold text-secondary hover:text-white bg-white/[0.05] hover:bg-white/10 transition-colors cursor-pointer" title="Восстановить заводской список 22 способов">
                <span class="inline-flex items-center gap-1"><i class="bi bi-arrow-counterclockwise"></i> Сброс к 22 шлюзам</span>
              </button>
            </div>
          </div>

          <!-- Панель поиска и фильтрации -->
          <div class="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 my-5">
            <div class="relative flex-1">
              <input 
                type="text" 
                id="pm-search-input" 
                value="${escapeHtml(pmSearchQuery)}" 
                placeholder="Search по названию, валюте, ключу или реквизитам..." 
                class="w-full px-4 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white placeholder-secondary/60 focus:outline-none focus:border-[#0090ff] font-sans"
              />
              ${pmSearchQuery ? `
                <button id="btn-pm-clear-search" class="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-secondary hover:text-white" aria-label="Очистить"><i class="bi bi-x-lg text-[10px]"></i></button>
              ` : ''}
            </div>

            <div class="flex items-center gap-2">
              <button class="pm-filter-btn px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${pmStatusFilter === 'all' ? 'bg-[#0090ff] text-white' : 'bg-white/[0.04] text-secondary hover:text-white border border-white/10'}" data-filter="all">
                Все (${currentPaymentMethods.length})
              </button>
              <button class="pm-filter-btn px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${pmStatusFilter === 'active' ? 'bg-emerald-500 text-white' : 'bg-white/[0.04] text-secondary hover:text-white border border-white/10'}" data-filter="active">
                Активные (${activeCount})
              </button>
              <button class="pm-filter-btn px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${pmStatusFilter === 'disabled' ? 'bg-amber-500 text-white' : 'bg-white/[0.04] text-secondary hover:text-white border border-white/10'}" data-filter="disabled">
                Disableюченные (${disabledCount})
              </button>
            </div>
          </div>

          <!-- Список способов оплаты -->
          ${filtered.length === 0 ? `
            <div class="empty-state my-8 py-10 text-center">
              <div class="text-3xl mb-2 text-brand-blue"><i class="bi bi-credit-card-2-front"></i></div>
              <h4 class="text-sm font-bold text-white mb-1">Способы оплаты не найдены</h4>
              <p class="text-xs text-secondary">Попробуйте изменить запрос поиска или сбросить фильтр.</p>
            </div>
          ` : `
            <div class="overflow-x-auto">
              <table class="w-full text-left text-xs font-sans">
                <thead>
                  <tr class="border-b border-white/10 text-secondary text-[11px] uppercase tracking-wider font-mono">
                    <th class="py-3 px-3 w-12 text-center">#</th>
                    <th class="py-3 px-3">Шлюз / Name</th>
                    <th class="py-3 px-3">Currency & Бейдж</th>
                    <th class="py-3 px-3">Реквизиты для оплаты</th>
                    <th class="py-3 px-3 text-center">Status (Enable / Выкл)</th>
                    <th class="py-3 px-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-white/[0.04]">
                  ${filtered.map((m, idx) => {
                    const isActive = m.is_active === 1;
                    return `
                      <tr class="hover:bg-white/[0.02] transition-colors ${!isActive ? 'opacity-55' : ''}">
                        <td class="py-3 px-3 text-center text-secondary font-mono text-[11px]">
                          ${m.sort_order || idx + 1}
                        </td>
                        <td class="py-3 px-3">
                          <div class="flex items-center gap-3">
                            <div class="w-10 h-10 rounded-xl bg-[#11131c] border border-white/10 flex items-center justify-center p-1.5 shadow-inner overflow-hidden shrink-0">
                              ${m.icon_html || '<i class="bi bi-credit-card-2-front text-secondary text-sm"></i>'}
                            </div>
                            <div>
                              <div class="font-bold text-white text-xs flex items-center gap-2">
                                <span>${escapeHtml(m.title)}</span>
                                ${!isActive ? `
                                  <span class="px-1.5 py-0.2 rounded bg-red-500/20 text-red-400 text-[9px] font-mono font-bold uppercase">ОТКЛЮЧЕН</span>
                                ` : ''}
                              </div>
                              <div class="text-[11px] text-secondary font-mono mt-0.5">ID: ${escapeHtml(m.key)}</div>
                            </div>
                          </div>
                        </td>
                        <td class="py-3 px-3">
                          <div class="flex items-center gap-1.5">
                            <span class="font-mono font-bold text-white text-xs">${escapeHtml(m.currency)}</span>
                            <span class="px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase bg-[#182647] text-[#5ca4ff] border border-blue-500/20">
                              ${escapeHtml(m.badge || m.currency)}
                            </span>
                          </div>
                        </td>
                        <td class="py-3 px-3">
                          <div class="flex items-center gap-2 max-w-xs sm:max-w-sm">
                            <span class="font-mono text-xs text-white/90 truncate select-all" title="${escapeHtml(m.requisite || 'Реквизиты не заданы')}">
                              ${escapeHtml(m.requisite || '—')}
                            </span>
                            ${m.requisite ? `
                              <button class="btn-copy-requisite text-secondary hover:text-white text-xs shrink-0 cursor-pointer" data-text="${escapeHtml(m.requisite)}" title="Copy">
                                <i class="bi bi-clipboard"></i>
                              </button>
                            ` : ''}
                          </div>
                        </td>
                        <td class="py-3 px-3 text-center">
                          <div class="inline-flex items-center gap-2">
                            <label class="relative inline-flex items-center cursor-pointer">
                              <input 
                                type="checkbox" 
                                class="sr-only peer pm-toggle-switch" 
                                data-id="${m.id}" 
                                data-title="${escapeHtml(m.title)}" 
                                ${isActive ? 'checked' : ''}
                              />
                              <div class="w-10 h-5 bg-white/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500 shadow-sm"></div>
                            </label>
                            <span class="text-[11px] font-bold font-mono ${isActive ? 'text-emerald-400' : 'text-secondary'}">
                              ${isActive ? 'ВКЛ' : 'OFF'}
                            </span>
                          </div>
                        </td>
                        <td class="py-3 px-3 text-right">
                          <div class="inline-flex items-center gap-1.5">
                            <button 
                              class="btn-pm-edit px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/15 text-white text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer" 
                              data-id="${m.id}" 
                              title="Edit параметры"
                            >
                              <span><i class="bi bi-pencil"></i></span>
                              <span>Edit</span>
                            </button>
                            <button 
                              class="btn-pm-delete px-2 py-1 rounded-lg bg-red-500/10 hover:bg-red-500/25 text-red-400 text-xs font-semibold transition-colors cursor-pointer" 
                              data-id="${m.id}" 
                              data-title="${escapeHtml(m.title)}" 
                              title="Delete способ оплаты"
                            >
                              <i class="bi bi-trash3"></i>
                            </button>
                          </div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          `}
        </div>
      `;

      bindPaymentMethodsEvents(container);

    } catch (err) {
      container.innerHTML = `
        <div class="p-6 rounded-2xl bg-accent-crimson/10 border border-accent-crimson/30 text-accent-crimson text-xs">
          Error загрузки способов оплаты: ${err.message}
        </div>
      `;
    }
  }

  function bindPaymentMethodsEvents(container) {

    const searchInput = document.getElementById('pm-search-input');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        pmSearchQuery = e.target.value.trim();
        renderPaymentMethodsTab(container);
      });
    }

    const btnClearSearch = document.getElementById('btn-pm-clear-search');
    if (btnClearSearch) {
      btnClearSearch.addEventListener('click', () => {
        pmSearchQuery = '';
        renderPaymentMethodsTab(container);
      });
    }

    container.querySelectorAll('.pm-filter-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        pmStatusFilter = btn.getAttribute('data-filter');
        renderPaymentMethodsTab(container);
      });
    });

    container.querySelectorAll('.btn-copy-requisite').forEach(btn => {
      btn.addEventListener('click', () => {
        const text = btn.getAttribute('data-text');
        navigator.clipboard.writeText(text).then(() => {
          showToast('Реквизиты скопированы в буфер обмена', 'success');
        });
      });
    });

    container.querySelectorAll('.pm-toggle-switch').forEach(sw => {
      sw.addEventListener('change', async (e) => {
        const id = sw.getAttribute('data-id');
        const title = sw.getAttribute('data-title');
        const isChecked = sw.checked;
        try {
          const res = await apiFetch(`/api/admin/payment-methods/${id}/toggle`, { method: 'POST' });
          const newStatus = res.method ? res.method.is_active : isChecked;
          showToast(`Способ оплаты "${title}" ${newStatus ? 'успешно включен' : 'отключен и скрыт с сайта'}!`, newStatus ? 'success' : 'info');
          renderPaymentMethodsTab(container);
        } catch (err) {
          sw.checked = !isChecked; 
          showToast('Error переключения статуса: ' + err.message, 'error');
        }
      });
    });

    const btnAdd = document.getElementById('btn-pm-add');
    if (btnAdd) {
      btnAdd.addEventListener('click', () => {
        openPaymentMethodModal();
      });
    }

    const btnReset = document.getElementById('btn-pm-reset');
    if (btnReset) {
      btnReset.addEventListener('click', () => {
        showConfirmDialog(
          'Восстановить 22 заводских шлюза?',
          'Все способы оплаты будут сброшены к исходному списку UnoAuth (СБП, МИР, Visa, MC, Crypto, USDT, TON...). Продолжить?',
          async () => {
            try {
              await apiFetch('/api/admin/payment-methods/reset', { method: 'POST' });
              showToast('Способы оплаты успешно сброшены к 22 заводским шлюзам!', 'success');
              renderPaymentMethodsTab(container);
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        );
      });
    }

    container.querySelectorAll('.btn-pm-edit').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const method = currentPaymentMethods.find(m => m.id === id);
        if (method) {
          openPaymentMethodModal(method);
        }
      });
    });

    container.querySelectorAll('.btn-pm-delete').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        const title = btn.getAttribute('data-title');
        showConfirmDialog(
          `Delete способ оплаты "${title}"?`,
          `Вы уверены, что хотите навсегда удалить "${title}"? Customers больше не смогут выбрать этот метод при оформлении подписки.`,
          async () => {
            try {
              await apiFetch(`/api/admin/payment-methods/${id}`, { method: 'DELETE' });
              showToast(`Способ оплаты "${title}" удален!`, 'success');
              renderPaymentMethodsTab(container);
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        );
      });
    });

    // Wire up Platega quick config buttons
    document.getElementById('btn-save-platega-quick')?.addEventListener('click', async () => {
      const merchantId = (document.getElementById('platega-quick-merchant')?.value || '').trim();
      const secret = (document.getElementById('platega-quick-secret')?.value || '').trim();
      const apiUrl = (document.getElementById('platega-quick-api-url')?.value || 'https://app.platega.io').trim();
      const enabled = document.getElementById('platega-quick-enabled')?.checked ?? true;

      try {
        await apiFetch('/api/admin/config', {
          method: 'PUT',
          body: JSON.stringify({
            settings: {
              PLATEGA_MERCHANT_ID: merchantId,
              PLATEGA_SECRET: secret,
              PLATEGA_API_URL: apiUrl,
              PLATEGA_ENABLED: String(enabled)
            }
          })
        });
        showToast('Settings шлюза Platega.io успешно сохранены в SQLite!', 'success');
        renderPaymentMethodsTab(container);
      } catch (err) {
        showToast('Error сохранения настроек Platega: ' + err.message, 'error');
      }
    });

    document.getElementById('btn-copy-platega-webhook')?.addEventListener('click', () => {
      const urlInput = document.getElementById('platega-quick-webhook');
      if (urlInput) {
        const textToCopy = urlInput.value || '';
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(textToCopy).then(() => {
            showToast('URL вебхука Platega скопирован в буфер!', 'success');
          }).catch(() => {
            urlInput.select();
            document.execCommand('copy');
            showToast('URL вебхука Platega скопирован!', 'success');
          });
        } else {
          urlInput.select();
          document.execCommand('copy');
          showToast('URL вебхука Platega скопирован!', 'success');
        }
      }
    });

    container.querySelectorAll('.btn-toggle-secret').forEach(btn => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-target');
        const input = document.getElementById(targetId);
        if (input) {
          input.type = input.type === 'password' ? 'text' : 'password';
        }
      });
    });
  }

  function openPaymentMethodModal(method = null) {
    const modal = document.getElementById('modal-payment-method');
    if (!modal) return;

    const titleEl = document.getElementById('modal-pm-title-text');
    const subtitleEl = document.getElementById('modal-pm-subtitle');
    const inputId = document.getElementById('pm-id');
    const inputTitle = document.getElementById('pm-title');
    const inputKey = document.getElementById('pm-key');
    const selectCurrency = document.getElementById('pm-currency');
    const inputBadge = document.getElementById('pm-badge');
    const inputRequisite = document.getElementById('pm-requisite');
    const selectPreset = document.getElementById('pm-icon-preset');
    const inputSortOrder = document.getElementById('pm-sort-order');
    const textareaIconHtml = document.getElementById('pm-icon-html');
    const customIconBlock = document.getElementById('pm-custom-icon-block');
    const checkboxActive = document.getElementById('pm-is-active');

    if (method) {
      titleEl.textContent = 'Редактирование способа оплаты';
      subtitleEl.textContent = `Изменение параметров и реквизитов шлюза "${method.title}"`;
      inputId.value = method.id;
      inputTitle.value = method.title;
      inputKey.value = method.key;
      inputKey.disabled = true; 
      selectCurrency.value = method.currency || 'RUB';
      inputBadge.value = method.badge || method.currency || 'RUB';
      inputRequisite.value = method.requisite || '';
      inputSortOrder.value = method.sort_order || 1;
      textareaIconHtml.value = method.icon_html || '';
      checkboxActive.checked = method.is_active === 1;

      selectPreset.value = 'custom';
      customIconBlock.classList.remove('hidden');
    } else {
      titleEl.textContent = 'Добавление способа оплаты';
      subtitleEl.textContent = 'Createdие нового платежного шлюза для приема платежей клиентов';
      inputId.value = '';
      inputTitle.value = '';
      inputKey.value = '';
      inputKey.disabled = false;
      selectCurrency.value = 'RUB';
      inputBadge.value = 'RUB';
      inputRequisite.value = '';
      const maxOrder = currentPaymentMethods.reduce((max, m) => Math.max(max, m.sort_order || 0), 0);
      inputSortOrder.value = maxOrder + 1;
      selectPreset.value = 'sbp';
      textareaIconHtml.value = '';
      customIconBlock.classList.add('hidden');
      checkboxActive.checked = true;
    }

    selectPreset.onchange = () => {
      if (selectPreset.value === 'custom') {
        customIconBlock.classList.remove('hidden');
      } else {
        customIconBlock.classList.add('hidden');
      }
    };

    modal.style.display = 'flex';
    modal.classList.remove('hidden');

    const btnClose = document.getElementById('btn-close-payment-method');
    if (btnClose) {
      btnClose.onclick = () => {
        modal.style.display = 'none';
        modal.classList.add('hidden');
      };
    }

    const form = document.getElementById('form-payment-method');
    form.onsubmit = async (e) => {
      e.preventDefault();
      const saveBtn = document.getElementById('btn-save-payment-method');
      const origText = saveBtn ? saveBtn.innerHTML : '';
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.innerHTML = '<span>⏳</span><span>Saving...</span>';
      }

      try {
        const id = inputId.value.trim();
        const title = inputTitle.value.trim();
        const key = inputKey.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_');
        const currency = selectCurrency.value;
        const badge = inputBadge.value.trim().toUpperCase() || currency;
        const requisite = inputRequisite.value.trim();
        const sortOrder = parseInt(inputSortOrder.value, 10) || 1;
        const isActive = checkboxActive.checked;

        let iconHtml = textareaIconHtml.value.trim();
        const preset = selectPreset.value;
        if (preset === 'sbp') {
          iconHtml = `<div class="flex items-center gap-1.5 font-bold tracking-tight text-xs text-white"><svg width="18" height="18" viewBox="0 0 24 24" fill="none"><path d="M12 2L2 19h20L12 2z" fill="#f39c12"/><path d="M12 7L6 17h12L12 7z" fill="#ff3366"/><path d="M12 11l-3 5h6l-3-5z" fill="#00d2d3"/></svg><span class="text-base font-black tracking-tighter lowercase">сбп</span></div>`;
        } else if (preset === 'card_mir') {
          iconHtml = `<div class="text-base font-black tracking-widest text-white flex items-center"><span>МИ</span><span class="text-[#2ecc71]">Р</span></div>`;
        } else if (preset === 'card_visa') {
          iconHtml = `<span class="text-base font-black italic tracking-tighter text-white">VISA</span>`;
        } else if (preset === 'card_mc') {
          iconHtml = `<div class="flex items-center gap-1.5"><div class="flex -space-x-1"><div class="w-4 h-4 rounded-full bg-[#eb001b]"></div><div class="w-4 h-4 rounded-full bg-[#f79e1b]/90"></div></div><span class="text-xs font-semibold text-white/90">mastercard</span></div>`;
        } else if (preset === 'crypto_usdt') {
          iconHtml = `<div class="flex items-center gap-1.5"><div class="w-4.5 h-4.5 rounded-full bg-[#26a17b] flex items-center justify-center text-[9px] font-bold text-white">₮</div><span class="text-sm font-bold text-white">USDT</span></div>`;
        } else if (preset === 'crypto_ton') {
          iconHtml = `<span class="text-sm font-bold text-[#0098ea] flex items-center gap-1"><i class="bi bi-gem"></i> TON</span>`;
        } else if (preset === 'crypto_btc') {
          iconHtml = `<div class="flex items-center gap-1.5"><div class="w-4.5 h-4.5 rounded-full bg-[#f7931a] flex items-center justify-center text-[10px] font-bold text-white">₿</div><span class="text-sm font-semibold text-white">bitcoin</span></div>`;
        } else if (preset === 'bank') {
          iconHtml = `<div class="flex items-center gap-1.5"><span class="text-sm"><i class="bi bi-bank"></i></span><span class="text-xs font-bold uppercase text-white tracking-tight">${escapeHtml(title)}</span></div>`;
        } else if (preset === 'wallet') {
          iconHtml = `<div class="flex items-center gap-1.5"><span class="text-sm"><i class="bi bi-wallet2"></i></span><span class="text-xs font-bold text-white">${escapeHtml(title)}</span></div>`;
        } else if (!iconHtml) {
          iconHtml = `<div class="flex items-center gap-1.5 font-bold text-xs text-white"><span><i class="bi bi-credit-card-2-front"></i></span><span>${escapeHtml(title)}</span></div>`;
        }

        const payload = {
          title,
          key,
          currency,
          badge,
          requisite,
          sortOrder,
          isActive,
          iconHtml
        };

        if (id) {

          await apiFetch(`/api/admin/payment-methods/${id}`, {
            method: 'PUT',
            body: JSON.stringify(payload)
          });
          showToast(`Способ оплаты "${title}" успешно обновлен!`, 'success');
        } else {

          await apiFetch('/api/admin/payment-methods', {
            method: 'POST',
            body: JSON.stringify(payload)
          });
          showToast(`Новый способ оплаты "${title}" создан!`, 'success');
        }

        modal.style.display = 'none';
        modal.classList.add('hidden');

        const adminTabContent = document.getElementById('admin-tab-content');
        if (adminTabContent && activeAdminTab === 'payments') {
          renderPaymentMethodsTab(adminTabContent);
        }
        const paymentsContent = document.getElementById('payments-content');
        if (paymentsContent && !paymentsContent.closest('.hidden')) {
          loadPaymentsView();
        }

      } catch (err) {
        showToast('Save error: ' + err.message, 'error');
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.innerHTML = origText;
        }
      }
    };
  }

  async function renderImportantPeopleTab(container) {
    if (!container) return;
    container.innerHTML = `
      <div class="p-12 text-center text-secondary text-xs flex flex-col items-center justify-center gap-2">
        <span class="w-6 h-6 border-2 border-brand-blue border-t-transparent rounded-full animate-spin"></span>
        <span>Loading списка ключевых персон...</span>
      </div>
    `;

    try {
      const res = await apiFetch('/api/admin/important-people');
      const people = (res && res.data) ? res.data : [];

      container.innerHTML = `
        <div class="space-y-6">
          <div class="rounded-3xl bg-[#0e0e16] border border-white/[0.08] p-6 sm:p-7">
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
              <div>
                <h3 class="text-base font-bold text-white flex items-center gap-2">
                  <span>⭐</span>
                  <span>Важные люди экосистемы UnoAuth (${people.length})</span>
                </h3>
                <p class="text-xs text-secondary mt-0.5">
                  Управление участниками, отображаемыми на главной странице сайта под разделом вопросов и ответов (FAQ)
                </p>
              </div>

              <button type="button" id="btn-admin-add-person" class="btn-apple-glow px-4 py-2.5 rounded-xl font-bold text-xs flex items-center gap-2 text-white cursor-pointer">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
                <span>Добавить человека</span>
              </button>
            </div>

            ${people.length === 0 ? `
              <div class="p-12 text-center text-secondary text-xs rounded-2xl bg-white/[0.02] border border-white/5">
                Пока нет добавленных персон. Нажмите «Добавить человека», чтобы создать первую запись.
              </div>
            ` : `
              <div class="overflow-x-auto">
                <table class="w-full text-left text-xs font-mono">
                  <thead>
                    <tr class="border-b border-white/10 text-secondary text-[11px] uppercase tracking-wider">
                      <th class="py-3 px-3">Персона</th>
                      <th class="py-3 px-3">Role / Должность</th>
                      <th class="py-3 px-3">Краткое описание</th>
                      <th class="py-3 px-3">Контакты & Profile</th>
                      <th class="py-3 px-3 text-center">Порядок</th>
                      <th class="py-3 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody class="divide-y divide-white/[0.04]">
                    ${people.map(p => {
                      const avatarHtml = (p.avatar_url && p.avatar_url.trim())
                        ? `<img src="${escapeHtml(p.avatar_url)}" alt="${escapeHtml(p.name)}" class="w-9 h-9 rounded-xl object-cover border border-white/10 flex-shrink-0" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-9 h-9 rounded-xl bg-brand-blue/20 border border-brand-blue/40 flex items-center justify-center font-bold text-xs text-brand-blue flex-shrink-0\\'>${escapeHtml((p.name || 'U').substring(0, 2).toUpperCase())}</div>';">`
                        : `<div class="w-9 h-9 rounded-xl bg-brand-blue/20 border border-brand-blue/40 flex items-center justify-center font-bold text-xs text-brand-blue flex-shrink-0">${escapeHtml((p.name || 'U').substring(0, 2).toUpperCase())}</div>`;

                      return `
                        <tr>
                          <td class="py-3 px-3">
                            <div class="flex items-center gap-3">
                              ${avatarHtml}
                              <div>
                                <div class="font-bold text-white flex items-center gap-1.5 font-sans">
                                  <span>${escapeHtml(p.name)}</span>
                                  <svg class="w-3.5 h-3.5 text-sky-400 flex-shrink-0" viewBox="0 0 24 24" fill="none" title="Верифицирован">
                                    <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
                                    <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
                                  </svg>
                                </div>
                                <div class="text-[10px] text-secondary font-mono">${escapeHtml(p.id)}</div>
                              </div>
                            </div>
                          </td>
                          <td class="py-3 px-3">
                            <span class="inline-block px-2.5 py-1 rounded-lg bg-brand-blue/15 border border-brand-blue/30 text-brand-blue text-[11px] font-sans font-semibold">
                              ${escapeHtml(p.role)}
                            </span>
                          </td>
                          <td class="py-3 px-3 max-w-xs">
                            <div class="text-xs text-white/80 font-sans line-clamp-2 leading-relaxed" title="${escapeHtml(p.short_description)}">
                              ${escapeHtml(p.short_description)}
                            </div>
                          </td>
                          <td class="py-3 px-3">
                            <div class="flex flex-col gap-1 text-[11px]">
                              ${p.profile_url ? `
                                <a href="${escapeHtml(p.profile_url.startsWith('http') ? p.profile_url : 'https://' + p.profile_url)}" target="_blank" rel="noopener noreferrer" class="text-brand-blue hover:underline inline-flex items-center gap-1 font-mono">
                                  <span><i class="bi bi-globe"></i></span>
                                  <span class="truncate max-w-[130px]">${escapeHtml(p.profile_url.replace(/^https?:\/\//, ''))}</span>
                                </a>
                              ` : ''}
                              ${p.telegram_url ? `
                                <a href="${escapeHtml(p.telegram_url.startsWith('http') ? p.telegram_url : 'https://t.me/' + p.telegram_url.replace(/^@/, ''))}" target="_blank" rel="noopener noreferrer" class="text-sky-400 hover:text-sky-300 font-mono inline-flex items-center gap-1">
                                  <span><i class="bi bi-telegram"></i></span>
                                  <span>${escapeHtml(p.telegram_url)}</span>
                                </a>
                              ` : ''}
                              ${!p.profile_url && !p.telegram_url ? `<span class="text-secondary">—</span>` : ''}
                            </div>
                          </td>
                          <td class="py-3 px-3 text-center text-secondary">${p.order_num || 0}</td>
                          <td class="py-3 px-3 text-right whitespace-nowrap">
                            <button type="button" class="btn-edit-person px-2.5 py-1 rounded-lg border border-white/15 hover:border-brand-blue/50 hover:bg-brand-blue/10 text-white text-xs font-sans transition-colors cursor-pointer mr-1.5" data-person='${escapeHtml(JSON.stringify(p))}'>
                              Edit
                            </button>
                            <button type="button" class="btn-delete-person px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-sans transition-colors cursor-pointer" data-id="${escapeHtml(p.id)}" data-name="${escapeHtml(p.name)}">
                              Delete
                            </button>
                          </td>
                        </tr>
                      `;
                    }).join('')}
                  </tbody>
                </table>
              </div>
            `}
          </div>
        </div>
      `;

      const btnAdd = container.querySelector('#btn-admin-add-person');
      if (btnAdd) {
        btnAdd.addEventListener('click', () => {
          openPersonModal(null, container);
        });
      }

      container.querySelectorAll('.btn-edit-person').forEach(btn => {
        btn.addEventListener('click', () => {
          try {
            const raw = btn.getAttribute('data-person');
            const person = JSON.parse(raw);
            openPersonModal(person, container);
          } catch (err) {
            console.error('Failed to parse person data:', err);
          }
        });
      });

      container.querySelectorAll('.btn-delete-person').forEach(btn => {
        btn.addEventListener('click', () => {
          const id = btn.getAttribute('data-id');
          const name = btn.getAttribute('data-name');
          showConfirmDialog(
            'Удаление персоны',
            `Вы действительно хотите удалить "${name}" из списка важных людей экосистемы? Это действие уберёт человека с главной страницы.`,
            async () => {
              try {
                await apiFetch(`/api/admin/important-people/${id}`, { method: 'DELETE' });
                showToast(`Человек "${name}" удален!`, 'success');
                renderImportantPeopleTab(container);
              } catch (err) {
                showToast('Error удаления: ' + err.message, 'error');
              }
            }
          );
        });
      });

    } catch (err) {
      console.error('Failed to load important people tab:', err);
      container.innerHTML = `
        <div class="p-6 rounded-2xl bg-accent-crimson/10 border border-accent-crimson/30 text-accent-crimson text-xs">
          Error загрузки списка людей: ${err.message}
        </div>
      `;
    }
  }

  function openPersonModal(person = null, container = null) {
    const modal = document.getElementById('modal-add-important-person');
    if (!modal) return;

    const form = document.getElementById('form-add-important-person');
    if (form) form.reset();

    const titleEl = document.getElementById('modal-person-title');
    const subtitleEl = document.getElementById('modal-person-subtitle');
    const btnSaveText = document.getElementById('btn-save-person-text');

    const inputId = document.getElementById('person-input-id');
    const inputName = document.getElementById('person-input-name');
    const inputRole = document.getElementById('person-input-role');
    const inputDesc = document.getElementById('person-input-description');
    const inputAvatar = document.getElementById('person-input-avatar');
    const inputProfileUrl = document.getElementById('person-input-profile-url');
    const inputTelegram = document.getElementById('person-input-telegram');
    const inputOrder = document.getElementById('person-input-order');

    if (person) {
      if (titleEl) titleEl.textContent = 'Редактирование важного человека';
      if (subtitleEl) subtitleEl.textContent = 'Изменение данных участника на главной странице сайта';
      if (btnSaveText) btnSaveText.textContent = 'Save Changes';

      if (inputId) inputId.value = person.id || '';
      if (inputName) inputName.value = person.name || '';
      if (inputRole) inputRole.value = person.role || '';
      if (inputDesc) inputDesc.value = person.short_description || '';
      if (inputAvatar) inputAvatar.value = person.avatar_url || '';
      if (inputProfileUrl) inputProfileUrl.value = person.profile_url || '';
      if (inputTelegram) inputTelegram.value = person.telegram_url || '';
      if (inputOrder) inputOrder.value = person.order_num !== undefined ? person.order_num : 0;
    } else {
      if (titleEl) titleEl.textContent = 'Добавление важного человека';
      if (subtitleEl) subtitleEl.textContent = 'Человек появится на главной странице в блоке «Важные люди» под разделом FAQ';
      if (btnSaveText) btnSaveText.textContent = 'Save & Publish';

      if (inputId) inputId.value = '';
      if (inputOrder) inputOrder.value = 0;
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';

    const btnClose = document.getElementById('btn-close-add-person');
    if (btnClose) {
      btnClose.onclick = () => {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      };
    }

    if (form) {
      form.onsubmit = async (e) => {
        e.preventDefault();
        const saveBtn = document.getElementById('btn-save-person');
        const origText = saveBtn ? saveBtn.innerHTML : '';
        if (saveBtn) {
          saveBtn.disabled = true;
          saveBtn.innerHTML = '<span class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></span> <span>Saving...</span>';
        }

        try {
          const editId = inputId ? inputId.value.trim() : '';
          const name = inputName.value.trim();
          const role = inputRole.value.trim();
          const short_description = inputDesc.value.trim();
          const avatar_url = inputAvatar ? inputAvatar.value.trim() : '';
          const profile_url = inputProfileUrl ? inputProfileUrl.value.trim() : '';
          const telegram_url = inputTelegram ? inputTelegram.value.trim() : '';
          const order_num = inputOrder ? (parseInt(inputOrder.value, 10) || 0) : 0;

          if (!name || !role || !short_description) {
            throw new Error('Имя, роль и краткое описание обязательны для заполнения');
          }

          const payload = {
            name,
            role,
            short_description,
            avatar_url,
            profile_url,
            telegram_url,
            order_num
          };

          if (editId) {
            await apiFetch(`/api/admin/important-people/${editId}`, {
              method: 'PUT',
              body: JSON.stringify(payload)
            });
            showToast(`Персона «${name}» успешно обновлена!`, 'success');
          } else {
            await apiFetch('/api/admin/important-people', {
              method: 'POST',
              body: JSON.stringify(payload)
            });
            showToast(`Человек «${name}» успешно добавлен в важные люди!`, 'success');
          }

          modal.classList.add('hidden');
          modal.style.display = 'none';

          if (container) {
            renderImportantPeopleTab(container);
          } else {
            const adminTabContent = document.getElementById('admin-tab-content');
            if (adminTabContent && activeAdminTab === 'people') {
              renderImportantPeopleTab(adminTabContent);
            }
          }

        } catch (err) {
          showToast('Save error: ' + err.message, 'error');
        } finally {
          if (saveBtn) {
            saveBtn.disabled = false;
            saveBtn.innerHTML = origText;
          }
        }
      };
    }
  }


// ==========================================
// UNOAUTH FEATURES: THEME BUILDER & RESELLERS
// ==========================================

function hexWithAlpha(hex, alpha) {
  if (!hex || typeof hex !== 'string') return 'rgba(16, 185, 129, 0.2)';
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(c => c + c).join('');
  }
  if (clean.length !== 6) return 'rgba(16, 185, 129, 0.2)';
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const THEME_PRESETS = {
  emerald: { preset: 'Plant-Dark', accent: '#46d66e', bg: '#0a0a0a', card: '#121613', stroke: '#222a24', submitBg: '#166534', text: '#eef2ee' },
  crimson: { preset: 'Carmim', accent: '#ff5a64', bg: '#0a0a0a', card: '#161011', stroke: '#321a1d', submitBg: '#8b111b', text: '#f5e6e8' },
  violet: { preset: 'Violet', accent: '#a855f7', bg: '#0a0a0a', card: '#131018', stroke: '#2a1d3a', submitBg: '#3a2070', text: '#f3e8ff' },
  cyan: { preset: 'Midnight', accent: '#3b82f6', bg: '#0a0a0a', card: '#10141a', stroke: '#1e293b', submitBg: '#345cc4', text: '#e2e8f0' },
  amethyst: { preset: 'Amethyst', accent: '#d946ef', bg: '#0a0a0a', card: '#18101a', stroke: '#3b1a40', submitBg: '#ebc7f6', text: '#fae8ff' },
  amber: { preset: 'Amber', accent: '#f59e0b', bg: '#0a0a0a', card: '#181410', stroke: '#3b2c18', submitBg: '#6e3206', text: '#fef3c7' },
  indigo: { preset: 'Indigo', accent: '#6366f1', bg: '#0a0a0a', card: '#101118', stroke: '#20233b', submitBg: '#5440d2', text: '#e0e7ff' },
  monochrome: { preset: 'Dark', accent: '#ffffff', bg: '#0a0a0a', card: '#141414', stroke: '#262626', submitBg: '#424242', text: '#ffffff' },
  light: { preset: 'Light', accent: '#000000', bg: '#ffffff', card: '#f5f5f5', stroke: '#e0e0e0', submitBg: '#141414', text: '#000000' }
};

async function initAppThemeQuickEditor(appId) {
  const container = document.getElementById('app-theme-quick-editor');
  if (!container) return;

  try {
    const res = await apiFetch(`/api/v1/roblox/theme/${appId}`);
    const theme = (res && res.theme) || { ...THEME_PRESETS.emerald, title: 'Ophyn Loader', logoUrl: '' };

    container.innerHTML = `
      <div class="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
        <div class="space-y-4">
          <div class="flex items-center justify-between">
            <span class="text-xs font-bold text-white uppercase tracking-wider">Палитра цветов приложения</span>
            <span class="text-[11px] text-purple-400 font-mono">Ophyn UI Cloud Theme</span>
          </div>

          <div class="grid grid-cols-3 gap-2">
            ${Object.keys(THEME_PRESETS).map(pKey => `
              <button type="button" class="btn-quick-theme-preset px-2.5 py-1.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer" data-preset="${pKey}" style="border-color: ${THEME_PRESETS[pKey].accent}40; background: ${THEME_PRESETS[pKey].accent}15; color: ${THEME_PRESETS[pKey].accent};">
                <span class="w-2 h-2 rounded-full" style="background: ${THEME_PRESETS[pKey].accent};"></span>
                <span class="capitalize text-[11px]">${pKey}</span>
              </button>
            `).join('')}
          </div>

          <div class="grid grid-cols-2 gap-3 pt-2">
            <div>
              <label class="block text-[11px] text-secondary mb-1">Акцент (Accent)</label>
              <div class="flex items-center gap-2 bg-white/[0.04] border border-white/10 rounded-xl px-2.5 py-1.5">
                <input type="color" id="quick-theme-accent" value="${theme.accent || '#10b981'}" class="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0">
                <input type="text" id="quick-hex-accent" value="${theme.accent || '#10b981'}" class="w-full bg-transparent text-xs font-mono text-white focus:outline-none uppercase">
              </div>
            </div>
            <div>
              <label class="block text-[11px] text-secondary mb-1">Фон карточки (Card)</label>
              <div class="flex items-center gap-2 bg-white/[0.04] border border-white/10 rounded-xl px-2.5 py-1.5">
                <input type="color" id="quick-theme-card" value="${theme.card || '#121613'}" class="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0">
                <input type="text" id="quick-hex-card" value="${theme.card || '#121613'}" class="w-full bg-transparent text-xs font-mono text-white focus:outline-none uppercase">
              </div>
            </div>
          </div>

          <div>
            <label class="block text-[11px] text-secondary mb-1">Заголовок окна (Title)</label>
            <input type="text" id="quick-theme-title" value="${escapeHtml(theme.title || 'Ophyn Loader')}" placeholder="Ophyn Loader" class="w-full px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white focus:outline-none focus:border-purple-400">
          </div>

          <button type="button" id="btn-save-quick-theme" class="btn-apple-glow w-full py-2.5 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer mt-2">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></svg>
            <span>Save тему для игры</span>
          </button>
        </div>

        <!-- Compact Preview -->
        <div class="p-4 rounded-2xl bg-black/50 border border-white/10 flex flex-col items-center justify-center min-h-[220px]">
          <div id="quick-preview-box" class="w-full max-w-[280px] p-4 rounded-xl border transition-all duration-300 relative shadow-xl" style="background-color: ${theme.card || '#121613'}; border-color: ${theme.stroke || '#1a261c'};">
            <div id="quick-preview-topline" class="absolute top-0 left-0 right-0 h-[2px]" style="background: linear-gradient(90deg, transparent, ${theme.accent || '#10b981'}, transparent);"></div>
            <div class="flex items-center gap-2 mb-3">
              <div id="quick-preview-icon" class="w-5 h-5 rounded flex items-center justify-center text-[10px]" style="background: ${hexWithAlpha(theme.accent || '#10b981', 0.2)}; color: ${theme.accent || '#10b981'};">
                <i class="bi bi-shield-fill"></i>
              </div>
              <div id="quick-preview-title" class="font-bold text-xs text-white">${escapeHtml(theme.title || 'Ophyn Loader')}</div>
            </div>
            <div class="h-6 rounded bg-white/5 border border-white/10 mb-2.5 flex items-center px-2 text-[10px] font-mono text-neutral-400">UNO-••••-••••</div>
            <div id="quick-preview-btn" class="w-full py-1.5 rounded text-center font-bold text-[11px] font-mono shadow text-black" style="background: ${theme.submitBg || theme.accent || '#10b981'};">SUBMIT</div>
          </div>
          <div class="text-[10px] text-secondary mt-3">Изменения синхронизируются мгновенно при запуске скрипта</div>
        </div>
      </div>
    `;

    const accentPicker = document.getElementById('quick-theme-accent');
    const accentHex = document.getElementById('quick-hex-accent');
    const cardPicker = document.getElementById('quick-theme-card');
    const cardHex = document.getElementById('quick-hex-card');
    const titleInput = document.getElementById('quick-theme-title');

    function updateQuickPreview() {
      const acc = accentPicker.value;
      const crd = cardPicker.value;
      const tit = titleInput.value;

      const pBox = document.getElementById('quick-preview-box');
      const pTop = document.getElementById('quick-preview-topline');
      const pIco = document.getElementById('quick-preview-icon');
      const pTit = document.getElementById('quick-preview-title');
      const pBtn = document.getElementById('quick-preview-btn');

      if (pBox) pBox.style.backgroundColor = crd;
      if (pTop) pTop.style.background = `linear-gradient(90deg, transparent, ${acc}, transparent)`;
      if (pIco) {
        pIco.style.background = hexWithAlpha(acc, 0.2);
        pIco.style.color = acc;
      }
      if (pTit) pTit.textContent = tit || 'Ophyn Loader';
      if (pBtn) pBtn.style.backgroundColor = acc;
    }

    accentPicker?.addEventListener('input', () => { accentHex.value = accentPicker.value; updateQuickPreview(); });
    accentHex?.addEventListener('input', () => { if (/^#[0-9A-Fa-f]{6}$/.test(accentHex.value)) { accentPicker.value = accentHex.value; updateQuickPreview(); } });
    cardPicker?.addEventListener('input', () => { cardHex.value = cardPicker.value; updateQuickPreview(); });
    cardHex?.addEventListener('input', () => { if (/^#[0-9A-Fa-f]{6}$/.test(cardHex.value)) { cardPicker.value = cardHex.value; updateQuickPreview(); } });
    titleInput?.addEventListener('input', updateQuickPreview);

    container.querySelectorAll('.btn-quick-theme-preset').forEach(btn => {
      btn.addEventListener('click', () => {
        const pKey = btn.getAttribute('data-preset');
        const p = THEME_PRESETS[pKey];
        if (p) {
          accentPicker.value = p.accent;
          accentHex.value = p.accent;
          cardPicker.value = p.card;
          cardHex.value = p.card;
          updateQuickPreview();
        }
      });
    });

    document.getElementById('btn-save-quick-theme')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-save-quick-theme');
      setButtonLoading(btn, true, 'Saving...');
      try {
        const updatedTheme = {
          ...theme,
          accent: accentPicker.value,
          card: cardPicker.value,
          stroke: hexWithAlpha(accentPicker.value, 0.25),
          submitBg: accentPicker.value,
          title: titleInput.value.trim() || 'Ophyn Loader'
        };
        await apiFetch(`/api/v1/roblox/theme/${appId}`, {
          method: 'PUT',
          body: JSON.stringify({ theme: updatedTheme })
        });
        showToast('Тема оформления приложения успешно сохранена!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setButtonLoading(btn, false);
      }
    });

  } catch (err) {
    container.innerHTML = `<div class="text-xs text-rose-400">Error загрузки темы: ${escapeHtml(err.message)}</div>`;
  }
}

async function initAppMonetizationEditor(appId) {
  try {
    const res = await apiFetch(`/api/v1/apps/${appId}/getkey-config`);
    const cfg = (res && res.config) || { enabled: false, provider: 'lootlabs', target_url: '', duration_hours: 24, plan: 'Free Checkpoint' };

    const toggle = document.getElementById('monetize-toggle-enabled');
    const provSelect = document.getElementById('monetize-provider-select');
    const urlInput = document.getElementById('monetize-target-url');
    const durInput = document.getElementById('monetize-duration-hours');
    const planInput = document.getElementById('monetize-plan-name');
    const portalUrlDisp = document.getElementById('monetize-portal-url-display');

    if (toggle) toggle.checked = Boolean(cfg.enabled);
    if (provSelect) provSelect.value = cfg.provider || 'lootlabs';
    if (urlInput) urlInput.value = cfg.target_url || '';
    if (durInput) durInput.value = cfg.duration_hours || 24;
    if (planInput) planInput.value = cfg.plan || 'Free Checkpoint';

    const portalUrl = `${window.location.origin}/portal/getkey?app=${appId}`;
    if (portalUrlDisp) portalUrlDisp.textContent = portalUrl;

    document.getElementById('btn-copy-portal-url')?.addEventListener('click', () => {
      navigator.clipboard.writeText(portalUrl);
      showToast('Ссылка на портал Get Key скопирована!', 'success');
    });

    document.getElementById('btn-open-portal-url')?.addEventListener('click', () => {
      window.open(portalUrl, '_blank', 'noopener,noreferrer');
    });

    document.getElementById('btn-save-monetization-config')?.addEventListener('click', async () => {
      const btn = document.getElementById('btn-save-monetization-config');
      setButtonLoading(btn, true, 'Saving...');
      try {
        const newCfg = {
          enabled: Boolean(toggle?.checked),
          provider: provSelect?.value || 'lootlabs',
          target_url: urlInput?.value.trim() || '',
          duration_hours: parseInt(durInput?.value || '24', 10),
          plan: planInput?.value.trim() || 'Free Checkpoint'
        };
        await apiFetch(`/api/v1/apps/${appId}/getkey-config`, {
          method: 'PUT',
          body: JSON.stringify({ config: newCfg })
        });
        showToast('Settings монетизации Get Key успешно сохранены!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        setButtonLoading(btn, false);
      }
    });

  } catch (err) {
    console.error('Failed to init monetization editor:', err);
  }
}

async function loadThemeBuilderView(preselectedAppId = null) {
  const appSelect = document.getElementById('theme-builder-app-select');
  if (!appSelect) return;

  try {
    const appsRes = await apiFetch('/api/applications');
    const apps = Array.isArray(appsRes) ? appsRes : (appsRes?.data || []);
    appSelect.innerHTML = (apps && apps.length > 0)
      ? apps.map(a => `<option value="${a.id}" ${preselectedAppId === a.id ? 'selected' : ''}>${escapeHtml(a.name)} (${escapeHtml(a.slug)})</option>`).join('')
      : '<option value="">Нет активных приложений</option>';

    if (!apps || apps.length === 0) return;

    let currentAppId = preselectedAppId || appSelect.value || apps[0].id;
    appSelect.value = currentAppId;

    const guideAppIdEl = document.getElementById('theme-guide-app-id');
    if (guideAppIdEl) guideAppIdEl.textContent = currentAppId;

    const accentPicker = document.getElementById('theme-color-accent');
    const accentHex = document.getElementById('theme-hex-accent');
    const bgPicker = document.getElementById('theme-color-bg');
    const bgHex = document.getElementById('theme-hex-bg');
    const cardPicker = document.getElementById('theme-color-card');
    const cardHex = document.getElementById('theme-hex-card');
    const strokePicker = document.getElementById('theme-color-stroke');
    const strokeHex = document.getElementById('theme-hex-stroke');
    const submitPicker = document.getElementById('theme-color-submit');
    const submitHex = document.getElementById('theme-hex-submit');
    const textPicker = document.getElementById('theme-color-text');
    const textHex = document.getElementById('theme-hex-text');
    const titleInput = document.getElementById('theme-input-title');
    const logoInput = document.getElementById('theme-input-logo');

    let currentPresetName = 'Plant-Dark';

    function setColorsFromTheme(theme) {
      if (!theme) return;
      if (theme.accent && accentPicker && accentHex) { accentPicker.value = theme.accent; accentHex.value = theme.accent.toUpperCase(); }
      if (theme.bg && bgPicker && bgHex) { bgPicker.value = theme.bg; bgHex.value = theme.bg.toUpperCase(); }
      if (theme.card && cardPicker && cardHex) { cardPicker.value = theme.card; cardHex.value = theme.card.toUpperCase(); }
      if (theme.stroke && strokePicker && strokeHex) { strokePicker.value = theme.stroke; strokeHex.value = theme.stroke.toUpperCase(); }
      if (theme.submitBg && submitPicker && submitHex) { submitPicker.value = theme.submitBg; submitHex.value = theme.submitBg.toUpperCase(); }
      if (theme.text && textPicker && textHex) { textPicker.value = theme.text; textHex.value = theme.text.toUpperCase(); }
      if (theme.title && titleInput) titleInput.value = theme.title;
      if (theme.logoUrl !== undefined && logoInput) logoInput.value = theme.logoUrl;
      if (theme.preset) currentPresetName = theme.preset;
    }

    async function loadThemeForApp(appId) {
      try {
        const res = await apiFetch(`/api/v1/roblox/theme/${appId}`);
        const theme = (res && res.theme) || { ...THEME_PRESETS.emerald, title: 'Ophyn Loader', logoUrl: '' };
        setColorsFromTheme(theme);
        if (guideAppIdEl) guideAppIdEl.textContent = appId;
      } catch (err) {
        console.error('Failed to load theme:', err);
      }
    }

    appSelect.onchange = () => {
      loadThemeForApp(appSelect.value);
    };

    function bindColorInput(picker, hexInput) {
      if (!picker || !hexInput) return;
      const onPick = () => {
        hexInput.value = picker.value.toUpperCase();
      };
      picker.oninput = onPick;
      picker.onchange = onPick;

      const onHex = () => {
        let val = hexInput.value.trim();
        if (!val.startsWith('#') && val.length > 0) val = '#' + val;
        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
          picker.value = val;
        }
      };
      hexInput.oninput = onHex;
      hexInput.onchange = onHex;
    }

    bindColorInput(accentPicker, accentHex);
    bindColorInput(bgPicker, bgHex);
    bindColorInput(cardPicker, cardHex);
    bindColorInput(strokePicker, strokeHex);
    bindColorInput(submitPicker, submitHex);
    bindColorInput(textPicker, textHex);

    document.querySelectorAll('.btn-theme-preset').forEach(btn => {
      btn.onclick = () => {
        const pKey = btn.getAttribute('data-preset');
        const p = THEME_PRESETS[pKey];
        if (p) {
          currentPresetName = p.preset || 'Plant-Dark';
          setColorsFromTheme(p);
          showToast(`Выбрана палитра ${p.preset || pKey}`, 'info');
        }
      };
    });

    const resetBtn = document.getElementById('btn-theme-reset');
    if (resetBtn) {
      resetBtn.onclick = () => {
        currentPresetName = 'Plant-Dark';
        setColorsFromTheme(THEME_PRESETS.emerald);
        if (titleInput) titleInput.value = 'Ophyn Loader';
        if (logoInput) logoInput.value = '';
        showToast('Палитра сброшена по умолчанию (Plant-Dark)', 'info');
      };
    }

    async function handleSaveTheme() {
      const targetApp = appSelect.value;
      if (!targetApp) {
        showToast('Select Application', 'error');
        return;
      }
      const saveButtons = [
        document.getElementById('btn-save-theme-builder'),
        document.getElementById('btn-save-theme-builder-bottom')
      ].filter(Boolean);

      saveButtons.forEach(b => setButtonLoading(b, true, 'Saving...'));

      try {
        const themePayload = {
          preset: currentPresetName,
          accent: accentPicker?.value || '#10b981',
          bg: bgPicker?.value || '#0a0a0a',
          card: cardPicker?.value || '#121613',
          stroke: strokePicker?.value || '#1a261c',
          submitBg: submitPicker?.value || '#10b981',
          text: textPicker?.value || '#ffffff',
          title: titleInput?.value.trim() || 'Ophyn Loader',
          logoUrl: logoInput?.value.trim() || ''
        };
        await apiFetch(`/api/v1/roblox/theme/${targetApp}`, {
          method: 'PUT',
          body: JSON.stringify({ theme: themePayload })
        });
        showToast('Цвета и тема Ophyn UI успешно сохранены для игры!', 'success');
      } catch (err) {
        showToast(err.message, 'error');
      } finally {
        saveButtons.forEach(b => setButtonLoading(b, false));
      }
    }

    const btnSave1 = document.getElementById('btn-save-theme-builder');
    if (btnSave1) btnSave1.onclick = handleSaveTheme;
    const btnSave2 = document.getElementById('btn-save-theme-builder-bottom');
    if (btnSave2) btnSave2.onclick = handleSaveTheme;

    const btnCopy = document.getElementById('btn-copy-lua-theme');
    if (btnCopy) {
      btnCopy.onclick = () => {
        const luaSnippet = `-- UnoAuth & Ophyn UI Theme Configuration
local auth = UnoAuth.new("${appSelect.value}")

-- 1. Облачная тема (применится автоматически):
auth:ShowKeySystem()

-- 2. Или явно с пользовательскими цветами:
auth:ShowKeySystem({
    Theme = "${currentPresetName}",
    ThemeConfig = {
        Accent = "${accentPicker?.value || '#10b981'}",
        Background = "${bgPicker?.value || '#0a0a0a'}",
        Card = "${cardPicker?.value || '#121613'}",
        Stroke = "${strokePicker?.value || '#1a261c'}",
        Submit = "${submitPicker?.value || '#10b981'}",
        Text = "${textPicker?.value || '#ffffff'}",
        Title = "${(titleInput?.value || 'Ophyn Loader').trim()}"
    }
})`;
        navigator.clipboard.writeText(luaSnippet);
        showToast('Luau код настройки темы скопирован в буфер!', 'success');
      };
    }

    await loadThemeForApp(currentAppId);

  } catch (err) {
    console.error('Theme builder init error:', err);
  }
}

async function loadResellersView() {
  try {
    const data = await apiFetch('/api/v1/reseller/dashboard');
    const { stats, licenses, apps } = data || {};

    const remEl = document.getElementById('reseller-stat-quota-rem');
    const prgEl = document.getElementById('reseller-stat-progress');
    const issEl = document.getElementById('reseller-stat-issued');
    const appEl = document.getElementById('reseller-stat-apps');

    const totalQ = stats ? stats.totalQuota : 0;
    const totalIss = stats ? stats.totalIssued : 0;
    const remQ = stats ? stats.remainingQuota : 0;

    if (remEl) remEl.textContent = `${remQ} / ${totalQ}`;
    if (prgEl) {
      const pct = totalQ > 0 ? Math.min(100, Math.round((totalIss / totalQ) * 100)) : 0;
      prgEl.style.width = `${pct}%`;
    }
    if (issEl) issEl.textContent = totalIss;
    if (appEl) appEl.textContent = (apps && apps.length) || 0;

    // Populate keys table
    const tbody = document.getElementById('reseller-keys-table-body');
    if (tbody) {
      if (!licenses || licenses.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="7" class="py-8 text-center text-secondary">
              <i class="bi bi-key text-2xl text-secondary/40 block mb-2"></i>
              <div>Вы еще не сгенерировали ни одного ключа</div>
              <button id="btn-reseller-empty-gen" class="btn-apple-glow px-3 py-1.5 rounded-xl text-xs font-semibold mt-3 cursor-pointer">
                + Generate первый ключ
              </button>
            </td>
          </tr>
        `;
        document.getElementById('btn-reseller-empty-gen')?.addEventListener('click', () => {
          openResellerGenModal(apps);
        });
      } else {
        tbody.innerHTML = licenses.map(lic => {
          const isBound = Boolean(lic.bound_hwid || lic.device_count > 0);
          return `
            <tr>
              <td class="py-3 px-3">
                <div class="flex items-center gap-2">
                  <span class="font-bold text-white select-all">${escapeHtml(lic.key)}</span>
                  <button class="text-secondary hover:text-white p-1 rounded hover:bg-white/10 cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(lic.key)}'); showToast('Ключ скопирован!', 'success')" title="Copy"><i class="bi bi-clipboard"></i></button>
                </div>
                <div class="text-[10px] text-secondary font-mono">${escapeHtml(lic.customer_name || 'Клиент')}</div>
              </td>
              <td class="py-3 px-3 text-white font-sans">${escapeHtml(lic.app_name || lic.app_id)}</td>
              <td class="py-3 px-3"><span class="badge-status badge-active text-[10px]">${escapeHtml(lic.plan)}</span></td>
              <td class="py-3 px-3">
                <span class="px-2 py-0.5 rounded text-[10px] font-mono ${isBound ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/20' : 'bg-amber-500/10 text-amber-300 border border-amber-500/20'}">
                  ${isBound ? 'Bound HWID' : 'Unbound'}
                </span>
              </td>
              <td class="py-3 px-3 text-secondary">${new Date(lic.created_at).toLocaleDateString()}</td>
              <td class="py-3 px-3 text-secondary">${lic.expires_at ? new Date(lic.expires_at).toLocaleDateString() : 'Never'}</td>
              <td class="py-3 px-3 text-right">
                <div class="flex items-center justify-end gap-1.5">
                  <button class="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 text-white text-[11px] font-sans cursor-pointer" onclick="navigator.clipboard.writeText('${escapeHtml(lic.key)}'); showToast('Ключ скопирован!', 'success')">Copy</button>
                  ${lic.can_reset_hwid !== 0 && isBound ? `
                    <button class="btn-reseller-reset-hwid px-2.5 py-1 rounded-lg border border-amber-500/30 hover:bg-amber-500/15 text-amber-300 text-[11px] font-sans cursor-pointer" data-id="${lic.id}" data-key="${escapeHtml(lic.key)}">
                      Reset HWID
                    </button>
                  ` : ''}
                </div>
              </td>
            </tr>
          `;
        }).join('');

        tbody.querySelectorAll('.btn-reseller-reset-hwid').forEach(btn => {
          btn.addEventListener('click', () => {
            const licId = btn.getAttribute('data-id');
            const licKey = btn.getAttribute('data-key');
            showConfirmDialog(
              `Reset HWID для ключа ${licKey}?`,
              'Клиент сможет активировать лицензию на новом устройстве при следующем запуске.',
              async () => {
                try {
                  await apiFetch(`/api/licenses/${licId}/reset-hwid`, { method: 'POST' });
                  showToast('HWID reset successfully!', 'success');
                  loadResellersView();
                } catch (err) {
                  showToast(err.message, 'error');
                }
              }
            );
          });
        });
      }
    }

    // Subtabs toggle
    const tabKeys = document.getElementById('tab-reseller-keys');
    const tabAdmin = document.getElementById('tab-reseller-admin');
    const contentKeys = document.getElementById('reseller-tab-keys-content');
    const contentAdmin = document.getElementById('reseller-tab-manage-content');

    tabKeys?.addEventListener('click', () => {
      tabKeys.classList.add('active');
      tabAdmin?.classList.remove('active');
      contentKeys?.classList.remove('hidden');
      contentAdmin?.classList.add('hidden');
    });

    tabAdmin?.addEventListener('click', () => {
      tabAdmin.classList.add('active');
      tabKeys?.classList.remove('active');
      contentAdmin?.classList.remove('hidden');
      contentKeys?.classList.add('hidden');
      loadAppPartnersManage();
    });

    // Wire up Reseller Gen Modal button
    document.getElementById('btn-open-reseller-gen-modal')?.addEventListener('click', () => {
      openResellerGenModal(apps);
    });

    // Wire up Add Partner button
    document.getElementById('btn-open-add-reseller-modal')?.addEventListener('click', () => {
      openAssignResellerModal(null);
    });

  } catch (err) {
    console.error('Failed to load resellers view:', err);
  }
}

async function loadAppPartnersManage() {
  const tbody = document.getElementById('reseller-manage-table-body');
  if (!tbody) return;

  try {
    const appsRes = await apiFetch('/api/applications');
    const apps = Array.isArray(appsRes) ? appsRes : (appsRes?.data || []);
    if (!apps || apps.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-secondary">У вас нет приложений для назначения партнеров</td></tr>`;
      return;
    }

    const allPartners = [];
    for (const a of apps) {
      try {
        const res = await apiFetch(`/api/v1/apps/${a.id}/resellers`);
        const partners = Array.isArray(res) ? res : (res?.resellers || res?.data || []);
        if (partners && partners.length > 0) {
          partners.forEach(p => allPartners.push({ ...p, app_name: a.name, app_slug: a.slug }));
        }
      } catch (e) {
        // ignore
      }
    }

    if (allPartners.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="py-8 text-center text-secondary">
            <i class="bi bi-people text-2xl text-secondary/40 block mb-2"></i>
            <div>Партнеры пока не назначены ни для одного из ваших приложений</div>
          </td>
        </tr>
      `;
      return;
    }

    tbody.innerHTML = allPartners.map(p => `
      <tr>
        <td class="py-3 px-3">
          <div class="font-bold text-white">${escapeHtml(p.user_name || p.username || 'Reseller')}</div>
          <div class="text-[10px] text-secondary font-mono">${escapeHtml(p.username || p.user_id)}</div>
        </td>
        <td class="py-3 px-3 text-white font-sans">${escapeHtml(p.app_name)}</td>
        <td class="py-3 px-3 font-mono">
          <span class="text-emerald-400 font-bold">${p.keys_issued || 0}</span> <span class="text-secondary">/ ${p.key_quota || 50}</span>
        </td>
        <td class="py-3 px-3 text-secondary text-[11px]">${escapeHtml(p.allowed_plans || 'All')}</td>
        <td class="py-3 px-3">
          <span class="badge-status ${p.can_reset_hwid !== 0 ? 'badge-active' : 'badge-revoked'} text-[10px]">
            ${p.can_reset_hwid !== 0 ? 'Allowed' : 'Denied'}
          </span>
        </td>
        <td class="py-3 px-3 text-white/80">${escapeHtml(p.notes || '—')}</td>
        <td class="py-3 px-3 text-right">
          <button class="btn-revoke-partner px-2.5 py-1 rounded-lg border border-accent-crimson/30 hover:bg-accent-crimson/15 text-accent-crimson text-xs font-sans cursor-pointer" data-id="${p.id}" data-name="${escapeHtml(p.user_name || p.username)}">
            Revoke
          </button>
        </td>
      </tr>
    `).join('');

    tbody.querySelectorAll('.btn-revoke-partner').forEach(btn => {
      btn.addEventListener('click', () => {
        const pId = btn.getAttribute('data-id');
        const pName = btn.getAttribute('data-name');
        showConfirmDialog(
          `Revoke права реселлера у ${pName}?`,
          'Партнер потеряет право выпускать ключи для данного приложения.',
          async () => {
            try {
              await apiFetch(`/api/v1/resellers/${pId}`, { method: 'DELETE' });
              showToast(`Права реселлера у ${pName} отозваны`, 'success');
              loadAppPartnersManage();
            } catch (err) {
              showToast(err.message, 'error');
            }
          }
        );
      });
    });

  } catch (err) {
    tbody.innerHTML = `<tr><td colspan="7" class="py-6 text-center text-rose-400">Error загрузки партнеров: ${escapeHtml(err.message)}</td></tr>`;
  }
}

function openResellerGenModal(authorizedApps) {
  const modal = document.getElementById('modal-reseller-generate');
  const selApp = document.getElementById('reseller-gen-app');
  if (!modal || !selApp) return;

  if (!authorizedApps || authorizedApps.length === 0) {
    showToast('У вас нет авторизованных приложений с квотой для генерации ключей', 'warning');
    return;
  }

  selApp.innerHTML = authorizedApps.map(a => `
    <option value="${a.id}" data-plans="${escapeHtml(a.allowed_plans || 'Default, VIP, Monthly')}">
      ${escapeHtml(a.name)} (Осталось квоты: ${a.remaining_quota !== undefined ? a.remaining_quota : '—'})
    </option>
  `).join('');

  function updateAllowedPlans() {
    const selOpt = selApp.options[selApp.selectedIndex];
    const plansStr = selOpt ? selOpt.getAttribute('data-plans') : 'Default';
    const plans = (plansStr || 'Default').split(',').map(p => p.trim()).filter(Boolean);
    const planSel = document.getElementById('reseller-gen-plan');
    if (planSel) {
      planSel.innerHTML = plans.map(p => `<option value="${escapeHtml(p)}">${escapeHtml(p)}</option>`).join('');
    }
  }

  selApp.onchange = updateAllowedPlans;
  updateAllowedPlans();

  modal.classList.remove('hidden');
  modal.style.display = 'flex';
}

function openAssignResellerModal(defaultAppId = null) {
  const modal = document.getElementById('modal-assign-reseller');
  const appSelContainer = document.getElementById('assign-reseller-app-select-container');
  const appSel = document.getElementById('assign-reseller-app-id');
  if (!modal) return;

  apiFetch('/api/applications').then(appsRes => {
    const apps = Array.isArray(appsRes) ? appsRes : (appsRes?.data || []);
    if (appSel && apps) {
      appSel.innerHTML = apps.map(a => `<option value="${a.id}" ${defaultAppId === a.id ? 'selected' : ''}>${escapeHtml(a.name)}</option>`).join('');
    }
    if (defaultAppId && appSel) {
      appSel.value = defaultAppId;
      if (appSelContainer) appSelContainer.classList.add('hidden');
    } else if (appSelContainer) {
      appSelContainer.classList.remove('hidden');
    }
  }).catch((err) => {
    console.error('Failed to load applications for reseller modal:', err);
  });

  modal.classList.remove('hidden');
  modal.style.display = 'flex';
}

// Wire up submit for Reseller Key Generation
document.getElementById('form-reseller-generate')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-submit-reseller-gen');
  setButtonLoading(btn, true, 'Generating...');

  try {
    const appId = document.getElementById('reseller-gen-app')?.value;
    const plan = document.getElementById('reseller-gen-plan')?.value;
    const customerName = document.getElementById('reseller-gen-customer')?.value.trim();
    const notes = document.getElementById('reseller-gen-notes')?.value.trim();

    const result = await apiFetch('/api/v1/reseller/generate-key', {
      method: 'POST',
      body: JSON.stringify({ appId, plan, customerName, notes })
    });

    if (result && result.key) {
      navigator.clipboard.writeText(result.key);
      showToast(`Ключ ${result.key} сгенерирован и скопирован в буфер! (Остаток квоты: ${result.remainingQuota})`, 'success');
      const modal = document.getElementById('modal-reseller-generate');
      if (modal) {
        modal.classList.add('hidden');
        modal.style.display = 'none';
      }
      loadResellersView();
    }
  } catch (err) {
    showToast('Error генерации ключа: ' + err.message, 'error');
  } finally {
    setButtonLoading(btn, false);
  }
});

// Wire up submit for Assign Reseller
document.getElementById('form-assign-reseller')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = document.getElementById('btn-submit-assign-reseller');
  setButtonLoading(btn, true, 'Assignedие...');

  try {
    const appId = document.getElementById('assign-reseller-app-id')?.value || state.currentAppData?.application?.id;
    const targetUserId = document.getElementById('assign-reseller-username')?.value.trim();
    const keyQuota = parseInt(document.getElementById('assign-reseller-quota')?.value || '50', 10);
    const allowedPlans = document.getElementById('assign-reseller-plans')?.value.trim() || 'Default, VIP, Monthly';
    const canResetHwid = document.getElementById('assign-reseller-can-reset-hwid')?.checked !== false ? 1 : 0;
    const notes = document.getElementById('assign-reseller-notes')?.value.trim();

    if (!appId) throw new Error('Application не выбрано');

    await apiFetch(`/api/v1/apps/${appId}/resellers`, {
      method: 'POST',
      body: JSON.stringify({
        targetUserId,
        keyQuota,
        allowedPlans,
        canResetHwid,
        notes
      })
    });

    showToast(`Партнер ${targetUserId} успешно назначен с квотой ${keyQuota} ключей!`, 'success');

    const modal = document.getElementById('modal-assign-reseller');
    if (modal) {
      modal.classList.add('hidden');
      modal.style.display = 'none';
    }

    if (state.currentView === 'applications' && state.currentAppData) {
      await loadAppDetail(appId);
    } else if (state.currentView === 'resellers') {
      loadResellersView();
    }

  } catch (err) {
    showToast('Error назначения: ' + err.message, 'error');
  } finally {
    setButtonLoading(btn, false);
  }
});


}
