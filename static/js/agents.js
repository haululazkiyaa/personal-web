/* ==========================================================================
   AI Agent Squad — Procedural SVG Faces, Multiplayer Cursors & Dynamic Presence
   ========================================================================== */
(function (global) {
  'use strict';

  var AGENTS = [
    { name: 'Pixel',  role: 'Canvas & Motion',    colorVar: '--agent-purple', hex: '#9747ff', eyeStyle: 'round',  mood: 'smile' },
    { name: 'Forge',  role: 'UI & Auto-Layout',   colorVar: '--agent-cyan',   hex: '#0fa9e8', eyeStyle: 'visor',  mood: 'flat'  },
    { name: 'Synth',  role: 'Search & AI',        colorVar: '--agent-green',  hex: '#27bd5a', eyeStyle: 'spark',  mood: 'smile' },
    { name: 'Chroma', role: 'Variables & Tokens', colorVar: '--agent-amber',  hex: '#f59e0b', eyeStyle: 'round',  mood: 'grin'  },
    { name: 'Probe',  role: 'QA & Accessibility', colorVar: '--agent-pink',   hex: '#ec4899', eyeStyle: 'tall',   mood: 'smile' }
  ];

  function getAgent(name) {
    return AGENTS.find(function (a) { return a.name === name; }) || AGENTS[0];
  }

  function createFaceSVG(agentName, size) {
    var a = typeof agentName === 'string' ? getAgent(agentName) : agentName;
    var s = size || 26;
    var eyes = '';
    if (a.eyeStyle === 'visor') {
      eyes = '<rect x="6" y="9.5" width="14" height="5" rx="2.5" fill="#fff" opacity="0.95"/>' +
             '<circle class="ag-pupil" cx="10" cy="12" r="1.4" fill="#141419"/>' +
             '<circle class="ag-pupil" cx="16" cy="12" r="1.4" fill="#141419"/>';
    } else if (a.eyeStyle === 'spark') {
      eyes = '<path d="M9.5 9.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#fff"/>' +
             '<path d="M16.5 9.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z" fill="#fff"/>';
    } else if (a.eyeStyle === 'tall') {
      eyes = '<rect class="ag-pupil" x="8.5" y="9" width="2.6" height="5" rx="1.3" fill="#fff"/>' +
             '<rect class="ag-pupil" x="14.9" y="9" width="2.6" height="5" rx="1.3" fill="#fff"/>';
    } else {
      eyes = '<circle class="ag-pupil" cx="9.6" cy="11.8" r="2" fill="#fff"/>' +
             '<circle class="ag-pupil" cx="16.4" cy="11.8" r="2" fill="#fff"/>';
    }

    var mouth = '';
    if (a.mood === 'grin') {
      mouth = '<path d="M9.5 16.8c1.1 1.8 5.9 1.8 7 0" stroke="#fff" stroke-width="1.7" stroke-linecap="round" fill="none"/>';
    } else if (a.mood === 'flat') {
      mouth = '<line x1="10.2" y1="17.2" x2="15.8" y2="17.2" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>';
    } else {
      mouth = '<path d="M10.2 16.5c1 1.2 4.6 1.2 5.6 0" stroke="#fff" stroke-width="1.6" stroke-linecap="round" fill="none"/>';
    }

    return '<svg width="' + s + '" height="' + s + '" viewBox="0 0 26 26" aria-hidden="true">' +
      eyes + mouth +
      '</svg>';
  }

  function createCursorEl(agentName) {
    var a = getAgent(agentName);
    var wrap = document.createElement('div');
    wrap.className = 'cv-cursor';
    wrap.style.setProperty('--c', 'var(' + a.colorVar + ', ' + a.hex + ')');
    wrap.innerHTML =
      '<svg width="17" height="17" viewBox="0 0 16 16" aria-hidden="true">' +
        '<path d="M1.5 1.2 14 6.6l-5.4 1.5-2.2 5.6z" style="fill:var(--c);stroke:#fff" stroke-width="1.25" stroke-linejoin="round"/>' +
      '</svg>' +
      '<span class="cv-cursor__tag">' +
        '<span class="cv-cursor__face">' + createFaceSVG(a, 14) + '</span>' +
        '<span>' + a.name + '</span>' +
      '</span>';
    return {
      el: wrap,
      agent: a,
      p: { x: 0, y: 0 },
      alpha: 0,
      press: 1,
      say: function (text, holdSec) {
        var existing = wrap.querySelector('.cv-cursor__chat');
        if (existing) existing.remove();
        var bubble = document.createElement('div');
        bubble.className = 'cv-cursor__chat';
        bubble.textContent = text;
        wrap.appendChild(bubble);
        if (global.gsap) {
          gsap.fromTo(bubble, { opacity: 0, scale: 0.8, y: -4 }, { opacity: 1, scale: 1, y: 0, duration: 0.22, ease: 'back.out(2)' });
          if (holdSec) {
            gsap.to(bubble, { opacity: 0, duration: 0.2, delay: holdSec, onComplete: function () { bubble.remove(); } });
          }
        }
        return bubble;
      }
    };
  }

  function hydrateAgentFaces(root) {
    var scope = root || document;
    scope.querySelectorAll('[data-agent-face]').forEach(function (slot) {
      var name = slot.getAttribute('data-agent-face');
      slot.innerHTML = createFaceSVG(name, 30);
    });
  }

  /* Dynamic Live Presence Engine — Agents Join & Leave Organically */
  var presenceTimer = null;
  function hydratePresencePill() {
    var container = document.getElementById('presenceAvatars');
    var countEl = document.getElementById('presenceCount');
    if (!container || container.dataset.hydrated === 'true') return;
    container.dataset.hydrated = 'true';

    // Track active agent names (Haulul is always +1)
    var active = new Set(['Pixel', 'Forge', 'Synth']);

    function createAvNode(agent) {
      var av = document.createElement('span');
      av.className = 'presence-av';
      av.dataset.agentAv = agent.name;
      av.style.setProperty('--c', 'var(' + agent.colorVar + ', ' + agent.hex + ')');
      av.title = agent.name + ' · ' + agent.role + ' (active)';
      av.innerHTML = createFaceSVG(agent, 18);
      return av;
    }

    function updateCount() {
      if (countEl) countEl.textContent = (active.size + 1) + ' live';
    }

    // Initial render
    AGENTS.forEach(function (a) {
      if (active.has(a.name)) container.appendChild(createAvNode(a));
    });
    updateCount();

    function scheduleTick() {
      var delay = 3200 + Math.floor(Math.random() * 3800);
      presenceTimer = setTimeout(function () {
        var onlineList = AGENTS.filter(function (a) { return active.has(a.name); });
        var offlineList = AGENTS.filter(function (a) { return !active.has(a.name); });

        // Decide whether an agent joins or leaves (keep 1..5 agents active -> 2..6 total live)
        var shouldAdd =
          offlineList.length > 0 &&
          (onlineList.length <= 1 || (onlineList.length < AGENTS.length && Math.random() < 0.52));

        if (shouldAdd) {
          var newcomer = offlineList[Math.floor(Math.random() * offlineList.length)];
          active.add(newcomer.name);
          var node = createAvNode(newcomer);
          container.appendChild(node);
          if (global.gsap) {
            gsap.fromTo(node,
              { scale: 0.2, opacity: 0, width: 0, marginLeft: 0 },
              { scale: 1, opacity: 1, width: 24, marginLeft: -6, duration: 0.36, ease: 'back.out(2)' }
            );
          }
          updateCount();
        } else if (onlineList.length > 1) {
          var leaver = onlineList[Math.floor(Math.random() * onlineList.length)];
          active.delete(leaver.name);
          var el = container.querySelector('[data-agent-av="' + leaver.name + '"]');
          if (el) {
            if (global.gsap) {
              gsap.to(el, {
                scale: 0.2, opacity: 0, width: 0, marginLeft: 0, duration: 0.28, ease: 'power2.in',
                onComplete: function () { el.remove(); }
              });
            } else {
              el.remove();
            }
          }
          updateCount();
        }

        scheduleTick();
      }, delay);
    }

    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
      scheduleTick();
    }
  }

  function bindEyeGaze() {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    window.addEventListener('pointermove', function (e) {
      var pupils = document.querySelectorAll('#agentSquadGrid .ag-pupil');
      if (!pupils.length) return;
      var nx = (e.clientX / window.innerWidth - 0.5) * 2.2;
      var ny = (e.clientY / window.innerHeight - 0.5) * 1.8;
      pupils.forEach(function (p) {
        p.style.transform = 'translate(' + nx.toFixed(2) + 'px,' + ny.toFixed(2) + 'px)';
      });
    }, { passive: true });
  }

  global.HaululAgents = {
    list: AGENTS,
    get: getAgent,
    createFaceSVG: createFaceSVG,
    createCursor: createCursorEl,
    hydrateFaces: hydrateAgentFaces,
    hydratePresence: hydratePresencePill,
    bindEyeGaze: bindEyeGaze
  };
})(window);
