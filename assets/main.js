/* EdNovas云 首页脚本：菜单、航班屏翻牌、套餐切换、进场动画。不依赖任何外部库。 */
(function () {
  'use strict';
  var doc = document, root = doc.documentElement, win = window;
  // 系统开了“减少动画”就不翻牌；链接加 ?motion=1 可以强制打开，方便检查
  var reduce = !/[?&]motion=1\b/.test(win.location.search) && !!(win.matchMedia && win.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var EASE = 'cubic-bezier(.22,1,.36,1)';
  var hasIO = 'IntersectionObserver' in win;

  function $(s, c) { return (c || doc).querySelector(s); }
  function $$(s, c) { return Array.prototype.slice.call((c || doc).querySelectorAll(s)); }

  root.classList.add('ready');

  /* 手机菜单 */
  (function () {
    var btn = $('.menu-toggle'), panel = $('#mnav');
    if (!btn || !panel) return;
    function set(open) {
      btn.setAttribute('aria-expanded', open ? 'true' : 'false');
      btn.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单');
      panel.classList.toggle('open', open);
      root.classList.toggle('lock', open);
    }
    btn.addEventListener('click', function () { set(btn.getAttribute('aria-expanded') !== 'true'); });
    panel.addEventListener('click', function (e) { if (e.target.closest('a')) set(false); });
    doc.addEventListener('keydown', function (e) { if (e.key === 'Escape') set(false); });
    win.addEventListener('resize', function () { if (win.innerWidth > 899) set(false); });
  })();

  /* 导航高亮当前所在的一节 */
  (function () {
    var links = $$('.nav-links a[href^="#"], .mnav > a[href^="#"]');
    if (!hasIO || !links.length) return;
    var byId = {};
    links.forEach(function (a) {
      var id = a.getAttribute('href').slice(1);
      (byId[id] = byId[id] || []).push(a);
    });
    function mark(id) {
      links.forEach(function (a) { a.removeAttribute('aria-current'); });
      (byId[id] || []).forEach(function (a) { a.setAttribute('aria-current', 'true'); });
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) mark(en.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    ['top', 'out', 'back', 'map', 'pricing', 'perks', 'help', 'faq'].forEach(function (id) {
      var el = doc.getElementById(id);
      if (el) io.observe(el);
    });
  })();

  /* 进场：每节只出现一次 */
  (function () {
    var els = $$('.reveal');
    if (!hasIO) { els.forEach(function (el) { el.classList.add('in'); }); return; }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    els.forEach(function (el) { io.observe(el); });
  })();

  /* 通用的选项卡：左右方向键切换 */
  function tabs(list, onChange) {
    var btns = $$('[role="tab"]', list);
    function select(btn, focus, byUser) {
      btns.forEach(function (b) {
        var on = b === btn;
        b.setAttribute('aria-selected', on ? 'true' : 'false');
        b.tabIndex = on ? 0 : -1;
        var p = doc.getElementById(b.getAttribute('aria-controls'));
        if (p) p.hidden = !on;
      });
      if (focus) btn.focus();
      if (onChange) onChange(btn, !!byUser);
    }
    btns.forEach(function (b, i) {
      b.addEventListener('click', function () { select(b, false, true); });
      b.addEventListener('keydown', function (e) {
        var d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
        if (!d) return;
        e.preventDefault();
        select(btns[(i + d + btns.length) % btns.length], true, true);
      });
    });
    return { select: select, btns: btns };
  }

  /* 航班屏：出发（出国倍率）和到达（回国延迟）来回翻牌 */
  (function () {
    var board = $('#board');
    if (!board) return;
    var rows = $$('.b-row', board);
    var heads = $$('.b-cols span', board);
    var clock = $('[data-clock]', board);
    // 每列几块翻牌：中文版 3,3,5；英文版第一列是文字地名，写成 0,3,5
    var W = (board.getAttribute('data-w') || '3,3,5').split(',').map(Number);
    var sets = {};
    $$('.b-panel', board).forEach(function (p) {
      sets[p.id] = {
        cols: (p.getAttribute('data-cols') || '').split('|'),
        rows: $$('li[data-c]', p).map(function (li) { return li.getAttribute('data-c').split('|'); })
      };
    });
    var cjkPool = [];
    Object.keys(sets).forEach(function (k) {
      sets[k].rows.forEach(function (r) { Array.from(r[0]).forEach(function (ch) { if (cjkPool.indexOf(ch) < 0) cjkPool.push(ch); }); });
    });
    var latin = 'ABCDEFGHJKLMNPRSTUVWXYZ0123456789';

    function cells(r) {
      function pad(s, n, right) {
        var a = Array.from(s || '');
        while (a.length < n) right ? a.unshift(' ') : a.push(' ');
        return a.slice(0, n);
      }
      return (W[0] ? pad(r[0], W[0]) : []).concat(pad(r[1], W[1]), pad(r[2], W[2], true));
    }
    function setName(row, text, animate) {
      var el = $('.b-name', row);
      if (!el || el.textContent === text) return;
      el.textContent = text;
      if (animate && !reduce && el.animate) el.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 400, easing: EASE });
    }
    function rnd(pool) { return pool[Math.floor(Math.random() * pool.length)]; }
    function setText(t, ch) { t.textContent = ch === ' ' ? '' : ch; }

    // 一块牌子翻到 ch；mid 是中途先翻过的随机字，像真的翻牌屏
    function flip(t, ch, delay, mid) {
      var seq = t._seq = (t._seq || 0) + 1;
      t._target = ch;
      if (t._anim) { t._anim.cancel(); t._anim = null; }
      if ((t.textContent || ' ') === ch && mid == null) return;
      if (reduce || !t.animate) { setText(t, ch); return; }
      var down = t.animate(
        [{ transform: 'perspective(200px) rotateX(0deg)', opacity: 1 }, { transform: 'perspective(200px) rotateX(-90deg)', opacity: 0.5 }],
        { duration: 110, delay: delay, easing: 'cubic-bezier(.4,0,1,1)', fill: 'forwards' });
      t._anim = down;
      down.onfinish = function () {
        if (t._seq !== seq) return;
        setText(t, mid != null ? mid : ch);
        down.cancel();
        var up = t.animate(
          [{ transform: 'perspective(200px) rotateX(90deg)', opacity: 0.5 }, { transform: 'perspective(200px) rotateX(0deg)', opacity: 1 }],
          { duration: mid != null ? 110 : 240, easing: mid != null ? 'cubic-bezier(0,0,.6,1)' : EASE });
        t._anim = up;
        up.onfinish = function () {
          if (t._seq !== seq) return;
          t._anim = null;
          if (mid != null) flip(t, ch, 0, null);
        };
      };
    }

    // 兜底：浏览器卡住不出帧时（后台标签页、省电模式），动画可能停在半路，过一会儿直接摆正
    var settleTimer = null;
    function settle() {
      rows.forEach(function (row) {
        $$('.t', row).forEach(function (t) {
          if (t._target == null) return;
          t._seq = (t._seq || 0) + 1;
          if (t._anim) { t._anim.cancel(); t._anim = null; }
          setText(t, t._target);
        });
      });
    }
    function settleLater() { clearTimeout(settleTimer); settleTimer = setTimeout(settle, 2500); }

    function render(id, animate) {
      var set = sets[id];
      if (!set) return;
      if (animate) settleLater();
      heads.forEach(function (h, i) { h.textContent = set.cols[i] || ''; });
      rows.forEach(function (row, ri) {
        var target = cells(set.rows[ri] || ['', '', '']);
        setName(row, (set.rows[ri] || [''])[0], animate);
        $$('.t', row).forEach(function (t, ci) {
          if (!animate) { setText(t, target[ci]); return; }
          var ch = target[ci];
          var mid = ch === ' ' ? null : (ci < W[0] ? rnd(cjkPool) : rnd(latin));
          flip(t, ch, ri * 70 + ci * 22, mid);
        });
      });
    }

    var list = $('.board-tabs', board);
    var current = 'bp-out';
    var userPicked = false;
    var visible = false, timer = null;
    var ctl = tabs(list, function (btn, byUser) {
      var id = btn.getAttribute('aria-controls');
      if (byUser) { userPicked = true; clearTimeout(timer); }
      if (id === current) return;
      current = id;
      render(id, true);
    });

    // 自动轮换：看得见、页面在前台、用户没点过时才转（到点时再查一次，用户刚点过就不转）
    function canRotate() { return !reduce && !userPicked && visible && !doc.hidden; }
    function schedule() {
      clearTimeout(timer);
      if (!canRotate()) return;
      timer = setTimeout(function () {
        if (!canRotate()) return;
        var next = ctl.btns.filter(function (b) { return b.getAttribute('aria-controls') !== current; })[0];
        if (next) ctl.select(next, false);
        schedule();
      }, 6000);
    }
    if (hasIO) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; schedule(); }, { threshold: 0.4 }).observe(board);
    }
    doc.addEventListener('visibilitychange', schedule);

    // 北京时间
    var fmt = null;
    try { fmt = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hour12: false }); } catch (e) {}
    function tick() { if (clock && fmt) clock.textContent = fmt.format(new Date()); }
    tick();
    setInterval(tick, 15000);

    // 第一次出现时整屏翻一遍
    if (!reduce && hasIO) {
      var first = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting) return;
        first.disconnect();
        settleLater();
        rows.forEach(function (row) { $$('.t', row).forEach(function (t) { t.dataset.v = t.textContent || ' '; t.textContent = ''; }); });
        rows.forEach(function (row, ri) {
          $$('.t', row).forEach(function (t, ci) {
            var ch = t.dataset.v;
            if (ch === ' ') return;
            flip(t, ch, 200 + ri * 70 + ci * 22, ci < W[0] ? rnd(cjkPool) : rnd(latin));
          });
        });
      }, { threshold: 0.3 });
      first.observe(board);
    }
  })();

  /* 套餐：国内 / 海外切换，底下按钮跟着换链接 */
  (function () {
    var list = $('.seg');
    var cta = $('[data-fare-cta]');
    if (!list) return;
    var ctl = tabs(list, function (btn) {
      var p = doc.getElementById(btn.getAttribute('aria-controls'));
      if (cta && p && p.getAttribute('data-href')) cta.href = p.getAttribute('data-href');
    });
    // 海外时区默认打开海外套餐
    if (root.classList.contains('tz-intl') && ctl.btns[1]) ctl.select(ctl.btns[1], false);
  })();

  /* 大字承诺：滚动时一个词一个词亮起来 */
  (function () {
    var box = $('.tl');
    if (!box) return;
    var words = $$('.tl-text .w', box);
    if (reduce || !hasIO) { words.forEach(function (w) { w.classList.add('on'); }); return; }
    var lit = 0, ticking = false, on = false;
    function update() {
      ticking = false;
      var r = box.getBoundingClientRect(), vh = win.innerHeight;
      var p = (vh * 0.85 - r.top) / (vh * 0.45);
      var n = Math.max(lit, Math.round(Math.max(0, Math.min(1, p)) * words.length));
      for (var i = lit; i < n; i++) words[i].classList.add('on');
      lit = n;
      if (lit >= words.length) stop();
    }
    function onScroll() { if (!ticking) { ticking = true; win.requestAnimationFrame(update); } }
    function stop() { if (on) { on = false; win.removeEventListener('scroll', onScroll); } }
    var io = new IntersectionObserver(function (en) {
      if (en[0].isIntersecting && lit < words.length) {
        if (!on) { on = true; win.addEventListener('scroll', onScroll, { passive: true }); }
        update();
      } else { stop(); }
    });
    io.observe(box);
  })();

  /* 节点地图：点按钮才把地图嵌进来 */
  $$('[data-map-load]').forEach(function (b) {
    b.addEventListener('click', function () {
      var box = b.closest('[data-map]');
      if (!box || box.classList.contains('loaded')) return;
      var f = doc.createElement('iframe');
      f.src = 'https://map.ednovas.xyz/';
      f.title = 'EdNovas云 节点地图';
      f.setAttribute('allow', 'fullscreen');
      box.appendChild(f);
      box.classList.add('loaded');
      f.focus();
    });
  });

  /* “在线客服”：网页客服加载了就直接打开，否则去 Telegram */
  $$('[data-open-chat]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      var c = win.$crisp;
      if (c && typeof c.push === 'function') {
        e.preventDefault();
        c.push(['do', 'chat:show']);
        c.push(['do', 'chat:open']);
      }
    });
  });
})();
