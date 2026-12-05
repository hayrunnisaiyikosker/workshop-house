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
    // Ignore modifier keys and non-primary mouse buttons
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0) return;

    const trigger = e.target.closest('[data-materials-trigger]');
    if (!trigger) return;

    const href = trigger.getAttribute('href');
    if (!href || !shouldIntercept(href)) return;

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

  // Single close handler: covers open/cancel/backdrop/Esc
  dialog.addEventListener('close', () => {
    restoreFocus();
  });
})();
