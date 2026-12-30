// Button actions kept out of the HTML so the content security policy can block inline scripts
document.addEventListener('click', function (e) {
  if (!(e.target instanceof Element)) return;
  var close = e.target.closest('[data-close-dialog]');
  if (close) close.closest('dialog').close();
  if (e.target.closest('[data-back]')) history.back();
});

// Messages can be closed by hand; success messages also leave on their own
document.addEventListener('click', function (e) {
  if (e.target instanceof Element && e.target.closest('[data-dismiss-alert]')) e.target.closest('.toast').remove();
});
document.querySelectorAll('[data-autohide]').forEach(function (toast) {
  setTimeout(function () { toast.remove(); }, 5000);
});
