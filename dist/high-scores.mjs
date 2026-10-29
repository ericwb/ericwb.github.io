// Each game owns its key. Records survive reloads in this browser/profile.
export function highScore(key, display = () => {}) {
  let best = 0;
  try {
    const saved = Number(localStorage.getItem(key));
    if (Number.isFinite(saved) && saved >= 0) best = Math.floor(saved);
  } catch {}
  display(best);
  return {
    get value() {
      return best;
    },
    submit(score) {
      if (!Number.isFinite(score) || score <= best) return false;
      best = Math.floor(score);
      // Read again before writing so an older tab cannot overwrite a higher record.
      try {
        const saved = Number(localStorage.getItem(key));
        if (Number.isFinite(saved) && saved > best) best = Math.floor(saved);
        localStorage.setItem(key, String(best));
      } catch {}
      display(best);
      return true;
    },
  };
}
