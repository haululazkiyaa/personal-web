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
  var hudMarqueeTimer = null;
  var hudMarqueeEndHandler = null;

  function syncHudTitleMarquee() {
    clearTimeout(hudMarqueeTimer);
    var clip = document.getElementById('hudPageClip');
    var page = document.getElementById('hudPageName');
    if (!clip || !page) return;
    if (hudMarqueeEndHandler) {
      page.removeEventListener('animationend', hudMarqueeEndHandler);
      hudMarqueeEndHandler = null;
    }
    clip.classList.remove('is-marquee');
    page.style.removeProperty('--hud-shift');
    page.style.removeProperty('--hud-dur');

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    var scheduleNextCycle = function () {
      clearTimeout(hudMarqueeTimer);
      hudMarqueeTimer = setTimeout(function () {
        var overflow = page.scrollWidth - clip.clientWidth;
        if (overflow <= 2) return;
        var shift = -(overflow + 8);
        var dur = Math.max(4.8, Math.min(11.5, 2.8 + overflow / 30));
        page.style.setProperty('--hud-shift', shift + 'px');
        page.style.setProperty('--hud-dur', dur.toFixed(2) + 's');
        void page.offsetWidth;
        clip.classList.add('is-marquee');
      }, 2400);
    };

    hudMarqueeEndHandler = function (e) {
      if (e.animationName !== 'hudTitleMarquee') return;
      // Return to crisp ellipsis wrap, hold for 2.4s, then marquee again
      clip.classList.remove('is-marquee');
      scheduleNextCycle();
    };
    page.addEventListener('animationend', hudMarqueeEndHandler);

    requestAnimationFrame(function () {
      if (page.scrollWidth - clip.clientWidth > 2) {
        scheduleNextCycle();
      }
    });
  }

  /* ---------- Dock Pill Ink & HUD Sync ---------- */
  function syncNav(ns, title, animate) {
    currentPageNs = ns || 'home';
    var activeNav = ns === 'article' ? 'blog' : ns;
    var nav = document.getElementById('siteNav');
    var ink = document.getElementById('pillInk');
    var hudPage = document.getElementById('hudPageName');
    if (hudPage && title) hudPage.textContent = title;
    syncHudTitleMarquee();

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
        } else if (act.dataset.action === 'run-chaos') {
          startChaosMode();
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
    if (active && devMode) setDevMode(false);
    var btnC = document.getElementById('toolComment');
    var btnV = document.getElementById('toolSelect');
    if (btnC) btnC.setAttribute('aria-pressed', String(active));
    if (btnV) btnV.setAttribute('aria-pressed', String(!active && !devMode));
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
    var btnV = document.getElementById('toolSelect');
    if (btn) btn.setAttribute('aria-pressed', String(active));
    var box = document.getElementById('devBox');
    if (!active && box) box.style.display = 'none';
    if (active) {
      setCommentMode(false);
      if (btnV) btnV.setAttribute('aria-pressed', 'false');
      showToast('Dev Mode ON — hover any component to inspect specs (I or ESC to exit)');
    } else if (btnV) {
      btnV.setAttribute('aria-pressed', String(!commentMode));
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
      var el = target.closest('[data-dev-name], article, section, button, a.glossy, .exp-org, .ach-row, .pub-card, .stack-tile, .bento-card, .folio-frame, .folio-index__item, .cert-summary-badge, .article-banner, .article-share, .big-footer, .hire-pill');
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

  /* ---------- Command Palette & Search (Cmd+K / /) ---------- */
  var fuseInstance = null;
  var searchData = [];
  var searchLoaded = false;
  var searchLoading = false;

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
    var selectedIdx = 0;
    var renderedItems = [];

    var STATIC_ACTIONS = [
      { cat: 'frames', sq: 'squircle--amber',  icon: 'fa-solid fa-house',              title: 'Home',                 sub: 'Profile hero, AI prompt dock & interactive 3D tech stack.',               kbd: '0, 0',  run: function () { window.HaululCanvas.navigateTo('/'); } },
      { cat: 'frames', sq: 'squircle--blue',   icon: 'fa-solid fa-user',               title: 'About & Experience',   sub: 'Work history, education & publications, 61+ badges & 16 awards.',        kbd: '1, 0',  run: function () { window.HaululCanvas.navigateTo('/about/'); } },
      { cat: 'frames', sq: 'squircle--purple', icon: 'fa-solid fa-layer-group',        title: 'Portfolio Showcase',   sub: '17 interactive projects with demos, roles & tech stacks.',                kbd: '2, 0',  run: function () { window.HaululCanvas.navigateTo('/projects/'); } },
      { cat: 'frames', sq: 'squircle--green',  icon: 'fa-solid fa-newspaper',          title: 'Blog & Articles',      sub: 'Technical writing synced from Web, AWS Builder Center & Medium.',        kbd: '3, 0',  run: function () { window.HaululCanvas.navigateTo('/blog/'); } },
      { cat: 'frames', sq: 'squircle--blue',   icon: 'fa-solid fa-briefcase',          title: 'Jump to Experience',   sub: 'Telkom University, HUMIC, MCHub Indonesia & organizations.',             kbd: 'About', run: function () { window.HaululCanvas.navigateTo('/about/#experience'); } },
      { cat: 'frames', sq: 'squircle--purple', icon: 'fa-solid fa-graduation-cap',     title: 'Education & Papers',   sub: 'B.Sc. Software Engineering (3.96 GPA) & journal publications.',          kbd: 'About', run: function () { window.HaululCanvas.navigateTo('/about/#education'); } },
      { cat: 'frames', sq: 'squircle--amber',  icon: 'fa-solid fa-award',              title: 'Skills & 61+ Badges',  sub: 'Interactive tech stack + 2x AWS & GitHub verified Credly badges.',       kbd: 'About', run: function () { window.HaululCanvas.navigateTo('/about/#certifications'); } },
      { cat: 'frames', sq: 'squircle--orange', icon: 'fa-solid fa-trophy',             title: 'Achievements (16)',    sub: 'IEEE YESIST12, Microsoft elevAIte, LIDM & national hackathons.',         kbd: 'About', run: function () { window.HaululCanvas.navigateTo('/about/#achievements'); } },
      { cat: 'agents', sq: 'squircle--green',  icon: 'fa-solid fa-sliders',            title: 'Switch Theme',         sub: 'Ask Chroma to toggle Light / Dark Figma tokens live.',                   kbd: 'D',     run: function () { switchThemeWithVariablesPanel(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'); } },
      { cat: 'agents', sq: 'squircle--blue',   icon: 'fa-solid fa-code',               title: 'Dev Mode Inspector',   sub: 'Inspect live component names & W × H specs on hover.',                   kbd: 'I',     run: function () { toggleDevMode(); } },
      { cat: 'agents', sq: 'squircle--purple', icon: 'fa-solid fa-comment-dots',       title: 'Pin Figma Comment',    sub: 'Drop a sticky comment pin anywhere on the canvas.',                      kbd: 'C',     run: function () { setCommentMode(true); } },
      { cat: 'agents', sq: 'squircle--orange', icon: 'fa-solid fa-bolt',               title: 'Unsupervised Agents',  sub: 'Let Pixel, Forge, Chroma & Probe roam and nudge the layout.',            kbd: 'Chaos', run: function () { startChaosMode(); } },
      { cat: 'agents', sq: 'squircle--amber',  icon: 'fa-solid fa-rotate-left',        title: 'Replay Intro Canvas',  sub: 'Rewatch Pixel, Forge & Synth assemble the Home canvas.',                 kbd: 'Boot',  run: function () { try { sessionStorage.removeItem('haulul.boot.v1'); } catch (e) {} location.href = '/'; } },
      { cat: 'agents', sq: 'squircle--green',  icon: 'fa-solid fa-envelope',           title: 'Hire / Email Haulul',  sub: 'Open to work — send an email directly to Haulul.',                       kbd: 'Mail',  run: function () { location.href = 'mailto:hi@haululazkiyaa.id?subject=Let%27s%20Work%20Together'; } },
      { cat: 'agents', sq: 'squircle--blue',   icon: 'fa-solid fa-file-arrow-down',    title: 'Download Resume / CV', sub: 'Open latest PDF resume in a new tab.',                                   kbd: 'PDF',   run: function () { window.open('/files/cv.pdf', '_blank', 'noopener'); } }
    ];

    function buildFuseIfReady() {
      if (window.Fuse && searchData.length && !fuseInstance) {
        fuseInstance = new Fuse(searchData, {
          keys: [
            { name: 'title', weight: 0.48 },
            { name: 'tags', weight: 0.24 },
            { name: 'meta', weight: 0.14 },
            { name: 'summary', weight: 0.14 }
          ],
          threshold: 0.38,
          ignoreLocation: true
        });
      }
    }

    function loadSearchIndex() {
      buildFuseIfReady();
      if (searchLoaded || searchLoading) return;
      searchLoading = true;
      fetch('/index.json')
        .then(function (r) {
          if (!r.ok) throw new Error('HTTP ' + r.status);
          return r.json();
        })
        .then(function (data) {
          searchData = Array.isArray(data) ? data : [];
          searchLoaded = true;
          searchLoading = false;
          buildFuseIfReady();
          if (!modal.hidden) renderList(input.value);
        })
        .catch(function () {
          searchLoading = false;
        });
    }

    function searchWork(q) {
      if (!searchData.length) return [];
      if (!q) return searchData.slice(0, 12);
      buildFuseIfReady();
      if (fuseInstance) {
        return fuseInstance.search(q).slice(0, 10).map(function (h) { return h.item; });
      }
      // Reliable zero-dependency fallback scorer if Fuse CDN is slow/offline
      var tokens = q.split(/\s+/).filter(Boolean);
      return searchData
        .map(function (item) {
          var hay = [
            item.title || '',
            item.meta || '',
            item.summary || '',
            item.source || '',
            Array.isArray(item.tags) ? item.tags.join(' ') : ''
          ].join(' ').toLowerCase();
          var score = 0;
          for (var i = 0; i < tokens.length; i++) {
            var tk = tokens[i];
            if (hay.indexOf(tk) === -1) return null;
            if ((item.title || '').toLowerCase().indexOf(tk) !== -1) score += 3;
            else score += 1;
          }
          return { item: item, score: score };
        })
        .filter(Boolean)
        .sort(function (a, b) { return b.score - a.score; })
        .slice(0, 10)
        .map(function (x) { return x.item; });
    }

    function setCat(cat) {
      activeCat = cat;
      selectedIdx = 0;
      pillBtns.forEach(function (b) {
        b.classList.toggle('is-inactive', b.dataset.cmdCat !== cat);
      });
      renderList(input.value);
    }

    function updateSelectedVisual() {
      var btns = list.querySelectorAll('.cmd-item');
      btns.forEach(function (b, idx) {
        var on = idx === selectedIdx;
        b.classList.toggle('is-selected', on);
        if (on) b.scrollIntoView({ block: 'nearest' });
      });
    }

    function renderItem(opts, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'cmd-item' + (idx === selectedIdx ? ' is-selected' : '');
      b.innerHTML =
        '<span class="cmd-item__left">' +
          '<span class="squircle ' + opts.sq + '" aria-hidden="true"><i class="' + opts.icon + '"></i></span>' +
          '<span class="cmd-item__text">' +
            '<strong>' + escapeHTML(opts.title) + '</strong>' +
            '<span class="cmd-item__sub">' + escapeHTML(opts.sub || '') + '</span>' +
          '</span>' +
        '</span>' +
        '<kbd>' + escapeHTML(opts.kbd || '') + '</kbd>';
      b.addEventListener('mouseenter', function () {
        selectedIdx = idx;
        updateSelectedVisual();
      });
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
          if (!q || (a.title + ' ' + a.sub + ' ' + a.kbd).toLowerCase().indexOf(q) !== -1) {
            items.push(a);
          }
        });
      }

      if (activeCat === 'work' || q) {
        var hits = searchWork(q);
        hits.forEach(function (p) {
          var isExt = !!p.external || /^https?:\/\//.test(p.url || '');
          var sq = p.type === 'blog' ? 'squircle--green' : p.type === 'achievement' ? 'squircle--orange' : 'squircle--purple';
          var icon = p.type === 'blog'
            ? (isExt ? 'fa-solid fa-arrow-up-right-from-square' : 'fa-solid fa-file-lines')
            : p.type === 'achievement'
              ? 'fa-solid fa-trophy'
              : 'fa-solid fa-cube';
          var kbd = p.source || (p.type === 'blog' ? 'Blog' : p.type === 'achievement' ? 'Award' : 'Project');
          items.push({
            sq: sq,
            icon: icon,
            title: p.title,
            sub: (p.meta ? p.meta + ' — ' : '') + (p.summary || ''),
            kbd: kbd,
            run: function () {
              if (isExt) window.open(p.url, '_blank', 'noopener');
              else window.HaululCanvas.navigateTo(p.url);
            }
          });
        });
      }

      if (countAllEl) countAllEl.textContent = String(items.length);
      if (trayTitle) {
        trayTitle.textContent = q
          ? 'Results (' + items.length + ')'
          : activeCat === 'frames' ? 'Canvas Frames & Sections'
          : activeCat === 'agents' ? 'AI Agents & Quick Actions'
          : activeCat === 'work' ? 'Projects, Articles & Awards'
          : 'Explore & Quick Flows';
      }

      var maxShow = (q || activeCat !== 'all') ? 12 : 6;
      renderedItems = items.slice(0, maxShow);
      if (selectedIdx >= renderedItems.length) selectedIdx = 0;

      if (!renderedItems.length) {
        var emptyEl = document.createElement('div');
        emptyEl.style.cssText = 'padding:28px 16px;text-align:center;color:var(--text-3);font-size:0.84rem;';
        emptyEl.textContent = searchLoading ? 'Loading search index…' : 'No matching flows, projects, or articles.';
        list.appendChild(emptyEl);
        return;
      }

      renderedItems.forEach(function (item, idx) {
        list.appendChild(renderItem(item, idx));
      });
    }

    function openCmd() {
      modal.hidden = false;
      input.value = '';
      activeCat = 'all';
      selectedIdx = 0;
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

    // Warm search index quietly in background so first search is instant
    setTimeout(loadSearchIndex, 900);

    if (trigger) trigger.addEventListener('click', openCmd);
    var hudShortcut = document.getElementById('hudShortcutBtn');
    if (hudShortcut) hudShortcut.addEventListener('click', openCmd);
    if (closeBtn) closeBtn.addEventListener('click', closeCmd);
    if (clearBtn) clearBtn.addEventListener('click', function () { input.value = ''; setCat('all'); input.focus(); });
    pillBtns.forEach(function (b) {
      b.addEventListener('click', function () { setCat(b.dataset.cmdCat); });
    });
    modal.addEventListener('click', function (e) { if (e.target === modal) closeCmd(); });
    input.addEventListener('input', function () {
      selectedIdx = 0;
      if (!searchLoaded) loadSearchIndex();
      renderList(input.value);
    });
    input.addEventListener('keydown', function (e) {
      if (!renderedItems.length) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        selectedIdx = (selectedIdx + 1) % renderedItems.length;
        updateSelectedVisual();
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        selectedIdx = (selectedIdx - 1 + renderedItems.length) % renderedItems.length;
        updateSelectedVisual();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        var chosen = renderedItems[selectedIdx];
        if (chosen) { closeCmd(); chosen.run(); }
      }
    });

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

    var rawTargets = Array.from(document.querySelectorAll(
      '.bento-card, .folio-frame.is-active, .folio-index__item, .exp-org:not(.exp-org--hidden), .ach-row:not(.ach-item--hidden), .stack-tile, .pub-card, .cert-summary-badge, .float-node, .hero-card, .article-banner, .glossy, .hire-pill'
    ));
    var visibleTargets = rawTargets.filter(function (el) {
      var r = el.getBoundingClientRect();
      return r.width > 12 && r.height > 12 && r.bottom > 20 && r.top < window.innerHeight - 20;
    });
    var targets = (visibleTargets.length ? visibleTargets : rawTargets).slice(0, 12);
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

  /* ---------- About Page: Deliberate Overscroll Down at Bottom -> Animated Canvas to Portfolio ---------- */
  function initAboutScrollToPortfolio(container) {
    if (!container || container.dataset.ns !== 'about') return function () {};

    var triggered = false;
    var accum = 0;
    var lastWheelAt = 0;
    var touchStartY = null;

    function isAtBottom() {
      var doc = document.documentElement;
      return window.scrollY + window.innerHeight >= doc.scrollHeight - 4;
    }

    var atBottomSince = isAtBottom() ? performance.now() : 0;

    function isIgnoredTarget(el) {
      return !!(el && el.closest && el.closest('#dockStack, #cmdModal, .lightbox, .cm-popover, .cm-composer, #canvasMap'));
    }

    function onScroll() {
      if (isAtBottom()) {
        if (!atBottomSince) atBottomSince = performance.now();
      } else {
        atBottomSince = 0;
        accum = 0;
      }
    }

    function goPortfolio() {
      if (triggered) return;
      if (document.documentElement.classList.contains('is-frozen')) return;
      var cmdModal = document.getElementById('cmdModal');
      if (cmdModal && !cmdModal.hidden) return;
      if (document.querySelector('.lightbox')) return;
      triggered = true;

      if (window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.to(container, {
          y: -18,
          duration: 0.18,
          ease: 'power2.out',
          onComplete: function () {
            gsap.set(container, { clearProps: 'transform' });
            window.HaululCanvas.navigateTo('/projects/');
          }
        });
      } else {
        window.HaululCanvas.navigateTo('/projects/');
      }
    }

    function onWheel(e) {
      if (triggered || isIgnoredTarget(e.target)) return;
      if (!isAtBottom() || e.deltaY <= 0) {
        accum = 0;
        return;
      }
      var now = performance.now();
      // Ignore momentum tail right after arriving at the bottom
      if (!atBottomSince) {
        atBottomSince = now;
        return;
      }
      if (now - atBottomSince < 400) return;
      if (now - lastWheelAt > 360) accum = 0;
      lastWheelAt = now;
      accum += e.deltaY;
      if (accum >= 85) goPortfolio();
    }

    function onTouchStart(e) {
      if (triggered || e.touches.length !== 1 || !isAtBottom() || isIgnoredTarget(e.target)) {
        touchStartY = null;
        return;
      }
      var now = performance.now();
      if (!atBottomSince || now - atBottomSince < 260) {
        touchStartY = null;
        return;
      }
      touchStartY = e.touches[0].clientY;
    }

    function onTouchMove(e) {
      if (triggered || touchStartY === null || e.touches.length !== 1 || !isAtBottom()) return;
      var dy = touchStartY - e.touches[0].clientY;
      if (dy > 68) {
        touchStartY = null;
        goPortfolio();
      }
    }

    function onKeyDown(e) {
      if (triggered || isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if ((e.key === 'ArrowDown' || e.key === 'PageDown') && isAtBottom()) {
        var now = performance.now();
        if (atBottomSince && now - atBottomSince >= 300) {
          e.preventDefault();
          goPortfolio();
        }
      }
    }

    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('wheel', onWheel, { passive: true });
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('keydown', onKeyDown);

    return function () {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('wheel', onWheel);
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('keydown', onKeyDown);
    };
  }

  /* ---------- About Page: Sticky Left Section Navigation ---------- */
  function initAboutSideNav(container) {
    if (!container || container.dataset.ns !== 'about') return function () {};

    var nav = container.querySelector('#aboutSideNav');
    var flow = container.querySelector('.about-flow');
    var expSection = container.querySelector('#experience') || flow;
    if (!nav || !flow) return function () {};
    var links = Array.from(nav.querySelectorAll('[data-about-section]'));

    var setActive = function (id) {
      links.forEach(function (link) {
        link.classList.toggle('is-active', link.dataset.aboutSection === id);
      });
    };

    var updateActive = function () {
      if (matchMedia('(max-width: 860px)').matches) {
        nav.classList.remove('is-visible');
        return;
      }

      // Show side nav only once scrolled into the Experience area (hero clear of centered nav)
      var expRect = expSection.getBoundingClientRect();
      var flowRect = flow.getBoundingClientRect();
      var showNav = expRect.top <= window.innerHeight * 0.32 && flowRect.bottom > window.innerHeight * 0.25;
      nav.classList.toggle('is-visible', showNav);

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
    window.addEventListener('resize', onScroll, { passive: true });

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
      window.removeEventListener('resize', onScroll);
      linkCleanups.forEach(function (cleanup) { cleanup(); });
    };
  }

  /* ---------- Blog Page: Deliberate Overscroll Up at Top -> Animated Canvas Back to Portfolio ---------- */
  function initBlogScrollBackPortfolio(container) {
    if (!container || container.dataset.ns !== 'blog') return function () {};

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

    function returnPortfolio() {
      if (triggered) return;
      if (document.documentElement.classList.contains('is-frozen')) return;
      var cmdModal = document.getElementById('cmdModal');
      if (cmdModal && !cmdModal.hidden) return;
      triggered = true;

      if (window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        gsap.to(container, {
          y: 18,
          duration: 0.18,
          ease: 'power2.out',
          onComplete: function () {
            gsap.set(container, { clearProps: 'transform' });
            window.HaululCanvas.navigateTo('/projects/#last');
          }
        });
      } else {
        window.HaululCanvas.navigateTo('/projects/#last');
      }
    }

    function onWheel(e) {
      if (triggered || isIgnoredTarget(e.target)) return;
      if (window.scrollY > 2 || e.deltaY >= 0) {
        accum = 0;
        return;
      }
      var now = performance.now();
      if (!atTopSince || now - atTopSince < 450) return;
      if (now - lastWheelAt > 360) accum = 0;
      lastWheelAt = now;
      accum += Math.abs(e.deltaY);
      if (accum >= 85) returnPortfolio();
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
        returnPortfolio();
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

  /* ---------- Subtle Agent Cameo Choreography across Redesigned Pages ---------- */
  var seenCameos = new Set();

  function playAgentCameo(agentName, anchorEl, message, key) {
    if (!window.gsap || !window.HaululAgents || !anchorEl) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || window.innerWidth < 768) return;
    if (key && seenCameos.has(key)) return;
    if (key) seenCameos.add(key);

    var r = anchorEl.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;

    var layer = document.createElement('div');
    layer.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:215;overflow:hidden;';
    document.body.appendChild(layer);

    var cursor = window.HaululAgents.createCursor(agentName);
    layer.appendChild(cursor.el);

    var tx = Math.max(40, Math.min(window.innerWidth - 180, r.left + Math.min(r.width * 0.72, 240)));
    var ty = Math.max(76, Math.min(window.innerHeight - 110, r.top + Math.min(r.height * 0.25, 90)));
    var sx = tx + 130;
    var sy = Math.max(48, ty - 80);

    gsap.set(cursor.el, { x: sx, y: sy, opacity: 0, scale: 0.75 });
    var tl = gsap.timeline({
      onComplete: function () { layer.remove(); }
    });
    tl.to(cursor.el, { opacity: 1, scale: 1, x: tx, y: ty, duration: 0.45, ease: 'power3.out' }, 0);
    tl.to(cursor.el, { scale: 0.84, duration: 0.05, yoyo: true, repeat: 1 }, 0.46);
    tl.call(function () { cursor.say(message, 1.35); }, null, 0.5);
    tl.to(cursor.el, { x: tx + 110, y: ty - 55, opacity: 0, duration: 0.38, ease: 'power2.in' }, 1.95);
  }

  function initPageAgentChoreography(container) {
    if (!container || !window.gsap || matchMedia('(prefers-reduced-motion: reduce)').matches) return function () {};
    var ns = container.dataset.ns;
    var cleanups = [];

    if (ns === 'about') {
      var toolkitSec = container.querySelector('#toolkit');
      if (toolkitSec && 'IntersectionObserver' in window) {
        var io = new IntersectionObserver(function (entries) {
          if (entries[0].isIntersecting) {
            io.disconnect();
            playAgentCameo('Chroma', toolkitSec, 'Stack & 61+ badges synced ✨', 'about-toolkit');
          }
        }, { threshold: 0.35 });
        io.observe(toolkitSec);
        cleanups.push(function () { io.disconnect(); });
      }
    } else if (ns === 'projects') {
      var deck = container.querySelector('#folioDeck');
      if (deck) {
        var t = setTimeout(function () {
          var activeFrame = deck.querySelector('.folio-frame.is-active') || deck;
          playAgentCameo('Pixel', activeFrame, 'Scroll or use ↑ ↓ to browse', 'projects-intro');
        }, 550);
        cleanups.push(function () { clearTimeout(t); });
      }
    }

    return function () {
      cleanups.forEach(function (fn) { try { fn(); } catch (e) {} });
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

    // Hero typing loop + rotating role + floating nodes + Home <-> About <-> Portfolio <-> Blog Scroll
    pageCleanups.push(initHeroTypingLoop(container));
    pageCleanups.push(initHeroRoleCycle(container));
    pageCleanups.push(initHeroNodes(container));
    pageCleanups.push(initHomeScrollToAbout(container));
    pageCleanups.push(initAboutScrollBackHome(container));
    pageCleanups.push(initAboutScrollToPortfolio(container));
    pageCleanups.push(initBlogScrollBackPortfolio(container));
    pageCleanups.push(initAboutSideNav(container));
    pageCleanups.push(initBlueprintDemo(container));
    pageCleanups.push(initWorksAutoLayoutDeal(container));
    pageCleanups.push(initPageAgentChoreography(container));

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

    // Portfolio: Centered 3-Column Vertical Reel Showcase
    var folioDeck = container.querySelector('#folioDeck');
    if (folioDeck) {
      var allFrames = Array.from(folioDeck.querySelectorAll('[data-folio-slide]'));
      var allDetails = Array.from(folioDeck.querySelectorAll('[data-folio-detail]'));
      var allIndex = Array.from(folioDeck.querySelectorAll('[data-folio-jump]'));
      var prevBtn = folioDeck.querySelector('#folioPrev');
      var nextBtn = folioDeck.querySelector('#folioNext');
      var bigNumEl = folioDeck.querySelector('#folioBigNum');

      var total = allFrames.length;
      var activePos = 0;
      var wheelLocked = false;
      var navTriggered = false;
      var edgeReachedAt = performance.now();
      var edgeAccum = 0;
      var lastEdgeWheelAt = 0;
      var touchStartX = null;
      var touchStartY = null;

      var pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

      var stopAnyVideo = function () {
        folioDeck.querySelectorAll('.folio-yt-iframe').forEach(function (iframe) {
          var box = iframe.closest('.folio-media--video');
          iframe.remove();
          if (box) box.classList.remove('is-playing');
        });
      };

      var navigateEdge = function (url, dir) {
        if (navTriggered) return;
        if (document.documentElement.classList.contains('is-frozen')) return;
        var cmdModal = document.getElementById('cmdModal');
        if (cmdModal && !cmdModal.hidden) return;
        if (document.querySelector('.lightbox')) return;
        navTriggered = true;
        stopAnyVideo();

        var go = function () {
          if (window.HaululCanvas && window.HaululCanvas.navigateTo) {
            window.HaululCanvas.navigateTo(url);
          } else {
            window.location.href = url;
          }
        };

        if (window.gsap && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          gsap.to(container, {
            y: dir > 0 ? -18 : 18,
            duration: 0.18,
            ease: 'power2.out',
            onComplete: function () {
              gsap.set(container, { clearProps: 'transform' });
              go();
            }
          });
        } else {
          go();
        }
      };

      var renderDeck = function () {
        stopAnyVideo();
        if (!total) return;
        if (activePos < 0) activePos = 0;
        if (activePos >= total) activePos = total - 1;

        var prevIdx = activePos > 0 ? activePos - 1 : -1;
        var nextIdx = activePos < total - 1 ? activePos + 1 : -1;

        allFrames.forEach(function (frame, idx) {
          frame.classList.remove('is-active', 'is-prev', 'is-next', 'is-hidden');
          if (idx === activePos) frame.classList.add('is-active');
          else if (idx === prevIdx) frame.classList.add('is-prev');
          else if (idx === nextIdx) frame.classList.add('is-next');
          else frame.classList.add('is-hidden');
        });

        allDetails.forEach(function (el, idx) {
          el.classList.toggle('is-active', idx === activePos);
        });

        var isCompact = window.innerWidth <= 1024;
        allIndex.forEach(function (btn, idx) {
          var isAct = idx === activePos;
          btn.classList.toggle('is-active', isAct);
          if (isAct && !isCompact) {
            btn.scrollIntoView({ behavior: 'smooth', block: 'center', inline: 'nearest' });
          }
        });

        if (prevBtn) {
          prevBtn.setAttribute('aria-label', activePos === 0 ? 'Back to About' : 'Previous project');
          prevBtn.title = activePos === 0 ? 'Back to About' : 'Previous project';
        }
        if (nextBtn) {
          nextBtn.setAttribute('aria-label', activePos === total - 1 ? 'Continue to Blog' : 'Next project');
          nextBtn.title = activePos === total - 1 ? 'Continue to Blog' : 'Next project';
        }

        if (bigNumEl) bigNumEl.textContent = pad2(activePos + 1);
      };

      var step = function (delta) {
        if (!total || navTriggered) return;
        if (activePos === 0 && delta < 0) {
          navigateEdge('/about/', -1);
          return;
        }
        if (activePos === total - 1 && delta > 0) {
          navigateEdge('/blog/', 1);
          return;
        }
        activePos = Math.max(0, Math.min(total - 1, activePos + delta));
        edgeAccum = 0;
        if (activePos === 0 || activePos === total - 1) {
          edgeReachedAt = performance.now();
        }
        var ds = document.getElementById('dockStack');
        if (ds) {
          if (delta > 0 && activePos > 0) ds.classList.add('is-scroll-hidden');
          else if (delta < 0 || activePos === 0) ds.classList.remove('is-scroll-hidden');
        }
        renderDeck();
      };

      if (prevBtn) prevBtn.addEventListener('click', function () { step(-1); });
      if (nextBtn) nextBtn.addEventListener('click', function () { step(1); });

      allFrames.forEach(function (frame) {
        frame.addEventListener('click', function () {
          if (frame.classList.contains('is-prev')) step(-1);
          else if (frame.classList.contains('is-next')) step(1);
        });
      });

      allIndex.forEach(function (btn) {
        btn.addEventListener('click', function () {
          var targetIdx = parseInt(btn.getAttribute('data-folio-jump') || '0', 10);
          if (isNaN(targetIdx) || targetIdx === activePos) return;
          activePos = Math.max(0, Math.min(total - 1, targetIdx));
          edgeAccum = 0;
          if (activePos === 0 || activePos === total - 1) {
            edgeReachedAt = performance.now();
          }
          renderDeck();
        });
      });

      var playVideoById = function (ytId) {
        var frame = allFrames[activePos];
        var box = frame ? frame.querySelector('.folio-media--video') : null;
        if (!ytId || !box || box.classList.contains('is-playing')) return;
        stopAnyVideo();
        var iframe = document.createElement('iframe');
        iframe.className = 'folio-yt-iframe';
        iframe.src = 'https://www.youtube.com/embed/' + encodeURIComponent(ytId) + '?autoplay=1&rel=0';
        iframe.title = (frame.dataset.title || 'Project') + ' demo video';
        iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
        iframe.allowFullscreen = true;
        box.classList.add('is-playing');
        box.appendChild(iframe);
      };

      folioDeck.querySelectorAll('[data-play-yt]').forEach(function (btn) {
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          playVideoById(btn.getAttribute('data-play-yt'));
        });
      });

      var folioGrid = folioDeck.querySelector('.folio-grid');

      var onWheel = function (e) {
        if (navTriggered) return;
        if (e.target && e.target.closest && e.target.closest('.folio-index, #cmdModal, #canvasMap, #dockStack')) return;
        // On compact viewports where the inner grid scrolls vertically, only handle horizontal wheel or edge overscroll
        if (window.innerWidth <= 1024 && folioGrid && folioGrid.scrollHeight > folioGrid.clientHeight + 4) {
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            var atGridTop = folioGrid.scrollTop <= 2;
            var atGridBottom = folioGrid.scrollTop + folioGrid.clientHeight >= folioGrid.scrollHeight - 4;
            if ((e.deltaY < 0 && !atGridTop) || (e.deltaY > 0 && !atGridBottom)) return;
          }
        }
        var delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        var atTopBoundary = activePos === 0 && delta < 0;
        var atBottomBoundary = activePos === total - 1 && delta > 0;

        if (atTopBoundary || atBottomBoundary) {
          var now = performance.now();
          // Ignore momentum tail right after reaching the first/last item
          if (now - edgeReachedAt < 480) return;
          if (now - lastEdgeWheelAt > 360) edgeAccum = 0;
          lastEdgeWheelAt = now;
          edgeAccum += Math.abs(delta);
          if (edgeAccum >= 85) {
            navigateEdge(atTopBoundary ? '/about/' : '/blog/', atTopBoundary ? -1 : 1);
          }
          return;
        }

        edgeAccum = 0;
        if (wheelLocked) return;
        if (Math.abs(delta) < 26) return;
        wheelLocked = true;
        step(delta > 0 ? 1 : -1);
        setTimeout(function () { wheelLocked = false; }, 380);
      };

      var onKeyDown = function (e) {
        if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
        var cmdModal = document.getElementById('cmdModal');
        if (cmdModal && !cmdModal.hidden) return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight' || e.key === 'PageDown') {
          e.preventDefault();
          step(1);
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          step(-1);
        }
      };

      var onTouchStart = function (e) {
        if (e.touches.length !== 1) return;
        if (e.target && e.target.closest && e.target.closest('.folio-index, #dockStack')) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      };
      var onTouchEnd = function (e) {
        if (touchStartX === null || !e.changedTouches.length || navTriggered) return;
        var dx = e.changedTouches[0].clientX - touchStartX;
        var dy = e.changedTouches[0].clientY - touchStartY;
        touchStartX = null;
        touchStartY = null;
        var isCompact = window.innerWidth <= 1024;
        var dir = 0;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
          dir = dx < 0 ? 1 : -1;
        } else if (!isCompact && Math.abs(dy) > 48 && Math.abs(dy) >= Math.abs(dx)) {
          dir = dy < 0 ? 1 : -1;
        } else if (isCompact && Math.abs(dy) > 64 && Math.abs(dy) >= Math.abs(dx)) {
          // On mobile, allow vertical swipe to switch/overscroll only when grid is already at top/bottom edge
          var atGridTop = !folioGrid || folioGrid.scrollTop <= 2;
          var atGridBottom = !folioGrid || folioGrid.scrollTop + folioGrid.clientHeight >= folioGrid.scrollHeight - 4;
          if (dy > 0 && atGridTop && activePos === 0) dir = -1;
          else if (dy < 0 && atGridBottom && activePos === total - 1) dir = 1;
        }
        if (!dir) return;
        if ((activePos === 0 && dir < 0) || (activePos === total - 1 && dir > 0)) {
          if (performance.now() - edgeReachedAt < 300) return;
        }
        step(dir);
      };

      var jumpToHash = function (rawHash) {
        if (!rawHash || !total) return false;
        var clean = String(rawHash).replace(/^#/, '').toLowerCase();
        if (!clean) return false;
        if (clean === 'last') {
          activePos = total - 1;
          edgeReachedAt = performance.now();
          edgeAccum = 0;
          renderDeck();
          return true;
        }
        var foundIdx = allFrames.findIndex(function (fr) {
          return (fr.dataset.slug || '').toLowerCase() === clean;
        });
        if (foundIdx !== -1) {
          activePos = foundIdx;
          edgeReachedAt = performance.now();
          edgeAccum = 0;
          renderDeck();
          return true;
        }
        return false;
      };

      var onHashJump = function (ev) {
        var h = (ev && ev.detail && ev.detail.hash) || location.hash;
        jumpToHash(h);
      };

      window.addEventListener('wheel', onWheel, { passive: true });
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('haulul:hashjump', onHashJump);
      window.addEventListener('hashchange', onHashJump);
      folioDeck.addEventListener('touchstart', onTouchStart, { passive: true });
      folioDeck.addEventListener('touchend', onTouchEnd, { passive: true });

      if (!jumpToHash(hash || location.hash)) {
        renderDeck();
      }

      pageCleanups.push(function () {
        stopAnyVideo();
        window.removeEventListener('wheel', onWheel);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('haulul:hashjump', onHashJump);
        window.removeEventListener('hashchange', onHashJump);
        folioDeck.removeEventListener('touchstart', onTouchStart);
        folioDeck.removeEventListener('touchend', onTouchEnd);
      });
    }

    // Projects page filtering (legacy fallback)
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

    // Article Share: Copy link button with confirmation toast
    container.querySelectorAll('[data-share-copy]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var url = window.location.href || btn.getAttribute('data-share-copy') || '';
        var finish = function () {
          btn.classList.add('is-copied');
          btn.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>';
          showToast('Article link copied!');
          setTimeout(function () {
            btn.classList.remove('is-copied');
            btn.innerHTML = '<i class="fa-solid fa-link" aria-hidden="true"></i>';
          }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(finish).catch(finish);
        } else {
          var ta = document.createElement('textarea');
          ta.value = url;
          ta.style.cssText = 'position:fixed;opacity:0;';
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand('copy'); } catch (e) {}
          ta.remove();
          finish();
        }
      });
    });

    // Article Prose: Responsive Table Scroll Wrappers + Code Block Copy Buttons
    var proseEl = container.querySelector('.prose');
    if (proseEl) {
      proseEl.querySelectorAll('table').forEach(function (tbl) {
        if (tbl.parentElement && tbl.parentElement.classList.contains('prose-table-wrap')) return;
        var wrap = document.createElement('div');
        wrap.className = 'prose-table-wrap';
        tbl.parentNode.insertBefore(wrap, tbl);
        wrap.appendChild(tbl);
      });

      proseEl.querySelectorAll('pre').forEach(function (pre) {
        var host = pre.closest('.highlight') || pre;
        if (host.querySelector('.prose-copy-btn')) return;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'prose-copy-btn';
        btn.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i><span>Copy</span>';
        btn.addEventListener('click', function () {
          var codeEl = pre.querySelector('code') || pre;
          var text = codeEl.textContent || '';
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(text).then(function () {
              btn.classList.add('is-copied');
              btn.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i><span>Copied</span>';
              setTimeout(function () {
                btn.classList.remove('is-copied');
                btn.innerHTML = '<i class="fa-regular fa-copy" aria-hidden="true"></i><span>Copy</span>';
              }, 1600);
            }).catch(function () {});
          }
        });
        host.appendChild(btn);
      });
    }

    // Blog: Featured 3-Article Lead Carousel
    var blogCarousel = container.querySelector('#blogLeadCarousel');
    if (blogCarousel) {
      var mediaSlides = Array.from(blogCarousel.querySelectorAll('[data-carousel-media]'));
      var copySlides = Array.from(blogCarousel.querySelectorAll('[data-carousel-copy]'));
      var dotBtns = Array.from(blogCarousel.querySelectorAll('[data-carousel-dot]'));
      var totalSlides = mediaSlides.length;
      if (totalSlides > 1) {
        var curSlide = 0;
        var slideTimer = null;
        var isPaused = false;
        var INTERVAL_MS = 5200;

        var showSlide = function (nextIdx) {
          curSlide = (nextIdx + totalSlides) % totalSlides;
          mediaSlides.forEach(function (el, i) {
            var active = i === curSlide;
            el.classList.toggle('is-active', active);
            el.setAttribute('aria-hidden', active ? 'false' : 'true');
            el.setAttribute('tabindex', active ? '0' : '-1');
          });
          copySlides.forEach(function (el, i) {
            var active = i === curSlide;
            el.classList.toggle('is-active', active);
            el.setAttribute('aria-hidden', active ? 'false' : 'true');
            el.setAttribute('tabindex', active ? '0' : '-1');
          });
          dotBtns.forEach(function (btn, i) {
            var active = i === curSlide;
            btn.classList.remove('is-active');
            btn.setAttribute('aria-selected', active ? 'true' : 'false');
            if (active) {
              // Force reflow so the dot progress fill cleanly restarts
              void btn.offsetWidth;
              btn.classList.add('is-active');
            }
          });
        };

        var startTimer = function () {
          clearInterval(slideTimer);
          if (isPaused) return;
          slideTimer = setInterval(function () {
            showSlide(curSlide + 1);
          }, INTERVAL_MS);
        };

        dotBtns.forEach(function (btn, idx) {
          btn.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            showSlide(idx);
            startTimer();
          });
        });

        blogCarousel.addEventListener('mouseenter', function () {
          isPaused = true;
          blogCarousel.classList.add('is-paused');
          clearInterval(slideTimer);
        });
        blogCarousel.addEventListener('mouseleave', function () {
          isPaused = false;
          blogCarousel.classList.remove('is-paused');
          startTimer();
        });

        var cTouchX = null;
        blogCarousel.addEventListener('touchstart', function (e) {
          if (e.touches.length === 1) cTouchX = e.touches[0].clientX;
        }, { passive: true });
        blogCarousel.addEventListener('touchend', function (e) {
          if (cTouchX === null || !e.changedTouches.length) return;
          var dx = e.changedTouches[0].clientX - cTouchX;
          cTouchX = null;
          if (Math.abs(dx) > 42) {
            showSlide(curSlide + (dx < 0 ? 1 : -1));
            startTimer();
          }
        }, { passive: true });

        startTimer();
        pageCleanups.push(function () {
          clearInterval(slideTimer);
        });
      }
    }

    // Blog: Load more articles in batches of 6 until all are revealed
    var blogMoreBtn = container.querySelector('#blogMoreBtn');
    if (blogMoreBtn) {
      var blogMoreWrap = container.querySelector('#blogMoreWrap');
      var batchSize = parseInt(blogMoreBtn.dataset.batch || '6', 10) || 6;
      blogMoreBtn.addEventListener('click', function () {
        var hiddenCards = Array.from(container.querySelectorAll('.is-extra-article[hidden]'));
        var batch = hiddenCards.slice(0, batchSize);
        batch.forEach(function (card) {
          card.hidden = false;
          card.classList.add('is-revealed', 'is-visible');
        });
        if (window.gsap && batch.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          gsap.fromTo(batch,
            { opacity: 0, y: 18, scale: 0.97 },
            { opacity: 1, y: 0, scale: 1, duration: 0.42, stagger: 0.06, ease: 'power2.out', clearProps: 'transform' }
          );
          playAgentCameo('Synth', batch[0], '+' + batch.length + ' articles loaded');
        }
        var remaining = hiddenCards.length - Math.min(batchSize, hiddenCards.length);
        if (remaining <= 0) {
          if (blogMoreWrap) blogMoreWrap.hidden = true;
          else blogMoreBtn.hidden = true;
        } else {
          var labelSpan = blogMoreBtn.querySelector('span');
          if (labelSpan) labelSpan.textContent = 'Load more articles (' + remaining + ')';
        }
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

    // About: Mobile-first Experience Timeline (click 2-line desc to expand + Show all toggle)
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
        var expLbl = moreBtn.querySelector('span');
        var expCollapsedText = expLbl ? expLbl.textContent.trim() : 'Show all';
        moreBtn.addEventListener('click', function () {
          var willExpand = !feed.classList.contains('is-expanded');
          feed.classList.toggle('is-expanded', willExpand);
          moreBtn.setAttribute('aria-expanded', String(willExpand));
          if (expLbl) {
            expLbl.textContent = willExpand ? 'Show less' : expCollapsedText;
          }
          if (willExpand) {
            playAgentCameo('Forge', moreBtn, 'All ' + (moreBtn.dataset.total || '') + ' roles expanded');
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

    // About: Achievements show all toggle + click 2-line desc to expand
    var achList = container.querySelector('#achList');
    if (achList) {
      achList.querySelectorAll('.ach-desc').forEach(function (desc) {
        desc.addEventListener('click', function () {
          desc.classList.toggle('is-expanded');
        });
      });
    }
    var achBtn = container.querySelector('#achToggleBtn');
    if (achBtn) {
      var hiddenAch = Array.from(container.querySelectorAll('.ach-item--hidden'));
      var achLbl = achBtn.querySelector('span');
      var achCollapsedText = achLbl ? achLbl.textContent.trim() : achBtn.textContent.trim();
      achBtn.addEventListener('click', function () {
        var exp = achBtn.getAttribute('aria-expanded') === 'true';
        var willExpand = !exp;
        hiddenAch.forEach(function (el) { el.classList.toggle('ach-item--hidden', !willExpand); });
        if (achList) achList.classList.toggle('is-expanded', willExpand);
        achBtn.setAttribute('aria-expanded', String(willExpand));
        if (achLbl) achLbl.textContent = willExpand ? 'Show less' : achCollapsedText;
        else achBtn.textContent = willExpand ? 'Show less' : achCollapsedText;
      });
    }

    // About: Credly Badges fade-swap showcase (5 desktop / 3 mobile, 2s hold, loop back to start)
    var certStage = container.querySelector('#certStage');
    if (certStage) {
      var badgeItems = Array.from(certStage.querySelectorAll('.cert-item'));
      var HOLD_MS = 2000;
      var FADE_MS = 460;
      var getBatchSize = function () {
        return matchMedia('(max-width: 640px)').matches ? 3 : 5;
      };
      var currentBatchSize = getBatchSize();
      if (badgeItems.length > 3) {
        var batchStart = 0;
        var activeGroup = [];
        var paused = false;
        var holdTimer = null;
        var swapTimer = null;

        var getGroup = function (start, size) {
          var g = [];
          var count = Math.min(size, badgeItems.length);
          for (var i = 0; i < count; i++) {
            g.push(badgeItems[(start + i) % badgeItems.length]);
          }
          return g;
        };

        var mountGroup = function (group, instant) {
          badgeItems.forEach(function (el) {
            el.classList.remove('is-mounted', 'is-in', 'is-out');
            el.style.removeProperty('--slot');
            el.style.removeProperty('order');
          });
          group.forEach(function (el, idx) {
            el.style.setProperty('--slot', String(idx));
            el.style.order = String(idx);
            el.classList.add('is-mounted');
            if (instant) el.classList.add('is-in');
          });
          if (!instant) {
            void certStage.offsetWidth;
            group.forEach(function (el) { el.classList.add('is-in'); });
          }
          activeGroup = group;
        };

        var scheduleNext = function () {
          clearTimeout(holdTimer);
          if (paused) return;
          holdTimer = setTimeout(function () {
            if (paused) return;
            activeGroup.forEach(function (el) {
              el.classList.remove('is-in');
              el.classList.add('is-out');
            });
            clearTimeout(swapTimer);
            swapTimer = setTimeout(function () {
              currentBatchSize = getBatchSize();
              batchStart += currentBatchSize;
              if (batchStart >= badgeItems.length) batchStart = 0;
              mountGroup(getGroup(batchStart, currentBatchSize), false);
              scheduleNext();
            }, FADE_MS);
          }, HOLD_MS);
        };

        mountGroup(getGroup(0, currentBatchSize), true);
        scheduleNext();

        var onEnter = function () {
          paused = true;
          clearTimeout(holdTimer);
        };
        var onLeave = function () {
          paused = false;
          scheduleNext();
        };
        var onResize = function () {
          var nextSize = getBatchSize();
          if (nextSize !== currentBatchSize) {
            currentBatchSize = nextSize;
            clearTimeout(holdTimer);
            clearTimeout(swapTimer);
            mountGroup(getGroup(batchStart, currentBatchSize), true);
            scheduleNext();
          }
        };
        certStage.addEventListener('pointerenter', onEnter);
        certStage.addEventListener('pointerleave', onLeave);
        window.addEventListener('resize', onResize, { passive: true });

        pageCleanups.push(function () {
          clearTimeout(holdTimer);
          clearTimeout(swapTimer);
          certStage.removeEventListener('pointerenter', onEnter);
          certStage.removeEventListener('pointerleave', onLeave);
          window.removeEventListener('resize', onResize);
        });
      }
    }

    // About: Gallery Lightbox (supports < prev | preview | next > + thumbnail strip)
    container.querySelectorAll('[data-lightbox]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var wrap = btn.closest('[data-gallery]');
        var images = [];
        var title = '';
        if (wrap) {
          try { images = JSON.parse(wrap.getAttribute('data-gallery') || '[]'); } catch (e) {}
          title = wrap.getAttribute('data-gallery-title') || '';
        }
        if (!Array.isArray(images) || images.length === 0) {
          images = [btn.getAttribute('data-lightbox')];
        }
        var currentIdx = parseInt(btn.getAttribute('data-gallery-idx') || '0', 10);
        if (isNaN(currentIdx) || currentIdx < 0 || currentIdx >= images.length) currentIdx = 0;

        var lb = document.createElement('div');
        lb.className = 'lightbox';
        lb.setAttribute('role', 'dialog');
        lb.setAttribute('aria-modal', 'true');

        var hasMulti = images.length > 1;
        var thumbsHtml = hasMulti
          ? '<div class="lightbox__thumbs">' + images.map(function (src, idx) {
              return '<button type="button" class="lightbox__thumb' + (idx === currentIdx ? ' is-active' : '') + '" data-lb-idx="' + idx + '" aria-label="Image ' + (idx + 1) + '"><img src="' + src + '" alt="" /></button>';
            }).join('') + '</div>'
          : '';

        lb.innerHTML =
          '<button type="button" class="lightbox__close" aria-label="Close"><i class="fa-solid fa-xmark"></i></button>' +
          '<div class="lightbox__stage">' +
            (hasMulti ? '<button type="button" class="lightbox__nav lightbox__nav--prev" aria-label="Previous photo"><i class="fa-solid fa-chevron-left"></i></button>' : '') +
            '<img class="lightbox__main" src="' + images[currentIdx] + '" alt="' + (title || 'Photo preview') + '" />' +
            (hasMulti ? '<button type="button" class="lightbox__nav lightbox__nav--next" aria-label="Next photo"><i class="fa-solid fa-chevron-right"></i></button>' : '') +
          '</div>' +
          (hasMulti ? '<div class="lightbox__meta"></div>' : '') +
          thumbsHtml;

        var mainImg = lb.querySelector('.lightbox__main');
        var metaEl = lb.querySelector('.lightbox__meta');
        var thumbBtns = Array.from(lb.querySelectorAll('.lightbox__thumb'));

        var showIndex = function (idx) {
          currentIdx = (idx + images.length) % images.length;
          if (mainImg) mainImg.src = images[currentIdx];
          if (metaEl) metaEl.textContent = (currentIdx + 1) + ' / ' + images.length + (title ? ' · ' + title : '');
          thumbBtns.forEach(function (t, i) {
            t.classList.toggle('is-active', i === currentIdx);
          });
          if (thumbBtns[currentIdx]) {
            thumbBtns[currentIdx].scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
          }
        };

        if (hasMulti) showIndex(currentIdx);

        var prevBtn = lb.querySelector('.lightbox__nav--prev');
        var nextBtn = lb.querySelector('.lightbox__nav--next');
        if (prevBtn) prevBtn.addEventListener('click', function (e) { e.stopPropagation(); showIndex(currentIdx - 1); });
        if (nextBtn) nextBtn.addEventListener('click', function (e) { e.stopPropagation(); showIndex(currentIdx + 1); });
        thumbBtns.forEach(function (t) {
          t.addEventListener('click', function (e) {
            e.stopPropagation();
            showIndex(parseInt(t.getAttribute('data-lb-idx') || '0', 10));
          });
        });

        var onKey = function (e) {
          if (e.key === 'Escape') close();
          else if (hasMulti && e.key === 'ArrowLeft') showIndex(currentIdx - 1);
          else if (hasMulti && e.key === 'ArrowRight') showIndex(currentIdx + 1);
        };
        var close = function () {
          lb.remove();
          document.removeEventListener('keydown', onKey);
        };
        lb.addEventListener('click', function (e) {
          if (e.target === lb || e.target === lb.querySelector('.lightbox__stage') || e.target.closest('.lightbox__close')) close();
        });
        document.addEventListener('keydown', onKey);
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
          text: 'Haulul holds ' + data.certCount + '+ verified Credly badges (including 2x AWS Certified, 1x GitHub Certified, Google AI Professional Certificate, plus Google Cloud, Kubernetes, Terraform & Vertex AI skill badges).',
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
      if (/blog|write|article|tulisan|kafka|postgres|terraform|microservice|medium|aws builder/.test(q)) {
        var postLines = data.blogs.slice(0, 4).map(function (b) {
          return '• ' + b.title + (b.category ? ' (' + b.category + ')' : '');
        }).join('\n');
        return {
          text: 'Haulul publishes hands-on engineering articles across this site, AWS Builder Center, and Medium:\n\n' + postLines,
          actions: [
            { label: 'Explore All Articles', href: '/blog/', icon: 'fa-solid fa-newspaper' }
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

    // Scroll-reactive bottom dock: hide downward on scroll down, reveal smoothly on scroll up
    var dockStackEl = document.getElementById('dockStack');
    var dockEl = document.getElementById('dock');
    var lastY = window.scrollY;
    var dockHovered = false;

    if (dockStackEl) {
      dockStackEl.addEventListener('mouseenter', function () { dockHovered = true; });
      dockStackEl.addEventListener('mouseleave', function () { dockHovered = false; });
    }

    window.addEventListener('scroll', function () {
      var y = window.scrollY;
      var delta = y - lastY;
      var busy = wishBusy || dockHovered || document.activeElement === input || !replyCard.hidden;

      if (dockEl && currentPageNs === 'home') {
        if (busy || y <= 56) {
          dockEl.classList.remove('is-compact');
        } else if (delta > 14 && y > 90) {
          dockEl.classList.add('is-compact');
        } else if (delta < -14) {
          dockEl.classList.remove('is-compact');
        }
      }

      if (dockStackEl) {
        if (busy || y <= 48) {
          dockStackEl.classList.remove('is-scroll-hidden');
          lastY = y;
          return;
        }
        if (delta > 10 && y > 80) {
          dockStackEl.classList.add('is-scroll-hidden');
          lastY = y;
        } else if (delta < -8) {
          dockStackEl.classList.remove('is-scroll-hidden');
          lastY = y;
        }
      } else {
        lastY = y;
      }
    }, { passive: true });
  }

  /* ---------- Top-Right Availability Pill: "Open to work" -> "Hire me" -> "I'm available" Curtain Splash ---------- */
  function initHirePill() {
    var pill = document.getElementById('hirePill');
    var innerEl = document.getElementById('hirePillInner');
    var textEl = document.getElementById('hirePillText');
    if (!pill || !innerEl || !textEl) return;

    var STATES = ['Open to work', 'Hire me', "I'm available"];
    var idx = 0;
    var hovered = false;
    var timer = null;

    var syncWidth = function () {
      var cs = getComputedStyle(pill);
      var pad = parseFloat(cs.paddingLeft || '0') + parseFloat(cs.paddingRight || '0');
      var targetW = Math.ceil(innerEl.getBoundingClientRect().width + pad);
      if (targetW > 0) pill.style.width = targetW + 'px';
    };

    var triggerCurtainSwap = function () {
      if (hovered) return;
      var nextIdx = (idx + 1) % STATES.length;
      pill.classList.remove('is-curtain', 'is-swapping');
      void pill.offsetWidth;
      pill.classList.add('is-curtain', 'is-swapping');

      // Swap label, color & spring-morph width right as the 3 staggered curtain blades cross center
      setTimeout(function () {
        idx = nextIdx;
        textEl.textContent = STATES[idx];
        pill.dataset.state = String(idx);
        syncWidth();
        pill.classList.remove('is-swapping');
      }, 210);

      setTimeout(function () {
        pill.classList.remove('is-curtain');
      }, 650);
    };

    var start = function () {
      clearInterval(timer);
      timer = setInterval(triggerCurtainSwap, 2900);
    };

    pill.addEventListener('mouseenter', function () {
      hovered = true;
    });
    pill.addEventListener('mouseleave', function () {
      hovered = false;
    });

    syncWidth();
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(syncWidth);
    }
    window.addEventListener('resize', syncWidth);

    start();
  }

  /* ---------- Bootstrap ---------- */
  document.addEventListener('DOMContentLoaded', async function () {
    if (window.gsap && window.Flip) gsap.registerPlugin(Flip);

    window.HaululAgents.hydratePresence();
    window.HaululAgents.bindEyeGaze();
    initHirePill();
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
      onNavSwitch: function (ns, title, anim) {
        var ds = document.getElementById('dockStack');
        if (ds) ds.classList.remove('is-scroll-hidden');
        syncNav(ns, title, anim);
      },
      onAfterEnter: function (mainEl, hash) {
        var ds = document.getElementById('dockStack');
        if (ds) ds.classList.remove('is-scroll-hidden');
        hydratePage(mainEl, hash);
      }
    });

    if (document.documentElement.classList.contains('is-booting') && initialMain) {
      await window.HaululCanvas.runBootLoader(initialMain);
    } else {
      document.documentElement.classList.remove('is-booting');
    }

    if (initialMain) hydratePage(initialMain, location.hash);
  });
})();
