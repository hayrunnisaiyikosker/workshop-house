/**
 * Confirmation dialog for external course materials links.
 * Progressive enhancement: without JS, links open directly in a new tab.
 * Hardened: ignores modifier/non-primary clicks and non-http(s) URLs.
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

  function shouldIntercept(href) {
    if (!href) return false;
    try {
      const url = new URL(href, window.location.origin);
      return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
      return false;
    }
  }

    document.addEventListener('click', (e) => {
    // Let the browser handle new-tab clicks (ctrl/meta/shift/alt, middle button)
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;

    const trigger = e.target.closest('[data-materials-trigger]');
    if (!trigger) return;

    const href = trigger.getAttribute('href');
    if (!href) return;

    let parsed;
    try {
      parsed = new URL(href, window.location.origin);
    } catch {
      return;
    }
    // Only http(s) links get the dialog; anything else is left alone
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return;

    e.preventDefault();
    lastTrigger = trigger;

    const courseTitle = trigger.getAttribute('data-course-title') || 'Course materials';
    const hostText = parsed.hostname || href;

    if (titleEl) titleEl.textContent = courseTitle;
    if (hostEl) hostEl.textContent = hostText;
    if (openLink) openLink.setAttribute('href', href);

    dialog.showModal();
    if (openLink) {
      openLink.focus();
    }
  });

  // Single close handler: covers open/cancel/backdrop/Esc
  dialog.addEventListener('close', () => {
    restoreFocus();
  });
})();
