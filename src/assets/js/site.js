/* AA-SDLC website — client behaviour. No dependencies. */
(function () {
  'use strict';

  var BASE = window.AIDLC_BASE || '';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduceMotion = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ------------------------------------------------------------ theme */
  $$('[data-theme-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var next = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      try { localStorage.setItem('aidlc-theme', next); } catch (e) {}
    });
  });

  /* ------------------------------------------------------------ mobile menu */
  $$('[data-menu-toggle]').forEach(function (btn) {
    btn.addEventListener('click', function () { document.body.classList.toggle('menu-open'); });
  });
  document.addEventListener('click', function (e) {
    if (!document.body.classList.contains('menu-open')) return;
    if (e.target.closest('[data-menu-toggle], .sidebar, .main-nav')) return;
    document.body.classList.remove('menu-open');
  });

  /* ------------------------------------------------------------ copy buttons */
  function copyText(text, btn) {
    var done = function () {
      var old = btn.textContent;
      btn.textContent = 'Copied';
      btn.classList.add('is-copied');
      setTimeout(function () { btn.textContent = old; btn.classList.remove('is-copied'); }, 1600);
    };
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(text); done(); });
    } else { fallback(text); done(); }
  }
  function fallback(text) {
    var ta = document.createElement('textarea');
    ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); } catch (e) {}
    document.body.removeChild(ta);
  }
  document.addEventListener('click', function (e) {
    var btn = e.target.closest('.copy-btn');
    if (!btn) return;
    var text = btn.getAttribute('data-copy');
    if (text == null) {
      var block = btn.closest('.code-block');
      var code = block && block.querySelector('pre code');
      text = code ? code.innerText : '';
    }
    copyText(text.replace(/\n$/, ''), btn);
  });

  /* ------------------------------------------------------------ install tabs */
  $$('[data-tabs]').forEach(function (box) {
    var tabs = $$('[data-tab]', box);
    tabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.classList.toggle('is-on', on);
          t.setAttribute('aria-selected', on);
        });
        $$('[data-pane]', box).forEach(function (p) { p.hidden = p.getAttribute('data-pane') !== tab.getAttribute('data-tab'); });
      });
    });
    // Windows visitors see the PowerShell command first.
    if (/Windows/i.test(navigator.userAgent)) {
      var ps = $('[data-tab="ps"]', box);
      if (ps) ps.click();
    }
  });

  /* ------------------------------------------------------------ reveal on scroll */
  var reveals = $$('.reveal');
  if ('IntersectionObserver' in window && !reduceMotion) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    reveals.forEach(function (el, i) {
      // stagger siblings a little
      var sibs = el.parentElement ? $$(':scope > .reveal', el.parentElement) : [];
      var idx = sibs.indexOf(el);
      if (idx > 0) el.style.transitionDelay = Math.min(idx * 70, 350) + 'ms';
      io.observe(el);
    });
  } else {
    reveals.forEach(function (el) { el.classList.add('is-in'); });
  }

  /* ------------------------------------------------------------ bento spotlight */
  $$('.bento-card').forEach(function (card) {
    card.addEventListener('pointermove', function (e) {
      var r = card.getBoundingClientRect();
      card.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      card.style.setProperty('--my', (e.clientY - r.top) + 'px');
    });
  });

  /* ------------------------------------------------------------ stat counters */
  var counters = $$('[data-count]');
  if (counters.length && 'IntersectionObserver' in window && !reduceMotion) {
    var cio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (!en.isIntersecting) return;
        var el = en.target, to = +el.getAttribute('data-count'), t0 = null;
        cio.unobserve(el);
        var step = function (ts) {
          if (!t0) t0 = ts;
          var p = Math.min((ts - t0) / 1100, 1);
          el.textContent = Math.round(to * (1 - Math.pow(1 - p, 3)));
          if (p < 1) requestAnimationFrame(step);
        };
        requestAnimationFrame(step);
      });
    }, { threshold: 0.6 });
    counters.forEach(function (c) { c.textContent = '0'; cio.observe(c); });
  }

  /* ------------------------------------------------------------ lifecycle */
  var nodes = $$('.phase-node');
  if (nodes.length) {
    var progress = $('.rail-progress');
    var timer = null;
    var select = function (n, user) {
      nodes.forEach(function (node) {
        var k = +node.getAttribute('data-phase');
        node.classList.toggle('is-active', k === n);
        node.classList.toggle('is-done', k < n);
        node.setAttribute('aria-selected', k === n);
      });
      $$('.phase-panel').forEach(function (p) {
        var on = +p.getAttribute('data-panel') === n;
        p.hidden = !on;
        p.classList.toggle('is-active', on);
      });
      if (progress) progress.style.width = (n / (nodes.length - 1)) * 100 + '%';
      if (user && timer) { clearInterval(timer); timer = null; }
    };
    nodes.forEach(function (node) {
      node.addEventListener('click', function () { select(+node.getAttribute('data-phase'), true); });
    });
    var rail = $('.phase-rail');
    rail.addEventListener('keydown', function (e) {
      var cur = nodes.findIndex(function (n) { return n.classList.contains('is-active'); });
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        var nx = (cur + (e.key === 'ArrowRight' ? 1 : -1) + nodes.length) % nodes.length;
        select(nx, true); nodes[nx].focus();
      }
    });
    select(0);
    // Auto-advance while the section is visible, until the visitor clicks.
    if (!reduceMotion && 'IntersectionObserver' in window) {
      var stage = $('#lifecycle');
      new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting && timer === null && !stage.dataset.touched) {
            timer = setInterval(function () {
              var cur = nodes.findIndex(function (n) { return n.classList.contains('is-active'); });
              select((cur + 1) % nodes.length);
            }, 4200);
          } else if (!en.isIntersecting && timer) { clearInterval(timer); timer = null; }
        });
      }, { threshold: 0.35 }).observe(stage);
      stage.addEventListener('pointerdown', function () { stage.dataset.touched = '1'; if (timer) { clearInterval(timer); timer = null; } });
    }
  }

  /* ------------------------------------------------------------ terminal typer */
  var typer = $('[data-typer]');
  if (typer) {
    var L = [
      ['<span class="t-prompt">$</span> ', 'aidlc init .', 'cmd'],
      ['<span class="t-dim">  aidlc · setup wizard · 7 steps in SDLC order</span>'],
      [''],
      ['  <span class="t-step">[1/7]</span> Project      <span class="t-key">single</span> · node detected            <span class="t-ok">✓</span>'],
      ['  <span class="t-step">[2/7]</span> AI agents    <span class="t-key">claude</span>, <span class="t-key">codex</span>, <span class="t-key">cursor</span>          <span class="t-ok">✓</span>'],
      ['  <span class="t-step">[3/7]</span> BA           PRD · stories · backlog     <span class="t-ok">✓</span>'],
      ['  <span class="t-step">[4/7]</span> QA           test plans · trace check    <span class="t-ok">✓</span>'],
      ['  <span class="t-step">[5/7]</span> Dev +PM +Ops workflows · reviewers       <span class="t-ok">✓</span>'],
      ['  <span class="t-step">[6/7]</span> Guardrails   gate_mode: <span class="t-hl">enforce</span>         <span class="t-ok">✓</span>'],
      ['  <span class="t-step">[7/7]</span> Standards    git · code · security       <span class="t-ok">✓</span>'],
      [''],
      ['<span class="t-prompt">$</span> ', 'aidlc doctor .', 'cmd'],
      ['  <span class="t-ok">✓</span> engine, hooks, standards, CI <span class="t-dim">· exit 0</span>'],
      ['<span class="t-prompt">$</span> <span class="t-cursor"></span>'],
    ];
    if (reduceMotion) {
      typer.innerHTML = L.map(function (l) { return '<span class="t-line">' + l[0] + (l[1] || '') + '</span>'; }).join('');
    } else {
      var run = function () {
        typer.innerHTML = '';
        var i = 0;
        var nextLine = function () {
          if (i >= L.length) { setTimeout(run, 6000); return; }
          var l = L[i++];
          var span = document.createElement('span');
          span.className = 't-line';
          typer.appendChild(span);
          if (l[2] === 'cmd') {
            span.innerHTML = l[0];
            var text = l[1], k = 0;
            var tn = document.createTextNode('');
            span.appendChild(tn);
            var cur = document.createElement('span'); cur.className = 't-cursor'; span.appendChild(cur);
            var type = function () {
              if (k <= text.length) { tn.data = text.slice(0, k++); setTimeout(type, 45 + Math.random() * 50); }
              else { span.removeChild(cur); setTimeout(nextLine, 380); }
            };
            setTimeout(type, 300);
          } else {
            span.innerHTML = l[0] || ' ';
            setTimeout(nextLine, l[0] ? 260 : 120);
          }
        };
        nextLine();
      };
      var started = false;
      var startTyper = function () { if (!started) { started = true; run(); } };
      if ('IntersectionObserver' in window) {
        new IntersectionObserver(function (en, obs) { if (en[0].isIntersecting) { startTyper(); obs.disconnect(); } }).observe(typer);
      } else startTyper();
    }
  }

  /* ------------------------------------------------------------ docs: TOC scrollspy */
  var tocLinks = $$('.toc a');
  if (tocLinks.length && 'IntersectionObserver' in window) {
    var map = {};
    tocLinks.forEach(function (a) { map[decodeURIComponent(a.getAttribute('href').slice(1))] = a; });
    var heads = Object.keys(map).map(function (id) { return document.getElementById(id); }).filter(Boolean);
    var visible = new Set();
    var setActive = function () {
      var first = heads.find(function (h) { return visible.has(h); });
      if (!first) return;
      tocLinks.forEach(function (a) { a.classList.remove('is-active'); });
      var a = map[first.id];
      a.classList.add('is-active');
      var toc = $('.toc');
      if (toc && (a.offsetTop < toc.scrollTop || a.offsetTop > toc.scrollTop + toc.clientHeight - 60)) toc.scrollTop = a.offsetTop - 80;
    };
    var sio = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { en.isIntersecting ? visible.add(en.target) : visible.delete(en.target); });
      setActive();
    }, { rootMargin: '-70px 0px -65% 0px' });
    heads.forEach(function (h) { sio.observe(h); });
  }

  // keep the active sidebar link in view
  var activeSide = $('.sidebar a[aria-current="page"]');
  if (activeSide) {
    var sb = $('.sidebar-inner');
    if (sb && activeSide.offsetTop > sb.clientHeight - 80) sb.scrollTop = activeSide.offsetTop - sb.clientHeight / 2;
  }

  /* ------------------------------------------------------------ workflow filter */
  var bar = $('[data-filter-bar]');
  if (bar) {
    bar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-filter]');
      if (!b) return;
      var f = b.getAttribute('data-filter');
      $$('[data-filter]', bar).forEach(function (x) { x.classList.toggle('is-on', x === b); });
      $$('.wf-group').forEach(function (g) {
        var key = g.getAttribute('data-group');
        g.hidden = !(f === 'all' || key === f);
      });
    });
  }

  /* ------------------------------------------------------------ search */
  var modal = $('[data-search-modal]');
  if (!modal) return;
  var input = $('[data-search-input]', modal);
  var list = $('[data-search-results]', modal);
  var index = null, sel = 0, results = [];

  function loadIndex(cb) {
    if (index) return cb();
    if (window.AIDLC_SEARCH) { index = prep(window.AIDLC_SEARCH); return cb(); }
    var s = document.createElement('script');
    s.src = BASE + 'assets/search-index.js';
    s.onload = function () { index = prep(window.AIDLC_SEARCH || []); cb(); };
    s.onerror = function () { index = []; cb(); };
    document.head.appendChild(s);
  }
  function prep(arr) {
    return arr.map(function (e) {
      return { e: e, p: e.p.toLowerCase(), h: (e.h || '').toLowerCase(), x: (e.x || '').toLowerCase() };
    });
  }
  function open() {
    modal.hidden = false;
    document.body.style.overflow = 'hidden';
    document.body.classList.remove('menu-open');
    setTimeout(function () { input.focus(); input.select(); }, 10);
    loadIndex(function () { render(input.value); });
  }
  function close() { modal.hidden = true; document.body.style.overflow = ''; }

  function escHtml(s) { return s.replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function highlight(text, terms) {
    var out = escHtml(text);
    terms.forEach(function (t) {
      if (t.length < 2) return;
      out = out.replace(new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig'), '<mark>$1</mark>');
    });
    return out;
  }
  function snippet(text, terms) {
    var lower = text.toLowerCase(), pos = -1;
    for (var i = 0; i < terms.length && pos < 0; i++) pos = lower.indexOf(terms[i]);
    if (pos < 60) return text.slice(0, 160);
    return '…' + text.slice(pos - 50, pos + 120);
  }

  function render(q) {
    q = q.trim().toLowerCase();
    if (!q) {
      list.innerHTML = '<li class="search-empty">Search ' + (index ? index.length : '') + ' sections across the docs, workflows, templates and standards.</li>';
      results = [];
      return;
    }
    var terms = q.split(/\s+/).filter(Boolean);
    var scored = [];
    for (var i = 0; i < index.length; i++) {
      var it = index[i], score = 0, all = true;
      for (var j = 0; j < terms.length; j++) {
        var t = terms[j], s = 0;
        if (it.p.indexOf(t) >= 0) s += it.p === t || it.p === '/' + t ? 30 : 12;
        if (it.h.indexOf(t) >= 0) s += it.h.indexOf(t) === 0 ? 14 : 9;
        if (it.x.indexOf(t) >= 0) s += 2;
        if (!s) { all = false; break; }
        score += s;
      }
      if (all) {
        if (!it.e.h) score += 3; // page-level entries first on ties
        scored.push({ s: score, e: it.e });
      }
    }
    scored.sort(function (a, b) { return b.s - a.s; });
    results = scored.slice(0, 40).map(function (r) { return r.e; });
    sel = 0;
    if (!results.length) {
      list.innerHTML = '<li class="search-empty">No results for “' + escHtml(q) + '”.</li>';
      return;
    }
    list.innerHTML = results.map(function (r, k) {
      return '<li><a href="' + BASE + r.u + '" aria-selected="' + (k === 0) + '">' +
        '<div class="sr-top"><span class="sr-kind">' + escHtml(r.k || 'Docs') + '</span>' + escHtml(r.p) + '</div>' +
        '<div class="sr-title">' + highlight(r.h || r.p, terms) + '</div>' +
        (r.x ? '<div class="sr-text">' + highlight(snippet(r.x, terms), terms) + '</div>' : '') +
        '</a></li>';
    }).join('');
  }
  function move(d) {
    var links = $$('a', list);
    if (!links.length) return;
    sel = (sel + d + links.length) % links.length;
    links.forEach(function (a, k) { a.setAttribute('aria-selected', k === sel); });
    links[sel].scrollIntoView({ block: 'nearest' });
  }

  $$('[data-search-open]').forEach(function (b) { b.addEventListener('click', open); });
  $$('[data-search-close]', modal).forEach(function (b) { b.addEventListener('click', close); });
  input.addEventListener('input', function () { render(input.value); });
  list.addEventListener('click', function (e) { if (e.target.closest('a')) close(); });
  document.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); modal.hidden ? open() : close(); return; }
    if (e.key === '/' && modal.hidden && !/input|textarea|select/i.test(document.activeElement.tagName)) { e.preventDefault(); open(); return; }
    if (modal.hidden) return;
    if (e.key === 'Escape') close();
    else if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === 'Enter') {
      var a = $$('a', list)[sel];
      if (a) { e.preventDefault(); close(); location.href = a.href; }
    }
  });
})();
