document.addEventListener('DOMContentLoaded', () => {
  initHeroVideo();
  initPricingVideo();
  initAmbientGlow();
  initBlurText();
  initNavbarScroll();
  initMobileNav();
  initPricingToggle();
  loadDynamicPricing();
  initFaqAccordion();
  initImportantPeople();
  initAuthModal();
  initPaymentModal();
});

const SUPPORT_URL = 'https://t.me/unoauth_support';

function getStoredAuth() {
  const token = localStorage.getItem('unoauth_token') || sessionStorage.getItem('unoauth_token');
  let user = null;
  try {
    const raw = localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user');
    if (raw) user = JSON.parse(raw);
  } catch (_) {}
  return {
    token,
    user,
    hasSession: !!(token && user)
  };
}

function setupSmoothVideo(video) {
  if (!video) return;

  function onReady() {
    video.classList.add('is-ready');
  }

  if (video.readyState >= 2 && !video.paused) {
    onReady();
  } else {
    video.addEventListener('playing', onReady, { once: true });
    video.addEventListener('canplay', onReady, { once: true });
    video.addEventListener('loadeddata', onReady, { once: true });
  }

  setTimeout(onReady, 600);

  let isFadingLoop = false;
  video.addEventListener('timeupdate', () => {
    if (!video.duration || isNaN(video.duration)) return;
    const timeLeft = video.duration - video.currentTime;
    if (timeLeft < 0.45 && !isFadingLoop) {
      isFadingLoop = true;
      video.style.transition = 'opacity 0.4s ease';
      video.style.opacity = '0.2';
    } else if (timeLeft > 0.6 && isFadingLoop) {
      isFadingLoop = false;
      video.style.transition = 'opacity 0.6s ease';
      video.style.opacity = '';
    }
  }, { passive: true });
}

function initHeroVideo() {
  const video = document.getElementById('hero-bg-video');
  if (!video) return;

  if (prefersReducedMotion()) {
    video.pause();
    return;
  }

  setupSmoothVideo(video);

  video.muted = true;
  video.defaultMuted = true;

  const playPromise = video.play();
  if (playPromise !== undefined) {
    playPromise.catch(() => {
      const resumeVideo = () => {
        video.play().catch(() => {});
      };
      window.addEventListener('click', resumeVideo, { once: true, passive: true });
      window.addEventListener('scroll', resumeVideo, { once: true, passive: true });
      window.addEventListener('touchstart', resumeVideo, { once: true, passive: true });
    });
  }
}

function initBlurText() {
  const heroContent = document.querySelector('.hero-content');
  if (!heroContent) return;

  if (prefersReducedMotion()) {
    heroContent.classList.add('is-visible');
    return;
  }

  const trigger = () => {
    heroContent.classList.add('is-visible');
  };

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            trigger();
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.05 }
    );
    observer.observe(heroContent);
  } else {
    trigger();
  }

  // Safety trigger in case hero is immediately in viewport
  setTimeout(trigger, 100);
}

function initPricingVideo() {
  const video = document.getElementById('pricing-bg-video');
  if (!video) return;

  if (prefersReducedMotion()) {
    video.pause();
    return;
  }

  setupSmoothVideo(video);

  video.muted = true;
  video.defaultMuted = true;

  const playPromise = video.play();
  if (playPromise !== undefined) {
    playPromise.catch(() => {
      const resumeVideo = () => {
        video.play().catch(() => {});
      };
      window.addEventListener('click', resumeVideo, { once: true, passive: true });
      window.addEventListener('scroll', resumeVideo, { once: true, passive: true });
      window.addEventListener('touchstart', resumeVideo, { once: true, passive: true });
    });
  }
}

