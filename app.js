/* =========================================================
   DevFlow AI — app.js  (complete)
   Pure Vanilla JS. Data lives in the browser's localStorage.
   AI features call Google's Gemini API directly from the browser
   with YOUR key (saved in localStorage, never hardcoded).
   ========================================================= */
(() => {
  'use strict';

  /* ---------------------------------------------------------
0. CONFIG & CONSTANTS
     --------------------------------------------------------- */
  const CONFIG = {
    contactEmail: 'your.email@example.com',
    whatsappNumber: '', // Optional: country code + number without + or spaces, e.g. '923001234567'
    portfolioUrl: 'https://ghulam-shabeer-30zxjkf.gamma.site/',
    defaultFiverrUrl: 'https://www.fiverr.com/your_username',
    ownerName: 'Ghulam Shabeer',
    ownerHeadline: 'WordPress, WooCommerce & Frontend Developer',
    defaultModel: 'gemini-3.8-flash',
    geminiBase: 'https://generativelanguage.googleapis.com/v1beta/models/',
    maxActivity: 15
  };

  const KEYS = {
    theme: 'devflow_theme',
    posts: 'devflow_posts',
    jobs: 'devflow_jobs',
    projects: 'devflow_projects',
    activity: 'devflow_activity',
    profile: 'devflow_profile',
    settings: 'devflow_settings',
    geminiKey: 'devflow_gemini_key'
  };
  const BANNER_DISMISS_KEY = 'devflow_banner_dismissed';

  const TABS = ['dashboard', 'social', 'jobs', 'portfolio'];
  const POST_STATUSES = ['Draft', 'Approved'];
  const JOB_STATUSES = ['Draft', 'Applied', 'Interview'];
  const CATEGORIES = ['wordpress', 'woocommerce', 'frontend'];
  const CATEGORY_LABEL = { wordpress: 'WordPress', woocommerce: 'WooCommerce', frontend: 'Frontend' };
  const CATEGORY_EMOJI = { wordpress: '📰', woocommerce: '🛒', frontend: '⚡' };
  const CATEGORY_THUMB = { wordpress: 'b', woocommerce: 'a', frontend: 'c' };
  const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,59}$/;
  const RETIRED_MODEL_RE = /^gemini-(1\.|2\.0)/i;
  const KEY_RE = /^[A-Za-z0-9._-]{20,}$/;

  const DEFAULT_PROJECTS = [
    {
      id: 'demo-wordpress', title: 'Agency Business Website', category: 'wordpress', emoji: '📰', thumb: 'b',
      description: 'Modern company website with a custom theme, reusable Elementor sections and an easy editing experience for the client team.',
      tags: ['WordPress', 'Elementor', 'ACF', 'SEO'], url: 'https://example.com'
    },
    {
      id: 'demo-woocommerce', title: 'Custom WooCommerce Store', category: 'woocommerce', emoji: '🛒', thumb: 'a',
      description: 'Fast online shop with a streamlined checkout, product filters, secure payment gateway and optimized catalog pages.',
      tags: ['WooCommerce', 'PHP', 'Stripe', 'MySQL'], url: 'https://example.com'
    },
    {
      id: 'demo-realestate', title: 'Real Estate Listings Portal', category: 'wordpress', label: 'Real Estate', emoji: '🏡', thumb: 'd',
      description: 'Property listing site with advanced search filters, map view, agent profiles and inquiry forms built on custom post types.',
      tags: ['WordPress', 'Custom Post Types', 'Google Maps', 'Filters'], url: 'https://example.com'
    },
    {
      id: 'demo-landing', title: 'SaaS Landing Page', category: 'frontend', emoji: '⚡', thumb: 'c',
      description: 'Pixel-perfect, mobile-first landing page using semantic HTML, modern CSS and lightweight vanilla JavaScript.',
      tags: ['HTML5', 'CSS3', 'JavaScript', 'Responsive'], url: 'https://example.com'
    }
  ];

  /* ---------------------------------------------------------
1. UTILITIES
     --------------------------------------------------------- */
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const nowISO = () => new Date().toISOString();
  const clamp = (v, max) => String(v == null ? '' : v).slice(0, max);
  const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

  const esc = (v) =>
    String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const validISO = (v) => {
    const d = typeof v === 'string' ? new Date(v) : null;
    return d && !isNaN(d) ? d.toISOString() : nowISO();
  };
  const optionalISO = (v) => {
    const d = typeof v === 'string' && v ? new Date(v) : null;
    return d && !isNaN(d) ? d.toISOString() : '';
  };

  const formatDate = (iso) =>
    new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

  function timeAgo(iso) {
    const s = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return 'just now';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return d < 7 ? `${d}d ago` : formatDate(iso);
  }

  const pad2 = (n) => String(n).padStart(2, '0');
  const dateToStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayStr = () => dateToStr(new Date());
  const addDaysStr = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dateToStr(d); };
  const isDateStr = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !isNaN(new Date(v + 'T00:00:00'));
  const formatDay = (str) =>
    new Date(str + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  function normalizeUrl(raw) {
    let v = String(raw || '').trim();
    if (!v) return '';
    if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = 'https://' + v;
    try {
      const u = new URL(v);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : '';
    } catch (e) {
      return '';
    }
  }

  const isEmail = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  function setError(input, msg) {
    if (!input) return;
    const err = document.getElementById(input.id + '-error');
    if (err) err.textContent = msg;
    input.classList.add('is-invalid');
    input.setAttribute('aria-invalid', 'true');
  }
  function clearError(input) {
    if (!input) return;
    const err = document.getElementById(input.id + '-error');
    if (err) err.textContent = '';
    input.classList.remove('is-invalid');
    input.removeAttribute('aria-invalid');
  }
  function clearAllErrors(form) {
    $$('.is-invalid', form).forEach(clearError);
  }
  function clearErrorOnInput(form) {
    form.addEventListener('input', (e) => {
      if (e.target.classList && e.target.classList.contains('is-invalid')) clearError(e.target);
    });
  }

  const IMAGE_MAX_WIDTH = 600;
  const IMAGE_QUALITY = 0.8;
  const IMAGE_MAX_CHARS = 250000;

  const WEBP_SUPPORTED = (() => {
    try { return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'); }
    catch (e) { return false; }
  })();

  function resizeImageFile(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) { reject(new Error('Please choose an image file (PNG, JPG, WebP…).')); return; }
      if (file.size > 25 * 1024 * 1024) { reject(new Error('That image is over 25 MB. Please pick a smaller one.')); return; }

      const objectUrl = URL.createObjectURL(file);
      const img = new Image();

      img.onload = () => {
        URL.revokeObjectURL(objectUrl);
        try {
          const srcW = img.naturalWidth || img.width;
          const srcH = img.naturalHeight || img.height;
          if (!srcW || !srcH) throw new Error('Could not read this image.');

          const mime = WEBP_SUPPORTED ? 'image/webp' : 'image/jpeg';
          let scale = Math.min(1, IMAGE_MAX_WIDTH / srcW);
          let quality = IMAGE_QUALITY;

          for (let attempt = 0; attempt < 8; attempt++) {
            const w = Math.max(1, Math.round(srcW * scale));
            const h = Math.max(1, Math.round(srcH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); }
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(img, 0, 0, w, h);

            const out = canvas.toDataURL(mime, quality);
            if (out.length <= IMAGE_MAX_CHARS) { resolve(out); return; }

            if (quality > 0.5) quality = Math.max(0.5, +(quality - 0.1).toFixed(2));
            else scale *= 0.85;
          }
          throw new Error('This image is still too large after compression. Try a simpler one.');
        } catch (err) {
          reject(err);
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('This image format is not supported. Try PNG, JPG or WebP.'));
      };
      img.src = objectUrl;
    });
  }

  /* ---------------------------------------------------------
2. STORAGE LAYER + SANITIZERS
     --------------------------------------------------------- */
  const Store = {
    get(key, fallback) {
      try {
        const raw = localStorage.getItem(key);
        return raw ? JSON.parse(raw) : fallback;
      } catch (e) {
        return fallback;
      }
    },
    set(key, value) {
      try {
        localStorage.setItem(key, JSON.stringify(value));
        return true;
      } catch (e) {
        toast('Could not save. Browser storage may be full or blocked.', 'error', 4000);
        return false;
      }
    }
  };

  function getGeminiKey() {
    try { return (localStorage.getItem(KEYS.geminiKey) || '').trim(); } catch (e) { return ''; }
  }
  function setGeminiKey(key) {
    try { localStorage.setItem(KEYS.geminiKey, key); return true; }
    catch (e) { toast('Could not save the API key. Browser storage may be blocked.', 'error', 4000); return false; }
  }
  function removeGeminiKey() {
    try { localStorage.removeItem(KEYS.geminiKey); } catch (e) { /* ignore */ }
  }

  function sanitizeImage(v) {
    const s = typeof v === 'string' ? v : '';
    return /^data:image\/(jpeg|webp|png);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= 400000 ? s : '';
  }

  function sanitizePost(p) {
    if (!p || typeof p !== 'object') return null;
    const content = clamp(p.content, 3000).trim();
    if (!content) return null;
    return {
      id: clamp(p.id, 40) || uid(),
      title: clamp(p.title, 80),
      author: clamp(p.author, 60),
      headline: clamp(p.headline, 100),
      content,
      hashtags: clamp(p.hashtags, 200),
      image: sanitizeImage(p.image),
      target: oneOf(p.target, ['linkedin', 'facebook'], 'linkedin'),
      status: oneOf(p.status, POST_STATUSES, 'Draft'),
      scheduledFor: isDateStr(p.scheduledFor) ? p.scheduledFor : '',
      postedAt: optionalISO(p.postedAt),
      createdAt: validISO(p.createdAt),
      updatedAt: validISO(p.updatedAt)
    };
  }

  function sanitizeJob(j) {
    if (!j || typeof j !== 'object') return null;
    const company = clamp(j.company, 80).trim();
    const role = clamp(j.role, 80).trim();
    if (!company || !role) return null;
    const email = clamp(j.email, 120).trim();
    return {
      id: clamp(j.id, 40) || uid(),
      company,
      role,
      link: normalizeUrl(j.link),
      email: isEmail(email) ? email : '',
      status: oneOf(j.status, JOB_STATUSES, 'Draft'),
      subject: clamp(j.subject, 150),
      source: clamp(j.source, 4000),
      pitch: clamp(j.pitch, 5000),
      createdAt: validISO(j.createdAt),
      updatedAt: validISO(j.updatedAt)
    };
  }

  function sanitizeProject(p) {
    if (!p || typeof p !== 'object') return null;
    const title = clamp(p.title, 80).trim();
    if (!title) return null;
    const tags = (Array.isArray(p.tags) ? p.tags : [])
      .map((t) => clamp(t, 24).trim())
      .filter(Boolean)
      .slice(0, 8);
    return {
      id: clamp(p.id, 40) || uid(),
      title,
      category: oneOf(p.category, CATEGORIES, 'frontend'),
      label: clamp(p.label, 30),
      emoji: clamp(p.emoji, 8),
      thumb: oneOf(p.thumb, ['a', 'b', 'c', 'd'], ''),
      description: clamp(p.description, 300),
      tags,
      url: normalizeUrl(p.url),
      image: sanitizeImage(p.image)
    };
  }

  function sanitizeActivity(a) {
    if (!a || typeof a !== 'object') return null;
    const text = clamp(a.text, 200).trim();
    return text ? { id: clamp(a.id, 40) || uid(), text, ts: validISO(a.ts) } : null;
  }

  function sanitizeSettings(s) {
    const src = s && typeof s === 'object' ? s : {};
    const savedModel = String(src.geminiModel || '').trim();
    return {
      fiverrUrl: normalizeUrl(src.fiverrUrl) || CONFIG.defaultFiverrUrl,
      geminiModel: MODEL_RE.test(savedModel) && !RETIRED_MODEL_RE.test(savedModel) ? savedModel : CONFIG.defaultModel,
      bio: clamp(src.bio, 600).trim()
    };
  }

  const sanitizeList = (list, fn) => (Array.isArray(list) ? list.map(fn).filter(Boolean) : []);

  const state = {
    posts: [], jobs: [], projects: [], activity: [],
    profile: { author: '', headline: '' },
    settings: sanitizeSettings({})
  };

  function loadState() {
    state.posts = sanitizeList(Store.get(KEYS.posts, []), sanitizePost);
    state.jobs = sanitizeList(Store.get(KEYS.jobs, []), sanitizeJob);
    state.activity = sanitizeList(Store.get(KEYS.activity, []), sanitizeActivity).slice(0, CONFIG.maxActivity);

    const storedProjects = Store.get(KEYS.projects, null);
    if (storedProjects === null) {
      state.projects = sanitizeList(DEFAULT_PROJECTS, sanitizeProject);
      Store.set(KEYS.projects, state.projects);
    } else {
      state.projects = sanitizeList(storedProjects, sanitizeProject);
    }

    const prof = Store.get(KEYS.profile, {});
    state.profile = { author: clamp(prof && prof.author, 60), headline: clamp(prof && prof.headline, 100) };
    state.settings = sanitizeSettings(Store.get(KEYS.settings, {}));
  }

  function applyProfileLinks() {
    $$('.js-portfolio-link').forEach((a) => { a.href = CONFIG.portfolioUrl; });
    $$('.js-fiverr-link').forEach((a) => { a.href = state.settings.fiverrUrl; });
  }

  /* ---------------------------------------------------------
3. TOAST, CLIPBOARD, EXTERNAL LINKS
     --------------------------------------------------------- */
  function toast(message, type = 'success', duration = 2800) {
    const region = $('#toast-region');
    if (!region) return;
    while (region.children.length >= 4) region.firstElementChild.remove();

    const t = document.createElement('div');
    t.className = 'toast' + (type === 'success' ? '' : ' toast--' + type);
    t.textContent = message;
    region.appendChild(t);

    setTimeout(() => {
      t.classList.add('is-leaving');
      t.addEventListener('animationend', () => t.remove(), { once: true });
      setTimeout(() => t.remove(), 400);
    }, duration);
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) { /* fallback */ }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  function openExternal(url) {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* ---------------------------------------------------------
4. THEME (dark / light)
     --------------------------------------------------------- */
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#09090b' : '#4f46e5');
  }

  function toggleTheme() {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(KEYS.theme, next); } catch (e) { /* ignore */ }
  }

  /* ---------------------------------------------------------
5. NAVIGATION, MOBILE DRAWER, MODALS
     --------------------------------------------------------- */
  const sidebar = $('#sidebar');
  const overlay = $('#overlay');
  const menuBtn = $('#menu-btn');

  function openDrawer() {
    if (!sidebar || !overlay) return;
    sidebar.classList.add('is-open');
    overlay.hidden = false;
    document.body.classList.add('no-scroll');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeDrawer() {
    if (!sidebar || !overlay) return;
    sidebar.classList.remove('is-open');
    overlay.hidden = true;
    if (!$('.modal:not([hidden])')) document.body.classList.remove('no-scroll');
    if (menuBtn) menuBtn.setAttribute('aria-expanded', 'false');
  }

  function showTab(name, { focus = null, updateHash = true } = {}) {
    if (!TABS.includes(name)) name = 'dashboard';

    TABS.forEach((t) => {
      const panel = $('#tab-' + t);
      if (!panel) return;
      const active = t === name;
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    });

    $$('.nav-item[data-tab]').forEach((btn) => {
      const active = btn.dataset.tab === name;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    const panel = $('#tab-' + name);
    if (panel) {
      $('#page-title').textContent = panel.dataset.title;
      $('#page-subtitle').textContent = panel.dataset.subtitle;
      document.title = `${panel.dataset.title} · DevFlow AI`;
    }

    if (updateHash && location.hash !== '#' + name) {
      try { history.replaceState(null, '', '#' + name); } catch (e) { /* ignore */ }
    }

    closeDrawer();
    window.scrollTo({ top: 0 });
    if (focus) {
      const target = $(focus);
      if (target) setTimeout(() => target.focus(), 60);
    }
  }

  let lastFocused = null;
  const modalHooks = {};

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastFocused = document.activeElement;
    if (typeof modalHooks[id] === 'function') modalHooks[id]();
    modal.hidden = false;
    document.body.classList.add('no-scroll');
    const first = $('input, select, textarea', modal);
    if (first) setTimeout(() => first.focus(), 40);
  }

  function closeModal(modal) {
    if (!modal) return;
    modal.hidden = true;
    if (!$('.modal:not([hidden])') && !(sidebar && sidebar.classList.contains('is-open'))) {
      document.body.classList.remove('no-scroll');
    }
    if (lastFocused && lastFocused.focus) lastFocused.focus();
  }

  /* ---------------------------------------------------------
6. ACTIVITY FEED + DASHBOARD + REMINDER BANNER
     --------------------------------------------------------- */
  function logActivity(text) {
    state.activity.unshift({ id: uid(), text: clamp(text, 200), ts: nowISO() });
    state.activity = state.activity.slice(0, CONFIG.maxActivity);
    Store.set(KEYS.activity, state.activity);
    renderActivity();
  }

  function renderActivity() {
    const list = $('#recent-activity');
    const empty = $('#activity-empty');
    if (!list || !empty) return;
    list.innerHTML = state.activity
      .map(
        (a) => `<li class="activity-item">
          <span class="activity-item__dot" aria-hidden="true"></span>
          <span>${esc(a.text)}</span>
          <span class="activity-item__time">${esc(timeAgo(a.ts))}</span>
        </li>`
      )
      .join('');
    empty.hidden = state.activity.length > 0;
    const clearBtn = $('#clear-activity-btn');
    if (clearBtn) clearBtn.hidden = state.activity.length === 0;
  }

  function getDuePosts() {
    const today = todayStr();
    return state.posts
      .filter((p) => p.scheduledFor && !p.postedAt && p.scheduledFor <= today)
      .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
  }

  const postLabel = (p) => p.title || clamp(p.content, 60);

  function renderReminder() {
    const banner = $('#reminder-banner');
    const navBadge = $('#nav-social-badge');
    if (!banner || !navBadge) return;

    const today = todayStr();
    const due = getDuePosts();
    const waiting = due.filter((p) => p.status === 'Draft');
    const ready = due.filter((p) => p.status === 'Approved');

    navBadge.textContent = waiting.length;
    navBadge.hidden = waiting.length === 0;

    const signature = `${today}|${due.map((p) => p.id).join(',')}`;
    let dismissed = '';
    try { dismissed = sessionStorage.getItem(BANNER_DISMISS_KEY) || ''; } catch (e) { /* ignore */ }

    if (!due.length || dismissed === signature) {
      banner.hidden = true;
      return;
    }
    banner.dataset.signature = signature;

    const overdue = waiting.filter((p) => p.scheduledFor < today).length;
    let title;
    if (waiting.length) {
      title = `${plural(waiting.length, 'post')} ${waiting.length === 1 ? 'is' : 'are'} due today and waiting for your approval`;
      if (overdue) title += ` (${overdue} overdue)`;
      if (ready.length) title += ` · ${ready.length} approved and ready to publish`;
    } else {
      title = `${plural(ready.length, 'approved post')} ${ready.length === 1 ? 'is' : 'are'} ready to publish today`;
    }
    $('#reminder-title').textContent = title;

    const shown = due.slice(0, 4);
    $('#reminder-list').innerHTML =
      shown
        .map((p) => {
          const late = p.scheduledFor < today;
          return `<li class="reminder-item">
            <span class="reminder-item__text">
              <strong>${esc(postLabel(p))}</strong>
              <span class="badge ${p.status === 'Approved' ? 'badge--approved' : 'badge--draft'}">${esc(p.status)}</span>
              <span class="badge badge--due">${late ? 'Overdue · ' + esc(formatDay(p.scheduledFor)) : 'Due today'}</span>
            </span>
            <button class="btn btn--primary btn--sm" type="button" data-review-post="${esc(p.id)}">Review</button>
          </li>`;
        })
        .join('') +
      (due.length > shown.length ? `<li class="reminder-item__more">+${due.length - shown.length} more in the queue</li>` : '');

    banner.hidden = false;
  }

  function renderDashboard() {
    const tracked = state.jobs.length;
    const applied = state.jobs.filter((j) => j.status !== 'Draft').length;
    const interviews = state.jobs.filter((j) => j.status === 'Interview').length;
    const drafts = state.posts.filter((p) => p.status === 'Draft').length;
    const approved = state.posts.filter((p) => p.status === 'Approved').length;
    const dueCount = getDuePosts().length;
    const live = state.projects.filter((p) => p.url).length;

    $('#stat-jobs-applied').textContent = applied;
    $('#stat-jobs-hint').textContent = `${tracked} tracked in total`;
    $('#stat-drafts').textContent = drafts;
    $('#stat-drafts-hint').textContent = `${approved} approved${dueCount ? ' · ' + dueCount + ' due' : ''}`;
    $('#stat-projects').textContent = live;
    $('#stat-interviews').textContent = interviews;

    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    $('#greeting-text').textContent =
      `${greet}! You have ${plural(drafts, 'draft post')} waiting and ${plural(interviews, 'interview')} in your pipeline.`;

    const now = new Date();
    const dateEl = $('#today-date');
    dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    dateEl.setAttribute('datetime', todayStr());

    renderReminder();
  }

  /* ---------------------------------------------------------
7. GEMINI AI CLIENT + PROMPT TEMPLATES
     --------------------------------------------------------- */
  const makeError = (code, message) => {
    const e = new Error(message);
    e.code = code;
    return e;
  };

  async function geminiFetch(url, body) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 45000);
    try {
      return await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: ctrl.signal
      });
    } catch (err) {
      if (err && err.name === 'AbortError') throw makeError('TIMEOUT', 'Gemini took too long to respond. Please try again.');
      throw makeError('NETWORK', 'Network error. Check your internet connection and try again.');
    } finally {
      clearTimeout(timer);
    }
  }

  async function geminiHttpError(res) {
    let msg = '';
    try {
      const j = await res.json();
      msg = (j && j.error && j.error.message) || '';
    } catch (e) { /* ignore */ }

    if (res.status === 400 && /api key not valid|API_KEY_INVALID/i.test(msg)) {
      return makeError('BAD_KEY', 'Your Gemini API key looks invalid. Check it in AI & Profile Settings.');
    }
    if (res.status === 400) return makeError('BAD_REQUEST', `Gemini rejected the request${msg ? ': ' + msg.slice(0, 160) : '.'}`);
    if (res.status === 401 || res.status === 403) {
      return makeError('BAD_KEY', 'Gemini denied access. Check your API key, its restrictions and your region.');
    }
    if (res.status === 404) {
      return makeError('BAD_MODEL', `Model not found${msg ? ': ' + msg.slice(0, 200) : '.'} Check the model name in AI & Profile Settings.`);
    }
    if (res.status === 429) return makeError('QUOTA', 'Free quota or rate limit reached. Wait a minute and try again.');
    if (res.status >= 500) return makeError('SERVER', 'Gemini is temporarily unavailable. Please try again shortly.');
    return makeError('HTTP', `Gemini request failed (${res.status}).`);
  }

  async function callGemini(userPrompt, opts = {}) {
    const key = opts.key || getGeminiKey();
    if (!key) throw makeError('NO_KEY', 'Add your free Gemini API key in AI & Profile Settings first.');
    const model = opts.model || state.settings.geminiModel || CONFIG.defaultModel;
    if (!MODEL_RE.test(model)) throw makeError('BAD_MODEL', 'The Gemini model name is not valid.');

    const url = `${CONFIG.geminiBase}${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const canDisableThinking = /2\.5-flash/.test(model);

    const buildBody = (withThinkingOff) => {
      const body = {
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.8,
          maxOutputTokens: opts.maxTokens || 8192
        }
      };
      if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
      if (withThinkingOff) body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      return body;
    };

    let res = await geminiFetch(url, buildBody(canDisableThinking));
    if (!res.ok && res.status === 400 && canDisableThinking) {
      const peek = await res.clone().text();
      if (/thinking/i.test(peek)) res = await geminiFetch(url, buildBody(false));
    }
    if (!res.ok) throw await geminiHttpError(res);

    let data;
    try { data = await res.json(); } catch (e) { throw makeError('EMPTY', 'Gemini sent an unreadable answer. Try again.'); }

    if (data.promptFeedback && data.promptFeedback.blockReason) {
      throw makeError('BLOCKED', `Gemini blocked this request (${data.promptFeedback.blockReason}). Rephrase your text and try again.`);
    }
    const cand = data.candidates && data.candidates[0];
    const parts = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts : [];
    const text = parts.map((p) => (p && p.text) || '').join('').trim();
    if (!text) {
      throw makeError('EMPTY', cand && cand.finishReason === 'SAFETY'
        ? 'Gemini blocked the answer for safety reasons. Rephrase your text and try again.'
        : 'Gemini returned an empty answer. Please try again.');
    }
    return text;
  }

  async function runAi(btn, busyLabel, prompt, opts) {
    if (!getGeminiKey()) {
      toast('Add your free Gemini API key first.', 'info', 4000);
      openModal('settings-modal');
      return null;
    }
    const original = btn.textContent;
    btn.disabled = true;
    btn.textContent = busyLabel;
    try {
      return await callGemini(prompt, opts);
    } catch (err) {
      toast(err && err.message ? err.message : 'AI request failed.', 'error', 4500);
      return null;
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  }

  /* ---------------------------------------------------------
8. SOCIAL POST STUDIO
     --------------------------------------------------------- */
  let editingPostId = null;
  let postImageData = '';
  let lastPostAiText = '';

  function formatPostForCopy(content, hashtags) {
    const body = String(content || '').trim();
    const tags = String(hashtags || '').trim();
    if (!tags) return body;
    const normalizedTags = tags.split(/\s+/).filter(Boolean).join(' ');
    if (body.includes(normalizedTags)) return body;
    return body ? `${body}\n\n${normalizedTags}` : normalizedTags;
  }

  function updatePostPreviews() {
    const author = clamp($('#post-author')?.value, 60).trim() || state.profile.author || CONFIG.ownerName;
    const headline = clamp($('#post-headline')?.value, 100).trim() || state.profile.headline || CONFIG.ownerHeadline;
    const bodyText = formatPostForCopy($('#post-content')?.value || '', $('#post-hashtags')?.value || '') || 'Your post preview will appear here as you type.';
    const initial = (author[0] || 'G').toUpperCase();

    $('#li-avatar').textContent = initial;
    $('#fb-avatar').textContent = initial;
    $('#li-name').textContent = author;
    $('#fb-name').textContent = author;
    $('#li-headline').textContent = headline;
    $('#li-body').textContent = bodyText;
    $('#fb-body').textContent = bodyText;

    const showImg = Boolean(postImageData);
    $('#li-media').hidden = !showImg;
    $('#fb-media').hidden = !showImg;
    if (showImg) {
      $('#li-image').src = postImageData;
      $('#fb-image').src = postImageData;
    }

    const len = ($('#post-content')?.value || '').length;
    const countEl = $('#char-count');
    if (countEl) countEl.textContent = len;
  }

  function setPostImage(dataUrl) {
    postImageData = sanitizeImage(dataUrl);
    const box = $('#post-image-box');
    const prev = $('#post-image-preview');
    if (box && prev) {
      box.hidden = !postImageData;
      if (postImageData) prev.src = postImageData;
    }
    updatePostPreviews();
  }

  function resetPostEditor() {
    editingPostId = null;
    lastPostAiText = '';
    const form = $('#post-form');
    if (form) {
      form.reset();
      clearAllErrors(form);
    }
    const undo = $('#post-ai-undo');
    if (undo) undo.hidden = true;
    const badge = $('#post-status-badge');
    if (badge) {
      badge.textContent = 'Draft';
      badge.className = 'badge badge--draft';
    }
    setPostImage('');
    updatePostPreviews();
  }

  function savePostFromEditor(forceStatus = null) {
    const contentInput = $('#post-content');
    clearError(contentInput);
    const content = clamp(contentInput?.value, 3000).trim();
    if (!content) {
      setError(contentInput, 'Please write or generate post content first.');
      contentInput?.focus();
      return null;
    }

    const status = forceStatus || oneOf($('#post-status')?.value, POST_STATUSES, 'Draft');
    const author = clamp($('#post-author')?.value, 60).trim() || CONFIG.ownerName;
    const headline = clamp($('#post-headline')?.value, 100).trim() || CONFIG.ownerHeadline;
    state.profile = { author, headline };
    Store.set(KEYS.profile, state.profile);

    const scheduleVal = $('#post-schedule')?.value || '';
    const now = nowISO();
    const existingIdx = editingPostId ? state.posts.findIndex((p) => p.id === editingPostId) : -1;
    const existing = existingIdx >= 0 ? state.posts[existingIdx] : null;

    const record = sanitizePost({
      id: existing ? existing.id : uid(),
      title: clamp($('#post-title')?.value, 80).trim(),
      author,
      headline,
      content,
      hashtags: clamp($('#post-hashtags')?.value, 200).trim(),
      image: postImageData,
      target: oneOf($('#post-copy-target')?.value, ['linkedin', 'facebook'], 'linkedin'),
      status,
      scheduledFor: isDateStr(scheduleVal) ? scheduleVal : '',
      postedAt: existing ? existing.postedAt : '',
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now
    });

    if (!record) return null;
    if (existingIdx >= 0) state.posts[existingIdx] = record;
    else state.posts.unshift(record);

    editingPostId = record.id;
    Store.set(KEYS.posts, state.posts);
    const badge = $('#post-status-badge');
    if (badge) {
      badge.textContent = record.status;
      badge.className = 'badge ' + (record.status === 'Approved' ? 'badge--approved' : 'badge--draft');
    }
    logActivity(`${record.status === 'Approved' ? 'Approved' : 'Saved'} post: ${postLabel(record)}`);
    renderPostsAndQueue();
    renderDashboard();
    return record;
  }

  async function copyAndOpenPlatform(platform, textOverride = null, hasImage = false) {
    const finalText = textOverride != null
      ? textOverride
      : formatPostForCopy($('#post-content')?.value || '', $('#post-hashtags')?.value || '');

    if (!finalText.trim()) {
      toast('Write or generate a post first before copying.', 'info');
      return;
    }

    const copied = await copyText(finalText);
    const isLI = platform === 'linkedin';
    const url = isLI ? 'https://www.linkedin.com/feed/?shareActive=true' : 'https://www.facebook.com/';
    const label = isLI ? 'LinkedIn' : 'Facebook';
    openExternal(url);

    const imgNote = hasImage || postImageData ? ' Remember to attach your image.' : '';
    toast(
      copied
        ? `Copied for ${label}! Opening ${label} — paste with Ctrl+V.${imgNote}`
        : `Opening ${label} — copy your post and paste with Ctrl+V.${imgNote}`,
      copied ? 'success' : 'info',
      4200
    );
  }

  function loadPostIntoEditor(id) {
    const p = state.posts.find((item) => item.id === id);
    if (!p) return;
    editingPostId = p.id;
    $('#post-title').value = p.title || '';
    $('#post-author').value = p.author || state.profile.author || CONFIG.ownerName;
    $('#post-headline').value = p.headline || state.profile.headline || CONFIG.ownerHeadline;
    $('#post-content').value = p.content;
    $('#post-hashtags').value = p.hashtags || '';
    $('#post-schedule').value = p.scheduledFor || '';
    $('#post-status').value = p.status;
    $('#post-copy-target').value = p.target || 'linkedin';

    const badge = $('#post-status-badge');
    if (badge) {
      badge.textContent = p.status;
      badge.className = 'badge ' + (p.status === 'Approved' ? 'badge--approved' : 'badge--draft');
    }
    setPostImage(p.image || '');
    updatePostPreviews();
    showTab('social', { focus: '#post-content' });
  }

  function renderPostRow(p, inQueue = false) {
    const formatted = formatPostForCopy(p.content, p.hashtags);
    const targetLabel = p.target === 'facebook' ? 'Facebook' : 'LinkedIn';
    return `<li class="item-row" data-post-id="${esc(p.id)}">
      <div class="item-row__main">
        <div class="item-row__top">
          <strong>${esc(postLabel(p))}</strong>
          <span class="badge ${p.status === 'Approved' ? 'badge--approved' : 'badge--draft'}">${esc(p.status)}</span>
          ${p.scheduledFor ? `<span class="badge badge--due">${esc(formatDay(p.scheduledFor))}</span>` : ''}
          ${p.postedAt ? `<span class="badge badge--approved">Posted</span>` : ''}
        </div>
        <p class="item-row__snippet">${esc(clamp(p.content, 160))}</p>
        ${p.hashtags ? `<small class="muted">${esc(p.hashtags)}</small>` : ''}
      </div>
      <div class="item-row__actions">
        <button class="btn btn--secondary btn--sm" type="button" data-post-copy-open="${esc(p.id)}" data-post-target="${esc(p.target)}">Copy &amp; Open ${esc(targetLabel)}</button>
        <button class="btn btn--ghost btn--sm" type="button" data-post-edit="${esc(p.id)}">Edit</button>
        ${inQueue && !p.postedAt ? `<button class="btn btn--primary btn--sm" type="button" data-post-mark-posted="${esc(p.id)}">Mark Posted</button>` : ''}
        <button class="btn btn--ghost btn--sm" type="button" data-post-delete="${esc(p.id)}">Delete</button>
      </div>
    </li>`;
  }

  function renderPostsAndQueue() {
    const queueList = $('#queue-list');
    const queueEmpty = $('#queue-empty');
    const queueCount = $('#queue-count');
    const queued = state.posts.filter((p) => Boolean(p.scheduledFor) && !p.postedAt);
    if (queueCount) queueCount.textContent = queued.length;
    if (queueList) queueList.innerHTML = queued.map((p) => renderPostRow(p, true)).join('');
    if (queueEmpty) queueEmpty.hidden = queued.length > 0;

    const filterVal = $('#post-filter')?.value || 'all';
    const filtered = state.posts.filter((p) => filterVal === 'all' || p.status === filterVal);
    const postsList = $('#posts-list');
    const postsEmpty = $('#posts-empty');
    if (postsList) postsList.innerHTML = filtered.map((p) => renderPostRow(p, false)).join('');
    if (postsEmpty) postsEmpty.hidden = filtered.length > 0;
  }

  /* ---------------------------------------------------------
9. JOB & GMAIL TRACKER
     --------------------------------------------------------- */
  let editingJobId = null;
  let lastJobAiText = '';

  function resetJobForm() {
    editingJobId = null;
    lastJobAiText = '';
    const form = $('#job-form');
    if (form) {
      form.reset();
      clearAllErrors(form);
    }
    const undo = $('#job-ai-undo');
    if (undo) undo.hidden = true;
    const title = $('#job-form-title');
    if (title) title.textContent = 'Add Job Application';
    const badge = $('#job-status-badge');
    if (badge) {
      badge.textContent = 'Draft';
      badge.className = 'badge badge--draft';
    }
    const cnt = $('#pitch-count');
    if (cnt) cnt.textContent = '0';
  }

  function renderJobs() {
    const q = ($('#job-search')?.value || '').trim().toLowerCase();
    const st = $('#job-filter')?.value || 'all';
    const list = state.jobs.filter((j) => {
      const matchStatus = st === 'all' || j.status === st;
      const matchQuery = !q || j.company.toLowerCase().includes(q) || j.role.toLowerCase().includes(q);
      return matchStatus && matchQuery;
    });

    const countEl = $('#jobs-count');
    if (countEl) countEl.textContent = list.length;

    const jobsList = $('#jobs-list');
    const jobsEmpty = $('#jobs-empty');
    if (!jobsList || !jobsEmpty) return;

    jobsList.innerHTML = list
      .map((j) => {
        const badgeClass = j.status === 'Interview' ? 'badge--approved' : 'badge--draft';
        return `<li class="item-row">
          <div class="item-row__main">
            <div class="item-row__top">
              <strong>${esc(j.company)} — ${esc(j.role)}</strong>
              <span class="badge ${badgeClass}">${esc(j.status)}</span>
            </div>
            ${j.subject ? `<p class="item-row__snippet"><strong>Subject:</strong> ${esc(j.subject)}</p>` : ''}
            ${j.pitch ? `<p class="item-row__snippet">${esc(clamp(j.pitch, 150))}</p>` : ''}
          </div>
          <div class="item-row__actions">
            ${j.link ? `<a class="btn btn--ghost btn--sm" href="${esc(j.link)}" target="_blank" rel="noopener noreferrer">Job Link ↗</a>` : ''}
            <button class="btn btn--secondary btn--sm" type="button" data-job-edit="${esc(j.id)}">Edit</button>
            <button class="btn btn--ghost btn--sm" type="button" data-job-delete="${esc(j.id)}">Delete</button>
          </div>
        </li>`;
      })
      .join('');
    jobsEmpty.hidden = list.length > 0;
  }

  /* ---------------------------------------------------------
10. PORTFOLIO SHOWCASE
     --------------------------------------------------------- */
  let activeProjectFilter = 'all';
  let projectImageData = '';

  function setProjectImage(dataUrl) {
    projectImageData = sanitizeImage(dataUrl);
    const box = $('#project-image-box');
    const prev = $('#project-image-preview');
    if (box && prev) {
      box.hidden = !projectImageData;
      if (projectImageData) prev.src = projectImageData;
    }
  }

  function renderProjects() {
    const grid = $('#projects-grid');
    const empty = $('#projects-empty');
    if (!grid || !empty) return;

    const items = state.projects.filter((p) => activeProjectFilter === 'all' || p.category === activeProjectFilter);
    grid.innerHTML = items
      .map((p) => {
        const badgeText = p.label || CATEGORY_LABEL[p.category] || 'Project';
        const emoji = p.emoji || CATEGORY_EMOJI[p.category] || '⚡';
        const thumbClass = p.thumb ? ` project-card__thumb--${esc(p.thumb)}` : '';
        const tagsHtml = (p.tags || []).map((t) => `<span class="tag">${esc(t)}</span>`).join('');
        return `<article class="project-card">
          <div class="project-card__thumb${thumbClass}">
            ${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)}" />` : `<span aria-hidden="true">${esc(emoji)}</span>`}
          </div>
          <div class="project-card__body">
            <span class="pill">${esc(badgeText)}</span>
            <h3>${esc(p.title)}</h3>
            <p>${esc(p.description)}</p>
            <div class="tags">${tagsHtml}</div>
            <div class="btn-row">
              ${p.url ? `<a class="btn btn--secondary btn--sm" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">View Live Site ↗</a>` : ''}
              <button class="btn btn--ghost btn--sm" type="button" data-project-edit="${esc(p.id)}">Edit</button>
              <button class="btn btn--ghost btn--sm" type="button" data-project-delete="${esc(p.id)}">Delete</button>
            </div>
          </div>
        </article>`;
      })
      .join('');
    empty.hidden = items.length > 0;
  }

  function openProjectEditor(project = null) {
    const form = $('#project-form');
    if (form) {
      form.reset();
      clearAllErrors(form);
    }
    $('#project-modal-title').textContent = project ? 'Edit Project' : 'Add Project';
    $('#project-id').value = project ? project.id : '';
    $('#project-title').value = project ? project.title : '';
    $('#project-category').value = project ? project.category : 'wordpress';
    $('#project-label').value = project ? project.label || '' : '';
    $('#project-url').value = project ? project.url || '' : '';
    $('#project-tags').value = project ? (project.tags || []).join(', ') : '';
    $('#project-desc').value = project ? project.description || '' : '';
    setProjectImage(project ? project.image || '' : '');
    openModal('project-modal');
  }

  /* ---------------------------------------------------------
11. CONTACT / HIRE ME MODAL
     --------------------------------------------------------- */
  const hireForm = $('#hire-form');
  const hireChannels = $('#hire-channels');
  const hirePreview = $('#hire-preview');
  let lastHirePayload = null;

  function resetHireModal() {
    if (!hireForm) return;
    hireForm.hidden = false;
    hireForm.reset();
    clearAllErrors(hireForm);
    if (hireChannels) hireChannels.hidden = true;
    if (hirePreview) hirePreview.textContent = '';
    lastHirePayload = null;
  }

  function formatHireMessage(data) {
    return [
      `Hi ${CONFIG.ownerName},`,
      '',
      `Name: ${data.name}`,
      data.email ? `Email: ${data.email}` : null,
      `Project Type: ${data.project}`,
      data.budget ? `Timeline / Budget: ${data.budget}` : null,
      '',
      'Message:',
      data.message
    ].filter((line) => line !== null).join('\n');
  }

  if (hireForm) {
    clearErrorOnInput(hireForm);
    modalHooks['hire-modal'] = resetHireModal;

    hireForm.addEventListener('submit', (e) => {
      e.preventDefault();
      clearAllErrors(hireForm);

      const nameInput = $('#hire-name');
      const emailInput = $('#hire-email');
      const projectSelect = $('#hire-project');
      const budgetInput = $('#hire-budget');
      const msgInput = $('#hire-message');

      const name = clamp(nameInput?.value, 80).trim();
      const email = clamp(emailInput?.value, 120).trim();
      const project = clamp(projectSelect?.value, 80) || 'Custom / Other';
      const budget = clamp(budgetInput?.value, 80).trim();
      const message = clamp(msgInput?.value, 2000).trim();

      let valid = true;
      if (!name) {
        setError(nameInput, 'Please enter your name.');
        valid = false;
      }
      if (email && !isEmail(email)) {
        setError(emailInput, 'Please enter a valid email address or leave it blank.');
        valid = false;
      }
      if (!message) {
        setError(msgInput, 'Please write a short message about your project.');
        valid = false;
      }
      if (!valid) return;

      const text = formatHireMessage({ name, email, project, budget, message });
      lastHirePayload = { name, email, project, budget, message, text };

      if (hirePreview) hirePreview.textContent = text;
      hireForm.hidden = true;
      if (hireChannels) hireChannels.hidden = false;
      logActivity(`Prepared inquiry form for ${name} (${project})`);
    });
  }

  $('#hire-back-btn')?.addEventListener('click', () => {
    if (hireChannels) hireChannels.hidden = true;
    if (hireForm) hireForm.hidden = false;
  });

  $('#hire-copy-btn')?.addEventListener('click', async () => {
    if (!lastHirePayload) return;
    const ok = await copyText(lastHirePayload.text);
    toast(ok ? 'Inquiry message copied to clipboard.' : 'Could not copy automatically.', ok ? 'success' : 'error');
  });

  $('#hire-via-gmail')?.addEventListener('click', () => {
    if (!lastHirePayload) return;
    const to = isEmail(CONFIG.contactEmail) ? encodeURIComponent(CONFIG.contactEmail) : '';
    const subject = encodeURIComponent(`${lastHirePayload.project} — Inquiry from ${lastHirePayload.name}`);
    const body = encodeURIComponent(lastHirePayload.text);
    openExternal(`https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${subject}&body=${body}`);
    toast('Opening Gmail compose in a new tab…');
  });

  $('#hire-via-whatsapp')?.addEventListener('click', async () => {
    if (!lastHirePayload) return;
    const digits = String(CONFIG.whatsappNumber || '').replace(/\D+/g, '');
    if (!digits || digits.length < 8) {
      const ok = await copyText(lastHirePayload.text);
      toast(
        ok
          ? 'Message copied! Add CONFIG.whatsappNumber in app.js for direct WhatsApp chat.'
          : 'Add CONFIG.whatsappNumber in app.js to open WhatsApp directly.',
        'info',
        4500
      );
      return;
    }
    openExternal(`https://wa.me/${encodeURIComponent(digits)}?text=${encodeURIComponent(lastHirePayload.text)}`);
    toast('Opening WhatsApp with your message…');
  });

  $('#hire-via-linkedin')?.addEventListener('click', async () => {
    if (!lastHirePayload) return;
    const ok = await copyText(lastHirePayload.text);
    openExternal('https://www.linkedin.com/feed/');
    toast(
      ok ? 'Message copied! Opening LinkedIn — paste with Ctrl+V.' : 'Opening LinkedIn — paste with Ctrl+V.',
      ok ? 'success' : 'info',
      4000
    );
  });

  $('#hire-via-facebook')?.addEventListener('click', async () => {
    if (!lastHirePayload) return;
    const ok = await copyText(lastHirePayload.text);
    openExternal('https://www.facebook.com/');
    toast(
      ok ? 'Message copied! Opening Facebook — paste with Ctrl+V.' : 'Opening Facebook — paste with Ctrl+V.',
      ok ? 'success' : 'info',
      4000
    );
  });

  /* ---------------------------------------------------------
12. SMART PROMPT GENERATOR (+ AI)
     --------------------------------------------------------- */
  function buildStructuredPrompt() {
    const type = $('#prompt-type')?.value || 'landing';
    const stack = clamp($('#prompt-stack')?.value, 160).trim() || 'WordPress, Elementor, WooCommerce, Vanilla JS';
    const goal = clamp($('#prompt-goal')?.value, 1000).trim() || 'Build a fast, responsive, conversion-focused result.';

    const templates = {
      landing: `Act as a senior frontend & WordPress UI engineer. Stack: ${stack}.\nGoal: ${goal}\nDeliver clean, accessible, responsive code with zero bloat and clear step-by-step setup instructions.`,
      bugfix: `Act as a web QA & debugging specialist. Stack: ${stack}.\nIssue/Goal: ${goal}\nProvide root causes, exact fixes, edge cases, and a quick QA verification checklist.`,
      speed: `Act as a WordPress & WooCommerce performance engineer. Stack: ${stack}.\nTarget: ${goal}\nGive actionable speed optimizations (caching, assets, database, Core Web Vitals) without breaking functionality.`,
      proposal: `Write a clear, concise, results-focused freelance pitch from ${CONFIG.ownerName} (${CONFIG.ownerHeadline}).\nContext: ${stack}\nClient need: ${goal}\nKeep it under 180 words and end with a clear next step.`
    };
    return templates[type] || templates.landing;
  }

  /* ---------------------------------------------------------
13. AI & PROFILE SETTINGS
     --------------------------------------------------------- */
  function syncSettingsModal() {
    const keyInput = $('#settings-key');
    const modelInput = $('#settings-model');
    const fiverrInput = $('#settings-fiverr');
    const bioInput = $('#settings-bio');
    const statusText = $('#key-status-text');

    if (keyInput) {
      keyInput.value = '';
      clearError(keyInput);
    }
    if (modelInput) {
      modelInput.value = state.settings.geminiModel || CONFIG.defaultModel;
      clearError(modelInput);
    }
    if (fiverrInput) {
      fiverrInput.value = state.settings.fiverrUrl || CONFIG.defaultFiverrUrl;
      clearError(fiverrInput);
    }
    if (bioInput) bioInput.value = state.settings.bio || '';

    const savedKey = getGeminiKey();
    if (statusText) {
      statusText.textContent = savedKey
        ? `✓ A key is saved in this browser (ends with …${savedKey.slice(-4)}).`
        : 'No API key saved yet.';
    }
  }

  modalHooks['settings-modal'] = syncSettingsModal;

  /* ---------------------------------------------------------
14. EXPORT / IMPORT JSON BACKUP
     --------------------------------------------------------- */
  function exportBackup() {
    const payload = {
      app: 'DevFlow AI',
      exportedAt: nowISO(),
      posts: state.posts,
      jobs: state.jobs,
      projects: state.projects,
      activity: state.activity,
      profile: state.profile,
      settings: state.settings
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devflow-backup-${todayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Backup exported (JSON).');
  }

  function importBackupFile(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result || '{}'));
        state.posts = sanitizeList(data.posts, sanitizePost);
        state.jobs = sanitizeList(data.jobs, sanitizeJob);
        if (Array.isArray(data.projects)) state.projects = sanitizeList(data.projects, sanitizeProject);
        state.activity = sanitizeList(data.activity, sanitizeActivity).slice(0, CONFIG.maxActivity);
        if (data.profile) {
          state.profile = {
            author: clamp(data.profile.author, 60),
            headline: clamp(data.profile.headline, 100)
          };
        }
        state.settings = sanitizeSettings(data.settings);

        Store.set(KEYS.posts, state.posts);
        Store.set(KEYS.jobs, state.jobs);
        Store.set(KEYS.projects, state.projects);
        Store.set(KEYS.activity, state.activity);
        Store.set(KEYS.profile, state.profile);
        Store.set(KEYS.settings, state.settings);

        applyProfileLinks();
        renderDashboard();
        renderPostsAndQueue();
        renderJobs();
        renderProjects();
        renderActivity();
        toast('Backup imported successfully.');
      } catch (e) {
        toast('Invalid JSON backup file.', 'error', 4000);
      }
    };
    reader.readAsText(file);
  }

  /* ---------------------------------------------------------
15. INIT + WELCOME NOTE + EVENT LISTENERS
     --------------------------------------------------------- */
  function showWelcomeNote() {
    const note = $('#welcome-note');
    if (!note) return;
    const name = state.profile.author || CONFIG.ownerName;
    const titleEl = $('#welcome-note-title');
    if (titleEl) titleEl.textContent = `Welcome back, ${name}`;
    note.hidden = false;

    const dismiss = () => {
      if (note.hidden || note.classList.contains('is-hiding')) return;
      note.classList.add('is-hiding');
      setTimeout(() => { note.hidden = true; note.classList.remove('is-hiding'); }, 300);
    };

    $('#welcome-note-close')?.addEventListener('click', dismiss, { once: true });
    setTimeout(dismiss, 2400);
  }

  function bindEvents() {
    menuBtn?.addEventListener('click', openDrawer);
    $('#sidebar-close')?.addEventListener('click', closeDrawer);
    overlay?.addEventListener('click', closeDrawer);

    $$('.nav-item[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => showTab(btn.dataset.tab));
    });

    $$('[data-goto]').forEach((btn) => {
      btn.addEventListener('click', () => showTab(btn.dataset.goto, { focus: btn.dataset.focus || null }));
    });

    $('#theme-toggle')?.addEventListener('click', toggleTheme);

    $$('[data-open-modal]').forEach((btn) => {
      btn.addEventListener('click', () => openModal(btn.dataset.openModal));
    });

    document.addEventListener('click', (e) => {
      const closeTarget = e.target.closest('[data-close-modal]');
      if (closeTarget) {
        closeModal(closeTarget.closest('.modal'));
        return;
      }

      const reviewBtn = e.target.closest('[data-review-post]');
      if (reviewBtn) {
        loadPostIntoEditor(reviewBtn.dataset.reviewPost);
        return;
      }

      const copyOpenBtn = e.target.closest('[data-post-copy-open]');
      if (copyOpenBtn) {
        const p = state.posts.find((item) => item.id === copyOpenBtn.dataset.postCopyOpen);
        if (p) copyAndOpenPlatform(copyOpenBtn.dataset.postTarget || p.target || 'linkedin', formatPostForCopy(p.content, p.hashtags), Boolean(p.image));
        return;
      }

      const postEditBtn = e.target.closest('[data-post-edit]');
      if (postEditBtn) {
        loadPostIntoEditor(postEditBtn.dataset.postEdit);
        return;
      }

      const postMarkBtn = e.target.closest('[data-post-mark-posted]');
      if (postMarkBtn) {
        const p = state.posts.find((item) => item.id === postMarkBtn.dataset.postMarkPosted);
        if (p) {
          p.postedAt = nowISO();
          p.updatedAt = nowISO();
          Store.set(KEYS.posts, state.posts);
          logActivity(`Marked post as posted: ${postLabel(p)}`);
          renderPostsAndQueue();
          renderDashboard();
          toast('Marked as posted.');
        }
        return;
      }

      const postDelBtn = e.target.closest('[data-post-delete]');
      if (postDelBtn) {
        state.posts = state.posts.filter((item) => item.id !== postDelBtn.dataset.postDelete);
        Store.set(KEYS.posts, state.posts);
        if (editingPostId === postDelBtn.dataset.postDelete) resetPostEditor();
        renderPostsAndQueue();
        renderDashboard();
        toast('Post deleted.');
        return;
      }

      const jobEditBtn = e.target.closest('[data-job-edit]');
      if (jobEditBtn) {
        const j = state.jobs.find((item) => item.id === jobEditBtn.dataset.jobEdit);
        if (j) {
          editingJobId = j.id;
          $('#job-form-title').textContent = 'Edit Job Application';
          $('#job-company').value = j.company;
          $('#job-role').value = j.role;
          $('#job-status').value = j.status;
          $('#job-link').value = j.link || '';
          $('#job-email').value = j.email || '';
          $('#job-source').value = j.source || '';
          $('#job-subject').value = j.subject || '';
          $('#job-pitch').value = j.pitch || '';
          const badge = $('#job-status-badge');
          if (badge) {
            badge.textContent = j.status;
            badge.className = 'badge ' + (j.status === 'Interview' ? 'badge--approved' : 'badge--draft');
          }
          $('#pitch-count').textContent = (j.pitch || '').length;
          showTab('jobs', { focus: '#job-company' });
        }
        return;
      }

      const jobDelBtn = e.target.closest('[data-job-delete]');
      if (jobDelBtn) {
        state.jobs = state.jobs.filter((item) => item.id !== jobDelBtn.dataset.jobDelete);
        Store.set(KEYS.jobs, state.jobs);
        if (editingJobId === jobDelBtn.dataset.jobDelete) resetJobForm();
        renderJobs();
        renderDashboard();
        toast('Job removed.');
        return;
      }

      const projEditBtn = e.target.closest('[data-project-edit]');
      if (projEditBtn) {
        const pr = state.projects.find((item) => item.id === projEditBtn.dataset.projectEdit);
        if (pr) openProjectEditor(pr);
        return;
      }

      const projDelBtn = e.target.closest('[data-project-delete]');
      if (projDelBtn) {
        state.projects = state.projects.filter((item) => item.id !== projDelBtn.dataset.projectDelete);
        Store.set(KEYS.projects, state.projects);
        renderProjects();
        renderDashboard();
        toast('Project removed.');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openMod = $('.modal:not([hidden])');
        if (openMod) closeModal(openMod);
        else closeDrawer();
      }
    });

    $('#clear-activity-btn')?.addEventListener('click', () => {
      state.activity = [];
      Store.set(KEYS.activity, state.activity);
      renderActivity();
    });

    $('#reminder-open')?.addEventListener('click', () => showTab('social'));
    $('#reminder-dismiss')?.addEventListener('click', () => {
      const banner = $('#reminder-banner');
      if (!banner) return;
      try { sessionStorage.setItem(BANNER_DISMISS_KEY, banner.dataset.signature || '1'); } catch (e) { /* ignore */ }
      banner.hidden = true;
    });

    // Social Post Studio events
    const postForm = $('#post-form');
    if (postForm) {
      clearErrorOnInput(postForm);
      postForm.addEventListener('input', updatePostPreviews);
      postForm.addEventListener('submit', (e) => {
        e.preventDefault();
        if (savePostFromEditor('Draft')) toast('Draft saved.');
      });
    }

    $$('[data-quick-date]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const days = Number(btn.dataset.quickDate || 0);
        const inp = $('#post-schedule');
        if (inp) inp.value = addDaysStr(days);
      });
    });

    $('#post-image')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      clearError(e.target);
      if (!file) return;
      try {
        const compressed = await resizeImageFile(file);
        setPostImage(compressed);
      } catch (err) {
        setError(e.target, err.message);
        e.target.value = '';
      }
    });

    $('#post-image-remove')?.addEventListener('click', () => {
      const inp = $('#post-image');
      if (inp) inp.value = '';
      setPostImage('');
    });

    $('#approve-copy-btn')?.addEventListener('click', async () => {
      const saved = savePostFromEditor('Approved');
      if (!saved) return;
      const text = formatPostForCopy(saved.content, saved.hashtags);
      const ok = await copyText(text);
      toast(ok ? 'Post approved and copied to clipboard!' : 'Post approved (copy manually).', ok ? 'success' : 'info');
    });

    $('#open-linkedin-btn')?.addEventListener('click', () => copyAndOpenPlatform('linkedin'));
    $('#open-facebook-btn')?.addEventListener('click', () => copyAndOpenPlatform('facebook'));
    $('#clear-post-btn')?.addEventListener('click', resetPostEditor);

    $$('[data-preview]').forEach((tabBtn) => {
      tabBtn.addEventListener('click', () => {
        const target = tabBtn.dataset.preview;
        $$('[data-preview]').forEach((b) => {
          const active = b.dataset.preview === target;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-selected', String(active));
        });
        $('#preview-linkedin')?.classList.toggle('is-active', target === 'linkedin');
        $('#preview-facebook')?.classList.toggle('is-active', target === 'facebook');
      });
    });

    $('#post-filter')?.addEventListener('change', renderPostsAndQueue);

    $('#post-ai-btn')?.addEventListener('click', async function () {
      const contentEl = $('#post-content');
      const topic = clamp(contentEl?.value, 2000).trim();
      if (!topic) {
        setError(contentEl, 'Type a topic or rough draft first.');
        contentEl?.focus();
        return;
      }
      lastPostAiText = contentEl.value;
      const tone = $('#post-ai-tone')?.value || 'Professional';
      const platform = $('#post-copy-target')?.value === 'facebook' ? 'Facebook' : 'LinkedIn';
      const bio = state.settings.bio ? `\nDeveloper context: ${state.settings.bio}` : '';
      const prompt = `Write a ${tone.toLowerCase()} ${platform} post based on this topic/draft:\n"${topic}"${bio}\nKeep it engaging, clear, and ready to post without extra commentary.`;
      const result = await runAi(this, 'Generating…', prompt, { temperature: 0.8 });
      if (result) {
        contentEl.value = result;
        const undo = $('#post-ai-undo');
        if (undo) undo.hidden = false;
        updatePostPreviews();
        toast('AI post generated.');
      }
    });

    $('#post-ai-undo')?.addEventListener('click', function () {
      if (!lastPostAiText) return;
      $('#post-content').value = lastPostAiText;
      this.hidden = true;
      updatePostPreviews();
      toast('Reverted AI draft.');
    });

    // Job & Gmail Tracker events
    const jobForm = $('#job-form');
    if (jobForm) {
      clearErrorOnInput(jobForm);
      $('#job-pitch')?.addEventListener('input', (e) => {
        const c = $('#pitch-count');
        if (c) c.textContent = e.target.value.length;
      });

      jobForm.addEventListener('submit', (e) => {
        e.preventDefault();
        clearAllErrors(jobForm);

        const compEl = $('#job-company');
        const roleEl = $('#job-role');
        const linkEl = $('#job-link');
        const emailEl = $('#job-email');

        const company = clamp(compEl?.value, 80).trim();
        const role = clamp(roleEl?.value, 80).trim();
        const rawLink = (linkEl?.value || '').trim();
        const link = normalizeUrl(rawLink);
        const rawEmail = (emailEl?.value || '').trim();
        const email = isEmail(rawEmail) ? rawEmail : '';

        let ok = true;
        if (!company) { setError(compEl, 'Company name is required.'); ok = false; }
        if (!role) { setError(roleEl, 'Role is required.'); ok = false; }
        if (rawLink && !link) { setError(linkEl, 'Enter a valid URL (e.g. https://company.com).'); ok = false; }
        if (rawEmail && !email) { setError(emailEl, 'Enter a valid email address.'); ok = false; }
        if (!ok) return;

        const now = nowISO();
        const idx = editingJobId ? state.jobs.findIndex((j) => j.id === editingJobId) : -1;
        const prev = idx >= 0 ? state.jobs[idx] : null;

        const job = sanitizeJob({
          id: prev ? prev.id : uid(),
          company,
          role,
          link,
          email,
          status: oneOf($('#job-status')?.value, JOB_STATUSES, 'Draft'),
          subject: clamp($('#job-subject')?.value, 150).trim(),
          source: clamp($('#job-source')?.value, 4000).trim(),
          pitch: clamp($('#job-pitch')?.value, 5000).trim(),
          createdAt: prev ? prev.createdAt : now,
          updatedAt: now
        });

        if (!job) return;
        if (idx >= 0) state.jobs[idx] = job;
        else state.jobs.unshift(job);

        editingJobId = job.id;
        Store.set(KEYS.jobs, state.jobs);
        logActivity(`Saved job: ${job.company} (${job.role})`);
        renderJobs();
        renderDashboard();
        toast('Job saved.');
      });
    }

    $('#reset-job-btn')?.addEventListener('click', resetJobForm);
    $('#job-search')?.addEventListener('input', renderJobs);
    $('#job-filter')?.addEventListener('change', renderJobs);

    $('#copy-gmail-btn')?.addEventListener('click', async () => {
      const subj = ($('#job-subject')?.value || '').trim();
      const body = ($('#job-pitch')?.value || '').trim();
      if (!subj && !body) { toast('Nothing to copy yet.', 'info'); return; }
      const text = subj ? `Subject: ${subj}\n\n${body}` : body;
      const ok = await copyText(text);
      toast(ok ? 'Copied for Gmail!' : 'Could not copy automatically.', ok ? 'success' : 'error');
    });

    $('#open-gmail-btn')?.addEventListener('click', () => {
      const to = encodeURIComponent(($('#job-email')?.value || '').trim());
      const su = encodeURIComponent(($('#job-subject')?.value || '').trim());
      const body = encodeURIComponent(($('#job-pitch')?.value || '').trim());
      openExternal(`https://mail.google.com/mail/?view=cm&fs=1&to=${to}&su=${su}&body=${body}`);
      toast('Opening Gmail compose…');
    });

    async function generateJobAi(mode) {
      const src = clamp($('#job-source')?.value, 4000).trim();
      const company = clamp($('#job-company')?.value, 80).trim();
      const role = clamp($('#job-role')?.value, 80).trim();
      if (!src && !role) {
        setError($('#job-source'), 'Paste a job description or HR email first.');
        $('#job-source')?.focus();
        return;
      }
      const btn = mode === 'reply' ? $('#job-ai-reply-btn') : $('#job-ai-pitch-btn');
      const pitchEl = $('#job-pitch');
      lastJobAiText = pitchEl?.value || '';

      const bio = state.settings.bio ? `\nCandidate background:\n${state.settings.bio}` : '';
      const task = mode === 'reply'
        ? `Write a concise, polite, professional reply to this HR/client message for ${company || 'the company'} (${role || 'developer role'}).`
        : `Write a concise, tailored cover letter/pitch under 180 words for ${role || 'this role'} at ${company || 'the company'} based on this job post.`;

      const prompt = `${task}\n\nSource text:\n${src || role}${bio}\n\nAlso suggest a short subject line on the first line starting with "Subject: " followed by a blank line and the message.`;
      const out = await runAi(btn, 'Writing…', prompt, { temperature: 0.7 });
      if (!out) return;

      const subjMatch = out.match(/^Subject:\s*(.+)\r?\n+([\s\S]*)$/i);
      if (subjMatch) {
        const subjInput = $('#job-subject');
        if (subjInput && !subjInput.value.trim()) subjInput.value = subjMatch[1].trim().slice(0, 150);
        if (pitchEl) pitchEl.value = subjMatch[2].trim();
      } else if (pitchEl) {
        pitchEl.value = out;
      }

      if (pitchEl) $('#pitch-count').textContent = pitchEl.value.length;
      const undo = $('#job-ai-undo');
      if (undo) undo.hidden = false;
      toast(mode === 'reply' ? 'HR reply generated.' : 'Cover letter generated.');
    }

    $('#job-ai-pitch-btn')?.addEventListener('click', () => generateJobAi('pitch'));
    $('#job-ai-reply-btn')?.addEventListener('click', () => generateJobAi('reply'));
    $('#job-ai-undo')?.addEventListener('click', function () {
      const pitchEl = $('#job-pitch');
      if (pitchEl) {
        pitchEl.value = lastJobAiText;
        $('#pitch-count').textContent = pitchEl.value.length;
      }
      this.hidden = true;
      toast('Reverted AI text.');
    });

    // Portfolio events
    $$('[data-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        activeProjectFilter = chip.dataset.filter;
        $$('[data-filter]').forEach((c) => {
          const active = c.dataset.filter === activeProjectFilter;
          c.classList.toggle('is-active', active);
          c.setAttribute('aria-selected', String(active));
        });
        renderProjects();
      });
    });

    $('#add-project-btn')?.addEventListener('click', () => openProjectEditor(null));

    $('#project-image')?.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      clearError(e.target);
      if (!file) return;
      try {
        setProjectImage(await resizeImageFile(file));
      } catch (err) {
        setError(e.target, err.message);
        e.target.value = '';
      }
    });

    $('#project-image-remove')?.addEventListener('click', () => {
      $('#project-image').value = '';
      setProjectImage('');
    });

    const projForm = $('#project-form');
    if (projForm) {
      clearErrorOnInput(projForm);
      projForm.addEventListener('submit', (e) => {
        e.preventDefault();
        clearAllErrors(projForm);
        const titleEl = $('#project-title');
        const urlEl = $('#project-url');
        const title = clamp(titleEl?.value, 80).trim();
        const rawUrl = (urlEl?.value || '').trim();
        const url = normalizeUrl(rawUrl);

        let ok = true;
        if (!title) { setError(titleEl, 'Project title is required.'); ok = false; }
        if (rawUrl && !url) { setError(urlEl, 'Enter a valid URL (e.g. https://example.com).'); ok = false; }
        if (!ok) return;

        const idVal = $('#project-id')?.value || '';
        const existing = idVal ? state.projects.find((p) => p.id === idVal) : null;
        const category = oneOf($('#project-category')?.value, CATEGORIES, 'frontend');
        const tags = ($('#project-tags')?.value || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8);

        const item = sanitizeProject({
          id: existing ? existing.id : uid(),
          title,
          category,
          label: clamp($('#project-label')?.value, 30).trim(),
          emoji: existing ? existing.emoji : CATEGORY_EMOJI[category],
          thumb: existing ? existing.thumb : CATEGORY_THUMB[category],
          description: clamp($('#project-desc')?.value, 300).trim(),
          tags,
          url,
          image: projectImageData
        });
        if (!item) return;

        if (existing) {
          state.projects = state.projects.map((p) => (p.id === existing.id ? item : p));
        } else {
          state.projects.unshift(item);
        }

        Store.set(KEYS.projects, state.projects);
        renderProjects();
        renderDashboard();
        logActivity(`${existing ? 'Updated' : 'Added'} project: ${item.title}`);
        closeModal($('#project-modal'));
        toast('Project saved.');
      });
    }

    // Smart Prompt Generator events
    $('#build-prompt-btn')?.addEventListener('click', () => {
      $('#prompt-output').value = buildStructuredPrompt();
      toast('Prompt built.');
    });

    $('#run-prompt-ai-btn')?.addEventListener('click', async function () {
      const prompt = ($('#prompt-output')?.value || '').trim() || buildStructuredPrompt();
      $('#prompt-output').value = prompt;
      const ans = await runAi(this, 'Running AI…', prompt);
      if (ans) {
        $('#prompt-output').value = ans;
        toast('Gemini response ready.');
      }
    });

    $('#copy-prompt-btn')?.addEventListener('click', async () => {
      const txt = $('#prompt-output')?.value || '';
      if (!txt.trim()) { toast('Nothing to copy.', 'info'); return; }
      const ok = await copyText(txt);
      toast(ok ? 'Copied to clipboard!' : 'Could not copy automatically.', ok ? 'success' : 'error');
    });

    // Settings modal events
    $('#toggle-key-vis')?.addEventListener('click', function () {
      const inp = $('#settings-key');
      if (!inp) return;
      const isPass = inp.type === 'password';
      inp.type = isPass ? 'text' : 'password';
      this.textContent = isPass ? 'Hide' : 'Show';
    });

    $('#remove-key-btn')?.addEventListener('click', () => {
      removeGeminiKey();
      $('#settings-key').value = '';
      syncSettingsModal();
      toast('Saved Gemini key removed.');
    });

    $('#test-ai-btn')?.addEventListener('click', async function () {
      const typedKey = ($('#settings-key')?.value || '').trim() || getGeminiKey();
      const typedModel = ($('#settings-model')?.value || '').trim() || CONFIG.defaultModel;
      if (!typedKey) {
        setError($('#settings-key'), 'Paste a Gemini API key or save one first.');
        return;
      }
      if (!MODEL_RE.test(typedModel)) {
        setError($('#settings-model'), 'Enter a valid model name.');
        return;
      }
      const res = await runAi(this, 'Testing…', 'Reply with just: OK', { key: typedKey, model: typedModel, maxTokens: 32 });
      if (res) {
        toast(`Gemini connected ✓ (${typedModel})`, 'success', 4000);
      }
    });

    const settingsForm = $('#settings-form');
    if (settingsForm) {
      clearErrorOnInput(settingsForm);
      settingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        clearAllErrors(settingsForm);

        const keyEl = $('#settings-key');
        const modelEl = $('#settings-model');
        const fiverrEl = $('#settings-fiverr');

        const typedKey = (keyEl?.value || '').trim();
        if (typedKey && !KEY_RE.test(typedKey)) {
          setError(keyEl, 'Key format looks too short or invalid.');
          return;
        }

        const rawModel = (modelEl?.value || '').trim() || CONFIG.defaultModel;
        if (!MODEL_RE.test(rawModel)) {
          setError(modelEl, 'Enter a valid Gemini model name (e.g. gemini-3.8-flash).');
          return;
        }

        const rawFiverr = (fiverrEl?.value || '').trim();
        const fiverrUrl = normalizeUrl(rawFiverr) || CONFIG.defaultFiverrUrl;
        if (rawFiverr && !normalizeUrl(rawFiverr)) {
          setError(fiverrEl, 'Enter a valid Fiverr URL.');
          return;
        }

        if (typedKey) setGeminiKey(typedKey);

        state.settings = sanitizeSettings({
          fiverrUrl,
          geminiModel: RETIRED_MODEL_RE.test(rawModel) ? CONFIG.defaultModel : rawModel,
          bio: clamp($('#settings-bio')?.value, 600).trim()
        });
        Store.set(KEYS.settings, state.settings);
        applyProfileLinks();
        syncSettingsModal();
        toast('Settings saved.');
      });
    }

    // Backup export / import
    $('#export-data-btn')?.addEventListener('click', exportBackup);
    $('#import-data-btn')?.addEventListener('click', () => $('#import-file-input')?.click());
    $('#import-file-input')?.addEventListener('change', (e) => {
      const f = e.target.files && e.target.files[0];
      if (f) importBackupFile(f);
      e.target.value = '';
    });
  }

  function init() {
    loadState();
    applyProfileLinks();
    bindEvents();
    renderDashboard();
    renderPostsAndQueue();
    renderJobs();
    renderProjects();
    renderActivity();
    updatePostPreviews();

    const hashTab = (location.hash || '').replace(/^#/, '');
    showTab(TABS.includes(hashTab) ? hashTab : 'dashboard', { updateHash: false });
    showWelcomeNote();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();