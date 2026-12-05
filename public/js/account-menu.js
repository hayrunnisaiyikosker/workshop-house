(function () {
  var wrap = document.getElementById('account-menu');
  var button = document.getElementById('account-menu-button');
  var list = document.getElementById('account-menu-list');
  if (!wrap || !button || !list) return;

  wrap.classList.add('is-enhanced');
  list.hidden = true;

  function open() {
    list.hidden = false;
    button.setAttribute('aria-expanded', 'true');
  }
  function close(returnFocus) {
    list.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    if (returnFocus) button.focus();
  }

  button.addEventListener('click', function () {
    if (list.hidden) open(); else close(false);
  });

  document.addEventListener('click', function (e) {
    if (!list.hidden && !wrap.contains(e.target)) close(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !list.hidden) {
      close(true);
      e.stopPropagation();
    }
  }, true);

  wrap.addEventListener('focusout', function (e) {
    if (!list.hidden && e.relatedTarget && !wrap.contains(e.relatedTarget)) close(false);
  });

  list.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-open-dialog]');
    if (!trigger) return;
    var dialog = document.getElementById(trigger.getAttribute('data-open-dialog'));
    close(false);
    if (dialog && typeof dialog.showModal === 'function') dialog.showModal();
  });
})();