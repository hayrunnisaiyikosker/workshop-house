/**
 * Confirmation dialog for external course materials links.
 * Progressive enhancement: without JS, links open directly in a new tab.
 */
(function () {
  const dialog = document.getElementById('materials-confirm-dialog');
  if (!dialog || typeof dialog.showModal !== 'function') return;

  const titleEl = document.getElementById('materials-confirm-course');
  const hostEl = document.getElementById('materials-confirm-host');
  const openLink = document.getElementById('materials-confirm-open');
  const cancelBtn = document.getElementById('materials-confirm-cancel');

  let lastTrigger = null;

  function restoreFocus() {
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
    lastTrigger = null;
  }

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-materials-trigger]');
    if (!trigger) return;

    const href = trigger.getAttribute('href');
    if (!href) return;

    e.preventDefault();
    lastTrigger = trigger;

    const courseTitle = trigger.getAttribute('data-course-title') || 'Course materials';
    let hostText = href;
    try {
      const parsed = new URL(href, window.location.origin);
      hostText = parsed.hostname || href;
    } catch {
      hostText = href;
    }

    if (titleEl) titleEl.textContent = courseTitle;
    if (hostEl) hostEl.textContent = hostText;
    if (openLink) openLink.setAttribute('href', href);

    dialog.showModal();
    if (openLink) {
      openLink.focus();
    }
  });

  if (openLink) {
    openLink.addEventListener('click', () => {
      dialog.close();
      restoreFocus();
    });
  }

  if (cancelBtn) {
    cancelBtn.addEventListener('click', () => {
      dialog.close();
      restoreFocus();
    });
  }

  dialog.addEventListener('cancel', () => {
    // Native Esc closes dialog; restore focus after close
    setTimeout(restoreFocus, 0);
  });

  dialog.addEventListener('click', (e) => {
    if (e.target === dialog) {
      dialog.close();
      restoreFocus();
    }
  });
})();
