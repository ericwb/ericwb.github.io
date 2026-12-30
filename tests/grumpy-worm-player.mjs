// Plays Grumpy Worm by looking ahead, using only the real controls.
import * as M from "../dist/grumpy-worm/model.mjs";
const MOVES = [{ right: true }, { right: true, down: true }, { right: true, up: true }, { down: true }, { up: true }, {}, { left: true }, { left: true, down: true }, { left: true, up: true }];
function copy(g) {
  // What headOnly play never changes (berries, stones, tunnels) can be shared.
  return { ...g, worm: { ...g.worm, trail: [] }, robin: { ...g.robin }, mole: { ...g.mole }, ents: g.ents.map((e) => ({ ...e })), casts: [], holes: [], drops: g.drops.map((d) => ({ ...d })), events: [] };
}
/** Beam search over held controls. Returns the winning state, or null. */
export function search(start, value, done, { width = 26, layers = 400, hold = 0.12 } = {}) {
  let beam = [start];
  for (let n = 0; n < layers; n++) {
    const next = new Map();
    for (const g of beam) for (const m of MOVES) {
      const c = copy(g);
      for (let i = 0; i < hold / M.DT; i++) { M.step(c, m); if (done(c)) return c; }
      if (c.status === "fainted") continue;
      c.v = value(c); const k = `${Math.round(c.worm.x / 26)},${Math.round(c.worm.y / 26)},${c.worm.on},${Math.round(c.worm.vy / 90)},${c.hearts}`;
      if (!next.has(k) || next.get(k).v < c.v) next.set(k, c);
    }
    beam = [...next.values()].sort((a, b) => b.v - a.v).slice(0, width);
    if (!beam.length) return null;
  }
  return null;
}
