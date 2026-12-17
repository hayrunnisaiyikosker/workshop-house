/**
 * Hero photo slider for Workshop House homepage.
 * Supports autoplay (6s), pause/play (WCAG 2.2.2), reduced-motion respect,
 * hover/focus pause, prev/next buttons, dot indicators, keyboard arrows, and touch swipe.
 */
(function () {
  var hero = document.querySelector('[data-hero-slider]');
  if (!hero) return;

  var track = hero.querySelector('[data-slider-track]');
  var slides = Array.from(hero.querySelectorAll('[data-slide]'));
  var toggleBtn = hero.querySelector('[data-slider-toggle]');
  var prevBtn = hero.querySelector('[data-slider-prev]');
  var nextBtn = hero.querySelector('[data-slider-next]');
  var dots = Array.from(hero.querySelectorAll('[data-slider-dot]'));
  var captionLabel = hero.querySelector('[data-caption-label-el]');
  var captionTitle = hero.querySelector('[data-caption-title-el]');
  var captionText = hero.querySelector('[data-caption-text-el]');

  if (!track || slides.length === 0) return;

  var INTERVAL_MS = 6000;
  var SWIPE_THRESHOLD = 40;
  var mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  var currentIndex = 0;
  var userPaused = isReducedMotion();
  var pointerInside = false;
  var focusInside = false;
  var timerId = null;
  var touchStartX = null;
  var touchStartY = null;

  function isReducedMotion() {
    return (
      mediaQuery.matches ||
      document.documentElement.getAttribute('data-reduced-motion') === 'true'
    );
  }

  function setSlide(index) {
    var total = slides.length;
    currentIndex = ((index % total) + total) % total;

    slides.forEach(function (slide, i) {
      var active = i === currentIndex;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', active ? 'false' : 'true');
    });

    dots.forEach(function (dot, i) {
      var active = i === currentIndex;
      if (active) {
        dot.setAttribute('aria-current', 'true');
      } else {
        dot.removeAttribute('aria-current');
      }
    });

    var activeSlide = slides[currentIndex];
    if (activeSlide) {
      if (captionLabel) captionLabel.textContent = activeSlide.getAttribute('data-caption-label') || '';
      if (captionTitle) captionTitle.textContent = activeSlide.getAttribute('data-caption-title') || '';
      if (captionText) captionText.textContent = activeSlide.getAttribute('data-caption-text') || '';
    }
  }

  function updateControlsAndLive() {
    var isPlaying = !userPaused && !isReducedMotion();
    track.setAttribute('aria-live', isPlaying ? 'off' : 'polite');

    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', isPlaying ? 'false' : 'true');
      toggleBtn.setAttribute(
        'aria-label',
        isPlaying ? 'Pause slideshow' : 'Play slideshow'
      );
      var icon = toggleBtn.querySelector('[data-toggle-icon]');
      if (icon) {
        icon.textContent = isPlaying ? '||' : '\u25B6';
      }
      toggleBtn.dataset.state = isPlaying ? 'playing' : 'paused';
    }
  }

  function stopTimer() {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }

  function syncTimer() {
    stopTimer();
    updateControlsAndLive();

    if (
      slides.length <= 1 ||
      userPaused ||
      isReducedMotion() ||
      pointerInside ||
      focusInside ||
      document.hidden
    ) {
      return;
    }

    timerId = window.setInterval(function () {
      setSlide(currentIndex + 1);
    }, INTERVAL_MS);
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', function () {
      if (isReducedMotion()) {
        userPaused = true;
        syncTimer();
        return;
      }
      userPaused = !userPaused;
      syncTimer();
    });
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', function () {
      setSlide(currentIndex - 1);
      syncTimer();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      setSlide(currentIndex + 1);
      syncTimer();
    });
  }

  dots.forEach(function (dot, i) {
    dot.addEventListener('click', function () {
      setSlide(i);
      syncTimer();
    });
  });

  hero.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSlide(currentIndex - 1);
      syncTimer();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSlide(currentIndex + 1);
      syncTimer();
    }
  });

  hero.addEventListener('touchstart', function (e) {
    if (e.touches && e.touches.length === 1) {
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }
  }, { passive: true });

  hero.addEventListener('touchend', function (e) {
    if (touchStartX === null || !e.changedTouches || e.changedTouches.length === 0) return;
    var dx = e.changedTouches[0].clientX - touchStartX;
    var dy = e.changedTouches[0].clientY - touchStartY;
    touchStartX = null;
    touchStartY = null;

    if (Math.abs(dx) >= SWIPE_THRESHOLD && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) {
        setSlide(currentIndex + 1);
      } else {
        setSlide(currentIndex - 1);
      }
      syncTimer();
    }
  }, { passive: true });

  hero.addEventListener('mouseenter', function () {
    pointerInside = true;
    syncTimer();
  });

  hero.addEventListener('mouseleave', function () {
    pointerInside = false;
    syncTimer();
  });

  hero.addEventListener('focusin', function () {
    focusInside = true;
    syncTimer();
  });

  hero.addEventListener('focusout', function (e) {
    if (!hero.contains(e.relatedTarget)) {
      focusInside = false;
      syncTimer();
    }
  });

  document.addEventListener('visibilitychange', syncTimer);

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', function () {
      if (isReducedMotion()) {
        userPaused = true;
      }
      syncTimer();
    });
  }

  var observer = new MutationObserver(function () {
    if (isReducedMotion()) {
      userPaused = true;
    }
    syncTimer();
  });
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-reduced-motion'],
  });

  setSlide(0);
  syncTimer();
})();
