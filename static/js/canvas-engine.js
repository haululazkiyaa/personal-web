/* ==========================================================================
   Figma Infinite Canvas Engine — Boot Loader + SPA Canvas Page Transitions
   ========================================================================== */
(function (global) {
  'use strict';

  var FRAMES = [
    { ns: 'home',     title: 'Home',      path: '/',          col: 0, row: 0, plane: 'portfolio' },
    { ns: 'about',    title: 'About',     path: '/about/',    col: 1, row: 0, plane: 'portfolio' },
    { ns: 'projects', title: 'Portfolio', path: '/projects/', col: 2, row: 0, plane: 'portfolio' },
    { ns: 'blog',     title: 'Blog',      path: '/blog/',     col: 3, row: 0, plane: 'portfolio' },
    { ns: 'article',  title: 'Article',   path: null,         col: 0, row: 0, plane: 'articles'  }
  ];

  var PLANES = [
    { id: 'portfolio', title: 'Portfolio 26' },
    { id: 'articles',  title: 'Engineering Notes' }
  ];

  var pageCache = new Map();
  var scrollMemory = new Map();
  var isTransitioning = false;
  var currentPath = location.pathname;
  var pendingPopUrl = null;
  var onAfterEnterCb = null;
  var onNavSwitchCb = null;

  function prefersReducedMotion() {
    return matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  function findFrame(ns) {
    return FRAMES.find(function (f) { return f.ns === ns; }) || FRAMES[0];
  }

  function updateHudZoom(scale) {
    var el = document.getElementById('hudZoomBtn');
    if (el) el.textContent = Math.max(10, Math.round(scale * 100)) + '%';
  }

  function createPlaceholder(frame) {
    var ph = document.createElement('div');
    ph.className = 'cv-ph';
    ph.innerHTML =
      '<div class="cv-ph__title">' + frame.title + '</div>' +
      '<div class="cv-ph__bar"></div>' +
      '<div class="cv-ph__row">' +
        '<div class="cv-ph__card"></div>' +
        '<div class="cv-ph__card"></div>' +
        '<div class="cv-ph__card"></div>' +
      '</div>';
    return ph;
  }

  /* ---------- Canvas Stage Class ---------- */
  function CanvasStage(root) {
    this.root = root;
    this.frames = new Map();
    this.cursors = [];
    this.rafId = null;
  }

  CanvasStage.prototype.build = function (opts) {
    var W = document.documentElement.clientWidth;
    var H = window.innerHeight;
    this.W = W;
    this.H = H;
    this.root.innerHTML = '';

    this.bg = document.createElement('div');
    this.bg.className = 'cv-bg';
    this.grid = document.createElement('div');
    this.grid.className = 'cv-grid';
    this.camera = document.createElement('div');
    this.camera.className = 'cv-camera';
    this.ui = document.createElement('div');
    this.ui.className = 'cv-ui';
    this.root.append(this.bg, this.grid, this.camera, this.ui);

    var fromMeta = opts.from ? findFrame(opts.from) : null;
    var toMeta = findFrame(opts.to);
    this.fromPlane = fromMeta ? fromMeta.plane : toMeta.plane;
    this.toPlane = toMeta.plane;
    this.isCrossPlane = this.fromPlane !== this.toPlane;
    this.planeAlpha = {};
    this.planeAlpha[this.fromPlane] = 1;
    this.planeAlpha[this.toPlane] = this.isCrossPlane ? 0 : 1;

    this.frames.clear();
    var GAP = 220;

    FRAMES.forEach(function (meta) {
      if (opts.solo && meta.ns !== opts.to) return;
      if (meta.plane !== this.fromPlane && meta.plane !== this.toPlane) return;
      var rect = { x: meta.col * (W + GAP), y: meta.row * (H + GAP), w: W, h: H };
      var frameEl = document.createElement('div');
      frameEl.className = 'cv-frame';
      frameEl.style.left = rect.x + 'px';
      frameEl.style.top = rect.y + 'px';
      frameEl.style.width = W + 'px';
      frameEl.style.height = H + 'px';

      if (meta.ns !== opts.from && meta.ns !== opts.to) {
        frameEl.appendChild(createPlaceholder(meta));
      }

      var labelEl = document.createElement('div');
      labelEl.className = 'cv-label';
      labelEl.textContent = (meta.ns === opts.to && opts.toTitle) ? opts.toTitle : meta.title;
      this.ui.appendChild(labelEl);
      this.camera.appendChild(frameEl);
      this.frames.set(meta.ns, { meta: meta, rect: rect, el: frameEl, label: labelEl });
    }, this);

    this.fromFrame = opts.from ? this.frames.get(opts.from) : null;
    this.toFrame = this.frames.get(opts.to);

    if (this.fromFrame && opts.fromContainer) {
      this.fromFrame.el.appendChild(opts.fromContainer);
      Object.assign(opts.fromContainer.style, {
        position: 'absolute',
        top: -(opts.fromScroll || 0) + 'px',
        left: '0px',
        width: W + 'px'
      });
    }

    if (this.toFrame && opts.toContainer) {
      this.toFrame.el.appendChild(opts.toContainer);
      Object.assign(opts.toContainer.style, {
        position: 'absolute',
        top: -(opts.toScroll || 0) + 'px',
        left: '0px',
        width: W + 'px',
        visibility: 'visible',
        opacity: '1'
      });
    }

    // Selection border edges, 4 corner handles, and dimensions pill
    this.edges = [0, 1, 2, 3].map(function () {
      var d = document.createElement('div');
      d.className = 'cv-edge';
      return d;
    });
    this.handles = [0, 1, 2, 3].map(function () {
      var d = document.createElement('div');
      d.className = 'cv-handle';
      return d;
    });
    this.dim = document.createElement('div');
    this.dim.className = 'cv-dim';
    this.dim.textContent = W + ' × ' + H;
    this.ui.append.apply(this.ui, this.edges.concat(this.handles, [this.dim]));

    var startFrame = this.fromFrame || this.toFrame;
    this.cam = { fx: startFrame.rect.x + W / 2, fy: startFrame.rect.y + H / 2, z: 0, zr: 0 };
    this.sel = { x: startFrame.rect.x, y: startFrame.rect.y, w: W, h: H, alpha: 0, pulse: 0 };
    this.selOnTo = !this.fromFrame;
    this.toTransform = { dx: 0, dy: 0 };
    this.uiAlpha = { v: 1 };
    this.cursors = [];
    this.root.classList.add('is-active');
    this.render();
  };

  CanvasStage.prototype.project = function () {
    var s = Math.exp(this.cam.z + this.cam.zr);
    return {
      s: s,
      x: this.W / 2 - this.cam.fx * s,
      y: this.H / 2 - this.cam.fy * s
    };
  };

  CanvasStage.prototype.render = function () {
    var proj = this.project();
    var s = proj.s, tx = proj.x, ty = proj.y;
    updateHudZoom(s);

    this.camera.style.transform = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + s.toFixed(5) + ')';
    var gx = ((tx % 24) + 24) % 24 - 24;
    var gy = ((ty % 24) + 24) % 24 - 24;
    this.grid.style.transform = 'translate3d(' + gx.toFixed(1) + 'px,' + gy.toFixed(1) + 'px,0)';

    var uiA = this.uiAlpha.v;
    this.frames.forEach(function (f) {
      var pa = this.planeAlpha[f.meta.plane] != null ? this.planeAlpha[f.meta.plane] : 1;
      var ox = f === this.toFrame ? this.toTransform.dx : 0;
      var oy = f === this.toFrame ? this.toTransform.dy : 0;
      f.el.style.opacity = pa;
      f.el.style.visibility = pa > 0.005 ? 'visible' : 'hidden';
      f.el.style.transform = (ox || oy) ? 'translate3d(' + ox + 'px,' + oy + 'px,0)' : '';
      f.label.style.transform = 'translate3d(' + Math.round(tx + (f.rect.x + ox) * s) + 'px,' + Math.round(ty + (f.rect.y + oy) * s - 22) + 'px,0)';
      f.label.style.opacity = uiA * pa;
      f.label.classList.toggle('is-selected', this.sel.alpha * uiA > 0.05 && f === (this.selOnTo ? this.toFrame : this.fromFrame));
    }, this);

    var offset = this.selOnTo ? this.toTransform : { dx: 0, dy: 0 };
    var sx = Math.round(tx + (this.sel.x + offset.dx) * s);
    var sy = Math.round(ty + (this.sel.y + offset.dy) * s);
    var sw = Math.round(this.sel.w * s);
    var sh = Math.round(this.sel.h * s);
    var sa = this.sel.alpha * uiA;

    this.edges[0].style.transform = 'translate3d(' + sx + 'px,' + sy + 'px,0) scale(' + sw + ',1.5)';
    this.edges[1].style.transform = 'translate3d(' + sx + 'px,' + (sy + sh - 1) + 'px,0) scale(' + sw + ',1.5)';
    this.edges[2].style.transform = 'translate3d(' + sx + 'px,' + sy + 'px,0) scale(1.5,' + sh + ')';
    this.edges[3].style.transform = 'translate3d(' + (sx + sw - 1) + 'px,' + sy + 'px,0) scale(1.5,' + sh + ')';

    var hs = 1 + this.sel.pulse * 0.45;
    this.handles[0].style.transform = 'translate3d(' + (sx - 4) + 'px,' + (sy - 4) + 'px,0) scale(' + hs + ')';
    this.handles[1].style.transform = 'translate3d(' + (sx + sw - 4) + 'px,' + (sy - 4) + 'px,0) scale(' + hs + ')';
    this.handles[2].style.transform = 'translate3d(' + (sx - 4) + 'px,' + (sy + sh - 4) + 'px,0) scale(' + hs + ')';
    this.handles[3].style.transform = 'translate3d(' + (sx + sw - 4) + 'px,' + (sy + sh - 4) + 'px,0) scale(' + hs + ')';

    this.edges.concat(this.handles).forEach(function (el) { el.style.opacity = sa; });
    this.dim.style.transform = 'translate3d(' + Math.round(sx + sw / 2 - (this.dim.offsetWidth || 72) / 2) + 'px,' + (sy + sh + 8) + 'px,0)';
    this.dim.style.opacity = sa;

    this.cursors.forEach(function (c) {
      var cx = tx + c.p.x * s;
      var cy = ty + c.p.y * s;
      c.el.style.transform = 'translate3d(' + cx.toFixed(1) + 'px,' + cy.toFixed(1) + 'px,0) scale(' + c.press.toFixed(3) + ')';
      c.el.style.opacity = c.alpha * uiA;
    });
  };

  CanvasStage.prototype.addAgentCursor = function (name) {
    var c = global.HaululAgents.createCursor(name);
    this.ui.appendChild(c.el);
    this.cursors.push(c);
    return c;
  };

  CanvasStage.prototype.destroy = function () {
    if (global.gsap && this._tick) gsap.ticker.remove(this._tick);
    this.root.classList.remove('is-active');
    this.root.innerHTML = '';
    this.cursors = [];
    updateHudZoom(1);
  };

  /* ---------- First-Visit Boot Loader Timeline ---------- */
  async function runBootLoader(mainEl) {
    if (!global.gsap || prefersReducedMotion()) {
      document.documentElement.classList.remove('is-booting');
      return;
    }
    try { sessionStorage.setItem('haulul.boot.v1', '1'); } catch (e) {}

    var root = document.getElementById('canvas-transition');
    var stage = new CanvasStage(root);
    document.documentElement.classList.add('is-frozen');

    stage.build({
      from: null,
      to: 'home',
      toTitle: 'Home',
      toContainer: mainEl,
      toScroll: 0,
      solo: true
    });
    document.documentElement.classList.remove('is-booting');

    var rect = stage.toFrame.rect;
    var startScale = stage.W < 768 ? 0.62 : 0.54;
    var midScale = stage.W < 768 ? 0.68 : 0.60;
    var inv = 1 / startScale;

    // Prepare live hero edits inside the zoomed-out frame
    var titleEl = mainEl.querySelector('#heroTypingText');
    var originalTitleText = titleEl ? titleEl.textContent : "Hi, I'm Haulul";
    var draftText = 'Hello world...';
    var finalText = "Hi, I'm Haulul";
    if (titleEl) titleEl.textContent = draftText;

    var nodes = Array.from(mainEl.querySelectorAll('.float-node'));
    gsap.set(nodes, { opacity: 0, scale: 0.45, rotate: -10 });

    var ctaRow = mainEl.querySelector('[data-edit="cta-row"]');
    var alBadge = null;
    if (ctaRow) {
      ctaRow.style.flexDirection = 'column';
      ctaRow.style.gap = '6px';
      alBadge = document.createElement('i');
      alBadge.className = 'cv-al';
      alBadge.textContent = '↓ Auto layout';
      ctaRow.appendChild(alBadge);
    }

    var pixel = stage.addAgentCursor('Pixel');
    var forge = stage.addAgentCursor('Forge');
    var synth = stage.addAgentCursor('Synth');

    stage._tick = function () { stage.render(); };
    gsap.ticker.add(stage._tick);

    var tl = gsap.timeline({ paused: true });
    tl.set(stage.cam, { z: Math.log(startScale), fx: rect.x + stage.W / 2, fy: rect.y + stage.H / 2 }, 0);
    tl.fromTo(stage.uiAlpha, { v: 0 }, { v: 1, duration: 0.25 }, 0);
    tl.to(stage.cam, { z: Math.log(midScale), duration: 1.75, ease: 'sine.inOut' }, 0.05);

    // 1. Pixel clicks the frame header to select it
    tl.set(pixel.p, { x: rect.x - 160 * inv, y: rect.y - 90 * inv }, 0);
    tl.to(pixel, { alpha: 1, duration: 0.14 }, 0.05);
    tl.to(pixel.p, { x: rect.x + 48, y: rect.y + 18, duration: 0.34, ease: 'power2.out' }, 0.05);
    tl.to(pixel, { press: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 0.38);
    tl.to(stage.sel, { alpha: 1, duration: 0.14 }, 0.4);
    tl.to(stage.sel, { pulse: 1, duration: 0.09, yoyo: true, repeat: 1 }, 0.44);

    // 2. Forge swoops in & retypes the Hero title
    if (titleEl) {
      var tx = rect.x + stage.W * 0.56;
      var ty = rect.y + stage.H * 0.52;
      tl.set(forge.p, { x: rect.x + stage.W + 120 * inv, y: rect.y + stage.H * 0.3 }, 0.12);
      tl.to(forge, { alpha: 1, duration: 0.14 }, 0.16);
      tl.to(forge.p, { x: tx, y: ty, duration: 0.38, ease: 'power2.out' }, 0.16);
      tl.to(forge, { press: 0.82, duration: 0.05, yoyo: true, repeat: 3 }, 0.54);
      tl.call(function () { titleEl.classList.add('is-editing'); }, null, 0.62);
      var eraseObj = { n: draftText.length };
      tl.to(eraseObj, {
        n: 0, duration: 0.2, ease: 'none',
        onUpdate: function () { titleEl.textContent = draftText.slice(0, Math.round(eraseObj.n)); }
      }, 0.65);
      var typeObj = { n: 0 };
      tl.to(typeObj, {
        n: finalText.length, duration: 0.52, ease: 'none',
        onUpdate: function () {
          titleEl.textContent = finalText.slice(0, Math.round(typeObj.n));
        }
      }, 0.87);
      tl.call(function () {
        titleEl.textContent = originalTitleText;
      }, null, 1.44);
    }

    // 3. Synth pops in the floating 3D tech tokens
    tl.set(synth.p, { x: rect.x + stage.W * 0.12, y: rect.y + stage.H + 120 * inv }, 0.25);
    tl.to(synth, { alpha: 1, duration: 0.14 }, 0.3);
    nodes.forEach(function (node, i) {
      var at = 0.38 + i * 0.12;
      var nx = rect.x + node.offsetLeft + node.offsetWidth * 0.5;
      var ny = rect.y + node.offsetTop + node.offsetHeight * 0.5;
      tl.to(synth.p, { x: nx, y: ny, duration: 0.12, ease: 'power2.out' }, at - 0.1);
      tl.to(synth, { press: 0.82, duration: 0.04, yoyo: true, repeat: 1 }, at);
      tl.to(node, { opacity: 1, scale: 1, rotate: 0, duration: 0.36, ease: 'back.out(2)' }, at + 0.02);
    });

    // 4. Pixel toggles Auto-Layout on CTA buttons (vertical -> horizontal)
    if (ctaRow && alBadge) {
      var cx = rect.x + stage.W * 0.54;
      var cy = rect.y + stage.H * 0.72;
      tl.to(pixel.p, { x: cx, y: cy, duration: 0.32, ease: 'power2.inOut' }, 1.15);
      tl.to(pixel, { press: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 1.48);
      tl.call(function () {
        var btns = Array.from(ctaRow.querySelectorAll('a'));
        var flipState = global.Flip ? Flip.getState(btns) : null;
        alBadge.textContent = '→ Auto layout · 12';
        ctaRow.style.flexDirection = 'row';
        ctaRow.style.gap = '12px';
        if (flipState) Flip.from(flipState, { duration: 0.38, ease: 'back.out(1.5)' });
      }, null, 1.52);
    }

    // 5. Zoom cleanly into 100%
    var zoomAt = 1.98;
    tl.to([pixel, forge, synth], { alpha: 0, duration: 0.22 }, zoomAt - 0.08);
    tl.to(stage.uiAlpha, { v: 0, duration: 0.24, ease: 'power1.in' }, zoomAt);
    tl.to(stage.cam, { z: 0, fx: rect.x + stage.W / 2, fy: rect.y + stage.H / 2, duration: 0.68, ease: 'power4.inOut' }, zoomAt);

    // Allow any key press to skip boot instantly
    var skip = function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      tl.progress(1);
    };
    window.addEventListener('keydown', skip, { once: true });

    await new Promise(function (resolve) {
      tl.eventCallback('onComplete', resolve);
      tl.play();
    });
    window.removeEventListener('keydown', skip);

    // Cleanup and restore mainEl to document flow
    if (titleEl) { titleEl.textContent = originalTitleText; }
    if (alBadge) alBadge.remove();
    if (ctaRow) ctaRow.removeAttribute('style');
    gsap.set(nodes, { clearProps: 'opacity,scale,rotate,transform' });

    var dock = document.getElementById('dockStack') || document.getElementById('dock');
    if (dock) dock.before(mainEl);
    else document.body.appendChild(mainEl);
    mainEl.removeAttribute('style');

    stage.destroy();
    document.documentElement.classList.remove('is-frozen');
  }

  /* ---------- SPA Canvas Page Transition ---------- */
  async function fetchPageHTML(url) {
    var key = new URL(url, location.origin).pathname;
    if (pageCache.has(key)) return pageCache.get(key);
    var res = await fetch(url, { headers: { 'X-Canvas-Nav': '1' } });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    var html = await res.text();
    pageCache.set(key, html);
    return html;
  }

  async function navigateTo(url, opts) {
    opts = opts || {};
    var parsed = new URL(url, location.origin);
    if (parsed.origin !== location.origin) {
      location.href = url;
      return;
    }

    var currentMain = document.querySelector('[data-canvas-page]');
    var samePath = parsed.pathname === currentPath;
    if (samePath) {
      if (parsed.hash) {
        try { history.replaceState({ path: currentPath }, '', parsed.href); } catch (e) {}
        var target = document.getElementById(parsed.hash.slice(1));
        if (target) target.scrollIntoView({ behavior: 'smooth' });
        window.dispatchEvent(new CustomEvent('haulul:hashjump', { detail: { hash: parsed.hash } }));
      } else if (!opts.isPop) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    if (isTransitioning) {
      if (opts.isPop) pendingPopUrl = parsed.href;
      return;
    }
    isTransitioning = true;

    scrollMemory.set(currentPath, window.scrollY);

    var html;
    try {
      html = await fetchPageHTML(parsed.href);
    } catch (e) {
      isTransitioning = false;
      location.href = parsed.href;
      return;
    }

    var doc = new DOMParser().parseFromString(html, 'text/html');
    var nextMain = doc.querySelector('[data-canvas-page]');
    if (!nextMain || !currentMain) {
      isTransitioning = false;
      location.href = parsed.href;
      return;
    }

    var fromNs = currentMain.dataset.ns || 'home';
    var toNs = nextMain.dataset.ns || 'home';
    var toTitle = nextMain.dataset.title || 'Page';
    var seoTitle = nextMain.dataset.seoTitle || doc.title;

    var toScroll = opts.isPop ? (scrollMemory.get(parsed.pathname) || 0) : 0;

    // Instant fallback for reduced motion or missing GSAP
    if (!global.gsap || prefersReducedMotion()) {
      currentMain.replaceWith(nextMain);
      document.title = seoTitle;
      currentPath = parsed.pathname;
      if (!opts.isPop) history.pushState({ path: parsed.pathname }, '', parsed.href);
      window.scrollTo(0, toScroll);
      if (onNavSwitchCb) onNavSwitchCb(toNs, toTitle, true);
      if (onAfterEnterCb) onAfterEnterCb(nextMain, parsed.hash);
      isTransitioning = false;
      if (pendingPopUrl) {
        var queued = pendingPopUrl;
        pendingPopUrl = null;
        navigateTo(queued, { isPop: true });
      }
      return;
    }

    var root = document.getElementById('canvas-transition');
    var stage = new CanvasStage(root);
    document.documentElement.classList.add('is-frozen');

    stage.build({
      from: fromNs,
      to: toNs,
      toTitle: toTitle,
      fromContainer: currentMain,
      toContainer: nextMain,
      fromScroll: window.scrollY,
      toScroll: toScroll
    });

    var outScale = stage.W < 768 ? 0.42 : 0.29;
    var dipScale = outScale * 0.86;
    var toRect = stage.toFrame.rect;
    var inv = 1 / outScale;

    stage._tick = function () { stage.render(); };
    gsap.ticker.add(stage._tick);

    var tl = gsap.timeline({ paused: true });

    if (stage.isCrossPlane) {
      // Cross-plane transition: slide out Figma Pages & Layers sidebar for blog article
      var escapeHtml = function (str) {
        return String(str || '')
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;');
      };

      var articleContainer = toNs === 'article' ? nextMain : currentMain;
      var articleTitle = (articleContainer && articleContainer.dataset && articleContainer.dataset.title) || toTitle;

      var headingNodes = articleContainer
        ? Array.from(articleContainer.querySelectorAll('.prose h2, .prose h3')).slice(0, 8)
        : [];
      var layersSectionHtml = headingNodes.length
        ? '<div class="cv-pages__head"><span>Layers</span></div>' +
          '<div class="cv-pages__layers">' +
          headingNodes.map(function (h) {
            var isSub = h.tagName === 'H3';
            var txt = (h.textContent || '').trim();
            return '<div class="cv-pages__layer' + (isSub ? ' cv-pages__layer--sub' : '') + '">' +
              '<span class="cv-pages__hash">#</span>' +
              '<span class="cv-pages__txt">' + escapeHtml(txt) + '</span>' +
            '</div>';
          }).join('') +
          '</div>'
        : '';

      var blogPages = [
        { id: 'portfolio', title: 'All Blog' },
        { id: 'articles',  title: articleTitle }
      ];

      var sidebar = document.createElement('div');
      sidebar.className = 'cv-pages ui-panel';
      sidebar.innerHTML =
        '<div class="cv-pages__file"><b>Haulul Blog ▾</b><small>Personal Articles</small></div>' +
        '<div class="cv-pages__head"><span>Pages</span><span>+</span></div>' +
        blogPages.map(function (p) {
          return '<div class="cv-pages__page' + (p.id === stage.fromPlane ? ' is-on' : '') + '" data-plane="' + p.id + '" title="' + escapeHtml(p.title) + '">' +
            '<span class="cv-pages__txt">' + escapeHtml(p.title) + '</span>' +
          '</div>';
        }).join('') +
        layersSectionHtml;
      root.appendChild(sidebar);

      var pageAgent = global.HaululAgents.createCursor('Pixel');
      var handLayer = document.createElement('div');
      handLayer.className = 'cv-ui';
      handLayer.style.zIndex = '12';
      handLayer.appendChild(pageAgent.el);
      root.appendChild(handLayer);
      gsap.set(pageAgent.el, { x: stage.W * 0.55, y: stage.H * 0.65, opacity: 0 });

      tl.fromTo(stage.bg, { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0);
      tl.to(stage.cam, { z: Math.log(outScale), duration: 0.48, ease: 'power3.inOut' }, 0);
      tl.to(stage.sel, { alpha: 1, duration: 0.14 }, 0.22);
      tl.fromTo(sidebar, { xPercent: -110 }, { xPercent: 0, duration: 0.34, ease: 'power3.out' }, 0.24);

      tl.call(function () {
        var targetPageEl = sidebar.querySelector('[data-plane="' + stage.toPlane + '"]');
        var r = targetPageEl ? targetPageEl.getBoundingClientRect() : { left: 80, top: 140, width: 140, height: 28 };
        gsap.timeline()
          .to(pageAgent.el, { opacity: 1, duration: 0.12 })
          .to(pageAgent.el, { x: r.left + r.width * 0.45, y: r.top + r.height * 0.5, duration: 0.36, ease: 'power2.inOut' }, 0)
          .to(pageAgent.el, { scale: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 0.38);
      }, null, 0.42);

      tl.call(function () {
        sidebar.querySelectorAll('.cv-pages__page').forEach(function (el) {
          el.classList.toggle('is-on', el.dataset.plane === stage.toPlane);
        });
        if (onNavSwitchCb) onNavSwitchCb(toNs, toTitle, true);
      }, null, 0.84);

      var alphaUpdate = {};
      alphaUpdate[stage.fromPlane] = 0;
      alphaUpdate[stage.toPlane] = 1;
      tl.to(stage.planeAlpha, Object.assign({ duration: 0.2, ease: 'power1.inOut' }, alphaUpdate), 0.86);
      tl.call(function () {
        stage.selOnTo = true;
        stage.sel.x = toRect.x; stage.sel.y = toRect.y; stage.sel.w = toRect.w; stage.sel.h = toRect.h;
      }, null, 0.92);
      tl.to(stage.cam, { fx: toRect.x + stage.W / 2, fy: toRect.y + stage.H / 2, duration: 0.26, ease: 'power2.inOut' }, 0.88);
      tl.to(stage.sel, { pulse: 1, duration: 0.08, yoyo: true, repeat: 1 }, 1.04);
      tl.to(sidebar, { xPercent: -110, duration: 0.28, ease: 'power2.in' }, 1.12);
      tl.to(pageAgent.el, { opacity: 0, x: '+=60', duration: 0.22 }, 1.12);
      tl.to(stage.cam, { z: 0, zr: 0, fx: toRect.x + stage.W / 2, fy: toRect.y + stage.H / 2, duration: 0.54, ease: 'power4.inOut' }, 1.24);
      tl.to(stage.uiAlpha, { v: 0, duration: 0.18, ease: 'power1.in' }, 1.28);
    } else {
      // Same-plane Figma Canvas Zoom-Out -> Pan -> Agent Select & Nudge -> Zoom-In!
      var selector = stage.addAgentCursor('Pixel');
      var mover = stage.addAgentCursor('Forge');

      tl.fromTo(stage.bg, { opacity: 0 }, { opacity: 1, duration: 0.1 }, 0);
      tl.to(stage.cam, { z: Math.log(outScale), duration: 0.48, ease: 'power3.inOut' }, 0);
      tl.fromTo(stage.uiAlpha, { v: 0 }, { v: 1, duration: 0.16 }, 0.14);
      tl.to(stage.sel, { alpha: 1, duration: 0.12 }, 0.22);

      // Pan camera with subtle mid-pan zoom dip
      tl.to(stage.cam, { fx: toRect.x + stage.W / 2, fy: toRect.y + stage.H / 2, duration: 0.56, ease: 'power2.inOut' }, 0.36);
      tl.to(stage.cam, { zr: Math.log(dipScale) - Math.log(outScale), duration: 0.28, ease: 'sine.out' }, 0.36);
      tl.to(stage.cam, { zr: 0, duration: 0.28, ease: 'sine.in' }, 0.64);

      // Switch dock pill mid-pan
      tl.call(function () {
        if (onNavSwitchCb) onNavSwitchCb(toNs, toTitle, true);
      }, null, 0.56);

      // Agent 1 (Pixel) swoops in & clicks the destination frame
      var selPt = { x: toRect.x + toRect.w * 0.45, y: toRect.y + toRect.h * 0.38 };
      tl.set(selector.p, { x: selPt.x - 360 * inv, y: selPt.y + 220 * inv }, 0.34);
      tl.to(selector, { alpha: 1, duration: 0.12 }, 0.38);
      tl.to(selector.p, { x: selPt.x, y: selPt.y, duration: 0.36, ease: 'power2.out' }, 0.38);
      tl.to(selector, { press: 0.82, duration: 0.05, yoyo: true, repeat: 1 }, 0.74);

      // Morph selection box from old frame to new frame
      tl.call(function () { stage.selOnTo = true; }, null, 0.74);
      tl.to(stage.sel, { x: toRect.x, y: toRect.y, w: toRect.w, h: toRect.h, duration: 0.28, ease: 'power3.inOut' }, 0.62);
      tl.to(stage.sel, { pulse: 1, duration: 0.08, yoyo: true, repeat: 1 }, 0.82);

      // Agent 2 (Forge) playfully nudges the frame 12px and snaps it back
      var movePt = { x: toRect.x + toRect.w * 0.52, y: toRect.y + 14 * inv };
      tl.set(mover.p, { x: movePt.x + 380 * inv, y: movePt.y - 180 * inv }, 0.42);
      tl.to(mover, { alpha: 1, duration: 0.12 }, 0.46);
      tl.to(mover.p, { x: movePt.x, y: movePt.y, duration: 0.34, ease: 'power2.out' }, 0.46);
      tl.to(mover, { press: 0.82, duration: 0.05 }, 0.82);
      tl.to(mover.p, { x: '+=' + (14 * inv), duration: 0.13, ease: 'power2.inOut' }, 0.86);
      tl.to(stage.toTransform, { dx: 14 * inv, duration: 0.13, ease: 'power2.inOut' }, 0.86);
      tl.to(mover.p, { x: '-=' + (14 * inv), duration: 0.14, ease: 'power2.inOut' }, 1.0);
      tl.to(stage.toTransform, { dx: 0, duration: 0.14, ease: 'power2.inOut' }, 1.0);
      tl.to(mover, { press: 1, duration: 0.05 }, 1.14);

      // Zoom back into 100%
      var zoomInAt = 1.16;
      tl.to([selector, mover], { alpha: 0, duration: 0.18 }, zoomInAt - 0.04);
      tl.to(stage.uiAlpha, { v: 0, duration: 0.18, ease: 'power1.in' }, zoomInAt);
      tl.to(stage.cam, { z: 0, zr: 0, fx: toRect.x + stage.W / 2, fy: toRect.y + stage.H / 2, duration: 0.54, ease: 'power4.inOut' }, zoomInAt);
    }

    var skip = function (e) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      tl.progress(1);
    };
    window.addEventListener('keydown', skip, { once: true });

    await new Promise(function (resolve) {
      tl.eventCallback('onComplete', resolve);
      tl.play();
    });
    window.removeEventListener('keydown', skip);

    // Swap DOM cleanly
    var dock = document.getElementById('dockStack') || document.getElementById('dock');
    if (dock) dock.before(nextMain);
    else document.body.appendChild(nextMain);
    nextMain.removeAttribute('style');
    currentMain.remove();

    document.title = seoTitle;
    currentPath = parsed.pathname;
    if (!opts.isPop) history.pushState({ path: parsed.pathname }, '', parsed.href);

    stage.destroy();
    document.documentElement.classList.remove('is-frozen');
    window.scrollTo(0, toScroll);

    if (onNavSwitchCb) onNavSwitchCb(toNs, toTitle, true);
    if (onAfterEnterCb) onAfterEnterCb(nextMain, parsed.hash);

    var h1 = nextMain.querySelector('h1');
    if (h1) h1.focus({ preventScroll: true });

    isTransitioning = false;
    if (pendingPopUrl) {
      var nextQueued = pendingPopUrl;
      pendingPopUrl = null;
      navigateTo(nextQueued, { isPop: true });
    }
  }

  function init(callbacks) {
    onAfterEnterCb = callbacks.onAfterEnter;
    onNavSwitchCb = callbacks.onNavSwitch;
    currentPath = location.pathname;
    try { history.replaceState({ path: currentPath }, '', location.href); } catch (e) {}

    // Prefetch main frames gently on hover
    document.addEventListener('pointerover', function (e) {
      var link = e.target.closest('a[href]');
      if (!link || link.hasAttribute('data-no-canvas') || link.target === '_blank') return;
      try {
        var u = new URL(link.href, location.origin);
        if (u.origin === location.origin && !pageCache.has(u.pathname)) {
          fetchPageHTML(u.href).catch(function () {});
        }
      } catch (err) {}
    });

    // Intercept internal links
    document.addEventListener('click', function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
      if (document.documentElement.classList.contains('is-commenting')) return;
      var link = e.target.closest('a[href]');
      if (!link || link.hasAttribute('data-no-canvas') || link.target === '_blank' || link.hasAttribute('download')) return;
      var href = link.getAttribute('href');
      if (!href || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
      var u = new URL(link.href, location.origin);
      if (u.origin !== location.origin) return;
      if (u.pathname === location.pathname && u.hash) return;
      e.preventDefault();
      navigateTo(u.href);
    });

    // Browser Back / Forward
    window.addEventListener('popstate', function () {
      navigateTo(location.href, { isPop: true });
    });
  }

  global.HaululCanvas = {
    init: init,
    navigateTo: navigateTo,
    runBootLoader: runBootLoader
  };
})(window);