function initNavbarScroll() {
  const header = document.getElementById('main-header');
  const navGlass = header ? header.querySelector('.nav-glass') : document.querySelector('.nav-glass');
  const navBrand = document.getElementById('nav-brand') || (navGlass ? navGlass.querySelector('.nav-brand') : null);
  const mobileDrawer = document.getElementById('mobile-menu-drawer') || document.getElementById('landing-mobile-menu');
  const toggle = document.getElementById('btn-mobile-menu-toggle');
  const iconOpen = document.getElementById('icon-mobile-menu-open');
  const iconClose = document.getElementById('icon-mobile-menu-close');

  if (!navGlass) return;

  let isCompact = false;
  let ticking = false;

  function closeMobileDrawer() {
    if (mobileDrawer && mobileDrawer.classList.contains('drawer-open')) {
      mobileDrawer.classList.remove('drawer-open');
      mobileDrawer.classList.add('drawer-closed');
      iconOpen?.classList.remove('hidden');
      iconClose?.classList.add('hidden');
      toggle?.setAttribute('aria-expanded', 'false');
      toggle?.setAttribute('aria-label', 'Открыть меню');
    }
  }

  function handleScroll() {
    const scrollY = window.pageYOffset || document.documentElement.scrollTop || 0;
    const shouldCompact = scrollY > 45;

    if (shouldCompact !== isCompact) {
      isCompact = shouldCompact;
      if (isCompact) {
        navGlass.classList.add('nav-compact');
        closeMobileDrawer();
      } else {
        navGlass.classList.remove('nav-compact');
      }
    }
    ticking = false;
  }

  window.addEventListener('scroll', () => {
    if (!ticking) {
      window.requestAnimationFrame(handleScroll);
      ticking = true;
    }
  }, { passive: true });

  handleScroll();

  navGlass.addEventListener('click', (e) => {
    if (navGlass.classList.contains('nav-compact')) {
      const clickedInteractive = e.target.closest('button, a:not(.nav-brand)');
      if (!clickedInteractive || e.target.closest('.nav-brand')) {
        e.preventDefault();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  });

  if (navBrand) {
    navBrand.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
}

function prefersReducedMotion() {
  return typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function initAmbientGlow() {
  const glow = document.getElementById('ambient-glow');
  if (!glow) return;
  if (prefersReducedMotion()) return;

  let mouseX = window.innerWidth / 2;
  let mouseY = window.innerHeight / 3;
  let currentX = mouseX;
  let currentY = mouseY;
  let ticking = false;

  window.addEventListener('mousemove', (e) => {
    mouseX = e.clientX;
    mouseY = e.clientY;

    if (!ticking) {
      window.requestAnimationFrame(() => {
        currentX += (mouseX - currentX) * 0.15;
        currentY += (mouseY - currentY) * 0.15;
        glow.style.setProperty('--mouse-x', `${currentX}px`);
        glow.style.setProperty('--mouse-y', `${currentY}px`);
        ticking = false;
      });
      ticking = true;
    }
  }, { passive: true });
}

function initMobileNav() {
  const toggle = document.getElementById('btn-mobile-menu-toggle') || document.getElementById('landing-menu-toggle');
  const drawer = document.getElementById('mobile-menu-drawer') || document.getElementById('landing-mobile-menu');
  const iconOpen = document.getElementById('icon-mobile-menu-open');
  const iconClose = document.getElementById('icon-mobile-menu-close');
  if (!toggle || !drawer) return;

  function openDrawer() {
    drawer.classList.remove('drawer-closed');
    drawer.classList.add('drawer-open');
    if (drawer.hasAttribute('hidden')) drawer.hidden = false;
    iconOpen?.classList.add('hidden');
    iconClose?.classList.remove('hidden');
    toggle.setAttribute('aria-expanded', 'true');
    toggle.setAttribute('aria-label', 'Закрыть меню');
  }

  function closeDrawer() {
    drawer.classList.remove('drawer-open');
    drawer.classList.add('drawer-closed');
    iconOpen?.classList.remove('hidden');
    iconClose?.classList.add('hidden');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Открыть меню');
  }

  toggle.addEventListener('click', (e) => {
    e.stopPropagation();
    if (drawer.classList.contains('drawer-open')) {
      closeDrawer();
    } else {
      openDrawer();
    }
  });

  drawer.querySelectorAll('a, .mobile-nav-link').forEach(link => {
    link.addEventListener('click', () => closeDrawer());
  });

  const btnMobileLogin = document.getElementById('btn-mobile-open-login');
  const btnMobileRegister = document.getElementById('btn-mobile-open-register');
  const authModal = document.getElementById('auth-modal');
  const authTabLogin = document.getElementById('auth-tab-login');
  const authTabRegister = document.getElementById('auth-tab-register');

  btnMobileLogin?.addEventListener('click', () => {
    closeDrawer();
    if (authTabLogin) authTabLogin.click();
    if (authModal) authModal.classList.remove('hidden');
  });

  btnMobileRegister?.addEventListener('click', () => {
    closeDrawer();
    if (authTabRegister) authTabRegister.click();
    if (authModal) authModal.classList.remove('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!drawer.contains(e.target) && !toggle.contains(e.target)) {
      if (drawer.classList.contains('drawer-open')) {
        closeDrawer();
      }
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('drawer-open')) {
      closeDrawer();
      toggle.focus();
    }
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth >= 768 && drawer.classList.contains('drawer-open')) {
      closeDrawer();
    }
  });
}


let globalSale = {
  is_active: 0,
  title: '',
  discount_percent: 0,
  banner_enabled: 0,
  banner_text: '',
  badge_text: ''
};

let PLAN_PRICES = {
  starter: {
    name: 'Starter Core',
    periods: {
      30: { price: 790, label: 'на 30 дней' },
      90: { price: 2130, label: 'на 90 дней' },
      3650: { price: 4990, label: 'Навсегда' }
    }
  },
  pro: {
    name: 'Developer Pro',
    periods: {
      30: { price: 1990, label: 'на 30 дней' },
      90: { price: 4990, label: 'на 90 дней' },
      3650: { price: 11990, label: 'Навсегда' }
    }
  },
  enterprise: {
    name: 'Enterprise Studio',
    periods: {
      30: { price: 6390, label: 'на 30 дней' },
      90: { price: 16990, label: 'на 90 дней' },
      3650: { price: 39990, label: 'Навсегда' }
    }
  }
};

async function loadDynamicPricing() {
  try {
    const res = await fetch('/api/pricing?t=' + Date.now());
    if (!res.ok) return;
    const json = await res.json();
    if (!json || !json.success) return;

    if (Array.isArray(json.plans) && json.plans.length > 0) {
      const isYearly = !!document.getElementById('billing-yearly')?.classList.contains('active');

      json.plans.forEach(p => {
        PLAN_PRICES[p.id] = {
          name: p.name,
          tagline: p.tagline,
          badge: p.badge,
          periods: {
            30: { price: Number(p.price_30) || 0, label: 'на 30 дней' },
            90: { price: Number(p.price_90) || 0, label: 'на 90 дней' },
            3650: { price: Number(p.price_lifetime) || 0, label: 'Навсегда' }
          }
        };

        const cardBtn = document.querySelector(`.btn-choose-plan[data-plan="${p.id}"]`);
        if (cardBtn) {
          const card = cardBtn.closest('.pricing-card');
          if (card) {
            const priceVal = card.querySelector('.price-val');
            if (priceVal) {
              priceVal.setAttribute('data-monthly', p.price_monthly);
              priceVal.setAttribute('data-yearly', p.price_yearly);
              priceVal.textContent = isYearly ? p.price_yearly : p.price_monthly;
            }
            const titleEl = card.querySelector('h3');
            if (titleEl) titleEl.textContent = p.name;
            if (p.tagline) {
              const tagEl = card.querySelector('.ua-plan-tagline');
              if (tagEl) tagEl.textContent = p.tagline;
            }
            cardBtn.setAttribute('data-name', p.name);
            cardBtn.setAttribute('data-price-30', p.price_30);
            cardBtn.setAttribute('data-price-90', p.price_90);
            cardBtn.setAttribute('data-price-life', p.price_lifetime);

            const activePrice = isYearly ? (p.price_yearly || p.price_monthly || p.price_30) : (p.price_monthly || p.price_30);
            if (activePrice) {
              cardBtn.textContent = `Купить ${p.name} — от ${Number(activePrice).toLocaleString('ru-RU')} ₽`;
            }
          }
        }
      });
    }

    if (json.sale) {
      globalSale = json.sale;
      const banner = document.getElementById('global-sale-banner');

      if (globalSale.is_active && globalSale.banner_enabled) {
        if (banner) {
          banner.classList.remove('hidden');
          const badgeEl = document.getElementById('sale-banner-badge');
          const textEl = document.getElementById('sale-banner-text');
          if (badgeEl) badgeEl.textContent = globalSale.badge_text || 'SALE';
          if (textEl) textEl.textContent = globalSale.banner_text || globalSale.title;
        }
        document.body.classList.add('ua-has-banner');
      } else {
        if (banner) banner.classList.add('hidden');
        document.body.classList.remove('ua-has-banner');
      }
    }
  } catch (err) {
    console.warn('[UnoAuth] Failed to load dynamic pricing:', err);
  }
}

function initPricingToggle() {
  const container = document.getElementById('billing-switcher-container');
  const btnMonthly = document.getElementById('billing-monthly');
  const btnYearly = document.getElementById('billing-yearly');
  const pill = document.getElementById('billing-switcher-pill');
  const priceValues = document.querySelectorAll('.price-val');

  if (!btnMonthly || !btnYearly) return;

  function updatePillPosition(isYearly, animate = true) {
    const targetBtn = isYearly ? btnYearly : btnMonthly;
    if (!targetBtn || !pill || !container) return;

    if (!animate || prefersReducedMotion()) {
      pill.style.transition = 'none';
    } else {
      pill.style.transition = 'left 320ms cubic-bezier(0.16, 1, 0.3, 1), width 320ms cubic-bezier(0.16, 1, 0.3, 1)';
    }

    const containerRect = container.getBoundingClientRect();
    const targetRect = targetBtn.getBoundingClientRect();
    const leftOffset = targetRect.left - containerRect.left;
    const width = targetRect.width;

    pill.style.left = `${Math.round(leftOffset)}px`;
    pill.style.width = `${Math.round(width)}px`;

    if (isYearly) {
      btnYearly.classList.remove('text-secondary');
      btnYearly.classList.add('text-white', 'active');
      btnYearly.setAttribute('aria-pressed', 'true');

      btnMonthly.classList.remove('text-white', 'active');
      btnMonthly.classList.add('text-secondary');
      btnMonthly.setAttribute('aria-pressed', 'false');
    } else {
      btnMonthly.classList.remove('text-secondary');
      btnMonthly.classList.add('text-white', 'active');
      btnMonthly.setAttribute('aria-pressed', 'true');

      btnYearly.classList.remove('text-white', 'active');
      btnYearly.classList.add('text-secondary');
      btnYearly.setAttribute('aria-pressed', 'false');
    }
  }

  function setPeriod(isYearly, animate = true) {
    updatePillPosition(isYearly, animate);

    priceValues.forEach(el => {
      const val = el.getAttribute(isYearly ? 'data-yearly' : 'data-monthly');
      if (val) {
        const rawCurrent = (el.textContent || '').replace(/[^\d]/g, '');
        const current = parseInt(rawCurrent, 10) || 0;
        const target = parseInt(val, 10);
        animateValue(el, current, target, 250);
      }
    });

    document.querySelectorAll('.btn-choose-plan').forEach(btn => {
      const card = btn.closest('.pricing-card');
      const priceVal = card?.querySelector('.price-val');
      const val = priceVal ? (isYearly ? priceVal.getAttribute('data-yearly') : priceVal.getAttribute('data-monthly')) : null;
      const name = btn.getAttribute('data-name') || '';
      const price30 = btn.getAttribute('data-price-30');
      const displayPrice = val || price30;
      if (displayPrice) {
        btn.textContent = `Купить ${name} — от ${Number(displayPrice).toLocaleString('ru-RU')} ₽`;
      }
    });
  }

  btnMonthly.addEventListener('click', () => setPeriod(false, true));
  btnYearly.addEventListener('click', () => setPeriod(true, true));

  // Initial pill alignment
  requestAnimationFrame(() => {
    updatePillPosition(false, false);
  });
  window.addEventListener('resize', () => {
    const isYearly = btnYearly.classList.contains('active');
    updatePillPosition(isYearly, false);
  });

  function animateValue(obj, start, end, duration) {
    if (prefersReducedMotion() || start === end) {
      obj.textContent = end.toLocaleString('ru-RU');
      return;
    }
    let startTimestamp = null;
    const step = (timestamp) => {
      if (!startTimestamp) startTimestamp = timestamp;
      const progress = Math.min((timestamp - startTimestamp) / duration, 1);
      const current = Math.floor(progress * (end - start) + start);
      obj.textContent = current.toLocaleString('ru-RU');
      if (progress < 1) {
        window.requestAnimationFrame(step);
      } else {
        obj.textContent = end.toLocaleString('ru-RU');
      }
    };
    window.requestAnimationFrame(step);
  }
}

function initFaqAccordion() {
  const faqItems = document.querySelectorAll('.faq-item');

  faqItems.forEach(item => {
    const btn = item.querySelector('.faq-toggle');
    if (btn) {
      btn.setAttribute('aria-expanded', item.classList.contains('active') ? 'true' : 'false');
      btn.addEventListener('click', () => {
        const isActive = item.classList.contains('active');
        faqItems.forEach(other => {
          if (other !== item) {
            other.classList.remove('active');
            const otherBtn = other.querySelector('.faq-toggle');
            if (otherBtn) otherBtn.setAttribute('aria-expanded', 'false');
          }
        });
        if (isActive) {
          item.classList.remove('active');
          btn.setAttribute('aria-expanded', 'false');
        } else {
          item.classList.add('active');
          btn.setAttribute('aria-expanded', 'true');
        }
      });
    }
  });
}

function escapeHtmlLanding(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function initImportantPeople() {
  const grid = document.getElementById('important-people-grid');
  if (!grid) return;

  const modal = document.getElementById('modal-person-profile');
  const modalCloseBtn = document.getElementById('btn-close-person-modal');
  const modalCloseFooter = document.getElementById('btn-close-person-modal-footer');
  const modalAvatar = document.getElementById('person-modal-avatar');
  const modalName = document.getElementById('person-modal-name');
  const modalRole = document.getElementById('person-modal-role');
  const modalDesc = document.getElementById('person-modal-desc');
  const modalTgBtn = document.getElementById('person-modal-tg-btn');
  const modalProfileBtn = document.getElementById('person-modal-profile-btn');

  function openProfile(person) {
    if (!modal) return;
    if (modalName) modalName.textContent = person.name || 'Участник экосистемы';
    if (modalRole) modalRole.textContent = person.role || 'Эксперт UnoAuth';
    if (modalDesc) modalDesc.textContent = person.short_description || 'Краткое описание отсутствует';

    if (modalAvatar) {
      if (person.avatar_url && person.avatar_url.trim()) {
        modalAvatar.innerHTML = `<img src="${escapeHtmlLanding(person.avatar_url)}" alt="${escapeHtmlLanding(person.name)}" class="w-full h-full object-cover rounded-2xl" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-full h-full rounded-2xl bg-gradient-to-tr from-brand-blue/30 via-indigo-500/20 to-cyan-500/30 border border-brand-blue/40 flex items-center justify-center text-xl font-bold text-white\\'>${escapeHtmlLanding((person.name || 'U').substring(0, 2).toUpperCase())}</div>';">`;
      } else {
        const initials = (person.name || 'U').substring(0, 2).toUpperCase();
        modalAvatar.innerHTML = `<div class="w-full h-full rounded-2xl bg-gradient-to-tr from-brand-blue/30 via-indigo-500/20 to-cyan-500/30 border border-brand-blue/40 flex items-center justify-center text-xl font-bold text-white">${escapeHtmlLanding(initials)}</div>`;
      }
    }

    if (modalProfileBtn) {
      if (person.profile_url && person.profile_url.trim()) {
        let pLink = person.profile_url.trim();
        if (!pLink.startsWith('http://') && !pLink.startsWith('https://')) {
          pLink = 'https://' + pLink;
        }
        modalProfileBtn.href = pLink;
        modalProfileBtn.classList.remove('hidden');
      } else {
        modalProfileBtn.classList.add('hidden');
      }
    }

    if (modalTgBtn) {
      if (person.telegram_url && person.telegram_url.trim()) {
        let tgLink = person.telegram_url.trim();
        if (!tgLink.startsWith('http://') && !tgLink.startsWith('https://') && !tgLink.startsWith('tg://')) {
          tgLink = 'https://t.me/' + tgLink.replace(/^@/, '');
        }
        modalTgBtn.href = tgLink;
        modalTgBtn.classList.remove('hidden');
      } else {
        modalTgBtn.classList.add('hidden');
      }
    }

    modal.classList.remove('hidden');
    modal.style.display = 'flex';
    document.body.style.overflow = 'hidden';
  }

  function closeProfile() {
    if (!modal) return;
    modal.classList.add('hidden');
    modal.style.display = 'none';
    document.body.style.overflow = '';
  }

  if (modalCloseBtn) modalCloseBtn.onclick = closeProfile;
  if (modalCloseFooter) modalCloseFooter.onclick = closeProfile;
  if (modal) {
    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeProfile();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && modal && !modal.classList.contains('hidden')) {
      closeProfile();
    }
  });

  try {
    const res = await fetch('/api/public/important-people');
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const json = await res.json();
    const people = (json && json.data) ? json.data : [];

    if (people.length === 0) {
      grid.innerHTML = `
        <div class="col-span-full p-8 text-center text-secondary text-xs rounded-2xl border border-white/5 bg-white/[0.02]">
          Список ключевых персон формируется.
        </div>
      `;
      return;
    }

    grid.innerHTML = people.map(p => {
      const avatarHtml = (p.avatar_url && p.avatar_url.trim())
        ? `<img src="${escapeHtmlLanding(p.avatar_url)}" alt="${escapeHtmlLanding(p.name)}" class="w-12 h-12 rounded-xl object-cover border border-white/15 shadow-md group-hover:scale-105 transition-transform duration-300" onerror="this.onerror=null; this.parentElement.innerHTML='<div class=\\'w-12 h-12 rounded-xl bg-gradient-to-tr from-brand-blue/30 to-indigo-500/30 border border-brand-blue/30 flex items-center justify-center text-sm font-bold text-white shadow-md\\'>${escapeHtmlLanding((p.name || 'U').substring(0, 2).toUpperCase())}</div>';">`
        : `<div class="w-12 h-12 rounded-xl bg-gradient-to-tr from-brand-blue/30 to-indigo-500/30 border border-brand-blue/30 flex items-center justify-center text-sm font-bold text-white shadow-md group-hover:scale-105 transition-transform duration-300">${escapeHtmlLanding((p.name || 'U').substring(0, 2).toUpperCase())}</div>`;

      const descPreview = (p.short_description || '').length > 130 
        ? p.short_description.substring(0, 127) + '...' 
        : (p.short_description || '');

      return `
        <div class="person-card group relative p-6 rounded-3xl border border-white/10 bg-white/[0.02] hover:bg-white/[0.05] hover:border-brand-blue/50 transition-all duration-300 cursor-pointer flex flex-col justify-between overflow-hidden shadow-lg backdrop-blur-md" data-person-id="${escapeHtmlLanding(p.id)}">
          <div class="absolute inset-0 bg-gradient-to-b from-brand-blue/[0.06] to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"></div>
          <div>
            <div class="flex items-start gap-4 mb-4">
              <div class="relative flex-shrink-0">
                ${avatarHtml}
                <span class="absolute -bottom-1 -right-1 w-3.5 h-3.5 bg-emerald-500 border-2 border-[#0e0e16] rounded-full" title="Активный участник"></span>
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <h3 class="text-sm font-bold text-white group-hover:text-brand-blue transition-colors truncate">${escapeHtmlLanding(p.name)}</h3>
                  <svg class="w-4 h-4 text-sky-400 flex-shrink-0" viewBox="0 0 24 24" fill="none" title="Верифицирован">
                    <path d="M22.25 12c0-1.43-.88-2.67-2.19-3.34.46-1.39.2-2.9-.81-3.91s-2.52-1.27-3.91-.81c-.67-1.31-1.91-2.19-3.34-2.19s-2.67.88-3.34 2.19c-1.39-.46-2.9-.2-3.91.81s-1.27 2.52-.81 3.91c-1.31.67-2.19 1.91-2.19 3.34s.88 2.67 2.19 3.34c-.46 1.39-.2 2.9.81 3.91s2.52 1.27 3.91.81c.67 1.31 1.91 2.19 3.34 2.19s2.67-.88 3.34-2.19c1.39.46 2.9.2 3.91-.81s1.27-2.52.81-3.91c1.31-.67 2.19-1.91 2.19-3.34z" fill="#38BDF8"/>
                    <path d="M10.54 16.2L6.8 12.46l1.41-1.42 2.33 2.33 4.99-4.99 1.41 1.41-6.4 6.41z" fill="#FFFFFF"/>
                  </svg>
                </div>
                <div class="inline-block mt-1 px-2 py-0.5 rounded-md bg-white/[0.05] border border-white/10 text-[11px] font-medium text-brand-blue">
                  ${escapeHtmlLanding(p.role)}
                </div>
              </div>
            </div>

            <p class="text-xs text-secondary leading-relaxed line-clamp-3 mb-4">
              ${escapeHtmlLanding(descPreview)}
            </p>
          </div>

          <div class="pt-3 border-t border-white/[0.06] flex items-center justify-between text-xs text-secondary group-hover:text-white transition-colors">
            <span class="font-medium text-[11px] text-brand-blue/90 group-hover:text-brand-blue flex items-center gap-1">
              Открыть профиль
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" class="group-hover:translate-x-1 transition-transform"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
            </span>
            <span class="text-[10px] text-secondary/60">UnoAuth VIP</span>
          </div>
        </div>
      `;
    }).join('');

    grid.querySelectorAll('.person-card').forEach((card, idx) => {
      card.addEventListener('click', () => {
        openProfile(people[idx]);
      });
    });

  } catch (err) {
    console.error('Failed to load important people:', err);
    grid.innerHTML = `
      <div class="col-span-full p-6 text-center text-secondary text-xs rounded-2xl border border-white/5 bg-white/[0.02]">
        Не удалось загрузить список участников.
      </div>
    `;
  }
}

function initAuthModal() {
  const authModal = document.getElementById('auth-modal');
  const btnOpenLogin = document.getElementById('btn-open-login');
  const btnOpenRegister = document.getElementById('btn-open-register');
  const authCloseBtn = document.getElementById('auth-close-btn');

  const tabLogin = document.getElementById('auth-tab-login');
  const tabRegister = document.getElementById('auth-tab-register');
  const formLogin = document.getElementById('form-login');
  const formRegister = document.getElementById('form-register');
  const authAlert = document.getElementById('auth-alert');

  // UnoShield Multi-Defense Captcha & 3 Sliders Controller
  const activeCaptcha = {
    login: { id: null, selected: null, sliders: [0, 0, 0], loading: false },
    register: { id: null, selected: null, sliders: [0, 0, 0], loading: false }
  };

  function updateCaptchaVerificationStatus(formType) {
    const isLogin = formType === 'login';
    const state = activeCaptcha[formType];
    const memeStatusEl = document.getElementById(isLogin ? 'login-meme-status' : 'reg-meme-status');
    const slidersStatusEl = document.getElementById(isLogin ? 'login-sliders-status' : 'reg-sliders-status');
    const bannerEl = document.getElementById(isLogin ? 'login-captcha-banner' : 'reg-captcha-banner');
    const containerBox = document.getElementById(isLogin ? 'login-meme-captcha' : 'reg-meme-captcha');

    const memeChosen = state.selected !== null && state.selected !== undefined;
    const completedSlidersCount = (state.sliders || []).filter(v => v >= 90).length;

    if (memeStatusEl) {
      if (memeChosen) {
        memeStatusEl.textContent = 'Выбрано';
        memeStatusEl.className = 'text-[10px] text-brand-blue font-medium';
      } else {
        memeStatusEl.textContent = 'Не выбран';
        memeStatusEl.className = 'text-[10px] text-white/40';
      }
    }

    if (slidersStatusEl) {
      slidersStatusEl.textContent = `${completedSlidersCount} / 3`;
      if (completedSlidersCount === 3) {
        slidersStatusEl.className = 'text-[10px] font-mono px-1.5 py-0.5 rounded bg-brand-blue/20 text-brand-blue font-semibold border border-brand-blue/30';
      } else {
        slidersStatusEl.className = 'text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/[0.06] text-white/70';
      }
    }

    if (bannerEl) {
      bannerEl.classList.add('hidden');
    }

    if (containerBox) {
      containerBox.classList.remove('is-verified');
    }
  }

  function initSliders(formType) {
    const isLogin = formType === 'login';
    const prefix = isLogin ? 'login' : 'reg';
    const state = activeCaptcha[formType];
    state.sliders = [0, 0, 0];

    [0, 1, 2].forEach(idx => {
      const sliderEl = document.getElementById(`${prefix}-slider-${idx}`);
      const valEl = document.getElementById(`${prefix}-slider-val-${idx}`);
      const rowEl = document.getElementById(`${prefix}-slider-row-${idx}`);
      if (!sliderEl) return;

      sliderEl.value = 0;
      if (valEl) {
        valEl.textContent = '0%';
        valEl.className = 'unoshield-slider-val';
      }
      if (rowEl) rowEl.classList.remove('is-completed');
      sliderEl.classList.remove('is-completed');
      sliderEl.style.background = 'rgba(255, 255, 255, 0.08)';

      sliderEl.oninput = (e) => {
        let val = parseInt(e.target.value, 10);
        if (isNaN(val)) val = 0;

        // Snap to 100% when dragged close to the end
        if (val >= 90) {
          val = 100;
          sliderEl.value = 100;
        }
        state.sliders[idx] = val;

        if (val >= 90) {
          if (valEl) {
            valEl.textContent = '100%';
            valEl.className = 'unoshield-slider-val is-done';
          }
          if (rowEl) rowEl.classList.add('is-completed');
          sliderEl.classList.add('is-completed');
          sliderEl.style.background = 'linear-gradient(to right, #2997ff 100%, #2997ff 100%)';
        } else {
          if (valEl) {
            valEl.textContent = `${val}%`;
            valEl.className = 'unoshield-slider-val';
          }
          if (rowEl) rowEl.classList.remove('is-completed');
          sliderEl.classList.remove('is-completed');
          sliderEl.style.background = `linear-gradient(to right, #2997ff ${val}%, rgba(255, 255, 255, 0.08) ${val}%)`;
        }

        updateCaptchaVerificationStatus(formType);
      };
    });

    updateCaptchaVerificationStatus(formType);
  }

  async function loadMemeCaptcha(formType = 'login') {
    const isLogin = formType === 'login';
    const gridEl = document.getElementById(isLogin ? 'login-captcha-grid' : 'reg-captcha-grid');
    const promptEl = document.getElementById(isLogin ? 'login-captcha-prompt' : 'reg-captcha-prompt');
    const idInput = document.getElementById(isLogin ? 'login-captcha-id' : 'reg-captcha-id');
    const answerInput = document.getElementById(isLogin ? 'login-captcha-answer' : 'reg-captcha-answer');
    const state = activeCaptcha[formType] || (activeCaptcha[formType] = { id: null, selected: null, sliders: [0, 0, 0], loading: false });

    if (!gridEl || !promptEl) return;
    if (state.loading) return;
    state.loading = true;
    state.selected = null;
    initSliders(formType);
    if (idInput) idInput.value = '';
    if (answerInput) answerInput.value = '';

    promptEl.textContent = 'Загрузка...';
    gridEl.innerHTML = `
      <div class="col-span-4 py-5 text-center text-xs text-white/40 flex items-center justify-center gap-2">
        <span class="w-3.5 h-3.5 border-2 border-brand-blue border-t-transparent rounded-full animate-spin"></span>
        <span>Загрузка...</span>
      </div>
    `;

    try {
      const res = await fetch('/api/auth/captcha');
      if (!res.ok) throw new Error('Не удалось получить капчу');
      const data = await res.json();

      state.id = data.id;
      if (idInput) idInput.value = data.id;
      promptEl.textContent = data.prompt || 'Выберите изображение:';

      gridEl.innerHTML = '';
      (data.options || []).forEach((opt, idx) => {
        const card = document.createElement('div');
        card.className = 'unoshield-meme-card group';
        card.setAttribute('data-idx', String(idx));
        card.title = `Вариант ${idx + 1}`;

        const img = document.createElement('img');
        img.src = opt.imageBase64 ? `data:image/jpeg;base64,${opt.imageBase64}` : opt.imageUrl;
        img.alt = 'Вариант подтверждения';
        card.appendChild(img);

        const badge = document.createElement('div');
        badge.className = 'meme-check hidden absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-brand-blue text-white flex items-center justify-center shadow-md';
        badge.innerHTML = '<svg class="w-3 h-3 stroke-white stroke-[2.5]" fill="none" viewBox="0 0 24 24"><path d="M5 13l4 4L19 7" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        card.appendChild(badge);

        card.addEventListener('click', () => {
          gridEl.querySelectorAll('.unoshield-meme-card').forEach(c => {
            c.classList.remove('is-selected');
            const b = c.querySelector('.meme-check');
            if (b) b.classList.add('hidden');
          });
          card.classList.add('is-selected');
          badge.classList.remove('hidden');

          state.selected = idx;
          if (answerInput) answerInput.value = String(idx);
          updateCaptchaVerificationStatus(formType);
        });

        gridEl.appendChild(card);
      });
    } catch (err) {
      console.warn('[Captcha] Load error:', err);
      promptEl.textContent = 'Ошибка загрузки';
      gridEl.innerHTML = `
        <div class="col-span-4 py-3 text-center text-xs text-red-400">
          Не удалось загрузить мем. <button type="button" class="underline text-brand-blue ml-1 retry-captcha-btn cursor-pointer">Повторить</button>
        </div>
      `;
      gridEl.querySelector('.retry-captcha-btn')?.addEventListener('click', () => {
        state.loading = false;
        loadMemeCaptcha(formType);
      });
    } finally {
      state.loading = false;
      updateCaptchaVerificationStatus(formType);
    }
  }

  const btnReloadLoginCaptcha = document.getElementById('btn-reload-login-captcha');
  if (btnReloadLoginCaptcha) {
    btnReloadLoginCaptcha.addEventListener('click', () => {
      activeCaptcha.login.loading = false;
      loadMemeCaptcha('login');
    });
  }
  const btnReloadRegCaptcha = document.getElementById('btn-reload-reg-captcha');
  if (btnReloadRegCaptcha) {
    btnReloadRegCaptcha.addEventListener('click', () => {
      activeCaptcha.register.loading = false;
      loadMemeCaptcha('register');
    });
  }

  function ensureRecaptchaRendered() {
    loadMemeCaptcha('login');
  }

  document.querySelectorAll('.btn-toggle-pwd').forEach(btn => {
    btn.addEventListener('click', () => {
      const input = btn.parentElement.querySelector('input');
      if (!input) return;
      const willShow = input.type === 'password';
      input.type = willShow ? 'text' : 'password';
      btn.setAttribute('aria-pressed', willShow ? 'true' : 'false');
      btn.setAttribute('aria-label', willShow ? 'Скрыть пароль' : 'Показать пароль');
      btn.classList.toggle('is-visible', willShow);
    });
  });

  let savedUser = null;
  const savedToken = localStorage.getItem('unoauth_token') || sessionStorage.getItem('unoauth_token');
  try {
    const raw = localStorage.getItem('unoauth_user') || sessionStorage.getItem('unoauth_user');
    if (raw) savedUser = JSON.parse(raw);
  } catch (e) {}

  const hasSession = !!(savedToken && savedUser);

  if (hasSession && btnOpenLogin) {
    btnOpenLogin.textContent = 'Личный кабинет →';
  }

  document.querySelectorAll('[data-open-auth]').forEach(el => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      if (hasSession) {
        window.location.href = 'dashboard.html';
        return;
      }
      openAuth(el.getAttribute('data-open-auth') || 'login');
    });
  });

  function openAuth(tab = 'login') {
    if (!authModal) return;
    authModal.classList.remove('hidden');
    switchAuthTab(tab);
    if (authAlert) authAlert.classList.add('hidden');
  }

  const pageParams = new URLSearchParams(window.location.search);
  if (pageParams.get('auth') || window.location.hash === '#login' || pageParams.get('login') !== null) {
    openAuth(pageParams.get('auth') || 'login');
  }

  let twoFactorPollInterval = null;
  let twoFactorCountdownInterval = null;
  let current2FaAttemptId = null;
  let current2FaRemember = true;

  // =========================================================================
  // CodeSlots Controller (matching ReactBits CodeSlots Specification)
  // =========================================================================
  let codeSlotsStatus = 'idle'; // 'idle' | 'loading' | 'error' | 'success'
  const codeSlotsLength = 6;
  const slotSize = 44;
  const slotGap = 8;
  const cascadeMs = 20;

  const codeSlotsInput = document.getElementById('code-slots-hidden-input');
  const codeSlotsRow = document.getElementById('code-slots-row');
  const codeSlotsCaret = document.getElementById('code-slots-caret');
  const codeSlotsError = document.getElementById('code-slots-error');
  const tgView2Fa = document.getElementById('login-2fa-tg-view');
  const codeView2Fa = document.getElementById('login-2fa-code-view');
  const btnSwitchToCode = document.getElementById('btn-switch-to-code');
  const btnSwitchToTg = document.getElementById('btn-switch-to-tg');
  const btnCancel2Fa = document.getElementById('btn-cancel-2fa');

  function setCodeSlotsStatus(newStatus) {
    codeSlotsStatus = newStatus;
    if (!codeSlotsRow) return;

    if (newStatus === 'idle') {
      codeSlotsRow.classList.remove('is-error', 'is-success');
      if (codeSlotsError) codeSlotsError.textContent = '';
      updateCodeSlotsVisuals();
    } else if (newStatus === 'error') {
      codeSlotsRow.classList.remove('is-success');
      codeSlotsRow.classList.add('is-error');
      if (codeSlotsCaret) codeSlotsCaret.classList.remove('is-visible');
      const slots = codeSlotsRow.querySelectorAll('.code-slot-item');
      slots.forEach((slot, idx) => {
        slot.style.transitionDelay = `${idx * cascadeMs}ms`;
      });
    } else if (newStatus === 'success') {
      codeSlotsRow.classList.remove('is-error');
      codeSlotsRow.classList.add('is-success');
      if (codeSlotsCaret) codeSlotsCaret.classList.remove('is-visible');
      if (codeSlotsError) codeSlotsError.textContent = '';
    } else if (newStatus === 'loading') {
      codeSlotsRow.classList.remove('is-error', 'is-success');
      if (codeSlotsCaret) codeSlotsCaret.classList.remove('is-visible');
    }
  }

  function updateCodeSlotsVisuals() {
    if (!codeSlotsRow || !codeSlotsInput) return;
    const val = (codeSlotsInput.value || '').replace(/\D/g, '').slice(0, codeSlotsLength);
    const slots = codeSlotsRow.querySelectorAll('.code-slot-item');
    const isFocused = document.activeElement === codeSlotsInput;

    slots.forEach((slot, idx) => {
      slot.style.transitionDelay = '';
      const digit = slot.querySelector('.code-slot-digit');
      if (idx < val.length) {
        slot.classList.add('is-filled');
        if (digit) digit.textContent = val[idx];
      } else {
        slot.classList.remove('is-filled');
        if (digit) digit.textContent = '';
      }

      if (idx === val.length && isFocused && codeSlotsStatus !== 'error' && codeSlotsStatus !== 'success') {
        slot.classList.add('is-active');
      } else {
        slot.classList.remove('is-active');
      }
    });

    if (codeSlotsCaret) {
      if (isFocused && val.length < codeSlotsLength && codeSlotsStatus === 'idle') {
        const offset = val.length * (slotSize + slotGap);
        codeSlotsCaret.style.transform = `translateX(${offset}px)`;
        codeSlotsCaret.classList.add('is-visible');
      } else {
        codeSlotsCaret.classList.remove('is-visible');
      }
    }
  }

  function resetCodeSlots() {
    if (codeSlotsInput) {
      codeSlotsInput.value = '';
    }
    setCodeSlotsStatus('idle');
    updateCodeSlotsVisuals();
  }

  async function verifyCode(code) {
    if (!current2FaAttemptId) return false;
    try {
      const res = await fetch('/api/auth/login/verify-code', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          attemptId: current2FaAttemptId,
          code,
          remember: current2FaRemember
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (codeSlotsError) {
          codeSlotsError.textContent = data.error || 'Неверный проверочный код';
        }
        return false;
      }
      return data;
    } catch (err) {
      if (codeSlotsError) {
        codeSlotsError.textContent = err.message || 'Ошибка соединения с сервером';
      }
      return false;
    }
  }

  async function handleCodeSlotsComplete(code) {
    if (codeSlotsStatus === 'loading' || codeSlotsStatus === 'success') return;
    setCodeSlotsStatus('loading');
    if (codeSlotsError) codeSlotsError.textContent = 'Проверка кода...';

    const verifyResult = await verifyCode(code);
    if (!verifyResult) {
      setCodeSlotsStatus('error');
      return;
    }

    // Success!
    setCodeSlotsStatus('success');
    stop2FaPolling();
    setTimeout(() => {
      loginSuccess(verifyResult.user, verifyResult.token, current2FaRemember);
    }, 400);
  }

  if (codeSlotsInput) {
    codeSlotsInput.addEventListener('input', (e) => {
      const cleanVal = e.target.value.replace(/\D/g, '').slice(0, codeSlotsLength);
      e.target.value = cleanVal;
      // onChange resets status to 'idle'
      setCodeSlotsStatus('idle');
      updateCodeSlotsVisuals();

      if (cleanVal.length === codeSlotsLength) {
        handleCodeSlotsComplete(cleanVal);
      }
    });

    codeSlotsInput.addEventListener('focus', () => {
      if (codeSlotsStatus !== 'error' && codeSlotsStatus !== 'success') {
        setCodeSlotsStatus('idle');
      }
      updateCodeSlotsVisuals();
    });

    codeSlotsInput.addEventListener('blur', () => {
      updateCodeSlotsVisuals();
    });

    codeSlotsInput.addEventListener('keydown', (e) => {
      if (e.key === 'Backspace' && codeSlotsStatus === 'error') {
        setCodeSlotsStatus('idle');
      }
    });
  }

  if (codeSlotsRow) {
    codeSlotsRow.addEventListener('click', () => {
      if (codeSlotsInput) {
        codeSlotsInput.focus();
      }
    });
  }

  if (btnSwitchToCode) {
    btnSwitchToCode.addEventListener('click', () => {
      if (tgView2Fa) tgView2Fa.classList.add('hidden');
      if (codeView2Fa) codeView2Fa.classList.remove('hidden');
      resetCodeSlots();
      setTimeout(() => {
        if (codeSlotsInput) codeSlotsInput.focus();
      }, 50);
    });
  }

  if (btnSwitchToTg) {
    btnSwitchToTg.addEventListener('click', () => {
      if (codeView2Fa) codeView2Fa.classList.add('hidden');
      if (tgView2Fa) tgView2Fa.classList.remove('hidden');
    });
  }

  function stop2FaPolling() {
    if (twoFactorPollInterval) {
      clearInterval(twoFactorPollInterval);
      twoFactorPollInterval = null;
    }
    if (twoFactorCountdownInterval) {
      clearInterval(twoFactorCountdownInterval);
      twoFactorCountdownInterval = null;
    }
  }

  function reset2FaView() {
    stop2FaPolling();
    current2FaAttemptId = null;
    resetCodeSlots();
    const container = document.getElementById('login-2fa-container');
    if (container) container.classList.add('hidden');
    if (tgView2Fa) tgView2Fa.classList.remove('hidden');
    if (codeView2Fa) codeView2Fa.classList.add('hidden');
    const tabsContainer = document.getElementById('auth-tab-login')?.parentElement;
    if (tabsContainer) tabsContainer.classList.remove('hidden');
    if (formLogin) formLogin.classList.remove('hidden');
  }

  function show2FaWaiting(attemptId, expiresAt, remember) {
    stop2FaPolling();
    current2FaAttemptId = attemptId;
    current2FaRemember = remember !== false;

    if (formLogin) formLogin.classList.add('hidden');
    if (formRegister) formRegister.classList.add('hidden');
    const tabsContainer = document.getElementById('auth-tab-login')?.parentElement;
    if (tabsContainer) tabsContainer.classList.add('hidden');

    const container = document.getElementById('login-2fa-container');
    if (container) container.classList.remove('hidden');

    if (tgView2Fa) tgView2Fa.classList.remove('hidden');
    if (codeView2Fa) codeView2Fa.classList.add('hidden');
    resetCodeSlots();

    const timerEl = document.getElementById('login-2fa-timer');
    const expireTime = expiresAt ? new Date(expiresAt).getTime() : Date.now() + 180000;

    function updateTimer() {
      const remaining = Math.max(0, Math.floor((expireTime - Date.now()) / 1000));
      if (timerEl) {
        timerEl.textContent = `Ожидание подтверждения (${remaining}с)...`;
      }
      if (remaining <= 0) {
        stop2FaPolling();
        reset2FaView();
        showAuthAlert('Время ожидания подтверждения истекло. Попробуйте снова.');
      }
    }
    updateTimer();
    twoFactorCountdownInterval = setInterval(updateTimer, 1000);

    twoFactorPollInterval = setInterval(async () => {
      try {
        const res = await fetch(`/api/auth/login/status?attemptId=${encodeURIComponent(attemptId)}`);
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          throw new Error(errData.error || 'Ошибка проверки статуса 2FA');
        }
        const data = await res.json();
        if (data.status === 'approved') {
          stop2FaPolling();
          setCodeSlotsStatus('success');
          const compRes = await fetch('/api/auth/login/complete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ attemptId, remember: current2FaRemember })
          });
          const compData = await compRes.json();
          if (!compRes.ok) {
            throw new Error(compData.error || 'Не удалось завершить вход');
          }
          setTimeout(() => {
            loginSuccess(compData.user, compData.token, current2FaRemember);
          }, 350);
        } else if (data.status === 'rejected') {
          stop2FaPolling();
          reset2FaView();
          showAuthAlert('Вход был отклонён в Telegram.');
        } else if (data.status === 'expired') {
          stop2FaPolling();
          reset2FaView();
          showAuthAlert('Время ожидания подтверждения в Telegram истекло.');
        }
      } catch (pollErr) {
        console.warn('[2FA Poll Error]:', pollErr.message);
      }
    }, 1500);
  }

  if (btnCancel2Fa) {
    btnCancel2Fa.addEventListener('click', () => {
      reset2FaView();
    });
  }

  function closeAuth() {
    if (!authModal) return;
    authModal.classList.add('hidden');
    if (authAlert) authAlert.classList.add('hidden');
    reset2FaView();
  }

  function switchAuthTab(tab) {
    reset2FaView();
    if (tab === 'login') {
      tabLogin.classList.add('active');
      tabLogin.setAttribute('aria-selected', 'true');
      tabRegister.classList.remove('active');
      tabRegister.setAttribute('aria-selected', 'false');
      formLogin.classList.remove('hidden');
      formRegister.classList.add('hidden');
      document.getElementById('auth-modal-title').textContent = 'UnoAuth Studio';
      document.getElementById('auth-modal-subtitle').textContent = 'Вход в панель управления защитой софта';
    } else {
      tabRegister.classList.add('active');
      tabRegister.setAttribute('aria-selected', 'true');
      tabLogin.classList.remove('active');
      tabLogin.setAttribute('aria-selected', 'false');
      formRegister.classList.remove('hidden');
      formLogin.classList.add('hidden');
      document.getElementById('auth-modal-title').textContent = 'Регистрация студии';
      document.getElementById('auth-modal-subtitle').textContent = 'Создайте аккаунт для ваших приложений и ключей';
    }
    loadMemeCaptcha(tab);
  }

  if (btnOpenRegister) btnOpenRegister.setAttribute('aria-haspopup', 'dialog');
  if (authCloseBtn) authCloseBtn.addEventListener('click', closeAuth);

  if (tabLogin) tabLogin.addEventListener('click', () => switchAuthTab('login'));
  if (tabRegister) tabRegister.addEventListener('click', () => switchAuthTab('register'));

  window.addEventListener('click', (e) => {
    if (e.target === authModal) closeAuth();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && authModal && !authModal.classList.contains('hidden')) {
      closeAuth();
    }
  });

  function showAuthAlert(msg) {
    if (!authAlert) return;
    authAlert.textContent = msg;
    authAlert.classList.remove('hidden');
  }

  function loginSuccess(user, token, remember = true) {
    stop2FaPolling();
    if (remember) {
      if (token) localStorage.setItem('unoauth_token', token);
      if (user) localStorage.setItem('unoauth_user', JSON.stringify(user));
      sessionStorage.removeItem('unoauth_token');
      sessionStorage.removeItem('unoauth_user');
    } else {
      if (token) sessionStorage.setItem('unoauth_token', token);
      if (user) sessionStorage.setItem('unoauth_user', JSON.stringify(user));
      localStorage.removeItem('unoauth_token');
      localStorage.removeItem('unoauth_user');
    }
    closeAuth();
    window.location.href = 'dashboard.html';
  }

  if (formLogin) {
    formLogin.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('login-username').value.trim();
      const password = document.getElementById('login-password').value;
      const rememberCheckbox = document.getElementById('login-remember');
      const remember = rememberCheckbox ? rememberCheckbox.checked : true;
      const submitBtn = formLogin.querySelector('button[type="submit"]');

      if (!username || !password) {
        showAuthAlert('Пожалуйста, введите логин и пароль');
        return;
      }

      const captchaIdInput = document.getElementById('login-captcha-id');
      const captchaAnswerInput = document.getElementById('login-captcha-answer');
      const captchaId = captchaIdInput?.value || activeCaptcha.login.id;
      const rawAnswer = captchaAnswerInput?.value;
      const captchaAnswer = (rawAnswer !== undefined && rawAnswer !== '') ? parseInt(rawAnswer, 10) : activeCaptcha.login.selected;

      if (!captchaId || captchaAnswer === null || isNaN(captchaAnswer)) {
        showAuthAlert('Выберите изображение для подтверждения');
        return;
      }

      const loginSliders = activeCaptcha.login.sliders || [0, 0, 0];
      const completedSliders = loginSliders.filter(v => v >= 90).length;
      if (completedSliders < 3) {
        showAuthAlert('Передвиньте все 3 ползунка вправо');
        return;
      }

      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Проверка входа...';
      }

      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            username, 
            password, 
            remember, 
            captchaId, 
            captchaAnswer,
            sliders: loginSliders,
            captchaToken: `${captchaId}:${captchaAnswer}`
          })
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Ошибка входа в систему');
        }

        if (data.requires2fa) {
          show2FaWaiting(data.attemptId, data.expiresAt, remember);
        } else {
          loginSuccess(data.user, data.token, remember);
        }
      } catch (err) {
        showAuthAlert(err.message);
        activeCaptcha.login.loading = false;
        loadMemeCaptcha('login');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });
  }

  if (formRegister) {
    formRegister.addEventListener('submit', async (e) => {
      e.preventDefault();
      const name = document.getElementById('reg-name').value.trim();
      const username = document.getElementById('reg-username').value.trim();
      const password = document.getElementById('reg-password').value;
      const submitBtn = formRegister.querySelector('button[type="submit"]');

      if (!name || !username || !password) {
        showAuthAlert('Пожалуйста, заполните все поля регистрации');
        return;
      }

      if (password.length < 6) {
        showAuthAlert('Пароль должен содержать не менее 6 символов');
        return;
      }

      const captchaIdInput = document.getElementById('reg-captcha-id');
      const captchaAnswerInput = document.getElementById('reg-captcha-answer');
      const captchaId = captchaIdInput?.value || activeCaptcha.register.id;
      const rawAnswer = captchaAnswerInput?.value;
      const captchaAnswer = (rawAnswer !== undefined && rawAnswer !== '') ? parseInt(rawAnswer, 10) : activeCaptcha.register.selected;

      if (!captchaId || captchaAnswer === null || isNaN(captchaAnswer)) {
        showAuthAlert('Выберите изображение для подтверждения');
        return;
      }

      const regSliders = activeCaptcha.register.sliders || [0, 0, 0];
      const completedRegSliders = regSliders.filter(v => v >= 90).length;
      if (completedRegSliders < 3) {
        showAuthAlert('Передвиньте все 3 ползунка вправо');
        return;
      }

      const origText = submitBtn ? submitBtn.textContent : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Создание учетной записи...';
      }

      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ 
            name, 
            username, 
            password, 
            captchaId, 
            captchaAnswer,
            sliders: regSliders,
            captchaToken: `${captchaId}:${captchaAnswer}`
          })
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Ошибка при регистрации');
        }

        loginSuccess(data.user, data.token);
      } catch (err) {
        showAuthAlert(err.message);
        activeCaptcha.register.loading = false;
        loadMemeCaptcha('register');
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = origText;
        }
      }
    });
  }

  // Deep link support: index.html?auth=login | ?auth=register (no backend routes involved)
  const requestedAuth = new URLSearchParams(window.location.search).get('auth');
  if (requestedAuth === 'login' || requestedAuth === 'register') {
    if (hasSession) {
      window.location.href = 'dashboard.html';
    } else {
      openAuth(requestedAuth);
    }
  }
}

