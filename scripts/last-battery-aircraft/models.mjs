// Set B, the Cold War aircraft of Last Battery: original designs, not copies of real types.
import { Model, lin, mix, ss, noise, fbm, hash } from "./render.mjs";
import { bomb, placed, LENGTH } from "./bomb.mjs";
const line = (v, step, w = 0.13, o = 0) => {
  const d = Math.abs(((((v + o) % step) + step) % step) - step / 2);
  return 1 - ss(w * 0.5, w * 1.6, Math.abs(d - 0));
};
// generic painted metal: scheme(p,n)->linear colour, plus panels, soot, streaks
function paint(scheme, { px = 9, py = 5.5, wear = 0.5, refl = 0.05, gloss = 0.3, cy = 0, extra } = {}) {
  return (p, n) => {
    let c = scheme(p, n);
    const ix = Math.floor(p[0] / px + 0.5),
      iy = Math.floor((p[1] - cy) / py + 0.5),
      iz = Math.floor(p[2] / 8);
    c = c.map((v) => v * (0.93 + 0.14 * hash(ix * 7 + iz, iy)));
    const side = Math.abs(n[1]) < 0.8;
    let l = line(p[0], px);
    if (side) l = Math.max(l, line(p[1] - cy, py, 0.11));
    else l = Math.max(l, line(p[2], 8, 0.12));
    const st = fbm(p[0] * 0.12, p[1] * 0.9, p[2] * 0.5);
    c = c.map((v) => v * (1 - 0.42 * l) * (1 - wear * 0.45 * ss(0.5, 0.8, st)));
    const fade = fbm(p[0] * 0.25 + 5, p[1] * 0.25, p[2] * 0.25);
    c = mix(
      c,
      c.map((v) => v * 1.25 + 0.015),
      wear * 0.7 * ss(0.45, 0.75, fade),
    );
    let r = { c, refl, gloss, bump: 0.035 };
    const e = extra?.(p, n, r);
    return e ?? r;
  };
}
const flat = (h, o = {}) => {
  const c = lin(h);
  return () => ({ c, refl: 0.04, gloss: 0.2, bump: 0, ...o });
};
const RUB = flat("#191a18"),
  METAL = flat("#6d6c66", { refl: 0.25, gloss: 0.5 }),
  DARK = flat("#0c0d0c", { refl: 0.02 }),
  STRUT = flat("#3a3d38");
const GLASS = { c: [0.012, 0.018, 0.022], refl: 0.16, gloss: 0.95, bump: 0.02 };
const HOLE = { c: [0.006, 0.006, 0.005], refl: 0.01, gloss: 0.1, bump: 0 };
const soot = (r, k) => {
  r.c = r.c.map((v) => v * (1 - k));
  r.refl *= 1 - k;
  return r;
};
// rounded rectangle signed distance (x,y centre, half sizes)
const rr = (x, y, cx, cy, hx, hy, r = 0.8) => {
  const a = Math.max(0, Math.abs(x - cx) - hx + r),
    b = Math.max(0, Math.abs(y - cy) - hy + r);
  return Math.hypot(a, b) - r;
};
const frame = (r, d, fill, w = 0.45) => {
  if (d < 0) return fill;
  if (d < w) {
    r.c = r.c.map((v) => v * 0.45);
  }
  return r;
};
const camo = (a, b, c, belly, split = -3, s = 0.055, soft = 0.02) => {
  a = lin(a);
  b = lin(b);
  c = lin(c);
  belly = lin(belly);
  return (p, n) => {
    const f = fbm(p[0] * s + 3, p[1] * s * 1.2, p[2] * s * 0.9 + 7),
      g = fbm(p[0] * s * 1.1 + 30, p[1] * s, p[2] * s + 2);
    let q = mix(a, b, ss(0.5 - soft, 0.5 + soft, f));
    q = mix(q, c, ss(0.6 - soft, 0.6 + soft, g));
    const e = split + 1.2 * (noise(p[0] * 0.12, 0, 0) - 0.5);
    return mix(q, belly, n[1] < -0.55 ? 1 : ss(e + 0.35, e - 0.35, p[1]) * (n[1] < 0.3 ? 1 : 0));
  };
};
const YEL = lin("#e0b01c");
const mir = (f) => {
  f(1);
  f(-1);
};

