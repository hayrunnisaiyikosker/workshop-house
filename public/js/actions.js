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

// Demo payment fields: keep digits only and add the spaces or slash while typing
document.addEventListener('input', function (e) {
  var field = e.target;
  if (!(field instanceof HTMLInputElement) || !field.dataset.format) return;
  var digits = field.value.replace(/\D/g, '');
  if (field.dataset.format === 'card') field.value = digits.slice(0, 16).replace(/(.{4})(?=.)/g, '$1 ');
  if (field.dataset.format === 'expiry') field.value = digits.slice(0, 4).replace(/(..)(?=.)/, '$1/');
  if (field.dataset.format === 'cvc') field.value = digits.slice(0, 3);
});
