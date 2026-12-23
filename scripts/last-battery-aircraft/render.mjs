// A small software renderer for the Last Battery aircraft: lofted hulls, wings and
// tubes, lit by one sun with a shadow map, ambient occlusion and a sky reflection.
// Colors are linear RGB. x runs to the nose, y up, z toward the viewer.
export const lin = (h) => {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => (v / 255) ** 2.2);
};
export const mix = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ss = (a, b, v) => {
  const k = clamp((v - a) / (b - a));
  return k * k * (3 - 2 * k);
};
const h3 = (x, y, z) => {
  let n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};
export function noise(x, y, z) {
  const X = Math.floor(x),
    Y = Math.floor(y),
    Z = Math.floor(z);
  const f = (v) => v * v * (3 - 2 * v);
  const a = f(x - X),
    b = f(y - Y),
    c = f(z - Z);
  let r = 0;
  for (let i = 0; i < 8; i++) {
    const p = i & 1,
      q = (i >> 1) & 1,
      s = i >> 2;
    r += h3(X + p, Y + q, Z + s) * (p ? a : 1 - a) * (q ? b : 1 - b) * (s ? c : 1 - c);
  }
  return r;
}
export const fbm = (x, y, z) => noise(x, y, z) * 0.55 + noise(x * 2.1, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3, z * 4.3) * 0.15;
export const hash = (a, b = 0) => h3(a | 0, b | 0, 7);
const norm = (v) => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export class Model {
  constructor() {
    this.g = [];
    this.d = [];
  }
  grid(P, mat, wrap = true) {
    const n = P.length,
      m = P[0].length;
    const N = P.map((r, i) =>
      r.map((_, j) => {
        const a = P[Math.max(0, i - 1)],
          b = P[Math.min(n - 1, i + 1)];
        const jp = wrap ? (j + 1) % m : Math.min(m - 1, j + 1),
          jm = wrap ? (j + m - 1) % m : Math.max(0, j - 1);
        return norm(cross(sub(b[j], a[j]), sub(P[i][jp], P[i][jm])));
      }),
    );
    this.g.push({ P, N, mat, wrap });
    return this;
  }
  // stations: [x, yCentre, halfHeight, halfWidth, squareness, zCentre]
  loft(st, mat, { cz = 0, sub: S = 6, seg = 48, flip = false } = {}) {
    const cr = (a, b, c, d, t) => {
      const m1 = (c - a) / 2,
        m2 = (d - b) / 2,
        t2 = t * t,
        t3 = t2 * t;
      return (2 * t3 - 3 * t2 + 1) * b + (t3 - 2 * t2 + t) * m1 + (-2 * t3 + 3 * t2) * c + (t3 - t2) * m2;
    };
    const rows = [];
    for (let i = 0; i < st.length - 1; i++)
      for (let k = 0; k < S + (i === st.length - 2 ? 1 : 0); k++) {
        const t = k / S,
          A = st[Math.max(0, i - 1)],
          B = st[i],
          C = st[i + 1],
          D = st[Math.min(st.length - 1, i + 2)];
        const f = (q) => cr(A[q] ?? 2, B[q] ?? 2, C[q] ?? 2, D[q] ?? 2, t);
        rows.push([B[0] + (C[0] - B[0]) * t, f(1), Math.max(0.02, f(2)), Math.max(0.02, f(3)), f(4)]);
      }
    const P = rows.map(([x, y, h, w, n]) =>
      Array.from({ length: seg }, (_, j) => {
        const a = (j / seg) * Math.PI * 2,
          c = Math.cos(a),
          s = Math.sin(a),
          e = 2 / Math.max(1.2, n);
        return [x, y + h * Math.sign(s) * Math.abs(s) ** e, cz + w * Math.sign(c) * Math.abs(c) ** e];
      }),
    );
    return this.grid(P, mat);
  }
  // sections: {x (leading edge), y, z, c chord, t thickness}; up = 'y' for wings, 'z' for fins
  wing(sec, mat, up = "y") {
    const prof = [];
    const M = 14;
    for (let i = 0; i < M; i++) prof.push([i / M, 1]);
    for (let i = 0; i < M; i++) prof.push([1 - i / M, -1]);
    const y = (x) => 5 * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1015 * x ** 4);
    const S = [...sec];
    const L = S[S.length - 1];
    S.push(
      { ...L, x: L.x - L.c * 0.12, c: L.c * 0.76, t: L.t * 0.5, y: L.y + (up === "z" ? 0.7 : 0), z: L.z + (up === "y" ? Math.sign(L.z || 1) * 0.7 : 0) },
      { ...L, x: L.x - L.c * 0.5, c: 0.02, y: L.y + (up === "z" ? 0.8 : 0), z: L.z + (up === "y" ? Math.sign(L.z || 1) * 0.8 : 0) },
    );
    const rows = [];
    for (let i = 0; i < S.length - 1; i++)
      for (let k = 0; k < (i < sec.length - 1 ? 8 : 1); k++) {
        const t = k / (i < sec.length - 1 ? 8 : 1),
          q = {};
        for (const n of ["x", "y", "z", "c", "t"]) q[n] = S[i][n] + (S[i + 1][n] - S[i][n]) * t;
        rows.push(q);
      }
    rows.push(S[S.length - 1]);
    return this.grid(
      rows.map((s) =>
        prof.map(([u, k]) => {
          const o = k * y(u * u) * s.t * s.c,
            x = s.x - u * u * s.c;
          return up === "y" ? [x, s.y + o, s.z] : [x, s.y, s.z + o];
        }),
      ),
      mat,
    );
  }
  tube(a, b, r, mat, r2 = r) {
    const d = norm(sub(b, a)),
      u = norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])),
      v = cross(d, u);
    const ring = (c, q) =>
      Array.from({ length: 12 }, (_, j) => {
        const t = (j / 12) * Math.PI * 2;
        return [0, 1, 2].map((i) => c[i] + q * (u[i] * Math.cos(t) + v[i] * Math.sin(t)));
      });
    this.grid([ring(a, 0.01), ring(a, r)], mat);
    this.grid([ring(a, r), ring(b, r2)], mat);
    return this.grid([ring(b, r2), ring(b, 0.01)], mat);
  }
  path(pts, r, mat) {
    for (let i = 0; i < pts.length - 1; i++) this.tube(pts[i], pts[i + 1], r, mat);
    return this;
  }
  // spinning disc: centre, axis 'x'|'y'|'z', radius, blades, chord, phase speed
  spin(c, axis, r, blades, chord, o = {}) {
    this.d.push({ c, axis, r, blades, chord, ...o });
    return this;
  }
}
export function render(
  model,
  {
    W,
    H,
    scale,
    cx = W / 2,
    cy = H / 2,
    yaw = 0.4,
    pitch = 0.2,
    sun = [0.45, 0.8, 0.55],
    SS = 3,
    phase = 0,
    still = false,
    // Turns the picture so the nose-to-tail line is level; off when the yaw goes all the way round.
    level = true,
    sunCol = [2.9, 2.55, 2.05],
    sky = [0.42, 0.55, 0.78],
    ground = [0.3, 0.25, 0.18],
    exposure = 1,
  },
) {
  const w = W * SS,
    h = H * SS,
    k = scale * SS,
    cyw = Math.cos(yaw),
    syw = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const ra = level ? Math.atan2(syw * sp, cyw) : 0,
    cr = Math.cos(ra),
    sr = Math.sin(ra);
  const V = [cp * syw, -sp, cp * cyw];
  const proj = (p) => {
    const x = p[0] * cyw - p[2] * syw,
      z = p[2] * cyw + p[0] * syw,
      Y = p[1] * cp + z * sp;
    return [cx * SS + (x * cr + Y * sr) * k, cy * SS - (Y * cr - x * sr) * k, z * cp - p[1] * sp];
  };
  const Z = new Float32Array(w * h).fill(-1e9),
    A = new Float32Array(w * h * 8),
    MT = new Int16Array(w * h).fill(-1);
  const L = norm(sun),
    U = norm(cross([0, 0, 1], L)),
    Q = cross(L, U),
    SM = 900,
    sk = 5.2,
    SZ = new Float32Array(SM * SM).fill(-1e9);
  const sproj = (p) => [SM / 2 + (p[0] * U[0] + p[1] * U[1] + p[2] * U[2]) * sk, SM / 2 + (p[0] * Q[0] + p[1] * Q[1] + p[2] * Q[2]) * sk, p[0] * L[0] + p[1] * L[1] + p[2] * L[2]];
  const tri = (a, b, c, BW, BH, put) => {
    const ar = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(ar) < 1e-6) return;
    const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))),
      x1 = Math.min(BW - 1, Math.ceil(Math.max(a[0], b[0], c[0]))),
      y0 = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))),
      y1 = Math.min(BH - 1, Math.ceil(Math.max(a[1], b[1], c[1])));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const X = x + 0.5,
          Y = y + 0.5,
          u = ((b[0] - X) * (c[1] - Y) - (b[1] - Y) * (c[0] - X)) / ar,
          v = ((c[0] - X) * (a[1] - Y) - (c[1] - Y) * (a[0] - X)) / ar,
          t = 1 - u - v;
        if (u < -1e-4 || v < -1e-4 || t < -1e-4) continue;
        put(y * BW + x, u, v, t);
      }
  };
  model.g.forEach((G, gi) => {
    const { P, N, wrap } = G,
      n = P.length,
      m = P[0].length,
      S = P.map((r) => r.map(proj)),
      T = P.map((r) => r.map(sproj));
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < (wrap ? m : m - 1); j++) {
        const J = (j + 1) % m;
        for (const [a, b, c] of [
          [
            [i, j],
            [i + 1, j],
            [i + 1, J],
          ],
          [
            [i, j],
            [i + 1, J],
            [i, J],
          ],
        ]) {
          const g = (M, q) => M[q[0]][q[1]],
            pa = g(P, a),
            pb = g(P, b),
            pc = g(P, c),
            na = g(N, a),
            nb = g(N, b),
            nc = g(N, c),
            sa = g(S, a),
            sb = g(S, b),
            sc = g(S, c);
          tri(sa, sb, sc, w, h, (o, u, v, t) => {
            const z = sa[2] * u + sb[2] * v + sc[2] * t;
            if (z <= Z[o]) return;
            Z[o] = z;
            MT[o] = gi;
            const e = o * 8;
            for (let q = 0; q < 3; q++) {
              A[e + q] = pa[q] * u + pb[q] * v + pc[q] * t;
              A[e + 3 + q] = na[q] * u + nb[q] * v + nc[q] * t;
            }
          });
          const ta = g(T, a),
            tb = g(T, b),
            tc = g(T, c);
          tri(ta, tb, tc, SM, SM, (o, u, v, t) => {
            const z = ta[2] * u + tb[2] * v + tc[2] * t;
            if (z > SZ[o]) SZ[o] = z;
          });
        }
      }
  });
  const out = new Float32Array(w * h * 4);
  const env = (d) => {
    const t = d[1];
    return t > 0 ? mix([0.75, 0.72, 0.66], [0.22, 0.36, 0.62], Math.min(1, t * 1.5)) : mix([0.55, 0.47, 0.36], [0.16, 0.14, 0.1], Math.min(1, -t * 2));
  };
  const aoS = Array.from({ length: 20 }, (_, i) => {
    const a = i * 2.399,
      r = Math.sqrt((i + 0.5) / 20);
    return [Math.cos(a) * r, Math.sin(a) * r];
  });
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const o = y * w + x;
      if (MT[o] < 0) continue;
      const e = o * 8,
        p = [A[e], A[e + 1], A[e + 2]];
      let n = norm([A[e + 3], A[e + 4], A[e + 5]]);
      if (n[0] * V[0] + n[1] * V[1] + n[2] * V[2] < 0) n = [-n[0], -n[1], -n[2]];
      const m = model.g[MT[o]].mat(p, n);
      let { c, gloss = 0.25, refl = 0.05, bump = 0.03, glow } = m;
      if (bump) {
        const b = 0.35;
        n = norm([
          n[0] + bump * (noise(p[0] * b, p[1] * b, p[2] * b + 9) - 0.5) * 2,
          n[1] + bump * (noise(p[0] * b + 40, p[1] * b, p[2] * b) - 0.5) * 2,
          n[2] + bump * (noise(p[0] * b, p[1] * b + 70, p[2] * b) - 0.5) * 2,
        ]);
      }
      let occ = 0;
      const R = 5 * k;
      for (const [ax, ay] of aoS) {
        const X = Math.round(x + ax * R),
          Y = Math.round(y + ay * R);
        if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const q = Y * w + X;
        if (MT[q] < 0) continue;
        const dz = Z[q] - Z[o] - Math.hypot(ax, ay) * 1.2;
        if (dz > 0.4) occ += dz < 14 ? 1 : 0.25;
      }
      const ao = 1 - (0.85 * occ) / 20;
      const nl = n[0] * L[0] + n[1] * L[1] + n[2] * L[2];
      let sh = 0;
      if (nl > 0) {
        const s = sproj([p[0] + n[0] * 0.5, p[1] + n[1] * 0.5, p[2] + n[2] * 0.5]);
        for (let a = -1; a <= 1; a++)
          for (let b = -1; b <= 1; b++) {
            const q = Math.round(s[1] + a * 1.6) * SM + Math.round(s[0] + b * 1.6);
            if (!(SZ[q] > s[2] + 0.35)) sh++;
          }
        sh /= 9;
      }
      const hemi = mix(ground, sky, n[1] * 0.5 + 0.5),
        nv = Math.max(0.02, n[0] * V[0] + n[1] * V[1] + n[2] * V[2]),
        fr = refl + (1 - refl) * (1 - nv) ** 5 * (0.35 + refl),
        rd = [2 * nv * n[0] - V[0], 2 * nv * n[1] - V[1], 2 * nv * n[2] - V[2]],
        E = env(rd),
        Hf = norm([L[0] + V[0], L[1] + V[1], L[2] + V[2]]),
        nh = Math.max(0, n[0] * Hf[0] + n[1] * Hf[1] + n[2] * Hf[2]),
        pw = 4 + gloss * gloss * 400,
        sg = ((nh ** pw * (pw + 8)) / 60) * (0.04 + refl * 0.5) * sh * gloss * 2.2;
      for (let q = 0; q < 3; q++) {
        let v = c[q] * ((sunCol[q] * Math.max(0, nl) * sh) / 1.35 + hemi[q] * ao * 1.15) * (1 - fr * 0.6) + E[q] * fr * ao + sg * sunCol[q];
        if (glow) v += glow[q];
        out[o * 4 + q] = v * exposure;
      }
      out[o * 4 + 3] = 1;
    }
  const over = new Float32Array(w * h * 4);
  // spinning blades, depth-tested
  for (const D of model.d) {
    const ax = D.axis,
      B = (u, v) => (ax === "x" ? [D.c[0], D.c[1] + u, D.c[2] + v] : ax === "y" ? [D.c[0] + u, D.c[1] + (D.cone ?? 0) * Math.hypot(u, v), D.c[2] + v] : [D.c[0] + u, D.c[1] + v, D.c[2]]);
    const nr = 26,
      na = 160;
    const ph = ((phase * 2 * Math.PI) / D.blades) * (D.dir ?? 1) + (D.off ?? 0);
    for (let i = 0; i < nr; i++)
      for (let j = 0; j < na; j++) {
        const q = (i, j) => {
          const r = (D.r * i) / nr,
            a = (j / na) * Math.PI * 2;
          return proj(B(Math.cos(a) * r, Math.sin(a) * r));
        };
        const f = (sa, sb, sc) =>
          tri(sa, sb, sc, w, h, (o, u, v, t) => {
            const z = sa[2] * u + sb[2] * v + sc[2] * t;
            if (z < Z[o]) return;
            const rr = (i + 0.5) / nr,
              aa = ((j + 0.5) / na) * Math.PI * 2;
            let d = (((aa - ph) % ((2 * Math.PI) / D.blades)) + (2 * Math.PI) / D.blades) % ((2 * Math.PI) / D.blades);
            const stopped = still || D.still,
              blur = stopped ? 0 : (D.blur ?? 0.55),
              half = D.chord / (D.r * Math.max(0.12, rr));
            let al = stopped ? 0 : (D.base ?? 0.1) * ss(0, 0.25, rr);
            if (d < half) al = D.solid ?? 0.8;
            else if (blur && d < half + blur) al = Math.max(al, (D.solid ?? 0.8) * 0.55 * (1 - (d - half) / blur) ** 1.6);
            const e = o * 4;
            if (al <= over[e + 3]) return;
            const tip = D.tip && rr > 0.9 && al > 0.3 ? D.tip : null,
              col = tip ?? [0.035, 0.036, 0.034];
            over[e] = col[0];
            over[e + 1] = col[1];
            over[e + 2] = col[2];
            over[e + 3] = al;
          });
        f(q(i, j), q(i + 1, j), q(i + 1, j + 1));
        f(q(i, j), q(i + 1, j + 1), q(i, j + 1));
      }
  }
  const tone = (v) => {
    v = Math.max(0, v);
    v = (v * (1 + v * 0.12)) / (1 + v * 0.62);
    return clamp(v) ** (1 / 2.2) * 255;
  };
  const down = (src) => {
    const r = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let a = 0,
          c = [0, 0, 0];
        for (let j = 0; j < SS; j++)
          for (let i = 0; i < SS; i++) {
            const e = ((y * SS + j) * w + x * SS + i) * 4,
              al = src[e + 3];
            a += al;
            for (let q = 0; q < 3; q++) c[q] += tone(src[e + q]) * al;
          }
        const e = (y * W + x) * 4;
        if (a) {
          for (let q = 0; q < 3; q++) r[e + q] = c[q] / a;
          r[e + 3] = (a / SS / SS) * 255;
        }
      }
    return r;
  };
  return {
    body: down(out),
    spin: down(over),
    proj: (p) => {
      const q = proj(p);
      return [q[0] / SS, q[1] / SS];
    },
  };
}
