// Immersive full screen for the arcade's 2D canvas games.
//
// Outside full screen (or for a stage without data-arcade-immersive) a game's
// canvas keeps its own aspect ratio and the world is stretched to fill it, as
// before. In immersive full screen the canvas fills the whole screen; drawFrame
// then keeps the world at an even scale, centred across (and placed `bias` of
// the way down when the screen is taller than the world), and hands the game
// the visible view in world units.
//
// So that the extra width or height shows the game's scenery rather than bars,
// while the game draws, any rectangle that spans the whole world width (or
// height) is widened to the edges of the view: skies, seas, space and ground
// gradients carry on past the playfield without each game redrawing them.
// A game can also read the view itself to extend detailed scenery.

export function immersiveActive(stage) {
  return (
    !!stage?.classList?.contains?.("arcade-is-fullscreen") &&
    stage.dataset?.arcadeImmersive !== undefined
  );
}

const EPS = 1.5;

// The visible view in world units for the frame being drawn: the world itself
// ({0, 0, W, H}) unless immersive full screen widens it. Art code can read it
// to carry detailed scenery (terrain, ridges, ground) out to the screen edges.
export const view = { x0: 0, x1: 0, y0: 0, y1: 0, immersive: false };

export function drawFrame(ctx, canvas, stage, W, H, draw, { bias = 0.5 } = {}) {
  if (!immersiveActive(stage)) {
    ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
    Object.assign(view, { x0: 0, x1: W, y0: 0, y1: H, immersive: false });
    return draw(null);
  }
  const k = Math.min(canvas.width / W, canvas.height / H),
    ox = (canvas.width - W * k) / 2,
    oy = (canvas.height - H * k) * bias;
  return drawWorld(ctx, canvas, W, H, k, ox, oy, draw);
}

// Draws a W x H world at scale k, offset (ox, oy) in canvas pixels, with the
// visible view published in `view` and full-width / full-height background
// fills widened to the canvas edges. drawFrame uses it; a game can call it to
// frame part of its world (say, an arena between pinned HUD strips).
export function drawWorld(ctx, canvas, W, H, k, ox, oy, draw) {
  ctx.setTransform(k, 0, 0, k, ox, oy);
  Object.assign(view, { x0: -ox / k, x1: (canvas.width - ox) / k, y0: -oy / k, y1: (canvas.height - oy) / k, immersive: true });
  // Widen full-width / full-height rectangles to the view (with a little
  // slack for screen shake, which translates the world by a few pixels).
  const pad = 24;
  const widen = (x, y, w, h) => {
    if (w < 0) { x += w; w = -w; }
    if (h < 0) { y += h; h = -h; }
    const fullW = x <= EPS && x + w >= W - EPS,
      fullH = y <= EPS && y + h >= H - EPS;
    // A band across the whole width reaches out sideways, and up or down
    // too if it touches the top or bottom of the world (a sky, a seabed).
    if (fullW) {
      const right = Math.max(x + w, view.x1 + pad);
      x = Math.min(x, view.x0 - pad); w = right - x;
      if (y <= EPS) { const bottom = y + h; y = Math.min(y, view.y0 - pad); h = bottom - y; }
      if (y + h >= H - EPS) h = Math.max(y + h, view.y1 + pad) - y;
    }
    // Likewise a column down the whole height.
    if (fullH) {
      const bottom = Math.max(y + h, view.y1 + pad);
      y = Math.min(y, view.y0 - pad); h = bottom - y;
      if (x <= EPS) { const right = x + w; x = Math.min(x, view.x0 - pad); w = right - x; }
      if (x + w >= W - EPS) w = Math.max(x + w, view.x1 + pad) - x;
    }
    return [x, y, w, h];
  };
  const originals = { fillRect: ctx.fillRect, clearRect: ctx.clearRect, rect: ctx.rect };
  ctx.fillRect = function (x, y, w, h) { return originals.fillRect.apply(this, widen(x, y, w, h)); };
  ctx.clearRect = function (x, y, w, h) { return originals.clearRect.apply(this, widen(x, y, w, h)); };
  ctx.rect = function (x, y, w, h) { return originals.rect.apply(this, widen(x, y, w, h)); };
  try {
    return draw(view);
  } finally {
    ctx.fillRect = originals.fillRect;
    ctx.clearRect = originals.clearRect;
    ctx.rect = originals.rect;
  }
}
