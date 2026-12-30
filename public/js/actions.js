// Button actions kept out of the HTML so the content security policy can block inline scripts
document.addEventListener('click', function (e) {
  if (!(e.target instanceof Element)) return;
  var close = e.target.closest('[data-close-dialog]');
  if (close) close.closest('dialog').close();
  if (e.target.closest('[data-back]')) history.back();
});