/* ==========================================================================
   SlideCommit (Slide to Pay) Interactive Slider Implementation
   ========================================================================== */
function initSlideCommit(options = {}) {
  const track = document.getElementById('slide-commit-track');
  const handle = document.getElementById('slide-commit-handle');
  const fill = document.getElementById('slide-commit-fill');
  const label = document.getElementById('slide-commit-label');
  const labelText = document.getElementById('slide-label-text');
  const amountEl = document.getElementById('slide-commit-amount');
  const iconLock = document.getElementById('slide-icon-lock');
  const iconSpinner = document.getElementById('slide-icon-spinner');
  const iconCheck = document.getElementById('slide-icon-check');
  const iconFail = document.getElementById('slide-icon-fail');

  if (!track || !handle) return null;

  const config = {
    label: options.label || 'Проведите для оплаты',
    doneLabel: options.doneLabel || 'Перенаправление…',
    errorLabel: options.errorLabel || 'Ошибка оплаты',
    trackColor: options.trackColor || '#151726',
    handleColor: options.handleColor || '#ffffff',
    successColor: options.successColor || '#22c55e',
    dangerColor: options.dangerColor || '#e5484d',
    returnBounce: options.returnBounce || 0.35,
    landingDip: options.landingDip || 0.026,
    holdMs: options.holdMs || 1500,
    threshold: 0.85,
    onConfirm: options.onConfirm || (() => {}),
    onDone: options.onDone || (() => {}),
    onError: options.onError || (() => {})
  };

  let isDragging = false;
  let isLocked = false;
  let startPointerX = 0;
  let startHandleX = 0;
  let currentX = 0;
  let hasMoved = false;
  let activePointerId = null;

  function getMaxSlide() {
    const trackWidth = track.clientWidth || track.getBoundingClientRect().width || 280;
    const handleWidth = handle.clientWidth || 48;
    return Math.max(0, trackWidth - handleWidth - 8);
  }

  function setHandlePosition(x, animate = false) {
    if (animate) {
      track.classList.add('is-bouncing');
      setTimeout(() => track.classList.remove('is-bouncing'), (config.returnBounce * 1000) + 60);
    } else {
      track.classList.remove('is-bouncing');
    }

    const dip = isDragging ? (1 - config.landingDip) : 1;
    handle.style.transform = `translateX(${x}px) scale(${dip})`;
    fill.style.width = x > 0 ? `${x + 28}px` : '0px';

    const max = getMaxSlide();
    if (max > 0) {
      const fadeProgress = Math.min(1, x / (max * 0.35));
      if (label) label.style.opacity = String(Math.max(0, 1 - fadeProgress));
      track.setAttribute('aria-valuenow', String(Math.round((x / max) * 100)));
    } else {
      if (label) label.style.opacity = '1';
      track.setAttribute('aria-valuenow', '0');
    }
  }

  function animateToEnd(callback) {
    if (isLocked) return;
    const max = getMaxSlide();
    track.classList.add('is-sliding-finish');
    handle.style.transform = `translateX(${max}px) scale(1)`;
    fill.style.width = '100%';
    if (label) label.style.opacity = '0';
    setTimeout(() => {
      track.classList.remove('is-sliding-finish');
      currentX = max;
      if (callback) callback();
    }, 220);
  }

  function reset(animated = true) {
    isLocked = false;
    isDragging = false;
    hasMoved = false;
    activePointerId = null;
    currentX = 0;
    removeWindowDragListeners();
    track.classList.remove('is-success', 'is-error', 'is-shake', 'is-sliding-finish');
    handle.classList.remove('is-dragging');
    fill.style.width = '0px';
    if (iconLock) iconLock.classList.remove('hidden');
    if (iconSpinner) iconSpinner.classList.add('hidden');
    if (iconCheck) iconCheck.classList.add('hidden');
    if (iconFail) iconFail.classList.add('hidden');
    if (labelText) labelText.textContent = config.label;
    if (label) label.style.opacity = '1';
    setHandlePosition(0, animated);
  }

  function setError(errorMsg) {
    isLocked = true;
    isDragging = false;
    activePointerId = null;
    removeWindowDragListeners();
    track.classList.remove('is-success', 'is-sliding-finish');
    track.classList.add('is-error', 'is-shake');
    fill.style.width = '100%';
    if (iconSpinner) iconSpinner.classList.add('hidden');
    if (iconLock) iconLock.classList.add('hidden');
    if (iconCheck) iconCheck.classList.add('hidden');
    if (iconFail) iconFail.classList.remove('hidden');
    if (labelText) labelText.textContent = errorMsg || config.errorLabel || 'Ошибка оплаты';
    if (label) label.style.opacity = '1';

    try {
      config.onError(errorMsg || config.errorLabel);
    } catch (_) {}

    setTimeout(() => {
      reset(true);
    }, config.holdMs);
  }

  function setSuccess(doneText) {
    isLocked = true;
    isDragging = false;
    activePointerId = null;
    removeWindowDragListeners();
    track.classList.remove('is-error', 'is-shake', 'is-sliding-finish');
    track.classList.add('is-success');
    fill.style.width = '100%';
    if (iconSpinner) iconSpinner.classList.add('hidden');
    if (iconLock) iconLock.classList.add('hidden');
    if (iconFail) iconFail.classList.add('hidden');
    if (iconCheck) iconCheck.classList.remove('hidden');
    if (labelText) labelText.textContent = doneText || config.doneLabel;
    if (label) label.style.opacity = '1';
    try {
      config.onDone();
    } catch (_) {}
  }

  async function commit() {
    if (isLocked) return;
    isLocked = true;
    isDragging = false;
    removeWindowDragListeners();
    const max = getMaxSlide();
    setHandlePosition(max, false);

    if (iconLock) iconLock.classList.add('hidden');
    if (iconSpinner) iconSpinner.classList.remove('hidden');
    if (iconCheck) iconCheck.classList.add('hidden');
    if (iconFail) iconFail.classList.add('hidden');
    if (labelText) labelText.textContent = 'Переход к оплате…';
    if (label) label.style.opacity = '1';

    try {
      const result = await config.onConfirm();
      if (result && result.error) {
        setError(result.error);
      } else if (result && result.success) {
        setSuccess(config.doneLabel);
      } else {
        reset(true);
      }
    } catch (err) {
      setError(err?.message || config.errorLabel);
    }
  }

  function hintSwipe() {
    track.classList.add('is-bouncing');
    handle.style.transform = 'translateX(24px) scale(0.98)';
    fill.style.width = '36px';
    setTimeout(() => {
      handle.style.transform = 'translateX(0px) scale(1)';
      fill.style.width = '0px';
      setTimeout(() => {
        track.classList.remove('is-bouncing');
      }, 350);
    }, 180);
  }

  function onPointerDown(e) {
    if (isLocked) return;
    if (e.button !== undefined && e.button !== 0) return;

    isDragging = true;
    hasMoved = false;
    activePointerId = e.pointerId;
    startPointerX = e.clientX;
    startHandleX = currentX;

    handle.classList.add('is-dragging');
    track.classList.remove('is-bouncing');

    window.addEventListener('pointermove', onPointerMove, { passive: false });
    window.addEventListener('pointerup', onPointerUp, { passive: false });
    window.addEventListener('pointercancel', onPointerCancel, { passive: false });
  }

  function onPointerMove(e) {
    if (!isDragging || isLocked) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    const deltaX = e.clientX - startPointerX;
    if (Math.abs(deltaX) > 4) {
      hasMoved = true;
    }

    const max = getMaxSlide();
    currentX = Math.max(0, Math.min(startHandleX + deltaX, max));
    setHandlePosition(currentX, false);
  }

  function onPointerUp(e) {
    if (!isDragging || isLocked) return;
    if (activePointerId !== null && e.pointerId !== activePointerId) return;

    isDragging = false;
    handle.classList.remove('is-dragging');
    removeWindowDragListeners();

    const max = getMaxSlide();

    if (!hasMoved) {
      currentX = 0;
      hintSwipe();
      return;
    }

    if (max > 0 && currentX >= max * config.threshold) {
      animateToEnd(() => commit());
    } else {
      currentX = 0;
      setHandlePosition(0, true);
    }
  }

  function onPointerCancel() {
    if (!isDragging || isLocked) return;
    isDragging = false;
    removeWindowDragListeners();
    handle.classList.remove('is-dragging');
    currentX = 0;
    setHandlePosition(0, true);
  }

  function removeWindowDragListeners() {
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    activePointerId = null;
  }

  track.addEventListener('pointerdown', onPointerDown);

  track.addEventListener('keydown', (e) => {
    if (isLocked) return;
    if (e.key === 'Enter' || e.key === ' ' || e.key === 'ArrowRight') {
      e.preventDefault();
      animateToEnd(() => commit());
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      reset(true);
    }
  });

  return {
    reset,
    setError,
    setSuccess,
    commit,
    updateAmount: (amountStr) => {
      if (amountEl) amountEl.textContent = amountStr;
    },
    updateLabel: (text) => {
      if (labelText) labelText.textContent = text;
    }
  };
}

