// The bomb of Last Battery: a plain iron bomb with a nose fuse, a tapered tail and four
// fins inside a ring. Modeled nose toward +x, LENGTH units long, centered on the origin.
import { Model, lin, mix, ss, fbm } from "./render.mjs";

export const LENGTH = 84;
const OLIVE = lin("#4b5232"),
  WORN = lin("#7d7c62"),
  RUST = lin("#5a3a22"),
  YELLOW = lin("#d9a91e"),
  STEEL = lin("#8d8b82");

// The look repeats every quarter turn, so a quarter turn of roll makes a seamless loop.
export function bomb(vane = 0) {
  const m = new Model(),
    painted = (p) => {
      const chips = fbm(p[0] * 0.35, p[1] * 0.5, p[2] * 0.5),
        dirt = fbm(p[0] * 0.08 + 4, p[1] * 0.3, p[2] * 0.3),
        band = p[0] > 20 && p[0] < 24.5,
        seam = Math.min(Math.abs(p[0] - 14), Math.abs(p[0] + 13));
      let c = band ? YELLOW : OLIVE;
      c = c.map((v) => v * (0.72 + 0.5 * dirt));
      c = mix(c, WORN, 0.7 * ss(0.66, 0.74, chips));
      c = mix(c, RUST, 0.6 * ss(0.6, 0.78, dirt) * ss(0.45, 0.6, chips));
      // Welded joints between the casing's sections, and a line of stenciling on each quarter.
      if (seam < 0.5) c = c.map((v) => v * 0.4);
      const quarter = Math.abs(((((Math.atan2(p[2], p[1]) / (Math.PI / 2)) % 1) + 1) % 1) - 0.5);
      if (quarter < 0.05 && p[0] > -8 && p[0] < 10 && (p[0] + 8) % 3 < 1.9) c = mix(c, YELLOW, 0.6);
      return { c, refl: 0.07, gloss: 0.42, bump: 0.05 };
    },
    steel = () => ({ c: STEEL, refl: 0.3, gloss: 0.6, bump: 0 }),
    sheetMetal = (p) => ({ c: OLIVE.map((v) => v * (0.75 + 0.5 * fbm(p[0] * 0.2, p[1] * 0.2, p[2] * 0.2))), refl: 0.06, gloss: 0.3, bump: 0.02 });
  m.loft(
    [
      [-37, 0, 2.6, 2.6],
      [-28, 0, 5.4, 5.4],
      [-14, 0, 10.6, 10.6],
      [-6, 0, 12, 12],
      [14, 0, 12, 12],
      [24, 0, 10.6, 10.6],
      [32, 0, 7, 7],
      [36, 0, 3.6, 3.6],
    ],
    painted,
  );
  // The fuse, with the little propeller that arms it.
  m.tube([35.5, 0, 0], [39.5, 0, 0], 3.4, steel, 2.4);
  m.tube([39.5, 0, 0], [42, 0, 0], 1.1, steel);
  for (let i = 0; i < 4; i++) {
    const a = vane + (i * Math.PI) / 2,
      at = (x, r, t) => [x, r * Math.cos(a) - t * Math.sin(a), r * Math.sin(a) + t * Math.cos(a)];
    m.grid(
      [
        [at(40.4, 0.8, -0.9), at(41.4, 0.8, 0.9)],
        [at(40.4, 4.4, -1.2), at(41.4, 4.4, 1.2)],
      ],
      steel,
      false,
    );
  }
  // Fins, each a thin plate with an outer edge, and the ring round them.
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2,
      at = (x, r, t) => [x, r * Math.cos(a) - t * Math.sin(a), r * Math.sin(a) + t * Math.cos(a)],
      edge = (t) => [at(-17, 8.5, t), at(-28, 13, t), at(-42, 13, t)],
      root = (t) => [at(-17, 8, t), at(-28, 4, t), at(-42, 1, t)];
    m.grid([root(0.45), edge(0.45)], sheetMetal, false);
    m.grid([root(-0.45), edge(-0.45)], sheetMetal, false);
    m.grid([edge(-0.45), edge(0.45)], sheetMetal, false);
  }
  const ring = (x, r) => Array.from({ length: 48 }, (_, j) => [x, r * Math.cos((j / 24) * Math.PI), r * Math.sin((j / 24) * Math.PI)]);
  m.grid([ring(-42, 13.4), ring(-32, 13.4)], sheetMetal);
  m.grid([ring(-42, 12.7), ring(-32, 12.7)], sheetMetal);
  m.grid([ring(-42, 13.4), ring(-42, 12.7)], sheetMetal);
  m.grid([ring(-32, 13.4), ring(-32, 12.7)], sheetMetal);
  return m;
}

// A model rolled about its own axis, turned toward the viewer, tipped nose down, scaled
// and moved. Its markings go with it.
export function placed(model, { roll = 0, yaw = 0, dive = 0, k = 1, at = [0, 0, 0] } = {}) {
  const turn = (v, i, j, a) => {
      const o = [...v];
      o[i] = v[i] * Math.cos(a) - v[j] * Math.sin(a);
      o[j] = v[i] * Math.sin(a) + v[j] * Math.cos(a);
      return o;
    },
    there = (v) => turn(turn(turn(v, 1, 2, roll), 0, 2, yaw), 0, 1, -dive),
    back = (v) => turn(turn(turn(v, 0, 1, dive), 0, 2, -yaw), 1, 2, -roll),
    out = new Model();
  out.g = model.g.map(({ P, N, mat, wrap }) => ({
    P: P.map((r) => r.map((p) => there(p).map((v, i) => v * k + at[i]))),
    N: N.map((r) => r.map(there)),
    mat: (p, n) => mat(back(p.map((v, i) => (v - at[i]) / k)), back(n)),
    wrap,
  }));
  return out;
}
