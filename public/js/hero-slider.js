/**
 * Hero photo slider for Workshop House homepage.
 * Progressive enhancement: without JS, the first slide remains visible.
 */
(function () {
  const hero = document.querySelector('[data-hero-slider]');
  if (!hero) return;

  const track = hero.querySelector('[data-slider-track]');
  const slides = Array.from(hero.querySelectorAll('[data-slide]'));
  const prevBtn = hero.querySelector('[data-slider-prev]');
  const nextBtn = hero.querySelector('[data-slider-next]');
  const toggleBtn = hero.querySelector('[data-slider-toggle]');
  const dots = Array.from(hero.querySelectorAll('[data-slider-dot]'));
  const controls = hero.querySelector('[data-slider-controls]');

  if (!track || slides.length === 0) return;

  const INTERVAL_MS = 6000;
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  let currentIndex = 0;
  let userPaused = isReducedMotion();
  let pointerInside = false;
  let focusInside = false;
  let timerId = null;

  function isReducedMotion() {
    return (
      mediaQuery.matches ||
      document.documentElement.getAttribute('data-reduced-motion') === 'true'
    );
  }

  function setSlide(index) {
    const total = slides.length;
    currentIndex = ((index % total) + total) % total;

    slides.forEach((slide, i) => {
      const active = i === currentIndex;
      slide.classList.toggle('is-active', active);
      slide.setAttribute('aria-hidden', active ? 'false' : 'true');
    });

    dots.forEach((dot, i) => {
      const active = i === currentIndex;
      if (active) {
        dot.setAttribute('aria-current', 'true');
      } else {
        dot.removeAttribute('aria-current');
      }
    });
  }

  function updateControlsAndLive() {
    const isPlaying = !userPaused && !isReducedMotion();
    track.setAttribute('aria-live', isPlaying ? 'off' : 'polite');

    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', isPlaying ? 'false' : 'true');
      toggleBtn.setAttribute(
        'aria-label',
        isPlaying ? 'Pause slideshow' : 'Play slideshow'
      );
      const icon = toggleBtn.querySelector('[data-toggle-icon]');
      if (icon) {
        icon.textContent = isPlaying ? '||' : '>';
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

    timerId = window.setInterval(() => {
      setSlide(currentIndex + 1);
    }, INTERVAL_MS);
  }

  if (prevBtn) {
    prevBtn.addEventListener('click', () => {
      setSlide(currentIndex - 1);
      syncTimer();
    });
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', () => {
      setSlide(currentIndex + 1);
      syncTimer();
    });
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      if (isReducedMotion() && userPaused) {
        // Allow explicit user play only if reduced motion is not forcing pause?
        // Per spec: if prefers-reduced-motion OR data-reduced-motion="true", never auto-advance.
        userPaused = true;
        syncTimer();
        return;
      }
      userPaused = !userPaused;
      syncTimer();
    });
  }

  dots.forEach((dot, i) => {
    dot.addEventListener('click', () => {
      setSlide(i);
      syncTimer();
    });
  });

  if (controls) {
    controls.addEventListener('keydown', (e) => {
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
  }

  hero.addEventListener('mouseenter', () => {
    pointerInside = true;
    syncTimer();
  });

  hero.addEventListener('mouseleave', () => {
    pointerInside = false;
    syncTimer();
  });

  hero.addEventListener('focusin', () => {
    focusInside = true;
    syncTimer();
  });

  hero.addEventListener('focusout', (e) => {
    if (!hero.contains(e.relatedTarget)) {
      focusInside = false;
      syncTimer();
    }
  });

  document.addEventListener('visibilitychange', () => {
    syncTimer();
  });

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', () => {
      if (isReducedMotion()) {
        userPaused = true;
      }
      syncTimer();
    });
  }

  const observer = new MutationObserver(() => {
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
