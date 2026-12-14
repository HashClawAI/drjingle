(() => {
  'use strict';

  const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  class SignalField {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.points = [];
      this.raf = 0;
      this.resize = this.resize.bind(this);
      this.draw = this.draw.bind(this);
      this.resize();
      this.spawn();
      window.addEventListener('resize', this.resize, { passive: true });
      this.raf = requestAnimationFrame(this.draw);
    }

    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.7);
      this.w = window.innerWidth;
      this.h = window.innerHeight;
      this.canvas.width = this.w * dpr;
      this.canvas.height = this.h * dpr;
      this.canvas.style.width = `${this.w}px`;
      this.canvas.style.height = `${this.h}px`;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.spawn();
    }

    spawn() {
      const count = Math.max(42, Math.min(92, Math.round(this.w / 18)));
      this.points = Array.from({ length: count }, (_, index) => ({
        x: Math.random() * this.w,
        y: Math.random() * this.h,
        r: Math.random() * 1.6 + 0.4,
        vx: (Math.random() - 0.5) * 0.18,
        vy: (Math.random() - 0.5) * 0.18,
        phase: Math.random() * Math.PI * 2,
        hot: index % 9 === 0,
      }));
    }

    draw() {
      const { ctx, w, h, points } = this;
      ctx.clearRect(0, 0, w, h);

      for (const point of points) {
        point.x += point.vx;
        point.y += point.vy;
        point.phase += 0.018;

        if (point.x < -20) point.x = w + 20;
        if (point.x > w + 20) point.x = -20;
        if (point.y < -20) point.y = h + 20;
        if (point.y > h + 20) point.y = -20;
      }

      for (let i = 0; i < points.length; i += 1) {
        for (let j = i + 1; j < points.length; j += 1) {
          const a = points[i];
          const b = points[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distance = Math.hypot(dx, dy);
          if (distance > 142) continue;
          const alpha = (1 - distance / 142) * 0.14;
          ctx.strokeStyle = `rgba(103, 232, 249, ${alpha})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }

      for (const point of points) {
        const glow = 0.3 + Math.sin(point.phase) * 0.18;
        ctx.fillStyle = point.hot
          ? `rgba(246, 193, 91, ${0.35 + glow})`
          : `rgba(103, 232, 249, ${0.24 + glow})`;
        ctx.beginPath();
        ctx.arc(point.x, point.y, point.r, 0, Math.PI * 2);
        ctx.fill();
      }

      this.raf = requestAnimationFrame(this.draw);
    }
  }

  function initReadProgress() {
    const bar = document.getElementById('dj-read-progress');
    const article = document.querySelector('.dj-article');
    if (!bar || !article) return;

    bar.classList.add('is-active');
    const update = () => {
      const top = article.getBoundingClientRect().top;
      const total = Math.max(article.offsetHeight - window.innerHeight, 1);
      const scrolled = Math.min(Math.max(-top, 0), total);
      bar.style.width = `${(scrolled / total) * 100}%`;
    };

    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update, { passive: true });
    update();
  }

  function initReveal() {
    const nodes = document.querySelectorAll('.dj-reveal');
    if (!nodes.length) return;

    if (prefersReduced || !('IntersectionObserver' in window)) {
      nodes.forEach((node) => node.classList.add('is-visible'));
      return;
    }

    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.12 });

    nodes.forEach((node) => observer.observe(node));
  }

  function initGlass() {
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const nav = document.querySelector('.dj-nav');
    const active = nav?.querySelector('.is-active');
    if (active && 'ResizeObserver' in window) {
      let target = active;
      const move = (link) => {
        target = link;
        nav.style.setProperty('--lens-x', link.offsetLeft + 'px');
        nav.style.setProperty('--lens-width', link.offsetWidth + 'px');
      };
      const reset = () => move(nav.querySelector(':focus-visible') || active);
      const resize = new ResizeObserver(() => move(target));
      nav.querySelectorAll('.dj-nav-item').forEach((link) => {
        resize.observe(link);
        link.addEventListener('pointerenter', (event) => {
          if (event.pointerType !== 'touch' && !motion.matches) move(link);
        });
        link.addEventListener('pointerdown', () => {
          if (!motion.matches) move(link);
        });
        link.addEventListener('focus', () => move(link));
      });
      nav.addEventListener('pointercancel', reset);
      nav.addEventListener('pointerleave', reset);
      nav.addEventListener('focusout', () => move(active));
      motion.addEventListener?.('change', reset);
      move(active);
      nav.classList.add('has-lens');
    }

    // Batch the specular highlight with painting. Nothing runs while idle.
    document.querySelectorAll('.dj-header-row, .dj-stat, .dj-hero-links .dj-btn').forEach((surface) => {
      let frame;
      surface.addEventListener('pointermove', (event) => {
        if (event.pointerType === 'touch' || motion.matches) return;
        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const x = event.clientX - surface.getBoundingClientRect().left;
          surface.style.setProperty('--glint-x', x + 'px');
        });
      });
      surface.addEventListener('pointerleave', () => {
        cancelAnimationFrame(frame);
        surface.style.removeProperty('--glint-x');
      });
    });
  }

  function boot() {
    const canvas = document.getElementById('dj-cosmos');
    if (canvas && !prefersReduced) new SignalField(canvas);
    initReadProgress();
    initGlass();
    initReveal();
    initShareBar();
  }

  function initShareBar() {
    document.querySelectorAll('[data-wechat-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const panel = btn.closest('[data-share-bar]')?.querySelector('.dj-wechat-qr');
        if (!panel || panel.id !== btn.getAttribute('aria-controls')) return;
        const open = panel.hasAttribute('hidden');
        panel.toggleAttribute('hidden', !open);
        btn.setAttribute('aria-expanded', String(open));
        if (open) panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
      });
    });

    document.querySelectorAll('[data-copy-link]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const url = btn.getAttribute('data-copy-link');
        if (!url) return;
        try {
          await navigator.clipboard.writeText(url);
        } catch {
          const input = document.createElement('input');
          input.value = url;
          document.body.appendChild(input);
          input.select();
          document.execCommand('copy');
          input.remove();
        }
        const bar = btn.closest('[data-share-bar]');
        const toast = bar?.querySelector('[data-copy-toast]');
        if (!toast) return;
        toast.hidden = false;
        window.setTimeout(() => {
          toast.hidden = true;
        }, 2200);
      });
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
