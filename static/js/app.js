/* ==========================================================================
   haulul.dev — Interactive Application, Scroll Choreography & Agent Systems
   ========================================================================== */
(function () {
  'use strict';

  var THEME_KEY = 'haulul.theme.v1';
  var COMMENTS_KEY = 'haulul.comments.v2';
  var isTypingTarget = function (el) {
    return el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
  };

  /* ---------- Toast helper ---------- */
  var toastTimer = null;
  function showToast(msg) {
    var el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('is-shown');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('is-shown'); }, 2400);
  }

  var currentPageNs = 'home';

  /* ---------- Dock Pill Ink & HUD Sync ---------- */
  function syncNav(ns, title, animate) {
    currentPageNs = ns || 'home';
    var activeNav = ns === 'article' ? 'blog' : ns;
    var nav = document.getElementById('siteNav');
    var ink = document.getElementById('pillInk');
    var hudPage = document.getElementById('hudPageName');
    if (hudPage && title) hudPage.textContent = title;

    // Expand unified dock with AI Prompt ONLY on Home; compact menu-only on other pages
    var dockEl = document.getElementById('dock');
    var replyCard = document.getElementById('aiReplyCard');
    if (dockEl) {
      dockEl.classList.toggle('is-compact', ns !== 'home');
    }
    if (replyCard && ns !== 'home') replyCard.hidden = true;

    document.querySelectorAll('#canvasMap [data-nav]').forEach(function (a) {
      if (a.dataset.nav === activeNav) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });

    if (!nav || !ink) return;
    var activeEl = null;
    nav.querySelectorAll('a[data-nav]').forEach(function (a) {
      if (a.dataset.nav === activeNav) {
        a.setAttribute('aria-current', 'page');
        activeEl = a;
      } else {
        a.removeAttribute('aria-current');
      }
    });

    ink.classList.toggle('is-instant', !animate);
    if (activeEl) {
      var right = Math.max(0, nav.offsetWidth - (activeEl.offsetLeft + activeEl.offsetWidth));
      var left = Math.max(0, activeEl.offsetLeft);
      ink.style.clipPath = 'inset(0 ' + right + 'px 0 ' + left + 'px round 999px)';
      ink.style.opacity = '1';
    } else {
      ink.style.opacity = '0';
    }
    if (!animate) {
      void ink.offsetWidth;
      ink.classList.remove('is-instant');
    }
  }

  /* ---------- Top-left Canvas Overview Menu ---------- */
  function initCanvasMapMenu() {
    var btn = document.getElementById('canvasMapBtn');
    var zoomBtn = document.getElementById('hudZoomBtn');
    var map = document.getElementById('canvasMap');
    if (!btn || !map) return;

    function toggle(open) {
      var willOpen = typeof open === 'boolean' ? open : map.hidden;
      map.hidden = !willOpen;
      btn.setAttribute('aria-expanded', String(willOpen));
      if (willOpen && window.gsap) {
        gsap.fromTo(map, { opacity: 0, scale: 0.94, y: -6 }, { opacity: 1, scale: 1, y: 0, duration: 0.2, ease: 'power2.out' });
      }
    }

    btn.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });
    if (zoomBtn) zoomBtn.addEventListener('click', function (e) { e.stopPropagation(); toggle(); });

    map.addEventListener('click', function (e) {
      var act = e.target.closest('[data-action]');
      if (act) {
        toggle(false);
        if (act.dataset.action === 'replay-boot') {
          try { sessionStorage.removeItem('haulul.boot.v1'); } catch (err) {}
          var homeMain = document.querySelector('[data-canvas-page]');
          if (homeMain && homeMain.dataset.ns === 'home') {
            window.scrollTo(0, 0);
            window.HaululCanvas.runBootLoader(homeMain);
          } else {
            location.href = '/';
          }
        } else if (act.dataset.action === 'toggle-dev') {
          toggleDevMode();
        }
        return;
      }
      if (e.target.closest('a[href]')) toggle(false);
    });

    document.addEventListener('click', function (e) {
      if (!map.hidden && !map.contains(e.target) && !btn.contains(e.target)) toggle(false);
    });
  }

  /* ---------- Figma Variables Panel Theme Switcher (D) ---------- */
  var THEME_TOKENS = [
    { name: 'surface/canvas',  css: '--bg',         light: '#f2f2f5', dark: '#0f0f13' },
    { name: 'surface/card',    css: '--surface',    light: '#ffffff', dark: '#18181f' },
    { name: 'surface/fill',    css: '--fill',       light: '#ececf1', dark: '#22222c' },
    { name: 'text/primary',    css: '--text',       light: '#141418', dark: '#f4f4f7' },
    { name: 'text/secondary',  css: '--text-2',     light: '#686873', dark: '#9d9daa' },
    { name: 'canvas/board',    css: '--canvas-bg',  light: '#e7e7ec', dark: '#18181d' },
    { name: 'accent/figma',    css: '--accent',     light: '#0d99ff', dark: '#4aa8ff' },
    { name: 'accent/component',css: '--component',  light: '#9747ff', dark: '#b887ff' }
  ];

  var themeAnimBusy = false;

  function applyThemeImmediate(mode, save) {
    var root = document.documentElement;
    root.dataset.theme = mode;
    THEME_TOKENS.forEach(function (t) { root.style.removeProperty(t.css); });
    if (save) {
      try { localStorage.setItem(THEME_KEY, mode); } catch (e) {}
    }
    var label = document.getElementById('themeLabel');
    var btn = document.getElementById('themeBtn');
    if (label) label.textContent = mode === 'dark' ? 'Dark' : 'Light';
    if (btn) btn.setAttribute('aria-pressed', String(mode === 'dark'));
    document.querySelectorAll('meta[name="theme-color"]').forEach(function (m) {
      m.content = mode === 'dark' ? '#0e0e11' : '#ffffff';
    });
  }

  function switchThemeWithVariablesPanel(targetMode) {
    var root = document.documentElement;
    if (themeAnimBusy || root.dataset.theme === targetMode) return;
    if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      applyThemeImmediate(targetMode, true);
      return;
    }

    themeAnimBusy = true;
    var fromMode = targetMode === 'dark' ? 'light' : 'dark';
    var btn = document.getElementById('themeBtn');
    var btnRect = btn ? btn.getBoundingClientRect() : { right: window.innerWidth - 16, bottom: 52, left: window.innerWidth - 100, top: 16, width: 84, height: 34 };

    var fx = document.createElement('div');
    fx.className = 'theme-fx';

    var panel = document.createElement('div');
    panel.className = 'vp ui-panel';
    panel.style.right = Math.max(12, window.innerWidth - btnRect.right) + 'px';
    panel.style.top = (btnRect.bottom + 10) + 'px';

    panel.innerHTML =
      '<div class="vp__head"><span>Variables · Theme</span><small>2 modes</small></div>' +
      '<div class="vp__table">' +
        '<span class="vp__active"></span>' +
        '<div class="vp__row vp__row--head"><span>Token</span><span data-mode="light">Light</span><span data-mode="dark">Dark</span></div>' +
        THEME_TOKENS.map(function (t) {
          return '<div class="vp__row" data-css="' + t.css + '">' +
            '<span class="vp__cell">' + t.name + '</span>' +
            '<span class="vp__cell" data-mode="light"><i class="vp__swatch" style="background:' + t.light + '"></i>' + t.light.replace('#', '').toUpperCase() + '</span>' +
            '<span class="vp__cell" data-mode="dark"><i class="vp__swatch" style="background:' + t.dark + '"></i>' + t.dark.replace('#', '').toUpperCase() + '</span>' +
          '</div>';
        }).join('') +
      '</div>';

    var cursorLayer = document.createElement('div');
    cursorLayer.className = 'cv-ui';
    var chroma = window.HaululAgents.createCursor('Chroma');
    cursorLayer.appendChild(chroma.el);

    fx.append(panel, cursorLayer);
    document.body.appendChild(fx);

    var table = panel.querySelector('.vp__table');
    var activeBar = panel.querySelector('.vp__active');
    var rows = Array.from(panel.querySelectorAll('.vp__row[data-css]'));
    var getColBox = function (m) {
      var headCell = panel.querySelector('.vp__row--head [data-mode="' + m + '"]');
      var tr = table.getBoundingClientRect();
      var cr = headCell.getBoundingClientRect();
      return { left: cr.left - tr.left - 4, width: cr.width + 6 };
    };

    var fromBox = getColBox(fromMode);
    var toBox = getColBox(targetMode);
    gsap.set(activeBar, { left: fromBox.left, width: fromBox.width });

    var targetHeader = panel.querySelector('.vp__row--head [data-mode="' + targetMode + '"]').getBoundingClientRect();
    var startX = btnRect.left + btnRect.width / 2;
    var startY = btnRect.top + btnRect.height / 2;
    var clickX = targetHeader.left + targetHeader.width * 0.45;
    var clickY = targetHeader.top + targetHeader.height * 0.55;

    gsap.set(chroma.el, { x: startX + 80, y: startY + 70, opacity: 0, scale: 0.6 });

    var tl = gsap.timeline({
      onComplete: function () {
        applyThemeImmediate(targetMode, true);
        fx.remove();
        themeAnimBusy = false;
      }
    });

    tl.fromTo(panel, { opacity: 0, scale: 0.85, y: -8 }, { opacity: 1, scale: 1, y: 0, duration: 0.24, ease: 'back.out(1.6)' }, 0);
    tl.to(chroma.el, { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(2)' }, 0.04);
    tl.to(chroma.el, { x: clickX, y: clickY, duration: 0.34, ease: 'power2.inOut' }, 0.16);
    tl.to(chroma.el, { scale: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 0.52);
    tl.to(activeBar, { left: toBox.left, width: toBox.width, duration: 0.26, ease: 'power3.inOut' }, 0.55);

    rows.forEach(function (row, idx) {
      var t = THEME_TOKENS[idx];
      var at = 0.60 + idx * 0.045;
      tl.call(function () {
        root.style.setProperty(t.css, t[targetMode]);
        if (idx === 0) root.dataset.theme = targetMode;
      }, null, at);
      tl.fromTo(row, { backgroundColor: 'rgba(13, 153, 255, 0.28)' }, { backgroundColor: 'rgba(13, 153, 255, 0)', duration: 0.32, ease: 'power2.out' }, at);
    });

    var endAt = 0.60 + rows.length * 0.045 + 0.18;
    tl.to(panel, { opacity: 0, scale: 0.9, y: -6, duration: 0.2, ease: 'power2.in' }, endAt);
    tl.to(chroma.el, { x: '+=90', y: '-=40', opacity: 0, duration: 0.24, ease: 'power2.in' }, endAt);
  }

  function initThemeToggle() {
    applyThemeImmediate(document.documentElement.dataset.theme || 'light', false);
    var btn = document.getElementById('themeBtn');
    var toggle = function () {
      var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
      switchThemeWithVariablesPanel(next);
    };
    if (btn) btn.addEventListener('click', toggle);
    document.addEventListener('keydown', function (e) {
      if (e.key.toLowerCase() === 'd' && !e.metaKey && !e.ctrlKey && !e.altKey && !e.repeat && !isTypingTarget(e.target)) {
        e.preventDefault();
        toggle();
      }
    });
  }

  /* ---------- Figma Comment Mode (C) ---------- */
  var commentMode = false;

  function getPageKey() {
    var m = document.querySelector('[data-canvas-page]');
    return (m && m.dataset.ns) || 'home';
  }

  function loadComments() {
    try {
      var raw = localStorage.getItem(COMMENTS_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) {}
    return {
      home: [
        { id: 'seed-1', author: 'Pixel', color: 'var(--agent-purple)', xPct: 78, yPx: 300, text: 'Try clicking Projects or About in the dock — we zoom out to the full Figma board!' },
        { id: 'seed-2', author: 'Haulul', color: 'var(--accent)', xPct: 18, yPx: 430, text: 'Press D to watch Chroma switch the Figma Variables table live, or C to leave your own note.' }
      ],
      about: [
        { id: 'seed-3', author: 'Forge', color: 'var(--agent-cyan)', xPct: 82, yPx: 360, text: 'Hover the blue Toolkit folder to fan out Haulul’s engineering stack!' }
      ]
    };
  }

  function saveComments(store) {
    try { localStorage.setItem(COMMENTS_KEY, JSON.stringify(store)); } catch (e) {}
  }

  function renderComments() {
    var layer = document.getElementById('comment-layer');
    var badge = document.getElementById('commentBadge');
    if (!layer) return;
    layer.innerHTML = '';

    var pageKey = getPageKey();
    var store = loadComments();
    var items = store[pageKey] || [];
    if (badge) badge.textContent = items.length ? String(items.length) : '';

    items.forEach(function (item, idx) {
      var pin = document.createElement('div');
      pin.className = 'cm-pin';
      pin.style.left = item.xPct + '%';
      pin.style.top = item.yPx + 'px';
      pin.style.setProperty('--c', item.color || 'var(--accent)');

      var dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'cm-pin__dot';
      dot.textContent = (item.author || 'V').slice(0, 1).toUpperCase();
      dot.title = item.author + ': ' + item.text;

      var pop = document.createElement('div');
      pop.className = 'cm-popover ui-panel';
      pop.hidden = true;
      pop.innerHTML =
        '<div class="cm-popover__head">' +
          '<span class="cm-popover__author"><i class="cm-popover__dot"></i>' + escapeHTML(item.author || 'Visitor') + '</span>' +
          '<span style="color:var(--text-3);font-family:var(--font-mono);font-size:0.65rem">#' + (idx + 1) + '</span>' +
        '</div>' +
        '<p class="cm-popover__body">' + escapeHTML(item.text) + '</p>' +
        '<div class="cm-popover__actions">' +
          '<button type="button" class="cm-popover__del">Resolve</button>' +
        '</div>';

      dot.addEventListener('click', function (e) {
        e.stopPropagation();
        var wasHidden = pop.hidden;
        layer.querySelectorAll('.cm-popover').forEach(function (p) { p.hidden = true; });
        pop.hidden = !wasHidden;
      });

      pop.querySelector('.cm-popover__del').addEventListener('click', function (e) {
        e.stopPropagation();
        var s = loadComments();
        s[pageKey] = (s[pageKey] || []).filter(function (c) { return c.id !== item.id; });
        saveComments(s);
        renderComments();
        showToast('Comment resolved');
      });

      pin.append(dot, pop);
      layer.appendChild(pin);
    });
  }

  function escapeHTML(str) {
    return String(str).replace(/[&<>"']/g, function (c) {
      return ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c];
    });
  }

  function setCommentMode(active) {
    commentMode = active;
    document.documentElement.classList.toggle('is-commenting', active);
    var btnC = document.getElementById('toolComment');
    var btnV = document.getElementById('toolSelect');
    if (btnC) btnC.setAttribute('aria-pressed', String(active));
    if (btnV) btnV.setAttribute('aria-pressed', String(!active));
    if (active) showToast('Comment mode active — click anywhere to drop a pin (ESC to exit)');
  }

  function initCommentSystem() {
    var btnC = document.getElementById('toolComment');
    var btnV = document.getElementById('toolSelect');
    if (btnC) btnC.addEventListener('click', function () { setCommentMode(!commentMode); });
    if (btnV) btnV.addEventListener('click', function () { setCommentMode(false); setDevMode(false); });

    document.addEventListener('click', function (e) {
      var layer = document.getElementById('comment-layer');
      if (!commentMode) {
        if (layer && !e.target.closest('.cm-pin')) {
          layer.querySelectorAll('.cm-popover').forEach(function (p) { p.hidden = true; });
        }
        return;
      }
      if (e.target.closest('.dock, .canvas-hud, .top-right-hud, .cm-pin, .cm-composer, .cmd-backdrop')) return;
      e.preventDefault();
      e.stopPropagation();

      layer.querySelectorAll('.cm-composer').forEach(function (c) { c.remove(); });
      var xPct = Math.max(4, Math.min(92, (e.pageX / document.documentElement.clientWidth) * 100));
      var yPx = Math.max(70, e.pageY);

      var comp = document.createElement('form');
      comp.className = 'cm-composer ui-panel';
      comp.style.left = Math.min(e.pageX, document.documentElement.clientWidth - 285) + 'px';
      comp.style.top = yPx + 'px';
      comp.innerHTML =
        '<input type="text" name="author" placeholder="Your name (optional)" maxlength="28" />' +
        '<textarea name="text" placeholder="Leave a Figma comment on this spot…" required maxlength="220"></textarea>' +
        '<div class="cm-composer__foot">' +
          '<button type="button" class="cm-btn cm-btn--ghost">Cancel</button>' +
          '<button type="submit" class="cm-btn cm-btn--primary">Post</button>' +
        '</div>';

      comp.querySelector('.cm-btn--ghost').addEventListener('click', function () { comp.remove(); });
      comp.addEventListener('submit', function (ev) {
        ev.preventDefault();
        var text = comp.text.value.trim();
        if (!text) return;
        var author = comp.author.value.trim() || 'Guest';
        var colors = ['var(--accent)', 'var(--agent-purple)', 'var(--agent-green)', 'var(--agent-pink)', 'var(--agent-amber)'];
        var color = colors[Math.floor(Math.random() * colors.length)];
        var pageKey = getPageKey();
        var store = loadComments();
        store[pageKey] = store[pageKey] || [];
        store[pageKey].push({ id: 'c-' + Date.now(), author: author, color: color, xPct: Number(xPct.toFixed(2)), yPx: Math.round(yPx), text: text });
        saveComments(store);
        comp.remove();
        setCommentMode(false);
        renderComments();
        showToast('Comment pinned to canvas!');
      });

      layer.appendChild(comp);
      comp.text.focus();
    }, true);
  }

  /* ---------- Figma Dev Mode Inspector (I) — Original Improvisation ---------- */
  var devMode = false;
  function setDevMode(active) {
    devMode = active;
    document.documentElement.classList.toggle('is-devmode', active);
    var btn = document.getElementById('toolDev');
    if (btn) btn.setAttribute('aria-pressed', String(active));
    var box = document.getElementById('devBox');
    if (!active && box) box.style.display = 'none';
    if (active) {
      setCommentMode(false);
      showToast('Dev Mode ON — hover any component to inspect specs (I or ESC to exit)');
    }
  }
  function toggleDevMode() { setDevMode(!devMode); }

  function initDevInspector() {
    var btn = document.getElementById('toolDev');
    var box = document.getElementById('devBox');
    var tag = document.getElementById('devTag');
    var dim = document.getElementById('devDim');
    if (btn) btn.addEventListener('click', toggleDevMode);

    document.addEventListener('pointermove', function (e) {
      if (!devMode || !box) return;
      var target = document.elementFromPoint(e.clientX, e.clientY);
      if (!target || target.closest('.dock, .canvas-hud, .top-right-hud, #dev-inspector')) {
        box.style.display = 'none';
        return;
      }
      var el = target.closest('[data-dev-name], article, section, button, a.glossy, .xp-item, .team-card');
      if (!el) { box.style.display = 'none'; return; }
      var r = el.getBoundingClientRect();
      box.style.display = 'block';
      box.style.left = r.left + 'px';
      box.style.top = r.top + 'px';
      box.style.width = r.width + 'px';
      box.style.height = r.height + 'px';
      var label = el.getAttribute('data-dev-name') || ('<' + el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(' ')[0] : '') + ' />');
      tag.textContent = label;
      dim.textContent = Math.round(r.width) + ' × ' + Math.round(r.height) + ' px';
    }, { passive: true });
  }

  /* ---------- Command Palette & Fuse.js Search (Cmd+K / /) ---------- */
  var fuseInstance = null;
  var searchData = [];

  function initCommandPalette() {
    var modal = document.getElementById('cmdModal');
    var input = document.getElementById('cmdInput');
    var list = document.getElementById('cmdList');
    var trigger = document.getElementById('toolCmd');
    var closeBtn = document.getElementById('cmdCloseBtn');
    var clearBtn = document.getElementById('cmdClearBtn');
    var trayTitle = document.getElementById('cmdTrayTitle');
    var countAllEl = document.getElementById('cmdCountAll');
    var pillBtns = Array.from(document.querySelectorAll('#cmdPills [data-cmd-cat]'));
    if (!modal || !input || !list) return;

    var activeCat = 'all';

    var STATIC_ACTIONS = [
      { cat: 'frames', sq: 'squircle--amber',  icon: 'fa-solid fa-house',       title: 'Home Canvas', sub: 'Hero showcase, AI prompt dock & Auto-Layout grid.', kbd: '0, 0', run: function () { window.HaululCanvas.navigateTo('/'); } },
      { cat: 'frames', sq: 'squircle--blue',   icon: 'fa-solid fa-user',        title: 'About & AI Squad', sub: 'Experience, education, 56+ badges & live Bandung status.', kbd: '1, 0', run: function () { window.HaululCanvas.navigateTo('/about/'); } },
      { cat: 'frames', sq: 'squircle--purple', icon: 'fa-solid fa-layer-group', title: 'Browse Portfolio', sub: '17 shipped builds across AI, Flutter, Angular & Web3.', kbd: '2, 0', run: function () { window.HaululCanvas.navigateTo('/projects/'); } },
      { cat: 'frames', sq: 'squircle--green',  icon: 'fa-solid fa-newspaper',   title: 'Engineering Notes', sub: 'Deep dives on microservices, Kafka, Postgres & Terraform.', kbd: '3, 0', run: function () { window.HaululCanvas.navigateTo('/blog/'); } },
      { cat: 'agents', sq: 'squircle--green',  icon: 'fa-solid fa-sliders',     title: 'Theme & Variables', sub: 'Ask Chroma to switch Light / Dark Figma tokens live.', kbd: 'D', run: function () { switchThemeWithVariablesPanel(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); } },
      { cat: 'agents', sq: 'squircle--blue',   icon: 'fa-solid fa-code',        title: 'Dev Mode Inspector', sub: 'Inspect live component names & W × H specs on hover.', kbd: 'I', run: function () { toggleDevMode(); } },
      { cat: 'agents', sq: 'squircle--purple', icon: 'fa-solid fa-comment-dots',title: 'Pin Figma Comment', sub: 'Drop a sticky comment pin anywhere on the canvas.', kbd: 'C', run: function () { setCommentMode(true); } },
      { cat: 'agents', sq: 'squircle--orange', icon: 'fa-solid fa-bolt',        title: 'Unsupervised Agents', sub: 'Let Pixel, Forge, Chroma & Probe roam the layout freely.', kbd: 'Chaos', run: function () { startChaosMode(); } }
    ];

    function loadSearchIndex() {
      if (fuseInstance || !window.Fuse) return;
      fetch('/index.json').then(function (r) { return r.json(); }).then(function (data) {
        searchData = data || [];
        fuseInstance = new Fuse(searchData, { keys: ['title', 'summary', 'meta', 'tags'], threshold: 0.35 });
        if (!modal.hidden) renderList(input.value);
      }).catch(function () {});
    }

    function setCat(cat) {
      activeCat = cat;
      pillBtns.forEach(function (b) {
        b.classList.toggle('is-inactive', b.dataset.cmdCat !== cat);
      });
      renderList(input.value);
    }

    function renderItem(opts) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmd-item';
      b.innerHTML =
        '<span class="cmd-item__left">' +
          '<span class="squircle ' + opts.sq + '" aria-hidden="true"><i class="' + opts.icon + '"></i></span>' +
          '<span class="cmd-item__text">' +
            '<strong>' + escapeHTML(opts.title) + '</strong>' +
            '<span class="cmd-item__sub">' + escapeHTML(opts.sub || '') + '</span>' +
          '</span>' +
        '</span>' +
        '<kbd>' + escapeHTML(opts.kbd || '') + '</kbd>';
      b.addEventListener('click', function () { closeCmd(); opts.run(); });
      return b;
    }

    function renderList(query) {
      list.innerHTML = '';
      var q = (query || '').trim().toLowerCase();
      var items = [];

      if (activeCat !== 'work') {
        STATIC_ACTIONS.forEach(function (a) {
          if (activeCat !== 'all' && a.cat !== activeCat) return;
          if (!q || (a.title + ' ' + a.sub).toLowerCase().indexOf(q) !== -1) {
            items.push(a);
          }
        });
      }

      if (activeCat === 'work' || q) {
        var hits = q && fuseInstance
          ? fuseInstance.search(q).slice(0, 8).map(function (h) { return h.item; })
          : searchData.slice(0, 8);
        hits.forEach(function (p) {
          items.push({
            sq: p.type === 'blog' ? 'squircle--green' : 'squircle--purple',
            icon: p.type === 'blog' ? 'fa-solid fa-file-lines' : 'fa-solid fa-cube',
            title: p.title,
            sub: (p.meta ? p.meta + ' — ' : '') + (p.summary || ''),
            kbd: p.type === 'blog' ? 'Blog' : 'Project',
            run: function () { window.HaululCanvas.navigateTo(p.url); }
          });
        });
      }

      if (countAllEl) countAllEl.textContent = String(items.length);
      if (trayTitle) {
        trayTitle.textContent = q
          ? 'Results (' + items.length + ')'
          : activeCat === 'frames' ? 'Canvas Frames'
          : activeCat === 'agents' ? 'AI Agent Controls'
          : activeCat === 'work' ? 'Projects & Articles'
          : 'Recent & Quick Flows';
      }

      if (!items.length) {
        var emptyEl = document.createElement('div');
        emptyEl.style.cssText = 'padding:28px 16px;text-align:center;color:var(--text-3);font-size:0.84rem;';
        emptyEl.textContent = 'No matching flows, projects, or articles.';
        list.appendChild(emptyEl);
        return;
      }

      items.slice(0, q || activeCat !== 'all' ? 10 : 5).forEach(function (item) {
        list.appendChild(renderItem(item));
      });
    }

    function openCmd() {
      modal.hidden = false;
      input.value = '';
      activeCat = 'all';
      pillBtns.forEach(function (b) { b.classList.toggle('is-inactive', b.dataset.cmdCat !== 'all'); });
      loadSearchIndex();
      renderList('');
      if (window.gsap) {
        gsap.fromTo(modal.querySelector('.cmd-modal'),
          { opacity: 0, scale: 0.94, y: -10 },
          { opacity: 1, scale: 1, y: 0, duration: 0.24, ease: 'back.out(1.6)' }
        );
      }
      setTimeout(function () { input.focus(); }, 20);
    }

    function closeCmd() {
      modal.hidden = true;
      input.blur();
    }

    if (trigger) trigger.addEventListener('click', openCmd);
    var hudShortcut = document.getElementById('hudShortcutBtn');
    if (hudShortcut) hudShortcut.addEventListener('click', openCmd);
    if (closeBtn) closeBtn.addEventListener('click', closeCmd);
    if (clearBtn) clearBtn.addEventListener('click', function () { input.value = ''; setCat('all'); input.focus(); });
    pillBtns.forEach(function (b) {
      b.addEventListener('click', function () { setCat(b.dataset.cmdCat); });
    });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeCmd(); });
    input.addEventListener('input', function () { renderList(input.value); });

    document.addEventListener('keydown', function (e) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (modal.hidden) openCmd(); else closeCmd();
      } else if (e.key === '/' && !isTypingTarget(e.target) && modal.hidden) {
        e.preventDefault();
        openCmd();
      } else if (e.key === 'Escape') {
        if (!modal.hidden) closeCmd();
        else if (commentMode) setCommentMode(false);
        else if (devMode) setDevMode(false);
      } else if (!e.metaKey && !e.ctrlKey && !e.altKey && !isTypingTarget(e.target) && modal.hidden) {
        var k = e.key.toLowerCase();
        if (k === 'c') { e.preventDefault(); setCommentMode(!commentMode); }
        else if (k === 'v') { setCommentMode(false); setDevMode(false); }
        else if (k === 'i') { e.preventDefault(); toggleDevMode(); }
      }
    });
  }

  /* ---------- Interactive Hero Draggable & Parallax Nodes ---------- */
  function initHeroNodes(container) {
    var hero = container.querySelector('.hero');
    var nodes = Array.from(container.querySelectorAll('.float-node'));
    if (!hero || !nodes.length) return function () {};

    var offsets = new Map();
    nodes.forEach(function (n) { offsets.set(n, { dx: 0, dy: 0, px: 0, py: 0 }); });

    var applyTransform = function (node) {
      var o = offsets.get(node);
      node.style.transform = 'translate3d(' + (o.dx + o.px).toFixed(1) + 'px,' + (o.dy + o.py).toFixed(1) + 'px,0)';
    };

    var onMove = function (e) {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      var nx = (e.clientX / window.innerWidth - 0.5) * 28;
      var ny = (e.clientY / window.innerHeight - 0.5) * 20;
      nodes.forEach(function (node) {
        var depth = parseFloat(node.dataset.depth || '0.6');
        var o = offsets.get(node);
        o.px = -nx * depth;
        o.py = -ny * depth;
        applyTransform(node);
      });
    };
    window.addEventListener('pointermove', onMove, { passive: true });

    // Make each node draggable on the hero canvas
    nodes.forEach(function (node) {
      var dragging = false, sx = 0, sy = 0, baseX = 0, baseY = 0;
      node.addEventListener('pointerdown', function (e) {
        dragging = true;
        sx = e.clientX; sy = e.clientY;
        var o = offsets.get(node);
        baseX = o.dx; baseY = o.dy;
        node.setPointerCapture(e.pointerId);
      });
      node.addEventListener('pointermove', function (e) {
        if (!dragging) return;
        var o = offsets.get(node);
        o.dx = baseX + (e.clientX - sx);
        o.dy = baseY + (e.clientY - sy);
        applyTransform(node);
      });
      var end = function () { dragging = false; };
      node.addEventListener('pointerup', end);
      node.addEventListener('pointercancel', end);
    });

    return function () {
      window.removeEventListener('pointermove', onMove);
    };
  }

  /* ---------- Interactive "Blueprint -> Ship with AI" Demo on Home ---------- */
  function initBlueprintDemo(container) {
    var card = container.querySelector('#blueprintDemo');
    if (!card) return function () {};
    var wire = card.querySelector('#bpWireframe');
    var live = card.querySelector('#bpLive');
    var designBtn = card.querySelector('#bpDesignBtn');
    var buildBtn = card.querySelector('#bpBuildBtn');
    var buildLabel = card.querySelector('#bpBuildLabel');
    var caption = card.querySelector('#bpCaption');
    var codeToast = card.querySelector('#bpCodeToast');
    var agentLayer = card.querySelector('#bpAgentLayer');
    var tl = null;
    var state = 'design';

    function setState(next) {
      state = next;
      card.dataset.state = next;
      designBtn.setAttribute('aria-pressed', String(next === 'design'));
      buildBtn.setAttribute('aria-pressed', String(next !== 'design'));
      buildBtn.disabled = next === 'building';
      buildLabel.textContent = next === 'design' ? 'Build with AI' : next === 'building' ? 'Shipping…' : 'Shipped';
      caption.textContent = next === 'live'
        ? 'Frame / Engineering Snapshot — Live production metrics shipped by Forge, Chroma & Probe'
        : 'Frame / Engineering Snapshot — Wireframe (click Build with AI to watch the agents ship it)';
    }

    function resetTo(mode) {
      if (tl) { tl.kill(); tl = null; }
      agentLayer.innerHTML = '';
      codeToast.style.opacity = '0';
      codeToast.firstChild.textContent = '';
      wire.hidden = mode === 'live';
      live.hidden = mode !== 'live';
      live.classList.toggle('is-raw', mode !== 'live');
      if (window.gsap) gsap.set([wire, live, live.querySelectorAll('[data-bp-card]')], { clearProps: 'all' });
      setState(mode);
    }

    function runBuildSequence() {
      if (state !== 'design') return;
      if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        resetTo('live');
        return;
      }
      setState('building');
      agentLayer.innerHTML = '';

      var forge = window.HaululAgents.createCursor('Forge');
      var chroma = window.HaululAgents.createCursor('Chroma');
      var probe = window.HaululAgents.createCursor('Probe');
      agentLayer.append(forge.el, chroma.el, probe.el);

      var stageW = agentLayer.clientWidth || 720;
      var stageH = agentLayer.clientHeight || 200;
      gsap.set([forge.el, chroma.el, probe.el], { opacity: 0 });

      var cards = Array.from(live.querySelectorAll('[data-bp-card]'));
      var codeText = '<MetricsGrid cols={4} gap={14}>\n  <Stat label="Shipped" value="17+" />\n  <Stat label="Awards"  value="16"  />\n  <Stat label="Badges"  value="56+" />\n  <Stat label="GPA"     value="3.96"/>\n</MetricsGrid>';
      var codeObj = { n: 0 };

      tl = gsap.timeline({
        onComplete: function () {
          agentLayer.innerHTML = '';
          setState('live');
        }
      });

      // Forge enters & starts coding
      tl.set(forge.el, { x: -40, y: stageH * 0.6 }, 0);
      tl.to(forge.el, { opacity: 1, x: stageW * 0.16, y: stageH * 0.35, duration: 0.45, ease: 'power2.out' }, 0);
      tl.call(function () { forge.say('Shipping components…', 1.1); }, null, 0.42);
      tl.fromTo(codeToast, { opacity: 0, y: 12 }, { opacity: 1, y: 0, duration: 0.25 }, 0.5);
      tl.to(codeObj, {
        n: codeText.length, duration: 0.9, ease: 'none',
        onUpdate: function () { codeToast.firstChild.textContent = codeText.slice(0, Math.round(codeObj.n)); }
      }, 0.55);

      // Swap wireframe -> raw live cards
      tl.to(wire, { opacity: 0, y: -6, duration: 0.24 }, 1.15);
      tl.call(function () {
        wire.hidden = true;
        live.hidden = false;
        live.classList.add('is-raw');
      }, null, 1.38);
      tl.fromTo(cards, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.32, stagger: 0.08, ease: 'power2.out' }, 1.4);
      tl.to(forge.el, { x: -60, opacity: 0, duration: 0.35, ease: 'power2.in' }, 1.72);

      // Chroma enters & applies design tokens
      tl.set(chroma.el, { x: stageW + 30, y: stageH * 0.2 }, 1.75);
      tl.to(chroma.el, { opacity: 1, x: stageW * 0.62, y: stageH * 0.38, duration: 0.42, ease: 'power2.out' }, 1.78);
      tl.to(chroma.el, { scale: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 2.2);
      tl.call(function () {
        live.classList.remove('is-raw');
        chroma.say('Tokens synced ✨', 0.95);
      }, null, 2.24);
      tl.to(chroma.el, { x: stageW + 40, opacity: 0, duration: 0.35, ease: 'power2.in' }, 3.1);

      // Probe does quick QA check
      tl.set(probe.el, { x: stageW * 0.5, y: stageH + 40 }, 2.65);
      tl.to(probe.el, { opacity: 1, x: stageW * 0.38, y: stageH * 0.52, duration: 0.38, ease: 'power2.out' }, 2.68);
      tl.call(function () { probe.say('A11y & 60fps verified.', 0.95); }, null, 3.05);
      tl.to(codeToast, { opacity: 0, duration: 0.28 }, 3.6);
      tl.to(probe.el, { y: stageH + 40, opacity: 0, duration: 0.32, ease: 'power2.in' }, 3.85);
    }

    designBtn.addEventListener('click', function () { if (state !== 'design') resetTo('design'); });
    buildBtn.addEventListener('click', runBuildSequence);

    return function () { if (tl) tl.kill(); };
  }

  /* ---------- Scroll Auto-Layout Deal on Home Selected Projects ---------- */
  function initWorksAutoLayoutDeal(container) {
    var stage = container.querySelector('#worksDealStage');
    var grid = container.querySelector('#homeProjectsGrid');
    var overlay = container.querySelector('#dealOverlay');
    if (!stage || !grid || !overlay) return function () {};
    if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches || window.innerWidth < 768) return function () {};

    var cards = Array.from(grid.querySelectorAll('.project-card'));
    if (cards.length < 3) return function () {};

    var dealt = false;
    var tl = null;

    // Scatter cards subtly into a playful stacked deck before scroll enters
    var scatterOffsets = cards.map(function (card, i) {
      var col = i % 3;
      var row = Math.floor(i / 3);
      return {
        x: (1 - col) * 95 + (i % 2 ? 12 : -12),
        y: (row === 0 ? 28 : -48) + i * 4,
        rotate: (i - 2.5) * 3.4,
        scale: 0.94
      };
    });

    cards.forEach(function (card, i) {
      gsap.set(card, scatterOffsets[i]);
    });

    function playDeal() {
      if (dealt) return;
      dealt = true;

      overlay.innerHTML = '';
      var forge = window.HaululAgents.createCursor('Forge');
      var selBox = document.createElement('div');
      selBox.className = 'deal-sel';
      selBox.innerHTML = '<span class="deal-sel__tag">6 selected</span>';

      var kbd = document.createElement('div');
      kbd.className = 'deal-kbd';
      kbd.innerHTML = '<kbd>Shift</kbd><span>+</span><kbd>A</kbd>';

      var gapBadge = document.createElement('div');
      gapBadge.className = 'deal-gap';
      gapBadge.innerHTML = '<span>20</span>';

      overlay.append(selBox, kbd, gapBadge, forge.el);

      var gw = grid.offsetWidth;
      var gh = grid.offsetHeight;
      gsap.set(selBox, { left: 16, top: 16, width: gw, height: gh, opacity: 0 });
      gsap.set(forge.el, { x: gw + 40, y: 120, opacity: 0 });
      gsap.set(kbd, { left: gw * 0.5 - 48, top: 90, opacity: 0, scale: 0.8 });

      tl = gsap.timeline({
        onComplete: function () {
          gsap.set(cards, { clearProps: 'transform' });
          overlay.innerHTML = '';
        }
      });

      // Forge enters & selects the scattered cards
      tl.to(forge.el, { opacity: 1, x: gw * 0.56, y: 110, duration: 0.42, ease: 'power3.out' }, 0);
      tl.to(forge.el, { scale: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 0.42);
      tl.to(selBox, { opacity: 1, duration: 0.16 }, 0.44);

      // Show Shift + A shortcut pill
      tl.to(kbd, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2)' }, 0.58);
      tl.to(kbd.querySelectorAll('kbd'), { y: 2, duration: 0.07, yoyo: true, repeat: 1, stagger: 0.05 }, 0.78);

      // Snap cards cleanly into Auto-Layout grid!
      tl.call(function () {
        selBox.classList.add('is-layout');
        selBox.querySelector('.deal-sel__tag').textContent = '◇ Auto layout · Grid';
      }, null, 0.92);

      tl.to(cards, {
        x: 0, y: 0, rotate: 0, scale: 1,
        duration: 0.72,
        ease: 'back.out(1.2)',
        stagger: 0.04
      }, 0.94);

      tl.to(kbd, { opacity: 0, y: -8, duration: 0.2 }, 1.15);

      // Flash pink Figma 20px gap between col 1 & col 2
      tl.call(function () {
        var r0 = cards[0].getBoundingClientRect();
        var r1 = cards[1].getBoundingClientRect();
        var or = overlay.getBoundingClientRect();
        if (r1.left > r0.right) {
          Object.assign(gapBadge.style, {
            left: (r0.right - or.left) + 'px',
            top: (r0.top - or.top) + 'px',
            width: (r1.left - r0.right) + 'px',
            height: r0.height + 'px'
          });
          gapBadge.firstChild.textContent = String(Math.round(r1.left - r0.right));
        }
      }, null, 1.56);
      tl.to(gapBadge, { opacity: 1, duration: 0.16 }, 1.58);
      tl.to([gapBadge, selBox], { opacity: 0, duration: 0.3 }, 2.15);
      tl.to(forge.el, { x: gw + 60, y: 40, opacity: 0, duration: 0.42, ease: 'power2.in' }, 2.0);
    }

    var io = new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting) {
        io.disconnect();
        playDeal();
      }
    }, { threshold: 0.22 });
    io.observe(stage);

    return function () {
      io.disconnect();
      if (tl) tl.kill();
    };
  }

  /* ---------- Chaos Mode: "Let the agents work unsupervised" ---------- */
  var chaosActive = false;
  var chaosCleanup = null;

  function startChaosMode() {
    if (chaosActive || !window.gsap) return;
    chaosActive = true;

    var banner = document.createElement('div');
    banner.className = 'chaos-banner';
    banner.innerHTML = '<span>⚡ Agents are working unsupervised…</span><button type="button">Undo &amp; Recall</button>';
    document.body.appendChild(banner);

    var layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:245;overflow:hidden;';
    document.body.appendChild(layer);

    var targets = Array.from(document.querySelectorAll('.project-card, .blog-card, .xp-item, .team-card, .bp-metric, .glossy, .big-footer__frame')).slice(0, 12);
    var agentNames = ['Pixel', 'Forge', 'Chroma', 'Probe'];
    var quips = [
      'Needs 4px more border-radius!',
      'Making it pop ✨',
      'What if we tilt this 6deg?',
      'Ship it before Haulul sees!',
      'Auto-layout? Never heard of her.',
      'Adding subtle chaos™'
    ];

    var cursors = agentNames.map(function (name) {
      var c = window.HaululAgents.createCursor(name);
      layer.appendChild(c.el);
      gsap.set(c.el, { x: Math.random() * window.innerWidth, y: window.innerHeight + 30, opacity: 1 });
      return c;
    });

    var boxes = [];
    var timers = [];

    function agentStep(c) {
      if (!chaosActive) return;
      var el = targets[Math.floor(Math.random() * targets.length)];
      if (!el) return;
      var r = el.getBoundingClientRect();
      var tx = Math.max(20, Math.min(window.innerWidth - 100, r.left + r.width * 0.5));
      var ty = Math.max(40, Math.min(window.innerHeight - 60, r.top + r.height * 0.5));

      gsap.to(c.el, {
        x: tx, y: ty, duration: 0.75 + Math.random() * 0.5, ease: 'power2.inOut',
        onComplete: function () {
          if (!chaosActive) return;
          gsap.to(c.el, { scale: 0.8, duration: 0.06, yoyo: true, repeat: 1 });
          if (Math.random() < 0.65) c.say(quips[Math.floor(Math.random() * quips.length)], 1.3);

          // Playfully nudge/tilt target element
          gsap.to(el, {
            rotate: (Math.random() - 0.5) * 10,
            x: (Math.random() - 0.5) * 18,
            y: (Math.random() - 0.5) * 14,
            duration: 0.45,
            ease: 'elastic.out(1, 0.5)'
          });

          // Flash colored selection box
          var b = document.createElement('div');
          b.className = 'chaos-sel';
          b.style.setProperty('--c', 'var(' + c.agent.colorVar + ')');
          b.style.left = r.left + 'px'; b.style.top = r.top + 'px';
          b.style.width = r.width + 'px'; b.style.height = r.height + 'px';
          b.innerHTML = '<span>' + c.agent.name + '</span>';
          layer.appendChild(b);
          boxes.push(b);
          gsap.to(b, { opacity: 0, delay: 0.9, duration: 0.25, onComplete: function () { b.remove(); } });

          var t = setTimeout(function () { agentStep(c); }, 900 + Math.random() * 700);
          timers.push(t);
        }
      });
    }

    cursors.forEach(function (c, i) {
      timers.push(setTimeout(function () { agentStep(c); }, i * 240));
    });

    function stop() {
      chaosActive = false;
      timers.forEach(clearTimeout);
      gsap.killTweensOf(targets);
      gsap.to(targets, { x: 0, y: 0, rotate: 0, duration: 0.5, ease: 'back.out(1.4)', clearProps: 'transform' });
      banner.remove();
      layer.remove();
      showToast('Order restored — agents back on leash.');
    }

    banner.querySelector('button').addEventListener('click', stop);
    chaosCleanup = stop;
  }

  /* ---------- Hero & About Figma-Typing Loop ---------- */
  function initTypingLoopFor(el, phrase, holdMs) {
    if (!el || matchMedia('(prefers-reduced-motion: reduce)').matches) return function () {};
    var alive = true;
    var timers = [];
    var wait = function (ms, fn) {
      var id = setTimeout(function () { if (alive) fn(); }, ms);
      timers.push(id);
    };

    function eraseStep(len) {
      if (!alive) return;
      if (len <= 0) {
        el.textContent = '';
        wait(320, function () { typeStep(1); });
        return;
      }
      el.textContent = phrase.slice(0, len - 1);
      wait(34, function () { eraseStep(len - 1); });
    }

    function typeStep(len) {
      if (!alive) return;
      el.textContent = phrase.slice(0, len);
      if (len >= phrase.length) {
        wait(holdMs, function () { eraseStep(phrase.length); });
        return;
      }
      wait(64 + Math.floor(Math.random() * 34), function () { typeStep(len + 1); });
    }

    el.textContent = phrase;
    wait(holdMs - 400, function () { eraseStep(phrase.length); });

    return function () {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }

  function initHeroTypingLoop(container) {
    var textEl = container.querySelector('#heroTypingText');
    if (textEl) return initTypingLoopFor(textEl, "Hi, I'm Haulul", 6500);
    var aboutNameEl = container.querySelector('#aboutNameTyping');
    if (aboutNameEl) return initTypingLoopFor(aboutNameEl, 'Muhammad Haulul Azkiyaa', 6800);
    return function () {};
  }

  /* ---------- Hero Dynamic Role Cycling Loop ---------- */
  function initHeroRoleCycle(container) {
    var pill = container.querySelector('#heroRolePill');
    var textEl = container.querySelector('#heroRoleText');
    if (!pill || !textEl || matchMedia('(prefers-reduced-motion: reduce)').matches) return function () {};

    var ROLES = [
      { label: 'Fullstack', color: 'blue' },
      { label: 'Frontend',  color: 'purple' },
      { label: 'Backend',   color: 'green' },
      { label: 'QA',        color: 'amber' },
      { label: 'DevOps',    color: 'orange' },
      { label: 'Cloud',     color: 'blue' },
      { label: 'AI',        color: 'purple' }
    ];

    var idx = 0;
    var swapTimer = null;
    var interval = setInterval(function () {
      idx = (idx + 1) % ROLES.length;
      textEl.classList.add('is-swapping');
      swapTimer = setTimeout(function () {
        textEl.textContent = ROLES[idx].label;
        pill.dataset.roleColor = ROLES[idx].color;
        textEl.classList.remove('is-swapping');
      }, 240);
    }, 2600);

    return function () {
      clearInterval(interval);
      clearTimeout(swapTimer);
    };
  }

  /* ---------- Single-Screen Home: Scroll Down / Swipe Up -> Animated Canvas to About ---------- */
  function initHomeScrollToAbout(container) {
    if (!container || container.dataset.ns !== 'home') return function () {};

    var triggered = false;
    var accum = 0;
    var lastWheelAt = 0;
    var touchStartY = null;
    var cue = container.querySelector('#heroScrollCue');
    var cueText = cue ? cue.querySelector('.hero-scroll-cue__text') : null;
    var heroCard = container.querySelector('.hero-card');

    function isIgnoredTarget(el) {
      return !!(el && el.closest && el.closest('#dockStack, #cmdModal, .cm-popover, .cm-composer, #canvasMap'));
    }

    function launchAbout() {
      if (triggered) return;
      if (document.documentElement.classList.contains('is-frozen')) return;
      var cmdModal = document.getElementById('cmdModal');
      if (cmdModal && !cmdModal.hidden) return;
      triggered = true;

      if (cue) cue.classList.add('is-triggering');
      if (cueText) cueText.textContent = 'Opening About…';

      if (window.gsap && heroCard && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.to(heroCard, {
          y: -18,
          duration: 0.2,
          ease: 'power2.out',
          onComplete: function () {
            window.HaululCanvas.navigateTo('/about/');
          }
        });
      } else {
        window.HaululCanvas.navigateTo('/about/');
      }
    }

    function onWheel(e) {
      if (triggered || e.deltaY <= 0 || isIgnoredTarget(e.target)) {
        if (e.deltaY <= 0) accum = 0;
        return;
      }
      var now = performance.now();
      if (now - lastWheelAt > 360) accum = 0;
      lastWheelAt = now;
      accum += e.deltaY;
      if (accum >= 55) launchAbout();
    }

    function onTouchStart(e) {
      if (triggered || e.touches.length !== 1 || isIgnoredTarget(e.target)) {
        touchStartY = null;
        return;
      }
      touchStartY = e.touches[0].clientY;
    }

    function onTouchMove(e) {
      if (triggered || touchStartY === null || e.touches.length !== 1) return;
      var dy = touchStartY - e.touches[0].clientY;
      if (dy > 48) {
        touchStartY = null;
        launchAbout();
      }
    }

    function onKeyDown(e) {
      if (triggered || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowDown' || e.key === 'PageDown') {
        e.preventDefault();
        launchAbout();
      }
    }

    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return function () {
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }

  /* ---------- About Page: Deliberate Overscroll Up at Top -> Animated Canvas Back to Home ---------- */
  function initAboutScrollBackHome(container) {
    if (!container || container.dataset.ns !== 'about') return function () {};

    var triggered = false;
    var accum = 0;
    var lastWheelAt = 0;
    var touchStartY = null;
    var atTopSince = window.scrollY <= 2 ? performance.now() : 0;

    function isIgnoredTarget(el) {
      return !!(el && el.closest && el.closest('#dockStack, #cmdModal, .lightbox, .cm-popover, .cm-composer, #canvasMap'));
    }

    function onScroll() {
      if (window.scrollY <= 2) {
        if (!atTopSince) atTopSince = performance.now();
      } else {
        atTopSince = 0;
        accum = 0;
      }
    }

    function returnHome() {
      if (triggered) return;
      if (document.documentElement.classList.contains('is-frozen')) return;
      var cmdModal = document.getElementById('cmdModal');
      if (cmdModal && !cmdModal.hidden) return;
      if (document.querySelector('.lightbox')) return;
      triggered = true;

      if (window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.to(container, {
          y: 18,
          duration: 0.18,
          ease: 'power2.out',
          onComplete: function () {
            gsap.set(container, { clearProps: 'transform' });
            window.HaululCanvas.navigateTo('/');
          }
        });
      } else {
        window.HaululCanvas.navigateTo('/');
      }
    }

    function onWheel(e) {
      if (triggered || isIgnoredTarget(e.target)) return;
      if (window.scrollY > 2 || e.deltaY >= 0) {
        accum = 0;
        return;
      }
      var now = performance.now();
      // Ignore momentum bounce right after reaching y=0 from lower on the page
      if (!atTopSince || now - atTopSince < 450) return;
      if (now - lastWheelAt > 360) accum = 0;
      lastWheelAt = now;
      accum += Math.abs(e.deltaY);
      if (accum >= 85) returnHome();
    }

    function onTouchStart(e) {
      if (triggered || e.touches.length !== 1 || window.scrollY > 2 || isIgnoredTarget(e.target)) {
        touchStartY = null;
        return;
      }
      var now = performance.now();
      if (!atTopSince || now - atTopSince < 300) {
        touchStartY = null;
        return;
      }
      touchStartY = e.touches[0].clientY;
    }

    function onTouchMove(e) {
      if (triggered || touchStartY === null || e.touches.length !== 1 || window.scrollY > 2) return;
      var dy = e.touches[0].clientY - touchStartY;
      if (dy > 68) {
        touchStartY = null;
        returnHome();
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    return function () {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
    };
  }

  /* ---------- About Page: Sticky Left Section Navigation ---------- */
  function initAboutSideNav(container) {
    if (!container || container.dataset.ns !== 'about') return function () {};

    var nav = container.querySelector('#aboutSideNav');
    var flow = container.querySelector('.about-flow');
    if (!nav || !flow) return function () {};
    var links = Array.from(nav.querySelectorAll('[data-about-section]'));

    var setActive = function (id) {
      links.forEach(function (link) {
        link.classList.toggle('is-active', link.dataset.aboutSection === id);
      });
    };

    var updateActive = function () {
      if (matchMedia('(max-width: 768px)').matches) return;
      var mid = window.scrollY + window.innerHeight * 0.42;
      var targets = links.map(function (link) {
        var el = document.getElementById(link.dataset.aboutSection);
        return el ? { id: link.dataset.aboutSection, top: el.offsetTop } : null;
      }).filter(Boolean);

      var active = targets[0] ? targets[0].id : '';
      targets.forEach(function (target) {
        if (target.top <= mid) active = target.id;
      });
      setActive(active);
    };

    var onScroll = function () { updateActive(); };
    window.addEventListener('scroll', onScroll, { passive: true });

    var flowObserver = new IntersectionObserver(function (entries) {
      nav.classList.toggle('is-visible', entries[0].isIntersecting);
    }, { threshold: 0.01, rootMargin: '-12% 0px -12% 0px' });
    flowObserver.observe(flow);

    var linkCleanups = [];
    links.forEach(function (link) {
      var onClick = function (event) {
        var target = document.getElementById(link.dataset.aboutSection);
        if (!target) return;
        event.preventDefault();
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        history.replaceState(null, '', '#' + link.dataset.aboutSection);
        setActive(link.dataset.aboutSection);
      };
      link.addEventListener('click', onClick);
      linkCleanups.push(function () { link.removeEventListener('click', onClick); });
    });

    updateActive();

    return function () {
      window.removeEventListener('scroll', onScroll);
      flowObserver.disconnect();
      linkCleanups.forEach(function (cleanup) { cleanup(); });
    };
  }

  /* ---------- Per-Page Widgets (Re-hydrated on every Canvas Transition) ---------- */
  var pageCleanups = [];

  function runPageCleanups() {
    pageCleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
    pageCleanups = [];
    if (chaosActive && chaosCleanup) chaosCleanup();
  }

  function hydratePage(container, hash) {
    runPageCleanups();

    // Hydrate procedural SVG agent faces
    window.HaululAgents.hydrateFaces(container);
    delete document.documentElement.dataset.snap;

    // Hero typing loop + rotating role + floating nodes + Bidirectional Home <-> About Scroll
    pageCleanups.push(initHeroTypingLoop(container));
    pageCleanups.push(initHeroRoleCycle(container));
    pageCleanups.push(initHeroNodes(container));
    pageCleanups.push(initHomeScrollToAbout(container));
    pageCleanups.push(initAboutScrollBackHome(container));
    pageCleanups.push(initAboutSideNav(container));
    pageCleanups.push(initBlueprintDemo(container));
    pageCleanups.push(initWorksAutoLayoutDeal(container));

    // Scroll reveals
    var reveals = Array.from(container.querySelectorAll('[data-reveal]'));
    if (reveals.length) {
      if (!('IntersectionObserver' in window) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        reveals.forEach(function (el) { el.classList.add('is-visible'); });
      } else {
        var io = new IntersectionObserver(function (entries) {
          entries.forEach(function (en) {
            if (en.isIntersecting) {
              en.target.classList.add('is-visible');
              io.unobserve(en.target);
            }
          });
        }, { threshold: 0.1, rootMargin: '0px 0px -4% 0px' });
        reveals.forEach(function (el, idx) {
          el.style.setProperty('--reveal-delay', Math.min(idx % 4, 3) * 0.06 + 's');
          io.observe(el);
        });
        pageCleanups.push(function () { io.disconnect(); });
      }
    }

    // Project cards: description toggle + +N tag pill overflow
    container.querySelectorAll('.project-card').forEach(function (card) {
      var btn = card.querySelector('.proj-see-more');
      var desc = card.querySelector('.project-desc');
      if (btn && desc) {
        if (desc.scrollHeight <= desc.clientHeight + 2) {
          btn.style.display = 'none';
        } else {
          btn.addEventListener('click', function () {
            var exp = btn.getAttribute('aria-expanded') === 'true';
            desc.classList.toggle('project-desc--expanded', !exp);
            btn.setAttribute('aria-expanded', String(!exp));
            btn.textContent = exp ? 'See more' : 'See less';
          });
        }
      }

      var tags = Array.from(card.querySelectorAll('.project-tags-wrap .tag-pill'));
      var moreBtn = card.querySelector('.proj-tags-more');
      if (moreBtn && tags.length > 3) {
        var extra = tags.slice(3);
        extra.forEach(function (t) { t.classList.add('tag-pill--hidden'); });
        moreBtn.textContent = '+' + extra.length;
        moreBtn.style.display = 'inline-block';
        moreBtn.addEventListener('click', function () {
          var exp = moreBtn.getAttribute('aria-expanded') === 'true';
          extra.forEach(function (t) { t.classList.toggle('tag-pill--hidden', exp); });
          moreBtn.setAttribute('aria-expanded', String(!exp));
          moreBtn.textContent = exp ? '+' + extra.length : '–';
        });
      }
    });

    // Projects page filtering
    var projGrid = container.querySelector('#projectsGrid');
    if (projGrid) {
      var searchInput = container.querySelector('#projSearch');
      var yearBtns = Array.from(container.querySelectorAll('#projFilters [data-year]'));
      var awardBtn = container.querySelector('#projAwardBtn');
      var empty = container.querySelector('#projEmpty');
      var allCards = Array.from(projGrid.querySelectorAll('.project-card'));
      var activeYear = '';
      var onlyAward = false;

      var applyProjFilter = function () {
        var q = searchInput ? searchInput.value.trim().toLowerCase() : '';
        var visibleCount = 0;
        allCards.forEach(function (c) {
          var okQ = !q || (c.dataset.search || '').indexOf(q) !== -1;
          var okY = !activeYear || c.dataset.year === activeYear;
          var okA = !onlyAward || c.dataset.award === 'true';
          var show = okQ && okY && okA;
          c.style.display = show ? '' : 'none';
          if (show) visibleCount++;
        });
        if (empty) empty.style.display = visibleCount ? 'none' : 'flex';
      };

      if (searchInput) searchInput.addEventListener('input', applyProjFilter);
      yearBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          yearBtns.forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          activeYear = b.dataset.year;
          applyProjFilter();
        });
      });
      if (awardBtn) {
        awardBtn.addEventListener('click', function () {
          onlyAward = !onlyAward;
          awardBtn.classList.toggle('active', onlyAward);
          applyProjFilter();
        });
      }
    }

    // Blog category filter
    var blogGrid = container.querySelector('#blogGrid');
    if (blogGrid) {
      var catBtns = Array.from(container.querySelectorAll('#blogFilters [data-cat]'));
      var posts = Array.from(blogGrid.querySelectorAll('.blog-card'));
      catBtns.forEach(function (b) {
        b.addEventListener('click', function () {
          catBtns.forEach(function (x) { x.classList.remove('active'); });
          b.classList.add('active');
          var cat = b.dataset.cat;
          posts.forEach(function (p) {
            p.style.display = (!cat || p.dataset.category === cat) ? '' : 'none';
          });
        });
      });
    }

    // About: Live Bandung WIB clock
    var clockEl = container.querySelector('#bandungClock');
    if (clockEl) {
      var tickClock = function () {
        try {
          var str = new Intl.DateTimeFormat('en-GB', {
            timeZone: 'Asia/Jakarta',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false
          }).format(new Date());
          clockEl.textContent = str + ' WIB';
        } catch (e) {
          clockEl.textContent = 'WIB (UTC+7)';
        }
      };
      tickClock();
      var cid = setInterval(tickClock, 1000);
      pageCleanups.push(function () { clearInterval(cid); });
    }

    // About: Interactive Technical Stack (inline inspector + ecosystem spotlight)
    var techStack = container.querySelector('#techStack');
    if (techStack) {
      var tiles = Array.from(techStack.querySelectorAll('.stack-tile'));
      var insp = techStack.querySelector('#stackInspector');
      var inspDot = techStack.querySelector('#stackInspDot');
      var inspName = techStack.querySelector('#stackInspName');
      var inspDesc = techStack.querySelector('#stackInspDesc');
      var inspClear = techStack.querySelector('#stackInspClear');

      var defaultName = 'Interactive Stack';
      var defaultDesc = 'Hover any tool to inspect, click to spotlight its connected ecosystem.';
      var lockedTile = null;

      var setInspector = function (tile, locked) {
        if (!insp) return;
        if (!tile) {
          insp.classList.remove('is-locked');
          if (inspDot) inspDot.style.background = '';
          if (inspName) inspName.textContent = defaultName;
          if (inspDesc) inspDesc.textContent = defaultDesc;
          if (inspClear) inspClear.hidden = true;
          return;
        }
        var label = tile.querySelector('.stack-tile__name');
        var name = label ? label.textContent.trim() : tile.dataset.tool;
        var layer = tile.dataset.layer || '';
        var desc = tile.dataset.desc || '';
        insp.classList.toggle('is-locked', !!locked);
        if (inspDot) inspDot.style.background = tile.dataset.dot || '';
        if (inspName) inspName.textContent = name + (layer ? ' (' + layer + ')' : '');
        if (inspDesc) inspDesc.textContent = desc;
        if (inspClear) inspClear.hidden = !locked;
      };

      var clearSpotlight = function () {
        lockedTile = null;
        tiles.forEach(function (t) {
          t.classList.remove('is-selected', 'is-linked', 'is-dimmed');
          t.setAttribute('aria-pressed', 'false');
        });
        setInspector(null, false);
      };

      var applySpotlight = function (tile) {
        lockedTile = tile;
        var links = (tile.dataset.links || '').split(',').map(function (s) { return s.trim(); }).filter(Boolean);
        var linkSet = new Set(links);
        tiles.forEach(function (t) {
          var isSelf = t === tile;
          var isLinked = !isSelf && linkSet.has(t.dataset.tool);
          t.classList.toggle('is-selected', isSelf);
          t.classList.toggle('is-linked', isLinked);
          t.classList.toggle('is-dimmed', !isSelf && !isLinked);
          t.setAttribute('aria-pressed', String(isSelf));
        });
        setInspector(tile, true);
      };

      tiles.forEach(function (tile) {
        tile.addEventListener('pointerenter', function () {
          if (!lockedTile) setInspector(tile, false);
        });
        tile.addEventListener('pointerleave', function () {
          if (!lockedTile) setInspector(null, false);
        });
        tile.addEventListener('click', function (e) {
          e.stopPropagation();
          if (lockedTile === tile) {
            clearSpotlight();
          } else {
            applySpotlight(tile);
          }
        });
      });

      if (inspClear) {
        inspClear.addEventListener('click', function (e) {
          e.stopPropagation();
          clearSpotlight();
        });
      }

      var onDocClick = function (e) {
        if (lockedTile && !techStack.contains(e.target)) clearSpotlight();
      };
      var onKeyDown = function (e) {
        if (e.key === 'Escape' && lockedTile) clearSpotlight();
      };
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onKeyDown);
      pageCleanups.push(function () {
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onKeyDown);
      });
    }

    // About: Mobile-first Experience Timeline (click 2-line desc to expand + Show more toggle)
    var expTimeline = container.querySelector('#expTimeline');
    if (expTimeline) {
      expTimeline.querySelectorAll('.exp-role__desc').forEach(function (desc) {
        desc.addEventListener('click', function () {
          desc.classList.toggle('is-expanded');
        });
      });

      var moreBtn = expTimeline.querySelector('#expMoreBtn');
      var feed = expTimeline.querySelector('.exp-feed');
      if (moreBtn && feed) {
        moreBtn.addEventListener('click', function () {
          var willExpand = !feed.classList.contains('is-expanded');
          feed.classList.toggle('is-expanded', willExpand);
          moreBtn.setAttribute('aria-expanded', String(willExpand));
          var lbl = moreBtn.querySelector('span');
          if (lbl) {
            var extra = moreBtn.dataset.extra || '';
            lbl.textContent = willExpand ? 'Show fewer experiences' : 'Show ' + extra + ' more experiences';
          }
        });
      }
    }

    // About: Education activities collapse
    container.querySelectorAll('.collapse-toggle').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var exp = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!exp));
        var body = btn.nextElementSibling;
        if (body) body.classList.toggle('is-open', !exp);
      });
    });

    // About: Achievements show all toggle
    var achBtn = container.querySelector('#achToggleBtn');
    if (achBtn) {
      var hiddenAch = Array.from(container.querySelectorAll('.ach-item--hidden'));
      achBtn.addEventListener('click', function () {
        var exp = achBtn.getAttribute('aria-expanded') === 'true';
        hiddenAch.forEach(function (el) { el.classList.toggle('ach-item--hidden', exp); });
        achBtn.setAttribute('aria-expanded', String(!exp));
        achBtn.textContent = exp ? 'Show all achievements' : 'Show fewer';
      });
    }

    // About: Certifications full grid toggle
    var certBtn = container.querySelector('#certGridToggle');
    var certGrid = container.querySelector('#certAllGrid');
    if (certBtn && certGrid) {
      certBtn.addEventListener('click', function () {
        var open = certGrid.hidden;
        certGrid.hidden = !open;
        certBtn.setAttribute('aria-expanded', String(open));
        certBtn.textContent = open ? 'Hide full badge grid ↑' : 'Browse all verified Credly badges →';
      });
    }

    // About: Achievement Gallery Lightbox
    container.querySelectorAll('[data-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var lb = document.createElement('div');
        lb.className = 'lightbox';
        lb.innerHTML =
          '<button type="button" class="lightbox__close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>' +
          '<img src="' + btn.getAttribute('data-lightbox') + '" alt="Achievement photo" />';
        var close = function () { lb.remove(); };
        lb.addEventListener('click', function (e) {
          if (e.target === lb || e.target.closest('.lightbox__close')) close();
        });
        document.addEventListener('keydown', function onEsc(e) {
          if (e.key === 'Escape') { close(); document.removeEventListener('keydown', onEsc); }
        });
        document.body.appendChild(lb);
      });
    });

    // Footer Chaos button
    container.querySelectorAll('[data-chaos]').forEach(function (btn) {
      btn.addEventListener('click', startChaosMode);
    });

    // Render pinned Figma comments for this page
    renderComments();

    // Hash scroll if provided
    if (hash) {
      var hTarget = document.getElementById(hash.slice(1));
      if (hTarget) setTimeout(function () { hTarget.scrollIntoView({ behavior: 'smooth' }); }, 80);
    }
  }

  /* ---------- Home-Only Floating AI Prompt Dock + Magic Wish Agent ---------- */
  function initHomePromptDock() {
    var dock = document.getElementById('homePromptDock');
    var form = document.getElementById('aiPromptForm');
    var input = document.getElementById('aiPromptInput');
    var wishBtn = document.getElementById('aiWishBtn');
    var sendBtn = document.getElementById('aiSendBtn');
    var recs = document.getElementById('aiPromptRecs');
    var replyCard = document.getElementById('aiReplyCard');
    var replyAv = document.getElementById('aiReplyAv');
    var replyBody = document.getElementById('aiReplyBody');
    var replyActions = document.getElementById('aiReplyActions');
    var replyClose = document.getElementById('aiReplyClose');
    if (!dock || !form || !input) return;

    if (replyAv && window.HaululAgents) {
      replyAv.innerHTML = window.HaululAgents.createFaceSVG('Synth', 18);
    }

    var kb = null;
    try {
      var raw = document.getElementById('haululKnowledge');
      if (raw) kb = JSON.parse(raw.textContent);
    } catch (e) {}

    var WISH_PROMPTS = [
      "What makes Haulul's Nutrizee & Neumedic AI apps stand out?",
      "What international & national awards has Haulul won?",
      "What is Haulul's core tech stack across web, mobile & cloud?",
      "Tell me about Haulul's experience at Telkom University & HUMIC.",
      "Why should a team hire or collaborate with Haulul?",
      "How many Google Cloud & AI certifications does Haulul hold?"
    ];
    var wishIdx = 0;
    var wishBusy = false;
    var streamTimer = null;

    function autoResize() {
      input.style.height = 'auto';
      input.style.height = Math.min(84, input.scrollHeight) + 'px';
    }
    input.addEventListener('input', autoResize);
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        if (input.value.trim()) submitPrompt(input.value.trim());
      }
    });

    function buildAnswer(query) {
      var q = query.toLowerCase();
      var data = kb || { projects: [], achievements: [], experience: [], skills: [], blogs: [], certCount: 56, cvURL: '/files/cv.pdf' };

      // 1. Direct match on a specific project title
      var matchedProj = data.projects.find(function (p) {
        return q.indexOf(p.title.toLowerCase()) !== -1;
      });
      if (matchedProj) {
        var awardLine = matchedProj.award ? ('\n\n🏆 Recognition: ' + matchedProj.award) : '';
        return {
          text: matchedProj.title + ' (' + matchedProj.year + ') — ' + matchedProj.desc + '\n\nBuilt with: ' + (matchedProj.tags || []).join(', ') + '.' + awardLine,
          actions: [
            { label: 'View all projects', href: '/projects/', icon: 'fa-solid fa-layer-group' },
            { label: 'See awards', href: '/about/#achievements', icon: 'fa-solid fa-trophy' }
          ]
        };
      }

      // 2. Awards / hackathons / prestasi
      if (/award|win|hack|prestasi|juara|ieee|elevaite|lidm|trophy|medal/.test(q)) {
        var topAch = data.achievements.slice(0, 4).map(function (a) {
          return '• ' + a.placement + ' — ' + a.competition + ' (' + a.date + ')';
        }).join('\n');
        return {
          text: 'Haulul has earned ' + data.achievements.length + ' national & international honors across AI, healthtech, IoT & UX:\n\n' + topAch,
          actions: [
            { label: 'All ' + data.achievements.length + ' Achievements', href: '/about/#achievements', icon: 'fa-solid fa-trophy' },
            { label: 'Awarded Projects', href: '/projects/', icon: 'fa-solid fa-layer-group' }
          ]
        };
      }

      // 3. Certifications / cloud / gcp / aws / credly
      if (/cert|badge|credly|gcp|google cloud|aws|azure|sertif/.test(q)) {
        return {
          text: 'Haulul holds ' + data.certCount + '+ verified Credly badges (auto-synced daily!) covering Google AI Professional Certificate, Google Cloud architecture, Kubernetes, Terraform, BigQuery, Vertex/Gemini AI, and AWS Cloud 101.',
          actions: [
            { label: 'Browse ' + data.certCount + '+ Badges', href: '/about/#certifications', icon: 'fa-solid fa-certificate' },
            { label: 'Download CV', href: data.cvURL, external: true, icon: 'fa-solid fa-file-arrow-down' }
          ]
        };
      }

      // 4. Tech stack / languages / tools
      if (/stack|tech|skill|lang|tool|angular|flutter|react|next|go|golang|typescript|js|docker|figma/.test(q)) {
        return {
          text: 'Haulul works full-spectrum across Frontend, Backend, Mobile & Cloud:\n\n• Languages: TypeScript, JavaScript, Dart, Go, SQL\n• Frameworks: Angular, React, Next.js, Flutter, Node.js, Laravel\n• Infra & AI: Google Cloud, AWS, Azure OpenAI, Docker, PostgreSQL, Figma',
          actions: [
            { label: 'Open Interactive Toolkit', href: '/about/', icon: 'fa-solid fa-folder-open' },
            { label: 'See Shipped Apps', href: '/projects/', icon: 'fa-solid fa-layer-group' }
          ]
        };
      }

      // 5. Projects / AI apps / Nutrizee / Neumedic / BeSafety
      if (/project|proyek|build|app|ai|nutrizee|neumedic|besafety|serenity|portfolio/.test(q)) {
        return {
          text: 'Haulul has shipped ' + data.projects.length + '+ web, mobile & AI products. Standouts include:\n\n• Nutrizee (2025) — Flutter + Azure OpenAI computer-vision family nutrition scanner (2nd Place Microsoft elevAIte)\n• BeSafety (2024) — EEG brainwave drowsiness detector for public transit (IEEE YESIST12 Runner-Up, Tunisia)\n• Neumedic (2024) — Gemini AI mental health companion for medical frontliners (Top 95 Google Cloud AI)',
          actions: [
            { label: 'Explore all ' + data.projects.length + ' Projects', href: '/projects/', icon: 'fa-solid fa-layer-group' },
            { label: 'About & Awards', href: '/about/', icon: 'fa-solid fa-user' }
          ]
        };
      }

      // 6. Experience / GPA / Telkom / HUMIC / Hire / Contact
      if (/exp|work|pengalaman|kerja|gpa|ipk|telkom|humic|puti|hire|contact|kontak|collab|why|kenapa/.test(q)) {
        var expLines = data.experience.slice(0, 3).map(function (e) {
          return '• ' + e.role + ' @ ' + e.company + ' (' + e.period + ')';
        }).join('\n');
        return {
          text: 'Haulul is a Software Engineer based in Indonesia (B.Sc. Software Engineering @ Telkom University, GPA 3.96/4.00) who bridges product craft and resilient engineering:\n\n' + expLines + '\n\nOpen for SWE, Fullstack, Mobile & AI Engineering roles!',
          actions: [
            { label: 'Full Experience & Education', href: '/about/#experience', icon: 'fa-solid fa-briefcase' },
            { label: 'Download CV', href: data.cvURL, external: true, icon: 'fa-solid fa-file-arrow-down' },
            { label: 'LinkedIn', href: 'https://linkedin.com/in/haululazkiyaa', external: true, icon: 'fa-brands fa-linkedin-in' }
          ]
        };
      }

      // 7. Blog / writing / articles
      if (/blog|write|article|tulisan|kafka|postgres|terraform|microservice/.test(q)) {
        var postLines = data.blogs.slice(0, 3).map(function (b) {
          return '• ' + b.title + ' (' + b.category + ')';
        }).join('\n');
        return {
          text: 'Haulul writes hands-on engineering notes on backend systems, databases & DevOps:\n\n' + postLines,
          actions: [
            { label: 'Read Engineering Notes', href: '/blog/', icon: 'fa-solid fa-newspaper' }
          ]
        };
      }

      // Default warm overview
      return {
        text: 'Muhammad Haulul Azkiyaa is a Software Engineer based in Indonesia (Telkom University, GPA 3.96) shipping web, mobile & AI products.\n\nHighlights: ' + data.projects.length + '+ shipped projects, ' + data.achievements.length + ' competition awards (including IEEE & Microsoft elevAIte), and ' + data.certCount + '+ Google Cloud & AI certifications.',
        actions: [
          { label: 'Explore Projects', href: '/projects/', icon: 'fa-solid fa-layer-group' },
          { label: 'About Haulul', href: '/about/', icon: 'fa-solid fa-user' },
          { label: 'Download CV', href: data.cvURL, external: true, icon: 'fa-solid fa-file-arrow-down' }
        ]
      };
    }

    function submitPrompt(text) {
      clearInterval(streamTimer);
      var ans = buildAnswer(text);
      replyCard.hidden = false;
      replyBody.textContent = '';
      replyActions.innerHTML = '';

      if (window.gsap) {
        gsap.fromTo(replyCard, { opacity: 0, y: 12, scale: 0.96 }, { opacity: 1, y: 0, scale: 1, duration: 0.28, ease: 'back.out(1.5)' });
      }

      var words = ans.text.split(' ');
      var idx = 0;
      streamTimer = setInterval(function () {
        idx += 2;
        replyBody.textContent = words.slice(0, idx).join(' ');
        replyBody.scrollTop = replyBody.scrollHeight;
        if (idx >= words.length) {
          clearInterval(streamTimer);
          replyBody.textContent = ans.text;
          (ans.actions || []).forEach(function (act) {
            var a = document.createElement('a');
            a.className = 'ai-action-chip';
            a.href = act.href;
            if (act.external) {
              a.target = '_blank';
              a.rel = 'noopener';
              a.setAttribute('data-no-canvas', '');
            }
            a.innerHTML = '<i class="' + act.icon + '"></i> ' + escapeHTML(act.label);
            replyActions.appendChild(a);
          });
        }
      }, 28);

      input.value = '';
      autoResize();
    }

    function runMagicWish() {
      if (wishBusy) return;
      wishBusy = true;
      wishBtn.classList.add('is-wishing');

      var promptText = WISH_PROMPTS[wishIdx % WISH_PROMPTS.length];
      wishIdx++;
      input.value = '';
      autoResize();

      if (!window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) {
        input.value = promptText;
        autoResize();
        wishBtn.classList.remove('is-wishing');
        wishBusy = false;
        submitPrompt(promptText);
        return;
      }

      // Spawn AI Agent cursor (Synth) to fly to the textarea, type the question, and click Send!
      var layer = document.createElement('div');
      layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:265;overflow:hidden;';
      document.body.appendChild(layer);

      var agent = window.HaululAgents.createCursor('Synth');
      layer.appendChild(agent.el);

      var inRect = input.getBoundingClientRect();
      var sendRect = sendBtn.getBoundingClientRect();
      var startX = Math.min(window.innerWidth - 60, inRect.right + 120);
      var startY = inRect.top - 90;

      gsap.set(agent.el, { x: startX, y: startY, opacity: 0, scale: 0.7 });

      var typeObj = { n: 0 };
      var tl = gsap.timeline({
        onComplete: function () {
          layer.remove();
          wishBtn.classList.remove('is-wishing');
          wishBusy = false;
        }
      });

      tl.to(agent.el, { opacity: 1, scale: 1, duration: 0.2, ease: 'back.out(2)' }, 0);
      tl.to(agent.el, { x: inRect.left + 44, y: inRect.top + inRect.height * 0.55, duration: 0.42, ease: 'power3.out' }, 0.04);
      tl.to(agent.el, { scale: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 0.46);
      tl.call(function () {
        input.focus({ preventScroll: true });
        agent.say('Let me ask this for you ✨', 1.15);
      }, null, 0.48);

      // Type prompt smoothly into the textarea
      tl.to(typeObj, {
        n: promptText.length,
        duration: Math.max(0.85, promptText.length * 0.022),
        ease: 'none',
        onUpdate: function () {
          input.value = promptText.slice(0, Math.round(typeObj.n));
          autoResize();
        }
      }, 0.56);

      // Glide to Send button, click it, and launch answer
      var sendAt = 0.56 + Math.max(0.85, promptText.length * 0.022) + 0.14;
      tl.to(agent.el, { x: sendRect.left + sendRect.width * 0.5, y: sendRect.top + sendRect.height * 0.5, duration: 0.32, ease: 'power2.inOut' }, sendAt);
      tl.to(agent.el, { scale: 0.8, duration: 0.05, yoyo: true, repeat: 1 }, sendAt + 0.34);
      tl.call(function () { submitPrompt(promptText); }, null, sendAt + 0.38);
      tl.to(agent.el, { x: '+=110', y: '-=70', opacity: 0, duration: 0.32, ease: 'power2.in' }, sendAt + 0.46);
    }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var val = input.value.trim();
      if (!val) {
        runMagicWish();
        return;
      }
      submitPrompt(val);
    });

    if (wishBtn) wishBtn.addEventListener('click', runMagicWish);

    if (recs) {
      recs.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-prompt]');
        if (!btn) return;
        submitPrompt(btn.getAttribute('data-prompt'));
      });
    }

    if (replyClose) {
      replyClose.addEventListener('click', function () {
        clearInterval(streamTimer);
        replyCard.hidden = true;
      });
    }

    // Scroll-reactive collapse/expand on Home: scroll down -> menu only, scroll up -> show textarea
    var dockEl = document.getElementById('dock');
    var lastY = window.scrollY;
    window.addEventListener('scroll', function () {
      if (!dockEl || currentPageNs !== 'home') return;
      var y = window.scrollY;
      var delta = y - lastY;
      var busy = wishBusy || document.activeElement === input || !replyCard.hidden;

      if (busy || y <= 56) {
        dockEl.classList.remove('is-compact');
        lastY = y;
        return;
      }

      if (delta > 14 && y > 90) {
        dockEl.classList.add('is-compact');
        lastY = y;
      } else if (delta < -14) {
        dockEl.classList.remove('is-compact');
        lastY = y;
      }
    }, { passive: true });
  }

  /* ---------- Bootstrap ---------- */
  document.addEventListener('DOMContentLoaded', async function () {
    if (window.gsap && window.Flip) gsap.registerPlugin(Flip);

    window.HaululAgents.hydratePresence();
    window.HaululAgents.bindEyeGaze();
    initThemeToggle();
    initCanvasMapMenu();
    initCommentSystem();
    initDevInspector();
    initCommandPalette();
    initHomePromptDock();

    var initialMain = document.querySelector('[data-canvas-page]');
    var initialNs = (initialMain && initialMain.dataset.ns) || 'home';
    var initialTitle = (initialMain && initialMain.dataset.title) || 'Home';

    syncNav(initialNs, initialTitle, false);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () { syncNav(initialNs, initialTitle, false); });
    }
    window.addEventListener('resize', function () {
      var m = document.querySelector('[data-canvas-page]');
      if (m) syncNav(m.dataset.ns, m.dataset.title, false);
    });

    window.HaululCanvas.init({
      onNavSwitch: function (ns, title, anim) { syncNav(ns, title, anim); },
      onAfterEnter: function (mainEl, hash) { hydratePage(mainEl, hash); }
    });

    if (document.documentElement.classList.contains('is-booting') && initialMain) {
      await window.HaululCanvas.runBootLoader(initialMain);
    } else {
      document.documentElement.classList.remove('is-booting');
    }

    if (initialMain) hydratePage(initialMain, location.hash);
  });
})();
