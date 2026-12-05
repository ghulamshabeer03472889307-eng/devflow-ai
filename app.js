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
    // The "Contact / Hire Me" form opens an email to this address. CHANGE IT.
    contactEmail: 'your.email@example.com',
    portfolioUrl: 'https://ghulam-shabeer-30zxjkf.gamma.site/',
    defaultFiverrUrl: 'https://www.fiverr.com/your_username', // placeholder until you save yours in Settings
    ownerName: 'Ghulam Shabeer',
    ownerHeadline: 'WordPress, WooCommerce & Frontend Developer',
    defaultModel: 'gemini-2.5-flash',
    geminiBase: 'https://aiplatform.googleapis.com/v1/publishers/google/models/',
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
  const POST_STATUSES = ['Draft', 'Approved'];
  const JOB_STATUSES = ['Draft', 'Applied', 'Interview'];
  const CATEGORIES = ['wordpress', 'woocommerce', 'frontend'];
  const CATEGORY_LABEL = { wordpress: 'WordPress', woocommerce: 'WooCommerce', frontend: 'Frontend' };
  const CATEGORY_EMOJI = { wordpress: '📰', woocommerce: '🛒', frontend: '⚡' };
  const CATEGORY_THUMB = { wordpress: 'b', woocommerce: 'a', frontend: 'c' };
  const MODEL_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{2,59}$/;
  const KEY_RE = /^(?:AIza|AQ\.)[A-Za-z0-9._-]{16,}$/;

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
    return {
      fiverrUrl: normalizeUrl(src.fiverrUrl) || CONFIG.defaultFiverrUrl,
      geminiModel: MODEL_RE.test(String(src.geminiModel || '')) ? String(src.geminiModel) : CONFIG.defaultModel,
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

  function showTab(name, { focus = null, updateHash = true } = {}) {
    if (!TABS.includes(name)) name = 'dashboard';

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
  return makeError('BAD_MODEL', `Model not found (404)${msg ? ': ' + msg.slice(0, 140) : ''}.`);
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
    const model = opts.model || state.settings.geminiModel;
    if (!MODEL_RE.test(model)) throw makeError('BAD_MODEL', 'The Gemini model name is not valid.');

    const base = String(CONFIG.geminiBase || '').replace(/\/+$/, '');
    const buildUrl = (targetModel) =>
      `${base}/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(key)}`;

    const buildBody = (withThinkingOff, targetModel) => {
      const body = {
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: typeof opts.temperature === 'number' ? opts.temperature : 0.8,
          maxOutputTokens: opts.maxTokens || 4096
        }
      };
      if (opts.system) body.systemInstruction = { parts: [{ text: opts.system }] };
      if (withThinkingOff && /2\.5-flash/.test(targetModel)) {
        body.generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }
      return body;
    };

    let activeModel = model;
    let canDisableThinking = /2\.5-flash/.test(activeModel);
    let res = await geminiFetch(buildUrl(activeModel), buildBody(canDisableThinking, activeModel));

    if (!res.ok && res.status === 400 && canDisableThinking) {
      const peek = await res.clone().text();
      if (/thinking/i.test(peek)) {
        res = await geminiFetch(buildUrl(activeModel), buildBody(false, activeModel));
      }
    }

    if (!res.ok && res.status === 404 && activeModel !== 'gemini-2.0-flash') {
      activeModel = 'gemini-2.0-flash';
      res = await geminiFetch(buildUrl(activeModel), buildBody(false, activeModel));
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