/**
 * UnoAuth Halloween Dynamic Effects & Interaction Engine
 * Implements Design Spells micro-interactions, atmospheric embers canvas,
 * bat flight dynamics, corner spiderwebs, and interactive Jack-o'-Lantern sound synthesizer.
 */
(function() {
  'use strict';

  const SPIDERWEB_SVG = `
    <svg viewBox="0 0 100 100" fill="none" stroke="rgba(255, 140, 0, 0.4)" stroke-width="0.8">
      <path d="M0,0 Q50,0 100,0 M0,0 Q0,50 0,100 M0,0 L100,100 M0,0 L70,100 M0,0 L100,70 M0,0 L40,100 M0,0 L100,40" />
      <path d="M20,0 Q20,20 0,20 M40,0 Q40,40 0,40 M60,0 Q60,60 0,60 M80,0 Q80,80 0,80 M100,0 Q100,100 0,100" />
      <circle cx="10" cy="10" r="1.5" fill="rgba(255, 107, 0, 0.6)" />
      <circle cx="35" cy="35" r="1.5" fill="rgba(255, 107, 0, 0.6)" />
    </svg>
  `;

  const BAT_SVG = `
    <svg width="34" height="20" viewBox="0 0 100 60" fill="#140f1f">
      <path d="M50,35 C40,15 20,5 0,20 C10,35 25,45 35,42 C30,48 20,55 10,55 C25,58 40,50 48,42 C50,45 50,45 52,42 C60,50 75,58 90,55 C80,55 70,48 65,42 C75,45 90,35 100,20 C80,5 60,15 50,35 Z" fill="#ff6b00" opacity="0.85"/>
      <circle cx="47" cy="32" r="2" fill="#fff" />
      <circle cx="53" cy="32" r="2" fill="#fff" />
    </svg>
  `;

  let isEnabled = false;
  let canvas = null;
  let ctx = null;
  let animFrameId = null;
  let particles = [];
  let bats = [];
  let audioCtx = null;

  // Sound Synthesizer via Web Audio API (Spooky ethereal chord)
  function playSpookyChime() {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      if (!audioCtx) audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') audioCtx.resume();

      const now = audioCtx.currentTime;
      // D minor arpeggio with ethereal vibrato
      const freqs = [293.66, 349.23, 440.0, 523.25, 587.33];

      freqs.forEach((freq, idx) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();

        osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);

        // Subtle pitch bend
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + idx * 0.08 + 0.6);

        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(1400, now);

        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.06 / (idx + 1), now + idx * 0.08 + 0.04);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 1.2);

        osc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 1.3);
      });
    } catch (e) {
      // Audio autoplay policy fallback
    }
  }

  // Particle & Bat Physics Loop
  function initCanvas() {
    if (document.getElementById('halloween-canvas')) return;

    canvas = document.createElement('canvas');
    canvas.id = 'halloween-canvas';
    document.body.appendChild(canvas);
    ctx = canvas.getContext('2d');

    function resize() {
      if (!canvas) return;
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    }
    resize();
    window.addEventListener('resize', resize);

    // Seed embers
    particles = [];
    const count = Math.min(45, Math.floor(window.innerWidth / 30));
    for (let i = 0; i < count; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size: Math.random() * 2.2 + 0.8,
        speedY: -(Math.random() * 0.6 + 0.2),
        speedX: (Math.random() - 0.5) * 0.4,
        alpha: Math.random() * 0.7 + 0.2,
        color: Math.random() > 0.35 ? '#ff7700' : (Math.random() > 0.5 ? '#9d4edd' : '#ff9500'),
        wobble: Math.random() * Math.PI * 2
      });
    }

    // Schedule bats
    bats = [];
    spawnBat();
    setInterval(() => {
      if (isEnabled && !document.hidden && bats.length < 3) {
        spawnBat();
      }
    }, 7000);

    render();
  }

  function spawnBat() {
    if (!canvas) return;
    const fromLeft = Math.random() > 0.5;
    bats.push({
      x: fromLeft ? -40 : canvas.width + 40,
      y: Math.random() * (canvas.height * 0.6) + 40,
      speedX: fromLeft ? (Math.random() * 2.5 + 2) : -(Math.random() * 2.5 + 2),
      amplitude: Math.random() * 30 + 15,
      frequency: Math.random() * 0.03 + 0.02,
      baseY: Math.random() * (canvas.height * 0.5) + 50,
      flap: 0,
      size: Math.random() * 0.4 + 0.8
    });
  }

  function render() {
    if (!isEnabled || !ctx || !canvas) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    // Render Embers
    for (let i = 0; i < particles.length; i++) {
      const p = particles[i];
      p.y += p.speedY;
      p.wobble += 0.02;
      p.x += p.speedX + Math.sin(p.wobble) * 0.3;

      if (p.y < -10) {
        p.y = canvas.height + 10;
        p.x = Math.random() * canvas.width;
      }

      ctx.save();
      ctx.globalAlpha = p.alpha * (0.6 + 0.4 * Math.sin(p.wobble));
      ctx.shadowBlur = 8;
      ctx.shadowColor = p.color;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Render Bats
    for (let i = bats.length - 1; i >= 0; i--) {
      const b = bats[i];
      b.x += b.speedX;
      b.flap += 0.25;
      b.y = b.baseY + Math.sin(b.x * b.frequency) * b.amplitude;

      ctx.save();
      ctx.translate(b.x, b.y);
      ctx.scale(b.speedX > 0 ? b.size : -b.size, b.size);
      ctx.globalAlpha = 0.85;

      // Draw stylized glowing silhouette bat
      ctx.fillStyle = '#ff6b00';
      ctx.shadowBlur = 10;
      ctx.shadowColor = '#ff6b00';
      const wingLift = Math.sin(b.flap) * 8;

      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.quadraticCurveTo(-12, -10 + wingLift, -24, 0 + wingLift);
      ctx.quadraticCurveTo(-14, 8, -6, 4);
      ctx.lineTo(0, 8);
      ctx.lineTo(6, 4);
      ctx.quadraticCurveTo(14, 8, 24, 0 + wingLift);
      ctx.quadraticCurveTo(12, -10 + wingLift, 0, 0);
      ctx.fill();

      // Glowing Eyes
      ctx.fillStyle = '#ffffff';
      ctx.shadowBlur = 4;
      ctx.shadowColor = '#ffffff';
      ctx.beginPath();
      ctx.arc(-2, 2, 1, 0, Math.PI * 2);
      ctx.arc(2, 2, 1, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Remove off-screen bats
      if (b.x < -80 || b.x > canvas.width + 80) {
        bats.splice(i, 1);
      }
    }

    animFrameId = requestAnimationFrame(render);
  }

  function burstEmbers(originX, originY) {
    if (!ctx || !canvas) return;
    for (let i = 0; i < 24; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 2;
      particles.push({
        x: originX,
        y: originY,
        size: Math.random() * 3 + 1.5,
        speedX: Math.cos(angle) * speed,
        speedY: Math.sin(angle) * speed - 1.5,
        alpha: 1,
        color: i % 2 === 0 ? '#ff7700' : '#c084fc',
        wobble: Math.random() * Math.PI
      });
    }
  }

  function injectSpiderwebs() {
    if (document.querySelector('.halloween-corner-web')) return;

    const webLeft = document.createElement('div');
    webLeft.className = 'halloween-corner-web left';
    webLeft.innerHTML = SPIDERWEB_SVG;

    const webRight = document.createElement('div');
    webRight.className = 'halloween-corner-web right';
    webRight.innerHTML = SPIDERWEB_SVG;

    document.body.appendChild(webLeft);
    document.body.appendChild(webRight);
  }

  function removeSpiderwebs() {
    document.querySelectorAll('.halloween-corner-web').forEach(el => el.remove());
  }

  function applyTheme(active) {
    isEnabled = active;
    const root = document.documentElement;
    const body = document.body;

    if (active) {
      root.classList.add('halloween-theme');
      body.classList.add('halloween-theme');
      injectSpiderwebs();
      initCanvas();
    } else {
      root.classList.remove('halloween-theme');
      body.classList.remove('halloween-theme');
      removeSpiderwebs();
      if (animFrameId) {
        cancelAnimationFrame(animFrameId);
        animFrameId = null;
      }
      if (canvas) {
        canvas.remove();
        canvas = null;
        ctx = null;
      }
    }
  }

  // Public Interface
  window.UnoHalloween = {
    isEnabled: () => isEnabled,
    enable: () => applyTheme(true),
    disable: () => applyTheme(false),
    toggle: async (saveToServer = false) => {
      const targetState = !isEnabled;
      applyTheme(targetState);
      localStorage.setItem('unoauth_halloween_active', targetState ? 'true' : 'false');

      if (saveToServer) {
        try {
          const res = await fetch('/api/admin/theme', {
            method: 'PUT',
            headers: {
              'Content-Type': 'application/json',
              'Authorization': `Bearer ${localStorage.getItem('unauth_token') || ''}`
            },
            body: JSON.stringify({ halloween: targetState })
          });
          return await res.json();
        } catch (e) {
          console.error('[Halloween] Failed to persist theme to server:', e);
        }
      }
      return { success: true, halloween: targetState };
    },
    burstEmbers,
    playSpookyChime,
    init: async () => {
      try {
        const res = await fetch('/api/public/theme');
        if (res.ok) {
          const data = await res.json();
          if (data && data.halloween) {
            applyTheme(true);
            return;
          }
        }
      } catch (err) {
        // Fallback to local storage if API call fails
      }

      if (localStorage.getItem('unoauth_halloween_active') === 'true') {
        applyTheme(true);
      }
    }
  };

  // Auto-init on DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => window.UnoHalloween.init());
  } else {
    window.UnoHalloween.init();
  }

})();
