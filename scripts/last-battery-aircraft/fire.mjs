// Fire for Last Battery, from a small fluid simulation: hot gas rises from a burning bed,
// swirls, cools and dies, and is colored by its temperature. Returns looping RGBA frames.
import { noise } from "./render.mjs";

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Temperature to color: deep red at the edge of a flame through orange to pale yellow.
const RAMP = [
  [0.0, 70, 12, 4, 0],
  [0.1, 120, 24, 6, 0.1],
  [0.22, 196, 52, 10, 0.55],
  [0.38, 240, 104, 20, 0.86],
  [0.58, 255, 164, 50, 0.95],
  [0.78, 255, 214, 112, 1],
  [1.0, 255, 246, 206, 1],
];
function color(t, out, o) {
  t = clamp(t, 0, 1);
  let i = 0;
  while (i < RAMP.length - 2 && t > RAMP[i + 1][0]) i++;
  const a = RAMP[i],
    b = RAMP[i + 1],
    k = (t - a[0]) / (b[0] - a[0]);
  for (let q = 0; q < 3; q++) out[o + q] = a[q + 1] + (b[q + 1] - a[q + 1]) * k;
  out[o + 3] = 255 * (a[4] + (b[4] - a[4]) * k);
}

// `bed` is the burning width and `lift` how hard the heat rises, both for a W x H frame;
// `steady` is the least heat a patch of the bed gives, and `root`
// rounds off that many rows at the base, for a flame that burns in the open.
export function burn({ W, H, bed, lift = 0.035, updraft = 1.5, swirl = 0.13, cooling = 0.011, frames = 40, every = 2, seed = 0, warm = 220, steady = 0, root = 0 }) {
  const n = W * H;
  let u = new Float32Array(n),
    v = new Float32Array(n),
    T = new Float32Array(n),
    a = new Float32Array(n),
    b = new Float32Array(n),
    c = new Float32Array(n);
  const p = new Float32Array(n),
    div = new Float32Array(n),
    curl = new Float32Array(n);
  // Row 0 is the ground; y grows upward.
  const sample = (f, x, y) => {
    x = clamp(x, 0, W - 1.001);
    y = clamp(y, 0, H - 1.001);
    const i = x | 0,
      j = y | 0,
      s = x - i,
      t = y - j,
      o = j * W + i;
    return (f[o] * (1 - s) + f[o + 1] * s) * (1 - t) + (f[o + W] * (1 - s) + f[o + W + 1] * s) * t;
  };
  const step = (time) => {
    // The bed: patches that flare and fade along its width.
    for (let y = 0; y < 4; y++)
      for (let x = 0; x < W; x++) {
        const d = Math.abs(x - W / 2 + 0.5) / (bed / 2),
          o = y * W + x;
        if (d < 1) {
          const patch = noise(x * 0.085 + seed, time * 0.045, 1) * 0.65 + noise(x * 0.23, time * 0.1 + seed, 5) * 0.55,
            hot = clamp((patch - 0.36) * 2.6, steady, 1.15) * Math.min(1, (1 - d) * 5) * (1 - 0.45 * d);
          T[o] = T[o] * 0.35 + hot * 0.65;
          u[o] += (noise(x * 0.11, time * 0.09, 9 + seed) - 0.5) * 0.3 - ((x - W / 2) / bed) * 0.05;
        }
      }
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const o = y * W + x;
        v[o] += lift * T[o];
        curl[o] = (v[o + 1] - v[o - 1] - u[o + W] + u[o - W]) * 0.5;
      }
    // Put back the small swirls the coarse grid smooths away.
    for (let y = 2; y < H - 2; y++)
      for (let x = 2; x < W - 2; x++) {
        const o = y * W + x,
          gx = (Math.abs(curl[o + 1]) - Math.abs(curl[o - 1])) * 0.5,
          gy = (Math.abs(curl[o + W]) - Math.abs(curl[o - W])) * 0.5,
          l = Math.hypot(gx, gy) + 1e-5;
        u[o] += swirl * (gy / l) * curl[o];
        v[o] -= swirl * (gx / l) * curl[o];
      }
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const o = y * W + x;
        div[o] = (u[o + 1] - u[o - 1] + v[o + W] - v[o - W]) * 0.5;
      }
    for (let it = 0; it < 36; it++) {
      for (let y = 1; y < H - 1; y++)
        for (let x = 1; x < W - 1; x++) {
          const o = y * W + x;
          p[o] = (p[o - 1] + p[o + 1] + p[o - W] + p[o + W] - div[o]) * 0.25;
        }
      for (let x = 0; x < W; x++) p[x] = p[x + W];
    }
    for (let y = 1; y < H - 1; y++)
      for (let x = 1; x < W - 1; x++) {
        const o = y * W + x;
        u[o] -= (p[o + 1] - p[o - 1]) * 0.5;
        v[o] -= (p[o + W] - p[o - W]) * 0.5;
      }
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const o = y * W + x,
          X = x - u[o],
          // Air drawn in below carries everything up, faster above the bed.
          Y = y - v[o] - updraft * Math.min(1, 0.35 + y / 24);
        a[o] = sample(u, X, Y) * 0.985;
        b[o] = y ? sample(v, X, Y) * 0.985 : 0;
        c[o] = Math.max(0, sample(T, X, Y) * 0.992 - cooling);
      }
    [u, a] = [a, u];
    [v, b] = [b, v];
    [T, c] = [c, T];
  };
  for (let i = 0; i < warm; i++) step(i);
  // Extra frames at the end fade into the start, so the loop has no seam.
  const blend = Math.round(frames * 0.35),
    shots = [];
  for (let f = 0; f < frames + blend; f++) {
    for (let i = 0; i < every; i++) step(warm + f * every + i);
    shots.push(T.slice());
  }
  return Array.from({ length: frames }, (_, f) => {
    const out = new Uint8ClampedArray(n * 4),
      k = f < blend ? 1 - f / blend : 0;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const s = y * W + x,
          t = k ? shots[f][s] * Math.sqrt(1 - k) + shots[f + frames][s] * Math.sqrt(k) * 0.98 : shots[f][s],
          // Never touch the frame's edge.
          side = (x - W / 2 + 0.5) / (bed / 2),
          base = root ? clamp(y / root - 0.55 * side * side, 0, 1) : 1,
          rim = Math.min(1, x / 6, (W - 1 - x) / 6, (H - 1 - y) / 12) * base * (2 - base);
        color(t * rim, out, ((H - 1 - y) * W + x) * 4);
      }
    return out;
  });
}
