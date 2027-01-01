/* Holiday effects, switched on and off from the checkboxes in editor/editor-home.html.
   Reads homepage/holidays from the main Firebase database; several holidays can run at once. */
(function () {
  var HOLIDAYS_URL = 'https://mainsite-eb919-default-rtdb.firebaseio.com/homepage/holidays.json';
  var CACHE_KEY = 'site-holidays';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var BANNERS = '.top-bar, .compact-topbar, .header-hero';
  var TITLES = '.top-bar-title, .compact-topbar-title, .header-hero .title-text, .header-hero .word-jae';

  /* Falling/floating particles. Each holiday picks its shapes, colours and motion. */
  var PARTICLES = {
    newYears: { count: 40, motion: 'fall', colors: ['#ffd700', '#f5e6a8', '#c0c0c0', '#ffffff'], shape: 'confetti', bursts: ['#ffd700', '#ffffff', '#c0c0c0'] },
    easter: { count: 18, motion: 'fall', shape: 'egg', colors: ['#f9c6d3', '#c7e9f9', '#fff3b0', '#d4f5c9', '#e3d0fa'] },
    fourthOfJuly: { count: 26, motion: 'fall', glyphs: ['★'], colors: ['#d62828', '#ffffff', '#2a4dd6'], size: [10, 18], bursts: ['#d62828', '#ffffff', '#2a4dd6'] },
    halloween: { count: 10, motion: 'float', glyphs: ['🦇'], size: [18, 30] },
    thanksgiving: { count: 20, motion: 'fall', glyphs: ['🍂', '🍁'], size: [16, 26] },
    christmas: { count: 50, motion: 'fall', glyphs: ['❄', '•'], colors: ['#ffffff', '#e8f4ff'], size: [8, 18] }
  };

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
    /* Stripes under the banners */
    'html.fx-blackHistoryMonth :is(' + BANNERS + '){border-bottom:5px solid transparent!important;border-image:linear-gradient(90deg,#d21034 0 33.3%,#111 33.3% 66.6%,#008a3e 66.6%) 1!important}',
    'html.fx-prideMonth :is(' + BANNERS + '){border-bottom:5px solid transparent!important;border-image:linear-gradient(90deg,#e40303,#ff8c00,#ffed00,#008026,#004dff,#750787) 1!important}',
    'html.fx-prideMonth :is(' + TITLES + '){background:linear-gradient(90deg,#ff4d4d,#ff9f1c,#ffe600,#2ecc71,#3d7bff,#b04cff);-webkit-background-clip:text;background-clip:text;color:transparent!important;-webkit-text-fill-color:transparent}',
    'html.fx-halloween :is(' + TITLES + '){text-shadow:0 0 12px rgba(255,120,0,.85),0 0 28px rgba(255,80,0,.5)}',
    'html.fx-halloween :is(' + BANNERS + '){box-shadow:inset 0 -40px 60px -30px rgba(255,100,0,.45)}',
    'html.fx-christmas :is(' + TITLES + '){text-shadow:0 0 10px rgba(255,255,255,.6)}',
    'html.fx-newYears :is(' + TITLES + '){text-shadow:0 0 12px rgba(255,215,0,.7)}'
  ].join('\n');

  var layer = null;
  var burstTimer = null;
  var active = {};

  function rand(min, max) { return min + Math.random() * (max - min); }
  function pick(list) { return list[Math.floor(Math.random() * list.length)]; }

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

  function firework(colors) {
    if (!layer || document.hidden) return;
    var x = rand(10, 90), y = rand(10, 45);
    for (var i = 0; i < 24; i++) {
      var dot = document.createElement('span');
      var angle = (Math.PI * 2 * i) / 24;
      var dist = rand(50, 110);
      dot.className = 'fx-burst';
      dot.style.left = x + 'vw';
      dot.style.top = y + 'vh';
      dot.style.background = pick(colors);
      dot.style.boxShadow = '0 0 6px ' + dot.style.background;
      dot.style.setProperty('--bx', (Math.cos(angle) * dist).toFixed(0) + 'px');
      dot.style.setProperty('--by', (Math.sin(angle) * dist).toFixed(0) + 'px');
      dot.style.animation = 'fx-burst 1.1s ease-out forwards';
      dot.addEventListener('animationend', function () { this.remove(); });
      layer.appendChild(dot);
    }
  }

  function apply(settings) {
    settings = settings || {};
    ensureLayer();
    var root = document.documentElement;
    var burstColors = [];

    Object.keys(Object.assign({}, active, settings)).forEach(function (key) {
      var on = Boolean(settings[key]);
      root.classList.toggle('fx-' + key, on);
      var cfg = PARTICLES[key];
      if (!cfg) return;
      var wasOn = Boolean(active[key]);
      if (on && !wasOn && !reduceMotion) {
        // Fewer particles on phones.
        var count = window.innerWidth < 700 ? Math.ceil(cfg.count / 2) : cfg.count;
        for (var i = 0; i < count; i++) layer.appendChild(makeParticle(key, cfg));
      } else if (!on && wasOn) {
        layer.querySelectorAll('[data-fx="' + key + '"]').forEach(function (el) { el.remove(); });
      }
      if (on && cfg.bursts) burstColors = burstColors.concat(cfg.bursts);
    });

    clearInterval(burstTimer);
    burstTimer = null;
    if (burstColors.length && !reduceMotion) {
      burstTimer = setInterval(function () { firework(burstColors); }, 1600);
    }
    active = settings;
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
