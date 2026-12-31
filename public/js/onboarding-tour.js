// Guided tour over the real pages: highlights actual elements and carries on across page loads.
(function () {
  // Remembered per account, so a shared browser still offers the tour to the next person
  var DONE_KEY = 'wh_tour_done:' + (document.body ? document.body.dataset.userId : '');
  var STATE_KEY = 'wh_tour_state';
  var role = document.body ? document.body.dataset.userRole : '';
  if (!role) return;

  var $ = function (id) { return document.getElementById(id); };
  var prompt = $('tour-prompt');
  var card = $('onboarding-tour-dialog');
  if (!card || typeof card.show !== 'function') return;

  // targets are tried in order; the first visible one is highlighted
  var NAV = {
    path: null,
    targets: ['.main-nav', '.header-container [aria-controls]', '.site-header'],
    title: 'Getting around',
    body: 'Home, Workshops, Community and About are always here. On small screens, open the menu button.'
  };
  var ACCOUNT = {
    path: null,
    targets: ['#account-menu-button'],
    title: 'Your account',
    body: 'Your profile, dashboard and preferences are in this menu. You can replay this tour from here.'
  };
  var TOURS = {
    learner: [
      NAV,
      { path: '/sessions', targets: ['[data-session-filters]'], title: 'Find a workshop',
        body: 'Type to search, or filter by delivery, course, date and free seats. Results update as you go.' },
      { path: 'detail', targets: ['.wd-location', '.wd-main'], title: 'Workshop details',
        body: 'Check the location, date, trainer and capacity. Course materials open once your booking is confirmed.' },
      { path: 'detail', targets: ['.wd-book'], title: 'Booking',
        body: 'Free workshops confirm at once. Paid seats are held for up to 24 hours while payment is completed.' },
      { path: '/my-sessions', targets: ['.ws-agenda', 'main h1'], title: 'Your sessions',
        body: 'Upcoming bookings, payment deadlines, check-in codes and materials are here. Profile options are in the account menu.' }
    ],
    trainer: [
      NAV,
      { path: '/trainer/sessions', targets: ['main h1'], title: 'Your schedule',
        body: 'The sessions assigned to you, with date, room and enrollment numbers.' },
      { path: '/trainer/sessions', targets: ['a[href$="/attendance"]'], title: 'Participants',
        body: 'See who is coming, record attendance and post announcements.' },
      { path: '/trainer/sessions', targets: ['a[href$="/materials"]'], title: 'Course materials',
        body: 'Upload guides and preparation notes for your courses.' },
      ACCOUNT
    ],
    coordinator: [
      NAV,
      { path: '/coordinator/courses', targets: ['.mgmt-create-btn', 'main h1'], title: 'Courses',
        body: 'Create courses, set prices and manage their materials.' },
      { path: '/coordinator/sessions', targets: ['.mgmt-create-btn', 'main h1'], title: 'Sessions',
        body: 'Schedule sessions, assign trainers and suspend a workshop when needed.' },
      { path: '/coordinator/enrollments', targets: ['.admin-filter'], title: 'Enrollments',
        body: 'Search learners and check booking, payment and attendance status.' },
      ACCOUNT
    ]
  };
  var steps = TOURS[role] || TOURS.learner;

  var spot = document.createElement('div');
  spot.className = 'tour-spot';
  spot.setAttribute('aria-hidden', 'true');
  spot.hidden = true;
  document.body.appendChild(spot);

  var state = null;
  var target = null;
  var lastTrigger = null;

  function store(key, value, area) {
    try {
      if (value === null) area.removeItem(key);
      else area.setItem(key, value);
    } catch {
      // Storage can be unavailable; the tour then stays on one page
    }
  }
  function read(key, area) {
    try { return area.getItem(key); } catch { return null; }
  }
  var isDone = function () { return read(DONE_KEY, window.localStorage) === '1'; };

  function visible(el) {
    return el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  }
  function findTarget(step) {
    for (var i = 0; i < step.targets.length; i++) {
      var found = document.querySelectorAll(step.targets[i]);
      for (var j = 0; j < found.length; j++) if (visible(found[j])) return found[j];
    }
    return null;
  }

  // Keep the highlight on the element and the card on whichever side has room
  function place() {
    if (!card.open) return;
    var vw = document.documentElement.clientWidth;
    var vh = window.innerHeight;
    var h = card.offsetHeight;
    var w = card.offsetWidth;
    if (!target) {
      spot.hidden = true;
      card.style.top = Math.max(8, vh - h - 16) + 'px';
      card.style.left = Math.max(8, (vw - w) / 2) + 'px';
      return;
    }
    var r = target.getBoundingClientRect();
    spot.hidden = false;
    spot.style.top = (r.top - 6) + 'px';
    spot.style.left = (r.left - 6) + 'px';
    spot.style.width = (r.width + 12) + 'px';
    spot.style.height = (r.height + 12) + 'px';
    var below = r.bottom + 14;
    var above = r.top - h - 14;
    var top = below + h <= vh ? below : above >= 8 ? above : vh - h - 8;
    var left = Math.min(Math.max(8, r.left), vw - w - 8);
    // A tall element: sit beside it instead of covering it
    if (below + h > vh && above < 8 && r.left >= w + 22) {
      left = r.left - w - 14;
      top = r.top;
    }
    card.style.top = Math.max(8, top) + 'px';
    card.style.left = left + 'px';
  }

  function samePage(step) {
    if (!step.path) return true;
    if (step.path === 'detail') return location.pathname === state.detail;
    return location.pathname === step.path;
  }

  function show() {
    var step = steps[state.i];
    // The detail page is whichever real session is listed first
    if (step.path === 'detail' && !state.detail) {
      var link = document.querySelector('.ws-card__title a, .sess-card__link');
      if (link) state.detail = link.getAttribute('href');
    }
    if (!samePage(step)) {
      var url = step.path === 'detail' ? state.detail || '/sessions' : step.path;
      if (url !== location.pathname) {
        store(STATE_KEY, JSON.stringify(state), window.sessionStorage);
        location.assign(url);
        return;
      }
    }
    store(STATE_KEY, JSON.stringify(state), window.sessionStorage);
    if (prompt) prompt.hidden = true;
    $('tour-step-counter').textContent = 'Step ' + (state.i + 1) + ' of ' + steps.length;
    $('tour-step-title').textContent = step.title;
    target = findTarget(step);
    $('tour-step-body').textContent = target ? step.body : step.body + ' (Nothing to highlight on this page right now.)';
    $('tour-back-btn').disabled = state.i === 0;
    $('tour-next-btn').textContent = state.i === steps.length - 1 ? 'Finish' : 'Next';
    if (!card.open) card.show();
    if (target) {
      var tall = target.getBoundingClientRect().height > window.innerHeight / 2;
      target.scrollIntoView({ block: tall ? 'start' : 'center', behavior: 'instant' });
    }
    place();
    $('tour-next-btn').focus({ preventScroll: true });
  }

  function start(trigger) {
    lastTrigger = trigger;
    state = { i: 0, role: role, detail: null };
    show();
  }

  function finish(completed) {
    store(DONE_KEY, '1', window.localStorage);
    card.close();
    if (!completed) return;
    var note = document.createElement('p');
    note.className = 'tour-complete';
    note.setAttribute('role', 'status');
    note.textContent = 'Tour complete. You can replay it from the account menu.';
    document.body.appendChild(note);
    setTimeout(function () { note.remove(); }, 6000);
  }

  card.addEventListener('close', function () {
    store(STATE_KEY, null, window.sessionStorage);
    spot.hidden = true;
    target = null;
    if (prompt) prompt.hidden = isDone();
    var back = !isDone() && $('tour-prompt-start') ? $('tour-prompt-start') : lastTrigger;
    if (!visible(back)) back = $('account-menu-button');
    if (back) back.focus();
  });

  $('tour-back-btn').addEventListener('click', function () { state.i -= 1; show(); });
  $('tour-next-btn').addEventListener('click', function () {
    if (state.i === steps.length - 1) return finish(true);
    state.i += 1;
    show();
  });
  $('tour-skip-btn').addEventListener('click', function () { finish(false); });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && card.open) card.close();
  });
  window.addEventListener('resize', function () {
    if (!card.open) return;
    target = findTarget(steps[state.i]);
    place();
  });
  window.addEventListener('scroll', place, { passive: true });

  if ($('tour-prompt-start')) {
    $('tour-prompt-start').addEventListener('click', function () { start($('tour-prompt-start')); });
  }
  if ($('tour-prompt-dismiss')) {
    $('tour-prompt-dismiss').addEventListener('click', function () {
      store(DONE_KEY, '1', window.localStorage);
      prompt.hidden = true;
    });
  }
  document.addEventListener('click', function (e) {
    var trigger = e.target.closest('[data-start-tour]');
    if (!trigger) return;
    e.preventDefault();
    var list = $('account-menu-list');
    var button = $('account-menu-button');
    if (list && list.contains(trigger)) {
      list.hidden = true;
      button.setAttribute('aria-expanded', 'false');
      start(button);
    } else {
      start(trigger);
    }
  });

  // Resume after moving to the next page, but never across a role switch
  try {
    state = JSON.parse(read(STATE_KEY, window.sessionStorage));
  } catch {
    state = null;
  }
  if (state && state.role === role && steps[state.i]) show();
  else if (!isDone() && prompt) prompt.hidden = false;
})();
