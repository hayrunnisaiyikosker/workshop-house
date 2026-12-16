/**
 * Accessible mobile navigation drawer toggle for screens below 768px.
 */
(function () {
  var toggle = document.getElementById('nav-toggle');
  var nav = document.getElementById('main-nav');
  if (!toggle || !nav) return;

  var mq = window.matchMedia('(max-width: 767px)');
  nav.classList.add('is-enhanced');

  function syncForViewport() {
    if (mq.matches) {
      var expanded = toggle.getAttribute('aria-expanded') === 'true';
      nav.hidden = !expanded;
    } else {
      nav.hidden = false;
      toggle.setAttribute('aria-expanded', 'false');
    }
  }

  function openMenu() {
    nav.hidden = false;
    toggle.setAttribute('aria-expanded', 'true');
    var firstLink = nav.querySelector('a');
    if (firstLink) firstLink.focus();
  }

  function closeMenu(returnFocus) {
    if (!mq.matches) return;
    nav.hidden = true;
    toggle.setAttribute('aria-expanded', 'false');
    if (returnFocus) toggle.focus();
  }

  toggle.addEventListener('click', function () {
    var expanded = toggle.getAttribute('aria-expanded') === 'true';
    if (expanded) {
      closeMenu(false);
    } else {
      openMenu();
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && mq.matches && toggle.getAttribute('aria-expanded') === 'true') {
      closeMenu(true);
      e.stopPropagation();
    }
  });

  document.addEventListener('click', function (e) {
    if (!mq.matches || toggle.getAttribute('aria-expanded') !== 'true') return;
    if (!nav.contains(e.target) && !toggle.contains(e.target)) {
      closeMenu(false);
    }
  });

  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', syncForViewport);
  }
  syncForViewport();
})();
