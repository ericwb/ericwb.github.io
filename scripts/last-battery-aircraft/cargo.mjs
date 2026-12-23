// The supply drops of Last Battery: five loads, each on a wooden skid, and the cargo
// parachute, open and fallen. Three model units make one game unit; loads stand on y = 0.
import { Model, lin, mix, ss, noise, fbm, hash } from "./render.mjs";

const scale = (c, k) => c.map((v) => v * k);
const solid = (hex, o = {}) => {
  const c = lin(hex);
  return (p) => ({ c: scale(c, 0.88 + 0.24 * fbm(p[0] * 0.2, p[1] * 0.2, p[2] * 0.2)), refl: 0.04, gloss: 0.2, bump: 0.02, ...o });
};
// A plain box: six flat faces.
function box(m, x0, x1, y0, y1, z0, z1, mat) {
  const face = (a, b, c, d) =>
    m.grid(
      [
        [a, b],
        [d, c],
      ],
      mat,
      false,
    );
  face([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]);
  face([x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]);
  face([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]);
  face([x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]);
  face([x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]);
  face([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]);
}
// Boards running along x (or up, for `upright`), with grain, gaps and wear.
function wood(hex, { board = 9, upright = false, seed = 0 } = {}) {
  const base = lin(hex);
  return (p, n) => {
    const across = upright ? p[0] + p[2] : Math.abs(n[1]) > 0.7 ? p[2] : p[1],
      along = upright ? p[1] : p[0] + p[2],
      b = Math.floor(across / board),
      edge = Math.abs(across / board - b - 0.5) * 2,
      grain = fbm(along * 0.07 + b * 9 + seed, across * 1.3, seed),
      c = scale(base, (0.72 + 0.3 * hash(b + 40, seed)) * (0.7 + 0.6 * grain) * (1 - 0.75 * ss(0.86, 0.97, edge)));
    return { c, refl: 0.03, gloss: 0.12, bump: 0.05 };
  };
}
// Stencil letters as strokes in a 1 x 1 box, distance-tested.
const GLYPH = {
  "+": [
    [0.5, 0.08, 0.5, 0.92],
    [0.08, 0.5, 0.92, 0.5],
  ],
  F: [
    [0.2, 0, 0.2, 1],
    [0.2, 0.94, 0.85, 0.94],
    [0.2, 0.5, 0.7, 0.5],
  ],
  C: [
    [0.85, 0.94, 0.38, 0.94],
    [0.38, 0.94, 0.15, 0.7],
    [0.15, 0.7, 0.15, 0.3],
    [0.15, 0.3, 0.38, 0.06],
    [0.38, 0.06, 0.85, 0.06],
  ],
  L: [
    [0.2, 0, 0.2, 1],
    [0.2, 0.06, 0.82, 0.06],
  ],
  W: [
    [0, 1, 0.24, 0.04],
    [0.24, 0.04, 0.5, 0.75],
    [0.5, 0.75, 0.76, 0.04],
    [0.76, 0.04, 1, 1],
  ],
};
function inked(glyph, x, y, cx, cy, size) {
  const u = (x - cx) / size + 0.5,
    v = (y - cy) / size + 0.5;
  let d = 9;
  for (const [x0, y0, x1, y1] of GLYPH[glyph]) {
    const dx = x1 - x0,
      dy = y1 - y0,
      t = Math.max(0, Math.min(1, ((u - x0) * dx + (v - y0) * dy) / (dx * dx + dy * dy)));
    d = Math.min(d, Math.hypot(u - x0 - t * dx, v - y0 - t * dy));
  }
  return 1 - ss(0.1, 0.13, d);
}
// Paints a letter on the side facing the viewer.
const stencil = (mat, glyph, cx, cy, size, hex = "#f4ecd2") => {
  const ink = lin(hex);
  return (p, n) => {
    const r = mat(p, n);
    if (n[2] > 0.5) r.c = mix(r.c, ink, inked(glyph, p[0], p[1], cx, cy, size) * (0.8 + 0.2 * noise(p[0], p[1], 3)));
    return r;
  };
};

const PINE = "#b98a50",
  STEEL = solid("#7d8488", { refl: 0.22, gloss: 0.55 }),
  WEB = solid("#3f4630"),
  BUCKLE = solid("#a9aca6", { refl: 0.35, gloss: 0.7 });
