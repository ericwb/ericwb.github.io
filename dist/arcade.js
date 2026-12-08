// Scale the shelf so it fills the window's height on larger screens, while
// the selected card keeps to about 80% of the width so its neighbours show.
function fitArcadeZoom() {
  const root = document.documentElement;
  const main = document.querySelector('main');
  const card = document.querySelector('.game-card');
  if (!root?.style || !main?.getBoundingClientRect || !card) return;
  const measure = () => main.getBoundingClientRect().bottom + window.scrollY;
  root.style.setProperty('--arcade-zoom', '1');
  const height = measure();
  const width = card.getBoundingClientRect().width;
  if (!height || !width) return;
  let zoom = Math.min(window.innerHeight / (height + 6), (window.innerWidth * 0.8) / width, 2.5);
  zoom = Math.max(1, Math.floor(zoom * 100) / 100);
  root.style.setProperty('--arcade-zoom', String(zoom));
  // Viewport units inside a zoomed page differ between browsers; back off if
  // the result still spills past the bottom of the window.
  const after = measure();
  if (zoom > 1 && after > window.innerHeight)
    root.style.setProperty('--arcade-zoom', String(Math.max(1, Math.floor(zoom * (window.innerHeight - 6) / after * 100) / 100)));
}
fitArcadeZoom();
window.addEventListener('resize', fitArcadeZoom);
document.fonts?.ready?.then(fitArcadeZoom);
(() => {
  const carousel = document.querySelector('.arcade-carousel');
  const shelf = carousel.querySelector('.games');
  const cards = [...shelf.querySelectorAll('.game-card')];
  const controls = carousel.querySelector('.carousel-controls');
  const dots = carousel.querySelector('.carousel-dots');
  const position = carousel.querySelector('.carousel-position');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const selectionKey = 'little-arcade-selected-game';
  // Store a game identity, so ordering and cache-version changes do not move it.
  const gameId = card => card.getAttribute('href').split(/[?#]/)[0];
  function savedSelection() {
    try {
      const id = localStorage.getItem(selectionKey);
      const index = cards.findIndex(card => gameId(card) === id);
      if (index !== -1) return index;
    } catch {}
    return selected;
  }
  let selected = 0;
  let frame = 0;
  let navigationTarget = null;

  function refreshRecords() {
    for (const card of cards) {
      const record = card.querySelector('.card-record');
      if (!record?.dataset.scoreKeys) continue;
      let best = null;
      try {
        for (const key of record.dataset.scoreKeys.split(' ')) {
          const raw = localStorage.getItem(key);
          if (raw === null || raw.trim() === '') continue;
          const score = Number(raw);
          if (Number.isFinite(score) && score >= 0) {
            best = Math.max(best ?? 0, Math.floor(score));
          }
        }
      } catch {}
      record.querySelector('strong').textContent = best === null
        ? 'No score yet'
        : (record.dataset.scorePrefix ?? '') + best.toLocaleString() + record.dataset.scoreUnit;
    }
  }
  refreshRecords();
  // Refresh after returning from a game, including browser back/forward caching.
  window.addEventListener('focus', refreshRecords);
  window.addEventListener('storage', refreshRecords);

  const buttons = cards.map((card, index) => {
    // Save before leaving, including clicks on an adjacent, uncentered card.
    card.addEventListener('click', () => goTo(index, 'instant'));
    card.addEventListener('auxclick', () => goTo(index, 'instant'));
    card.setAttribute('aria-roledescription', 'slide');
    card.setAttribute('aria-label', `${card.querySelector('h2').textContent}, ${index + 1} of ${cards.length}`);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'carousel-dot';
    button.setAttribute('aria-label', `Show ${card.querySelector('h2').textContent}`);
    button.addEventListener('click', () => goTo(index));
    dots.append(button);
    return button;
  });

  function update(index) {
    selected = index;
    try { localStorage.setItem(selectionKey, gameId(cards[index])); } catch {}
    cards.forEach((card, i) => card.classList.toggle('is-selected', i === index));
    window.ArcadePreview?.select(cards[index]);
    buttons.forEach((button, i) => button.setAttribute('aria-current', String(i === index)));
    position.textContent = `${String(index + 1).padStart(2, '0')} / ${String(cards.length).padStart(2, '0')}`;
  }

  function goTo(index, behavior = reducedMotion.matches ? 'instant' : 'smooth') {
    const next = (index + cards.length) % cards.length;
    const card = cards[next];
    // Only scroll the shelf, preserving the page's vertical position.
    navigationTarget = Math.max(0, Math.min(shelf.scrollWidth - shelf.clientWidth,
      card.offsetLeft - (shelf.clientWidth - card.offsetWidth) / 2));
    shelf.scrollTo({left: navigationTarget,
      behavior});
    update(next);
  }

  function sync() {
    frame = 0;
    // Keep repeated key presses advancing toward the requested card during animation.
    if (navigationTarget !== null) {
      if (Math.abs(shelf.scrollLeft - navigationTarget) > 2) return;
      navigationTarget = null;
    }
    const maximum = Math.max(0, shelf.scrollWidth - shelf.clientWidth);
    let nearest = 0;
    let distance = Infinity;
    cards.forEach((card, index) => {
      const target = Math.max(0, Math.min(maximum, card.offsetLeft - (shelf.clientWidth - card.offsetWidth) / 2));
      const delta = Math.abs(target - shelf.scrollLeft);
      if (delta < distance) { distance = delta; nearest = index; }
    });
    update(nearest);
  }
  shelf.addEventListener('scroll', () => {
    if (!frame) frame = requestAnimationFrame(sync);
  }, {passive: true});
  for (const type of ['pointerdown', 'touchstart', 'wheel']) {
    shelf.addEventListener(type, () => { navigationTarget = null; }, {passive: true});
  }
  document.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest('input, textarea, select, [contenteditable]')) return;
    let next;
    if (event.key === 'ArrowRight') next = selected + 1;
    if (event.key === 'ArrowLeft') next = selected - 1;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = cards.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    goTo(next);
    // A focused link must follow the selection so Enter launches the shown game.
    if (document.activeElement !== shelf) cards[(next + cards.length) % cards.length].focus({preventScroll:true});
  });
  shelf.addEventListener('focusin', event => {
    const index = cards.indexOf(event.target.closest('.game-card'));
    if (index !== -1 && index !== selected) goTo(index);
  });
  carousel.querySelector('#previous-game').addEventListener('click', () => goTo(selected - 1));
  carousel.querySelector('#next-game').addEventListener('click', () => goTo(selected + 1));
  window.addEventListener('resize', () => goTo(selected, 'instant'));
  window.addEventListener('pageshow', () => {
    refreshRecords();
    goTo(savedSelection(), 'instant');
  });
  controls.hidden = false;
  goTo(savedSelection(), 'instant');
})();
