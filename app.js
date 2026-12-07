/* =========================================================
   DevFlow AI — app.js  (complete)
   Pure Vanilla JS. Data lives in the browser's localStorage.
   AI features call Google's Gemini API directly from the browser
   with YOUR key (saved in localStorage, never hardcoded).

   Sections:
   0.  Config & constants
   1.  Utilities (+ image resizer, dates)
   2.  Storage layer + sanitizers
   3.  Toast, clipboard, external links
   4.  Theme (dark / light)
   5.  Navigation, mobile drawer, modals
   6.  Activity feed + Dashboard + Reminder banner
   7.  Gemini AI client + prompt templates
   8.  Social Post Studio (image, AI, schedule, queue)
   9.  Job & Gmail Tracker (+ AI)
   10. Portfolio Showcase
   11. Contact / Hire Me modal
   12. Smart Prompt Generator (+ AI)
   13. AI & Profile Settings (Gemini key, model, Fiverr URL)
   14. Export / Import JSON backup
   15. Init
   ========================================================= */
(() => {
  'use strict';

  /* ---------------------------------------------------------
     0. CONFIG & CONSTANTS
     --------------------------------------------------------- */
  const CONFIG = {
    // The "Contact / Hire Me" Gmail button sends to this address.
    contactEmail: 'ghulamshabeer03472889307@gmail.com',
    // WhatsApp number in international format, digits only (no +, spaces or dashes).
    whatsappNumber: '923420787913',
    linkedinUrl: 'https://www.linkedin.com/in/ghulamshabeer-dev/',
    facebookUrl: 'https://www.facebook.com/profile.php?id=61561672835725',
    portfolioUrl: 'https://ghulam-shabeer-30zxjkf.gamma.site/',
    defaultFiverrUrl: 'https://www.fiverr.com/your_username', // placeholder until you save yours in Settings
    ownerName: 'Ghulam Shabeer',
    ownerHeadline: 'WordPress, WooCommerce & Frontend Developer',
    defaultModel: 'gemini-3.8-flash',
    geminiBase: 'https://generativelanguage.googleapis.com/v1beta/models/',
    maxActivity: 15
  };

  const KEYS = {
    theme: 'devflow_theme',          // plain string ("light" | "dark"), also read by the inline script in <head>
    posts: 'devflow_posts',
    jobs: 'devflow_jobs',
    projects: 'devflow_projects',
    activity: 'devflow_activity',
    profile: 'devflow_profile',
    settings: 'devflow_settings',    // { fiverrUrl, geminiModel, bio }
    geminiKey: 'devflow_gemini_key'  // plain string. NEVER exported in backups.
  };
  const BANNER_DISMISS_KEY = 'devflow_banner_dismissed'; // sessionStorage

  const TABS = ['dashboard', 'social', 'jobs', 'portfolio'];
  let currentView = 'dashboard'; // the active view

  /* Clean path routing for GitHub Pages: /devflow-ai/dashboard, /devflow-ai/jobs ...
     BASE_PATH is the folder the app is served from ('/devflow-ai/' online, '/' on a local server).
     It is detected from the URL, so nothing is hard-coded and the same code works everywhere. */
  const BASE_PATH = (() => {
    let p = location.pathname.replace(/index\.html$/, '');
    const m = p.match(new RegExp('/(' + TABS.join('|') + ')/?$'));
    if (m) p = p.slice(0, m.index + 1);
    return p.endsWith('/') ? p : p + '/';
  })();
  const tabFromPath = () => {
    const m = location.pathname.slice(BASE_PATH.length).replace(/\/+$/, '');
    return TABS.includes(m) ? m : null;
  };
  const POST_STATUSES = ['Draft', 'Approved'];
  const JOB_STATUSES = ['Draft', 'Applied', 'Interview'];
  const CATEGORIES = ['wordpress', 'woocommerce', 'frontend'];
  const CATEGORY_LABEL = { wordpress: 'WordPress', woocommerce: 'WooCommerce', frontend: 'Frontend' };
  const CATEGORY_EMOJI = { wordpress: '📰', woocommerce: '🛒', frontend: '⚡' };
  const CATEGORY_THUMB = { wordpress: 'b', woocommerce: 'a', frontend: 'c' };
  // Flexible on purpose: accepts names like gemini-3.8-flash, gemini-2.5-flash, gemini-3.1-flash-lite
  const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,59}$/;
  // Retired model families. A saved setting that matches is replaced by CONFIG.defaultModel.
  const RETIRED_MODEL_RE = /^gemini-(1\.|2\.0)/i;
  // Google API keys: letters, digits, "_", "-" and "." (new-style keys look like AQ.xxxx)
  const KEY_RE = /^[A-Za-z0-9._-]{20,}$/;

  /* Demo projects shown on first launch. Edit them inside the app with the "Edit" button on each card. */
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

  /** Escape text before putting it in innerHTML. */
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

  /* ----- Local-date helpers for the post queue (all values are "YYYY-MM-DD" strings) ----- */
  const pad2 = (n) => String(n).padStart(2, '0');
  const dateToStr = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  const todayStr = () => dateToStr(new Date());
  const addDaysStr = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return dateToStr(d); };
  const isDateStr = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !isNaN(new Date(v + 'T00:00:00'));
  const formatDay = (str) =>
    new Date(str + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });

  /** Accepts "example.com" or "https://example.com". Returns a safe http(s) URL or "". */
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

  /** Field error helpers. Error spans follow the pattern  #<input-id>-error  */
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

  /* ---------- Image helpers: resize + compress with an offscreen canvas ---------- */
  const IMAGE_MAX_WIDTH = 600;      // px (small images are never enlarged)
  const IMAGE_QUALITY = 0.8;        // JPEG / WebP quality
  const IMAGE_MAX_CHARS = 250000;   // max stored size of one data URL (keeps localStorage safe)

  const WEBP_SUPPORTED = (() => {
    try { return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp'); }
    catch (e) { return false; }
  })();

  /** Resolves with a compressed data URL (max 600px wide). Rejects with a friendly Error. */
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

          // Re-encode at lower quality (then smaller size) until it fits the storage budget
          for (let attempt = 0; attempt < 8; attempt++) {
            const w = Math.max(1, Math.round(srcW * scale));
            const h = Math.max(1, Math.round(srcH * scale));
            const canvas = document.createElement('canvas');
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext('2d');
            if (mime === 'image/jpeg') { ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, w, h); } // JPEG has no transparency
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

  /* The Gemini key is stored as a plain string under its own key and is never part of backups. */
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

  /* Sanitizers make sure data read from localStorage or an imported file always has the expected shape.
     Old data without newer fields is fine: missing fields simply become "". */

  /** Accepts only our own compressed data-URL images, and caps their size. */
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
      // Invalid or retired saved models (e.g. gemini-2.0-flash) fall back to the current default
      geminiModel: MODEL_RE.test(savedModel) && !RETIRED_MODEL_RE.test(savedModel) ? savedModel : CONFIG.defaultModel,
      bio: clamp(src.bio, 600).trim()
    };
  }

  const sanitizeList = (list, fn) => (Array.isArray(list) ? list.map(fn).filter(Boolean) : []);

  /* Central in-memory state (mirrors localStorage) */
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
      state.projects = sanitizeList(DEFAULT_PROJECTS, sanitizeProject); // first launch: preload demos
      Store.set(KEYS.projects, state.projects);
    } else {
      state.projects = sanitizeList(storedProjects, sanitizeProject);
    }

    const prof = Store.get(KEYS.profile, {});
    state.profile = { author: clamp(prof && prof.author, 60), headline: clamp(prof && prof.headline, 100) };
    state.settings = sanitizeSettings(Store.get(KEYS.settings, {}));
  }

  const isFiverrConfigured = () => state.settings.fiverrUrl !== CONFIG.defaultFiverrUrl;

  /** Points every Portfolio / Fiverr button at the right URL. */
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
    } catch (e) { /* fall through to the legacy method */ }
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

  /** Opens a link in a new tab (an anchor click is less likely to be blocked than window.open). */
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
    sidebar.classList.add('is-open');
    overlay.hidden = false;
    document.body.classList.add('no-scroll');
    menuBtn.setAttribute('aria-expanded', 'true');
  }

  function closeDrawer() {
    sidebar.classList.remove('is-open');
    overlay.hidden = true;
    if (!$('.modal:not([hidden])')) document.body.classList.remove('no-scroll');
    menuBtn.setAttribute('aria-expanded', 'false');
  }

  /** State-based tab switching. The address bar is never touched (no #hash, no ?query). */
  function showTab(name, { focus = null, push = true } = {}) {
    if (!TABS.includes(name)) name = 'dashboard';
    currentView = name;

    // Reflect the view in the path (never a #hash). Skipped when we are only reacting to Back/Forward or startup.
    if (push && location.protocol !== 'file:' && tabFromPath() !== name) {
      try { history.pushState({ tab: name }, '', BASE_PATH + name); } catch (e) { /* e.g. sandboxed preview: keep working without a URL change */ }
    }

    TABS.forEach((t) => {
      const panel = $('#tab-' + t);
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
    $('#page-title').textContent = panel.dataset.title;
    $('#page-subtitle').textContent = panel.dataset.subtitle;
    document.title = `${panel.dataset.title} · DevFlow AI`;

    closeDrawer();
    window.scrollTo({ top: 0 });
    if (focus) {
      const target = $(focus);
      if (target) setTimeout(() => target.focus(), 60);
    }
  }

  let lastFocused = null;
  const modalHooks = {}; // id -> function that runs every time that modal opens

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
    if (!$('.modal:not([hidden])') && !sidebar.classList.contains('is-open')) {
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
    $('#clear-activity-btn').hidden = state.activity.length === 0;
  }

  /** Posts that are scheduled for today or earlier and not yet marked as posted. */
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
    const waiting = due.filter((p) => p.status === 'Draft');       // waiting for approval
    const ready = due.filter((p) => p.status === 'Approved');      // approved, ready to publish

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
    } catch (e) { /* body was not JSON */ }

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

  /**
   * Sends one prompt to Gemini and resolves with the answer text.
   * opts: { system, temperature, maxTokens, key, model }  (key/model override the saved ones, used by "Test connection")
   */
  async function callGemini(userPrompt, opts = {}) {
    const key = opts.key || getGeminiKey();
    if (!key) throw makeError('NO_KEY', 'Add your free Gemini API key in AI & Profile Settings first.');
    const model = opts.model || state.settings.geminiModel || CONFIG.defaultModel;
    if (!MODEL_RE.test(model)) throw makeError('BAD_MODEL', 'The Gemini model name is not valid.');

    const url = `${CONFIG.geminiBase}${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`;
    const canDisableThinking = /2\.5-flash/.test(model); // keeps answers fast and avoids token waste

    const buildBody = (withThinkingOff) => {
      const body = {
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.8,
          maxOutputTokens: opts.maxTokens || 8192 // newer models may spend tokens on thinking first
        }
      };
      if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
      if (withThinkingOff) body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      return body;
    };

    let res = await geminiFetch(url, buildBody(canDisableThinking));
    if (!res.ok && res.status === 400 && canDisableThinking) {
      // Some model versions do not accept thinkingConfig: retry once without it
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

  /**
   * Runs an AI request while showing a loading state on the clicked button.
   * Returns the answer text, or null if it failed (an error toast is shown).
   */
  async function runAi(btn, busyLabel, prompt, opts) {
    if (!getGeminiKey()) {
      toast('Add your free Gemini API key first.', 'info', 4000);
      openModal('settings-modal');
      return null;
    }
    const original = btn.textContent;
    btn.disabled = true;
    btn.classList.add('is-loading');
    btn.textContent = busyLabel;
    try {
      return await callGemini(prompt, opts);
    } catch (err) {
      toast(err.message || 'The AI request failed. Please try again.', 'error', 5500);
      if (err.code === 'BAD_KEY' || err.code === 'BAD_MODEL') openModal('settings-modal');
      return null;
    } finally {
      btn.disabled = false;
      btn.classList.remove('is-loading');
      btn.textContent = original;
    }
  }

  /* ----- System prompt + task templates ----- */
  function aiSystemPrompt() {
    const name = state.profile.author || CONFIG.ownerName;
    const headline = state.profile.headline || CONFIG.ownerHeadline;
    return [
      `You are a professional writing assistant for ${name}, a ${headline}.`,
      `Write in the first person, as ${name}.`,
      'Use only facts given in the request or in the "About me" notes. Never invent employers, clients, numbers, results, links or tools. If a detail is missing, leave it out instead of guessing.',
      'Output only the requested text: no introduction, no explanation, no markdown formatting (no asterisks, no headings, no code fences).',
      state.settings.bio ? `About me: ${state.settings.bio}` : ''
    ].filter(Boolean).join('\n');
  }

  const AI_TASKS = {
    linkedin: ({ tone, text }) => [
      `Write one LinkedIn post. Tone: ${tone}.`,
      'Rules: a strong first line that works before the "see more" cut-off; short paragraphs; 120-220 words; include one concrete lesson or example from the material; end with a question or a call to action; maximum 2 emojis.',
      'Put 3-5 relevant hashtags alone on the very last line.',
      '',
      'Topic or rough draft:',
      text
    ].join('\n'),

    facebook: ({ tone, text }) => [
      `Write one Facebook post. Tone: ${tone}, conversational and easy to read on mobile.`,
      'Rules: 60-150 words; a friendly opening line; one clear call to action; maximum 3 emojis.',
      'Put 2-3 relevant hashtags alone on the very last line.',
      '',
      'Topic or rough draft:',
      text
    ].join('\n'),

    cover: ({ tone, text }) => [
      `Write a concise job application email. Tone: ${tone}.`,
      'Rules: 150-200 words; match my skills to the 3 most important requirements; avoid cliches such as "I am writing to express my interest"; end with a clear next step.',
      'Format: the first line is "Subject: ..." then a blank line, then the email body, ending with a sign-off that uses my name.',
      '',
      'Job description:',
      text
    ].join('\n'),

    reply: ({ tone, text }) => [
      `Write a reply to the email below, which I received from a recruiter, HR contact or client. Tone: ${tone}.`,
      'Rules: 80-160 words; answer every question that was asked using only facts I gave you; if the email asks for details I have not provided (salary, availability, notice period, links), put a short placeholder in square brackets such as [your availability] so I can fill it in; end with a clear next step.',
      'Format: the first line is "Subject: Re: ..." then a blank line, then the email body, ending with a sign-off that uses my name.',
      '',
      'Email I received:',
      text
    ].join('\n'),

    proposal: ({ tone, text }) => [
      `Write a freelance proposal reply to the client post below. Tone: ${tone}.`,
      'Rules: 120-180 words; start by showing I understood their problem in one sentence; outline my approach in 3 short steps; ask 2 smart clarifying questions; close with a clear call to action.',
      'Output only the proposal text, ready to paste into the platform.',
      '',
      'Client post:',
      text
    ].join('\n')
  };

  /** Removes code fences and markdown emphasis that models sometimes add. */
  function cleanAiText(t) {
    return String(t)
      .replace(/^```[a-z]*\s*\n?/i, '')
      .replace(/\n?```\s*$/i, '')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/__([^_\n]+)__/g, '$1')
      .trim();
  }

  /** Splits a final line made only of #hashtags from the post body. */
  function splitTrailingHashtags(text) {
    const lines = String(text).split('\n');
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    const last = (lines[lines.length - 1] || '').trim();
    if (last && last.split(/\s+/).every((w) => /^#[\p{L}\p{N}_]+$/u.test(w))) {
      lines.pop();
      return { body: lines.join('\n').trim(), hashtags: last };
    }
    return { body: String(text).trim(), hashtags: '' };
  }

  /** Splits a leading "Subject: ..." line from an email body. */
  function splitSubject(text) {
    const m = String(text).match(/^\s*subject\s*:\s*(.+?)\s*(?:\r?\n|$)/i);
    if (!m) return { subject: '', body: String(text).trim() };
    return { subject: m[1].trim(), body: String(text).slice(m[0].length).trim() };
  }

  /* ---------------------------------------------------------
     8. SOCIAL POST STUDIO
     --------------------------------------------------------- */
  const P = {
    form: $('#post-form'),
    title: $('#post-title'),
    author: $('#post-author'),
    headline: $('#post-headline'),
    content: $('#post-content'),
    hashtags: $('#post-hashtags'),
    status: $('#post-status'),
    target: $('#post-copy-target'),
    schedule: $('#post-schedule'),
    badge: $('#post-status-badge'),
    count: $('#char-count'),
    error: $('#post-error'),
    list: $('#posts-list'),
    empty: $('#posts-empty'),
    filter: $('#post-filter'),
    image: $('#post-image'),
    imageBox: $('#post-image-box'),
    imagePreview: $('#post-image-preview'),
    imageRemove: $('#post-image-remove'),
    aiBtn: $('#post-ai-btn'),
    aiTone: $('#post-ai-tone'),
    aiUndo: $('#post-ai-undo')
  };
  const Q = { list: $('#queue-list'), empty: $('#queue-empty'), count: $('#queue-count') };

  let editingPostId = null;
  let editorStatus = 'Draft';
  let postImage = '';          // compressed data URL of the attached image ('' = none)
  let postImageBusy = false;   // true while an image is being compressed
  let postAiSnapshot = null;   // { content, hashtags } before the last AI rewrite (for Undo)
  const PLACEHOLDER_TEXT = 'Your post preview will appear here as you type.';

  /** Escapes text and wraps #hashtags in a styled span. */
  function highlightHashtags(text) {
    return esc(text).replace(/(^|\s)(#[\p{L}\p{N}_]+)/gu, '$1<span class="hashtag">$2</span>');
  }

  /**
   * Post body + hashtags as one clean text. A hashtag that is already inside the body
   * (or repeated in the hashtag box) is not added a second time.
   */
  const buildPostText = (content, hashtags) => {
    const body = String(content || '').trim();
    const seen = new Set((body.match(/#[\p{L}\p{N}_]+/gu) || []).map((t) => t.toLowerCase()));
    const extra = [];
    String(hashtags || '').split(/\s+/).filter(Boolean).forEach((raw) => {
      const tag = raw.startsWith('#') ? raw : '#' + raw;
      const key = tag.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      extra.push(tag);
    });
    if (!extra.length) return body;
    return body ? `${body}\n\n${extra.join(' ')}` : extra.join(' ');
  };

  /* ----- One-click "Copy & Open" publishing ----- */
  const PLATFORMS = {
    linkedin: { name: 'LinkedIn', url: 'https://www.linkedin.com/feed/?shareActive=true' },
    facebook: { name: 'Facebook', url: 'https://www.facebook.com/' }
  };
  const pasteShortcut = () => (/Mac|iPhone|iPad|iPod/i.test(navigator.userAgent) ? 'Cmd+V' : 'Ctrl+V');

  /**
   * Copies the post text, then opens the platform in a new tab.
   * The copy starts first, inside the click, so browsers allow clipboard access.
   * Returns true if the text was copied.
   */
  async function copyAndOpenPlatform(platform, { content, hashtags, hasImage }) {
    const info = PLATFORMS[platform] || PLATFORMS.linkedin;
    const text = buildPostText(content, hashtags);
    if (!text) return false;

    const copying = copyText(text);
    openExternal(info.url); // anchor with rel="noopener noreferrer", opens a new tab
    const ok = await copying;

    const imageNote = hasImage ? ' Remember to attach your image too.' : '';
    if (ok) {
      toast(`Copied for ${info.name}! Opening ${info.name} — press ${pasteShortcut()} to paste.${imageNote}`, 'success', 6500);
    } else {
      toast(`Could not copy automatically. ${info.name} is opening: copy the text from the editor and paste it manually.${imageNote}`, 'error', 7500);
    }
    return ok;
  }

  const statusClass = (status) => 'badge--' + String(status).toLowerCase();

  function setEditorStatus(status) {
    editorStatus = status;
    P.status.value = status;
    P.badge.textContent = status;
    P.badge.className = 'badge ' + statusClass(status);
  }

  /** Editing an approved post sends it back to Draft until it is approved again. */
  function revertApprovalIfNeeded(message) {
    if (editorStatus !== 'Approved') return;
    setEditorStatus('Draft');
    toast(message, 'info');
  }

  function updatePreview() {
    const name = P.author.value.trim() || 'Your Name';
    const headline = P.headline.value.trim() || 'Your headline';
    const text = buildPostText(P.content.value, P.hashtags.value);
    const initial = (name.charAt(0) || 'Y').toUpperCase();

    $('#li-name').textContent = name;
    $('#li-headline').textContent = headline;
    $('#fb-name').textContent = name;
    $('#li-avatar').textContent = initial;
    $('#fb-avatar').textContent = initial;

    ['#li-body', '#fb-body'].forEach((sel) => {
      const body = $(sel);
      if (text) {
        body.innerHTML = highlightHashtags(text);
        body.classList.remove('is-placeholder');
      } else {
        body.textContent = PLACEHOLDER_TEXT;
        body.classList.add('is-placeholder');
      }
    });

    P.count.textContent = P.content.value.length;
  }

  /** Shows / hides the attached image in the form and in both live preview cards. */
  function setPostImage(dataUrl) {
    postImage = dataUrl || '';
    if (P.imageBox) P.imageBox.hidden = !postImage;

    ['li', 'fb'].forEach((k) => {
      const media = $('#' + k + '-media');
      const img = $('#' + k + '-image');
      if (!media || !img) return;
      if (postImage) img.src = postImage;
      else img.removeAttribute('src');
      media.hidden = !postImage;
    });

    if (P.imagePreview) {
      if (postImage) P.imagePreview.src = postImage;
      else P.imagePreview.removeAttribute('src');
    }
    if (!postImage && P.image) P.image.value = '';
  }

  function bindPostImage() {
    if (!P.image) return;

    P.image.addEventListener('change', async () => {
      clearError(P.image);
      const file = P.image.files && P.image.files[0];
      if (!file) return;
      postImageBusy = true;
      try {
        setPostImage(await resizeImageFile(file));
        revertApprovalIfNeeded('Image changed. This post is a Draft again until you re-approve it.');
      } catch (err) {
        setError(P.image, err.message || 'Could not process this image.');
        P.image.value = '';
      } finally {
        postImageBusy = false;
      }
    });

    if (P.imageRemove) {
      P.imageRemove.addEventListener('click', () => {
        setPostImage('');
        revertApprovalIfNeeded('Image removed. This post is a Draft again until you re-approve it.');
      });
    }
  }

  function setPreview(platform) {
    $$('[data-preview]').forEach((chip) => {
      const active = chip.dataset.preview === platform;
      chip.classList.toggle('is-active', active);
      chip.setAttribute('aria-selected', String(active));
    });
    $('#preview-linkedin').classList.toggle('is-active', platform === 'linkedin');
    $('#preview-facebook').classList.toggle('is-active', platform === 'facebook');
    P.target.value = platform;
  }

  function showPostError(msg) {
    P.error.textContent = msg;
    P.content.classList.add('is-invalid');
    P.content.setAttribute('aria-invalid', 'true');
  }

  function clearPostError() {
    P.error.textContent = '';
    P.content.classList.remove('is-invalid');
    P.content.removeAttribute('aria-invalid');
  }

  function hidePostAiUndo() {
    postAiSnapshot = null;
    P.aiUndo.hidden = true;
  }

  function resetEditor() {
    P.form.reset();
    if (P.image) clearError(P.image);
    setPostImage('');
    hidePostAiUndo();
    P.author.value = state.profile.author;
    P.headline.value = state.profile.headline;
    editingPostId = null;
    setEditorStatus('Draft');
    clearPostError();
    setPreview('linkedin');
    updatePreview();
  }

  /** Creates or updates the post currently in the editor. Returns the saved post or null. */
  function savePost(status) {
    if (postImageBusy) {
      toast('Your image is still being processed. Try again in a second.', 'info');
      return null;
    }
    const content = P.content.value.trim();
    if (!content) {
      showPostError('Please write your post content first.');
      P.content.focus();
      return null;
    }

    const existing = state.posts.find((p) => p.id === editingPostId);
    const scheduledFor = isDateStr(P.schedule.value) ? P.schedule.value : '';
    // A post that was already published keeps its "posted" mark unless it is re-scheduled for another day
    const keepPosted = existing && existing.postedAt && (!scheduledFor || scheduledFor === existing.scheduledFor);

    const now = nowISO();
    const data = {
      title: clamp(P.title.value.trim(), 80),
      author: clamp(P.author.value.trim(), 60),
      headline: clamp(P.headline.value.trim(), 100),
      content: clamp(content, 3000),
      hashtags: clamp(P.hashtags.value.trim(), 200),
      image: postImage,
      target: oneOf(P.target.value, ['linkedin', 'facebook'], 'linkedin'),
      status,
      scheduledFor,
      postedAt: keepPosted ? existing.postedAt : ''
    };
    const label = data.title || clamp(data.content, 40);

    let post;
    let rollback;
    if (existing) {
      const before = { ...existing };
      Object.assign(existing, data, { updatedAt: now });
      post = existing;
      rollback = () => Object.assign(existing, before);
    } else {
      post = { id: uid(), ...data, createdAt: now, updatedAt: now };
      state.posts.unshift(post);
      rollback = () => { state.posts = state.posts.filter((p) => p !== post); };
    }

    // If localStorage is full, undo the change so memory and storage never disagree
    if (!Store.set(KEYS.posts, state.posts)) {
      rollback();
      return null;
    }

    if (existing) {
      logActivity(`${status === 'Approved' ? 'Approved' : 'Updated'} post: ${label}`);
    } else {
      editingPostId = post.id;
      logActivity(`${status === 'Approved' ? 'Approved' : 'Saved draft'}: ${label}`);
    }
    setEditorStatus(status);
    refreshPostViews();
    return post;
  }

  /** Re-draws everything that depends on the saved posts. */
  function refreshPostViews() {
    renderPosts();
    renderQueue();
    renderDashboard();
  }

  function renderPosts() {
    const filter = P.filter.value;
    const posts = state.posts.filter((p) => filter === 'all' || p.status === filter);

    P.list.innerHTML = posts
      .map((p) => {
        const title = p.title || clamp(p.content, 50);
        const when = p.postedAt
          ? ` · Posted ${esc(formatDate(p.postedAt))}`
          : p.scheduledFor ? ` · Scheduled ${esc(formatDay(p.scheduledFor))}` : '';
        return `<li class="item" data-id="${esc(p.id)}">
          <div class="item__main">
            <div class="item__title">${esc(title)} <span class="badge ${statusClass(p.status)}">${esc(p.status)}</span></div>
            <div class="item__meta">${p.target === 'facebook' ? 'Facebook' : 'LinkedIn'}${p.image ? ' · with image' : ''}${when} · Updated ${esc(formatDate(p.updatedAt))}</div>
            <p class="item__excerpt">${esc(p.content)}</p>
          </div>
          <div class="item__actions">
            <button class="btn btn--secondary btn--sm" type="button" data-action="publish-post" data-id="${esc(p.id)}" title="Copy and open ${p.target === 'facebook' ? 'Facebook' : 'LinkedIn'}">Copy &amp; Open</button>
            <button class="btn btn--secondary btn--sm" type="button" data-action="edit-post" data-id="${esc(p.id)}">Edit</button>
            <button class="btn btn--secondary btn--sm" type="button" data-action="copy-post" data-id="${esc(p.id)}">Copy</button>
            <button class="btn btn--danger btn--sm" type="button" data-action="delete-post" data-id="${esc(p.id)}">Delete</button>
          </div>
        </li>`;
      })
      .join('');

    P.empty.hidden = posts.length > 0;
    P.empty.textContent = state.posts.length
      ? 'No posts match this filter.'
      : 'No saved posts yet. Write one above and press “Save Draft”.';
  }

  /* ----- Daily Post Queue ----- */
  function getQueue() {
    return state.posts
      .filter((p) => p.scheduledFor && !p.postedAt)
      .sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor) || b.updatedAt.localeCompare(a.updatedAt));
  }

  function renderQueue() {
    if (!Q.list) return;
    const today = todayStr();
    const queue = getQueue();

    Q.list.innerHTML = queue
      .map((p) => {
        const due = p.scheduledFor <= today;
        const late = p.scheduledFor < today;
        const dateBadge = late
          ? `<span class="badge badge--due">Overdue · ${esc(formatDay(p.scheduledFor))}</span>`
          : due
            ? '<span class="badge badge--due">Due today</span>'
            : `<span class="badge badge--upcoming">${esc(formatDay(p.scheduledFor))}</span>`;
        const primary = p.status === 'Draft'
          ? `<button class="btn btn--primary btn--sm" type="button" data-action="queue-approve" data-id="${esc(p.id)}">Approve &amp; Copy</button>`
          : `<button class="btn btn--secondary btn--sm" type="button" data-action="copy-post" data-id="${esc(p.id)}">Copy</button>`;

        return `<li class="item${due ? ' item--due' : ''}" data-id="${esc(p.id)}">
          <div class="item__main">
            <div class="item__title">${esc(postLabel(p))} ${dateBadge} <span class="badge ${statusClass(p.status)}">${esc(p.status)}</span></div>
            <div class="item__meta">${p.target === 'facebook' ? 'Facebook' : 'LinkedIn'}${p.image ? ' · with image' : ''}</div>
            <p class="item__excerpt">${esc(p.content)}</p>
          </div>
          <div class="item__actions">
            ${primary}
            <button class="btn btn--secondary btn--sm" type="button" data-action="publish-post" data-id="${esc(p.id)}" title="Copy and open ${p.target === 'facebook' ? 'Facebook' : 'LinkedIn'}">Copy &amp; Open</button>
            <button class="btn btn--secondary btn--sm" type="button" data-action="edit-post" data-id="${esc(p.id)}">Review</button>
            <button class="btn btn--secondary btn--sm" type="button" data-action="queue-posted" data-id="${esc(p.id)}">Mark Posted</button>
            <button class="btn btn--ghost btn--sm" type="button" data-action="queue-unschedule" data-id="${esc(p.id)}">Remove</button>
          </div>
        </li>`;
      })
      .join('');

    Q.count.textContent = queue.length;
    Q.empty.hidden = queue.length > 0;
  }

  /** Loads a saved post into the editor. {silent:true} skips scrolling, focus and the toast. */
  function editPost(id, { silent = false } = {}) {
    const post = state.posts.find((p) => p.id === id);
    if (!post) return;
    editingPostId = post.id;
    P.title.value = post.title;
    P.author.value = post.author || state.profile.author;
    P.headline.value = post.headline || state.profile.headline;
    P.content.value = post.content;
    P.hashtags.value = post.hashtags;
    P.schedule.value = post.scheduledFor;
    if (P.image) { P.image.value = ''; clearError(P.image); }
    setPostImage(post.image || '');
    hidePostAiUndo();
    clearPostError();
    setEditorStatus(post.status);
    setPreview(post.target);
    updatePreview();
    if (!silent) {
      P.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
      P.content.focus();
      toast('Post loaded into the editor', 'info');
    }
  }

  async function approveFromEditor() {
    const post = savePost('Approved');
    if (!post) return;
    const ok = await copyText(buildPostText(post.content, post.hashtags));
    const platform = P.target.value === 'facebook' ? 'Facebook' : 'LinkedIn';
    if (ok) toast(`Approved and copied for ${platform}. Paste it into your post.`);
    else toast('Approved, but copying failed. Select the text in the editor and copy it manually.', 'error', 4500);
  }

  /** "Copy & Open LinkedIn / Facebook" buttons of the editor. Does not change the post's status. */
  async function publishFromEditor(platform) {
    if (postImageBusy) {
      toast('Your image is still being processed. Try again in a second.', 'info');
      return;
    }
    if (!P.content.value.trim()) {
      showPostError('Please write your post content first.');
      P.content.focus();
      return;
    }
    clearPostError();
    setPreview(platform); // keep the preview and "Copy format" in line with what was copied
    await copyAndOpenPlatform(platform, {
      content: P.content.value,
      hashtags: P.hashtags.value,
      hasImage: !!postImage
    });
  }

  /** Approves a saved post straight from the queue and copies it. */
  async function approveStoredPost(id) {
    if (id === editingPostId) { await approveFromEditor(); return; } // keep the editor and storage in sync
    const post = state.posts.find((p) => p.id === id);
    if (!post) return;
    const before = { status: post.status, updatedAt: post.updatedAt };
    post.status = 'Approved';
    post.updatedAt = nowISO();
    if (!Store.set(KEYS.posts, state.posts)) { Object.assign(post, before); return; }
    logActivity(`Approved post: ${postLabel(post)}`);
    refreshPostViews();
    const ok = await copyText(buildPostText(post.content, post.hashtags));
    toast(ok ? `Approved and copied for ${post.target === 'facebook' ? 'Facebook' : 'LinkedIn'}.` : 'Approved, but copying failed. Open the post and copy it manually.', ok ? 'success' : 'error', 4000);
  }

  /** Shared click handler for the Saved Posts list and the Post Queue list. */
  async function handlePostAction(btn) {
    const post = state.posts.find((p) => p.id === btn.dataset.id);
    if (!post) return;

    switch (btn.dataset.action) {
      case 'edit-post':
        editPost(post.id);
        break;

      case 'copy-post': {
        const ok = await copyText(buildPostText(post.content, post.hashtags));
        toast(ok ? 'Post copied to clipboard' : 'Copy failed. Please copy it manually.', ok ? 'success' : 'error');
        break;
      }

      case 'publish-post':
        // Uses the post's own platform. No await before this call, so the click still counts for the clipboard.
        await copyAndOpenPlatform(post.target, { content: post.content, hashtags: post.hashtags, hasImage: !!post.image });
        break;

      case 'queue-approve':
        await approveStoredPost(post.id);
        break;

      case 'queue-posted': {
        const before = { status: post.status, postedAt: post.postedAt, updatedAt: post.updatedAt };
        post.status = 'Approved';
        post.postedAt = nowISO();
        post.updatedAt = post.postedAt;
        if (!Store.set(KEYS.posts, state.posts)) { Object.assign(post, before); break; }
        logActivity(`Marked as posted: ${postLabel(post)}`);
        refreshPostViews();
        if (editingPostId === post.id) editPost(post.id, { silent: true });
        toast('Marked as posted. It left the queue.');
        break;
      }

      case 'queue-unschedule': {
        const before = { scheduledFor: post.scheduledFor, postedAt: post.postedAt, updatedAt: post.updatedAt };
        post.scheduledFor = '';
        post.postedAt = '';
        post.updatedAt = nowISO();
        if (!Store.set(KEYS.posts, state.posts)) { Object.assign(post, before); break; }
        logActivity(`Removed from queue: ${postLabel(post)}`);
        refreshPostViews();
        if (editingPostId === post.id) P.schedule.value = '';
        toast('Removed from the queue', 'info');
        break;
      }

      case 'delete-post':
        if (!confirm('Delete this post? This cannot be undone.')) break;
        state.posts = state.posts.filter((p) => p.id !== post.id);
        Store.set(KEYS.posts, state.posts);
        if (editingPostId === post.id) resetEditor();
        logActivity(`Deleted post: ${postLabel(post)}`);
        refreshPostViews();
        toast('Post deleted', 'info');
        break;

      default:
        break;
    }
  }

  /** "Generate with Real AI" for the post editor. */
  function bindPostAi() {
    P.aiBtn.addEventListener('click', async () => {
      const text = P.content.value.trim();
      if (!text) {
        showPostError('Type a topic or rough draft first, then use the AI helper.');
        P.content.focus();
        return;
      }
      const platform = P.target.value === 'facebook' ? 'facebook' : 'linkedin';
      const tone = P.aiTone.value.toLowerCase();

      const result = await runAi(P.aiBtn, 'Writing with AI…', AI_TASKS[platform]({ tone, text }), { system: aiSystemPrompt() });
      if (!result) return;

      const { body, hashtags } = splitTrailingHashtags(cleanAiText(result));
      postAiSnapshot = { content: P.content.value, hashtags: P.hashtags.value };
      P.content.value = clamp(body, 3000);
      if (hashtags) P.hashtags.value = clamp(hashtags, 200);
      clearPostError();
      revertApprovalIfNeeded('AI changed the text. This post is a Draft again until you re-approve it.');
      updatePreview();
      P.aiUndo.hidden = false;
      toast(`Written for ${platform === 'facebook' ? 'Facebook' : 'LinkedIn'}. Review it, then approve.`);
    });

    P.aiUndo.addEventListener('click', () => {
      if (!postAiSnapshot) return;
      P.content.value = postAiSnapshot.content;
      P.hashtags.value = postAiSnapshot.hashtags;
      hidePostAiUndo();
      updatePreview();
      toast('Your previous text is back', 'info');
    });
  }

  function bindSocial() {
    clearErrorOnInput(P.form);

    // The status can only become "Approved" through the Approve buttons.
    P.status.disabled = true;
    P.status.title = 'Status changes to Approved when you click “Approve & Copy Post”';

    P.form.addEventListener('input', (e) => {
      const t = e.target;
      if (t === P.target) { setPreview(P.target.value); return; }
      // These fields never change the approval or the preview text
      if (t === P.status || t === P.image || t === P.schedule || t === P.aiTone) return;

      if (t === P.content) clearPostError();
      if (t === P.content || t === P.hashtags) {
        P.aiUndo.hidden = true; // a manual edit makes the old snapshot misleading
        postAiSnapshot = null;
      }

      revertApprovalIfNeeded('Post edited. It is a Draft again until you re-approve it.');

      if (t === P.author || t === P.headline) {
        state.profile = { author: clamp(P.author.value.trim(), 60), headline: clamp(P.headline.value.trim(), 100) };
        Store.set(KEYS.profile, state.profile);
      }
      updatePreview();
    });

    // Quick schedule buttons: Today / Tomorrow
    P.form.addEventListener('click', (e) => {
      const quick = e.target.closest('[data-quick-date]');
      if (quick) P.schedule.value = addDaysStr(Number(quick.dataset.quickDate) || 0);
    });

    P.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const saved = savePost(editorStatus);
      if (saved) {
        const queued = saved.scheduledFor && !saved.postedAt ? ` and queued for ${formatDay(saved.scheduledFor)}` : '';
        toast(saved.status === 'Approved' ? `Post saved${queued}` : `Draft saved${queued}`);
      }
    });

    $('#approve-copy-btn').addEventListener('click', approveFromEditor);
    $('#open-linkedin-btn').addEventListener('click', () => publishFromEditor('linkedin'));
    $('#open-facebook-btn').addEventListener('click', () => publishFromEditor('facebook'));

    $('#clear-post-btn').addEventListener('click', () => {
      resetEditor();
      P.content.focus();
    });

    $$('[data-preview]').forEach((chip) => chip.addEventListener('click', () => setPreview(chip.dataset.preview)));
    P.filter.addEventListener('change', renderPosts);

    const onListClick = (e) => {
      const btn = e.target.closest('[data-action]');
      if (btn) handlePostAction(btn);
    };
    P.list.addEventListener('click', onListClick);
    Q.list.addEventListener('click', onListClick);
  }

  /* ---------------------------------------------------------
     9. JOB & GMAIL TRACKER
     --------------------------------------------------------- */
  const J = {
    form: $('#job-form'),
    formTitle: $('#job-form-title'),
    badge: $('#job-status-badge'),
    company: $('#job-company'),
    role: $('#job-role'),
    status: $('#job-status'),
    link: $('#job-link'),
    email: $('#job-email'),
    source: $('#job-source'),
    subject: $('#job-subject'),
    pitch: $('#job-pitch'),
    pitchCount: $('#pitch-count'),
    saveBtn: $('#save-job-btn'),
    aiPitchBtn: $('#job-ai-pitch-btn'),
    aiReplyBtn: $('#job-ai-reply-btn'),
    aiUndo: $('#job-ai-undo'),
    list: $('#jobs-list'),
    empty: $('#jobs-empty'),
    count: $('#jobs-count'),
    search: $('#job-search'),
    filter: $('#job-filter')
  };

  let editingJobId = null;
  let jobAiSnapshot = null; // { pitch, subject } before the last AI rewrite (for Undo)

  function updateJobBadge() {
    J.badge.textContent = J.status.value;
    J.badge.className = 'badge ' + statusClass(J.status.value);
  }

  function hideJobAiUndo() {
    jobAiSnapshot = null;
    J.aiUndo.hidden = true;
  }

  function resetJobForm() {
    J.form.reset();
    clearAllErrors(J.form);
    hideJobAiUndo();
    editingJobId = null;
    J.formTitle.textContent = 'Add Job Application';
    J.saveBtn.textContent = 'Save Job';
    J.pitchCount.textContent = '0';
    updateJobBadge();
  }

  /** Validates the whole form. Returns clean values or null. */
  function validateJobForm() {
    clearAllErrors(J.form);
    let firstInvalid = null;
    const fail = (input, msg) => {
      setError(input, msg);
      if (!firstInvalid) firstInvalid = input;
    };

    const company = J.company.value.trim();
    const role = J.role.value.trim();
    const linkRaw = J.link.value.trim();
    const emailRaw = J.email.value.trim();

    if (!company) fail(J.company, 'Company name is required.');
    if (!role) fail(J.role, 'Role is required.');

    let link = '';
    if (linkRaw) {
      link = normalizeUrl(linkRaw);
      if (!link) fail(J.link, 'Enter a valid link, e.g. https://company.com/careers');
    }
    if (emailRaw && !isEmail(emailRaw)) fail(J.email, 'Enter a valid email address.');

    if (firstInvalid) {
      firstInvalid.focus();
      return null;
    }
    return {
      company: clamp(company, 80),
      role: clamp(role, 80),
      link,
      email: emailRaw,
      status: oneOf(J.status.value, JOB_STATUSES, 'Draft'),
      subject: clamp(J.subject.value.trim(), 150),
      source: clamp(J.source.value.trim(), 4000),
      pitch: clamp(J.pitch.value.trim(), 5000)
    };
  }

  function defaultSubject(company, role) {
    if (role && company) return `Application for ${role} at ${company}`;
    return role ? `Application for ${role}` : '';
  }

  /** Opens Gmail's compose window pre-filled with recipient, subject and body. */
  function openGmailCompose({ to, subject, body }) {
    let url = 'https://mail.google.com/mail/?view=cm&fs=1';
    if (to) url += '&to=' + encodeURIComponent(to);
    url += '&su=' + encodeURIComponent(subject || '');
    const withBody = url + '&body=' + encodeURIComponent(body || '');

    // Very long links can be rejected by browsers/Gmail. Fall back to clipboard in that case.
    if (withBody.length > 7500) {
      const copying = copyText(body);
      openExternal(url);
      copying.then((ok) =>
        toast(ok ? 'Pitch is too long for a link. It was copied, so paste it into Gmail.' : 'Pitch is too long for a link. Copy it manually.', 'info', 4500)
      );
      return;
    }
    openExternal(withBody);
    toast('Opening Gmail compose…', 'info');
  }

  function renderJobs() {
    const q = J.search.value.trim().toLowerCase();
    const filter = J.filter.value;

    const jobs = state.jobs.filter((j) => {
      const matchStatus = filter === 'all' || j.status === filter;
      const matchText = !q || j.company.toLowerCase().includes(q) || j.role.toLowerCase().includes(q);
      return matchStatus && matchText;
    });

    J.list.innerHTML = jobs
      .map((j) => {
        const next = j.status === 'Draft' ? 'Mark Applied' : j.status === 'Applied' ? 'Mark Interview' : '';
        const meta = [
          `Updated ${esc(formatDate(j.updatedAt))}`,
          j.email ? esc(j.email) : '',
          j.link ? `<a class="job-link" href="${esc(j.link)}" target="_blank" rel="noopener noreferrer">View posting ↗</a>` : ''
        ].filter(Boolean).join(' · ');

        return `<li class="item" data-id="${esc(j.id)}">
          <div class="item__main">
            <div class="item__title">${esc(j.company)} <span class="muted">·</span> ${esc(j.role)} <span class="badge ${statusClass(j.status)}">${esc(j.status)}</span></div>
            <div class="item__meta">${meta}</div>
            ${j.pitch ? `<p class="item__excerpt">${esc(j.pitch)}</p>` : ''}
          </div>
          <div class="item__actions">
            ${next ? `<button class="btn btn--primary btn--sm" type="button" data-action="advance-job" data-id="${esc(j.id)}">${next}</button>` : ''}
            <button class="btn btn--secondary btn--sm" type="button" data-action="edit-job" data-id="${esc(j.id)}">Edit</button>
            <button class="btn btn--secondary btn--sm" type="button" data-action="copy-job" data-id="${esc(j.id)}">Copy</button>
            <button class="btn btn--secondary btn--sm" type="button" data-action="gmail-job" data-id="${esc(j.id)}">Gmail</button>
            <button class="btn btn--danger btn--sm" type="button" data-action="delete-job" data-id="${esc(j.id)}">Delete</button>
          </div>
        </li>`;
      })
      .join('');

    J.count.textContent = jobs.length;
    J.empty.hidden = jobs.length > 0;
    J.empty.textContent = state.jobs.length
      ? 'No jobs match your search or filter.'
      : 'No jobs tracked yet. Fill in the form above to add your first one.';
  }

  function editJob(id) {
    const job = state.jobs.find((j) => j.id === id);
    if (!job) return;
    clearAllErrors(J.form);
    hideJobAiUndo();
    editingJobId = job.id;
    J.company.value = job.company;
    J.role.value = job.role;
    J.status.value = job.status;
    J.link.value = job.link;
    J.email.value = job.email;
    J.source.value = job.source;
    J.subject.value = job.subject;
    J.pitch.value = job.pitch;
    J.pitchCount.textContent = job.pitch.length;
    J.formTitle.textContent = 'Edit Job Application';
    J.saveBtn.textContent = 'Update Job';
    updateJobBadge();
    J.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    J.company.focus();
    toast('Job loaded into the form', 'info');
  }

  /** Text sent to the AI: company and role context plus the pasted job post / HR email. */
  function jobAiInput() {
    const lines = [];
    const company = J.company.value.trim();
    const role = J.role.value.trim();
    if (company) lines.push(`Company: ${company}`);
    if (role) lines.push(`Role: ${role}`);
    return (lines.length ? lines.join('\n') + '\n\n' : '') + J.source.value.trim();
  }

  /** "Generate with Real AI" buttons of the Job Tracker (cover letter + HR reply). */
  function bindJobAi() {
    const run = async (btn, kind, busyLabel) => {
      clearError(J.source);
      if (!J.source.value.trim()) {
        setError(J.source, kind === 'reply' ? 'Paste the HR email you received first.' : 'Paste the job description first.');
        J.source.focus();
        return;
      }
      const tone = 'professional and friendly';
      const result = await runAi(btn, busyLabel, AI_TASKS[kind]({ tone, text: jobAiInput() }), { system: aiSystemPrompt() });
      if (!result) return;

      const { subject, body } = splitSubject(cleanAiText(result));
      jobAiSnapshot = { pitch: J.pitch.value, subject: J.subject.value };
      J.pitch.value = clamp(body, 5000);
      J.pitchCount.textContent = J.pitch.value.length;
      if (subject && (kind === 'reply' || !J.subject.value.trim())) J.subject.value = clamp(subject, 150);
      J.aiUndo.hidden = false;
      J.pitch.scrollIntoView({ behavior: 'smooth', block: 'center' });
      toast(kind === 'reply' ? 'Reply written. Review it, then open Gmail.' : 'Cover letter written. Review it, then open Gmail.');
    };

    J.aiPitchBtn.addEventListener('click', () => run(J.aiPitchBtn, 'cover', 'Writing with AI…'));
    J.aiReplyBtn.addEventListener('click', () => run(J.aiReplyBtn, 'reply', 'Writing reply…'));

    J.aiUndo.addEventListener('click', () => {
      if (!jobAiSnapshot) return;
      J.pitch.value = jobAiSnapshot.pitch;
      J.subject.value = jobAiSnapshot.subject;
      J.pitchCount.textContent = J.pitch.value.length;
      hideJobAiUndo();
      toast('Your previous text is back', 'info');
    });
  }

  function bindJobs() {
    clearErrorOnInput(J.form);

    J.form.addEventListener('input', (e) => {
      if (e.target === J.pitch) {
        J.pitchCount.textContent = J.pitch.value.length;
        J.aiUndo.hidden = true;
        jobAiSnapshot = null;
      }
      if (e.target === J.status) updateJobBadge();
    });

    J.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const values = validateJobForm();
      if (!values) return;

      const now = nowISO();
      const existing = state.jobs.find((j) => j.id === editingJobId);
      if (existing) {
        const statusChanged = existing.status !== values.status;
        Object.assign(existing, values, { updatedAt: now });
        logActivity(statusChanged
          ? `${existing.company}: status changed to ${existing.status}`
          : `Updated job: ${existing.role} at ${existing.company}`);
        toast('Job updated');
      } else {
        state.jobs.unshift({ id: uid(), ...values, createdAt: now, updatedAt: now });
        logActivity(`Added job: ${values.role} at ${values.company}`);
        toast('Job saved');
      }

      Store.set(KEYS.jobs, state.jobs);
      resetJobForm();
      renderJobs();
      renderDashboard();
    });

    $('#reset-job-btn').addEventListener('click', resetJobForm);

    $('#copy-gmail-btn').addEventListener('click', async () => {
      const pitch = J.pitch.value.trim();
      if (!pitch) {
        toast('Write your cover letter / pitch first.', 'error');
        J.pitch.focus();
        return;
      }
      const ok = await copyText(pitch);
      toast(ok ? 'Pitch copied. Paste it into Gmail.' : 'Copy failed. Please copy it manually.', ok ? 'success' : 'error');
    });

    $('#open-gmail-btn').addEventListener('click', () => {
      clearAllErrors(J.form);
      const to = J.email.value.trim();
      const pitch = J.pitch.value.trim();
      const subject = J.subject.value.trim() || defaultSubject(J.company.value.trim(), J.role.value.trim());

      if (to && !isEmail(to)) {
        setError(J.email, 'Enter a valid email address.');
        J.email.focus();
        return;
      }
      if (!to && !pitch && !subject) {
        toast('Add a recipient, subject or pitch first.', 'error');
        return;
      }
      openGmailCompose({ to, subject, body: pitch });
    });

    J.search.addEventListener('input', renderJobs);
    J.filter.addEventListener('change', renderJobs);

    J.list.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const job = state.jobs.find((j) => j.id === btn.dataset.id);
      if (!job) return;

      switch (btn.dataset.action) {
        case 'edit-job':
          editJob(job.id);
          break;
        case 'copy-job': {
          if (!job.pitch) { toast('This job has no pitch text yet.', 'error'); break; }
          const ok = await copyText(job.pitch);
          toast(ok ? 'Pitch copied. Paste it into Gmail.' : 'Copy failed. Please copy it manually.', ok ? 'success' : 'error');
          break;
        }
        case 'gmail-job':
          openGmailCompose({
            to: job.email,
            subject: job.subject || defaultSubject(job.company, job.role),
            body: job.pitch
          });
          break;
        case 'advance-job': {
          job.status = job.status === 'Draft' ? 'Applied' : 'Interview';
          job.updatedAt = nowISO();
          Store.set(KEYS.jobs, state.jobs);
          logActivity(`${job.company}: status changed to ${job.status}`);
          renderJobs();
          renderDashboard();
          toast(`Marked as ${job.status}`);
          break;
        }
        case 'delete-job':
          if (!confirm(`Delete the application for ${job.company}? This cannot be undone.`)) break;
          state.jobs = state.jobs.filter((j) => j.id !== job.id);
          Store.set(KEYS.jobs, state.jobs);
          if (editingJobId === job.id) resetJobForm();
          logActivity(`Deleted job: ${job.role} at ${job.company}`);
          renderJobs();
          renderDashboard();
          toast('Job deleted', 'info');
          break;
        default:
          break;
      }
    });
  }

  /* ---------------------------------------------------------
     10. PORTFOLIO SHOWCASE
     --------------------------------------------------------- */
  const grid = $('#portfolio-grid');
  let projectFilter = 'all';
  let editingProjectId = null;
  let projectImage = '';   // compressed data URL for the project being edited ('' = none)
  let PR = {};             // project modal elements (the modal is created by JS below)

  function renderProjects() {
    const projects = state.projects.filter((p) => projectFilter === 'all' || p.category === projectFilter);

    grid.innerHTML = projects
      .map((p) => {
        const thumb = p.thumb || CATEGORY_THUMB[p.category] || 'd';
        const emoji = p.emoji || CATEGORY_EMOJI[p.category] || '🚀';
        const label = p.label ? `${CATEGORY_LABEL[p.category]} · ${p.label}` : CATEGORY_LABEL[p.category];
        const image = p.image
          ? `<img src="${esc(p.image)}" alt="${esc(p.title)} preview" loading="lazy" decoding="async" />`
          : '';
        return `<article class="project-card" data-category="${esc(p.category)}" data-id="${esc(p.id)}">
          <div class="project-card__thumb project-card__thumb--${esc(thumb)}${p.image ? ' has-image' : ''}">
            <span aria-hidden="true">${esc(emoji)}</span>${image}
          </div>
          <div class="project-card__body">
            <span class="badge badge--cat">${esc(label)}</span>
            <h3>${esc(p.title)}</h3>
            <p>${esc(p.description)}</p>
            <ul class="tags" aria-label="Tech stack">${p.tags.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
            <div class="item__actions" style="justify-content:flex-start">
              ${p.url ? `<a class="btn btn--secondary btn--sm" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">View Live Site ↗</a>` : ''}
              <button class="btn btn--ghost btn--sm" type="button" data-action="edit-project" data-id="${esc(p.id)}">Edit</button>
              <button class="btn btn--ghost btn--sm" type="button" data-action="delete-project" data-id="${esc(p.id)}">Delete</button>
            </div>
          </div>
        </article>`;
      })
      .join('');

    if (!projects.length) {
      grid.innerHTML = `<div class="empty-state" style="grid-column:1/-1">${
        state.projects.length ? 'No projects in this category yet.' : 'No projects yet. Click “Add Project” to create your first one.'
      }</div>`;
    }

    // If an image ever fails to load, fall back to the gradient + emoji banner
    $$('.project-card__thumb.has-image img', grid).forEach((img) =>
      img.addEventListener('error', () => {
        img.parentElement.classList.remove('has-image');
        img.remove();
      }, { once: true })
    );
  }

  function buildProjectModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.id = 'project-modal';
    modal.hidden = true;
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-labelledby', 'project-modal-title');
    modal.innerHTML = `
      <div class="modal__backdrop" data-close-modal></div>
      <div class="modal__dialog">
        <button class="icon-btn modal__close" type="button" data-close-modal aria-label="Close dialog">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
        <h3 id="project-modal-title">Add Project</h3>
        <p class="muted">Saved in this browser and shown in your portfolio.</p>
        <form id="project-form" novalidate autocomplete="off">
          <div class="field">
            <label for="project-title">Project title <span class="req">*</span></label>
            <input type="text" id="project-title" maxlength="80" required />
            <span class="field-error" id="project-title-error" role="alert"></span>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="project-category">Category</label>
              <select id="project-category">
                <option value="wordpress">WordPress</option>
                <option value="woocommerce">WooCommerce</option>
                <option value="frontend">Frontend</option>
              </select>
            </div>
            <div class="field">
              <label for="project-emoji">Emoji <span class="muted">(optional)</span></label>
              <input type="text" id="project-emoji" maxlength="8" placeholder="🚀" />
            </div>
          </div>
          <div class="field">
            <label for="project-url">Live URL</label>
            <input type="text" id="project-url" placeholder="https://yourproject.com" />
            <span class="field-error" id="project-url-error" role="alert"></span>
          </div>
          <div class="field">
            <label for="project-description">Description</label>
            <textarea id="project-description" rows="4" maxlength="300" placeholder="What did you build and what was the result?"></textarea>
          </div>
          <div class="field">
            <label for="project-tags">Tech stack <span class="muted">(comma separated)</span></label>
            <input type="text" id="project-tags" maxlength="200" placeholder="WordPress, Elementor, PHP" />
          </div>
          <div class="field">
            <label for="project-image">Project Logo or Screenshot <span class="muted">(optional)</span></label>
            <input type="file" id="project-image" accept="image/*" />
            <span class="field-error" id="project-image-error" role="alert"></span>
            <div class="image-field" id="project-image-box" hidden>
              <img class="image-field__preview" id="project-image-preview" alt="Selected project image preview" />
              <button class="btn btn--ghost btn--sm" id="project-image-remove" type="button">Remove Image</button>
            </div>
            <small class="muted">Auto-resized to max 600px wide and compressed to fit in browser storage.</small>
          </div>
          <div class="btn-row">
            <button class="btn btn--primary" id="project-save-btn" type="submit">Save Project</button>
            <button class="btn btn--ghost" type="button" data-close-modal>Cancel</button>
          </div>
        </form>
      </div>`;
    document.body.appendChild(modal);

    PR = {
      modal,
      form: $('#project-form', modal),
      heading: $('#project-modal-title', modal),
      title: $('#project-title', modal),
      category: $('#project-category', modal),
      emoji: $('#project-emoji', modal),
      url: $('#project-url', modal),
      description: $('#project-description', modal),
      tags: $('#project-tags', modal),
      image: $('#project-image', modal),
      imageBox: $('#project-image-box', modal),
      imagePreview: $('#project-image-preview', modal),
      imageRemove: $('#project-image-remove', modal),
      saveBtn: $('#project-save-btn', modal)
    };
    clearErrorOnInput(PR.form);
    PR.form.addEventListener('submit', onProjectSubmit);
    PR.image.addEventListener('change', onProjectImageChange);
    PR.imageRemove.addEventListener('click', () => setProjectImage(''));
  }

  /** Shows / hides the selected image in the modal. */
  function setProjectImage(dataUrl) {
    projectImage = dataUrl || '';
    PR.imageBox.hidden = !projectImage;
    if (projectImage) {
      PR.imagePreview.src = projectImage;
    } else {
      PR.imagePreview.removeAttribute('src');
      PR.image.value = '';
    }
  }

  async function onProjectImageChange() {
    clearError(PR.image);
    const file = PR.image.files && PR.image.files[0];
    if (!file) return;

    PR.saveBtn.disabled = true; // block saving while the image is being compressed
    try {
      setProjectImage(await resizeImageFile(file));
    } catch (err) {
      setError(PR.image, err.message || 'Could not process this image.');
      PR.image.value = ''; // keep any previous image, discard the failed file
    } finally {
      PR.saveBtn.disabled = false;
    }
  }

  function openProjectModal(id) {
    const project = id ? state.projects.find((p) => p.id === id) : null;
    PR.form.reset();
    clearAllErrors(PR.form);
    editingProjectId = project ? project.id : null;
    PR.heading.textContent = project ? 'Edit Project' : 'Add Project';
    PR.saveBtn.textContent = project ? 'Update Project' : 'Save Project';
    setProjectImage(project ? project.image : '');

    if (project) {
      PR.title.value = project.title;
      PR.category.value = project.category;
      PR.emoji.value = project.emoji;
      PR.url.value = project.url;
      PR.description.value = project.description;
      PR.tags.value = project.tags.join(', ');
    }
    openModal('project-modal');
  }

  function onProjectSubmit(e) {
    e.preventDefault();
    clearAllErrors(PR.form);

    const title = PR.title.value.trim();
    const urlRaw = PR.url.value.trim();
    let url = '';
    let firstInvalid = null;

    if (!title) { setError(PR.title, 'Project title is required.'); firstInvalid = PR.title; }
    if (urlRaw) {
      url = normalizeUrl(urlRaw);
      if (!url) { setError(PR.url, 'Enter a valid link, e.g. https://yourproject.com'); firstInvalid = firstInvalid || PR.url; }
    }
    if (firstInvalid) { firstInvalid.focus(); return; }

    const tags = PR.tags.value.split(',').map((t) => clamp(t, 24).trim()).filter(Boolean).slice(0, 8);
    const data = {
      title: clamp(title, 80),
      category: oneOf(PR.category.value, CATEGORIES, 'frontend'),
      emoji: clamp(PR.emoji.value.trim(), 8),
      url,
      description: clamp(PR.description.value.trim(), 300),
      tags,
      image: projectImage
    };

    const existing = state.projects.find((p) => p.id === editingProjectId);
    let rollback;
    if (existing) {
      const before = { ...existing };
      Object.assign(existing, data);
      rollback = () => Object.assign(existing, before);
    } else {
      const created = { id: uid(), label: '', thumb: '', ...data };
      state.projects.unshift(created);
      rollback = () => { state.projects = state.projects.filter((p) => p !== created); };
    }

    // If localStorage is full, undo the change (Store.set already shows an error toast)
    if (!Store.set(KEYS.projects, state.projects)) {
      rollback();
      return;
    }

    logActivity(`${existing ? 'Updated' : 'Added'} project: ${data.title}`);
    toast(existing ? 'Project updated' : 'Project added to your portfolio');
    closeModal(PR.modal);
    renderProjects();
    renderDashboard();
  }

  function bindPortfolio() {
    buildProjectModal();

    $('#add-project-btn').addEventListener('click', () => openProjectModal(null));

    // Category filter chips
    $$('[data-project-filter]').forEach((chip) => {
      chip.addEventListener('click', () => {
        projectFilter = chip.dataset.projectFilter;
        $$('[data-project-filter]').forEach((c) => c.classList.toggle('is-active', c === chip));
        renderProjects();
      });
    });

    // Edit / delete (event delegation)
    grid.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const project = state.projects.find((p) => p.id === btn.dataset.id);
      if (!project) return;

      if (btn.dataset.action === 'edit-project') {
        openProjectModal(project.id);
      } else if (btn.dataset.action === 'delete-project') {
        if (!confirm(`Delete “${project.title}” from your portfolio?`)) return;
        state.projects = state.projects.filter((p) => p.id !== project.id);
        Store.set(KEYS.projects, state.projects);
        logActivity(`Deleted project: ${project.title}`);
        renderProjects();
        renderDashboard();
        toast('Project deleted', 'info');
      }
    });
  }

  /* ---------------------------------------------------------
     11. CONTACT / HIRE ME MODAL
     Step 1: validate the form  ->  Step 2: "Send via" panel
     (Gmail / WhatsApp / LinkedIn / Facebook, Copy Message, Edit Form)
     --------------------------------------------------------- */
  function bindContact() {
    const modal = $('#hire-modal');
    const form = $('#contact-form');
    const panel = $('#contact-send-panel');
    if (!modal || !form || !panel) return;

    const name = $('#contact-name');
    const email = $('#contact-email');
    const type = $('#contact-type');
    const message = $('#contact-message');
    const intro = $('#hire-intro');
    const summaryEl = $('#contact-summary');
    const note = $('#contact-send-note');
    const dialog = $('.modal__dialog', modal);

    const INTRO_FORM = 'Tell me about your project, then choose how to send it: Gmail, WhatsApp, LinkedIn or Facebook.';
    const INTRO_SEND = 'Looks good! Pick a channel below. You can still go back and edit your details.';
    const enc = encodeURIComponent;

    let inquiry = null;  // { subject, text, name }
    let used = false;    // true once something was sent/copied -> form is cleared on next open

    clearErrorOnInput(form);

    /** Switch between the form view and the "Send via" view. */
    function showView(view) {
      const sending = view === 'send';
      form.hidden = sending;
      panel.hidden = !sending;
      intro.textContent = sending ? INTRO_SEND : INTRO_FORM;
      setNote('');
      if (dialog) dialog.scrollTop = 0;
    }

    function setNote(text, warn) {
      note.textContent = text || '';
      note.classList.toggle('send-note--warn', !!(text && warn));
    }

    /** Builds the formatted inquiry from the (already validated) fields. */
    function buildInquiry() {
      const n = name.value.trim();
      const em = email.value.trim();
      const t = type.value;
      const m = message.value.trim();
      return {
        name: n,
        subject: `Project inquiry: ${t}`,
        text: [
          `Project inquiry: ${t}`,
          '',
          `Name: ${n}`,
          `Email: ${em || 'Not provided'}`,
          `Project type: ${t}`,
          '',
          'Message:',
          m
        ].join('\n')
      };
    }

    /** WhatsApp number as digits only; returns '' while it is still a placeholder / invalid. */
    function whatsappDigits() {
      const d = String(CONFIG.whatsappNumber || '').replace(/\D/g, '').replace(/^0+/, '');
      return /^\d{8,15}$/.test(d) ? d : '';
    }

    const isPlaceholderEmail = () => !isEmail(CONFIG.contactEmail || '') || /@example\.com$/i.test(CONFIG.contactEmail);

    /* ---- Step 1: submit -> validate -> show the Send via panel ---- */
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearAllErrors(form);
      let firstInvalid = null;
      const fail = (input, msg) => { setError(input, msg); firstInvalid = firstInvalid || input; };

      if (!name.value.trim()) fail(name, 'Please enter your name.');
      // Email is optional, but if it is filled in it must be valid.
      if (email.value.trim() && !isEmail(email.value.trim())) fail(email, 'Enter a valid email address, or leave it empty.');
      if (!message.value.trim()) fail(message, 'Please write a short message.');
      if (firstInvalid) { firstInvalid.focus(); return; }

      inquiry = buildInquiry();
      summaryEl.textContent = inquiry.text;
      logActivity(`Contact inquiry prepared for ${inquiry.name}`);
      showView('send');
      const first = $('#send-gmail-btn');
      if (first) setTimeout(() => first.focus(), 40);
    });

    /* ---- Step 2: channel actions ---- */
    async function copyAndOpen(label, url) {
      // Start the copy and open the tab in the same click so browsers don't block the new tab.
      const copying = copyText(inquiry.text);
      openExternal(url);
      const ok = await copying;
      toast(ok
        ? `Copied! Opening ${label}: press Ctrl+V to paste your message.`
        : `Opening ${label}, but copying failed. Go back and use "Copy Message".`,
        ok ? 'success' : 'info', 4200);
      return ok;
    }

    async function sendVia(channel) {
      if (!inquiry) return;
      setNote('');

      if (channel === 'gmail') {
        openExternal(`https://mail.google.com/mail/?view=cm&fs=1&to=${enc(CONFIG.contactEmail)}&su=${enc(inquiry.subject)}&body=${enc(inquiry.text)}`);
        toast('Opening Gmail compose…', 'info');
        if (isPlaceholderEmail()) {
          setNote('Heads up: CONFIG.contactEmail in app.js is still a placeholder. Set your real email so Gmail addresses the message to you.', true);
        }
      } else if (channel === 'whatsapp') {
        const digits = whatsappDigits();
        if (digits) {
          openExternal(`https://wa.me/${digits}?text=${enc(inquiry.text)}`);
          toast('Opening WhatsApp…', 'info');
        } else {
          // Placeholder number: still useful. Copy the text and open WhatsApp's "pick a contact" screen.
          const copying = copyText(inquiry.text);
          openExternal(`https://wa.me/?text=${enc(inquiry.text)}`);
          const ok = await copying;
          setNote('WhatsApp number is not set yet (CONFIG.whatsappNumber in app.js). WhatsApp opened without a recipient: choose a contact' + (ok ? ' (your message is also copied).' : '.'), true);
          toast('WhatsApp number not set. Choose a contact in WhatsApp.', 'info', 4200);
        }
      } else if (channel === 'linkedin') {
        await copyAndOpen('LinkedIn', CONFIG.linkedinUrl);
      } else if (channel === 'facebook') {
        await copyAndOpen('Facebook', CONFIG.facebookUrl);
      } else {
        return;
      }

      used = true;
      const labels = { gmail: 'Gmail', whatsapp: 'WhatsApp', linkedin: 'LinkedIn', facebook: 'Facebook' };
      logActivity(`Contact inquiry from ${inquiry.name} sent via ${labels[channel]}`);
    }

    panel.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-send]');
      if (btn) sendVia(btn.dataset.send);
    });

    $('#send-copy-btn').addEventListener('click', async () => {
      if (!inquiry) return;
      const ok = await copyText(inquiry.text);
      if (ok) { used = true; toast('Message copied to clipboard'); }
      else toast('Could not copy automatically. Select the text above and copy it.', 'error');
    });

    $('#send-edit-btn').addEventListener('click', () => {
      showView('form');
      setTimeout(() => name.focus(), 40);
    });

    /* ---- Every time the modal opens: start on the form; clear it if the last inquiry was already used ---- */
    modalHooks['hire-modal'] = () => {
      if (used) { form.reset(); clearAllErrors(form); inquiry = null; used = false; }
      showView('form');
    };
  }

  /* ---------------------------------------------------------
     12. SMART PROMPT GENERATOR (+ real AI)
     --------------------------------------------------------- */
  function bindPromptGenerator() {
    const form = $('#prompt-form');
    if (!form) return;
    const typeEl = $('#prompt-type');
    const toneEl = $('#prompt-tone');
    const inputEl = $('#prompt-input');
    const outputEl = $('#prompt-output');
    const aiBtn = $('#prompt-ai-btn');
    const aiResult = $('#prompt-ai-result');
    const aiOutput = $('#prompt-ai-output');
    clearErrorOnInput(form);

    /* Prompt templates for pasting into Claude. Each returns an array of lines. */
    const TYPES = {
      linkedin: {
        label: 'Topic or idea',
        hint: 'e.g. How I cut a WooCommerce store\'s load time from 6s to 2s',
        build: ({ about, tone, text }) => [
          'You are an expert LinkedIn ghostwriter for developers and freelancers.',
          '',
          'TASK',
          `Write a LinkedIn post for ${about}.`,
          '',
          'TOPIC / CONTEXT',
          text,
          '',
          'REQUIREMENTS',
          `- Tone: ${tone}`,
          '- Start with a strong hook that works before the "see more" cut-off',
          '- Short paragraphs, 120-220 words, plain language, no buzzword stuffing',
          '- Include one concrete result, example or lesson',
          '- End with a question or a clear call to action',
          '- Finish with 3-5 relevant hashtags on the last line',
          '- Maximum 2 emojis',
          '',
          'OUTPUT FORMAT',
          'Give me 3 versions labelled Version 1, 2 and 3. Then add one sentence on which one to publish and why.'
        ]
      },
      facebook: {
        label: 'Topic or idea',
        hint: 'e.g. Announcing my new WordPress speed optimization service',
        build: ({ about, tone, text }) => [
          'You are a social media copywriter for freelance web developers.',
          '',
          'TASK',
          `Write a Facebook post for ${about}.`,
          '',
          'TOPIC / CONTEXT',
          text,
          '',
          'REQUIREMENTS',
          `- Tone: ${tone}, conversational and easy to read on mobile`,
          '- 60-150 words, a friendly opening line, one clear call to action',
          '- Maximum 3 hashtags and 3 emojis',
          '',
          'OUTPUT FORMAT',
          'Give me 2 versions (Version 1 and Version 2), ready to copy and paste.'
        ]
      },
      cover: {
        label: 'Job description',
        hint: 'Paste the full job description here…',
        build: ({ about, tone, text }) => [
          'You are a senior recruiter and career coach who writes short, effective application emails.',
          '',
          'TASK',
          `Write a Gmail application email (cover letter) from ${about} for the job below.`,
          '',
          'JOB DESCRIPTION',
          text,
          '',
          'REQUIREMENTS',
          `- Tone: ${tone}`,
          '- 150-200 words, no cliches such as "I am writing to express my interest"',
          '- Match my skills to the 3 most important requirements in the job description',
          '- Use only facts I give you. Do not invent experience, numbers or tools',
          '- If you need details about my experience, ask me up to 3 short questions first',
          '- End with a clear next step (a call or a portfolio review)',
          '',
          'OUTPUT FORMAT',
          'Subject line on the first line, then a blank line, then the email body. Plain text only.'
        ]
      },
      proposal: {
        label: 'Client job post',
        hint: 'Paste the client\'s job post or message here…',
        build: ({ about, tone, text }) => [
          'You are an experienced freelancer who wins projects with short, personal proposals.',
          '',
          'TASK',
          `Write a proposal reply from ${about} to the client post below.`,
          '',
          'CLIENT POST',
          text,
          '',
          'REQUIREMENTS',
          `- Tone: ${tone}`,
          '- 120-180 words. Start by showing I understood their problem in one sentence',
          '- Outline my approach in 3 short steps',
          '- Ask 2 smart clarifying questions',
          '- Use only facts I give you. Do not invent past projects or results',
          '- Close with a clear call to action',
          '',
          'OUTPUT FORMAT',
          'The proposal text only, ready to paste into the platform.'
        ]
      }
    };

    function applyType() {
      const t = TYPES[typeEl.value];
      $('#prompt-input-label').textContent = t.label;
      inputEl.placeholder = t.hint;
    }

    /** Validates the input box. Returns the trimmed text or '' (and shows an error). */
    function requireInput() {
      clearError(inputEl);
      const text = inputEl.value.trim();
      if (!text) {
        setError(inputEl, 'Please enter a topic or paste a job description first.');
        inputEl.focus();
      }
      return text;
    }

    /** Builds the Claude prompt, shows it in the output box and returns it ('' if the input is empty). */
    function generate() {
      const text = requireInput();
      if (!text) return '';
      const name = state.profile.author || CONFIG.ownerName;
      const headline = state.profile.headline || CONFIG.ownerHeadline;
      const prompt = TYPES[typeEl.value]
        .build({ about: `${name} (${headline})`, tone: toneEl.value.toLowerCase(), text })
        .join('\n');
      outputEl.value = prompt;
      return prompt;
    }

    typeEl.addEventListener('change', applyType);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (generate()) toast('Prompt generated', 'success');
    });

    $('#prompt-copy-btn').addEventListener('click', async () => {
      const prompt = outputEl.value.trim() || generate();
      if (!prompt) return;
      const ok = await copyText(prompt);
      toast(ok ? 'Prompt copied to clipboard' : 'Copy failed. Select the text and copy it manually.', ok ? 'success' : 'error');
    });

    $('#prompt-open-btn').addEventListener('click', () => {
      const prompt = outputEl.value.trim() || generate();
      if (!prompt) return;

      const copying = copyText(prompt); // always copy first, as a safety net
      const prefilled = 'https://claude.ai/new?q=' + encodeURIComponent(prompt);
      const tooLong = prefilled.length > 6000;
      openExternal(tooLong ? 'https://claude.ai/new' : prefilled);

      copying.then((ok) =>
        toast(
          tooLong
            ? 'Prompt copied. It is long, so paste it into Claude.'
            : ok ? 'Prompt copied and Claude opened. Paste it if the box is empty.' : 'Claude opened. Copy the prompt manually if needed.',
          'info',
          4000
        )
      );
      logActivity('Generated a Claude prompt');
    });

    /* ----- Real AI: write the final text with Gemini ----- */
    aiBtn.addEventListener('click', async () => {
      const text = requireInput();
      if (!text) return;
      const kind = typeEl.value; // linkedin | facebook | cover | proposal
      const result = await runAi(aiBtn, 'Writing with AI…', AI_TASKS[kind]({ tone: toneEl.value.toLowerCase(), text }), { system: aiSystemPrompt() });
      if (!result) return;
      aiOutput.value = cleanAiText(result);
      aiResult.hidden = false;
      aiOutput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      toast('AI result ready. Review it below.');
    });

    $('#prompt-ai-copy-btn').addEventListener('click', async () => {
      const text = aiOutput.value.trim();
      if (!text) return;
      const ok = await copyText(text);
      toast(ok ? 'Result copied to clipboard' : 'Copy failed. Select the text and copy it manually.', ok ? 'success' : 'error');
    });

    // Sends the AI result into the Social Post box or the Gmail pitch box
    $('#prompt-ai-use-btn').addEventListener('click', () => {
      const text = aiOutput.value.trim();
      if (!text) return;
      const kind = typeEl.value;
      closeModal($('#prompt-modal'));

      if (kind === 'linkedin' || kind === 'facebook') {
        const { body, hashtags } = splitTrailingHashtags(text);
        showTab('social', { focus: '#post-content' });
        P.content.value = clamp(body, 3000);
        if (hashtags) P.hashtags.value = clamp(hashtags, 200);
        setPreview(kind);
        clearPostError();
        hidePostAiUndo();
        revertApprovalIfNeeded('Text replaced. This post is a Draft again until you re-approve it.');
        updatePreview();
        toast(`Added to the ${kind === 'facebook' ? 'Facebook' : 'LinkedIn'} post box.`);
      } else {
        const { subject, body } = splitSubject(text);
        showTab('jobs', { focus: '#job-pitch' });
        J.pitch.value = clamp(body, 5000);
        J.pitchCount.textContent = J.pitch.value.length;
        if (subject) J.subject.value = clamp(subject, 150);
        hideJobAiUndo();
        toast('Added to the Gmail pitch box.');
      }
    });

    applyType();
  }

  /* ---------------------------------------------------------
     13. AI & PROFILE SETTINGS (Gemini key, model, Fiverr URL, About me)
     --------------------------------------------------------- */
  function bindSettings() {
    const form = $('#settings-form');
    if (!form) return;
    const S = {
      key: $('#set-gemini-key'),
      toggle: $('#set-key-toggle'),
      status: $('#set-key-status'),
      model: $('#set-model'),
      fiverr: $('#set-fiverr'),
      bio: $('#set-bio'),
      test: $('#set-test-btn'),
      remove: $('#set-key-remove')
    };
    clearErrorOnInput(form);

    /** Fills the form from saved settings every time the modal opens. */
    function fill() {
      clearAllErrors(form);
      const saved = getGeminiKey();
      S.key.value = '';
      S.key.type = 'password';
      S.toggle.textContent = 'Show';
      S.key.placeholder = saved ? 'Key saved. Paste a new key to replace it.' : 'Paste your Gemini API key (AIza…)';
      S.status.textContent = saved
        ? `✓ A key is saved in this browser (ends with …${saved.slice(-4)}).`
        : 'No key saved yet. The AI buttons need one.';
      S.remove.hidden = !saved;
      S.model.value = state.settings.geminiModel;
      S.fiverr.value = isFiverrConfigured() ? state.settings.fiverrUrl : '';
      S.bio.value = state.settings.bio;
    }
    modalHooks['settings-modal'] = fill;

    S.toggle.addEventListener('click', () => {
      const show = S.key.type === 'password';
      S.key.type = show ? 'text' : 'password';
      S.toggle.textContent = show ? 'Hide' : 'Show';
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearAllErrors(form);
      let firstInvalid = null;
      const fail = (input, msg) => { setError(input, msg); firstInvalid = firstInvalid || input; };

      const typedKey = S.key.value.trim();
      const model = S.model.value.trim() || CONFIG.defaultModel;
      const fiverrRaw = S.fiverr.value.trim();

      if (typedKey && !KEY_RE.test(typedKey)) fail(S.key, 'That does not look like a valid API key. Copy it again from Google AI Studio.');
      if (!MODEL_RE.test(model)) fail(S.model, 'Use a model name such as gemini-2.5-flash.');
      let fiverrUrl = CONFIG.defaultFiverrUrl;
      if (fiverrRaw) {
        fiverrUrl = normalizeUrl(fiverrRaw);
        if (!fiverrUrl) fail(S.fiverr, 'Enter a valid link, e.g. https://www.fiverr.com/yourname');
      }
      if (firstInvalid) { firstInvalid.focus(); return; }

      if (typedKey && !setGeminiKey(typedKey)) return;

      state.settings = { fiverrUrl, geminiModel: model, bio: clamp(S.bio.value.trim(), 600) };
      if (!Store.set(KEYS.settings, state.settings)) return;

      applyProfileLinks();
      toast(typedKey ? 'Settings saved. Your Gemini key is stored in this browser.' : 'Settings saved');
      closeModal($('#settings-modal'));
    });

    S.test.addEventListener('click', async () => {
      clearError(S.key);
      clearError(S.model);
      const key = S.key.value.trim() || getGeminiKey();
      const model = S.model.value.trim() || CONFIG.defaultModel;

      if (!key) { setError(S.key, 'Paste your API key first.'); S.key.focus(); return; }
      if (!KEY_RE.test(key)) { setError(S.key, 'That does not look like a valid API key.'); S.key.focus(); return; }
      if (!MODEL_RE.test(model)) { setError(S.model, 'Use a model name such as gemini-2.5-flash.'); S.model.focus(); return; }

      const original = S.test.textContent;
      S.test.disabled = true;
      S.test.classList.add('is-loading');
      S.test.textContent = 'Testing…';
      try {
        await callGemini('Reply with the single word: OK', { key, model, maxTokens: 64, temperature: 0 });
        toast('Gemini connected ✓ Your key works. Press “Save Settings” to keep it.', 'success', 4500);
      } catch (err) {
        toast(err.message || 'The connection test failed.', 'error', 5500);
      } finally {
        S.test.disabled = false;
        S.test.classList.remove('is-loading');
        S.test.textContent = original;
      }
    });

    S.remove.addEventListener('click', () => {
      if (!confirm('Remove the saved Gemini API key from this browser?')) return;
      removeGeminiKey();
      fill();
      toast('API key removed', 'info');
    });
  }

  /* ---------------------------------------------------------
     14. EXPORT / IMPORT JSON BACKUP
     (The Gemini API key is NOT included in backups.)
     --------------------------------------------------------- */
  function exportData() {
    const payload = {
      app: 'DevFlow AI',
      version: 2,
      exportedAt: nowISO(),
      data: {
        posts: state.posts,
        jobs: state.jobs,
        projects: state.projects,
        activity: state.activity,
        profile: state.profile,
        settings: state.settings
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devflow-backup-${todayStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('Backup downloaded (your API key is not included)');
  }

  async function importData(file) {
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) { toast('That file is too large for a DevFlow backup.', 'error'); return; }

    let parsed;
    try {
      parsed = JSON.parse(await file.text());
    } catch (e) {
      toast('Import failed: this is not a valid JSON file.', 'error', 4000);
      return;
    }
    if (!parsed || parsed.app !== 'DevFlow AI' || typeof parsed.data !== 'object' || !parsed.data) {
      toast('Import failed: this is not a DevFlow AI backup.', 'error', 4000);
      return;
    }
    if (!confirm('Import this backup? Data in the file will replace the matching data currently saved in this browser.')) return;

    const d = parsed.data;
    if (Array.isArray(d.posts)) state.posts = sanitizeList(d.posts, sanitizePost);
    if (Array.isArray(d.jobs)) state.jobs = sanitizeList(d.jobs, sanitizeJob);
    if (Array.isArray(d.projects)) state.projects = sanitizeList(d.projects, sanitizeProject);
    if (Array.isArray(d.activity)) state.activity = sanitizeList(d.activity, sanitizeActivity).slice(0, CONFIG.maxActivity);
    if (d.profile && typeof d.profile === 'object') {
      state.profile = { author: clamp(d.profile.author, 60), headline: clamp(d.profile.headline, 100) };
    }
    if (d.settings && typeof d.settings === 'object') state.settings = sanitizeSettings(d.settings);

    Store.set(KEYS.posts, state.posts);
    Store.set(KEYS.jobs, state.jobs);
    Store.set(KEYS.projects, state.projects);
    Store.set(KEYS.activity, state.activity);
    Store.set(KEYS.profile, state.profile);
    Store.set(KEYS.settings, state.settings);

    resetEditor();
    resetJobForm();
    applyProfileLinks();
    renderAll();
    logActivity('Imported a backup file');
    toast('Backup imported successfully');
  }

  function bindBackup() {
    const input = $('#import-file-input');
    $('#export-data-btn').addEventListener('click', exportData);
    $('#import-data-btn').addEventListener('click', () => input.click());
    input.addEventListener('change', async () => {
      await importData(input.files[0]);
      input.value = ''; // allow importing the same file again
    });
  }

  /* ---------------------------------------------------------
     15. INIT
     --------------------------------------------------------- */
  function renderAll() {
    renderActivity();
    renderDashboard();   // also draws the reminder banner
    renderPosts();
    renderQueue();
    renderJobs();
    renderProjects();
  }

  function bindGlobal() {
    // Sidebar tabs, quick actions, modals, Fiverr link guard, banner "Review" buttons (event delegation)
    document.addEventListener('click', (e) => {
      const nav = e.target.closest('.nav-item[data-tab]');
      if (nav) return showTab(nav.dataset.tab);

      const go = e.target.closest('[data-goto]');
      if (go) return showTab(go.dataset.goto, { focus: go.dataset.focus });

      const open = e.target.closest('[data-open-modal]');
      if (open) return openModal(open.dataset.openModal);

      const close = e.target.closest('[data-close-modal]');
      if (close) return closeModal(close.closest('.modal'));

      // Fiverr button: until you save your own URL, open Settings instead of a placeholder link
      const fiverr = e.target.closest('.js-fiverr-link');
      if (fiverr && !isFiverrConfigured()) {
        e.preventDefault();
        toast('Add your Fiverr profile URL first.', 'info', 4000);
        openModal('settings-modal');
        setTimeout(() => { const f = $('#set-fiverr'); if (f) f.focus(); }, 80);
        return;
      }

      const review = e.target.closest('[data-review-post]');
      if (review) {
        showTab('social');
        editPost(review.dataset.reviewPost);
      }
    });

    $('#theme-toggle').addEventListener('click', toggleTheme);
    menuBtn.addEventListener('click', openDrawer);
    $('#sidebar-close').addEventListener('click', closeDrawer);
    overlay.addEventListener('click', closeDrawer);

    // Reminder banner buttons
    $('#reminder-open').addEventListener('click', () => {
      showTab('social');
      setTimeout(() => {
        const card = Q.list && Q.list.closest('.card');
        if (card) card.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 80);
    });
    $('#reminder-dismiss').addEventListener('click', () => {
      const banner = $('#reminder-banner');
      try { sessionStorage.setItem(BANNER_DISMISS_KEY, banner.dataset.signature || ''); } catch (e) { /* ignore */ }
      banner.hidden = true;
    });

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const openModals = $$('.modal:not([hidden])');
      if (openModals.length) closeModal(openModals[openModals.length - 1]); // topmost modal first
      else if (sidebar.classList.contains('is-open')) closeDrawer();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && sidebar.classList.contains('is-open')) closeDrawer();
    });

    // Back / Forward buttons switch views without adding history entries
    window.addEventListener('popstate', () => showTab(tabFromPath() || 'dashboard', { push: false }));

    // Skip link: focus <main> with JS so the address bar never gets "#main-content"
    const skip = $('.skip-link');
    if (skip) skip.addEventListener('click', (e) => {
      e.preventDefault();
      const main = $('#main-content');
      if (main) main.focus();
    });

    // When you come back to the tab (or a new day starts), refresh "due today" information
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) { renderDashboard(); renderQueue(); }
    });

    $('#clear-activity-btn').addEventListener('click', () => {
      state.activity = [];
      Store.set(KEYS.activity, state.activity);
      renderActivity();
    });

    // Keep several open tabs in sync
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith('devflow_') && e.key !== KEYS.theme) {
        loadState();
        applyProfileLinks();
        renderAll();
      }
    });
  }

  /** Runs one setup step. If it fails, the error is logged and the rest of the app keeps working. */
  function safely(name, fn) {
    try {
      fn();
    } catch (err) {
      console.error(`[DevFlow AI] "${name}" failed:`, err);
    }
  }

  /** Startup welcome card: fades out by itself after ~2.2s. Click, tap or Esc dismisses it at once. */
  function showWelcome() {
    const el = $('#welcome-screen');
    if (!el) return;
    const nameEl = $('#welcome-name');
    if (nameEl) nameEl.textContent = state.profile.author || CONFIG.ownerName;

    let closed = false;
    let timer = null;

    function onKey(e) {
      if (e.key === 'Escape') close();
    }
    function close() {
      if (closed) return;
      closed = true;
      clearTimeout(timer);
      document.removeEventListener('keydown', onKey);
      el.classList.add('is-leaving');
      setTimeout(() => el.remove(), 600); // after the CSS fade-out has finished
    }

    el.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    timer = setTimeout(close, 2200);
  }

  function init() {
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
    safely('footer year', () => { $('#year').textContent = new Date().getFullYear(); });

    loadState();
    safely('profile links', applyProfileLinks);
    safely('welcome card', showWelcome);

    safely('global handlers', bindGlobal);
    safely('social studio', bindSocial);
    safely('post image', bindPostImage);
    safely('post AI', bindPostAi);
    safely('job tracker', bindJobs);
    safely('job AI', bindJobAi);
    safely('portfolio', bindPortfolio);
    safely('contact form', bindContact);
    safely('prompt generator', bindPromptGenerator);
    safely('settings', bindSettings);
    safely('backup', bindBackup);

    safely('initial editor', resetEditor);   // fills name/headline from the saved profile and draws the empty preview
    safely('initial job form', resetJobForm);
    safely('initial render', renderAll);

    // Refresh relative times and the "due today" banner once a minute
    setInterval(() => safely('minute refresh', () => { renderActivity(); renderReminder(); renderQueue(); }), 60000);

    // Always start on the Dashboard and strip any #hash from shared/old links (keeps path and any ?query untouched)
    safely('clean url', () => {
      if (window.location.hash) { history.replaceState(null, '', window.location.pathname + window.location.search); }
    });
    // /devflow-ai/ stays clean and shows the Dashboard; /devflow-ai/jobs opens Jobs directly
    safely('initial tab', () => showTab(tabFromPath() || 'dashboard', { push: false }));
  }

  init();
})();