(function () {
  var STORAGE_KEY = 'wh_tour_done';
  var role = document.body ? document.body.dataset.userRole : '';
  if (!role) return;

  var promptEl = document.getElementById('tour-prompt');
  var promptStartBtn = document.getElementById('tour-prompt-start');
  var promptDismissBtn = document.getElementById('tour-prompt-dismiss');
  var dialog = document.getElementById('onboarding-tour-dialog');
  var counterEl = document.getElementById('tour-step-counter');
  var titleEl = document.getElementById('tour-step-title');
  var bodyEl = document.getElementById('tour-step-body');
  var backBtn = document.getElementById('tour-back-btn');
  var nextBtn = document.getElementById('tour-next-btn');
  var skipBtn = document.getElementById('tour-skip-btn');

  if (!dialog || typeof dialog.showModal !== 'function') return;

  var LEARNER_STEPS = [
    {
      title: 'Browse and filter workshops',
      body: 'Explore upcoming hands-on workshops on the Workshops page (/sessions), where you can filter by category, delivery mode, or available seats.'
    },
    {
      title: 'Reserve a seat',
      body: 'Open any workshop to reserve an open spot within the session capacity. You can cancel your enrollment before the session starts, as long as you have not been marked as attended.'
    },
    {
      title: 'My Sessions',
      body: 'View all your upcoming and past enrollments in one place on My Sessions, including session schedules and current status.'
    },
    {
      title: 'Your QR / check-in code',
      body: 'Each active enrollment includes a personal QR code and check-in code. Show it to your trainer when you arrive so they can check you in.'
    },
    {
      title: 'Course materials',
      body: 'Once you are enrolled, any course materials or resource links added to your session become visible on your session details and My Sessions pages.'
    }
  ];

  var TRAINER_STEPS = [
    {
      title: 'Manage your sessions',
      body: 'View your assigned workshops on Trainer Sessions, including schedules, seat capacities, and enrolled learners.'
    },
    {
      title: 'Attendance and check-in',
      body: 'Mark learner attendance or verify their personal QR or check-in code when they arrive at the session.'
    },
    {
      title: 'Resources and announcements',
      body: 'Share course material links and post session announcements so enrolled learners stay up to date.'
    }
  ];

  var COORDINATOR_STEPS = [
    {
      title: 'Manage your sessions',
      body: 'Create, edit, and monitor workshop sessions across the platform, including dates, capacities, and delivery modes.'
    },
    {
      title: 'Attendance and check-in',
      body: 'Review attendance records and check-in statuses across sessions from your management views.'
    },
    {
      title: 'Manage courses and sessions',
      body: 'Maintain the course catalog and schedule new sessions using Manage Courses and Manage Sessions in your account menu.'
    }
  ];

  function getStepsForRole(userRole) {
    if (userRole === 'trainer') return TRAINER_STEPS;
    if (userRole === 'coordinator') return COORDINATOR_STEPS;
    return LEARNER_STEPS;
  }

  function readTourDone() {
    try {
      return window.localStorage.getItem(STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  function markTourDone() {
    try {
      window.localStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors (e.g., private browsing)
    }
  }

  var steps = getStepsForRole(role);
  var currentStep = 0;
  var lastTrigger = null;

  function renderStep() {
    var step = steps[currentStep];
    if (!step) return;
    counterEl.textContent = 'Step ' + (currentStep + 1) + ' of ' + steps.length;
    titleEl.textContent = step.title;
    bodyEl.textContent = step.body;
    backBtn.disabled = currentStep === 0;
    nextBtn.textContent = currentStep === steps.length - 1 ? 'Done' : 'Next';
  }

  function hidePrompt() {
    if (promptEl) promptEl.hidden = true;
  }

  function showPrompt() {
    if (promptEl) promptEl.hidden = false;
  }

  function closeAccountMenuIfOpen() {
    var accountList = document.getElementById('account-menu-list');
    var accountButton = document.getElementById('account-menu-button');
    if (accountList && !accountList.hidden) {
      accountList.hidden = true;
      if (accountButton) accountButton.setAttribute('aria-expanded', 'false');
    }
  }

  function openTour(trigger) {
    lastTrigger = trigger || null;
    currentStep = 0;
    renderStep();
    hidePrompt();
    dialog.showModal();
    nextBtn.focus();
  }

  function finishTour() {
    markTourDone();
    hidePrompt();
    if (dialog.open) dialog.close();
  }

  function getFocusableElements() {
    return Array.prototype.slice.call(
      dialog.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])')
    ).filter(function (el) {
      return el.offsetParent !== null;
    });
  }

  dialog.addEventListener('keydown', function (e) {
    if (e.key !== 'Tab') return;
    var focusable = getFocusableElements();
    if (focusable.length === 0) return;
    var first = focusable[0];
    var last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  });

  dialog.addEventListener('close', function () {
    if (!readTourDone()) {
      showPrompt();
    } else {
      hidePrompt();
    }

    if (lastTrigger && !lastTrigger.closest('[hidden]') && lastTrigger.offsetParent !== null) {
      lastTrigger.focus();
    } else {
      var accountButton = document.getElementById('account-menu-button');
      if (accountButton && typeof accountButton.focus === 'function') {
        accountButton.focus();
      }
    }
    lastTrigger = null;
  });

  if (promptStartBtn) {
    promptStartBtn.addEventListener('click', function () {
      openTour(promptStartBtn);
    });
  }

  if (promptDismissBtn) {
    promptDismissBtn.addEventListener('click', function () {
      markTourDone();
      hidePrompt();
    });
  }

  backBtn.addEventListener('click', function () {
    if (currentStep > 0) {
      currentStep -= 1;
      renderStep();
    }
  });

  nextBtn.addEventListener('click', function () {
    if (currentStep < steps.length - 1) {
      currentStep += 1;
      renderStep();
    } else {
      finishTour();
    }
  });

  skipBtn.addEventListener('click', function () {
    finishTour();
  });

  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-start-tour]');
    if (!trigger) return;
    e.preventDefault();
    var accountButton = document.getElementById('account-menu-button');
    var inAccountMenu = Boolean(trigger.closest('#account-menu-list'));
    closeAccountMenuIfOpen();
    openTour(inAccountMenu && accountButton ? accountButton : trigger);
  });

  if (!readTourDone()) {
    showPrompt();
  }
})();
