// Geometry built in code. Every mesh is position, normal, tint (rgb, a = how much of the instance
// colour replaces it) and surface (roughness, glow, metal). z is up; x is forward.
const V = 13;
export class Mesh {
  constructor() { this.v = []; this.i = []; this.tint = [1, 1, 1, 1]; this.surf = [0.75, 0, 0]; }
  mat(tint, surf) { if (tint) this.tint = tint.length === 4 ? tint : [...tint, 0]; if (surf) this.surf = surf; return this; }
  vert(p, n) { this.v.push(p[0], p[1], p[2], n[0], n[1], n[2], ...this.tint, ...this.surf); return this.v.length / V - 1; }
  quad(a, b, c, d) {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [d[0] - a[0], d[1] - a[1], d[2] - a[2]];
    let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const l = Math.hypot(...n) || 1; n = n.map((x) => x / l);
    const k = [a, b, c, d].map((p) => this.vert(p, n)); this.i.push(k[0], k[1], k[2], k[0], k[2], k[3]); return this;
  }
  // Box with chamfered long edges when `bev` is given; centred on (x, y), sitting on z.
  box(x, y, z, hx, hy, h, bev = 0) {
    const ring = (e, zz) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => [x + i * (hx - e), y + j * (hy - e), zz]);
    const rings = bev ? [ring(bev, z), ring(0, z + bev), ring(0, z + h - bev), ring(bev, z + h)] : [ring(0, z), ring(0, z + h)];
    for (let k = 1; k < rings.length; k++) for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(rings[k - 1][i], rings[k - 1][j], rings[k][j], rings[k][i]); }
    this.quad(...rings.at(-1)); this.quad(...rings[0].reverse()); return this;
  }
  // Smooth surface of revolution about an axis from a to b; prof = [[t, radius], ...]; squash flattens x on an upright one.
  lathe(a, b, prof, n = 10, squash = 1) {
    const ax = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...ax), w = ax.map((q) => q / L);
    const up = Math.abs(w[2]) > 0.9 ? [1, 0, 0] : [0, 0, 1];
    let u = [up[1] * w[2] - up[2] * w[1], up[2] * w[0] - up[0] * w[2], up[0] * w[1] - up[1] * w[0]]; const l = Math.hypot(...u); u = u.map((q) => q / l);
    const v = [w[1] * u[2] - w[2] * u[1], w[2] * u[0] - w[0] * u[2], w[0] * u[1] - w[1] * u[0]], base = this.v.length / V;
    for (let k = 0; k < prof.length; k++) {
      const [t, r] = prof[k], p0 = prof[Math.max(0, k - 1)], p1 = prof[Math.min(prof.length - 1, k + 1)], dz = (p1[0] - p0[0]) * L, dr = p1[1] - p0[1], m = Math.hypot(dz, dr) || 1;
      for (let i = 0; i < n; i++) {
        const q = (i / n) * Math.PI * 2, c = Math.cos(q), s = Math.sin(q);
        const pos = [0, 1, 2].map((e) => a[e] + ax[e] * t + (u[e] * c + v[e] * s * squash) * r);
        this.vert(pos, [0, 1, 2].map((e) => (u[e] * c + (v[e] * s) / squash) * (dz / m) - w[e] * (dr / m)));
      }
    }
    for (let k = 1; k < prof.length; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = base + (k - 1) * n, q = base + k * n; this.i.push(p + i, p + j, q + j, p + i, q + j, q + i); }
    return this;
  }
  ball(x, y, z, rx, ry, rz, n = 12, m = 8) {
    const base = this.v.length / V;
    for (let k = 0; k <= m; k++) for (let i = 0; i < n; i++) {
      const f = (k / m) * Math.PI, q = (i / n) * Math.PI * 2, nx = Math.sin(f) * Math.cos(q), ny = Math.sin(f) * Math.sin(q), nz = -Math.cos(f);
      const l = Math.hypot(nx / rx, ny / ry, nz / rz); this.vert([x + nx * rx, y + ny * ry, z + nz * rz], [nx / rx / l, ny / ry / l, nz / rz / l]);
    }
    for (let k = 1; k <= m; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, p = base + (k - 1) * n, q = base + k * n; this.i.push(p + i, p + j, q + j, p + i, q + j, q + i); }
    return this;
  }
  // Extrude a side profile (x, z) across y, tapering toward the top: car bodies.
  hull(pts, hy, taper = () => 1) {
    const n = pts.length, L = pts.map(([x, z]) => [x, -hy * taper(z), z]), R = pts.map(([x, z]) => [x, hy * taper(z), z]);
    for (let i = 0; i < n; i++) { const j = (i + 1) % n; this.quad(L[i], R[i], R[j], L[j]); }
    let cx = 0, cz = 0; for (const [x, z] of pts) { cx += x / n; cz += z / n; }
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = [cx, -hy * taper(cz), cz], r = [cx, hy * taper(cz), cz]; this.quad(l, L[i], L[j], L[j]); this.quad(r, R[j], R[i], R[i]); }
    return this;
  }
  data() { return { v: new Float32Array(this.v), i: new Uint32Array(this.i) }; }
}
const OWN = [1, 1, 1, 1], RUBBER = [0.025, 0.025, 0.028, 0], GLASS = [0.03, 0.045, 0.055, 0], CHROME = [0.45, 0.46, 0.48, 0], DARK = [0.06, 0.06, 0.065, 0], WOOD = [0.2, 0.12, 0.065, 0], STEEL = [0.22, 0.23, 0.25, 0];
const wheels = (m, xs, y, r = 0.33) => { for (const x of xs) for (const s of [-1, 1]) { m.mat(RUBBER, [0.9, 0, 0]).lathe([x, s * (y - 0.12), r], [x, s * (y + 0.1), r], [[0, 0.01], [0, r], [1, r], [1, r * 0.62]], 14); m.mat(CHROME, [0.35, 0, 1]).lathe([x, s * (y + 0.02), r], [x, s * (y + 0.09), r], [[0, r * 0.62], [1, r * 0.5], [1, 0.01]], 10); } };
const lampsOn = (m, x0, x1, y, z) => { for (const s of [-1, 1]) { m.mat([0.7, 0.7, 0.62, 0], [0.2, 0, 0]).box(x1, s * y, z, 0.05, 0.2, 0.14); m.mat([0.4, 0.015, 0.01, 0], [0.25, 0, 0]).box(x0, s * y, z + 0.03, 0.05, 0.2, 0.13); } };