// Runners and deck boards under every load.
function skid(m) {
  for (const x of [-24, 0, 24]) box(m, x - 4, x + 4, 0, 4, -23, 23, wood("#8d6a3e", { seed: x }));
  box(m, -32, 32, 4, 7, -24, 24, wood("#a37a47", { board: 8, seed: 5 }));
}
// Two webbing straps over the load, with a buckle on the near side.
function straps(m, y, z, xs = [-19, 19]) {
  for (const x of xs) {
    box(m, x - 1.8, x + 1.8, 5, y + 0.8, -z - 0.8, z + 0.8, WEB);
    box(m, x - 2.8, x + 2.8, 15, 20, z + 0.8, z + 1.8, BUCKLE);
  }
}

// Armor: a pine crate with a frame, steel plates standing proud of its top.
function armor() {
  const m = new Model(),
    frame = wood("#96703f", { board: 60, seed: 3 });
  skid(m);
  box(m, -28, 28, 7, 44, -20, 20, stencil(wood(PINE, { board: 9.3 }), "+", 0, 26, 27));
  for (const x of [-25, 25]) box(m, x - 3, x + 3, 7, 45, 20, 22, frame);
  for (const y of [10, 42]) box(m, -28, 28, y - 3, y + 3, 20, 21.6, frame);
  for (const [z, h, x] of [
    [-10, 54, -2],
    [-3, 56, 2],
    [4, 53, 0],
  ])
    box(m, x - 20, x + 20, 40, h, z - 1.6, z + 1.6, STEEL);
  straps(m, 45, 21);
  return m;
}
// Flak: an olive ammunition box, lid open a crack on two big shells.
function flak() {
  const m = new Model(),
    olive = wood("#66703f", { board: 12, seed: 8 }),
    brass = solid("#c39a45", { refl: 0.3, gloss: 0.65 }),
    tip = solid("#b5402c", { refl: 0.08, gloss: 0.4 });
  skid(m);
  box(m, -31, 31, 7, 36, -20, 20, stencil(olive, "F", 0, 21.5, 23, "#f0c93c"));
  for (const x of [-29, 29]) box(m, x - 2.4, x + 2.4, 7, 37, 20, 21.4, solid("#4a5230"));
  for (const [y, z, x] of [
    [41, 9, 0],
    [41, -6, 3],
  ]) {
    m.loft(
      [
        [x - 26, y, 0.05, 0.05],
        [x - 25.8, y, 5, 5],
        [x + 6, y, 5, 5],
        [x + 9, y, 4.4, 4.4],
      ],
      brass,
      { cz: z },
    );
    m.loft(
      [
        [x + 9, y, 4.4, 4.4],
        [x + 16, y, 3.8, 3.8],
        [x + 24, y, 2, 2],
        [x + 27, y, 0.05, 0.05],
      ],
      tip,
      { cz: z },
    );
  }
  straps(m, 46, 20, [-20, 19]);
  return m;
}
// Coolant: two blue steel drums with rolled hoops.
function coolant() {
  const m = new Model(),
    blue = lin("#3f78a0"),
    rust = lin("#6b4128");
  skid(m);
  for (const [i, x] of [-15.5, 15.5].entries()) {
    const paint = (p) => {
        const worn = ss(0.62, 0.75, fbm(p[0] * 0.18 + i * 7, p[1] * 0.18, p[2] * 0.18));
        let c = scale(blue, 0.8 + 0.4 * fbm(p[0] * 0.1, p[1] * 0.4, p[2] * 0.1));
        if (p[1] > 21 && p[1] < 39) c = mix(c, lin("#e6e9e4"), 0.9);
        return { c: mix(c, rust, worn * 0.6), refl: 0.1, gloss: 0.55, bump: 0.03 };
      },
      ring = (y, r) => Array.from({ length: 48 }, (_, j) => [x + r * Math.cos((j / 48) * 2 * Math.PI), y, r * Math.sin((j / 48) * 2 * Math.PI)]),
      hoop = (y) => [ring(y - 1.4, 14.5), ring(y - 0.7, 15.5), ring(y + 0.7, 15.5), ring(y + 1.4, 14.5)];
    m.grid([ring(7, 15), ring(8.4, 15), ring(8.6, 14.5), ...hoop(19), ...hoop(41), ring(51.4, 14.5), ring(51.6, 15), ring(53, 15)], paint);
    m.grid([ring(53, 15), ring(53, 13.6), ring(51.4, 13.4), ring(51.4, 0.05)], solid("#35678b", { refl: 0.1, gloss: 0.4 }));
    m.tube([x + 6, 51, 5], [x + 6, 53.6, 5], 2.4, STEEL);
  }
  // A placard strapped across both.
  box(m, -13, 13, 17, 43, 15.8, 16.8, stencil(solid("#e6e9e4"), "C", 0, 30, 20, "#1f4f76"));
  box(m, -31, 31, 13.4, 15.8, -15.8, 15.8, WEB);
  box(m, -31, 31, 44.6, 47, -15.8, 15.8, WEB);
  return m;
}
// Laser: a sealed graphite transit case with red corners and latches.
function laser() {
  const m = new Model(),
    shell = lin("#4b5157"),
    red = lin("#c03426"),
    mat = (p, n) => {
      const ex = Math.abs(p[0]) > 22,
        ey = p[1] < 15 || p[1] > 41,
        rib = Math.abs((((p[0] % 6) + 6) % 6) - 3) < 0.5 && n[2] > 0.5 && Math.abs(p[0]) > 13,
        c = ex && ey ? red : scale(shell, rib ? 0.55 : 0.9 + 0.2 * fbm(p[0] * 0.3, p[1] * 0.3, p[2] * 0.3));
      return { c: Math.abs(p[1] - 33) < 0.5 ? scale(c, 0.3) : c, refl: 0.08, gloss: 0.5, bump: 0.015 };
    };
  skid(m);
  m.loft(
    [
      [-30, 28, 19, 18, 9],
      [-29.6, 28, 20.4, 19.4, 9],
      [29.6, 28, 20.4, 19.4, 9],
      [30, 28, 19, 18, 9],
    ],
    stencil(mat, "L", 0, 26, 23),
  );
  for (const x of [-30, 30])
    m.loft(
      [
        [x - 0.05, 28, 19, 18, 9],
        [x + 0.05, 28, 0.1, 0.1, 9],
      ],
      mat,
    );
  for (const x of [-17, 17]) box(m, x - 3, x + 3, 29, 37, 19.2, 20.8, BUCKLE);
  m.path(
    [
      [-9, 48, 0],
      [-8, 53, 0],
      [8, 53, 0],
      [9, 48, 0],
    ],
    1.3,
    solid("#1f2224"),
  );
  return m;
}
// Wire: three coils of barbed wire lying on their sides around a W placard.
function wire() {
  const m = new Model(),
    strand = solid("#8a8f92", { refl: 0.3, gloss: 0.6 }),
    dull = solid("#77604e", { refl: 0.12, gloss: 0.3 });
  skid(m);
  for (let k = 0; k < 30; k++) {
    const x = -27 + (k / 29) * 54,
      r = 20.5 + 2.2 * (hash(k, 3) - 0.5),
      lean = 3 * (hash(k, 5) - 0.5),
      pts = Array.from({ length: 25 }, (_, j) => {
        const a = (j / 24) * 2 * Math.PI;
        return [x + lean * Math.sin(a) + (j / 24) * 1.8, 29 + r * Math.cos(a), r * 0.95 * Math.sin(a)];
      });
    m.path(pts, 0.62, k % 4 ? strand : dull);
    for (let j = 1; j < 24; j += 4) {
      const [px, py, pz] = pts[(j + k) % 24],
        out = [(py - 29) / r, pz / r];
      m.tube([px - 1.6, py - out[0], pz - out[1]], [px + 1.6, py + out[0] * 2.6, pz + out[1] * 2.6], 0.42, strand);
    }
  }
  // The spool showing dark through the strands.
  m.loft(
    [
      [-29, 29, 0.05, 0.05],
      [-28.8, 29, 15, 15],
      [28.8, 29, 15, 15],
      [29, 29, 0.05, 0.05],
    ],
    solid("#3b2f24", { refl: 0.01 }),
  );
  for (const x of [-30, 30])
    m.loft(
      [
        [x - 1.2, 29, 0.05, 0.05],
        [x - 1.1, 29, 17, 17],
        [x + 1.1, 29, 17, 17],
        [x + 1.2, 29, 0.05, 0.05],
      ],
      wood("#8d6a3e", { board: 8 }),
    );
  box(m, -14, 14, 16, 42, 22.5, 24, stencil(wood("#c89a5c", { board: 13 }), "W", 0, 29, 20, "#2a221a"));
  return m;
}
export const LOADS = { repair: armor, flak, cool: coolant, laser, wire };

