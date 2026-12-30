// Button actions kept out of the HTML so the content security policy can block inline scripts
document.addEventListener('click', function (e) {
  if (!(e.target instanceof Element)) return;
  var close = e.target.closest('[data-close-dialog]');
  if (close) close.closest('dialog').close();
  if (e.target.closest('[data-back]')) history.back();
});

// Anything that removes or cancels asks once more in a popup
(function () {
  var box = document.createElement('dialog');
  box.className = 'confirm-box';
  box.setAttribute('aria-labelledby', 'confirm-text');
  box.innerHTML = '<p id="confirm-text"></p><div><button type="button" class="btn btn-secondary" data-no autofocus>No, go back</button> <button type="button" class="btn btn-primary" data-yes>Yes, continue</button></div>';
  document.body.appendChild(box);
  var pending = null;
  document.addEventListener('click', function (e) {
    var button = e.target instanceof Element && e.target.closest('button[data-confirm]');
    if (!button || button.dataset.confirmed) return;
    e.preventDefault();
    pending = button;
    box.querySelector('p').textContent = button.dataset.confirm;
    box.showModal();
  });
  box.querySelector('[data-no]').addEventListener('click', function () { box.close(); });
  box.querySelector('[data-yes]').addEventListener('click', function () {
    box.close();
    pending.dataset.confirmed = 'yes';
    pending.form.requestSubmit(pending);
    delete pending.dataset.confirmed;
  });
})();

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
