(function () {
  var header = document.querySelector('.site-header');
  if (!header) return;
  function setH() {
    document.documentElement.style.setProperty('--header-h', header.offsetHeight + 'px');
  }
  setH();
  window.addEventListener('resize', setH);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setH);
})();