// Parachutes. Colors alternate by gore.
const CLOTH = { green: ["#7f9862", "#617b47"], red: ["#cf4a3b", "#e8dccb"], orange: ["#c8683a", "#e6d9bd"] };
export const GORES = 14;
// Open: a ribbed dome, each gore bellying out between its lines and curving up at the hem.
export function openChute(color) {
  const [a, b] = CLOTH[color].map(lin),
    m = new Model(),
    R = 60,
    N = GORES * 10,
    T = 30;
  m.grid(
    Array.from({ length: T }, (_, i) =>
      Array.from({ length: N }, (_, j) => {
        const around = (j / N) * 2 * Math.PI + Math.PI / GORES,
          belly = Math.abs(Math.sin(((j / N) * GORES * Math.PI) % Math.PI)),
          t = 0.07 + (i / (T - 1)) * (1.62 - 0.1 * belly),
          r = R * Math.sin(Math.min(t, 1.75)) * (0.93 + 0.07 * belly * Math.min(1, t));
        return [r * Math.cos(around), 50 * Math.cos(t) + 2, r * Math.sin(around)];
      }),
    ),
    (p, n) => {
      const g = (((Math.atan2(p[2], p[0]) - Math.PI / GORES) / (2 * Math.PI)) * GORES + GORES * 2) % GORES,
        i = Math.floor(g),
        seam = ss(0.42, 0.49, Math.abs(g - i - 0.5)),
        inside = p[0] * n[0] + p[1] * n[1] + p[2] * n[2] < 0,
        fold = 0.9 + 0.2 * noise(g * 3, p[1] * 0.1, 0),
        c = scale(i % 2 ? a : b, fold * (1 - 0.45 * seam) * (inside ? 0.5 : 1));
      // Sun glowing through thin cloth.
      return { c, refl: 0.02, gloss: 0.1, bump: 0.05, glow: scale(c, 0.22) };
    },
  );
  return m;
}
// Fallen: a low heap of folded cloth.
export function fallenChute(color) {
  const [a, b] = CLOTH[color].map(lin),
    m = new Model(),
    n = 80,
    height = (x, z) => {
      const d = Math.hypot(x / 62, z / 34),
        edge = Math.max(0, 1 - d * d);
      return edge ** 0.6 * (5 + 9 * fbm(x * 0.05 + 3, z * 0.05, 1) + 4 * Math.abs(Math.sin(x * 0.16 + 3 * noise(x * 0.04, z * 0.08, 2))));
    };
  m.grid(
    Array.from({ length: n }, (_, i) =>
      Array.from({ length: n }, (_, j) => {
        const x = -62 + (124 * i) / (n - 1),
          w = 34 * Math.sqrt(Math.max(0, 1 - (x / 62) ** 2)),
          z = -w + (2 * w * j) / (n - 1);
        return [x, height(x, z), z];
      }),
    ),
    (p) => {
      const s = Math.sin(p[0] * 0.17 + 2.4 * noise(p[0] * 0.05, p[2] * 0.05, 4)),
        c = scale(mix(a, b, ss(-0.15, 0.15, s)), 0.75 + 0.3 * fbm(p[0] * 0.2, p[1] * 0.3, p[2] * 0.2));
      return { c, refl: 0.02, gloss: 0.1, bump: 0.08, glow: scale(c, 0.08) };
    },
    false,
  );
  return m;
}
// Shot through: the canopy has lost its air. Its gores stream up from the lines in
// ragged strips, some of them gone; `flutter` (0..1) moves the cloth.
export function tornChute(color, flutter) {
  const cloth = CLOTH[color].map(lin),
    m = new Model();
  for (let g = 0; g < GORES; g++) {
    if (g % 5 === 3) continue;
    const mid = ((g + 0.5) / GORES) * 2 * Math.PI,
      length = 34 + 30 * hash(g, 11),
      T = 16,
      N = 8;
    m.grid(
      Array.from({ length: T }, (_, i) =>
        Array.from({ length: N }, (_, j) => {
          const t = i / (T - 1),
            u = j / (N - 1) - 0.5,
            wave = Math.sin(t * 6 + g * 2.1 + flutter * 2 * Math.PI) * 7 * t,
            wide = ((1 - 0.55 * t) * (2 * Math.PI)) / GORES,
            r = 30 * (1 - 0.35 * t) + wave,
            a = mid + u * wide,
            // The loose end is torn to an uneven edge.
            tear = t > 0.8 ? (t - 0.8) * 40 * (hash(g * 9 + j, 5) - 0.6) : 0;
          return [r * Math.cos(a) + 5 * t * Math.sin(flutter * 2 * Math.PI + g), t * length + tear, r * Math.sin(a)];
        }),
      ),
      (p) => {
        const c = scale(cloth[g % 2], 0.65 + 0.5 * noise(p[0] * 0.12, p[1] * 0.12, g));
        return { c, refl: 0.02, gloss: 0.1, bump: 0.12, glow: scale(c, 0.18) };
      },
      false,
    );
  }
  return m;
}
