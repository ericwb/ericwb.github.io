// Plays Grumpy Worm by looking ahead, using only the real controls. Shared by the tests and the preview recorder.
import * as M from "../dist/grumpy-worm/model.mjs";
const MOVES = [{ right: true }, { right: true, jump: true }, { right: true, down: true }, {}, { left: true }, { left: true, jump: true }, { jump: true }];
function copy(g) {
  const list = (a) => a.map((e) => ({ ...e }));
  return { ...g, worm: { ...g.worm, nodes: g.worm.nodes }, robin: { ...g.robin }, ents: list(g.ents), berries: g.berries, acorns: g.acorns, bouncers: list(g.bouncers), casts: [], drops: g.drops.map((d) => ({ ...d })), events: [], level: g.level };
}
/** Beam search over held controls. Returns the winning state; its path lists the moves, one per hold. */
export function search(start, value, done, { width = 26, layers = 400, hold = 0.12, forward = false } = {}) {
  let beam = [start];
  for (let n = 0; n < layers; n++) {
    const next = new Map();
    for (const g of beam) for (const m of MOVES) {
      if (forward && !m.right) continue; // for the camera: no dithering
      const c = copy(g);
      c.path = { move: m, before: g.path };
      for (let i = 0; i < hold / M.DT; i++) { M.step(c, m); if (done(c)) return c; }
      if (c.status === "fainted") continue;
      c.v = value(c); const k = `${Math.round(c.worm.x / 26)},${Math.round(c.worm.y / 26)},${c.worm.vy > 0},${c.hearts}`;
      if (!next.has(k) || next.get(k).v < c.v) next.set(k, c);
    }
    beam = [...next.values()].sort((a, b) => b.v - a.v).slice(0, width);
    if (!beam.length) return null;
  }
  return null;
}
export function moves(g) {
  const out = [];
  for (let p = g.path; p; p = p.before) out.unshift(p.move);
  return out;
}