function initPaymentModal() {
  const modal = document.getElementById('payment-modal');
  if (!modal) return;

  const btnClose = document.getElementById('btn-close-payment-modal');
  const btnCancel = document.getElementById('btn-pay-cancel');
  const btnProceed = document.getElementById('btn-pay-proceed');
  const btnFunpay = document.getElementById('btn-pay-funpay');
  const modalTitle = document.getElementById('pay-modal-title');
  const priceDisplay = document.getElementById('pay-modal-price');
  const discountBadge = document.getElementById('pay-discount-badge');
  const promoInput = document.getElementById('pay-promo-input');
  const btnApplyPromo = document.getElementById('btn-apply-promo');
  const promoMsg = document.getElementById('pay-promo-msg');
  const payNotice = document.getElementById('pay-error-banner');
  const viewForm = document.getElementById('pay-view-form');
  const viewStub = document.getElementById('pay-view-stub');
  const viewInvoice = document.getElementById('pay-view-invoice');
  const btnStubBack = document.getElementById('btn-stub-back');
  const btnStubInvoice = document.getElementById('btn-stub-invoice');
  const btnInvBack = document.getElementById('btn-inv-back');
  const btnInvConfirm = document.getElementById('btn-inv-confirm');
  const btnCopyRequisite = document.getElementById('btn-copy-requisite');
  const invOrderId = document.getElementById('inv-order-id');
  const invAmount = document.getElementById('inv-amount');
  const invMethodName = document.getElementById('inv-method-name');
  const invTimer = document.getElementById('inv-timer');
  const invRequisite = document.getElementById('inv-requisite');
  const invNotice = document.getElementById('inv-notice');
  const stubPlanName = document.getElementById('stub-plan-name');
  const stubPlanPrice = document.getElementById('stub-plan-price');
  const stubMethodName = document.getElementById('stub-method-name');

  let currentPlan = 'pro';
  let currentDays = 30;
  let currentMethod = 'sbp';
  let currentMethodTitle = 'СБП (Система быстрых платежей)';
  let promoDiscount = 0;
  let promoFixedDiscount = 0;
  let promoAppliedCode = '';
  let timerInterval = null;
  let activeMethodsMap = {};
  let slideCommit = null;

  function setNotice(el, message, tone) {
    if (!el) return;
    el.textContent = message;
    el.classList.remove('hidden', 'is-warn', 'is-ok', 'is-error', 'is-info');
    el.classList.add(tone || 'is-info');
  }

  function clearNotice(el) {
    if (!el) return;
    el.classList.add('hidden');
    el.classList.remove('is-warn', 'is-ok', 'is-error', 'is-info');
    el.textContent = '';
  }

  function setPromoMessage(message, tone) {
    if (!promoMsg) return;
    if (!message) {
      clearNotice(promoMsg);
      return;
    }
    setNotice(promoMsg, message, tone || 'is-info');
  }

  async function loadActivePaymentMethods() {
    const grid = document.getElementById('payment-methods-grid');
    if (!grid) return;
    try {
      const res = await fetch('/api/payment-methods?t=' + Date.now());
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      if (json && json.success && Array.isArray(json.data)) {
        const methods = json.data;
        activeMethodsMap = {};

        if (methods.length === 0) {
          grid.innerHTML = `
            <div class="ua-methods-empty">
              <span class="ua-methods-empty-title">Способы оплаты не настроены</span>
              <span class="ua-methods-empty-text">
                В панели не включён ни один способ оплаты, поэтому оформить перевод пока нельзя.
                Списание не производится. Напишите в поддержку — подскажем доступные варианты.
              </span>
              <a class="ua-btn ua-btn-ghost" href="${SUPPORT_URL}" target="_blank" rel="noopener">Написать в поддержку</a>
            </div>
          `;
          currentMethod = '';
          currentMethodTitle = 'Не выбран';
          syncStubSummary();
          return;
        }

        methods.forEach(m => {
          activeMethodsMap[m.key] = m;
        });

        if (!activeMethodsMap[currentMethod]) {
          currentMethod = methods[0].key;
          currentMethodTitle = methods[0].title;
        }

        grid.innerHTML = methods.map((m) => {
          const isSelected = (m.key === currentMethod);
          const title = (m.title || '').replace(/"/g, '&quot;');
          const requisite = (m.requisite || '').replace(/"/g, '&quot;');

          return `
            <div class="ua-pay-method${isSelected ? ' active' : ''}"
                 role="button"
                 tabindex="0"
                 aria-pressed="${isSelected ? 'true' : 'false'}"
                 data-method="${m.key}"
                 data-title="${title}"
                 data-currency="${m.currency || 'RUB'}"
                 data-requisite="${requisite}">
              ${m.badge_span || `<span class="ua-pay-method-badge">${m.badge || m.currency || ''}</span>`}
              ${m.icon_html || `<span class="ua-pay-method-name">${m.title}</span>`}
            </div>
          `;
        }).join('');

        bindPaymentCardClickEvents();
        syncStubSummary();
      }
    } catch (e) {
      console.warn('[UnoAuth] Failed to fetch active payment methods dynamically:', e);
      grid.innerHTML = `
        <div class="ua-methods-empty">
          <span class="ua-methods-empty-title">Список способов оплаты недоступен</span>
          <span class="ua-methods-empty-text">
            Не удалось получить способы оплаты с сервера. Списание не производится.
            Обновите страницу или напишите в поддержку.
          </span>
          <a class="ua-btn ua-btn-ghost" href="${SUPPORT_URL}" target="_blank" rel="noopener">Написать в поддержку</a>
        </div>
      `;
      currentMethod = '';
      currentMethodTitle = 'Не выбран';
      syncStubSummary();
    }
  }

  function bindPaymentCardClickEvents() {
    const cards = modal.querySelectorAll('.ua-pay-method');
    cards.forEach(card => {
      const select = () => {
        cards.forEach(c => {
          c.classList.remove('active');
          c.setAttribute('aria-pressed', 'false');
        });

        card.classList.add('active');
        card.setAttribute('aria-pressed', 'true');

        currentMethod = card.getAttribute('data-method') || '';
        currentMethodTitle = card.getAttribute('data-title') || '';
        clearNotice(payNotice);
        syncStubSummary();
      };

      card.onclick = select;
      card.onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          select();
        }
      };
    });
  }

  function updateOrderCalculation() {
    const plan = PLAN_PRICES[currentPlan] || PLAN_PRICES.pro;
    const period = plan.periods[currentDays] || plan.periods[30];

    if (modalTitle) {
      modalTitle.textContent = `Покупка «${plan.name} ${period.label}»`;
    }

    const basePrice = period.price;
    let finalPrice = basePrice;

    const saleDiscountRatio = (globalSale && globalSale.is_active && globalSale.discount_percent > 0)
      ? (globalSale.discount_percent / 100)
      : 0;

    const effectiveDiscountRatio = Math.max(promoDiscount, saleDiscountRatio);

    if (promoFixedDiscount > 0) {
      finalPrice = Math.max(0, basePrice - promoFixedDiscount);
      if (discountBadge) {
        discountBadge.classList.remove('hidden');
        discountBadge.textContent = `-${promoFixedDiscount} ₽`;
      }
    } else if (effectiveDiscountRatio > 0) {
      finalPrice = Math.round(basePrice * (1 - effectiveDiscountRatio));
      if (discountBadge) {
        discountBadge.classList.remove('hidden');
        const badgeLabel = (promoDiscount > 0 && promoAppliedCode)
          ? `-${Math.round(promoDiscount * 100)}% (${promoAppliedCode})`
          : (globalSale.badge_text || `-${Math.round(saleDiscountRatio * 100)}%`);
        discountBadge.textContent = badgeLabel;
      }
    } else {
      if (discountBadge) discountBadge.classList.add('hidden');
    }

    if (priceDisplay) {
      priceDisplay.textContent = finalPrice.toLocaleString('ru-RU');
    }

    const proceedBtnLabel = document.getElementById('btn-pay-proceed-label');
    if (proceedBtnLabel) {
      proceedBtnLabel.textContent = `Купить / Оплатить ${finalPrice.toLocaleString('ru-RU')} ₽`;
    }

    if (slideCommit) {
      slideCommit.updateAmount(`${finalPrice.toLocaleString('ru-RU')} ₽`);
    }

    syncStubSummary(finalPrice, plan, period);

    return finalPrice;
  }

  function syncStubSummary(finalPrice, plan, period) {
    const activePlan = plan || PLAN_PRICES[currentPlan] || PLAN_PRICES.pro;
    const activePeriod = period || activePlan.periods[currentDays] || activePlan.periods[30];
    const amount = (typeof finalPrice === 'number') ? finalPrice : activePeriod.price;

    if (stubPlanName) stubPlanName.textContent = `${activePlan.name} (${activePeriod.label})`;
    if (stubPlanPrice) stubPlanPrice.textContent = amount.toLocaleString('ru-RU') + ' ₽';
    if (stubMethodName) stubMethodName.textContent = currentMethod ? (currentMethodTitle || 'Не выбран') : 'Не выбран';
  }

  function showFormView() {
    if (viewForm) viewForm.classList.remove('hidden');
    if (viewStub) viewStub.classList.add('hidden');
    if (viewInvoice) viewInvoice.classList.add('hidden');
    clearNotice(invNotice);
    if (slideCommit) {
      slideCommit.reset(false);
    }
  }

  function showStubView() {
    if (viewForm) viewForm.classList.add('hidden');
    if (viewInvoice) viewInvoice.classList.add('hidden');
    if (viewStub) viewStub.classList.remove('hidden');
    clearNotice(payNotice);
  }

  function openModal(planKey = 'pro') {
    try {
      loadDynamicPricing();
      currentPlan = (planKey in PLAN_PRICES) ? planKey : 'pro';
      loadActivePaymentMethods();
      currentDays = 30;
      promoDiscount = 0;
      promoFixedDiscount = 0;
      promoAppliedCode = '';
      if (promoInput) promoInput.value = '';
      setPromoMessage('');
      clearNotice(payNotice);
      clearNotice(invNotice);

      showFormView();

      document.querySelectorAll('.pay-period-btn').forEach(btn => {
        const days = parseInt(btn.getAttribute('data-days'), 10);
        const isActive = days === currentDays;
        btn.classList.toggle('active', isActive);
        btn.setAttribute('aria-pressed', isActive ? 'true' : 'false');
      });

      if (slideCommit) {
        slideCommit.reset(false);
      }

      updateOrderCalculation();

      const userDisplay = document.getElementById('pay-user-display');
      const guestBox = document.getElementById('pay-guest-input-box');
      const usernameInput = document.getElementById('pay-username-input');

      const auth = getStoredAuth();

      if (auth.hasSession && auth.user) {
        if (userDisplay) userDisplay.innerHTML = `<i class="bi bi-check-circle-fill text-accent-security mr-1"></i> ${escapeHtml(auth.user.username || auth.user.name)}`;
        if (guestBox) guestBox.classList.add('hidden');
      } else {
        if (userDisplay) userDisplay.textContent = 'Укажите логин ниже';
        if (guestBox) guestBox.classList.remove('hidden');
        if (usernameInput && !usernameInput.value) {
          try {
            const lastLogin = localStorage.getItem('last_auth_username');
            if (lastLogin) usernameInput.value = lastLogin;
          } catch (_) {}
        }
      }
    } catch (err) {
      console.warn('[UnoAuth] openModal setup warning:', err);
    }

    if (modal) {
      modal.classList.remove('hidden');
      document.body.style.overflow = 'hidden';
    }
  }

  function closeModal() {
    modal.classList.add('hidden');
    document.body.style.overflow = '';
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  document.querySelectorAll('.btn-choose-plan').forEach(btn => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      const plan = btn.getAttribute('data-plan') || 'pro';
      openModal(plan);
    });
  });

  // Global delegation safeguard for any plan buttons
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('.btn-choose-plan');
    if (btn) {
      e.preventDefault();
      const plan = btn.getAttribute('data-plan') || 'pro';
      openModal(plan);
    }
  });

  btnClose?.addEventListener('click', closeModal);
  btnCancel?.addEventListener('click', closeModal);
  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
      closeModal();
    }
  });

  document.querySelectorAll('.pay-period-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.pay-period-btn').forEach(b => {
        b.classList.remove('active');
        b.setAttribute('aria-pressed', 'false');
      });

      btn.classList.add('active');
      btn.setAttribute('aria-pressed', 'true');

      currentDays = parseInt(btn.getAttribute('data-days'), 10) || 30;
      updateOrderCalculation();
      if (slideCommit) {
        slideCommit.reset(true);
      }
    });
  });

  btnApplyPromo?.addEventListener('click', async () => {
    const code = (promoInput?.value || '').trim().toUpperCase();
    if (!code) {
      setPromoMessage('Введите промокод, чтобы применить скидку', 'is-warn');
      return;
    }

    btnApplyPromo.disabled = true;
    const origText = btnApplyPromo.textContent;
    btnApplyPromo.textContent = '...';

    try {
      const plan = PLAN_PRICES[currentPlan] || PLAN_PRICES.pro;
      const period = plan.periods[currentDays] || plan.periods[30];
      const basePrice = period.price;

      const res = await fetch('/api/promocodes/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, basePrice, plan: currentPlan, days: currentDays })
      });

      const data = await res.json();

      if (data && data.valid) {
        promoAppliedCode = data.code;
        if (data.discount_type === 'fixed') {
          promoFixedDiscount = data.discount_amount;
          promoDiscount = 0;
        } else {
          promoDiscount = (data.discount_percent || data.discount_value) / 100;
          promoFixedDiscount = 0;
        }

        updateOrderCalculation();
        setPromoMessage(data.message || `Промокод ${data.code} применён`, 'is-ok');
      } else {
        promoDiscount = 0;
        promoFixedDiscount = 0;
        promoAppliedCode = '';
        updateOrderCalculation();
        setPromoMessage((data && data.message) ? data.message : 'Промокод не найден или больше не действует', 'is-error');
      }
    } catch (err) {
      setPromoMessage('Не удалось проверить промокод: ' + err.message, 'is-error');
    } finally {
      btnApplyPromo.disabled = false;
      btnApplyPromo.textContent = origText;
    }
  });

  function showInvoiceView() {
    const finalAmount = updateOrderCalculation();
    const orderNum = 'ORD-' + Math.floor(10000 + Math.random() * 90000);

    if (invOrderId) invOrderId.textContent = '#' + orderNum;
    if (invAmount) invAmount.textContent = finalAmount.toLocaleString('ru-RU') + ' ₽';

    const mData = activeMethodsMap[currentMethod];
    if (invMethodName) invMethodName.textContent = (mData && mData.title) ? mData.title : (currentMethodTitle || 'Способ не выбран');

    const requisite = (mData && mData.requisite) ? mData.requisite : '';
    if (invRequisite) {
      invRequisite.textContent = requisite || 'Реквизит не задан в настройках способа оплаты';
    }
    if (btnCopyRequisite) {
      btnCopyRequisite.disabled = !requisite;
    }

    clearNotice(invNotice);
    if (!requisite) {
      setNotice(
        invNotice,
        'Для выбранного способа реквизит не настроен, поэтому перевод оформить нельзя. Списание не производится — напишите в поддержку, чтобы выбрать другой способ.',
        'is-warn'
      );
    }

    if (viewForm) viewForm.classList.add('hidden');
    if (viewStub) viewStub.classList.add('hidden');
    if (viewInvoice) viewInvoice.classList.remove('hidden');

    let secondsLeft = 15 * 60;
    if (timerInterval) clearInterval(timerInterval);
    if (invTimer) invTimer.textContent = '15:00';
    timerInterval = setInterval(() => {
      secondsLeft--;
      if (secondsLeft <= 0) {
        clearInterval(timerInterval);
        timerInterval = null;
        if (invTimer) invTimer.textContent = 'Таймер остановлен';
        return;
      }
      const m = Math.floor(secondsLeft / 60).toString().padStart(2, '0');
      const s = (secondsLeft % 60).toString().padStart(2, '0');
      if (invTimer) invTimer.textContent = `${m}:${s}`;
    }, 1000);
  }

  async function tryCheckout(finalPrice) {
    const token = localStorage.getItem('unoauth_token') || sessionStorage.getItem('unoauth_token');
    const usernameInput = document.getElementById('pay-username-input');
    const guestUsername = usernameInput?.value?.trim() || undefined;

    const payload = {
      plan: currentPlan,
      days: currentDays,
      amount: finalPrice,
      currency: 'RUB',
      method: currentMethod || undefined,
      promoCode: promoAppliedCode || undefined,
      username: guestUsername
    };

    try {
      const res = await fetch('/api/checkout', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { 'Authorization': `Bearer ${token}` } : {})
        },
        body: JSON.stringify(payload)
      });

      let data = null;
      try { data = await res.json(); } catch (e) {}

      if (res.ok && data) {
        const url = data.checkout_url || data.checkoutUrl || data.payment_url ||
          data.paymentUrl || data.redirect || data.url;
        if (typeof url === 'string' && url) {
          return { kind: 'redirect', url };
        }
        return { kind: 'unavailable' };
      }

      if (data && data.code === 'PLATEGA_NOT_CONFIGURED') {
        return { kind: 'not_configured', message: data.error };
      }

      if (data && data.error) {
        return { kind: 'error', message: data.error };
      }

      if (res.status === 401 || res.status === 403) {
        return { kind: 'auth' };
      }

      return { kind: 'unavailable' };
    } catch (err) {
      return { kind: 'offline' };
    }
  }

  slideCommit = initSlideCommit({
    label: 'Проведите для оплаты',
    doneLabel: 'Перенаправление…',
    errorLabel: 'Ошибка оплаты',
    trackColor: '#151726',
    handleColor: '#ffffff',
    successColor: '#22c55e',
    dangerColor: '#e5484d',
    width: 280,
    height: 56,
    radius: 28,
    speed: 50,
    returnBounce: 0.35,
    landingDip: 0.026,
    holdMs: 1500,
    onConfirm: async () => {
      if (!currentMethod) {
        setNotice(payNotice, 'Способ оплаты не выбран. Выберите один из доступных способов слева.', 'is-warn');
        return { error: 'Выберите способ' };
      }

      const finalPrice = updateOrderCalculation();
      const result = await tryCheckout(finalPrice);

      if (result.kind === 'redirect') {
        setTimeout(() => {
          window.location.href = result.url;
        }, 350);
        return { success: true };
      }

      if (result.kind === 'not_configured') {
        setNotice(
          payNotice,
          result.message || 'Платёжный шлюз Platega еще не настроен. Укажите ключи в панели управления или .env',
          'is-warn'
        );
        syncStubSummary(finalPrice);
        setTimeout(() => {
          showStubView();
        }, 400);
        return { error: 'Шлюз не настроен' };
      }

      if (result.kind === 'error') {
        setNotice(payNotice, result.message, 'is-warn');
        return { error: result.message || 'Ошибка оплаты' };
      }

      if (result.kind === 'auth') {
        setNotice(
          payNotice,
          'Чтобы оформить заказ, войдите в аккаунт или укажите ваш логин для привязки подписки.',
          'is-warn'
        );
        return { error: 'Требуется логин' };
      }

      syncStubSummary(finalPrice);
      setTimeout(() => {
        showStubView();
      }, 400);
      return { success: true };
    },
    onDone: () => {},
    onError: () => {}
  });

  btnProceed?.addEventListener('click', () => {
    if (slideCommit) {
      slideCommit.commit();
    }
  });

  btnStubBack?.addEventListener('click', () => {
    showFormView();
  });

  btnStubInvoice?.addEventListener('click', () => {
    showInvoiceView();
  });

  btnFunpay?.addEventListener('click', () => {
    syncStubSummary();
    showStubView();
  });

  btnInvBack?.addEventListener('click', () => {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
    showFormView();
  });

  btnInvConfirm?.addEventListener('click', () => {
    const orderRef = invOrderId ? invOrderId.textContent : '';
    setNotice(
      invNotice,
      `Автоматической активации нет: заявка не отправляется сама. Перешлите чек и номер ${orderRef} в поддержку — лицензию включат вручную после проверки платежа.`,
      'is-info'
    );
  });

  btnCopyRequisite?.addEventListener('click', async () => {
    const mData = activeMethodsMap[currentMethod];
    const requisite = (mData && mData.requisite) ? mData.requisite : '';

    if (!requisite) {
      setNotice(invNotice, 'Реквизит для этого способа не настроен, копировать нечего. Списание не производится — обратитесь в поддержку.', 'is-warn');
      return;
    }

    try {
      await navigator.clipboard.writeText(requisite);
      setNotice(invNotice, 'Реквизит скопирован. Автоматической активации нет — после перевода отправьте чек в поддержку.', 'is-ok');
    } catch (err) {
      setNotice(invNotice, 'Не удалось скопировать автоматически. Выделите реквизит и скопируйте вручную.', 'is-warn');
    }
  });

  loadActivePaymentMethods();
}
