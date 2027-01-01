/* Holiday effects, controlled from editor/editor-home.html.
   Reads homepage/holidays from the main Firebase database. With the automatic schedule on (the default,
   homepage/holidays/auto !== false) the holiday comes from SCHEDULE below and each visitor's own date;
   with it off, whichever checkbox is ticked shows.

   - Particles (confetti, eggs, stars, bats, leaves, snow) drift over every page.
   - New Year's and 4th of July: fireworks in the sky, and a burst wherever a link or button is clicked.
   - Colour swaps: the page is scanned for yellow, blue and white colours (text, backgrounds, borders),
     those elements are tagged, and each holiday recolours the tags:
       Black History Month  yellow -> red, blue -> green
       Pride Month          yellow text -> rainbow, other yellow -> red
       4th of July          yellow -> red (white inside blue cards), blue -> flag navy
       Halloween            yellow -> orange, glow on the JAE LAURENT title only
       Christmas            yellow -> red (green inside cards), blue -> white, white text -> green
   - Homepage hero (index.html): turkey (Thanksgiving), bunny (Easter) or garland (Christmas) along the bottom. */
(function () {
  /* Automatic schedule: [holiday, first day, last day] as month*100+day, both days included.
     A range whose start is after its end wraps over New Year. 229 covers leap years. */
  var SCHEDULE = [
    ['newYears', 1230, 106],
    ['blackHistoryMonth', 201, 212],
    ['valentinesDay', 213, 215],
    ['blackHistoryMonth', 216, 229],
    ['stPatricksDay', 316, 318],
    ['birthday', 421, 422],
    ['prideMonth', 601, 630],
    ['fourthOfJuly', 701, 705],
    ['halloween', 1001, 1031],
    ['thanksgiving', 1101, 1127],
    ['christmas', 1128, 1226]
  ];

  // Easter Sunday for a year (Gregorian calendar, the "Anonymous" / Meeus algorithm).
  function easterSunday(year) {
    var a = year % 19, b = Math.floor(year / 100), c = year % 100;
    var d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
    var h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
    var l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
    var month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
    return new Date(year, month - 1, day);
  }

  // Easter runs the Saturday before through the Monday after, as [first day, last day].
  function easterWindow(year) {
    var sunday = easterSunday(year);
    return [new Date(year, sunday.getMonth(), sunday.getDate() - 1), new Date(year, sunday.getMonth(), sunday.getDate() + 1)];
  }

  // True when that year's Easter days (Sat-Mon) touch the birthday (April 21-22).
  function easterMeetsBirthday(year) {
    var win = easterWindow(year);
    for (var d = new Date(win[0]); d <= win[1]; d.setDate(d.getDate() + 1)) {
      if (d.getMonth() === 3 && (d.getDate() === 21 || d.getDate() === 22)) return true;
    }
    return false;
  }

  // Every holiday scheduled for a date: usually one, or Easter and the birthday together when they overlap.
  function scheduledHolidays(date) {
    var n = (date.getMonth() + 1) * 100 + date.getDate();
    var fixed = null;
    for (var i = 0; i < SCHEDULE.length; i++) {
      var from = SCHEDULE[i][1], to = SCHEDULE[i][2];
      if (from <= to ? (n >= from && n <= to) : (n >= from || n <= to)) { fixed = SCHEDULE[i][0]; break; }
    }
    var win = easterWindow(date.getFullYear());
    var day = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    if (day >= win[0] && day <= win[1]) return fixed === 'birthday' ? ['birthday', 'easter'] : ['easter'];
    return fixed ? [fixed] : [];
  }

  // What actually shows: the schedule's pick for today, or the manual checkboxes when the schedule is off.
  function resolve(settings) {
    var result = {};
    if (settings.auto === false) {
      Object.keys(settings).forEach(function (key) { if (key !== 'auto') result[key] = settings[key]; });
    } else {
      scheduledHolidays(new Date()).forEach(function (key) { result[key] = true; });
    }
    return result;
  }

  // The editor loads this file only for the schedule.
  window.SiteHolidaySchedule = { list: SCHEDULE, today: scheduledHolidays, easterWindow: easterWindow, easterMeetsBirthday: easterMeetsBirthday };
  if (window.SITE_EFFECTS_SCHEDULE_ONLY) return;

  var HOLIDAYS_URL = 'https://mainsite-eb919-default-rtdb.firebaseio.com/homepage/holidays.json';
  var CACHE_KEY = 'site-holidays';
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var BANNERS = '.top-bar, .compact-topbar, .header-hero';
  var TITLES = '.top-bar-title, .compact-topbar-title, .header-hero .title-text, .header-hero .word-jae';
  var RECOLOR_HOLIDAYS = ['valentinesDay', 'blackHistoryMonth', 'stPatricksDay', 'prideMonth', 'fourthOfJuly', 'halloween', 'christmas'];
  var CLICK_BURST_HOLIDAYS = ['newYears', 'fourthOfJuly'];

  /* Falling/floating particles. Each holiday picks its shapes, colours and motion. */
  var PARTICLES = {
    newYears: { count: 40, motion: 'fall', colors: ['#ffd700', '#f5e6a8', '#c0c0c0', '#ffffff'], shape: 'confetti', bursts: ['#ffd700', '#ffffff', '#c0c0c0'] },
    valentinesDay: { count: 30, motion: 'fall', glyphs: ['\u2665', '\u2665', '\u2665', '\ud83c\udf6b'], colors: ['#e0143c', '#ff4d88', '#ff8fb3', '#c2185b'], size: [14, 26] },
    stPatricksDay: { count: 22, motion: 'fall', glyphs: ['\ud83c\udf40'], size: [16, 28] },
    easter: { count: 18, motion: 'fall', shape: 'egg', colors: ['#f9c6d3', '#c7e9f9', '#fff3b0', '#d4f5c9', '#e3d0fa'] },
    fourthOfJuly: { count: 26, motion: 'fall', glyphs: ['★'], colors: ['#d62828', '#ffffff', '#2a4dd6'], size: [10, 18], bursts: ['#d62828', '#ffffff', '#2a4dd6'] },
    halloween: { count: 10, motion: 'float', glyphs: ['🦇'], size: [18, 30] },
    thanksgiving: { count: 20, motion: 'fall', glyphs: ['🍂', '🍁'], size: [16, 26] },
    christmas: { count: 50, motion: 'fall', glyphs: ['❄', '•'], colors: ['#ffffff', '#e8f4ff'], size: [8, 18] }
  };

  var RED = '#e0242f';
  var VAL_RED = '#d10f3f';
  var VAL_PINK = '255,182,208'; // rgb of the pink that replaces the blue cards
  var PAT_GREEN = '#22c55e'; // text
  var PAT_CARD = '11,93,42'; // rgb of the deep green that replaces blue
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

    /* Birthday hat on the J of JAE (sizes in em so it scales with each title) */
    '.fx-hat-host{position:relative}',
    '.fx-hat{position:absolute;left:-.06em;bottom:.8em;width:.62em;height:.8em;transform:rotate(-14deg);transform-origin:50% 100%;pointer-events:none;filter:drop-shadow(0 .04em .06em rgba(0,0,0,.45))}',
    '.fx-hat svg{display:block;width:100%;height:100%}',
    ':is(.top-bar-title, .compact-topbar-title) > .fx-hat{left:-.22em;bottom:.72em;width:.95em;height:1.2em}',

    /* Greeting banner: navy and yellow like the site, so each holiday's colour swaps restyle it too */
    '.fx-banner{display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:0 72px;background:#071123;color:#ffe600;border-bottom:2px solid #ffe600;font-family:altfont,sans-serif;font-weight:800;letter-spacing:3px;text-transform:uppercase;text-align:center;white-space:nowrap;overflow:hidden;pointer-events:none}',
    '.fx-banner-hero{position:absolute;top:0;left:0;right:0;height:calc(72px + env(safe-area-inset-top, 0px));padding-top:env(safe-area-inset-top, 0px);z-index:4;font-size:clamp(14px, 2.4vw, 24px)}',
    '.fx-banner-bar{position:fixed;left:0;right:0;height:40px;z-index:19;font-size:clamp(12px, 1.8vw, 16px)}',
    /* flex-shrink:0: on pages whose body is a fixed-height flex column the browser would squash the empty spacer to nothing */
    '.fx-banner-spacer{height:40px;flex-shrink:0}',
    '.fx-banner.fx-banner-long{font-size:clamp(11px, 1.9vw, 22px);letter-spacing:1.5px;white-space:normal;line-height:1.25}',
    /* Desktop homepage: keep the title clear of the banner on short windows */
    '@media (min-width: 901px){.header-hero:has(> .fx-banner-hero){padding-top:calc(72px + env(safe-area-inset-top, 0px))}}',
    /* The Christmas top-bar garland hangs over the banner, so push the words below it */
    'html.fx-christmas .fx-banner-bar{height:58px;padding-top:18px}',
    'html.fx-christmas .fx-banner-spacer{height:58px}',
    '@media (max-width: 640px){.fx-banner{padding:0 16px;letter-spacing:1.5px}.fx-banner-hero{padding-left:72px}}',
    /* Text too long for the screen: it scrolls in from the right edge and out to the left, inside a strip
       that stops short of the homepage menu button. Reduced-motion users get wrapped text instead. */
    '.fx-banner-track{flex:1 1 auto;min-width:0;overflow:hidden;display:flex;justify-content:center}',
    '.fx-banner.fx-banner-marquee{padding-right:0;white-space:nowrap}',
    '.fx-banner-marquee .fx-banner-track{justify-content:flex-start}',
    '.fx-banner-marquee .fx-banner-track > span{flex-shrink:0;white-space:nowrap;will-change:transform;animation:fx-marquee var(--fx-mq-time, 12s) linear infinite}',
    '@keyframes fx-marquee{from{transform:translateX(var(--fx-mq-from, 100%))}to{transform:translateX(var(--fx-mq-to, -100%))}}',
    '.fx-banner.fx-banner-wrap{white-space:normal;line-height:1.25;letter-spacing:1px}',
    /* Holidays that don't recolour the site get their own banner colours */
    'html.fx-newYears .fx-banner{background:#0b0b0b!important;color:#f5c542!important;border-color:#c0c0c0!important}',
    'html.fx-easter .fx-banner{background:#e3d0fa!important;color:#6b3fa0!important;border-color:#f9c6d3!important}',
    'html.fx-thanksgiving .fx-banner{background:#4a2410!important;color:#ff9f1c!important;border-color:#c8501e!important}',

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

    /* 4th of July: yellow -> red, yellow inside blue cards -> white, blue -> flag navy */
    on('fourthOfJuly', '[data-fx-yt]', 'color:#d62828!important'),
    on('fourthOfJuly', ':is([data-fx-bb] [data-fx-yt], [data-fx-bb][data-fx-yt])', 'color:#ffffff!important'),
    on('fourthOfJuly', '[data-fx-yb]', 'background-color:rgba(214,40,40,var(--fx-yb-a,1))!important'),
    on('fourthOfJuly', '[data-fx-ybd]', 'border-color:#d62828!important'),
    on('fourthOfJuly', '[data-fx-bt]', 'color:#0a3161!important'),
    on('fourthOfJuly', '[data-fx-bb]', 'background-color:rgba(10,49,97,var(--fx-bb-a,1))!important'),
    on('fourthOfJuly', '[data-fx-bbd]', 'border-color:#0a3161!important'),

    /* Valentine's Day: yellow -> red, blue cards -> pink, glowing red title */
    on('valentinesDay', '[data-fx-yt]', 'color:' + VAL_RED + '!important'),
    on('valentinesDay', '[data-fx-yb]', 'background-color:rgba(209,15,63,var(--fx-yb-a,1))!important'),
    on('valentinesDay', '[data-fx-ybd]', 'border-color:' + VAL_RED + '!important'),
    on('valentinesDay', '[data-fx-bt]', 'color:rgb(' + VAL_PINK + ')!important'),
    on('valentinesDay', '[data-fx-bb]', 'background-color:rgba(' + VAL_PINK + ',var(--fx-bb-a,1))!important'),
    on('valentinesDay', '[data-fx-bbd]', 'border-color:rgb(' + VAL_PINK + ')!important'),
    on('valentinesDay', ':is([data-fx-bb] [data-fx-wt], [data-fx-bb][data-fx-wt])', 'color:' + VAL_RED + '!important'),
    on('valentinesDay', ':is(' + TITLES + ')', 'color:' + VAL_RED + '!important;text-shadow:0 0 10px rgba(255,30,70,.9),0 0 26px rgba(255,20,60,.6),0 0 44px rgba(255,0,50,.35)'),

    /* St. Patrick's Day: yellow text -> green, blue -> green, yellow text inside cards -> white */
    on('stPatricksDay', '[data-fx-yt]', 'color:' + PAT_GREEN + '!important'),
    on('stPatricksDay', ':is([data-fx-bb] [data-fx-yt], [data-fx-bb][data-fx-yt])', 'color:#ffffff!important'),
    on('stPatricksDay', '[data-fx-yb]', 'background-color:rgba(34,197,94,var(--fx-yb-a,1))!important'),
    on('stPatricksDay', '[data-fx-ybd]', 'border-color:' + PAT_GREEN + '!important'),
    on('stPatricksDay', '[data-fx-bt]', 'color:rgb(' + PAT_CARD + ')!important'),
    on('stPatricksDay', '[data-fx-bb]', 'background-color:rgba(' + PAT_CARD + ',var(--fx-bb-a,1))!important'),
    on('stPatricksDay', '[data-fx-bbd]', 'border-color:rgb(' + PAT_CARD + ')!important'),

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

  var HAT_SVG = '<svg viewBox="0 0 40 52" aria-hidden="true">' +
    '<defs><clipPath id="fx-hat-cone"><path d="M20 6 L4 46 Q20 51 36 46Z"/></clipPath></defs>' +
    '<path d="M20 6 L4 46 Q20 51 36 46Z" fill="#ff4d88"/>' +
    '<g clip-path="url(#fx-hat-cone)" fill="#ffe600"><path d="M0 22 L40 14 L40 20 L0 28Z"/><path d="M0 36 L40 28 L40 34 L0 42Z"/></g>' +
    '<g clip-path="url(#fx-hat-cone)" fill="#3d7bff"><circle cx="14" cy="33" r="2"/><circle cx="26" cy="21" r="1.8"/><circle cx="25" cy="42" r="2"/></g>' +
    '<path d="M3 45 Q20 52 37 45 L37 48 Q20 55 3 48Z" fill="#ffffff"/>' +
    '<circle cx="20" cy="6" r="5" fill="#ffffff"/><circle cx="18.5" cy="4.5" r="1.6" fill="#ffe9f1"/>' +
    '</svg>';

  // Party hat perched on the J: the homepage JAE, and the JAE LAURENT title in each top bar.
  function setBirthdayHats(on) {
    document.querySelectorAll('.header-hero .word-jae, .top-bar-title, .compact-topbar-title').forEach(function (title) {
      var existing = title.querySelector(':scope > .fx-hat');
      var hasText = title.textContent.trim().length > 0;
      if (on && !existing && hasText) {
        var hat = document.createElement('span');
        hat.className = 'fx-hat';
        hat.setAttribute('aria-hidden', 'true');
        hat.innerHTML = HAT_SVG;
        title.classList.add('fx-hat-host');
        title.appendChild(hat);
      } else if (!on && existing) {
        existing.remove();
        title.classList.remove('fx-hat-host');
      }
    });
  }

  // Some pages fill their title in after loading (which wipes the hat), so put it back when that happens.
  var hatQueued = false;
  new MutationObserver(function () {
    if (!active.birthday || hatQueued) return;
    hatQueued = true;
    requestAnimationFrame(function () { hatQueued = false; if (active.birthday) setBirthdayHats(true); });
  }).observe(document.documentElement, { childList: true, subtree: true });

  function heroDecor(key) {
    if (key === 'christmas') return garland(key);
    if (reduceMotion) return null;
    if (key === 'thanksgiving') return runner(key, '🦃', 46, 9, -3, 'fx-trot .32s ease-in-out infinite');
    if (key === 'easter') return runner(key, '🐇', 44, 11, -5, 'fx-hop .6s ease-out infinite');
    return null;
  }

  /* ---------- Greeting banner ---------- */

  function bannerText(key) {
    var now = new Date();
    // New Year's is usually switched on in late December, so greet the coming year then.
    var year = now.getFullYear() + (now.getMonth() === 11 ? 1 : 0);
    var text = {
      newYears: 'Happy New Year ' + year,
      valentinesDay: "Happy Valentine's Day",
      blackHistoryMonth: 'Celebrating Black History Month',
      stPatricksDay: "Happy St. Patrick's Day",
      easter: 'Happy Easter',
      birthday: 'Happy Birthday Jae Laurent',
      prideMonth: 'Happy Pride Month',
      fourthOfJuly: 'Happy 4th of July',
      halloween: 'Happy Halloween',
      thanksgiving: 'Happy Thanksgiving',
      christmas: 'Merry Christmas'
    }[key];
    return text ? '✦ ' + text + ' ✦' : '';
  }

  function placeBarBanner() {
    var banner = document.querySelector('.fx-banner-bar');
    var bar = document.querySelector('.top-bar');
    if (banner && bar) banner.style.top = bar.getBoundingClientRect().height + 'px';
  }

  // Homepage: banner across the top of the hero (the menu button sits in it).
  // Other pages: banner fixed under the top bar, with a spacer so content moves down.
  function updateBanner() {
    document.querySelectorAll('.fx-banner, .fx-banner-spacer').forEach(function (el) { el.remove(); });
    var key = Object.keys(active).filter(function (k) { return active[k] && bannerText(k); })[0];
    if (!key) return;
    var both = active.birthday && active.easter; // Easter landing on the birthday

    var banner = document.createElement('div');
    banner.className = 'fx-banner';
    banner.setAttribute('role', 'note');
    // Words in their own span (no background) so Pride can give them rainbow text.
    var words = document.createElement('span');
    words.textContent = both ? '✦ Happy Birthday Jae Laurent · Happy Easter ✦' : bannerText(key);
    var track = document.createElement('div');
    track.className = 'fx-banner-track';
    track.appendChild(words);
    banner.appendChild(track);
    if (both) banner.classList.add('fx-banner-long');

    var hero = document.querySelector('.header-hero');
    var bar = document.querySelector('.top-bar');
    if (hero) {
      banner.classList.add('fx-banner-hero');
      hero.appendChild(banner);
    } else if (bar) {
      banner.classList.add('fx-banner-bar');
      document.body.appendChild(banner);
      var spacer = document.createElement('div');
      spacer.className = 'fx-banner-spacer';
      spacer.setAttribute('aria-hidden', 'true');
      document.body.insertBefore(spacer, document.body.firstChild);
      placeBarBanner();
    }
    fitBanner();
  }

  // Scroll the banner text when it doesn't fit on one line, and always on the homepage on phones
  // (the homepage's mobile layout, 900px and below). Reduced-motion users never get the scroll.
  var homeMobile = window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;
  function fitBanner() {
    var banner = document.querySelector('.fx-banner');
    var track = banner && banner.querySelector('.fx-banner-track');
    var words = track && track.firstChild;
    if (!words) return;
    banner.classList.remove('fx-banner-marquee', 'fx-banner-wrap');
    words.style.whiteSpace = 'nowrap';
    var need = words.scrollWidth;
    words.style.whiteSpace = '';
    var fits = need <= track.clientWidth + 1;
    var always = banner.classList.contains('fx-banner-hero') && homeMobile && homeMobile.matches;
    if (fits && (!always || reduceMotion)) return;
    if (reduceMotion) { banner.classList.add('fx-banner-wrap'); return; }
    banner.classList.add('fx-banner-marquee');
    var room = track.clientWidth; // wider now: the strip runs to the right edge
    banner.style.setProperty('--fx-mq-from', room + 'px');
    banner.style.setProperty('--fx-mq-to', -need + 'px');
    banner.style.setProperty('--fx-mq-time', ((room + need) / 55).toFixed(1) + 's'); // about 55px a second
  }

  window.addEventListener('resize', function () { placeBarBanner(); fitBanner(); });
  // The banner font can finish loading after the first measurement and change the text's width
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitBanner);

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
        if (key === 'birthday') setBirthdayHats(true);
      } else {
        layer.querySelectorAll('[data-fx="' + key + '"]').forEach(function (el) { el.remove(); });
        if (box) box.querySelectorAll('[data-fx="' + key + '"]').forEach(function (el) { el.remove(); });
        if (key === 'christmas') setBarGarlands(false);
        if (key === 'birthday') setBirthdayHats(false);
      }
    });

    clearInterval(burstTimer);
    burstTimer = null;
    var colors = burstColors();
    if (colors.length && !reduceMotion) {
      burstTimer = setInterval(function () { skyFirework(colors); }, 1600);
    }
    updateBanner();
    if (anyOn(RECOLOR_HOLIDAYS)) scan();
  }

  function start() {
    var saved = {};
    try {
      var cached = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
      if (cached) { saved = cached; apply(resolve(cached)); }
    } catch (e) {}

    // Pages left open past midnight switch holidays on schedule.
    var shownFor = scheduledHolidays(new Date()).join();
    setInterval(function () {
      var now = scheduledHolidays(new Date()).join();
      if (now !== shownFor) { shownFor = now; apply(resolve(saved)); }
    }, 10 * 60 * 1000);

    fetch(HOLIDAYS_URL)
      .then(function (res) { return res.ok ? res.json() : null; })
      .then(function (settings) {
        settings = settings && typeof settings === 'object' ? settings : {};
        saved = settings;
        apply(resolve(settings));
        try { localStorage.setItem(CACHE_KEY, JSON.stringify(settings)); } catch (e) {}
      })
      .catch(function () {});
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();

/* Policy update notice for the Privacy Policy and the Terms & Conditions.
   Each page's date ("Last updated: …" / "Effective date: …") is read from the page itself, so changing that
   date is all it takes: every visitor then gets the notice once, on whichever page they open first.
   GOT IT (or a READ link) on any page hides it on every page. New visitors are only told about updates
   from the last RECENT_DAYS days; older ones are noted silently. Editor pages never show it. */
(function () {
  var DOCS = [
    { id: 'privacy', name: 'Privacy Policy', read: 'READ PRIVACY', src: '/extras/privacy.html',
      url: 'https://k1llajay.com/extras/privacy', page: /\/extras\/privacy(\.html)?$/ },
    { id: 'terms', name: 'Terms & Conditions', read: 'READ TERMS', src: '/extras/terms.html',
      url: 'https://k1llajay.com/extras/terms', page: /\/extras\/terms(\.html)?$/ }
  ];
  var SEEN_KEY = 'policy-notice-seen';          // { privacy: 'YYYY-MM-DD', terms: 'YYYY-MM-DD' }
  var OLD_PRIVACY_KEY = 'privacy-notice-seen-2027-01';
  var DATES_KEY = 'policy-notice-dates';        // this session's copy of each document's date
  var RECENT_DAYS = 90;
  var MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

  function pad(n) { return (n < 10 ? '0' : '') + n; }

  // "Last updated: January 2027" -> 2027-01-01, "Effective date: May 15, 2026" -> 2026-05-15
  function findDate(text) {
    var m = /(?:last updated|effective date)\s*:?\s*([a-z]+)\.?\s+(?:(\d{1,2}),?\s+)?(\d{4})/i.exec(text || '');
    if (!m) return '';
    var month = MONTHS.indexOf(m[1].slice(0, 3).toLowerCase());
    if (month < 0) return '';
    return m[3] + '-' + pad(month + 1) + '-' + pad(Number(m[2] || 1));
  }

  function readSeen() {
    var seen = {};
    try { seen = JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch (e) {}
    // Visitors who dismissed the first (January 2027) privacy notice have seen that version.
    try { if (!seen.privacy && localStorage.getItem(OLD_PRIVACY_KEY) === '1') seen.privacy = '2027-01-01'; } catch (e) {}
    return seen;
  }
  function markSeen(dates) {
    var seen = readSeen();
    Object.keys(dates).forEach(function (id) { if (!seen[id] || seen[id] < dates[id]) seen[id] = dates[id]; });
    try { localStorage.setItem(SEEN_KEY, JSON.stringify(seen)); } catch (e) {}
  }

  function loadDates() {
    try {
      var cached = JSON.parse(sessionStorage.getItem(DATES_KEY));
      if (cached && typeof cached === 'object') return Promise.resolve(cached);
    } catch (e) {}
    return Promise.all(DOCS.map(function (doc) {
      return fetch(doc.src, { cache: 'no-cache' })
        .then(function (res) { return res.ok ? res.text() : ''; })
        .then(function (html) { return findDate(html.replace(/<[^>]+>/g, ' ')); })
        .catch(function () { return ''; });
    })).then(function (list) {
      var dates = {};
      DOCS.forEach(function (doc, i) { if (list[i]) dates[doc.id] = list[i]; });
      try { sessionStorage.setItem(DATES_KEY, JSON.stringify(dates)); } catch (e) {}
      return dates;
    });
  }

  function start() {
    var path = location.pathname.toLowerCase();
    if (path.indexOf('/editor/') !== -1) return;

    // Opening a policy page counts as having seen that version of it.
    DOCS.forEach(function (doc) {
      if (!doc.page.test(path)) return;
      var own = findDate(document.body.innerText || document.body.textContent);
      if (own) { var d = {}; d[doc.id] = own; markSeen(d); }
    });

    loadDates().then(function (dates) {
      var seen = readSeen();
      var today = new Date();
      var quiet = {};
      var show = DOCS.filter(function (doc) {
        var date = dates[doc.id];
        if (!date || (seen[doc.id] && seen[doc.id] >= date)) return false;
        var age = (today - new Date(date + 'T00:00:00')) / 86400000;
        if (!seen[doc.id] && age > RECENT_DAYS) { quiet[doc.id] = date; return false; }
        return true;
      });
      if (Object.keys(quiet).length) markSeen(quiet);
      if (show.length) setTimeout(function () { render(show, dates); }, 800);
    });
  }

  function render(docs, dates) {
    var shown = {};
    docs.forEach(function (doc) { shown[doc.id] = dates[doc.id]; });
    function stillUnseen() {
      var seen = readSeen();
      return docs.some(function (doc) { return !seen[doc.id] || seen[doc.id] < shown[doc.id]; });
    }
    if (!stillUnseen()) return;

    var style = document.createElement('style');
    style.textContent =
      '.policy-notice{position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,0.6);backdrop-filter:blur(4px);-webkit-backdrop-filter:blur(4px);opacity:0;transition:opacity .25s ease}' +
      '.policy-notice.show{opacity:1}' +
      '.policy-box{background:#071123;color:#ffe600;border:1px solid rgba(255,230,0,0.4);border-radius:20px;padding:28px 24px;max-width:400px;width:100%;text-align:center;box-shadow:0 24px 60px rgba(0,0,0,0.6);font-family:inherit}' +
      '.policy-box h2{font-family:inherit;font-size:26px;letter-spacing:2px;margin:0 0 10px;color:#ffe600}' +
      '.policy-box p{font-size:14px;line-height:1.5;opacity:0.9;margin:0 0 20px;color:#ffe600}' +
      '.policy-actions{display:flex;gap:10px;justify-content:center;flex-wrap:wrap}' +
      '.policy-actions a,.policy-actions button{font-family:inherit;font-size:13px;letter-spacing:1px;padding:10px 18px;border-radius:24px;cursor:pointer;text-decoration:none;border:2px solid #ffe600;line-height:1.2}' +
      '.policy-actions a{background:transparent;color:#ffe600}' +
      '.policy-actions button{background:#ffe600;color:#000}';
    document.head.appendChild(style);

    var notice = document.createElement('div');
    notice.className = 'policy-notice';
    notice.setAttribute('role', 'dialog');
    notice.setAttribute('aria-modal', 'true');
    notice.setAttribute('aria-labelledby', 'policyNoticeTitle');
    var box = document.createElement('div');
    box.className = 'policy-box';
    var title = document.createElement('h2');
    title.id = 'policyNoticeTitle';
    title.textContent = docs.length > 1 ? 'POLICIES UPDATED' : docs[0].name.toUpperCase() + ' UPDATED';
    var text = document.createElement('p');
    text.textContent = 'We have updated our ' + docs.map(function (doc) { return doc.name; }).join(' and ') +
      ". Take a look to see what's changed.";
    var actions = document.createElement('div');
    actions.className = 'policy-actions';
    docs.forEach(function (doc) {
      var link = document.createElement('a');
      link.href = doc.url;
      link.textContent = doc.read;
      link.addEventListener('click', function () { markSeen(shown); });
      actions.appendChild(link);
    });
    var closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.textContent = 'GOT IT';
    actions.appendChild(closeBtn);
    box.append(title, text, actions);
    notice.appendChild(box);

    function hide() {
      markSeen(shown);
      notice.classList.remove('show');
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('storage', onStorage);
      setTimeout(function () { if (notice.parentNode) notice.parentNode.removeChild(notice); }, 250);
    }
    function onKey(e) { if (e.key === 'Escape') hide(); }
    // Dismissed in another open tab: close here too.
    function onStorage(e) { if (e.key === SEEN_KEY && !stillUnseen()) hide(); }

    closeBtn.addEventListener('click', hide);
    notice.addEventListener('click', function (e) { if (e.target === notice) hide(); });
    document.addEventListener('keydown', onKey);
    window.addEventListener('storage', onStorage);

    document.body.appendChild(notice);
    requestAnimationFrame(function () { notice.classList.add('show'); });
    closeBtn.focus();
  }

  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start);
})();
