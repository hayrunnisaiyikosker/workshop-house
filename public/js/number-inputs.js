// Number fields with a minimum of 0 or more do not accept a minus sign or exponent.
document.addEventListener('beforeinput', function (event) {
  var field = event.target;
  if (field.type === 'number' && Number(field.min) >= 0 && /[-+eE]/.test(event.data || '')) event.preventDefault();
});
