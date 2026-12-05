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

  /* ---------------------------------------------------------
  8. SOCIAL POST STUDIO
     --------------------------------------------------------- */
  let editingPostId = null;
  let postImage = '';
  let postUndo = null;

  function renderPostPreview() {
    const name = $('#post-author').value.trim() || 'Your Name';
    const headline = $('#post-headline').value.trim() || 'Your headline';
    const content = $('#post-content').value.trim();
    const hashtags = $('#post-hashtags').value.trim();
    const text = [content, hashtags].filter(Boolean).join('\n\n');

    ['li', 'fb'].forEach((prefix) => {
      $(`#${prefix}-name`).textContent = name;
      $(`#${prefix}-avatar`).textContent = name.slice(0, 1).toUpperCase() || 'Y';
      if (prefix === 'li') $('#li-headline').textContent = headline;
      const body = $(`#${prefix}-body`);
      body.classList.toggle('is-placeholder', !text);
      body.textContent = text || 'Your post preview will appear here as you type.';
      const media = $(`#${prefix}-media`);
      media.hidden = !postImage;
      if (postImage) $(`#${prefix}-image`).src = postImage;
    });
    $('#char-count').textContent = $('#post-content').value.length;
  }

  function resetPostForm() {
    editingPostId = null;
    postImage = '';
    postUndo = null;
    $('#post-form').reset();
    $('#post-status-badge').textContent = 'Draft';
    $('#post-status-badge').className = 'badge badge--draft';
    $('#post-image-box').hidden = true;
    $('#post-ai-undo').hidden = true;
    clearAllErrors($('#post-form'));
    renderPostPreview();
  }

  function collectPost() {
    return sanitizePost({
      id: editingPostId,
      title: $('#post-title').value,
      author: $('#post-author').value,
      headline: $('#post-headline').value,
      content: $('#post-content').value,
      hashtags: $('#post-hashtags').value,
      image: postImage,
      target: $('#post-copy-target').value,
      status: $('#post-status').value,
      scheduledFor: $('#post-schedule').value,
      createdAt: editingPostId ? (state.posts.find((p) => p.id === editingPostId)?.createdAt || nowISO()) : nowISO(),
      updatedAt: nowISO()
    });
  }

  function savePost(event) {
    if (event) event.preventDefault();
    clearAllErrors($('#post-form'));
    if (!$('#post-content').value.trim()) {
      setError($('#post-content'), 'Please write or generate some post content.');
      $('#post-content').focus();
      return;
    }
    const post = collectPost();
    if (!post) return;
    if (editingPostId) {
      const i = state.posts.findIndex((p) => p.id === editingPostId);
      if (i >= 0) state.posts[i] = post;
      logActivity(`Updated post “${postLabel(post)}”`);
    } else {
      state.posts.unshift(post);
      logActivity(`Saved draft “${postLabel(post)}”`);
    }
    if (!Store.set(KEYS.posts, state.posts)) return;
    toast(editingPostId ? 'Post updated.' : 'Post saved.');
    editingPostId = post.id;
    renderPosts();
    renderDashboard();
  }

  function editPost(id) {
    const post = state.posts.find((p) => p.id === id);
    if (!post) return;
    editingPostId = post.id;
    postImage = post.image;
    $('#post-title').value = post.title;
    $('#post-author').value = post.author;
    $('#post-headline').value = post.headline;
    $('#post-content').value = post.content;
    $('#post-hashtags').value = post.hashtags;
    $('#post-copy-target').value = post.target;
    $('#post-status').value = post.status;
    $('#post-schedule').value = post.scheduledFor;
    $('#post-status-badge').textContent = post.status;
    $('#post-status-badge').className = 'badge ' + (post.status === 'Approved' ? 'badge--approved' : 'badge--draft');
    $('#post-image-box').hidden = !postImage;
    if (postImage) $('#post-image-preview').src = postImage;
    renderPostPreview();
    showTab('social', { updateHash: true });
    $('#post-content').focus();
  }

  function renderPosts() {
    const filter = $('#post-filter').value;
    const posts = state.posts.filter((p) => filter === 'all' || p.status === filter);
    $('#posts-list').innerHTML = posts.map((p) => `<li class="item">
      <div class="item__main"><div class="item__title">${esc(postLabel(p))} <span class="badge ${p.status === 'Approved' ? 'badge--approved' : 'badge--draft'}">${esc(p.status)}</span></div>
      <div class="item__meta">${esc(p.target === 'facebook' ? 'Facebook' : 'LinkedIn')} · ${esc(formatDate(p.updatedAt))}${p.scheduledFor ? ' · Due ' + esc(formatDay(p.scheduledFor)) : ''}</div>
      <div class="item__excerpt">${esc(p.content)}</div></div>
      <div class="item__actions">
        <button class="btn btn--ghost btn--sm" type="button" data-edit-post="${esc(p.id)}">Edit</button>
        <button class="btn btn--secondary btn--sm" type="button" data-copy-post="${esc(p.id)}">Copy</button>
        <button class="btn btn--danger btn--sm" type="button" data-delete-post="${esc(p.id)}">Delete</button>
      </div></li>`).join('');
    $('#posts-empty').hidden = posts.length > 0;

    const queue = [...state.posts].filter((p) => p.scheduledFor).sort((a, b) => a.scheduledFor.localeCompare(b.scheduledFor));
    $('#queue-count').textContent = queue.length;
    $('#queue-list').innerHTML = queue.map((p) => `<li class="item ${p.scheduledFor <= todayStr() && !p.postedAt ? 'item--due' : ''}">
      <div class="item__main"><div class="item__title">${esc(postLabel(p))} <span class="badge ${p.status === 'Approved' ? 'badge--approved' : 'badge--draft'}">${esc(p.status)}</span></div>
      <div class="item__meta">${esc(formatDay(p.scheduledFor))}${p.postedAt ? ' · Posted' : ''}</div></div>
      <div class="item__actions">
        <button class="btn btn--ghost btn--sm" type="button" data-edit-post="${esc(p.id)}">Review</button>
        ${p.status === 'Approved' && !p.postedAt ? `<button class="btn btn--primary btn--sm" type="button" data-mark-posted="${esc(p.id)}">Mark posted</button>` : ''}
      </div></li>`).join('');
    $('#queue-empty').hidden = queue.length > 0;
  }

  function setButtonLoading(button, loading) {
    if (!button) return;
    button.disabled = loading;
    button.classList.toggle('is-loading', loading);
  }

  async function generatePostAI() {
    const input = $('#post-content').value.trim();
    if (!input) { setError($('#post-content'), 'Enter a topic or rough draft first.'); $('#post-content').focus(); return; }
    const button = $('#post-ai-btn');
    setButtonLoading(button, true);
    try {
      const platform = $('#post-copy-target').value === 'facebook' ? 'Facebook' : 'LinkedIn';
      const tone = $('#post-ai-tone').value;
      const bio = state.settings.bio;
      const prompt = `Write an original ${tone.toLowerCase()} ${platform} post.\nAbout the author: ${bio || CONFIG.ownerName + ', ' + CONFIG.ownerHeadline}.\nTopic or rough draft: ${input}\nReturn only the post text, with a strong hook, useful body, short conclusion, and relevant hashtags. No title or commentary.`;
      const result = await callGemini(prompt, { temperature: 0.85, maxTokens: 1200 });
      postUndo = $('#post-content').value;
      $('#post-content').value = result;
      $('#post-ai-undo').hidden = false;
      renderPostPreview();
      toast('Post generated with Gemini.');
      logActivity('Generated a social post with Gemini AI');
    } catch (err) { toast(err.message || 'Could not generate the post.', 'error', 4000); }
    finally { setButtonLoading(button, false); }
  }

  /* ---------------------------------------------------------
  9. JOB TRACKER
     --------------------------------------------------------- */
  let editingJobId = null;
  let jobUndo = null;

  function resetJobForm() {
    editingJobId = null;
    jobUndo = null;
    $('#job-form').reset();
    $('#job-form-title').textContent = 'Add Job Application';
    $('#job-status-badge').className = 'badge badge--draft';
    $('#job-ai-undo').hidden = true;
    clearAllErrors($('#job-form'));
    $('#pitch-count').textContent = '0';
  }

  function collectJob() {
    return sanitizeJob({
      id: editingJobId,
      company: $('#job-company').value,
      role: $('#job-role').value,
      link: $('#job-link').value,
      email: $('#job-email').value,
      status: $('#job-status').value,
      subject: $('#job-subject').value,
      source: $('#job-source').value,
      pitch: $('#job-pitch').value,
      createdAt: editingJobId ? (state.jobs.find((j) => j.id === editingJobId)?.createdAt || nowISO()) : nowISO(),
      updatedAt: nowISO()
    });
  }

  function saveJob(event) {
    if (event) event.preventDefault();
    clearAllErrors($('#job-form'));
    let valid = true;
    if (!$('#job-company').value.trim()) { setError($('#job-company'), 'Company name is required.'); valid = false; }
    if (!$('#job-role').value.trim()) { setError($('#job-role'), 'Role is required.'); valid = false; }
    if ($('#job-email').value.trim() && !isEmail($('#job-email').value.trim())) { setError($('#job-email'), 'Enter a valid email address.'); valid = false; }
    if (!valid) return;
    const job = collectJob();
    if (!job) return;
    if (editingJobId) {
      const i = state.jobs.findIndex((j) => j.id === editingJobId);
      if (i >= 0) state.jobs[i] = job;
      logActivity(`Updated ${job.company} application`);
    } else {
      state.jobs.unshift(job);
      logActivity(`Added ${job.company} — ${job.role}`);
    }
    if (!Store.set(KEYS.jobs, state.jobs)) return;
    toast(editingJobId ? 'Job updated.' : 'Job added.');
    editingJobId = job.id;
    renderJobs();
    renderDashboard();
  }

  function editJob(id) {
    const job = state.jobs.find((j) => j.id === id);
    if (!job) return;
    editingJobId = job.id;
    $('#job-form-title').textContent = 'Edit Job Application';
    $('#job-company').value = job.company;
    $('#job-role').value = job.role;
    $('#job-link').value = job.link;
    $('#job-email').value = job.email;
    $('#job-status').value = job.status;
    $('#job-subject').value = job.subject;
    $('#job-source').value = job.source;
    $('#job-pitch').value = job.pitch;
    $('#job-status-badge').textContent = job.status;
    $('#job-status-badge').className = 'badge ' + (job.status === 'Interview' ? 'badge--interview' : job.status === 'Applied' ? 'badge--approved' : 'badge--draft');
    $('#pitch-count').textContent = job.pitch.length;
    showTab('jobs', { updateHash: true });
    $('#job-company').focus();
  }

  function renderJobs() {
    const search = ($('#job-search').value || '').toLowerCase().trim();
    const filter = $('#job-filter').value;
    const jobs = state.jobs.filter((j) => (filter === 'all' || j.status === filter) && (!search || `${j.company} ${j.role}`.toLowerCase().includes(search)));
    $('#jobs-count').textContent = jobs.length;
    $('#jobs-list').innerHTML = jobs.map((j) => `<li class="item">
      <div class="item__main"><div class="item__title">${esc(j.role)} <span class="muted">at</span> ${esc(j.company)} <span class="badge ${j.status === 'Interview' ? 'badge--interview' : j.status === 'Applied' ? 'badge--approved' : 'badge--draft'}">${esc(j.status)}</span></div>
      <div class="item__meta">${j.link ? `<a class="job-link" href="${esc(j.link)}" target="_blank" rel="noopener noreferrer">${esc(j.link)}</a><br>` : ''}${j.email ? esc(j.email) + ' · ' : ''}Updated ${esc(formatDate(j.updatedAt))}</div></div>
      <div class="item__actions">
        <button class="btn btn--ghost btn--sm" type="button" data-edit-job="${esc(j.id)}">Edit</button>
        <button class="btn btn--secondary btn--sm" type="button" data-copy-job="${esc(j.id)}">Copy pitch</button>
        <button class="btn btn--danger btn--sm" type="button" data-delete-job="${esc(j.id)}">Delete</button>
      </div></li>`).join('');
    $('#jobs-empty').hidden = jobs.length > 0;
  }

  async function generateJobAI(kind) {
    const source = $('#job-source').value.trim();
    const company = $('#job-company').value.trim();
    const role = $('#job-role').value.trim();
    if (!source) { setError($('#job-source'), 'Paste the job description or HR email first.'); $('#job-source').focus(); return; }
    const button = kind === 'reply' ? $('#job-ai-reply-btn') : $('#job-ai-pitch-btn');
    setButtonLoading(button, true);
    try {
      const bio = state.settings.bio;
      const prompt = kind === 'reply'
        ? `Write a professional, concise email reply to the HR email below. Applicant: ${bio || CONFIG.ownerName}. Company: ${company || 'the company'}; role: ${role || 'the role'}.\nHR email/job context:\n${source}\nReturn only the email, including a subject on the first line as “Subject: …”.`
        : `Write a concise, specific job application pitch/cover letter. Applicant: ${bio || CONFIG.ownerName + ', ' + CONFIG.ownerHeadline}. Company: ${company || 'the company'}; role: ${role || 'the role'}.\nJob description:\n${source}\nReturn only the email, including a subject on the first line as “Subject: …” and 150–220 words of body. Do not invent employers or credentials.`;
      const result = await callGemini(prompt, { temperature: 0.7, maxTokens: 1500 });
      jobUndo = $('#job-pitch').value;
      $('#job-pitch').value = result.replace(/^Subject:\s*[^\n]+\n*/i, (subject) => {
        $('#job-subject').value = subject.replace(/^Subject:\s*/i, '').trim();
        return '';
      }).trim();
      $('#pitch-count').textContent = $('#job-pitch').value.length;
      $('#job-ai-undo').hidden = false;
      toast(kind === 'reply' ? 'HR reply generated.' : 'Cover letter generated.');
      logActivity(`Generated ${kind === 'reply' ? 'an HR reply' : 'a cover letter'} with Gemini AI`);
    } catch (err) { toast(err.message || 'Could not generate the pitch.', 'error', 4000); }
    finally { setButtonLoading(button, false); }
  }

  /* ---------------------------------------------------------
  10. PORTFOLIO
     --------------------------------------------------------- */
  let editingProjectId = null;
  let projectImage = '';

  function renderProjects(filter = 'all') {
    const projects = filter === 'all' ? state.projects : state.projects.filter((p) => p.category === filter);
    $('#portfolio-grid').innerHTML = projects.length ? projects.map((p) => {
      const thumb = p.thumb || CATEGORY_THUMB[p.category] || 'c';
      return `<article class="project-card"><div class="project-card__thumb project-card__thumb--${esc(thumb)}${p.image ? ' has-image' : ''}">
        <span aria-hidden="true">${esc(p.emoji || CATEGORY_EMOJI[p.category] || '◆')}</span>${p.image ? `<img src="${esc(p.image)}" alt="${esc(p.title)} preview" />` : ''}
        </div><div class="project-card__body"><span class="badge badge--cat">${esc(p.label || CATEGORY_LABEL[p.category])}</span>
        <h3>${esc(p.title)}</h3><p>${esc(p.description)}</p><ul class="tags">${p.tags.map((tag) => `<li>${esc(tag)}</li>`).join('')}</ul>
        <div class="item__actions"><button class="btn btn--secondary btn--sm" type="button" data-edit-project="${esc(p.id)}">Edit</button>${p.url ? `<a class="btn btn--primary btn--sm" href="${esc(p.url)}" target="_blank" rel="noopener noreferrer">Visit Project ↗</a>` : ''}</div></div></article>`;
    }).join('') : '<p class="empty-state">No projects in this category yet.</p>';
  }

  /* ---------------------------------------------------------
  11. CONTACT
     --------------------------------------------------------- */
  function submitContact(event) {
    event.preventDefault();
    clearAllErrors($('#contact-form'));
    let valid = true;
    if (!$('#contact-name').value.trim()) { setError($('#contact-name'), 'Your name is required.'); valid = false; }
    if (!isEmail($('#contact-email').value.trim())) { setError($('#contact-email'), 'Enter a valid email address.'); valid = false; }
    if (!$('#contact-message').value.trim()) { setError($('#contact-message'), 'A project message is required.'); valid = false; }
    if (!valid) return;
    const subject = encodeURIComponent(`Project enquiry: ${$('#contact-type').value}`);
    const body = encodeURIComponent(`Name: ${$('#contact-name').value.trim()}\nEmail: ${$('#contact-email').value.trim()}\nProject type: ${$('#contact-type').value}\n\n${$('#contact-message').value.trim()}`);
    closeModal($('#hire-modal'));
    openExternal(`mailto:${CONFIG.contactEmail}?subject=${subject}&body=${body}`);
  }

  /* ---------------------------------------------------------
  12. SMART PROMPTS
     --------------------------------------------------------- */
  function generateClaudePrompt() {
    const input = $('#prompt-input').value.trim();
    if (!input) { setError($('#prompt-input'), 'Enter a topic or paste source text.'); $('#prompt-input').focus(); return false; }
    const type = $('#prompt-type').value;
    const tone = $('#prompt-tone').value;
    const objectives = { linkedin: 'a polished LinkedIn post', facebook: 'a polished Facebook post', cover: 'a concise job application email', proposal: 'a persuasive freelance proposal' };
    $('#prompt-output').value = `Act as an experienced ${CONFIG.ownerHeadline}.\nWrite ${objectives[type]} in a ${tone.toLowerCase()} tone for ${CONFIG.ownerName}.\nUse this context:\n${input}\nRequirements:\n- Do not invent experience or facts\n- Keep the writing natural and specific\n- Return only the final copy\n- Include a strong opening and clear call to action`;
    return true;
  }

  async function generatePromptAI() {
    if (!$('#prompt-input').value.trim()) { setError($('#prompt-input'), 'Enter a topic or paste source text.'); $('#prompt-input').focus(); return; }
    const button = $('#prompt-ai-btn');
    setButtonLoading(button, true);
    try {
      const type = $('#prompt-type').value;
      const tone = $('#prompt-tone').value;
      const result = await callGemini(`Write the requested ${type} content in a ${tone.toLowerCase()} tone.\nContext: ${$('#prompt-input').value.trim()}\nAuthor: ${state.settings.bio || CONFIG.ownerName + ', ' + CONFIG.ownerHeadline}\nReturn only the final content, without explanations.`, { temperature: 0.85, maxTokens: 1800 });
      $('#prompt-ai-output').value = result;
      $('#prompt-ai-result').hidden = false;
      toast('Gemini result ready.');
    } catch (err) { toast(err.message || 'Gemini could not generate this result.', 'error', 4000); }
    finally { setButtonLoading(button, false); }
  }

  /* ---------------------------------------------------------
  13. SETTINGS
     --------------------------------------------------------- */
  function updateKeyStatus() {
    const key = getGeminiKey();
    $('#set-key-status').textContent = key ? 'Saved key detected on this browser.' : 'No API key saved.';
    $('#set-key-remove').hidden = !key;
  }

  modalHooks['settings-modal'] = () => {
    $('#set-gemini-key').value = '';
    $('#set-model').value = state.settings.geminiModel;
    $('#set-fiverr').value = state.settings.fiverrUrl;
    $('#set-bio').value = state.settings.bio;
    updateKeyStatus();
  };

  function saveSettings(event) {
    event.preventDefault();
    clearAllErrors($('#settings-form'));
    let valid = true;
    const model = $('#set-model').value.trim();
    const fiverr = $('#set-fiverr').value.trim();
    const enteredKey = $('#set-gemini-key').value.trim();
    if (!MODEL_RE.test(model)) { setError($('#set-model'), 'Enter a valid Gemini model name.'); valid = false; }
    if (fiverr && !normalizeUrl(fiverr)) { setError($('#set-fiverr'), 'Enter a valid profile URL.'); valid = false; }
    if (enteredKey && !KEY_RE.test(enteredKey)) { setError($('#set-gemini-key'), 'That key format does not look valid (it should start with AIza or AQ.).'); valid = false; }
    if (!valid) return;

    if (enteredKey && !setGeminiKey(enteredKey)) return;
    const settings = sanitizeSettings({ fiverrUrl: fiverr, geminiModel: model, bio: $('#set-bio').value });
    if (!Store.set(KEYS.settings, settings)) return;
    state.settings = settings;
    applyProfileLinks();
    updateKeyStatus();
    toast('Settings saved.');
  }

  async function testGeminiConnection() {
    const key = $('#set-gemini-key').value.trim() || getGeminiKey();
    const model = $('#set-model').value.trim() || state.settings.geminiModel;
    if (!key) { setError($('#set-gemini-key'), 'Paste or save an API key first.'); return; }
    if (!KEY_RE.test(key)) { setError($('#set-gemini-key'), 'That key format does not look valid.'); return; }
    const button = $('#set-test-btn');
    setButtonLoading(button, true);
    try {
      await callGemini('Reply with exactly: Connection successful.', { key, model, temperature: 0, maxTokens: 32 });
      toast('Gemini connection successful!');
    } catch (err) { toast(err.message || 'Gemini connection failed.', 'error', 5000); }
    finally { setButtonLoading(button, false); }
  }

  /* ---------------------------------------------------------
  14. EXPORT / IMPORT
     --------------------------------------------------------- */
  function exportBackup() {
    const backup = {
      version: 1,
      exportedAt: nowISO(),
      posts: state.posts,
      jobs: state.jobs,
      projects: state.projects,
      activity: state.activity,
      profile: state.profile,
      settings: state.settings
    };
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devflow-backup-${todayStr()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast('Backup exported. API key is not included.');
  }

  async function importBackup(file) {
    try {
      const text = await file.text();
      const data = JSON.parse(text);
      if (!data || typeof data !== 'object') throw new Error('Invalid backup');
      state.posts = sanitizeList(data.posts, sanitizePost);
      state.jobs = sanitizeList(data.jobs, sanitizeJob);
      state.projects = sanitizeList(data.projects, sanitizeProject);
      state.activity = sanitizeList(data.activity, sanitizeActivity).slice(0, CONFIG.maxActivity);
      state.profile = { author: clamp(data.profile?.author, 60), headline: clamp(data.profile?.headline, 100) };
      state.settings = sanitizeSettings(data.settings);
      Store.set(KEYS.posts, state.posts); Store.set(KEYS.jobs, state.jobs);
      Store.set(KEYS.projects, state.projects); Store.set(KEYS.activity, state.activity);
      Store.set(KEYS.profile, state.profile); Store.set(KEYS.settings, state.settings);
      applyProfileLinks(); renderAll();
      toast('Backup imported successfully.');
    } catch (err) { toast('Could not import this backup. Choose a valid DevFlow JSON file.', 'error', 4000); }
  }

  /* ---------------------------------------------------------
  15. INIT AND EVENT WIRING
     --------------------------------------------------------- */
  function renderAll() {
    renderDashboard();
    renderPosts();
    renderJobs();
    renderProjects();
    renderActivity();
    renderPostPreview();
  }

  function init() {
    loadState();
    applyTheme(localStorage.getItem(KEYS.theme) || document.documentElement.getAttribute('data-theme') || 'light');
    applyProfileLinks();
    $('#year').textContent = new Date().getFullYear();

    const hashTab = location.hash.replace('#', '');
    showTab(TABS.includes(hashTab) ? hashTab : 'dashboard', { updateHash: false });

    document.addEventListener('click', (event) => {
      const tabButton = event.target.closest('[data-tab]');
      if (tabButton) showTab(tabButton.dataset.tab);
      const goto = event.target.closest('[data-goto]');
      if (goto) showTab(goto.dataset.goto, { focus: goto.dataset.focus });
      const modalButton = event.target.closest('[data-open-modal]');
      if (modalButton) openModal(modalButton.dataset.openModal);
      const closeButton = event.target.closest('[data-close-modal]');
      if (closeButton) closeModal(closeButton.closest('.modal'));
      const review = event.target.closest('[data-review-post]');
      if (review) editPost(review.dataset.reviewPost);
      const editPostButton = event.target.closest('[data-edit-post]');
      if (editPostButton) editPost(editPostButton.dataset.editPost);
      const deletePostButton = event.target.closest('[data-delete-post]');
      if (deletePostButton) {
        const id = deletePostButton.dataset.deletePost;
        if (confirm('Delete this post?')) {
          state.posts = state.posts.filter((p) => p.id !== id);
          Store.set(KEYS.posts, state.posts); if (editingPostId === id) resetPostForm();
          logActivity('Deleted a saved post'); renderPosts(); renderDashboard();
        }
      }
      const copyPostButton = event.target.closest('[data-copy-post]');
      if (copyPostButton) {
        const post = state.posts.find((p) => p.id === copyPostButton.dataset.copyPost);
        if (post) copyText([post.content, post.hashtags].filter(Boolean).join('\n\n')).then((ok) => toast(ok ? 'Post copied.' : 'Could not copy.', ok ? 'success' : 'error'));
      }
      const postedButton = event.target.closest('[data-mark-posted]');
      if (postedButton) {
        const post = state.posts.find((p) => p.id === postedButton.dataset.markPosted);
        if (post) { post.postedAt = nowISO(); post.updatedAt = nowISO(); Store.set(KEYS.posts, state.posts); logActivity(`Marked “${postLabel(post)}” as posted`); renderPosts(); renderDashboard(); }
      }
      const editJobButton = event.target.closest('[data-edit-job]');
      if (editJobButton) editJob(editJobButton.dataset.editJob);
      const deleteJobButton = event.target.closest('[data-delete-job]');
      if (deleteJobButton) {
        const id = deleteJobButton.dataset.deleteJob;
        if (confirm('Delete this application?')) {
          state.jobs = state.jobs.filter((j) => j.id !== id);
          Store.set(KEYS.jobs, state.jobs); if (editingJobId === id) resetJobForm();
          logActivity('Deleted a job application'); renderJobs(); renderDashboard();
        }
      }
      const copyJobButton = event.target.closest('[data-copy-job]');
      if (copyJobButton) {
        const job = state.jobs.find((j) => j.id === copyJobButton.dataset.copyJob);
        if (job) copyText(`${job.subject ? job.subject + '\n\n' : ''}${job.pitch}`).then((ok) => toast(ok ? 'Pitch copied.' : 'Could not copy.', ok ? 'success' : 'error'));
      }
      const editProjectButton = event.target.closest('[data-edit-project]');
      if (editProjectButton) editProject(editProjectButton.dataset.editProject);
      const projectFilter = event.target.closest('[data-project-filter]');
      if (projectFilter) {
        $$('.filter-chips [data-project-filter]').forEach((b) => b.classList.toggle('is-active', b === projectFilter));
        renderProjects(projectFilter.dataset.projectFilter);
      }
      const previewTab = event.target.closest('[data-preview]');
      if (previewTab) {
        $$('.preview-tabs [data-preview]').forEach((b) => { const active = b === previewTab; b.classList.toggle('is-active', active); b.setAttribute('aria-selected', String(active)); });
        ['linkedin', 'facebook'].forEach((platform) => $('#preview-' + platform).classList.toggle('is-active', platform === previewTab.dataset.preview));
      }
      const quickDate = event.target.closest('[data-quick-date]');
      if (quickDate) $('#post-schedule').value = addDaysStr(Number(quickDate.dataset.quickDate));
    });

    $('#menu-btn').addEventListener('click', openDrawer);
    $('#sidebar-close').addEventListener('click', closeDrawer);
    $('#overlay').addEventListener('click', closeDrawer);
    $('#theme-toggle').addEventListener('click', toggleTheme);
    window.addEventListener('hashchange', () => showTab(location.hash.replace('#', '') || 'dashboard', { updateHash: false }));

    $('#post-form').addEventListener('submit', savePost);
    clearErrorOnInput($('#post-form')); clearErrorOnInput($('#job-form')); clearErrorOnInput($('#settings-form')); clearErrorOnInput($('#contact-form')); clearErrorOnInput($('#prompt-form'));
    $('#post-content').addEventListener('input', renderPostPreview);
    $('#post-author').addEventListener('input', renderPostPreview);
    $('#post-headline').addEventListener('input', renderPostPreview);
    $('#post-hashtags').addEventListener('input', renderPostPreview);
    $('#post-status').addEventListener('change', (event) => { $('#post-status-badge').textContent = event.target.value; $('#post-status-badge').className = 'badge ' + (event.target.value === 'Approved' ? 'badge--approved' : 'badge--draft'); });
    $('#post-filter').addEventListener('change', renderPosts);
    $('#clear-post-btn').addEventListener('click', resetPostForm);
    $('#approve-copy-btn').addEventListener('click', async () => { $('#post-status').value = 'Approved'; $('#post-status-badge').textContent = 'Approved'; $('#post-status-badge').className = 'badge badge--approved'; savePost(); const post = collectPost(); if (post) { const ok = await copyText([post.content, post.hashtags].filter(Boolean).join('\n\n')); toast(ok ? 'Post approved and copied.' : 'Post approved, but copying failed.', ok ? 'success' : 'error'); } });
    $('#post-ai-btn').addEventListener('click', generatePostAI);
    $('#post-ai-undo').addEventListener('click', () => { if (postUndo !== null) { $('#post-content').value = postUndo; postUndo = null; $('#post-ai-undo').hidden = true; renderPostPreview(); } });
    $('#post-image').addEventListener('change', async (event) => {
      const file = event.target.files && event.target.files[0]; if (!file) return;
      try { postImage = await resizeImageFile(file); $('#post-image-preview').src = postImage; $('#post-image-box').hidden = false; renderPostPreview(); } catch (err) { setError($('#post-image'), err.message); }
    });
    $('#post-image-remove').addEventListener('click', () => { postImage = ''; $('#post-image').value = ''; $('#post-image-box').hidden = true; renderPostPreview(); });

    $('#job-form').addEventListener('submit', saveJob);
    $('#reset-job-btn').addEventListener('click', resetJobForm);
    $('#job-search').addEventListener('input', renderJobs);
    $('#job-filter').addEventListener('change', renderJobs);
    $('#job-status').addEventListener('change', (event) => { $('#job-status-badge').textContent = event.target.value; $('#job-status-badge').className = 'badge ' + (event.target.value === 'Interview' ? 'badge--interview' : event.target.value === 'Applied' ? 'badge--approved' : 'badge--draft'); });
    $('#job-pitch').addEventListener('input', () => { $('#pitch-count').textContent = $('#job-pitch').value.length; });
    $('#job-ai-pitch-btn').addEventListener('click', () => generateJobAI('pitch'));
    $('#job-ai-reply-btn').addEventListener('click', () => generateJobAI('reply'));
    $('#job-ai-undo').addEventListener('click', () => { if (jobUndo !== null) { $('#job-pitch').value = jobUndo; jobUndo = null; $('#job-ai-undo').hidden = true; $('#pitch-count').textContent = $('#job-pitch').value.length; } });
    $('#copy-gmail-btn').addEventListener('click', async () => { const ok = await copyText(`${$('#job-subject').value ? $('#job-subject').value + '\n\n' : ''}${$('#job-pitch').value}`); toast(ok ? 'Gmail content copied.' : 'Could not copy.', ok ? 'success' : 'error'); });
    $('#open-gmail-btn').addEventListener('click', () => { const to = $('#job-email').value.trim(); const subject = encodeURIComponent($('#job-subject').value.trim()); const body = encodeURIComponent($('#job-pitch').value); openExternal(`https://mail.google.com/mail/?view=cm&fs=1${to ? '&to=' + encodeURIComponent(to) : ''}&su=${subject}&body=${body}`); });

    $('#contact-form').addEventListener('submit', submitContact);

    $('#prompt-form').addEventListener('submit', (event) => { event.preventDefault(); clearError($('#prompt-input')); if (generateClaudePrompt()) toast('Prompt generated for Claude.'); });
    $('#prompt-ai-btn').addEventListener('click', generatePromptAI);
    $('#prompt-copy-btn').addEventListener('click', async () => { const ok = await copyText($('#prompt-output').value); toast(ok ? 'Prompt copied.' : 'Nothing to copy.', ok ? 'success' : 'error'); });
    $('#prompt-open-btn').addEventListener('click', async () => { if (!$('#prompt-output').value.trim()) generateClaudePrompt(); const ok = await copyText($('#prompt-output').value); openExternal('https://claude.ai/new'); toast(ok ? 'Prompt copied. Paste it into Claude.' : 'Could not copy the prompt.', ok ? 'success' : 'error', 4000); });
    $('#prompt-ai-copy-btn').addEventListener('click', async () => { const ok = await copyText($('#prompt-ai-output').value); toast(ok ? 'AI result copied.' : 'Could not copy.', ok ? 'success' : 'error'); });
    $('#prompt-ai-use-btn').addEventListener('click', () => { const result = $('#prompt-ai-output').value; if (!result) return; if ($('#prompt-type').value === 'linkedin' || $('#prompt-type').value === 'facebook') { $('#post-copy-target').value = $('#prompt-type').value; $('#post-content').value = result; renderPostPreview(); showTab('social'); } else { $('#job-pitch').value = result; $('#pitch-count').textContent = result.length; showTab('jobs'); } closeModal($('#prompt-modal')); });

    $('#settings-form').addEventListener('submit', saveSettings);
    $('#set-test-btn').addEventListener('click', testGeminiConnection);
    $('#set-key-toggle').addEventListener('click', () => { const input = $('#set-gemini-key'); const show = input.type === 'password'; input.type = show ? 'text' : 'password'; $('#set-key-toggle').textContent = show ? 'Hide' : 'Show'; });
    $('#set-key-remove').addEventListener('click', () => { removeGeminiKey(); $('#set-gemini-key').value = ''; updateKeyStatus(); toast('Saved Gemini key removed.'); });

    $('#export-data-btn').addEventListener('click', exportBackup);
    $('#import-data-btn').addEventListener('click', () => $('#import-file-input').click());
    $('#import-file-input').addEventListener('change', (event) => { if (event.target.files && event.target.files[0]) importBackup(event.target.files[0]); event.target.value = ''; });

    $('#clear-activity-btn').addEventListener('click', () => { state.activity = []; Store.set(KEYS.activity, state.activity); renderActivity(); toast('Activity cleared.'); });
    $('#reminder-dismiss').addEventListener('click', () => { const banner = $('#reminder-banner'); try { sessionStorage.setItem(BANNER_DISMISS_KEY, banner.dataset.signature || ''); } catch (e) {} banner.hidden = true; });
    $('#reminder-open').addEventListener('click', () => showTab('social'));

    document.addEventListener('keydown', (event) => { if (event.key === 'Escape') { $$('.modal:not([hidden])').forEach(closeModal); if (sidebar.classList.contains('is-open')) closeDrawer(); } });

    $('#add-project-btn').addEventListener('click', () => openProjectModal());
    renderAll();
  }

  function openProjectModal() {
    const title = prompt('Project title');
    if (!title) return;
    const category = prompt('Category: wordpress, woocommerce, or frontend', 'frontend');
    const url = prompt('Project URL (optional)', '');
    const project = sanitizeProject({ id: uid(), title, category: oneOf(category, CATEGORIES, 'frontend'), emoji: CATEGORY_EMOJI[oneOf(category, CATEGORIES, 'frontend')], thumb: CATEGORY_THUMB[oneOf(category, CATEGORIES, 'frontend')], description: 'Project description', tags: [], url });
    if (project) { state.projects.unshift(project); Store.set(KEYS.projects, state.projects); logActivity(`Added project “${project.title}”`); renderProjects(); renderDashboard(); toast('Project added. Use Edit to update details.'); }
  }

  function editProject(id) {
    const project = state.projects.find((p) => p.id === id);
    if (!project) return;
    const title = prompt('Project title', project.title);
    if (title === null) return;
    const description = prompt('Project description', project.description);
    if (description === null) return;
    const url = prompt('Project URL', project.url);
    if (url === null) return;
    Object.assign(project, sanitizeProject({ ...project, title, description, url }));
    if (Store.set(KEYS.projects, state.projects)) { logActivity(`Updated project “${project.title}”`); renderProjects(); renderDashboard(); toast('Project updated.'); }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();