/**
 * Client-side category filter for the homepage workshops section.
 * Progressive enhancement: without JS, all workshops are shown.
 */
(function () {
  var section = document.querySelector('[data-workshop-filter]');
  if (!section) return;

  var chips = Array.from(section.querySelectorAll('[data-filter-chip]'));
  var cards = Array.from(section.querySelectorAll('[data-workshop-card]'));
  var emptyNotice = section.querySelector('[data-filter-empty]');
  if (chips.length === 0 || cards.length === 0) return;

  function applyFilter(category) {
    var visibleCount = 0;

    chips.forEach(function (chip) {
      var active = chip.getAttribute('data-filter-chip') === category;
      chip.setAttribute('aria-pressed', active ? 'true' : 'false');
      chip.classList.toggle('is-active', active);
    });

    cards.forEach(function (card) {
      var cardCat = card.getAttribute('data-category');
      var show = category === 'all' || cardCat === category;
      card.hidden = !show;
      if (show) visibleCount += 1;
    });

    if (emptyNotice) {
      emptyNotice.hidden = visibleCount > 0;
    }
  }

  chips.forEach(function (chip) {
    chip.addEventListener('click', function () {
      applyFilter(chip.getAttribute('data-filter-chip') || 'all');
    });
  });
})();
