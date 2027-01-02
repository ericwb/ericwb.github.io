(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const video = document.createElement('video');
  video.className = 'game-preview';
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.preload = 'none';
  video.setAttribute('aria-hidden', 'true');
  video.setAttribute('tabindex', '-1');
  let selected = null;
  let timer = 0;

  function stop() {
    clearTimeout(timer);
    video.pause();
    video.parentElement?.parentElement?.classList.remove('is-previewing');
    video.remove();
    video.removeAttribute('src');
    video.load();
  }

  function start() {
    if (!selected || document.hidden || motion.matches) return;
    const path = selected.getAttribute('href').split(/[?#]/)[0];
    const game = path.replace(/\/$/, '').replace(/\.html$/, '');
    const version = { airwolf: 'theater', atlantis: 'deep-2', 'chinese-checkers': '3d', 'fishing-derby': 'marlin-tuna-crab', 'fox-and-geese': '3d', 'frogs-and-flies': 'new-heron', 'spy-hunter': 'hitboxes-bully', 'japanese-n4': 'current-study-aid', 'moon-patrol': 'lunar-2', solitaire: 'court-faces', sopwith: 'realistic-graphics' }[game];
    video.src = `previews/${game}.mp4${version ? `?v=${version}` : ''}`;
    selected.querySelector('.art').append(video);
    video.play().catch(() => {
      selected?.classList.remove('is-previewing');
    });
  }

  video.addEventListener('playing', () => selected?.classList.add('is-previewing'));
  video.addEventListener('error', () => selected?.classList.remove('is-previewing'));
  window.ArcadePreview = {
    select(card) {
      if (card === selected) return;
      stop();
      selected = card;
      timer = setTimeout(start, 180);
    },
  };
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else timer = setTimeout(start, 180);
  });
  motion.addEventListener?.('change', () => {
    stop();
    if (!motion.matches) timer = setTimeout(start, 180);
  });
})();
