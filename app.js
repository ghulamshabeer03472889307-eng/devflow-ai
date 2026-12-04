/* =========================================================
   DevFlow AI — app.js  (complete, clean version)
   Pure Vanilla JS. All data is stored in the browser's localStorage.

   Sections:
   0.  Config & constants
   1.  Utilities (+ image resizer)
   2.  Storage layer + sanitizers
   3.  Toast, clipboard, external links
   4.  Theme (dark / light)
   5.  Navigation, mobile drawer, modals
   6.  Activity feed + Dashboard
   7.  Social Post Studio (+ optional image)
   8.  Job & Gmail Tracker
   9.  Portfolio Showcase (+ optional image)
   10. Contact / Hire Me modal
   11. Smart Prompt Generator
   12. Export / Import JSON backup
   13. Init
   ========================================================= */
(() => {
  'use strict';

  /* ---------------------------------------------------------
     0. CONFIG & CONSTANTS
     --------------------------------------------------------- */
  const CONFIG = {
    // The "Contact / Hire Me" form opens an email to this address. CHANGE IT.
    contactEmail: 'your.email@example.com',
    maxActivity: 15
  };

  const KEYS = {
    theme: 'devflow_theme',        // plain string ("light" | "dark"), also read by the inline script in <head>
    posts: 'devflow_posts',
    jobs: 'devflow_jobs',
    projects: 'devflow_projects',
    activity: 'devflow_activity',
    profile: 'devflow_profile'
  };

  const TABS = ['dashboard', 'social', 'jobs', 'portfolio'];
  const POST_STATUSES = ['Draft', 'Approved'];
  const JOB_STATUSES = ['Draft', 'Applied', 'Interview'];
  const CATEGORIES = ['wordpress', 'woocommerce', 'frontend'];
  const CATEGORY_LABEL = { wordpress: 'WordPress', woocommerce: 'WooCommerce', frontend: 'Frontend' };
  const CATEGORY_EMOJI = { wordpress: '📰', woocommerce: '🛒', frontend: '⚡' };
  const CATEGORY_THUMB = { wordpress: 'b', woocommerce: 'a', frontend: 'c' };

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

  // WebP where the browser can encode it, otherwise JPEG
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

  /* Sanitizers make sure data read from localStorage or an imported file always has the expected shape.
     Old data without an "image" field is fine: it simply becomes "". */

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

  const sanitizeList = (list, fn) => (Array.isArray(list) ? list.map(fn).filter(Boolean) : []);

  /* Central in-memory state (mirrors localStorage) */
  const state = { posts: [], jobs: [], projects: [], activity: [], profile: { author: '', headline: '' } };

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

  function openModal(id) {
    const modal = document.getElementById(id);
    if (!modal) return;
    lastFocused = document.activeElement;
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
     6. ACTIVITY FEED + DASHBOARD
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

  function renderDashboard() {
    const tracked = state.jobs.length;
    const applied = state.jobs.filter((j) => j.status !== 'Draft').length;
    const interviews = state.jobs.filter((j) => j.status === 'Interview').length;
    const drafts = state.posts.filter((p) => p.status === 'Draft').length;
    const approved = state.posts.filter((p) => p.status === 'Approved').length;
    const live = state.projects.filter((p) => p.url).length;

    $('#stat-jobs-applied').textContent = applied;
    $('#stat-jobs-hint').textContent = `${tracked} tracked in total`;
    $('#stat-drafts').textContent = drafts;
    $('#stat-drafts-hint').textContent = `${approved} approved`;
    $('#stat-projects').textContent = live;
    $('#stat-interviews').textContent = interviews;

    const hour = new Date().getHours();
    const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
    $('#greeting-text').textContent =
      `${greet}! You have ${plural(drafts, 'draft post')} waiting and ${plural(interviews, 'interview')} in your pipeline.`;

    const now = new Date();
    const dateEl = $('#today-date');
    dateEl.textContent = now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
    dateEl.setAttribute('datetime', now.toLocaleDateString('en-CA'));
  }

  /* ---------------------------------------------------------
     7. SOCIAL POST STUDIO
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
    badge: $('#post-status-badge'),
    count: $('#char-count'),
    error: $('#post-error'),
    list: $('#posts-list'),
    empty: $('#posts-empty'),
    filter: $('#post-filter'),
    // Optional image upload (present only if the HTML upgrade was applied)
    image: $('#post-image'),
    imageBox: $('#post-image-box'),
    imagePreview: $('#post-image-preview'),
    imageRemove: $('#post-image-remove')
  };

  let editingPostId = null;
  let editorStatus = 'Draft';
  let postImage = '';          // compressed data URL of the attached image ('' = none)
  let postImageBusy = false;   // true while an image is being compressed
  const PLACEHOLDER_TEXT = 'Your post preview will appear here as you type.';

  /** Escapes text and wraps #hashtags in a styled span. */
  function highlightHashtags(text) {
    return esc(text).replace(/(^|\s)(#[\p{L}\p{N}_]+)/gu, '$1<span class="hashtag">$2</span>');
  }

  const buildPostText = (content, hashtags) => {
    const c = String(content || '').trim();
    const h = String(hashtags || '').trim();
    return h ? `${c}\n\n${h}` : c;
  };

  function statusClass(status) {
    return 'badge--' + String(status).toLowerCase();
  }

  function setEditorStatus(status) {
    editorStatus = status;
    P.status.value = status;
    P.badge.textContent = status;
    P.badge.className = 'badge ' + statusClass(status);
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
    if (!P.image) return; // HTML upgrade not applied: skip safely

    P.image.addEventListener('change', async () => {
      clearError(P.image);
      const file = P.image.files && P.image.files[0];
      if (!file) return;
      postImageBusy = true;
      try {
        setPostImage(await resizeImageFile(file));
        if (editorStatus === 'Approved') {
          setEditorStatus('Draft');
          toast('Image changed. This post is a Draft again until you re-approve it.', 'info');
        }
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
        if (editorStatus === 'Approved') {
          setEditorStatus('Draft');
          toast('Image removed. This post is a Draft again until you re-approve it.', 'info');
        }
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

  function resetEditor() {
    P.form.reset();
    if (P.image) clearError(P.image);
    setPostImage('');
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

    const now = nowISO();
    const data = {
      title: clamp(P.title.value.trim(), 80),
      author: clamp(P.author.value.trim(), 60),
      headline: clamp(P.headline.value.trim(), 100),
      content: clamp(content, 3000),
      hashtags: clamp(P.hashtags.value.trim(), 200),
      image: postImage,
      target: oneOf(P.target.value, ['linkedin', 'facebook'], 'linkedin'),
      status
    };
    const label = data.title || clamp(data.content, 40);

    const existing = state.posts.find((p) => p.id === editingPostId);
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
    renderPosts();
    renderDashboard();
    return post;
  }

  function renderPosts() {
    const filter = P.filter.value;
    const posts = state.posts.filter((p) => filter === 'all' || p.status === filter);

    P.list.innerHTML = posts
      .map((p) => {
        const title = p.title || clamp(p.content, 50);
        return `<li class="item" data-id="${esc(p.id)}">
          <div class="item__main">
            <div class="item__title">${esc(title)} <span class="badge ${statusClass(p.status)}">${esc(p.status)}</span></div>
            <div class="item__meta">${p.target === 'facebook' ? 'Facebook' : 'LinkedIn'}${p.image ? ' · with image' : ''} · Updated ${esc(formatDate(p.updatedAt))}</div>
            <p class="item__excerpt">${esc(p.content)}</p>
          </div>
          <div class="item__actions">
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

  function editPost(id) {
    const post = state.posts.find((p) => p.id === id);
    if (!post) return;
    editingPostId = post.id;
    P.title.value = post.title;
    P.author.value = post.author || state.profile.author;
    P.headline.value = post.headline || state.profile.headline;
    P.content.value = post.content;
    P.hashtags.value = post.hashtags;
    if (P.image) { P.image.value = ''; clearError(P.image); }
    setPostImage(post.image || '');
    clearPostError();
    setEditorStatus(post.status);
    setPreview(post.target);
    updatePreview();
    P.form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    P.content.focus();
    toast('Post loaded into the editor', 'info');
  }

  function bindSocial() {
    clearErrorOnInput(P.form);

    // The status can only become "Approved" through the Approve & Copy button.
    P.status.disabled = true;
    P.status.title = 'Status changes to Approved when you click “Approve & Copy Post”';

    P.form.addEventListener('input', (e) => {
      if (e.target === P.target) {
        setPreview(P.target.value);
        return;
      }
      if (e.target === P.status || e.target === P.image) return; // image has its own handler

      if (e.target === P.content) clearPostError();

      // Editing an approved post sends it back to Draft until it is approved again.
      if (editorStatus === 'Approved') {
        setEditorStatus('Draft');
        toast('Post edited. It is a Draft again until you re-approve it.', 'info');
      }

      if (e.target === P.author || e.target === P.headline) {
        state.profile = { author: clamp(P.author.value.trim(), 60), headline: clamp(P.headline.value.trim(), 100) };
        Store.set(KEYS.profile, state.profile);
      }
      updatePreview();
    });

    P.form.addEventListener('submit', (e) => {
      e.preventDefault();
      const saved = savePost(editorStatus);
      if (saved) toast(saved.status === 'Approved' ? 'Post saved' : 'Draft saved');
    });

    $('#approve-copy-btn').addEventListener('click', async () => {
      const post = savePost('Approved');
      if (!post) return;
      const ok = await copyText(buildPostText(post.content, post.hashtags));
      const platform = P.target.value === 'facebook' ? 'Facebook' : 'LinkedIn';
      if (ok) toast(`Approved and copied for ${platform}. Paste it into your post.`);
      else toast('Approved, but copying failed. Select the text in the editor and copy it manually.', 'error', 4500);
    });

    $('#clear-post-btn').addEventListener('click', () => {
      resetEditor();
      P.content.focus();
    });

    $$('[data-preview]').forEach((chip) => chip.addEventListener('click', () => setPreview(chip.dataset.preview)));
    P.filter.addEventListener('change', renderPosts);

    P.list.addEventListener('click', async (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const post = state.posts.find((p) => p.id === btn.dataset.id);
      if (!post) return;

      if (btn.dataset.action === 'edit-post') {
        editPost(post.id);
      } else if (btn.dataset.action === 'copy-post') {
        const ok = await copyText(buildPostText(post.content, post.hashtags));
        toast(ok ? 'Post copied to clipboard' : 'Copy failed. Please copy it manually.', ok ? 'success' : 'error');
      } else if (btn.dataset.action === 'delete-post') {
        if (!confirm('Delete this post? This cannot be undone.')) return;
        state.posts = state.posts.filter((p) => p.id !== post.id);
        Store.set(KEYS.posts, state.posts);
        if (editingPostId === post.id) resetEditor();
        logActivity(`Deleted post: ${post.title || clamp(post.content, 40)}`);
        renderPosts();
        renderDashboard();
        toast('Post deleted', 'info');
      }
    });
  }

  /* ---------------------------------------------------------
     8. JOB & GMAIL TRACKER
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
    subject: $('#job-subject'),
    pitch: $('#job-pitch'),
    pitchCount: $('#pitch-count'),
    saveBtn: $('#save-job-btn'),
    list: $('#jobs-list'),
    empty: $('#jobs-empty'),
    count: $('#jobs-count'),
    search: $('#job-search'),
    filter: $('#job-filter')
  };

  let editingJobId = null;

  function updateJobBadge() {
    J.badge.textContent = J.status.value;
    J.badge.className = 'badge ' + statusClass(J.status.value);
  }

  function resetJobForm() {
    J.form.reset();
    clearAllErrors(J.form);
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
    editingJobId = job.id;
    J.company.value = job.company;
    J.role.value = job.role;
    J.status.value = job.status;
    J.link.value = job.link;
    J.email.value = job.email;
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

  function bindJobs() {
    clearErrorOnInput(J.form);

    J.form.addEventListener('input', (e) => {
      if (e.target === J.pitch) J.pitchCount.textContent = J.pitch.value.length;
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
     9. PORTFOLIO SHOWCASE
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

    // Add an "Add Project" button next to the existing "Contact / Hire Me" button.
    const intro = $('.portfolio-intro');
    const hireBtn = $('[data-open-modal="hire-modal"]', intro);
    const actions = document.createElement('div');
    actions.className = 'btn-row';
    actions.style.margin = '0';
    const addBtn = document.createElement('button');
    addBtn.type = 'button';
    addBtn.className = 'btn btn--secondary';
    addBtn.id = 'add-project-btn';
    addBtn.textContent = '+ Add Project';
    addBtn.addEventListener('click', () => openProjectModal(null));
    actions.appendChild(addBtn);
    if (hireBtn) actions.appendChild(hireBtn);
    intro.appendChild(actions);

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
     10. CONTACT / HIRE ME MODAL
     --------------------------------------------------------- */
  function bindContact() {
    const form = $('#contact-form');
    const name = $('#contact-name');
    const email = $('#contact-email');
    const type = $('#contact-type');
    const message = $('#contact-message');
    clearErrorOnInput(form);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      clearAllErrors(form);
      let firstInvalid = null;
      const fail = (input, msg) => { setError(input, msg); firstInvalid = firstInvalid || input; };

      if (!name.value.trim()) fail(name, 'Please enter your name.');
      if (!email.value.trim()) fail(email, 'Please enter your email.');
      else if (!isEmail(email.value.trim())) fail(email, 'Enter a valid email address.');
      if (!message.value.trim()) fail(message, 'Please write a short message.');
      if (firstInvalid) { firstInvalid.focus(); return; }

      const subject = `Project inquiry: ${type.value}`;
      const body = `${message.value.trim()}\n\n— ${name.value.trim()}\nReply to: ${email.value.trim()}\nProject type: ${type.value}`;
      openExternal(`mailto:${CONFIG.contactEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`);

      logActivity(`Contact form prepared for ${name.value.trim()}`);
      toast('Opening your email app…', 'info');
      form.reset();
      closeModal($('#hire-modal'));
    });
  }

  /* ---------------------------------------------------------
     11. SMART PROMPT GENERATOR
     --------------------------------------------------------- */
  function bindPromptGenerator() {
    const form = $('#prompt-form');
    if (!form) return; // modal HTML not added: skip safely
    const typeEl = $('#prompt-type');
    const toneEl = $('#prompt-tone');
    const inputEl = $('#prompt-input');
    const outputEl = $('#prompt-output');
    clearErrorOnInput(form);

    /* Each template returns an array of lines that is joined into the final prompt. */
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
          '- 150-200 words, no clichés such as "I am writing to express my interest"',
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

    /** Builds the prompt, shows it in the output box and returns it ('' if the input is empty). */
    function generate() {
      clearError(inputEl);
      const text = inputEl.value.trim();
      if (!text) {
        setError(inputEl, 'Please enter a topic or paste a job description first.');
        inputEl.focus();
        return '';
      }
      const name = state.profile.author || 'me';
      const about = state.profile.headline ? `${name} (${state.profile.headline})` : name;
      const prompt = TYPES[typeEl.value]
        .build({ about, tone: toneEl.value.toLowerCase(), text })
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

    applyType();
  }

  /* ---------------------------------------------------------
     12. EXPORT / IMPORT JSON BACKUP
     --------------------------------------------------------- */
  function exportData() {
    const payload = {
      app: 'DevFlow AI',
      version: 1,
      exportedAt: nowISO(),
      data: {
        posts: state.posts,
        jobs: state.jobs,
        projects: state.projects,
        activity: state.activity,
        profile: state.profile
      }
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `devflow-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    toast('Backup downloaded');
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

    Store.set(KEYS.posts, state.posts);
    Store.set(KEYS.jobs, state.jobs);
    Store.set(KEYS.projects, state.projects);
    Store.set(KEYS.activity, state.activity);
    Store.set(KEYS.profile, state.profile);

    resetEditor();
    resetJobForm();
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
     13. INIT
     --------------------------------------------------------- */
  function renderAll() {
    renderActivity();
    renderDashboard();
    renderPosts();
    renderJobs();
    renderProjects();
  }

  function bindGlobal() {
    // Sidebar tabs, quick actions, modal open/close (event delegation)
    document.addEventListener('click', (e) => {
      const nav = e.target.closest('.nav-item[data-tab]');
      if (nav) return showTab(nav.dataset.tab);

      const go = e.target.closest('[data-goto]');
      if (go) return showTab(go.dataset.goto, { focus: go.dataset.focus });

      const open = e.target.closest('[data-open-modal]');
      if (open) return openModal(open.dataset.openModal);

      const close = e.target.closest('[data-close-modal]');
      if (close) return closeModal(close.closest('.modal'));
    });

    $('#theme-toggle').addEventListener('click', toggleTheme);
    menuBtn.addEventListener('click', openDrawer);
    $('#sidebar-close').addEventListener('click', closeDrawer);
    overlay.addEventListener('click', closeDrawer);

    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const modal = $('.modal:not([hidden])');
      if (modal) closeModal(modal);
      else if (sidebar.classList.contains('is-open')) closeDrawer();
    });

    window.addEventListener('resize', () => {
      if (window.innerWidth > 900 && sidebar.classList.contains('is-open')) closeDrawer();
    });

    window.addEventListener('hashchange', () => showTab(location.hash.replace('#', ''), { updateHash: false }));

    $('#clear-activity-btn').addEventListener('click', () => {
      state.activity = [];
      Store.set(KEYS.activity, state.activity);
      renderActivity();
    });

    // Keep several open tabs in sync
    window.addEventListener('storage', (e) => {
      if (e.key && e.key.startsWith('devflow_') && e.key !== KEYS.theme) {
        loadState();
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

  function init() {
    applyTheme(document.documentElement.getAttribute('data-theme') || 'light');
    safely('footer year', () => { $('#year').textContent = new Date().getFullYear(); });

    loadState();

    safely('global handlers', bindGlobal);
    safely('social studio', bindSocial);
    safely('post image', bindPostImage);
    safely('job tracker', bindJobs);
    safely('portfolio', bindPortfolio);
    safely('contact form', bindContact);
    safely('prompt generator', bindPromptGenerator);
    safely('backup', bindBackup);

    safely('initial editor', resetEditor);   // fills name/headline from the saved profile and draws the empty preview
    safely('initial job form', resetJobForm);
    safely('initial render', renderAll);

    // Refresh relative times ("5m ago") once a minute
    setInterval(() => safely('activity refresh', renderActivity), 60000);

    safely('initial tab', () => showTab(location.hash.replace('#', '') || 'dashboard', { updateHash: false }));
  }

  init();
})();