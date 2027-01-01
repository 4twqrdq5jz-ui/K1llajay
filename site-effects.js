/* Holiday effects, switched on and off from the checkboxes in editor/editor-home.html.
   Reads homepage/holidays from the main Firebase database; several holidays can run at once.

   - Particles (confetti, eggs, stars, bats, leaves, snow) drift over every page.
   - New Year's and 4th of July: fireworks in the sky, and a burst wherever a link or button is clicked.
   - Colour swaps: the page is scanned for yellow, blue and white colours (text, backgrounds, borders),
     those elements are tagged, and each holiday recolours the tags:
       Black History Month  yellow -> red, blue -> green
       Pride Month          yellow text -> rainbow, other yellow -> red
       4th of July          yellow -> red (white inside blue cards), blue -> royal blue
       Halloween            yellow -> orange, glow on the JAE LAURENT title only
       Christmas            yellow -> red (green inside cards), blue -> white, white text -> green
   - Homepage hero (index.html): turkey (Thanksgiving), bunny (Easter) or garland (Christmas) along the bottom. */
(function () {
  var HOLIDAYS_URL = 'https://mainsite-eb919-default-rtdb.firebaseio.com/homepage/holidays.json';
  var CACHE_KEY = 'site-holidays';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var BANNERS = '.top-bar, .compact-topbar, .header-hero';
  var TITLES = '.top-bar-title, .compact-topbar-title, .header-hero .title-text, .header-hero .word-jae';
  var RECOLOR_HOLIDAYS = ['blackHistoryMonth', 'prideMonth', 'fourthOfJuly', 'halloween', 'christmas'];
  var CLICK_BURST_HOLIDAYS = ['newYears', 'fourthOfJuly'];

  /* Falling/floating particles. Each holiday picks its shapes, colours and motion. */
  var PARTICLES = {
    newYears: { count: 40, motion: 'fall', colors: ['#ffd700', '#f5e6a8', '#c0c0c0', '#ffffff'], shape: 'confetti', bursts: ['#ffd700', '#ffffff', '#c0c0c0'] },
    easter: { count: 18, motion: 'fall', shape: 'egg', colors: ['#f9c6d3', '#c7e9f9', '#fff3b0', '#d4f5c9', '#e3d0fa'] },
    fourthOfJuly: { count: 26, motion: 'fall', glyphs: ['★'], colors: ['#d62828', '#ffffff', '#2a4dd6'], size: [10, 18], bursts: ['#d62828', '#ffffff', '#2a4dd6'] },
    halloween: { count: 10, motion: 'float', glyphs: ['🦇'], size: [18, 30] },
    thanksgiving: { count: 20, motion: 'fall', glyphs: ['🍂', '🍁'], size: [16, 26] },
    christmas: { count: 50, motion: 'fall', glyphs: ['❄', '•'], colors: ['#ffffff', '#e8f4ff'], size: [8, 18] }
  };

  var RED = '#e0242f';
  var ORANGE = '#ff7a00';
  var XMAS_RED = '#d42a2a';
  var XMAS_GREEN = '#1e7b3c';
  var RAINBOW = 'linear-gradient(90deg,#ff4d4d,#ff9f1c,#ffe600,#2ecc71,#3d7bff,#b04cff)';

  function on(holiday, selector, rules) {
    return 'html.fx-' + holiday + ' ' + selector + '{' + rules + '}';
  }

  var CSS = [
    '.fx-layer{position:fixed;inset:0;overflow:hidden;pointer-events:none;z-index:40}',
    '.fx-p{position:absolute;top:-40px;line-height:1;will-change:transform;user-select:none}',
    '.fx-confetti{width:7px;height:12px;border-radius:2px}',
    '.fx-egg{width:14px;height:18px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;box-shadow:inset 0 -3px 0 rgba(0,0,0,.08)}',
    '@keyframes fx-fall{0%{transform:translate3d(0,-40px,0) rotate(0)}100%{transform:translate3d(var(--drift),110vh,0) rotate(var(--spin))}}',
    '@keyframes fx-float{0%{transform:translate3d(-10vw,0,0)}50%{transform:translate3d(50vw,-6vh,0)}100%{transform:translate3d(115vw,4vh,0)}}',
    '@keyframes fx-flap{0%,100%{scale:1 1}50%{scale:1 .6}}',
    '.fx-burst{position:absolute;width:4px;height:4px;border-radius:50%}',
    '@keyframes fx-burst{0%{transform:translate(0,0);opacity:1}100%{transform:translate(var(--bx),var(--by));opacity:0}}',

    /* Homepage hero decorations */
    '.fx-hero{position:absolute;left:0;right:0;bottom:0;height:96px;overflow:hidden;pointer-events:none;z-index:3}',
    '.fx-runner{position:absolute;bottom:6px;left:0;will-change:transform}',
    '.fx-runner span{display:block;line-height:1;will-change:transform}',
    '@keyframes fx-run{0%{transform:translateX(calc(100vw + 40px))}100%{transform:translateX(-140px)}}',
    '@keyframes fx-trot{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-6px) rotate(3deg)}}',
    '@keyframes fx-hop{0%,100%{transform:translateY(0)}40%{transform:translateY(-34px)}70%{transform:translateY(-10px)}}',
    '.fx-garland{position:absolute;left:0;right:0;bottom:-4px;height:64px;background-repeat:repeat-x;background-position:0 50%;filter:drop-shadow(0 6px 8px rgba(0,0,0,.45))}',
    '.fx-light{position:absolute;width:7px;height:7px;border-radius:50%;background:#ffd98a;box-shadow:0 0 6px 2px rgba(255,200,90,.85);animation:fx-twinkle 2.4s ease-in-out infinite}',
    '@keyframes fx-twinkle{0%,100%{opacity:1}50%{opacity:.35}}',
    '.fx-bow{position:absolute;bottom:0;width:60px;height:80px;transform:translateX(-50%);filter:drop-shadow(0 3px 3px rgba(0,0,0,.4))}',
    '.fx-bar{position:absolute;left:0;right:0;bottom:-20px;height:40px;pointer-events:none;z-index:1}',
    '.fx-bar .fx-garland{bottom:0;height:40px;background-size:75px 40px}',
    '.fx-bar .fx-light{width:5px;height:5px}',
    '.fx-bar .fx-bow{width:36px;height:48px;bottom:-6px}',
    '.fx-bar .fx-bow svg{width:36px;height:48px}',

    /* Stripes under the banners */
    on('blackHistoryMonth', ':is(' + BANNERS + ')', 'border-bottom:5px solid transparent!important;border-image:linear-gradient(90deg,#d21034 0 33.3%,#111 33.3% 66.6%,#008a3e 66.6%) 1!important'),
    on('prideMonth', ':is(' + BANNERS + ')', 'border-bottom:5px solid transparent!important;border-image:linear-gradient(90deg,#e40303,#ff8c00,#ffed00,#008026,#004dff,#750787) 1!important'),

    /* Black History Month: yellow -> red, blue -> green (same brightness) */
    on('blackHistoryMonth', '[data-fx-yt]', 'color:' + RED + '!important'),
    on('blackHistoryMonth', '[data-fx-yb]', 'background-color:rgba(224,36,47,var(--fx-yb-a,1))!important'),
    on('blackHistoryMonth', '[data-fx-ybd]', 'border-color:' + RED + '!important'),
    on('blackHistoryMonth', '[data-fx-bt]', 'color:var(--fx-bt-g)!important'),
    on('blackHistoryMonth', '[data-fx-bb]', 'background-color:var(--fx-bb-g)!important'),
    on('blackHistoryMonth', '[data-fx-bbd]', 'border-color:var(--fx-bbd-g)!important'),

    /* Pride: yellow text -> rainbow, other yellow -> red */
    on('prideMonth', ':is([data-fx-yt][data-fx-text]:not([data-fx-hasbg]), ' + TITLES + ')', 'background-image:' + RAINBOW + '!important;-webkit-background-clip:text!important;background-clip:text!important;color:transparent!important;-webkit-text-fill-color:transparent!important'),
    on('prideMonth', '[data-fx-yt][data-fx-hasbg]', 'color:#e40303!important'),
    on('prideMonth', '[data-fx-yt] :not([data-fx-yt])', '-webkit-text-fill-color:currentcolor'),
    on('prideMonth', '[data-fx-yb]', 'background-color:rgba(228,3,3,var(--fx-yb-a,1))!important'),
    on('prideMonth', '[data-fx-ybd]', 'border-color:#e40303!important'),

    /* 4th of July: yellow -> red, yellow inside blue cards -> white, blue -> royal blue */
    on('fourthOfJuly', '[data-fx-yt]', 'color:#d62828!important'),
    on('fourthOfJuly', ':is([data-fx-bb] [data-fx-yt], [data-fx-bb][data-fx-yt])', 'color:#ffffff!important'),
    on('fourthOfJuly', '[data-fx-yb]', 'background-color:rgba(214,40,40,var(--fx-yb-a,1))!important'),
    on('fourthOfJuly', '[data-fx-ybd]', 'border-color:#d62828!important'),
    on('fourthOfJuly', '[data-fx-bt]', 'color:#4169e1!important'),
    on('fourthOfJuly', '[data-fx-bb]', 'background-color:rgba(65,105,225,var(--fx-bb-a,1))!important'),
    on('fourthOfJuly', '[data-fx-bbd]', 'border-color:#4169e1!important'),

    /* Halloween: yellow -> orange, glow on the title only */
    on('halloween', '[data-fx-yt]', 'color:' + ORANGE + '!important'),
    on('halloween', '[data-fx-yb]', 'background-color:rgba(255,122,0,var(--fx-yb-a,1))!important'),
    on('halloween', '[data-fx-ybd]', 'border-color:' + ORANGE + '!important'),
    on('halloween', ':is(' + TITLES + ')', 'text-shadow:0 0 12px rgba(255,120,0,.85),0 0 28px rgba(255,80,0,.5)'),

    /* Christmas: yellow -> red, blue -> white, white text -> green, glow on the title only */
    on('christmas', '[data-fx-yt]', 'color:' + XMAS_RED + '!important'),
    on('christmas', ':is([data-fx-bb] [data-fx-yt], [data-fx-bb][data-fx-yt])', 'color:' + XMAS_GREEN + '!important'),
    on('christmas', '[data-fx-yb]', 'background-color:rgba(212,42,42,var(--fx-yb-a,1))!important'),
    on('christmas', '[data-fx-ybd]', 'border-color:' + XMAS_RED + '!important'),
    on('christmas', '[data-fx-bt]', 'color:#ffffff!important'),
    on('christmas', '[data-fx-bb]', 'background-color:rgba(255,255,255,var(--fx-bb-a,1))!important'),
    on('christmas', '[data-fx-bbd]', 'border-color:#ffffff!important'),
    on('christmas', '[data-fx-wt]', 'color:' + XMAS_GREEN + '!important'),
    on('christmas', ':is(' + TITLES + ')', 'text-shadow:0 0 10px rgba(255,255,255,.7),0 0 22px rgba(255,255,255,.35)'),

    on('newYears', ':is(' + TITLES + ')', 'text-shadow:0 0 12px rgba(255,215,0,.7)')
  ].join('\n');

  var layer = null;
  var burstTimer = null;
  var active = {};

  function rand(min, max) { return min + Math.random() * (max - min); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }
  function anyOn(list) { return list.some(function (key) { return active[key]; }); }

  function ensureLayer() {
    if (!document.getElementById('fx-style')) {
      var style = document.createElement('style');
      style.id = 'fx-style';
      style.textContent = CSS;
      document.head.appendChild(style);
    }
    if (!layer) {
      layer = document.createElement('div');
      layer.className = 'fx-layer';
      layer.setAttribute('aria-hidden', 'true');
      document.body.appendChild(layer);
    }
  }

  /* ---------- Particles ---------- */

  function makeParticle(key, cfg) {
    var el = document.createElement('span');
    el.className = 'fx-p';
    el.dataset.fx = key;
    if (cfg.shape === 'confetti' || cfg.shape === 'egg') {
      el.classList.add('fx-' + cfg.shape);
      el.style.background = pick(cfg.colors);
    } else {
      el.textContent = pick(cfg.glyphs);
      el.style.fontSize = rand(cfg.size[0], cfg.size[1]).toFixed(0) + 'px';
      if (cfg.colors) el.style.color = pick(cfg.colors);
    }
    var duration;
    if (cfg.motion === 'float') {
      duration = rand(14, 26);
      el.style.left = '0';
      el.style.top = rand(8, 70).toFixed(1) + 'vh';
      el.style.animation = 'fx-float ' + duration + 's linear ' + (-rand(0, duration)).toFixed(1) + 's infinite, fx-flap .35s ease-in-out infinite';
    } else {
      duration = rand(7, 16);
      el.style.left = rand(0, 100).toFixed(1) + 'vw';
      el.style.opacity = rand(0.6, 1).toFixed(2);
      el.style.setProperty('--drift', rand(-12, 12).toFixed(1) + 'vw');
      el.style.setProperty('--spin', rand(-360, 360).toFixed(0) + 'deg');
      el.style.animation = 'fx-fall ' + duration + 's linear ' + (-rand(0, duration)).toFixed(1) + 's infinite';
    }
    return el;
  }

  /* ---------- Fireworks ---------- */

  // x and y are pixels in the viewport.
  function firework(colors, x, y, dots) {
    if (!layer || document.hidden) return;
    dots = dots || 24;
    for (var i = 0; i < dots; i++) {
      var dot = document.createElement('span');
      var angle = (Math.PI * 2 * i) / dots;
      var dist = rand(50, 110);
      var color = pick(colors);
      dot.className = 'fx-burst';
      dot.style.left = x + 'px';
      dot.style.top = y + 'px';
      dot.style.background = color;
      dot.style.boxShadow = '0 0 6px ' + color;
      dot.style.setProperty('--bx', (Math.cos(angle) * dist).toFixed(0) + 'px');
      dot.style.setProperty('--by', (Math.sin(angle) * dist).toFixed(0) + 'px');
      dot.style.animation = 'fx-burst 1.1s ease-out forwards';
      dot.addEventListener('animationend', function () { this.remove(); });
      layer.appendChild(dot);
    }
  }

  function skyFirework(colors) {
    firework(colors, rand(0.1, 0.9) * window.innerWidth, rand(0.1, 0.45) * window.innerHeight);
  }

  function burstColors() {
    var colors = [];
    CLICK_BURST_HOLIDAYS.forEach(function (key) {
      if (active[key]) colors = colors.concat(PARTICLES[key].bursts);
    });
    return colors;
  }

  // Burst where a link or button is clicked; same-tab links wait a moment so the burst is seen.
  document.addEventListener('click', function (event) {
    if (reduceMotion || !anyOn(CLICK_BURST_HOLIDAYS)) return;
    var target = event.target.closest && event.target.closest('a, button');
    if (!target) return;
    var x = event.clientX, y = event.clientY;
    if (!x && !y) { // keyboard "click": use the element's centre
      var rect = target.getBoundingClientRect();
      x = rect.left + rect.width / 2;
      y = rect.top + rect.height / 2;
    }
    firework(burstColors(), x, y, 28);

    var href = target.tagName === 'A' ? target.getAttribute('href') : null;
    var sameTab = !target.target || target.target === '_self';
    if (href && href.charAt(0) !== '#' && !/^(javascript|mailto|tel):/i.test(href) && sameTab &&
        !target.hasAttribute('download') && !event.defaultPrevented && event.button === 0 &&
        !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
      event.preventDefault();
      var url = target.href;
      setTimeout(function () { window.location.href = url; }, 450);
    }
  }, true);

  /* ---------- Colour scan ---------- */

  var scanned = new WeakSet();
  var scanTimer = null;

  function parseColor(value) {
    var m = /rgba?\(([^)]+)\)/.exec(value || '');
    if (!m) return null;
    var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function isYellow(c) { return c && c.a > 0.05 && c.r >= 200 && c.g >= 170 && c.b <= 120 && c.r - c.b > 100; }
  function isBlue(c) { return c && c.a > 0.05 && c.b > c.r + 10 && c.b >= c.g + 8; }
  function isWhite(c) { return c && c.a > 0.3 && c.r >= 235 && c.g >= 235 && c.b >= 235; }
  // Swap green and blue channels: navy becomes a dark green of the same brightness.
  function toGreen(c) { return 'rgba(' + c.r + ',' + c.b + ',' + c.g + ',' + c.a + ')'; }

  function borderColor(style) {
    var sides = ['Top', 'Right', 'Bottom', 'Left'];
    for (var i = 0; i < sides.length; i++) {
      if (parseFloat(style['border' + sides[i] + 'Width']) > 0) {
        var c = parseColor(style['border' + sides[i] + 'Color']);
        if (c && c.a > 0.05) return c;
      }
    }
    return null;
  }

  // True when the element itself holds visible text (not only child elements).
  // Pride's rainbow text replaces the background, so it must never touch image layers like the hero photo.
  function hasOwnText(el) {
    for (var n = el.firstChild; n; n = n.nextSibling) {
      if (n.nodeType === 3 && n.nodeValue.trim()) return true;
    }
    return false;
  }

  // Read an element's original colours (called while the holiday recolouring is switched off).
  function readColors(el) {
    var style = getComputedStyle(el);
    var bg = parseColor(style.backgroundColor);
    return {
      el: el,
      text: parseColor(style.color),
      bg: bg,
      border: borderColor(style),
      hasBg: (bg && bg.a > 0.05) || style.backgroundImage !== 'none',
      hasText: hasOwnText(el)
    };
  }

  function tag(info) {
    var el = info.el, d = el.dataset;
    if (isYellow(info.text)) {
      d.fxYt = '';
      if (info.hasBg) d.fxHasbg = '';
      if (info.hasText) d.fxText = '';
    } else if (isBlue(info.text)) {
      d.fxBt = '';
      el.style.setProperty('--fx-bt-g', toGreen(info.text));
    } else if (isWhite(info.text)) {
      d.fxWt = '';
    }
    if (isYellow(info.bg)) {
      d.fxYb = '';
      el.style.setProperty('--fx-yb-a', info.bg.a);
    } else if (isBlue(info.bg)) {
      d.fxBb = '';
      el.style.setProperty('--fx-bb-g', toGreen(info.bg));
      el.style.setProperty('--fx-bb-a', info.bg.a);
    }
    if (isYellow(info.border)) {
      d.fxYbd = '';
    } else if (isBlue(info.border)) {
      d.fxBbd = '';
      el.style.setProperty('--fx-bbd-g', toGreen(info.border));
    }
  }

  function scan() {
    scanTimer = null;
    if (!anyOn(RECOLOR_HOLIDAYS)) return;
    var pending = [];
    var all = document.body.getElementsByTagName('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (scanned.has(el)) continue;
      scanned.add(el);
      if (!el.closest('.fx-layer, .fx-hero, .fx-bar, script, style, svg')) pending.push(el);
    }
    if (!pending.length) return;

    // Switch recolouring off while reading, so children see their original (inherited) colours,
    // not colours a holiday already applied to their parent.
    var root = document.documentElement;
    var activeRecolor = RECOLOR_HOLIDAYS.filter(function (key) { return root.classList.contains('fx-' + key); });
    activeRecolor.forEach(function (key) { root.classList.remove('fx-' + key); });
    var infos = pending.map(readColors);
    activeRecolor.forEach(function (key) { root.classList.add('fx-' + key); });
    infos.forEach(tag);
  }

  function scheduleScan() {
    if (!scanTimer) scanTimer = setTimeout(scan, 250);
  }

  // Firebase content arrives after load: scan new elements as they appear (ignoring our own effects).
  new MutationObserver(function (mutations) {
    if (!anyOn(RECOLOR_HOLIDAYS)) return;
    var needScan = false;
    for (var i = 0; i < mutations.length; i++) {
      var t = mutations[i].target;
      if (!t.closest || t.closest('.fx-layer, .fx-hero, .fx-bar')) continue;
      needScan = true;
      // Text filled in after the scan (e.g. the release title from Firebase): mark it as text now.
      if (t.dataset && t.dataset.fxYt !== undefined && t.dataset.fxText === undefined && hasOwnText(t)) {
        t.dataset.fxText = '';
      }
    }
    if (needScan) scheduleScan();
  }).observe(document.body, { childList: true, subtree: true });

  /* ---------- Homepage hero decorations ---------- */

  function heroBox() {
    var hero = document.querySelector('.header-hero');
    if (!hero) return null;
    var box = hero.querySelector('.fx-hero');
    if (!box) {
      box = document.createElement('div');
      box.className = 'fx-hero';
      box.setAttribute('aria-hidden', 'true');
      hero.appendChild(box);
    }
    return box;
  }

  function runner(key, emoji, size, runSeconds, delay, stepAnim) {
    var wrap = document.createElement('div');
    wrap.className = 'fx-runner';
    wrap.dataset.fx = key;
    wrap.style.animation = 'fx-run ' + runSeconds + 's linear ' + delay + 's infinite';
    var inner = document.createElement('span');
    inner.textContent = emoji;
    inner.style.fontSize = size + 'px';
    inner.style.animation = stepAnim;
    wrap.appendChild(inner);
    return wrap;
  }

  function pineTile() {
    var greens = ['#1f4d2b', '#2a6437', '#336f3f', '#3f7f49', '#24552f', '#4a8a52'];
    var lines = '';
    for (var i = 0; i < 160; i++) {
      // Needles cluster in the middle so the garland has a soft, uneven edge.
      var y = 32 + (Math.random() + Math.random() + Math.random() - 1.5) * 22;
      var x = Math.random() * 120;
      var len = 9 + Math.random() * 9;
      var ang = (Math.random() * 140 + 20) * Math.PI / 180 * (Math.random() < 0.5 ? 1 : -1);
      var x2 = x + Math.cos(ang) * len, y2 = y + Math.sin(ang) * len;
      lines += '<line x1="' + x.toFixed(1) + '" y1="' + y.toFixed(1) + '" x2="' + x2.toFixed(1) + '" y2="' + y2.toFixed(1) +
        '" stroke="' + greens[i % greens.length] + '"/>';
    }
    var svg = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="64"><g stroke-width="3" stroke-linecap="round">' + lines + '</g></svg>';
    return 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
  }
  var PINE_TILES = pineTile() + ', ' + pineTile();

  var BOW_SVG = '<svg viewBox="0 0 60 80" width="60" height="80" aria-hidden="true">' +
    '<path d="M28 24 L17 58 L23 54 L26 63 L31 26Z" fill="#8f0d16"/>' +
    '<path d="M32 24 L43 58 L37 54 L34 63 L29 26Z" fill="#8f0d16"/>' +
    '<path d="M30 22 C18 4 1 7 4 20 C6 32 22 30 30 24Z" fill="#b5121b"/>' +
    '<path d="M30 22 C42 4 59 7 56 20 C54 32 38 30 30 24Z" fill="#b5121b"/>' +
    '<path d="M30 22 C22 12 10 12 10 19" fill="none" stroke="#d8323c" stroke-width="2" opacity=".7"/>' +
    '<ellipse cx="30" cy="23" rx="6" ry="5" fill="#d11a26"/>' +
    '<path d="M30 38 c-6 0 -8 6 -8 12 l-2.5 4 h21 l-2.5 -4 c0 -6 -2 -12 -8 -12z" fill="#d9ab3e"/>' +
    '<path d="M25 44 c1 -3 3 -4 5 -4" fill="none" stroke="#f3d27a" stroke-width="1.6"/>' +
    '<circle cx="30" cy="56" r="2.6" fill="#9b7118"/>' +
    '</svg>';

  function garland(key, small) {
    var g = document.createElement('div');
    g.className = 'fx-garland';
    g.dataset.fx = key;
    g.style.backgroundImage = PINE_TILES;
    g.style.backgroundPosition = '0 50%, 60px 50%';
    var width = window.innerWidth;
    for (var x = 14; x < width; x += 34 + Math.random() * 16) {
      var light = document.createElement('span');
      light.className = 'fx-light';
      light.style.left = x.toFixed(0) + 'px';
      light.style.top = (small ? 10 + Math.random() * 18 : 18 + Math.random() * 26).toFixed(0) + 'px';
      light.style.animationDelay = (-Math.random() * 2.4).toFixed(2) + 's';
      g.appendChild(light);
    }
    var bows = Math.max(3, Math.round(width / (small ? 260 : 300)));
    for (var i = 0; i < bows; i++) {
      var bow = document.createElement('div');
      bow.className = 'fx-bow';
      bow.style.left = (((i + 0.5) / bows) * 100).toFixed(2) + '%';
      bow.innerHTML = BOW_SVG;
      g.appendChild(bow);
    }
    return g;
  }

  // Christmas garland along the bottom of every top bar.
  function setBarGarlands(on) {
    document.querySelectorAll('.top-bar, .compact-topbar').forEach(function (bar) {
      var existing = bar.querySelector(':scope > .fx-bar');
      if (on && !existing) {
        var box = document.createElement('div');
        box.className = 'fx-bar';
        box.setAttribute('aria-hidden', 'true');
        box.appendChild(garland('christmas', true));
        bar.appendChild(box);
      } else if (!on && existing) {
        existing.remove();
      }
    });
  }

  function heroDecor(key) {
    if (key === 'christmas') return garland(key);
    if (reduceMotion) return null;
    if (key === 'thanksgiving') return runner(key, '🦃', 46, 9, -3, 'fx-trot .32s ease-in-out infinite');
    if (key === 'easter') return runner(key, '🐇', 44, 11, -5, 'fx-hop .6s ease-out infinite');
    return null;
  }

  /* ---------- Apply settings ---------- */

  function apply(settings) {
    settings = settings || {};
    ensureLayer();
    var root = document.documentElement;
    var previous = active;
    active = settings;

    Object.keys(Object.assign({}, previous, settings)).forEach(function (key) {
      var isOn = Boolean(settings[key]);
      var wasOn = Boolean(previous[key]);
      root.classList.toggle('fx-' + key, isOn);
      if (isOn === wasOn) return;

      var box = heroBox();
      if (isOn) {
        var cfg = PARTICLES[key];
        if (cfg && !reduceMotion) {
          var count = window.innerWidth < 700 ? Math.ceil(cfg.count / 2) : cfg.count; // fewer on phones
          for (var i = 0; i < count; i++) layer.appendChild(makeParticle(key, cfg));
        }
        var decor = box && heroDecor(key);
        if (decor) box.appendChild(decor);
        if (key === 'christmas') setBarGarlands(true);
      } else {
        layer.querySelectorAll('[data-fx="' + key + '"]').forEach(function (el) { el.remove(); });
        if (box) box.querySelectorAll('[data-fx="' + key + '"]').forEach(function (el) { el.remove(); });
        if (key === 'christmas') setBarGarlands(false);
      }
    });

    clearInterval(burstTimer);
    burstTimer = null;
    var colors = burstColors();
    if (colors.length && !reduceMotion) {
      burstTimer = setInterval(function () { skyFirework(colors); }, 1600);
    }
    if (anyOn(RECOLOR_HOLIDAYS)) scan();
  }

  function start() {
    try {
      var cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached) apply(cached);
    } catch (e) {}

    fetch(HOLIDAYS_URL)
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (settings) {
        settings = settings && typeof settings === 'object' ? settings : {};
        apply(settings);
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(settings)); } catch (e) {}
      })
      .catch(function () {});
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