function heliSkids(m, zc = 9, y = -19) {
  mir((s) => {
    m.path(
      [
        [-26, y, s * zc],
        [20, y, s * zc],
        [25, y + 1, s * zc],
        [29, y + 4.5, s * zc],
      ],
      0.85,
      RUB,
    );
    m.tube([-11, -8, s * 3], [-13, y, s * zc], 0.75, STRUT);
    m.tube([13, -8, s * 3], [14, y, s * zc], 0.75, STRUT);
  });
}
// `tailDead`: the tail rotor has stopped, as when a hit sends it spinning.
export function helicopter(tailDead = false) {
  // cold-war turbine utility
  const m = new Model(),
    S = camo("#4d5a35", "#6b6440", "#333c28", "#4a5238", -30);
  const hull = paint(S, {
    px: 7.5,
    py: 4.6,
    wear: 0.6,
    extra: (p, n, r) => {
      const s = Math.abs(n[2]) > 0.3;
      // windscreen, chin, pilot door window
      if (p[0] > 22 && p[1] > -1.8 && p[1] < 6.3 - (p[0] - 22) * 0.16 && !(s && p[0] < 24)) {
        if (Math.abs(p[2]) < 0.5 || line(p[0], 50, 0.5, 3) > 0.5) return { ...r, c: r.c.map((v) => v * 0.6) };
        return GLASS;
      }
      if (p[0] > 31 && p[1] < -4.4 && p[1] > -8.5 && Math.abs(p[2]) > 1.2) return GLASS;
      if (s) {
        let d = rr(p[0], p[1], 17, 1.6, 3.6, 3.2, 1);
        if (d < 0.4) return frame(r, d, GLASS);
        d = rr(p[0], p[1], -1, -0.8, 10.5, 7, 1);
        if (d < 0.5) {
          if (d < 0) {
            if (p[1] < -6.6) return { c: lin("#4a4a3c"), refl: 0.05, gloss: 0.2, bump: 0 };
            const sx = Math.hypot(p[0] - 3, p[1] - 1.6);
            if (sx < 1.7 || (Math.abs(p[0] - 3) < 2.1 && p[1] < 0.4 && p[1] > -5)) return { c: lin(sx < 1.7 ? "#4a5138" : "#39422b"), refl: 0.03, gloss: 0.1, bump: 0 };
            const q = Math.hypot(p[0] + 5, p[1] - 1.2);
            if (q < 1.6 || (Math.abs(p[0] + 5) < 2 && p[1] < 0.2 && p[1] > -5)) return { c: lin(q < 1.6 ? "#3c4330" : "#2c3422"), refl: 0.03, gloss: 0.1, bump: 0 };
          }
          return frame(r, d, HOLE);
        }
        if (rr(p[0], p[1], -17, -3.4, 2.8, 0.55, 0.2) < 0) r.c = lin("#c9b35b").map((v) => v * 0.7);
      }
      return r;
    },
  });
  m.loft(
    [
      [-26, 2, 4.6, 3.6],
      [-19, 0.6, 7.4, 6.6, 2.4],
      [-10, -0.8, 9.2, 8.4, 3],
      [8, -0.8, 9.4, 8.6, 3],
      [18, -1, 9, 8.2, 2.7],
      [27, -2.6, 6.8, 7, 2.4],
      [34, -4.2, 4.2, 5, 2.1],
      [38, -4.9, 1.8, 2.6],
      [38.9, -5, 0.05, 0.05],
    ],
    hull,
  );
  m.loft(
    [
      [-74, 6.8, 0.05, 0.05],
      [-73.5, 6.8, 1.3, 0.9],
      [-55, 5.4, 2.2, 1.4],
      [-36, 3.6, 3.4, 2.4],
      [-20, 1.8, 6, 4.8],
    ],
    paint(S, {
      px: 7,
      py: 3.6,
      wear: 0.6,
      extra: (p, n, r) => {
        if (p[0] > -62 && p[0] < -59) r.c = mix(r.c, YEL, 0.75);
        return r;
      },
    }),
  );
  m.wing(
    [
      { x: -64, y: 6, z: 0, c: 9, t: 0.13 },
      { x: -73, y: 22, z: 0, c: 5.4, t: 0.1 },
    ],
    paint(S, { px: 6 }),
    "z",
  );
  mir((s) =>
    m.wing(
      [
        { x: -50, y: 4.5, z: s, c: 6, t: 0.12 },
        { x: -51, y: 4.5, z: s * 13, c: 5, t: 0.1 },
      ],
      paint(S),
    ),
  );
  m.loft(
    [
      [-28, 7.6, 1.8, 1.9],
      [-22, 8.6, 3.4, 3.6],
      [-10, 10.2, 4.4, 5, 2.6],
      [3, 10.2, 4.4, 5, 2.6],
      [9, 9.4, 3, 4],
      [12, 8.4, 0.05, 0.05],
    ],
    paint(S, {
      px: 6,
      py: 3,
      wear: 0.7,
      extra: (p, n, r) => {
        if (Math.abs(n[2]) > 0.5 && rr(p[0], p[1], 3.5, 10.4, 2.6, 1.7, 0.4) < 0) {
          r.c = r.c.map((v) => v * (line(p[1], 0.9, 0.2) > 0.4 ? 0.7 : 0.12));
        }
        if (p[0] < -12) soot(r, 0.6 * ss(-12, -24, p[0]));
        return r;
      },
    }),
  );
  m.tube([-29, 7.8, 0], [-23, 8.2, 0], 2.1, DARK, 1.8);
  m.tube([-1, 13, 0], [-1, 21, 0], 1.1, METAL, 0.8);
  m.tube([-4, 20.6, 0], [2, 20.6, 0], 0.9, DARK);
  mir((s) => m.tube([-1, 14, s * 2.4], [-1, 20, s * 1.4], 0.3, METAL));
  heliSkids(m, 9.5, -18.5);
  m.tube([30, -9, 0], [41, -9.6, 0], 0.25, METAL);
  // door gun
  m.tube([2, -6, 9], [2, -3.6, 11], 0.4, DARK);
  m.tube([0, -3.4, 11], [11, -4.4, 12.4], 0.5, DARK);
  m.spin([-1, 21, 0], "y", 58, 2, 2.1, { blur: 0.5, off: 0.35, tip: YEL });
  m.spin([-73, 20, 1.5], "z", 9.5, 2, 1, { blur: 1.1, still: tailDead });
  return m;
}
// The friendly supply plane wears white with yellow bands.
const SUP = (p, n) => mix(lin("#c9cdc9"), lin("#9aa09d"), n[1] < -0.5 ? 1 : 0);
const band = (p, r, x0, x1) => {
  if (p[0] > x0 && p[0] < x1) {
    r.c = YEL.map((v) => v * 0.95);
  }
  return r;
};
const nac = (m, x, y, z, S, o = {}) => {
  const { l = 26, r = 4.2, rad = true, pr = 12.5, bl = 4 } = o;
  m.loft(
    [
      [x - l, y + 0.4, 0.05, 0.05],
      [x - l * 0.8, y + 0.3, r * 0.45, r * 0.45],
      [x - l * 0.45, y, r * 0.85, r * 0.85],
      [x - 6, y, r, r],
      [x - 1.4, y, r * 0.98, r * 0.98],
      [x, y, r * 0.8, r * 0.8],
    ],
    paint(S, {
      px: 5,
      py: 4,
      cy: y,
      wear: 0.7,
      extra: (p, n, q) => {
        const k = ss(x - 9, x - l, p[0]);
        if (p[1] < y + 1) soot(q, 0.7 * k);
        if (p[0] > x - 7 && p[0] < x - 6.4) q.c = q.c.map((v) => v * 0.35);
        return q;
      },
    }),
    { cz: z },
  );
  m.tube([x - 0.2, y, z], [x + 0.15, y, z], r * 0.78, rad ? DARK : METAL);
  if (!rad) m.tube([x + 0.1, y - r * 0.95, z], [x + 0.4, y - r * 0.95, z], r * 0.3, DARK);
  m.loft(
    [
      [x, y, r * 0.42, r * 0.42],
      [x + 2.4, y, r * 0.34, r * 0.34],
      [x + 4.4, y, 0.05, 0.05],
    ],
    METAL,
    { cz: z },
  );
  m.spin([x + 1.8, y, z], "x", pr, bl, 1.15, { blur: 0.75, base: 0.13, solid: 0.7, tip: YEL, off: z * 0.3 });
};
export function transport(sup = false) {
  // high-wing four turboprop with ramp
  const m = new Model(),
    S = sup ? SUP : camo("#525f3a", "#7a6c48", "#363f2a", "#9a9f98", -6.2);
  m.loft(
    [
      [-66, 5.6, 0.05, 0.05],
      [-65, 5.6, 1.2, 1],
      [-52, 4, 4.2, 4, 2.2],
      [-36, 1.2, 7.6, 7.4, 2.4],
      [-22, -0.6, 9.6, 9, 2.5],
      [30, -0.6, 9.8, 9.2, 2.5],
      [43, -1.2, 9, 8.6, 2.4],
      [52, -3.2, 6.4, 6.4, 2.2],
      [58, -4.8, 3.4, 3.6],
      [60.8, -5.4, 0.05, 0.05],
    ],
    paint(S, {
      px: 8.5,
      py: 4.8,
      wear: sup ? 0.35 : 0.65,
      refl: sup ? 0.1 : 0.05,
      extra: (p, n, r) => {
        const s = Math.abs(n[2]) > 0.35;
        if (p[0] > 44 && p[0] < 54.5 && p[1] > -1 && p[1] < 6.4 - (p[0] - 44) * 0.36) {
          return line(p[0], 3.6, 0.4, 0.4) > 0.4 || line(p[2], 4.4, 0.35) > 0.4 ? { ...r, c: r.c.map((v) => v * 0.5) } : GLASS;
        }
        if (s) {
          for (const x of [36, 24, 12, -2]) {
            const d = rr(p[0], p[1], x, 2, 1.3, 1.3, 1);
            if (d < 0.4) return frame(r, d, GLASS);
          }
          const d = rr(p[0], p[1], -16, -2, 3.4, 5.6, 0.7);
          if (d < 0.5) return frame(r, d, sup ? { ...r } : HOLE);
          if (Math.abs(p[1] - (-4 + (-22 - p[0]) * 0.26)) < 0.16 && p[0] < -24 && p[0] > -54) r.c = r.c.map((v) => v * 0.35);
        }
        if (p[0] > 57.2) r.c = lin("#22241f");
        if (sup) band(p, r, -42, -35);
        return r;
      },
    }),
  );
  mir((s) =>
    m.loft(
      [
        [-16, -8.6, 0.05, 0.05],
        [-12, -8, 2.6, 2],
        [8, -8, 3.4, 2.8, 2.6],
        [16, -8, 2.4, 2],
        [21, -8.2, 0.05, 0.05],
      ],
      paint(S),
      { cz: s * 8.4 },
    ),
  );
  m.wing(
    [
      { x: -34, y: 7, z: 0, c: 29, t: 0.07 },
      { x: -45, y: 12, z: 0, c: 19, t: 0.1 },
      { x: -54, y: 30, z: 0, c: 11, t: 0.09 },
    ],
    paint(S, {
      px: 7,
      extra: (p, n, r) => {
        if (sup && p[1] > 21 && p[1] < 25) r.c = YEL;
        if (!sup && p[1] > 21.5 && p[1] < 25 && p[0] < -54) r.c = lin("#8f2f22");
        if (Math.abs(p[0] + 60.5) < 0.18) r.c = r.c.map((v) => v * 0.4);
        return r;
      },
    }),
    "z",
  );
  mir((s) => {
    m.wing(
      [
        { x: -49, y: 6, z: s * 2, c: 14, t: 0.1 },
        { x: -54, y: 6, z: s * 28, c: 7, t: 0.09 },
      ],
      paint(S),
    );
    m.wing(
      [
        { x: 14, y: 9.6, z: 0, c: 22, t: 0.15 },
        { x: 14, y: 9.4, z: s * 30, c: 21, t: 0.14 },
        { x: 9, y: 9.4, z: s * 72, c: 11, t: 0.11 },
      ],
      paint(S, {
        wear: 0.6,
        extra: (p, n, r) => {
          if (Math.abs(p[0] + 2) < 0.16 && Math.abs(p[2]) > 8) r.c = r.c.map((v) => v * 0.35);
          if (sup && Math.abs(p[2]) > 56 && Math.abs(p[2]) < 61) r.c = YEL;
          for (const z of [22, 43]) if (n[1] < 0 && Math.abs(Math.abs(p[2]) - z) < 2.4 && p[0] < 4) soot(r, 0.45);
          return r;
        },
      }),
    );
    nac(m, 26, 7.4, s * 22, S, { l: 27, r: 3.4, rad: false, pr: 11.5 });
    nac(m, 24, 7.6, s * 43, S, { l: 26, r: 3.4, rad: false, pr: 11.5 });
  });
  return m;
}
const pod = (m, x, y, z, l, r, S, o = {}) => {
  m.loft(
    [
      [x - l, y, r * 0.45, r * 0.45],
      [x - l * 0.75, y, r * 0.72, r * 0.72],
      [x - l * 0.3, y, r, r],
      [x - 1, y, r * 0.98, r * 0.98],
      [x, y, r * 0.86, r * 0.86],
    ],
    paint(S, {
      px: 6,
      py: 5,
      cy: y,
      wear: 0.35,
      extra: (p, n, q) => {
        if (p[0] > x - 1.4) return { c: lin("#8c8c88"), refl: 0.3, gloss: 0.6 };
        if (p[0] < x - l * 0.78) return { c: lin("#4b463f"), refl: 0.2, gloss: 0.4 };
        return q;
      },
    }),
    { cz: z },
  );
  m.tube([x - 0.1, y, z], [x + 0.05, y, z], r * 0.8, DARK);
  m.tube([x - l - 0.05, y, z], [x - l + 0.2, y, z], r * 0.42, DARK);
};
// `bay`: the bomb doors are open; `loaded`: the bomb is still in its rack.
export function bomber(bay = false, loaded = bay) {
  // swept-wing cold war jet, glazed nose
  const m = new Model(),
    S = camo("#465238", "#756846", "#2f3826", "#a4aaa6", -2.6);
  m.loft(
    [
      [-68, 2.4, 0.05, 0.05],
      [-67, 2.4, 2, 1.8],
      [-50, 1.2, 4.4, 4],
      [-28, 0.2, 6.6, 6],
      [-6, 0, 7.6, 6.8],
      [32, -0.2, 7.6, 6.8],
      [46, -1, 6.4, 5.8],
      [56, -2.4, 4.2, 4],
      [63, -3.4, 1.6, 1.6],
      [65, -3.6, 0.05, 0.05],
    ],
    paint(S, {
      px: 8,
      py: 4.4,
      wear: 0.6,
      refl: 0.07,
      extra: (p, n, r) => {
        if (p[0] > 54 && (p[1] < -1.4 || p[0] > 58)) {
          const f = line(p[0], 3.2, 0.4) + line(p[1], 2.4, 0.35);
          return f > 0.5 ? { ...r, c: r.c.map((v) => v * 0.5) } : GLASS;
        }
        if (p[0] < -63.5) return GLASS;
        if (bay && p[1] < -4.4 && p[0] > -13 && p[0] < 19) return HOLE;
        if (p[1] < -5.2 && p[0] > -14 && p[0] < 20 && (Math.abs(p[0] + 14) < 0.3 || Math.abs(p[0] - 20) < 0.3 || Math.abs(p[2]) < 0.25)) r.c = r.c.map((v) => v * 0.25);
        return r;
      },
    }),
  );
  m.loft(
    [
      [28, 5.4, 0.05, 0.05],
      [33, 7.6, 2, 2.4],
      [40, 8, 2.6, 3],
      [47, 5.6, 1.8, 2.4],
      [51, 3.4, 0.05, 0.05],
    ],
    (p) => (line(p[0], 4.6, 0.5, 0.6) > 0.5 ? { c: lin("#30352c"), refl: 0.05 } : GLASS),
  );
  m.wing(
    [
      { x: -36, y: 5, z: 0, c: 28, t: 0.08 },
      { x: -46, y: 12, z: 0, c: 19, t: 0.1 },
      { x: -60, y: 30, z: 0, c: 10, t: 0.09 },
    ],
    paint(S, {
      px: 7,
      extra: (p, n, r) => {
        if (p[1] > 20 && p[1] < 24) r.c = lin("#8f2a20");
        return r;
      },
    }),
    "z",
  );
  mir((s) => {
    m.tube([-66, 1.8, s * 0.8], [-74, 1.8, s * 0.8], 0.42, DARK);
    m.wing(
      [
        { x: -48, y: 4, z: 0, c: 15, t: 0.1 },
        { x: -60, y: 5, z: s * 26, c: 7, t: 0.09 },
      ],
      paint(S),
    );
    m.wing(
      [
        { x: 30, y: 4, z: s * 4, c: 32, t: 0.13 },
        { x: 18, y: 4, z: s * 22, c: 25, t: 0.12 },
        { x: -12, y: 2.6, z: s * 66, c: 11, t: 0.1 },
      ],
      paint(S, {
        extra: (p, n, r) => {
          if (n[1] > 0 && [30, 46].some((z) => Math.abs(Math.abs(p[2]) - z) < 0.3)) r.c = r.c.map((v) => v * 0.4);
          return r;
        },
      }),
    );
    pod(m, 26, 1.4, s * 13, 46, 5.2, S);
  });
  if (bay) {
    // doors hanging open
    mir((s) =>
      m.grid(
        [
          [-13, -6.4],
          [19, -6.4],
        ].map(([x, y]) => [
          [x, y, s * 4.4],
          [x, y - 2, s * 6],
        ]),
        paint(S),
        false,
      ),
    );
    // As long as the falling one, 24 game units; the game draws the bomber 1.35 times up.
    if (loaded) m.g.push(...placed(bomb(), { k: 24 / 1.35 / LENGTH, at: [2, -8.4, 0] }).g);
  }
  return m;
}