export function buildMeshes() {
  const out = {}, make = (name, f) => { const m = new Mesh(); f(m); out[name] = m.data(); };
  make("box", (m) => m.box(0, 0, 0, 0.5, 0.5, 1));
  make("bevel", (m) => m.box(0, 0, 0, 0.5, 0.5, 1, 0.07));
  // Body parts hang from their joint at the origin toward -z, one unit long.
  make("limb", (m) => m.lathe([0, 0, 0.06], [0, 0, -1.04], [[0, 0.02], [0.03, 0.4], [0.1, 0.52], [0.35, 0.55], [0.7, 0.44], [0.94, 0.38], [0.98, 0.26], [1, 0.02]], 9));
  make("torso", (m) => m.lathe([0, 0, 0], [0, 0, 1], [[0, 0.05], [0.02, 0.36], [0.14, 0.41], [0.38, 0.38], [0.62, 0.45], [0.8, 0.49], [0.91, 0.42], [0.97, 0.24], [1, 0.12]], 14, 0.62));
  make("head", (m) => { m.ball(0, 0, 0.5, 0.46, 0.4, 0.52, 14, 10); m.ball(0.2, 0, 0.27, 0.27, 0.27, 0.26, 10, 6); m.mat([0.02, 0.008, 0.006, 0], [0.5, 0, 0]); m.ball(0.41, 0.15, 0.56, 0.07, 0.09, 0.08, 6, 4); m.ball(0.41, -0.15, 0.56, 0.07, 0.09, 0.08, 6, 4); m.ball(0.42, 0, 0.21, 0.08, 0.13, 0.07, 8, 4); });
  make("hair", (m) => m.ball(-0.06, 0, 0.62, 0.5, 0.46, 0.46, 12, 7));
  make("ball", (m) => m.ball(0, 0, 0, 0.5, 0.5, 0.5, 14, 9));
  make("blade", (m) => m.mat([0.55, 0.52, 0.47, 0], [0.3, 0, 0.7]).hull([[0, -0.04], [0.95, 0.02], [1.15, 0.2], [0.6, 0.12], [0, 0.07]], 0.03));
  make("gun", (m) => { m.mat(DARK, [0.4, 0, 0.8]).box(0.18, 0, -0.03, 0.34, 0.035, 0.1, 0.01).box(0.62, 0, 0.01, 0.2, 0.018, 0.04).box(0.05, 0, -0.17, 0.035, 0.025, 0.16).box(0.24, 0, -0.18, 0.05, 0.025, 0.16).box(-0.24, 0, -0.07, 0.12, 0.03, 0.11); m.mat([0.7, 0.72, 0.75, 0], [0.3, 0, 1]).box(0.44, 0, -0.07, 0.07, 0.028, 0.05); });
  make("car", (m) => {
    m.mat(OWN, [0.28, 0, 0.55]).hull([[-2.15, 0.32], [2.12, 0.3], [2.2, 0.5], [2.1, 0.74], [1.15, 0.9], [-1.45, 0.93], [-2.1, 0.88], [-2.2, 0.6]], 0.92, (z) => (z > 0.7 ? 0.94 : 1));
    m.mat(GLASS, [0.08, 0, 0.3]).hull([[-1.6, 0.9], [1.02, 0.88], [0.32, 1.36], [-1.02, 1.38]], 0.8, (z) => 1 - Math.max(0, z - 0.88) * 0.32);
    m.mat(OWN, [0.28, 0, 0.55]).box(-0.37, 0, 1.36, 0.68, 0.64, 0.05, 0.02);
    for (const s of [-1, 1]) m.box(-0.35, s * 0.725, 0.9, 0.05, 0.03, 0.47);
    m.mat(DARK, [0.7, 0, 0]).box(2.14, 0, 0.3, 0.09, 0.86, 0.2, 0.04).box(-2.14, 0, 0.32, 0.09, 0.86, 0.2, 0.04).box(0.1, 0, 0.18, 1.9, 0.75, 0.2);
    lampsOn(m, -2.17, 2.13, 0.66, 0.58); wheels(m, [-1.35, 1.38], 0.82);
  });
  const van = (m, stripe) => {
    m.mat(OWN, [0.4, 0, 0.3]).hull([[-2.6, 0.38], [2.55, 0.36], [2.65, 0.6], [2.5, 1.05], [1.95, 1.2], [1.35, 2.12], [1.1, 2.2], [-2.5, 2.24], [-2.62, 2.1]], 1.02, (z) => (z > 1.2 ? 1 - (z - 1.2) * 0.07 : 1));
    m.mat(GLASS, [0.08, 0, 0.3]).quad([1.99, -0.86, 1.22], [1.99, 0.86, 1.22], [1.42, 0.82, 2.08], [1.42, -0.82, 2.08]);
    for (const s of [-1, 1]) m.box(1.1, s * 0.985, 1.25, 0.4, 0.02, 0.6);
    if (stripe) { m.mat([0.6, 0.02, 0.02, 0], [0.4, 0, 0]); for (const s of [-1, 1]) m.box(-0.6, s * 1.015, 0.95, 1.9, 0.012, 0.22); m.box(-0.9, 0, 2.235, 0.62, 0.14, 0.02).box(-0.9, 0, 2.235, 0.14, 0.62, 0.02); m.mat([0.5, 0.03, 0.02, 0], [0.3, 0.8, 0]).box(1.0, -0.45, 2.2, 0.14, 0.3, 0.16, 0.03); m.mat([0.03, 0.06, 0.6, 0], [0.3, 0.8, 0]).box(1.0, 0.45, 2.2, 0.14, 0.3, 0.16, 0.03); }
    m.mat(DARK, [0.7, 0, 0]).box(0, 0, 0.2, 2.5, 0.85, 0.22).box(2.6, 0, 0.36, 0.1, 0.95, 0.22, 0.04); lampsOn(m, -2.63, 2.6, 0.76, 0.72); wheels(m, [-1.7, 1.75], 0.92, 0.36);
  };
  make("van", (m) => van(m)); make("ambulance", (m) => van(m, true));
  make("bus", (m) => { m.mat(OWN, [0.35, 0, 0.3]).box(0, 0, 0.35, 5.35, 1.25, 0.95, 0.06).box(0, 0, 2.3, 5.35, 1.25, 0.5, 0.12); m.mat(GLASS, [0.08, 0, 0.3]).box(0, 0, 1.28, 5.28, 1.2, 1.04); m.mat(OWN, [0.35, 0, 0.3]); for (let x = -4.6; x < 5; x += 1.5) for (const s of [-1, 1]) m.box(x, s * 1.21, 1.28, 0.07, 0.03, 1.04); m.mat(DARK, [0.7, 0, 0]).box(-2, 0, 2.8, 0.9, 0.7, 0.18, 0.04).box(2, 0, 2.8, 0.9, 0.7, 0.18, 0.04); lampsOn(m, -5.36, 5.36, 0.9, 0.6); wheels(m, [-3.4, 3.5], 1.14, 0.46); });
  make("drum", (m) => m.mat(OWN, [0.5, 0, 0.5]).lathe([0, 0, 0], [0, 0, 1.0], [[0, 0.36], [0.02, 0.38], [0.32, 0.36], [0.34, 0.385], [0.36, 0.36], [0.64, 0.36], [0.66, 0.385], [0.68, 0.36], [0.97, 0.36], [1, 0.38], [1, 0.33], [0.95, 0.32], [0.95, 0.01]], 16));
  make("brazier", (m) => { m.mat([0.13, 0.07, 0.045, 0], [0.9, 0, 0.4]).lathe([0, 0, 0], [0, 0, 0.92], [[0, 0.34], [0.33, 0.36], [0.35, 0.38], [0.65, 0.36], [1, 0.37], [1, 0.33], [0.8, 0.31]], 14); m.mat([1, 0.32, 0.06, 0], [0.9, 5, 0]).lathe([0, 0, 0.72], [0, 0, 0.8], [[0, 0.32], [1, 0.02]], 14); });
  make("dumpster", (m) => { m.mat(OWN, [0.6, 0, 0.3]).hull([[-0.95, 0.12], [0.95, 0.12], [1, 1.1], [-1, 1.1]], 0.62); for (let x = -0.7; x < 0.9; x += 0.35) for (const s of [-1, 1]) m.box(x, s * 0.63, 0.15, 0.04, 0.03, 0.9); m.mat(DARK, [0.6, 0, 0]).box(-0.5, 0, 1.1, 0.49, 0.66, 0.09, 0.03).box(0.5, 0, 1.1, 0.49, 0.66, 0.09, 0.03); });
  make("crate", (m) => { m.mat(OWN, [0.55, 0, 0.3]).box(0, 0, 0.03, 0.53, 0.38, 0.6, 0.03); m.mat(CHROME, [0.4, 0, 0.9]).box(0, 0, 0.4, 0.545, 0.395, 0.05).box(0.25, -0.38, 0.34, 0.05, 0.04, 0.14).box(-0.25, -0.38, 0.34, 0.05, 0.04, 0.14).box(0.25, 0.38, 0.34, 0.05, 0.04, 0.14).box(-0.25, 0.38, 0.34, 0.05, 0.04, 0.14); });
  make("barrier", (m) => { m.mat([0.36, 0.35, 0.33, 0], [0.9, 0, 0]); const p = [[-0.32, 0], [0.32, 0], [0.3, 0.16], [0.13, 0.36], [0.1, 0.85], [-0.1, 0.85], [-0.13, 0.36], [-0.3, 0.16]].map(([y, z]) => [y, z]); for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; m.quad([-1.33, a[0], a[1]], [-1.33, b[0], b[1]], [1.33, b[0], b[1]], [1.33, a[0], a[1]]); m.quad([1.33, 0, 0.3], [1.33, a[0], a[1]], [1.33, b[0], b[1]], [1.33, b[0], b[1]]); m.quad([-1.33, 0, 0.3], [-1.33, b[0], b[1]], [-1.33, a[0], a[1]], [-1.33, a[0], a[1]]); } m.mat([0.65, 0.25, 0.02, 0], [0.7, 0, 0]); for (const x of [-0.9, 0, 0.9]) m.box(x, 0, 0.6, 0.14, 0.122, 0.14); });
  make("sandbags", (m) => { m.mat([0.25, 0.21, 0.14, 0], [1, 0, 0]); for (let r = 0; r < 4; r++) for (let i = 0; i < 5 - (r % 2); i++) for (const s of r < 3 ? [-0.19, 0.19] : [0]) m.ball(-1.2 + i * 0.6 + (r % 2) * 0.3, s, 0.12 + r * 0.19, 0.34, 0.21, 0.13, 9, 5); });
  make("lamp", (m) => { m.mat([0.09, 0.1, 0.1, 0], [0.5, 0, 0.6]).lathe([0, 0, 0], [0, 0, 5.4], [[0, 0.16], [0.08, 0.14], [0.09, 0.08], [1, 0.05]], 9).lathe([0, 0, 5.35], [1.5, 0, 5.6], [[0, 0.05], [1, 0.04]], 7).box(1.6, 0, 5.52, 0.36, 0.13, 0.12, 0.04); });
  make("lampglow", (m) => m.mat([1, 1, 1, 1], [0.5, 1, 0]).box(1.62, 0, 5.48, 0.28, 0.1, 0.045));
  make("tree", (m) => {
    m.mat([0.07, 0.055, 0.042, 0], [1, 0, 0]); let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const grow = (a, d, len, w, k) => { const b = [a[0] + d[0] * len, a[1] + d[1] * len, a[2] + d[2] * len]; m.lathe(a, b, [[0, w], [1, w * 0.62]], k > 2 ? 8 : 5); if (!k) return; const n = k > 2 ? 4 : 3; for (let i = 0; i < n; i++) { const q = (i / n) * 6.28 + r() * 1.6, t = 0.45 + r() * 0.5, e = [d[0] + Math.cos(q) * t, d[1] + Math.sin(q) * t, d[2] * 0.75 + 0.1], l = Math.hypot(...e); grow(b, e.map((c) => c / l), len * (0.5 + r() * 0.2), w * 0.55, k - 1); } };
    grow([0, 0, 0], [0.05, 0, 1], 2.4, 0.26, 3);
  });
  make("grave", (m) => { m.mat([0.27, 0.28, 0.27, 0], [0.95, 0, 0]).box(0, 0, 0, 0.42, 0.1, 0.62).lathe([0, -0.1, 0.62], [0, 0.1, 0.62], [[0, 0.01], [0, 0.42], [1, 0.42], [1, 0.01]], 18).box(0, 0, 0, 0.52, 0.2, 0.12, 0.02); });
  make("tomb", (m) => { m.mat([0.27, 0.27, 0.26, 0], [0.95, 0, 0]).box(0, 0, 0, 1.5, 1.1, 0.2, 0.03).box(0, 0, 0.2, 1.3, 0.9, 1.45).hull([[-1.5, 1.65], [1.5, 1.65], [0, 2.25]], 1.08); for (const x of [-1.2, 1.2]) for (const y of [-0.95, 0.95]) m.lathe([x, y, 0.2], [x, y, 1.65], [[0, 0.13], [1, 0.11]], 9); });
  make("bench", (m) => { m.mat(WOOD, [0.8, 0, 0]); for (const y of [-0.2, 0, 0.2]) m.box(0, y, 0.42, 0.95, 0.075, 0.05); for (const z of [0.55, 0.7]) m.box(0, 0.3, z, 0.95, 0.03, 0.1); m.mat(DARK, [0.5, 0, 0.6]); for (const x of [-0.75, 0.75]) m.box(x, 0.02, 0, 0.04, 0.28, 0.42).box(x, 0.33, 0.35, 0.04, 0.03, 0.5); });
  // One unit of roller shutter, and the frame that stays when it lifts.
  make("shutter", (m) => { for (let i = 0; i < 13; i++) m.mat(i % 13 < 2 ? [0.55, 0.36, 0.03, 0] : [0.17, 0.18, 0.19, 0], [0.45, 0, 0.7]).hull([[-7.9, i * 0.2], [7.9, i * 0.2], [7.9, i * 0.2 + 0.17], [-7.9, i * 0.2 + 0.17]], 0.06 + (i % 2) * 0.03); });
  make("gateframe", (m) => { m.mat([0.12, 0.13, 0.14, 0], [0.6, 0, 0.6]); for (const x of [-7.8, 7.8]) m.box(x, 0, 0, 0.22, 0.34, 3.1, 0.03); for (const x of [-3.9, 0, 3.9]) m.box(x, 0, 0, 0.06, 0.13, 2.7); m.box(0, 0, 2.65, 8, 0.3, 0.5, 0.05); });
  make("winch", (m) => { m.mat([0.5, 0.33, 0.03, 0], [0.5, 0, 0.3]).box(0, 0, 0, 0.36, 0.28, 1.0, 0.04); m.mat(DARK, [0.5, 0, 0]).box(0, 0.2, 0.55, 0.24, 0.1, 0.32, 0.02); m.mat(OWN, [0.4, 1, 0]).ball(0, 0, 1.12, 0.13, 0.13, 0.14, 10, 6); });
  make("terminal", (m) => { m.mat([0.13, 0.14, 0.15, 0], [0.5, 0, 0.5]).box(0, 0, 0, 0.9, 0.42, 0.95, 0.04).box(0, 0.25, 0.95, 0.9, 0.17, 0.7, 0.04); m.mat([0.25, 0.8, 0.95, 0], [0.3, 1.7, 0]).box(0, 0.06, 1.03, 0.7, 0.03, 0.48); m.mat([0.95, 0.65, 0.2, 0], [0.3, 1, 0]).box(0, -0.2, 0.95, 0.5, 0.1, 0.02); });
  make("cash", (m) => { m.mat([0.12, 0.34, 0.14, 0], [0.7, 0.25, 0]).box(0, 0, 0, 0.2, 0.1, 0.07, 0.01); m.mat([0.7, 0.66, 0.5, 0], [0.7, 0.3, 0]).box(0, 0, 0, 0.04, 0.105, 0.075); });
  make("medkit", (m) => { m.mat([0.75, 0.75, 0.72, 0], [0.5, 0.25, 0]).box(0, 0, 0, 0.24, 0.17, 0.2, 0.03); m.mat([0.8, 0.03, 0.03, 0], [0.5, 1, 0]).box(0, 0, 0.2, 0.13, 0.04, 0.012).box(0, 0, 0.2, 0.04, 0.13, 0.012); });
  make("ammo", (m) => { m.mat([0.13, 0.16, 0.08, 0], [0.6, 0.1, 0.2]).box(0, 0, 0, 0.22, 0.13, 0.22, 0.02); m.mat([0.95, 0.6, 0.1, 0], [0.4, 0.9, 0.6]); for (let x = -0.14; x < 0.16; x += 0.07) m.lathe([x, 0, 0.22], [x, 0, 0.34], [[0, 0.025], [0.7, 0.025], [1, 0.005]], 6); });
  make("can", (m) => m.lathe([0, 0, 0], [0, 0, 0.26], [[0, 0.01], [0, 0.08], [0.8, 0.08], [0.9, 0.04], [1, 0.04], [1, 0.01]], 10));
  make("ac", (m) => { m.mat([0.2, 0.21, 0.22, 0], [0.7, 0, 0.3]).box(0, 0, 0, 0.8, 0.55, 0.7, 0.04); m.mat(DARK, [0.8, 0, 0]).lathe([0, 0, 0.7], [0, 0, 0.73], [[0, 0.4], [1, 0.4], [1, 0.01]], 14); });
  make("heli", (m) => { m.mat([0.09, 0.11, 0.09, 0], [0.45, 0, 0.3]).ball(0.6, 0, 1.5, 2.3, 0.95, 1.05, 16, 10).lathe([-1, 0, 1.8], [-6, 0, 2.2], [[0, 0.55], [1, 0.16]], 10).box(-5.9, 0, 2.1, 0.35, 0.05, 1.2).box(0.2, 0, 2.4, 0.5, 0.3, 0.4, 0.05); m.mat(GLASS, [0.05, 0, 0.3]).ball(1.8, 0, 1.6, 1.15, 0.8, 0.75, 12, 8); m.mat(STEEL, [0.4, 0, 0.8]); for (const s of [-1, 1]) m.box(0.4, s * 0.9, 0.1, 1.7, 0.05, 0.08).box(1.1, s * 0.75, 0.15, 0.04, 0.04, 0.6).box(-0.4, s * 0.75, 0.15, 0.04, 0.04, 0.6); });
  make("rotor", (m) => m.mat([0.03, 0.03, 0.03, 0], [0.5, 0, 0]).box(0, 0, 0, 5.4, 0.14, 0.04).box(0, 0, 0, 0.14, 5.4, 0.04));
  return out;
}
export const STRIDE = V;
