// Workshop House - Accessibility & display preferences
// Each option is applied and saved on click (POST /preferences with the CSRF token).
// The form keeps its Save button as the no-JS fallback; JavaScript hides it and
// persists one option at a time without reloading the page.
(function () {
  const form = document.querySelector('form[action="/preferences"]');
  if (!form) return;

  const submitButton = form.querySelector('button[type="submit"]');
  if (submitButton) {
    // Visible without JavaScript (no-JS fallback); hidden once this script runs.
    submitButton.style.display = 'none';
  }

  function applyValues(data) {
    const root = document.documentElement;
    if (data.text_scale) {
      root.setAttribute('data-text-scale', data.text_scale);
    }
    // Unchecked checkboxes are absent from form data, which means false.
    root.setAttribute('data-high-contrast', String(data.high_contrast === 'true'));
    root.setAttribute('data-reduced-motion', String(data.reduced_motion === 'true'));
    document.body.setAttribute(
      'data-shortcuts-enabled',
      String(data.shortcuts_enabled === 'true')
    );
  }

  let statusEl = document.querySelector('.prefs-saved');
  if (!statusEl) {
    statusEl = document.createElement('div');
    statusEl.className = 'prefs-saved';
    statusEl.role = 'status';
    statusEl.setAttribute('aria-live', 'polite');
    Object.assign(statusEl.style, {
      display: 'none',
      marginTop: '1rem',
      padding: '0.5rem 1rem',
      borderRadius: 'var(--border-radius)',
      backgroundColor: 'var(--color-success-bg)',
      border: '2px solid var(--color-success-border)',
      color: 'var(--color-success-text)',
      fontWeight: '600',
      fontSize: '0.875rem',
    });
    form.insertAdjacentElement('afterend', statusEl);
  }

  function showSaved() {
    statusEl.textContent = 'Saved.';
    statusEl.style.display = 'block';
    setTimeout(function () {
      statusEl.style.display = 'none';
    }, 2000);
  }

  async function savePreferences() {
    const body = new URLSearchParams(new FormData(form));
    try {
      const res = await fetch('/preferences', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: body,
      });
      if (res.ok) {
        applyValues(Object.fromEntries(body));
        showSaved();
      } else {
        // Validation errors (e.g. 422): replace the page so the error summary renders.
        const html = await res.text();
        document.open();
        document.write(html);
        document.close();
      }
    } catch (err) {
      // Network failure: leave the form intact. The no-JS Save button still works.
    }
  }

  form.addEventListener('change', savePreferences);
})();
