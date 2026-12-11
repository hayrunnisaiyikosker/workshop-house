(function () {
  var toast = document.getElementById('welcome-toast');
  if (!toast) return;

  var dismissBtn = toast.querySelector('[data-dismiss-toast]');
  var timerId = window.setTimeout(dismissToast, 6000);

  function dismissToast() {
    window.clearTimeout(timerId);
    if (toast && toast.parentNode) {
      toast.parentNode.removeChild(toast);
    }
  }

  if (dismissBtn) {
    dismissBtn.addEventListener('click', dismissToast);
  }
})();
