/* Shared top-bar banner: uses the homepage hero image set in editor/edit-homepage.html.
   Falls back to the page's CSS background (images/IMG_4619.png) when no hero image is set. */
(function () {
  var HERO_URL = 'https://mainsite-eb919-default-rtdb.firebaseio.com/homepage/imageData/heroBackground.json';
  var CACHE_KEY = 'site-banner-hero';

  function apply(src) {
    document.querySelectorAll('.top-bar').forEach(function (bar) {
      bar.style.backgroundImage = src ? 'url("' + src + '")' : '';
    });
  }

  try {
    var cached = localStorage.getItem(CACHE_KEY);
    if (cached) apply(cached);
  } catch (e) {}

  fetch(HERO_URL)
    .then(function (res) { return res.ok ? res.json() : null; })
    .then(function (src) {
      src = typeof src === 'string' && src ? src : null;
      apply(src);
      try {
        if (src) localStorage.setItem(CACHE_KEY, src);
        else localStorage.removeItem(CACHE_KEY);
      } catch (e) {}
    })
    .catch(function () {});
})();
