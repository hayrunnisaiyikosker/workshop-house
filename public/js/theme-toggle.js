/**
 * Dark / light theme toggle for Workshop House.
 * Initial theme is applied in <head> before first paint to prevent FOUC.
 */
(function () {
  var STORAGE_KEY = 'wh-theme';
  var btn = document.getElementById('theme-toggle');
  if (!btn) return;

  function getTheme() {
    return document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  function syncButton(theme) {
    var isDark = theme === 'dark';
    btn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
    btn.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
  }

  function applyTheme(theme, persist) {
    document.documentElement.setAttribute('data-theme', theme);
    syncButton(theme);
    if (persist) {
      try {
        localStorage.setItem(STORAGE_KEY, theme);
      } catch (_e) {
        // Ignore storage errors in restricted browsing modes
      }
    }
  }

  syncButton(getTheme());

  btn.addEventListener('click', function () {
    var next = getTheme() === 'dark' ? 'light' : 'dark';
    applyTheme(next, true);
  });

  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onMediaChange = function (e) {
      try {
        if (localStorage.getItem(STORAGE_KEY)) return;
      } catch (_e) {
        // Ignore
      }
      applyTheme(e.matches ? 'dark' : 'light', false);
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onMediaChange);
    }
  }
})();
