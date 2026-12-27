// WebGL 2 renderer. The world is drawn from the game state every frame; what outlives a tick
// (corpses, gibs, smoke, tracers, blood on the road) is kept here and fed by the game's events.
import { buildMeshes, STRIDE } from "./meshes.mjs?v=launch";
import { T, PROPS, along, openTile, rng } from "./levels.mjs?v=launch";
import * as S from "./shaders.mjs?v=launch";

const MOODS = {
  harbour: { sky: [0.0165, 0.0231, 0.0363], ground: [0.010, 0.010, 0.012], moon: [0.11, 0.165, 0.264], dir: [-0.42, 0.34, 0.84], fog: [0.012, 0.018, 0.0276, 0.011], lift: [0.0, 0.010, 0.028], gain: [1, 1, 1.02], mist: 0.035, beam: 0.009, exp: 1.45 },
  neon: { sky: [0.0209, 0.0187, 0.0341], ground: [0.014, 0.010, 0.013], moon: [0.1045, 0.121, 0.231], dir: [0.4, 0.38, 0.83], fog: [0.0192, 0.0132, 0.0288, 0.011], lift: [0.012, 0.0, 0.026], gain: [1.03, 0.98, 1.02], mist: 0.035, beam: 0.009, exp: 1.45 },
  park: { sky: [0.022, 0.0297, 0.0286], ground: [0.012, 0.014, 0.012], moon: [0.143, 0.209, 0.22], dir: [-0.5, 0.25, 0.83], fog: [0.0216, 0.0312, 0.03, 0.014], lift: [0.0, 0.014, 0.012], gain: [0.98, 1.03, 1], mist: 0.15, beam: 0.016, exp: 1.45 },
  fire: { sky: [0.0363, 0.022, 0.0165], ground: [0.024, 0.012, 0.007], moon: [0.286, 0.132, 0.066], dir: [0.62, -0.3, 0.72], fog: [0.042, 0.0192, 0.0108, 0.012], lift: [0.022, 0.006, 0.0], gain: [1.05, 0.99, 0.94], mist: 0.05, beam: 0.010, exp: 1.35 },
};
const WET = { rain: 1, drizzle: 0.72, fog: 0.4, embers: 0.12 };
const RAIN = { rain: 2600, drizzle: 1100, fog: 0, embers: 380 };
const TAU = Math.PI * 2, clamp = (v, a, b) => Math.max(a, Math.min(b, v)), mix = (a, b, t) => a + (b - a) * t, R = Math.random;

// ---- small affine maths: columns X, Y, Z, then origin -----------------------------------------
const pool = []; let used = 0;
const take = () => (used < pool.length ? pool[used++] : (pool.push(new Float64Array(12)), pool[used++]));
function root(x, y, z, yaw, scale = 1) { const m = take(), c = Math.cos(yaw) * scale, s = Math.sin(yaw) * scale; m[0] = c; m[1] = s; m[2] = 0; m[3] = -s; m[4] = c; m[5] = 0; m[6] = 0; m[7] = 0; m[8] = scale; m[9] = x; m[10] = y; m[11] = z; return m; }
// Child frame at (x, y, z) of p, turned by yaw, then pitch (forward end down), then roll.
function joint(p, x, y, z, yaw = 0, pitch = 0, roll = 0) {
  const m = take(), a = Math.cos(yaw), b = Math.sin(yaw), c = Math.cos(pitch), d = Math.sin(pitch), e = Math.cos(roll), f = Math.sin(roll);
  const r = [a * c, b * c, -d, a * d * f - b * e, b * d * f + a * e, c * f, a * d * e + b * f, b * d * e - a * f, c * e];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) m[j * 3 + i] = p[i] * r[j * 3] + p[3 + i] * r[j * 3 + 1] + p[6 + i] * r[j * 3 + 2];
  for (let i = 0; i < 3; i++) m[9 + i] = p[i] * x + p[3 + i] * y + p[6 + i] * z + p[9 + i];
  return m;
}
const spot = (p, x, y, z) => [p[0] * x + p[3] * y + p[6] * z + p[9], p[1] * x + p[4] * y + p[7] * z + p[10], p[2] * x + p[5] * y + p[8] * z + p[11]];
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
function view(eye, f, r, u) { return [r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, -dot(r, eye), -dot(u, eye), dot(f, eye), 1]; }
function mul(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
const persp = (fov, asp, n, f) => { const t = 1 / Math.tan(fov / 2); return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) / (n - f), -1, 0, 0, (2 * f * n) / (n - f), 0]; };
const ortho = (w, h, n, f) => [1 / w, 0, 0, 0, 0, 1 / h, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1];

const LOOK = {
  walker: { cloth: [[0.10, 0.11, 0.14], [0.17, 0.14, 0.10], [0.09, 0.13, 0.10], [0.19, 0.08, 0.07], [0.22, 0.21, 0.19], [0.08, 0.10, 0.19], [0.24, 0.19, 0.07]], legs: [[0.055, 0.06, 0.09], [0.09, 0.08, 0.065], [0.04, 0.04, 0.045]], skin: [0.25, 0.27, 0.20] },
  runner: { cloth: [[0.27, 0.05, 0.04], [0.30, 0.12, 0.03]], legs: [[0.05, 0.05, 0.06]], skin: [0.29, 0.23, 0.18], eyes: [1, 0.5, 0.1], lean: 0.42 },
  bloater: { cloth: [[0.24, 0.26, 0.10]], legs: [[0.08, 0.075, 0.06]], skin: [0.31, 0.34, 0.14], wide: 1.45, belly: 1 },
  screamer: { cloth: [[0.42, 0.40, 0.37]], legs: [[0.36, 0.34, 0.31]], skin: [0.44, 0.41, 0.37], eyes: [0.6, 0.9, 1], hair: [0.03, 0.025, 0.02], gown: 1 },
  leaper: { cloth: [[0.13, 0.10, 0.10]], legs: [[0.07, 0.06, 0.06]], skin: [0.20, 0.13, 0.12], eyes: [1, 0.85, 0.2], lean: 0.95, reach: 1.25 },
  slicer: { cloth: [[0.12, 0.10, 0.09]], legs: [[0.06, 0.05, 0.05]], skin: [0.32, 0.20, 0.16], eyes: [1, 0.12, 0.06], blades: 1, lean: 0.2, tall: 1.14 },
  armoured: { cloth: [[0.035, 0.045, 0.075]], legs: [[0.03, 0.035, 0.05]], skin: [0.22, 0.24, 0.19], helmet: 1, wide: 1.12 },
  brute: { cloth: [[0.13, 0.085, 0.06]], legs: [[0.07, 0.065, 0.06]], skin: [0.32, 0.22, 0.17], eyes: [1, 0.2, 0.08], tall: 1.62, wide: 1.5, arms: 1.75, lean: 0.3 },
};
const LIVING = [
  { cloth: [0.30, 0.055, 0.035], legs: [0.06, 0.07, 0.10], skin: [0.42, 0.28, 0.20], cap: [0.05, 0.05, 0.055], pack: [0.13, 0.12, 0.075], ring: [1, 0.45, 0.25] },
  { cloth: [0.05, 0.16, 0.26], legs: [0.09, 0.08, 0.07], skin: [0.36, 0.22, 0.15], hair: [0.10, 0.045, 0.02], pack: [0.10, 0.10, 0.11], ring: [0.3, 0.75, 1] },
];

export class Renderer {
  constructor(canvas) {
    const gl = (this.gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: false }));
    if (!gl) throw new Error("WebGL 2 is not available");
    this.canvas = canvas; this.scale = 1; this.time = 0; this.quality = 1;
    this.hdr = !!gl.getExtension("EXT_color_buffer_float") || !!gl.getExtension("EXT_color_buffer_half_float");
    gl.getExtension("OES_texture_float_linear");
    const prog = (vs, fs) => {
      const p = gl.createProgram();
      for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); gl.attachShader(p, h); p[t] = h; }
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error([gl.getShaderInfoLog(p[gl.VERTEX_SHADER]), gl.getShaderInfoLog(p[gl.FRAGMENT_SHADER]), gl.getProgramInfoLog(p)].join("\n"));
      const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n.replace("[0]", "")] = gl.getUniformLocation(p, n); }
      return { p, u };
    };
    this.p = { main: prog(S.MAIN_VS, S.MAIN_FS), depth: prog(S.DEPTH_VS, S.DEPTH_FS), air: prog(S.AIR_VS, S.AIR_FS), part: prog(S.PART_VS, S.PART_FS), line: prog(S.LINE_VS, S.LINE_FS), rain: prog(S.RAIN_VS, S.RAIN_FS), splat: prog(S.SPLAT_VS, S.SPLAT_FS), down: prog(S.QUAD_VS, S.DOWN_FS), up: prog(S.QUAD_VS, S.UP_FS), post: prog(S.QUAD_VS, S.POST_FS) };
    const quad = (this.quadBuf = gl.createBuffer()); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const inst = (first, n) => { for (let k = 0; k < n; k++) { gl.enableVertexAttribArray(first + k); gl.vertexAttribPointer(first + k, 4, gl.FLOAT, false, n * 16, k * 16); gl.vertexAttribDivisor(first + k, 1); } };
    this.mesh = {};
    for (const [name, d] of Object.entries(buildMeshes())) {
      const m = (this.mesh[name] = { vao: gl.createVertexArray(), n: d.i.length, buf: gl.createBuffer(), a: new Float32Array(20 * 32), k: 0 });
      gl.bindVertexArray(m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, d.v, gl.STATIC_DRAW);
      let o = 0; [3, 3, 4, 3].forEach((c, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, c, gl.FLOAT, false, STRIDE * 4, o); o += c * 4; });
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, d.i, gl.STATIC_DRAW);
      gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); inst(4, 5);
    }
    const batch = (n) => { const b = { vao: gl.createVertexArray(), buf: gl.createBuffer(), a: new Float32Array(n * 4 * 256), k: 0, f: n * 4 }; gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); inst(4, n); return b; };
    this.parts = batch(3); this.lines = batch(3); this.splats = batch(2); this.plain = batch(0);
    gl.bindVertexArray(null);
    const shadow = (n) => { const t = gl.createTexture(), f = gl.createFramebuffer(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, t, 0); gl.drawBuffers([gl.NONE]); return { t, f, n }; };
    this.shadows = [shadow(1024), shadow(1024), shadow(2048)];
    this.cam = { x: 0, y: 0, ax: 0, ay: 0, shake: 0, dist: 22.5 };
    this.reset();
  }
  reset() { this.bodies = []; this.gibs = []; this.fx = []; this.trails = []; this.flash = []; this.marks = []; this.pulse = 0; this.hurt = 0; this.fade = 1; this.heli = null; this.torchDip = [0, 0]; }

  texture(w, h, fmt, linear = true) {
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, fmt, w, h);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, linear ? gl.LINEAR : gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t;
  }
  target(w, h, fmt) { const gl = this.gl, t = this.texture(w, h, fmt), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); return { t, f, w, h }; }
  drop(t) { if (t) { this.gl.deleteTexture(t.t); this.gl.deleteFramebuffer(t.f); } }

  resize(w, h) {
    const gl = this.gl; w = Math.max(64, Math.round(w * this.quality)); h = Math.max(64, Math.round(h * this.quality));
    if (this.w === w && this.h === h) return;
    this.w = w; this.h = h; this.canvas.width = w; this.canvas.height = h;
    const fmt = this.hdr ? gl.RGBA16F : gl.RGBA8;
    this.drop(this.scene); for (const b of this.bloom || []) this.drop(b);
    if (this.ms) { gl.deleteFramebuffer(this.ms.f); gl.deleteRenderbuffer(this.ms.c); gl.deleteRenderbuffer(this.ms.d); }
    this.scene = this.target(w, h, fmt);
    const max = gl.getInternalformatParameter(gl.RENDERBUFFER, fmt, gl.SAMPLES)?.[0] || 0, n = Math.min(4, max);
    const c = gl.createRenderbuffer(), d = gl.createRenderbuffer(), f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, c); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, c);
    gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, n, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d);
    this.ms = { f, c, d }; this.bloom = [];
    for (let i = 0, bw = w >> 1, bh = h >> 1; i < 6 && bw > 4 && bh > 4; i++, bw >>= 1, bh >>= 1) this.bloom.push(this.target(bw, bh, fmt));
  }

  setLevel(L) {
    this.reset(); this.L = L; this.mood = MOODS[L.def.sky]; this.wet = WET[L.weather];
    const gl = this.gl, k = Math.min(10, gl.getParameter(gl.MAX_TEXTURE_SIZE) / Math.max(L.w, L.h));
    if (this.street) gl.deleteTexture(this.street); this.drop(this.blood);
    const c = paintStreet(L, k), t = (this.street = gl.createTexture());
    gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.blood = this.target(Math.round(L.w * k), Math.round(L.h * k), gl.RGBA8);
    this.build(L);
    const r = rng(L.def.seed + 5);
    for (let i = 0; i < L.length / 3; i++) { const p = along(L, r() * L.length), o = r.range(-7, 7); this.mark(r() < 0.75 ? 0 : 1, p.x - p.dy * o, p.y + p.dx * o, r.range(0.4, 1.7), r.range(0.35, 0.8)); }
    for (const p of L.props) if (p.wreck) this.mark(1, p.x, p.y, 3.6, 1);
  }
  // Everything that never moves, as ready-made instances.
  build(L) {
    const r = rng(L.def.seed + 9), out = (this.still = []);
    const box = (mesh, x, y, z, sx, sy, sz, a, color, mat = 0, o = {}) => out.push({ mesh, x, y, r: Math.hypot(sx, sy) * 0.6 + 2, h: z + sz, m: Float64Array.from(root(x, y, z, a)), s: [sx, sy, sz], color, mat, o });
    used = 0;
    for (const l of L.lots) {
      const cx = l.x + l.w / 2, cy = l.y + l.d / 2;
      if (l.kind === "woods") {
        box("box", cx, cy, -0.02, l.w, l.d, 0.03, 0, [0, 0, 0], 5);
        for (let i = 0; i < (l.w * l.d) / 20; i++) { const x = l.x + r() * l.w, y = l.y + r() * l.d; const s = r.range(0.7, 1.35); let open = false; for (let k = 1; k < 8; k++) if (openTile(L, x, y - k)) open = true; if (open) continue; box("tree", x, y, 0, s, s, s * r.range(0.8, 1.15), r() * TAU, [1, 1, 1], 0, { seed: r() }); }
        continue;
      }
      box("box", cx, cy, 0, l.w, l.d, l.h, 0, [0.1, 0.1, 0.1], 1, { seed: l.seed });
      const wall = [0.085, 0.08, 0.075];
      for (const [x, y, w, d] of [[cx, l.y + 0.13, l.w, 0.26], [cx, l.y + l.d - 0.13, l.w, 0.26], [l.x + 0.13, cy, 0.26, l.d], [l.x + l.w - 0.13, cy, 0.26, l.d]]) box("box", x, y, l.h, w, d, 0.42, 0, wall);
      if (r() < 0.75) box("ac", cx + r.range(-0.25, 0.25) * l.w, cy + r.range(-0.2, 0.2) * l.d, l.h, 1, 1, 1, r() < 0.5 ? 0 : 1.57, [1, 1, 1]);
      if (r() < 0.3) box("lamp", l.x + 0.8, l.y + 0.8, l.h, 0.5, 0.5, 0.45, r() * 6, [1, 1, 1]);
      const fy = l.y + l.d;
      if (openTile(L, cx, fy + 1) && !l.low) {
        for (let x = l.x + 1.2; x < l.x + l.w - 2.4; x += 3.6) if (r() < 0.6) { const c = r.pick([[0.28, 0.05, 0.04], [0.05, 0.13, 0.17], [0.20, 0.16, 0.07], [0.06, 0.14, 0.08]]); box("bevel", x + 1.4, fy + 0.55, 2.72, 2.8, 1.1, 0.12, 0, c, 0, { rust: 0.4 }); }
        if (l.sign) { const w = Math.min(l.w - 1.5, 5); box("bevel", cx, fy + 0.12, 3.35, w, 0.18, 0.95, 0, [0.03, 0.03, 0.035]); for (let i = 0, x = cx - w / 2 + 0.55; x < cx + w / 2 - 0.3; i++, x += 0.58) { const v = r(); box("box", x, fy + 0.25, 3.5 + (v < 0.3 ? 0.24 : 0), v < 0.6 ? 0.09 : 0.36, 0.06, v < 0.3 ? 0.36 : 0.62, 0, l.sign, 0, { neon: l.seed, seed: l.seed }); if (v > 0.75) box("box", x, fy + 0.26, 3.62, 0.18, 0.07, 0.38, 0, [0.02, 0.02, 0.02]); } }
      }
    }
    // Railings where the street ends in trees or over water.
    for (let ty = 0; ty < L.th; ty++) for (let tx = 0; tx < L.tw; tx++) {
      if (!L.tiles[ty * L.tw + tx]) continue;
      for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const x = tx * T + 2 + i * 2, y = ty * T + 2 + j * 2, nx = x + i, ny = y + j; if (openTile(L, nx, ny)) continue;
        const l = L.lots.find((q) => nx > q.x && nx < q.x + q.w && ny > q.y && ny < q.y + q.d); if (l && l.kind === "house") continue;
        const a = i ? Math.PI / 2 : 0, wet = !l, c = wet ? [0.13, 0.14, 0.15] : [0.03, 0.032, 0.032], ox = i * 0.1, oy = j * 0.1;
        box("box", x + ox, y + oy, 1.0, 4, 0.07, 0.07, a, c, 0, { rough: 0.5 }); box("box", x + ox, y + oy, 0.35, 4, 0.05, 0.05, a, c);
        for (let k = -1.75; k < 2; k += wet ? 1 : 0.5) box("box", x + ox + (j ? k : 0), y + oy + (i ? k : 0), 0, 0.05, 0.05, wet ? 1.0 : 1.35, a, c);
        if (wet) { box("box", x + i * 0.35, y + j * 0.35, -2.2, 4, 0.7, 2.25, a, [0.10, 0.10, 0.10], 0, { rust: 0.3 }); if (j && tx % 5 === 0) { box("box", x, y + j * 0.6, -6, 0.5, 0.5, 15, 0, [0.12, 0.07, 0.05], 0, { rust: 0.3 }); } }
      }
    }
  }
  mark(kind, x, y, size, k = 1, a = R() * TAU, stretch = 0) { this.marks.push([x, y, size, a, kind, R(), k, stretch]); }

  // ---- drawing helpers --------------------------------------------------------------------------
  put(name, m, sx, sy, sz, c, seed = 0, mat = 0, glow = 0, z = 0, w = 0) {
    const b = this.mesh[name]; let i = b.k++ * 20;
    if (i + 20 > b.a.length) { const n = new Float32Array(b.a.length * 2); n.set(b.a); b.a = n; }
    const a = b.a;
    a[i] = m[0] * sx; a[i + 1] = m[3] * sy; a[i + 2] = m[6] * sz; a[i + 3] = m[9]; a[i + 4] = m[1] * sx; a[i + 5] = m[4] * sy; a[i + 6] = m[7] * sz; a[i + 7] = m[10];
    a[i + 8] = m[2] * sx; a[i + 9] = m[5] * sy; a[i + 10] = m[8] * sz; a[i + 11] = m[11]; a[i + 12] = c[0]; a[i + 13] = c[1]; a[i + 14] = c[2]; a[i + 15] = seed; a[i + 16] = mat; a[i + 17] = glow; a[i + 18] = z; a[i + 19] = w;
  }
  push(b, ...v) { let i = b.k++ * b.f; if (i + b.f > b.a.length) { const n = new Float32Array(b.a.length * 2); n.set(b.a); b.a = n; } for (let k = 0; k < b.f; k++) b.a[i + k] = v[k] ?? 0; }
  sprite(kind, x, y, z, size, c, alpha, spin = 0, stretch = 0, lit = 0) { this.push(this.parts, x, y, z, size, c[0], c[1], c[2], alpha, kind, spin, stretch, lit); }
  line(a, b, w0, w1, c, k = 1) { this.push(this.lines, a[0], a[1], a[2], w0, b[0], b[1], b[2], w1, c[0], c[1], c[2], k); }
  light(x, y, z, c, i, r) { this.lit.push([x, y, z, r, c[0] * i, c[1] * i, c[2] * i]); }

  // One of the dead, standing. Returns nothing; every part goes straight into its batch.
  corpse(o, gore, char, frame) {
    const k = LOOK[o.kind], s = o.seed, H = (k.tall || 1) * (0.94 + ((s * 7.7) % 1) * 0.13), W = k.wide || 1, arms = k.arms || 1;
    const cloth = k.cloth[Math.floor(s * 991) % k.cloth.length], legs = k.legs[Math.floor(s * 577) % k.legs.length], skin = k.skin, M = 3;
    const ph = o.phase + (o.walked || 0) * (o.kind === "runner" || o.kind === "leaper" ? 2.2 : 3.1) / H, go = clamp((o.move || 0) / 2.2, 0, 1), run = clamp((o.move || 0) / 5, 0, 1), sw = Math.sin(ph) * (0.35 + run * 0.5) * go;
    const limp = ((s * 13.3) % 1) * 0.35, sway = Math.sin(ph * 0.5 + s * 9) * 0.10 * (1 - run);
    let lean = (k.lean || 0.12) + limp * 0.4 + run * 0.18, up = 0, crouch = o.kind === "leaper" ? 0.2 : 0;
    const act = o.act, wind = act === "swipe" ? clamp(1 - o.at / 0.4, 0, 1.4) : 0;
    if (act === "leap") { crouch = o.at > 0.55 ? 0.42 : 0; up = o.at < 0.55 && o.at > 0 ? Math.sin((1 - o.at / 0.55) * Math.PI) * 0.9 : 0; }
    if (act === "charge") lean += 0.35; if (act === "scream") lean = -0.35;
    const stun = o.stun > 0 ? Math.sin(this.time * 38 + s * 50) * 0.13 : 0;
    const f = frame || root(o.x, o.y, up, o.a + sway + stun, H);
    const leg = 0.90 - crouch * 0.45, bob = Math.abs(Math.cos(ph)) * 0.05 * go, hip = joint(f, -lean * 0.12, 0, leg - 0.03 + bob, 0, 0, sway * 0.6);
    const fl = o.flail || 0, ember = o.ember ?? (char ? 1 : 0), put = (n, m, x, y, z, c, g = gore) => this.put(n, m, x, y, z, c, s, M, ember, g, char);
    for (const i of [-1, 1]) {
      const a = i > 0 ? sw : -sw * (1 - limp), th = joint(hip, 0, i * 0.1 * W, 0.02, 0, -a - crouch * 1.4 + fl * i * 0.5, i * 0.05 + fl * 0.25 * i);
      put("limb", th, 0.19 * W, 0.19 * W, 0.46, legs);
      const kn = joint(th, 0, 0, -0.44, 0, Math.max(0, -a) * 0.9 + 0.12 + crouch * 2.1 + fl * 0.5); put("limb", kn, 0.145 * W, 0.145 * W, 0.44, k.gown ? skin : legs);
      this.put("bevel", joint(kn, 0.06, 0, -0.47), 0.27, 0.11, 0.1, k.gown ? skin : [0.03, 0.028, 0.026], s, M, 0, gore, char);
    }
    const ch = joint(hip, 0, 0, 0, 0, lean + wind * 0.25, sway); put("torso", ch, 0.5 * W, 0.5 * W, 0.62, cloth);
    if (k.belly) { this.put("ball", joint(ch, 0.14, 0, 0.3), 0.82, 0.86, 0.72, [0.30, 0.33, 0.12], s, M, 0, 0.4, char); for (let i = 0; i < 5; i++) this.put("ball", joint(ch, 0.38 * Math.cos(i * 1.9 - 1), 0.36 * Math.sin(i * 1.9 - 1), 0.25 + 0.1 * i), 0.17, 0.17, 0.17, [0.75, 0.95, 0.15], s, 0, 0.55 + 0.35 * Math.sin(this.time * 5 + i * 2 + s * 9) + (act ? 1.6 : 0)); }
    if (k.gown) put("limb", joint(ch, 0, 0, 0.3, 0, -lean), 0.52, 0.52, 0.82, cloth, 0.4);
    if (k.helmet) { this.put("bevel", joint(ch, 0, 0, 0.12), 0.36, 0.52, 0.42, [0.02, 0.023, 0.03], s, 0, 0, 0.15); for (const i of [-1, 1]) this.put("ball", joint(ch, 0, i * 0.27, 0.53), 0.24, 0.2, 0.18, [0.02, 0.023, 0.03], s); }
    if (o.kind === "brute") { put("ball", joint(ch, -0.08, 0, 0.5), 0.62, 0.95, 0.5, skin); }
    if (!o.headless) {
      const he = joint(ch, 0.05, 0, 0.62, sway * 2 + (s - 0.5) * 0.5, -lean * 0.75 - (act === "scream" ? 0.5 : 0) + Math.sin(this.time * 2 + s * 60) * 0.06, (s - 0.5) * 0.5 + stun * 2), hs = o.kind === "brute" ? 0.2 : 0.235;
      put("limb", joint(ch, 0, 0, 0.72), 0.13 * W, 0.13 * W, 0.2, skin); put("head", he, hs, hs, hs * 1.12, skin, gore * 0.8);
      if (k.helmet) { this.put("ball", joint(he, -0.01, 0, 0.16), 0.33, 0.31, 0.3, [0.02, 0.025, 0.04], s, 0); this.put("bevel", joint(he, 0.145, 0, 0.06, 0, -0.1), 0.02, 0.24, 0.17, [0.06, 0.09, 0.11], s, 0); }
      else if (k.hair || s * 10 % 1 < 0.65) { const c = k.hair || [0.04 + (s * 3 % 1) * 0.07, 0.03 + (s * 3 % 1) * 0.04, 0.025]; this.put("hair", he, hs * 1.02, hs * 1.02, hs * 1.1, c, s, M, 0, 0.1, char); if (k.hair) this.put("limb", joint(he, -0.1, 0, 0.16, 0, 0.2), 0.26, 0.34, 0.45, c, s, M); }
      if (k.eyes && !frame) for (const i of [-1, 1]) this.put("ball", joint(he, 0.098, i * 0.036, 0.145), 0.036, 0.04, 0.034, k.eyes, s, 0, 7);
    }
    for (const i of [-1, 1]) {
      if (o.armless === i) continue;
      const wob = Math.sin(this.time * 1.7 + s * 40 + i) * 0.12, rest = o.awake === false ? 0.1 + sw * i * 0.4 : o.kind === "bloater" ? 0.5 : 1.15 - run * 0.3;
      let p = -rest + wob - (o.awake === false ? 0 : lean), q = i * (0.12 + (s * 5 % 1) * 0.16), el = -0.3 - (s * 17 % 1) * 0.5;
      if (act === "swipe") { p = -2.5 + wind * 1.9 - lean; el = -0.35; } if (act === "scream") { p = 0.9; q = i * 0.7; } if (act === "leap") { p = o.at > 0.55 ? 0.7 : -2.0; }
      if (o.kind === "brute" && !act) { p = -0.35 + sw * i * 0.6 - lean; q = i * 0.35; }
      p += fl * 1.4 * i; q += fl * i * 0.9;
      const L = 0.3 * (k.reach || 1) * (arms > 1 ? 1.25 : 1), sh = joint(ch, 0, i * 0.225 * W, 0.525, 0, p, q); put("limb", sh, 0.135 * arms, 0.135 * arms, L, s * 23 % 1 < 0.4 ? skin : cloth);
      const fo = joint(sh, 0, 0, -L, 0, el); put("limb", fo, 0.105 * arms, 0.105 * arms, L, skin);
      if (k.blades) this.put("blade", joint(fo, 0, 0, -L * 0.6, 0, Math.PI / 2), 0.95, 1.3, 1.1, [1, 1, 1], s, 0, 0, 0.35); else this.put("bevel", joint(fo, 0.01, 0, -L - 0.12), 0.09 * arms, 0.05 * arms, 0.13 * arms, skin, s, M, 0, gore, char);
    }
  }
  survivor(p, dt) {
    const k = LIVING[p.i], f0 = root(p.x, p.y, 0, 0), hurt = p.hurt > 0.5 ? 0.6 : 0, M = 3;
    p.walk = (p.walk || 0) + p.move * dt * 2.5; const go = clamp(p.move / 4, 0, 1);
    // Legs follow the feet, the body follows the gun.
    const travel = p.move > 0.4 ? Math.atan2(p.vy, p.vx) : p.a, back = Math.cos(travel - p.a) < -0.2 ? -1 : 1; let la = back < 0 ? travel + Math.PI : travel; p.la = p.la === undefined ? la : p.la + (((la - p.la + Math.PI * 3) % TAU) - Math.PI) * Math.min(1, dt * 14);
    const down = p.down > 0, roll = p.dash > 0 ? 0.6 : 0, put = (n, m, x, y, z, c) => this.put(n, m, x, y, z, c, 0.31 + p.i * 0.2, M, 0, hurt * 0.4 + (down ? 0.4 : 0), 0);
    const f = joint(f0, 0, 0, 0, p.la), hip = joint(f, down ? -0.2 : 0, 0, down ? 0.22 : 0.9 + Math.abs(Math.cos(p.walk)) * 0.04 * go - roll * 0.15, 0, 0), sw = Math.sin(p.walk) * 0.75 * go * back;
    for (const i of [-1, 1]) { const a = down ? 1.45 : sw * i, th = joint(hip, 0, i * 0.105, 0, 0, -a, i * (down ? 0.25 : 0.06)); put("limb", th, 0.2, 0.2, 0.46, k.legs); const kn = joint(th, 0, 0, -0.44, 0, down ? 0.2 : Math.max(0, -a) + 0.12); put("limb", kn, 0.155, 0.155, 0.44, k.legs); put("bevel", joint(kn, 0.05, 0, -0.48), 0.29, 0.12, 0.12, [0.035, 0.03, 0.025]); }
    const up = joint(hip, 0, 0, 0, p.a - p.la), kick = p.kick * 0.09, ch = joint(up, 0, 0, 0, 0, (down ? -0.5 : 0.14 + go * 0.08 + roll) - kick, 0);
    put("torso", ch, 0.5, 0.5, 0.62, k.cloth); put("bevel", joint(ch, -0.2, 0, 0.14), 0.2, 0.34, 0.4, k.pack); put("limb", joint(ch, 0.02, 0, 0.7), 0.13, 0.13, 0.16, k.skin); put("bevel", joint(ch, 0.02, 0, 0.0), 0.33, 0.44, 0.07, [0.04, 0.03, 0.02]);
    const he = joint(ch, 0.05, 0, 0.62, 0, -0.12); put("head", he, 0.225, 0.225, 0.25, k.skin);
    if (k.cap) { put("hair", he, 0.24, 0.24, 0.27, k.cap); put("bevel", joint(he, 0.15, 0, 0.17), 0.16, 0.19, 0.025, k.cap); } else { put("hair", he, 0.25, 0.25, 0.28, k.hair); put("limb", joint(he, -0.11, 0, 0.18, 0, 0.35 + go * 0.4), 0.11, 0.11, 0.36, k.hair); }
    const swing = p.melee > 0 ? Math.sin((1 - p.melee / 0.28) * Math.PI) : 0, toss = p.toss > 0 ? p.toss / 0.35 : 0, load = p.reload > 0 ? Math.sin((p.reload / p.reload0) * Math.PI) : 0;
    const gx = 0.32 - kick * 1.3 + swing * 0.45, gun = joint(ch, gx, -0.1 + swing * 0.1, 0.42 - load * 0.1, swing * 0.9 - 0.05, -0.12 + load * 0.45, load * 0.5), id = p.kit.gun;
    const fat = { rifle: [1.05, 1, 1], smg: [0.8, 1.1, 1.1], shotgun: [1.05, 1.35, 1.15], flamer: [1.0, 1.8, 1.5], arc: [0.95, 2, 1.4], launcher: [0.95, 2.4, 1.9] }[id];
    if (!down) { this.put("gun", gun, ...fat, [1, 1, 1], 0.2, 0); if (id === "arc") this.put("ball", joint(gun, 0.62, 0, 0.02), 0.13, 0.13, 0.13, [0.35, 0.7, 1], 0, 0, 3 + R() * 2); if (id === "flamer") this.put("ball", joint(gun, 0.84, 0, 0), 0.05, 0.05, 0.05, [1, 0.5, 0.1], 0, 0, 5); }
    const arm = (side, hx, hy, hz) => { // two-bone reach from the shoulder to a hand
      const a = [0, side * 0.235, 0.53], d = [hx - a[0], hy - a[1], hz - a[2]], L = Math.min(0.585, Math.hypot(...d)), yaw = Math.atan2(d[1], d[0]), pit = Math.atan2(Math.hypot(d[0], d[1]), -d[2]), b = Math.acos(clamp(L / 0.6, -1, 1));
      const sh = joint(ch, ...a, yaw, -pit + b, 0); put("limb", sh, 0.145, 0.145, 0.3, k.cloth); const fo = joint(sh, 0, 0, -0.3, 0, -2 * b); put("limb", fo, 0.115, 0.115, 0.3, k.cloth); put("ball", joint(fo, 0, 0, -0.32), 0.1, 0.09, 0.12, k.skin);
    };
    if (down) { arm(1, 0.1, 0.35, 0.05); arm(-1, 0.25, -0.1, 0.15); } else { arm(-1, gx + 0.03, -0.1, 0.33); if (toss) arm(1, 0.1 + (1 - toss) * 0.5, 0.3, 0.7); else arm(1, gx + 0.27 - load * 0.25, -0.04, 0.38 - load * 0.12); }
    return spot(gun, 0.85, 0, 0.03);
  }

  prop(p, g) {
    const seed = p.seed, m = root(p.x, p.y, 0, p.a), dead = p.wreck ? 0.9 : p.kind === "bus" ? 0.12 : 0, hot = p.scorch !== undefined ? clamp(1 - (g.t - p.scorch) / 8, 0, 1) : 0;
    const paint = p.wreck ? [0.035, 0.032, 0.03] : p.kind === "ambulance" ? [0.55, 0.55, 0.53] : p.kind === "bus" ? [0.33, 0.055, 0.035] : [[0.20, 0.03, 0.03], [0.04, 0.08, 0.17], [0.24, 0.24, 0.24], [0.03, 0.03, 0.035], [0.07, 0.14, 0.11], [0.27, 0.20, 0.07], [0.12, 0.13, 0.15]][Math.floor(seed * 7)];
    switch (p.kind) {
      case "gate": this.put("gateframe", m, 1, 1, 1, [1, 1, 1], seed, 0, 0, 0.3); { const o = Math.max(p.open, p.lift || 0), e = o * o * (3 - 2 * o); this.put("shutter", joint(m, (p.lift && p.open <= 0 ? Math.sin(this.time * 40) * 0.01 : 0), 0, e * 2.5), 1, 1, Math.max(0.05, 1 - e * 0.95), [1, 1, 1], seed, 0, 0, 0.35); } break;
      case "lamp": this.put("lamp", m, 1, 1, 1, [1, 1, 1], seed, 0, 0, 0.2); if (p.lit) { const l = p.glow ?? 1; this.put("lampglow", m, 1, 1, 1, this.L.edge === "woods" ? [0.75, 0.95, 0.85] : [1, 0.66, 0.32], seed, 0, 9 * l); } break;
      case "winch": { const b = g.L.beats.find((q) => q.winch === p.id), on = b?.on; this.put("winch", m, 1, 1, 1, on ? [0.2, 1, 0.35] : [1, 0.15, 0.06], seed, 0, on ? 5 : 3 + 3 * Math.sin(this.time * 6)); break; }
      case "crate": this.put("crate", m, 1, 1, p.empty ? 0.75 : 1, p.rich ? [0.06, 0.17, 0.20] : [0.11, 0.13, 0.08], seed, 0, 0, 0.15); break;
      case "dumpster": this.put("dumpster", m, 1, 1, 1, [0.05, 0.11, 0.085], seed, 0, 0, 0.4); break;
      case "drum": this.put("drum", m, 1, 1, 1, p.hp < PROPS.drum.hp ? [0.5, 0.12, 0.03] : [0.42, 0.045, 0.02], seed, 0, 0, 0.25); break;
      case "tree": this.put("tree", m, 1, 1, 1, [1, 1, 1], seed); break;
      default: this.put(p.kind, m, 1, 1, p.wreck ? 0.9 : 1, paint, seed, 0, p.wreck ? 0 : 1, dead, hot);
    }
    if (p.ringing > 0 && Math.floor(this.time * 5) % 2) for (const e of [-1, 1]) for (const f of [-1, 1]) { const q = spot(m, e * p.hx, f * 0.65, 0.65); this.sprite(1, ...q, 0.9, [3, 1.5, 0.3], 1); if (f > 0) this.light(q[0], q[1], 0.9, [1, 0.5, 0.1], 9, 7); }
    if (p.burning > 0 || hot > 0.15) { const k = p.burning > 0 ? 1 : hot; this.light(p.x, p.y, 1.9, [1, 0.4, 0.1], (20 + Math.sin(this.time * 23 + seed * 9) * 5) * k, 13); if (R() < 0.8 * k) this.flame(p.x + (R() - 0.5) * p.hx * 1.4, p.y + (R() - 0.5) * p.hy * 1.4, 0.8, 0.75 * k + 0.2); if (R() < 0.25) this.smoke(p.x, p.y, 2, 0.8); }
  }
  // ---- effects ----------------------------------------------------------------------------------
  add(kind, x, y, z, o) { if (this.fx.length > 1400) return; this.fx.push({ kind, x, y, z, vx: 0, vy: 0, vz: 0, g: 0, drag: 1.5, life: 0.6, t: 0, size: 0.3, grow: 0, c: [1, 1, 1], a: 1, spin: R() * TAU, lit: 0, ...o }); }
  smoke(x, y, z, k = 1, c = [0.05, 0.05, 0.055]) { this.add(0, x + (R() - 0.5) * 0.6, y + (R() - 0.5) * 0.6, z, { vx: 0.4 + R() * 0.4, vy: -R() * 0.3, vz: 1.2 + R(), life: 1.8 + R() * 1.4, size: 0.5 * k, grow: 1.1 * k, c, a: 0.5, lit: 0.8 }); }
  flame(x, y, z, k = 1) { this.add(3, x, y, z, { vx: (R() - 0.5) * 0.4, vy: (R() - 0.5) * 0.3, vz: 1.4 + R() * 1.6, life: 0.4 + R() * 0.4, size: 0.40 * k, grow: 0.35 * k, c: [1.7, 0.42 + R() * 0.2, 0.05], a: 1 }); }
  spray(x, y, z, dx, dy, n, k = 1, c = [0.14, 0.006, 0.005]) { for (let i = 0; i < n; i++) { const v = (1 + R() * 5) * k; this.add(2, x, y, z, { vx: dx * v + (R() - 0.5) * 2.4 * k, vy: dy * v + (R() - 0.5) * 2.4 * k, vz: R() * 3.2 * k, g: 11, drag: 0.6, life: 1.2, size: 0.028 + R() * 0.05 * k, c, lit: 0.85, stain: R() < 0.4 ? 0.10 + R() * 0.24 * k : 0, bile: c[1] > 0.1 }); } }
  shakeBy(x, y, k) { const d = Math.hypot(x - this.cam.x, y - this.cam.y); this.cam.shake = Math.min(1, this.cam.shake + k * clamp(1.3 - d / 26, 0, 1)); }

  onEvent(e, g) {
    switch (e.type) {
      case "shot": {
        const big = e.gun === "shotgun" || e.heavy || e.gun === "launcher"; this.flash.push({ x: e.x + Math.cos(e.a) * 0.4, y: e.y + Math.sin(e.a) * 0.4, z: 1.3, c: [1, 0.68, 0.32], i: big ? 85 : 42, r: big ? 18 : 13, t: 0, life: big ? 0.09 : 0.055 });
        for (let i = 0; i < (big ? 5 : 3); i++) this.add(1, e.x + Math.cos(e.a) * (0.15 + i * 0.16), e.y + Math.sin(e.a) * (0.15 + i * 0.16), 1.2, { life: 0.045, size: (big ? 0.42 : 0.27) * (1 - i * 0.16), c: [9, 5, 1.8] });
        this.add(0, e.x, e.y, 1.25, { vx: Math.cos(e.a) * 1.6, vy: Math.sin(e.a) * 1.6, vz: 0.5, life: 0.5, size: 0.15, grow: 0.7, c: [0.16, 0.16, 0.17], a: 0.3, lit: 1 });
        if (e.gun !== "launcher") this.add(2, e.x - Math.cos(e.a) * 0.5, e.y - Math.sin(e.a) * 0.5, 1.2, { vx: -Math.sin(e.a) * (1.5 + R()), vy: Math.cos(e.a) * (1.5 + R()), vz: 2 + R(), g: 11, life: 0.7, size: 0.035, c: [0.9, 0.6, 0.2], lit: 0.8 });
        this.shakeBy(e.x, e.y, big ? 0.13 : 0.035); break; }
      case "trace": {
        this.trails.push({ a: [e.x, e.y, 1.24], b: [e.x1, e.y1, 1.12], w: e.heavy ? 0.09 : e.thin ? 0.022 : 0.032, c: e.heavy ? [5, 7, 10] : [6, 4, 1.8], t: 0, life: e.heavy ? 0.22 : 0.07 });
        if (e.stop) { for (let i = 0; i < (e.steel ? 5 : 3); i++) this.add(1, e.x1, e.y1, 1.1, { vx: (R() - 0.5) * 6, vy: (R() - 0.5) * 6, vz: R() * 4, g: 12, life: 0.16 + R() * 0.2, size: 0.055, c: e.steel ? [7, 4, 1.4] : [2, 1.6, 1.1] }); this.add(0, e.x1, e.y1, 1.1, { vz: 0.4, life: 0.5, size: 0.14, grow: 0.7, c: [0.16, 0.15, 0.14], a: 0.4, lit: 1 }); } break; }
      case "arc": {
        for (let i = 1; i < e.pts.length; i++) { const [a, b] = [e.pts[i - 1], e.pts[i]], n = 7; let q = [a[0], a[1], 1.2]; for (let k = 1; k <= n; k++) { const f = k / n, j = k < n ? 0.32 : 0, p = [mix(a[0], b[0], f) + (R() - 0.5) * j * 2, mix(a[1], b[1], f) + (R() - 0.5) * j * 2, 1.15 + (R() - 0.5) * j]; this.trails.push({ a: q, b: p, w: 0.05, c: [2.5, 5.5, 12], t: 0, life: 0.16, jag: 1 }); q = p; } this.flash.push({ x: b[0], y: b[1], z: 1.4, c: [0.3, 0.6, 1], i: 26, r: 9, t: 0, life: 0.16 }); for (let k = 0; k < 5; k++) this.add(1, b[0], b[1], 1.1, { vx: (R() - 0.5) * 6, vy: (R() - 0.5) * 6, vz: R() * 3, g: 9, life: 0.3, size: 0.05, c: [2, 5, 11] }); }
        this.shakeBy(e.pts[0][0], e.pts[0][1], 0.06); break; }
      case "flame": {
        const c = Math.cos(e.a), s = Math.sin(e.a); for (let i = 0; i < 3; i++) { const v = e.reach * (1.7 + R() * 0.7), w = (R() - 0.5) * 0.42; this.add(3, e.x, e.y, 1.15, { vx: (c - s * w) * v, vy: (s + c * w) * v, vz: 0.4 + R(), drag: 1.7, life: 0.42 + R() * 0.2, size: 0.14, grow: 2.1, c: [4.2, 1.5, 0.25], a: 0.9 }); }
        this.flash.push({ x: e.x + c * e.reach * 0.45, y: e.y + s * e.reach * 0.45, z: 1.5, c: [1, 0.45, 0.12], i: 24, r: 12, t: 0, life: 0.1 }); break; }
      case "hit": { const goo = e.kind === "bloater" ? [0.22, 0.26, 0.03] : undefined; if (e.armour) { for (let i = 0; i < 4; i++) this.add(1, e.x, e.y, 1.3, { vx: (R() - 0.5) * 6 - e.dx * 3, vy: (R() - 0.5) * 6 - e.dy * 3, vz: R() * 3, g: 12, life: 0.2, size: 0.05, c: [7, 4.5, 2] }); } else { this.spray(e.x, e.y, e.crit ? 1.55 : 1.15, e.dx, e.dy, Math.min(9, 3 + e.dmg / 8), 1, goo); this.add(0, e.x, e.y, 1.2, { vx: e.dx * 1.5, vy: e.dy * 1.5, life: 0.28, size: 0.16, grow: 0.9, c: goo || [0.22, 0.01, 0.008], a: 0.55, lit: 0.8 }); } break; }
      case "die": this.die(e); break;
      case "boom": {
        const bile = e.kind === "bile", k = e.r / 5; this.shakeBy(e.x, e.y, bile ? 0.35 : 0.75 * k + 0.2); this.mark(bile ? 2 : 1, e.x, e.y, e.r * (bile ? 0.85 : 0.75), 1);
        this.flash.push({ x: e.x, y: e.y, z: 2.2, c: bile ? [0.6, 1, 0.2] : [1, 0.55, 0.22], i: bile ? 60 : 420 * k, r: e.r * 5.5, t: 0, life: bile ? 0.25 : 0.42 });
        if (bile) { this.spray(e.x, e.y, 1.1, 0, 0, 60, 2, [0.24, 0.30, 0.03]); for (let i = 0; i < 9; i++) this.add(0, e.x, e.y, 1, { vx: (R() - 0.5) * 6, vy: (R() - 0.5) * 6, vz: R() * 2, life: 1 + R(), size: 0.5, grow: 1.5, c: [0.14, 0.18, 0.04], a: 0.5, lit: 1 }); break; }
        this.add(1, e.x, e.y, 1, { life: 0.12, size: e.r * 0.8, c: [9, 6, 3] }); this.add(6, e.x, e.y, 0.12, { life: 0.35, size: 0.6, grow: e.r * 4.5, c: [1.4, 0.9, 0.5], a: 0.8 });
        for (let i = 0; i < 26 * k; i++) { const a = R() * TAU, v = R() * 7 * k; this.add(3, e.x, e.y, 0.6 + R(), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1 + R() * 5, drag: 2.6, life: 0.45 + R() * 0.5, size: 0.7 * k, grow: 1.6 * k, c: [5, 1.8, 0.3] }); }
        for (let i = 0; i < 15 * k; i++) { const a = R() * TAU, v = R() * 4; this.add(0, e.x, e.y, 1 + R(), { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 1.5 + R() * 2.4, drag: 1.4, life: 1.8 + R() * 2, size: 0.8 * k, grow: 1.4 * k, c: [0.045, 0.042, 0.04], a: 0.6, lit: 0.8 }); }
        for (let i = 0; i < 34 * k; i++) { const a = R() * TAU, v = 4 + R() * 12; this.add(1, e.x, e.y, 0.6, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 2 + R() * 8, g: 13, drag: 0.7, life: 0.5 + R() * 0.8, size: 0.06 + R() * 0.05, c: [8, 3.6, 0.9] }); }
        if (e.kind === "car") for (let i = 0; i < 8; i++) this.gib(e.x, e.y, 1, "bevel", [0.2 + R() * 0.5, 0.2 + R() * 0.3, 0.05], [0.04, 0.04, 0.042], (R() - 0.5) * 11, (R() - 0.5) * 11, 5 + R() * 6, 0);
        break; }
      case "ouch": this.hurt = Math.min(1, this.hurt + e.dmg / 26); this.spray(e.x, e.y, 1.2, e.dx, e.dy, 5); this.cam.shake = Math.min(1, this.cam.shake + clamp(e.dmg / 50, 0, 0.35)); break;
      case "slam": this.shakeBy(e.x, e.y, 0.5); this.add(6, e.x, e.y, 0.1, { life: 0.3, size: 0.4, grow: 8, c: [0.5, 0.45, 0.4], a: 0.5 }); for (let i = 0; i < 9; i++) this.add(0, e.x, e.y, 0.2, { vx: (R() - 0.5) * 6, vy: (R() - 0.5) * 6, vz: R(), life: 0.9, size: 0.4, grow: 1.2, c: [0.14, 0.13, 0.12], a: 0.45, lit: 1 }); break;
      case "scream": for (let i = 0; i < 4; i++) this.add(6, e.x, e.y, 1.5, { life: 0.7 + i * 0.12, size: 0.3, grow: 14 - i * 2, c: [0.35, 0.6, 0.8], a: 0.13 }); this.shakeBy(e.x, e.y, 0.3); break;
      case "smash": for (let i = 0; i < 26; i++) { const a = R() * TAU; this.add(3, e.x, e.y, 0.3, { vx: Math.cos(a) * R() * 7, vy: Math.sin(a) * R() * 7, vz: R() * 2.4, drag: 3, life: 0.6, size: 0.4, grow: 0.8, c: [4.5, 1.5, 0.2] }); } this.mark(1, e.x, e.y, 2.8, 0.8); break;
      case "dash": for (let i = 0; i < 6; i++) this.add(0, e.x, e.y, 0.2, { vx: (R() - 0.5) * 2, vy: (R() - 0.5) * 2, vz: 0.3, life: 0.6, size: 0.25, grow: 0.8, c: [0.2, 0.2, 0.21], a: 0.35, lit: 1 }); break;
      case "take": this.add(1, e.x, e.y, 0.5, { life: 0.18, size: 0.25, grow: 0.9, c: { cash: [0.15, 0.6, 0.2], orb: [2.4, 1.7, 0.3], health: [2, 0.3, 0.3] }[e.kind] || [0.7, 1.2, 1.8] }); break;
      case "chopper": this.heli = { t: 0 }; break;
      case "swing": { const c = Math.cos(e.a), s = Math.sin(e.a); let q = null; for (let i = 0; i <= 8; i++) { const a = e.a - 1.1 + i * 0.27, p = [e.x + Math.cos(a) * 1.5, e.y + Math.sin(a) * 1.5, 1.15]; if (q) this.trails.push({ a: q, b: p, w: 0.1, c: [0.9, 1, 1.2], t: -i * 0.012, life: 0.14 }); q = p; } break; }
    }
  }
  gib(x, y, z, mesh, s, c, vx, vy, vz, mat = 3) { this.gibs.push({ x, y, z, mesh, s, c, vx, vy, vz, a: R() * TAU, b: R() * TAU, wa: (R() - 0.5) * 16, wb: (R() - 0.5) * 16, mat, t: 0, seed: R() }); if (this.gibs.length > 190) this.gibs.shift(); }
  die(e) {
    const z = e.z, k = LOOK[z.kind], big = (k.tall || 1) > 1.4 ? 2 : 1;
    if (z.kind !== "bloater") this.mark(0, e.x + e.dx * 0.5, e.y + e.dy * 0.5, (0.65 + R() * 0.7) * big, 0.9, Math.atan2(e.dy, e.dx), 0.5);
    if (e.gib || z.kind === "bloater") {
      this.spray(e.x, e.y, 1.1, e.dx, e.dy, 26, 1.5, z.kind === "bloater" ? [0.22, 0.26, 0.03] : undefined);
      const cl = k.cloth[Math.floor(z.seed * 991) % k.cloth.length], v = () => (R() - 0.5) * 5.5, b = (e.push || 2) * 0.55;
      for (const [m, s, c] of [["head", [0.23, 0.23, 0.25], k.skin], ["torso", [0.46, 0.46, 0.34], cl], ["limb", [0.15, 0.15, 0.4], k.legs[0]], ["limb", [0.15, 0.15, 0.4], k.legs[0]], ["limb", [0.11, 0.11, 0.3], k.skin], ["limb", [0.11, 0.11, 0.3], k.skin], ["ball", [0.16, 0.13, 0.1], [0.12, 0.01, 0.008]], ["ball", [0.12, 0.1, 0.1], [0.14, 0.012, 0.01]]]) this.gib(e.x, e.y, 0.6 + R() * 0.7, m, s.map((q) => q * big), c, e.dx * b + v(), e.dy * b + v(), 2.5 + R() * 5);
      return;
    }
    if (e.crit) { this.spray(e.x, e.y, 1.6, e.dx, e.dy, 12, 1.2); }
    const back = Math.cos(z.a) * e.dx + Math.sin(z.a) * e.dy >= 0 ? 1 : -1;
    this.bodies.push({ kind: z.kind, seed: z.seed, phase: z.phase, x: z.x, y: z.y, a: z.a, dir: back, vx: e.dx * Math.min(e.push, 9) * 0.7 + (z.vx || 0) * 0.4, vy: e.dy * Math.min(e.push, 9) * 0.7 + (z.vy || 0) * 0.4, t: 0, char: e.fire ? 0.9 : 0, headless: e.crit && R() < 0.75, roll: (R() - 0.5) * 0.7, flail: 0.3 + R() * 0.7, walked: z.walked, awake: R() < 0.5 });
    if (this.bodies.length > 130) this.bodies.shift();
  }

  // ---- the frame ----------------------------------------------------------------------------------
  // World point under a screen position (0..1), on the plane at height z.
  ground(u, v, z = 1.1) { const c = this.view; if (!c) return [0, 0]; const t = Math.tan(c.fov / 2), x = (u * 2 - 1) * t * c.asp, y = (1 - v * 2) * t, d = [0, 1, 2].map((i) => c.f[i] + c.r[i] * x + c.u[i] * y), k = (z - c.eye[2]) / d[2]; return [c.eye[0] + d[0] * k, c.eye[1] + d[1] * k]; }
  screen(x, y, z = 0) { const m = this.vp, w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5, 0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5, w]; }

  frame(g, dt, o = {}) {
    const gl = this.gl, L = this.L, C = this.cam, mood = this.mood; this.time += dt; used = 0; this.lit = [];
    for (const n in this.mesh) this.mesh[n].k = 0; this.parts.k = this.lines.k = this.splats.k = 0;
    // Camera: over the survivors, a little ahead of where they aim.
    const up = g.players.filter((p) => !p.down), who = up.length ? up : g.players; let tx = 0, ty = 0; for (const p of who) { tx += p.x / who.length; ty += p.y / who.length; }
    if (who.length === 1) { const p = who[0], lead = 1.6 + clamp((p.reach || 6) - 3, 0, 8) * 0.16; C.ax = mix(C.ax, Math.cos(p.a) * lead, Math.min(1, dt * 3)); C.ay = mix(C.ay, Math.sin(p.a) * lead, Math.min(1, dt * 3)); } else C.ax = C.ay = 0;
    if (o.focus) { tx = o.focus.x; ty = o.focus.y; C.ax = C.ay = 0; }
    const e = o.snap ? 1 : Math.min(1, dt * 6); C.x = mix(C.x, tx + C.ax, e); C.y = mix(C.y, ty + C.ay, e);
    const asp = this.w / this.h; let want = asp < 1.2 ? 22.5 * Math.min(1.45, 1.2 / asp) : 22.5; if (who.length > 1) want = Math.max(want, 20 + Math.max(Math.abs(who[0].x - who[1].x) / Math.min(asp, 2.2) * 1.9, Math.abs(who[0].y - who[1].y) * 1.7)); if (o.dist) want = o.dist; C.dist = mix(C.dist, want, o.snap ? 1 : Math.min(1, dt * 3));
    C.shake = Math.max(0, C.shake - dt * 1.9); const sh = C.shake * C.shake * 0.9 * (o.calm ? 0.25 : 1), jx = Math.sin(this.time * 51) * sh, jy = Math.cos(this.time * 63) * sh;
    const tilt = o.tilt ?? 1.08, fov = 0.70, eye = [C.x + jx, C.y + Math.cos(tilt) * C.dist + jy, Math.sin(tilt) * C.dist], f = [0, -Math.cos(tilt), -Math.sin(tilt)], r = [1, 0, 0], u = [0, -Math.sin(tilt), Math.cos(tilt)];
    this.view = { eye, f, r, u, fov, asp }; this.vp = mul(persp(fov, asp, 2, 120), view(eye, f, r, u));
    const hw = Math.max(16, C.dist * 0.40 * asp + 6), seen = (x, y, pad = 0) => Math.abs(x - C.x) < hw + pad && y > C.y - 20 - pad && y < C.y + 15 + pad;

    // Lamps, fires and signs that belong to the street.
    const fl = (l) => { if (!l.flicker) return 1; const t = this.time * 1.7 + l.flicker * 7, n = Math.sin(t * 3.1) * Math.sin(t * 7.7) * Math.sin(t * 1.3); return n > 0.32 ? 0.12 + 0.3 * R() : 1; };
    for (const l of L.lights) {
      if (!seen(l.x, l.y, l.r)) continue;
      if (l.crate !== undefined && L.props[l.crate].empty) continue;
      let k = fl(l); if (l.fire) { k = 0.85 + 0.15 * Math.sin(this.time * 17 + l.x) + 0.1 * Math.sin(this.time * 31 + l.y); if (dt && R() < 0.45) this.flame(l.x + (R() - 0.5) * 0.3, l.y + (R() - 0.5) * 0.3, 1.0, 0.62); if (dt && R() < 0.06) this.smoke(l.x, l.y, 1.8, 0.5); }
      let c = l.c; if (l.winch !== undefined) { const b = L.beats.find((q) => q.winch === l.winch); if (b.on) c = [0.2, 1, 0.35]; else k = 0.6 + 0.4 * Math.sin(this.time * 6); }
      l.k = k; this.light(l.x, l.y, l.z, c, l.i * k, l.r);
      if (l.z > 5) for (const p of L.props) if (p.kind === "lamp" && Math.hypot(p.x - l.x, p.y - l.y) < 1.6) { p.glow = k; this.sprite(1, l.x, l.y, 5.45, 1.1 * k, c.map((q) => q * 0.32), 1); }
    }
    for (const s of this.still) { if (!seen(s.x, s.y, s.r + s.h * 0.5)) continue; const n = s.o.neon; let glow = 0; if (n !== undefined) { const l = L.lights.find((q) => q.c === s.color); glow = 5.5 * (l?.k ?? 1); } this.put(s.mesh, s.m, ...s.s, s.color, s.o.seed || 0.3, s.mat, glow, s.o.rust || 0, 0); }
    const flat = root(0, 0, 0, 0); this.put("box", root(L.w / 2, L.h / 2, -0.02, 0), L.w, L.h, 0.02, [0, 0, 0], 0, 2);
    if (L.water) this.put("box", root(C.x, C.y, -6, 0), 140, 120, 0.02, [0, 0, 0], 0, 4);
    for (const p of L.props) if (!p.gone && seen(p.x, p.y, p.hx + 2)) this.prop(p, g);

    // The dead, then the fallen, then the living.
    for (const z of g.dead) {
      z.walked = (z.walked || 0) + (z.move || 0) * dt; if (!seen(z.x, z.y, 2)) continue;
      const gore = clamp(0.25 + (1 - z.hp / z.max) * 0.75, 0, 1); this.corpse(z, gore, z.burn > 0 ? 0.75 : 0);
      if (z.burn > 0) { if (R() < 0.5) this.flame(z.x, z.y, 0.6 + R() * 0.9, 0.6); if (z.id % 3 === 0) this.light(z.x, z.y, 1.6, [1, 0.42, 0.12], 7, 6); }
      if (z.kind === "bloater") this.light(z.x, z.y, 1.6, [0.7, 1, 0.2], z.act ? 9 : 3, 5);
      if (z.stun > 0.7 && R() < 0.2) this.add(1, z.x + (R() - 0.5) * 0.5, z.y + (R() - 0.5) * 0.5, 1 + R() * 0.6, { life: 0.1, size: 0.1, c: [2, 4, 8] });
    }
    for (const b of this.bodies) {
      b.t += dt; const q = Math.exp(-dt * 3.5); b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= q; b.vy *= q; if (!openTile(L, b.x, b.y)) { b.x -= b.vx * dt * 2; b.y -= b.vy * dt * 2; b.vx = b.vy = 0; }
      if (!seen(b.x, b.y, 2)) continue; const k = clamp(b.t / 0.48, 0, 1), fall = k * k * (1.5 + 0.06 * Math.sin(k * 9)), H = LOOK[b.kind].tall || 1;
      const base = root(b.x, b.y, 0.02 + k * 0.13 * H, b.a, H), fr = joint(base, 0, 0, 0, b.roll * k, b.dir * fall, b.roll * 0.4 * k), sink = joint(fr, 0, 0, -0.0);
      this.corpse({ ...b, move: 0, act: "", flail: b.flail * k, stun: 0, ember: b.char ? clamp(1 - b.t / 3.5, 0, 1) : 0 }, 0.42, b.char, sink);
      if (k === 1 && !b.pool) { b.pool = 1; this.mark(0, b.x + Math.cos(b.a) * b.dir * 0.9, b.y + Math.sin(b.a) * b.dir * 0.9, 0.7 + R() * 0.5, 1); }
      if (b.char && b.t < 3 && R() < 0.2) this.flame(b.x + (R() - 0.5), b.y + (R() - 0.5), 0.2, 0.4);
    }
    for (const q of this.gibs) {
      q.t += dt; if (q.z > 0.08 || q.vz > 0) { q.vz -= 13 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; q.a += q.wa * dt; q.b += q.wb * dt; if (!openTile(L, q.x, q.y)) { q.x -= q.vx * dt; q.y -= q.vy * dt; q.vx *= -0.4; q.vy *= -0.4; } if (q.z <= 0.08) { q.z = 0.08; if (q.vz < -2) { q.vz *= -0.35; if (q.mat === 3) this.mark(0, q.x, q.y, 0.25 + R() * 0.3, 0.9); } else q.vz = 0; q.vx *= 0.55; q.vy *= 0.55; q.wa *= 0.4; q.wb *= 0.4; } }
      if (seen(q.x, q.y)) this.put(q.mesh, joint(root(q.x, q.y, q.z, q.a), 0, 0, 0, 0, q.b), ...q.s, q.c, q.seed, q.mat, 0, q.mat === 3 ? 0.9 : 0.6, 0);
    }
    const spots = [], rings = [];
    for (const p of g.players) {
      const muzzle = this.survivor(p, dt), t = p.down ? 0.25 : 1; rings.push({ p });
      const pos = [p.x + Math.cos(p.a) * 0.62, p.y + Math.sin(p.a) * 0.62, 1.45]; if (!openTile(L, pos[0], pos[1])) { pos[0] = p.x; pos[1] = p.y; }
      spots.push({ pos, dir: norm([Math.cos(p.a), Math.sin(p.a), p.down ? -0.5 : -0.115]), k: t * (o.dark ? 0 : 1) }); this.light(p.x, p.y, 2.3, [1, 0.85, 0.68], 1.5, 5);
      if (p.charge > 0.25 && !p.down) { this.sprite(1, ...muzzle, 0.12 + p.charge * 0.24, [1.5, 3, 6].map((c) => c * p.charge), 1); if (p.charge >= 1) this.light(...muzzle, [0.4, 0.7, 1], 5, 6); }
      if (!p.down && !o.dark) { const d = Math.min(p.sight ?? 12, 18), a = muzzle; this.line(a, [p.x + Math.cos(p.a) * d, p.y + Math.sin(p.a) * d, 1.12], 0.012, 0.012, p.charge >= 1 ? [0.8, 1.8, 3.5] : [1.6, 0.12, 0.06], 0.5); }
    }
    // Things in flight and on the ground.
    for (const s of g.shells) {
      const m = joint(root(s.x, s.y, s.z || 0, this.time * 7), 0, 0, 0.05, 0, s.still ? 1.5 : this.time * 9);
      if (s.kind === "mine") { this.put("drum", root(s.x, s.y, 0, 0), 0.55, 0.55, 0.12, [0.12, 0.13, 0.08], 0, 0, 0); if (Math.sin(this.time * 9) > 0) this.sprite(1, s.x, s.y, 0.2, 0.22, [5, 0.3, 0.2], 1); }
      else if (s.kind !== "burst") { this.put("can", m, 1, 1, 0.8, s.kind === "flare" ? [0.5, 0.05, 0.04] : s.kind === "molotov" ? [0.12, 0.2, 0.08] : [0.06, 0.08, 0.05]); if (s.kind === "shell" || s.kind === "molotov") this.flame(s.x, s.y, s.z, 0.25); if (s.kind === "grenade" && Math.sin(this.time * 24) > 0) this.sprite(1, s.x, s.y, s.z + 0.15, 0.2, [6, 0.4, 0.2], 1); }
      if (s.kind === "flare") { const k = Math.min(1, s.t) * (0.85 + R() * 0.3); this.light(s.x, s.y, 1.0, [1, 0.12, 0.08], 26 * k, 13); this.sprite(1, s.x, s.y, 0.3, 0.6 * k, [7, 0.9, 0.5], 1); if (R() < 0.5) this.add(1, s.x, s.y, 0.2, { vx: (R() - 0.5) * 3, vy: (R() - 0.5) * 3, vz: 1 + R() * 3, g: 8, life: 0.4, size: 0.05, c: [8, 1.6, 0.7] }); if (R() < 0.3) this.smoke(s.x, s.y, 0.4, 0.5, [0.3, 0.08, 0.07]); }
    }
    for (const b of g.fires) { const k = clamp(b.t, 0, 1) * clamp((b.t0 - b.t) * 4 + 0.3, 0, 1); for (let i = 0; i < b.r * 0.9; i++) if (R() < 0.75) { const a = R() * TAU, d = Math.sqrt(R()) * b.r; this.flame(b.x + Math.cos(a) * d, b.y + Math.sin(a) * d, 0.05, 0.85 * k); } this.light(b.x, b.y, 1.2, [1, 0.42, 0.1], (17 + 4 * Math.sin(this.time * 19 + b.x)) * k, 6 + b.r * 2.4); if (R() < 0.12) this.smoke(b.x, b.y, 1.5, 0.8); }
    for (const k of g.pickups) { if (!seen(k.x, k.y)) continue; const z = 0.12 + Math.abs(Math.sin(this.time * 3 + k.id)) * 0.12, m = root(k.x, k.y, z, this.time * 1.6 + k.id), fade = k.t > 35 && Math.sin(this.time * 14) > 0; if (fade) continue;
      if (k.kind === "orb") { this.sprite(1, k.x, k.y, z + 0.25, 0.24, [2.2, 1.35, 0.22], 1); this.put("ball", joint(m, 0, 0, 0.25), 0.17, 0.17, 0.17, [1, 0.75, 0.2], 0, 0, 3); }
      else { const n = { cash: "cash", health: "medkit", ammo: "ammo" }[k.kind] || "can", s = n === "can" ? 1.6 : n === "cash" ? 1 : 1.25; this.put(n, m, s, s, s, k.kind === "flare" ? [0.6, 0.06, 0.04] : [0.1, 0.16, 0.08], 0, 0, 0.6); this.sprite(1, k.x, k.y, 0.2, n === "cash" ? 0.24 : 0.6, { cash: [0.03, 0.14, 0.04], health: [0.6, 0.06, 0.06], ammo: [0.4, 0.25, 0.05] }[k.kind] || [0.15, 0.3, 0.45], 0.8); } }
    this.chopper(g, dt);
    // Particles
    let n = 0; for (const p of this.fx) { p.t += dt; if (p.t >= p.life) continue; const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy *= d; p.vz = p.vz * d - p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; if (p.z < 0.03 && p.g) { if (p.stain) this.mark(p.bile ? 2 : 0, p.x, p.y, p.stain, 0.9, Math.atan2(p.vy, p.vx), 0.6); if (p.kind === 2) continue; p.z = 0.03; p.vz *= -0.4; } const k = p.t / p.life, streak = p.kind === 1 && p.g ? 1 : 0; this.fx[n++] = p;
      const a = p.a * (p.kind === 0 ? Math.min(1, k * 7) * (1 - k) : p.kind === 2 ? 1 : 1 - k * k); if (streak) this.line([p.x, p.y, p.z], [p.x + p.vx * 0.035, p.y + p.vy * 0.035, p.z + p.vz * 0.035], p.size * 0.35, p.size * 0.5, p.c, a); else this.sprite(p.kind, p.x, p.y, p.z, p.size + p.grow * p.t, p.c, a, p.spin + (p.kind ? 0 : p.t * 0.4), 0, p.lit); }
    this.fx.length = n;
    this.trails = this.trails.filter((l) => (l.t += dt) < l.life); for (const l of this.trails) if (l.t >= 0) this.line(l.a, l.b, l.w * (l.jag ? 1 : 0.4), l.w, l.c, 1 - l.t / l.life);
    this.flash = this.flash.filter((l) => (l.t += dt) < l.life); for (const l of this.flash) this.light(l.x, l.y, l.z, l.c, l.i * (1 - l.t / l.life) ** 1.5, l.r);
    this.hurt = Math.max(0, this.hurt - dt * 1.4);

    // ---- GPU ----
    this.lit.sort((a, b) => score(b) - score(a)); function score(l) { return ((l[4] + l[5] + l[6]) * l[3]) / (14 + Math.hypot(l[0] - C.x, l[1] - C.y) ** 1.5); }
    const N = Math.min(S.MAX_LIGHTS, this.lit.length), lp = new Float32Array(N * 4), lc = new Float32Array(N * 3); for (let i = 0; i < N; i++) { const l = this.lit[i]; lp.set(l.slice(0, 4), i * 4); lc.set(l.slice(4), i * 3); }
    for (const k in this.mesh) { const m = this.mesh[k]; if (!m.k) continue; gl.bindBuffer(gl.ARRAY_BUFFER, m.buf); gl.bufferData(gl.ARRAY_BUFFER, m.a.subarray(0, m.k * 20), gl.STREAM_DRAW); }
    gl.disable(gl.CULL_FACE); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.depthFunc(gl.LEQUAL); gl.disable(gl.BLEND);
    const draw = (skip) => { for (const k in this.mesh) { const m = this.mesh[k]; if (!m.k || skip?.has(k)) continue; gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.n, gl.UNSIGNED_INT, 0, m.k); } };
    // Shadow maps: each torch, then the moon.
    gl.useProgram(this.p.depth.p); const vps = [];
    for (let i = 0; i < 2; i++) { const s = spots[i]; if (!s || s.k <= 0) { vps.push(new Float32Array(16)); continue; } const rr = norm([-s.dir[1], s.dir[0], 0]), uu = cross(rr, s.dir), vp = mul(persp(1.35, 1, 0.25, 30), view(s.pos, s.dir, rr, uu)); vps.push(vp); this.shade(this.shadows[i], vp, draw, LAMP_SKIP); }
    const md = norm(mood.dir), mf = md.map((c) => -c), mr = norm(cross(mf, [0, 1, 0])), mu = cross(mr, mf), sn = 0.6, mx = Math.round(C.x / sn) * sn, my = Math.round((C.y - 3) / sn) * sn, mvp = mul(ortho(hw + 4, 22, 1, 90), view([mx + md[0] * 45, my + md[1] * 45, md[2] * 45], mf, mr, mu)); this.shade(this.shadows[2], mvp, draw);
    // Blood that landed since the last frame
    if (this.marks.length) { for (const m of this.marks) this.push(this.splats, ...m); this.marks.length = 0; gl.bindFramebuffer(gl.FRAMEBUFFER, this.blood.f); gl.viewport(0, 0, this.blood.w, this.blood.h); gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(this.p.splat.p); gl.uniform2f(this.p.splat.u.uSize, L.w, L.h); this.flush(this.splats); gl.enable(gl.DEPTH_TEST); gl.disable(gl.BLEND); }

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, this.w, this.h); gl.clearColor(...mood.fog.slice(0, 3), 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    [this.shadows[0].t, this.shadows[1].t, this.shadows[2].t, this.street, this.blood.t].forEach((t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); });
    const boost = 1 + this.pulse, common = (P) => {
      gl.useProgram(P.p); const U = P.u; gl.uniformMatrix4fv(U.uVP, false, this.vp); gl.uniform1i(U.uN, N); if (N) { gl.uniform4fv(U.uL, lp); gl.uniform3fv(U.uC, lc); }
      const sp = new Float32Array(8), sd = new Float32Array(6), sm = new Float32Array(32); spots.forEach((s, i) => { sp.set([...s.pos, s.k], i * 4); sd.set(s.dir, i * 3); }); vps.forEach((m, i) => sm.set(m, i * 16));
      gl.uniform4fv(U.uSpot, sp); gl.uniform3fv(U.uAim, sd); gl.uniformMatrix4fv(U.uSpotVP, false, sm); gl.uniform3f(U.uTorch, 10.5, 9.7, 8.2); gl.uniformMatrix4fv(U.uMoonVP, false, mvp); gl.uniform3fv(U.uMoon, md); gl.uniform3fv(U.uMoonC, mood.moon); gl.uniform3fv(U.uSky, mood.sky.map((c) => c * boost)); gl.uniform3fv(U.uGroundC, mood.ground); gl.uniform1i(U.uS0, 0); gl.uniform1i(U.uS1, 1); gl.uniform1i(U.uSM, 2); gl.uniform1f(U.uTime, this.time); return U;
    };
    let U = common(this.p.main); gl.uniform3fv(U.uCam, eye); gl.uniform1f(U.uWet, this.wet); gl.uniform1f(U.uFlash, 0); gl.uniform2f(U.uSize, L.w, L.h); gl.uniform1i(U.uGround, 3); gl.uniform1i(U.uBlood, 4); gl.uniform4fv(U.uFog, mood.fog);
    { const a = new Float32Array(8), c = new Float32Array(6); rings.forEach(({ p }, i) => { a.set([p.x, p.y, o.dark ? 0 : p.down ? 2 : 1, p.revive || p.use || 0], i * 4); c.set(LIVING[p.i].ring, i * 3); }); gl.uniform4fv(U.uRing, a); gl.uniform3fv(U.uRingC, c); }
    draw();
    // Air, particles, tracers, weather: read depth, never write it.
    gl.depthMask(false); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    U = common(this.p.air); gl.uniform4f(U.uRect, C.x - hw - 6, C.y - 30, hw * 2 + 12, 48); gl.uniform1f(U.uBeam, mood.beam); gl.bindVertexArray(this.lines.vao);
    gl.bindVertexArray(this.quadVao ||= this.makeQuad());
    for (const [z, m, b] of [[0.35, mood.mist, 0], [1.33, mood.mist * 0.45, mood.beam]]) { gl.uniform1f(U.uZ, z); gl.uniform1f(U.uMist, m); gl.uniform1f(U.uBeam, b); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    U = common(this.p.part); gl.uniform3fv(U.uR, r); gl.uniform3fv(U.uU, u); this.flush(this.parts);
    gl.useProgram(this.p.line.p); gl.uniformMatrix4fv(this.p.line.u.uVP, false, this.vp); gl.uniform3fv(this.p.line.u.uF, f); this.flush(this.lines);
    const drops = Math.round(RAIN[L.weather] * (this.quality < 0.8 ? 0.6 : 1)); if (drops) { U = common(this.p.rain); const em = L.weather === "embers"; gl.uniform3f(U.uEye, C.x, C.y, 0); gl.uniform3f(U.uFall, ...(em ? [1.6, -0.7, 0.9] : [2.2, 0.8, -17])); gl.uniform1i(U.uEmber, em ? 1 : 0); gl.bindVertexArray(this.quadVao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, drops); }
    gl.disable(gl.BLEND); gl.disable(gl.DEPTH_TEST);
    // Resolve, bloom, grade
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.scene.f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    gl.bindVertexArray(this.quadVao); const pass = (P, src, dst, set) => { gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.f : null); gl.viewport(0, 0, dst ? dst.w : this.w, dst ? dst.h : this.h); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, src.t); gl.uniform1i(P.u.uT, 0); gl.uniform2f(P.u.uPx, 1 / src.w, 1 / src.h); set?.(P.u); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); };
    let src = this.scene; this.bloom.forEach((b, i) => { pass(this.p.down, src, b, (q) => gl.uniform1f(q.uCut, i ? 0 : 0.75)); src = b; });
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); for (let i = this.bloom.length - 1; i > 0; i--) pass(this.p.up, this.bloom[i], this.bloom[i - 1]); gl.disable(gl.BLEND);
    pass(this.p.post, this.scene, null, (q) => { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.bloom[0].t); gl.uniform1i(q.uB, 1); gl.uniform1f(q.uTime, this.time); gl.uniform1f(q.uHurt, clamp(this.hurt * 0.8 + (o.low || 0), 0, 1)); gl.uniform1f(q.uFade, this.fade); gl.uniform1f(q.uExp, mood.exp); gl.uniform3fv(q.uLift, mood.lift); gl.uniform3fv(q.uGain, mood.gain); gl.uniform2f(q.uRes, this.w, this.h); });
    gl.bindVertexArray(null);
  }
  makeQuad() { const gl = this.gl, v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); return v; }
  flush(b) { const gl = this.gl; if (!b.k) return; gl.bindVertexArray(b.vao); gl.bindBuffer(gl.ARRAY_BUFFER, b.buf); gl.bufferData(gl.ARRAY_BUFFER, b.a.subarray(0, b.k * b.f), gl.STREAM_DRAW); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, b.k); }
  shade(s, vp, draw, skip) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, s.f); gl.viewport(0, 0, s.n, s.n); gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 3); gl.uniformMatrix4fv(this.p.depth.u.uVP, false, vp); draw(skip || NO_SHADOW); gl.disable(gl.POLYGON_OFFSET_FILL); }
  // The way out: a helicopter settling over the end of the bridge.
  chopper(g, dt) {
    const h = this.heli; if (!h) return; h.t += dt; const L = this.L, e = L.end, k = clamp(h.t / 5, 0, 1), s = k * k * (3 - 2 * k), x = e.x + (1 - s) * 40 - 1, y = e.y - (1 - s) * 12, z = 2.4 + (1 - s) * 16 + Math.sin(this.time * 1.3) * 0.15;
    const m = joint(root(x, y, z, Math.PI), 0, 0, 0, 0.12, (1 - s) * 0.25, Math.sin(this.time * 0.9) * 0.04); this.put("heli", m, 1, 1, 1, [1, 1, 1]); this.put("rotor", joint(m, 0.2, 0, 2.85, this.time * 34), 1, 1, 1, [1, 1, 1]); this.light(x - 3, y, z + 0.4, [0.85, 0.95, 1], 60, 17); this.sprite(1, x - 2.7, y, z + 0.8, 1.4, [3, 3.4, 4], 1); if (Math.sin(this.time * 8) > 0.4) this.sprite(1, ...spot(m, -6, 0, 3.2), 0.5, [6, 0.4, 0.3], 1);
    if (dt && z < 8) for (let i = 0; i < 2; i++) { const a = R() * TAU; this.add(0, x + Math.cos(a) * 3, y + Math.sin(a) * 3, 0.2, { vx: Math.cos(a) * 7, vy: Math.sin(a) * 7, vz: 0.4, life: 0.9, size: 0.5, grow: 1.6, c: [0.13, 0.12, 0.11], a: 0.3, lit: 1 }); }
  }
}
const NO_SHADOW = new Set(["lampglow", "rotor"]), LAMP_SKIP = new Set(["lampglow", "rotor", "gun"]);

// Road, kerbs and markings as one picture of the whole district. Squared in the shader, so the
// values here are display brightness. Cleared where there is no ground at all.
function paintStreet(L, k) {
  const c = document.createElement("canvas"); c.width = Math.round(L.w * k); c.height = Math.round(L.h * k); const q = c.getContext("2d"), r = rng(L.def.seed + 3); q.scale(k, k);
  for (let y = 0; y < L.th; y++) for (let x = 0; x < L.tw; x++) { const v = L.tiles[y * L.tw + x]; if (!v && L.water && !L.lots.some((l) => x * T >= l.x && x * T < l.x + l.w && y * T >= l.y && y * T < l.y + l.d)) continue; q.fillStyle = "#3a3936"; q.fillRect(x * T - 0.02, y * T - 0.02, T + 0.04, T + 0.04); }
  const slab = (x, y, w, h, size, base) => { q.save(); q.beginPath(); q.rect(x, y, w, h); q.clip(); q.fillStyle = base; q.fillRect(x, y, w, h); for (let j = 0; j < h; j += size) for (let i = 0; i < w; i += size) { const v = r(); q.fillStyle = v < 0.5 ? `rgba(0,0,0,${v * 0.36})` : `rgba(255,250,235,${(v - 0.5) * 0.16})`; q.fillRect(x + i, y + j, size, size); q.strokeStyle = "rgba(0,0,0,.5)"; q.lineWidth = 0.05; q.strokeRect(x + i, y + j, size, size); } q.restore(); };
  for (const g of L.segs) { const x = Math.min(g.x0, g.x1) - 8, y = Math.min(g.y0, g.y1) - 8; slab(x, y, Math.abs(g.x1 - g.x0) + 16, Math.abs(g.y1 - g.y0) + 16, 1, L.edge === "woods" ? "#56584f" : "#5b5853"); }
  for (const y of L.yards) {
    if (y.ground === "plaza") slab(y.x, y.y, y.w, y.h, 2, "#635d55");
    else if (y.ground === "lot") { q.fillStyle = "#3d3d3f"; q.fillRect(y.x, y.y, y.w, y.h); q.strokeStyle = "rgba(210,205,190,.55)"; q.lineWidth = 0.12; for (let x = y.x + 1.5; x < y.x + y.w - 1; x += 3) { q.beginPath(); q.moveTo(x, y.y + 0.6); q.lineTo(x, y.y + 5.4); q.stroke(); } }
    else { q.fillStyle = "#39402b"; q.fillRect(y.x, y.y, y.w, y.h); for (let i = 0; i < y.w * y.h * 5; i++) { q.fillStyle = r() < 0.5 ? "rgba(20,24,10,.35)" : "rgba(110,118,66,.22)"; q.fillRect(y.x + r() * y.w, y.y + r() * y.h, 0.16, 0.34); } q.fillStyle = "#544c3c"; q.fillRect(y.x, y.y + y.h / 2 - 0.8, y.w, 1.6); }
  }
  const road = (g, w, col) => { q.fillStyle = col; q.fillRect(Math.min(g.x0, g.x1) - w, Math.min(g.y0, g.y1) - w, Math.abs(g.x1 - g.x0) + w * 2, Math.abs(g.y1 - g.y0) + w * 2); };
  for (const g of L.segs) road(g, 5.22, "#85817a"); for (const g of L.segs) road(g, 5.02, "#1d1d1e"); for (const g of L.segs) road(g, 4.92, "#434346");
  for (const g of L.segs) {
    q.save(); q.translate(g.x0, g.y0); q.rotate(Math.atan2(g.dy, g.dx)); const n = g.s1 - g.s0;
    for (let i = 0; i < n / 5; i++) { q.fillStyle = r() < 0.6 ? "rgba(18,18,20,.4)" : "rgba(120,118,112,.13)"; q.fillRect(r() * n, r.range(-4.6, 3), r.range(0.8, 5), r.range(0.6, 2.4)); }
    q.fillStyle = "rgba(222,214,190,.72)"; for (let x = 7.5; x < n - 7; x += 4) q.fillRect(x, -0.08, 2, 0.16); q.fillStyle = "rgba(215,170,60,.6)"; q.fillRect(6, -4.6, n - 12, 0.1); q.fillRect(6, 4.5, n - 12, 0.1);
    for (const x of [5.2, n - 7.6]) if (n > 30) { q.fillStyle = "rgba(225,220,205,.7)"; for (let y = -4.5; y < 4.4; y += 1.1) q.fillRect(x, y, 2.4, 0.58); }
    q.strokeStyle = "rgba(8,8,9,.75)"; for (let i = 0; i < n / 7; i++) { q.lineWidth = r.range(0.03, 0.08); q.beginPath(); let x = r() * n, y = r.range(-4.5, 4.5); q.moveTo(x, y); for (let j = 0; j < 7; j++) { x += r.range(-0.3, 1); y += r.range(-0.6, 0.6); q.lineTo(x, y); } q.stroke(); }
    for (let i = 0; i < n / 22; i++) { const x = r() * n, y = r.range(-3.5, 3.5); q.fillStyle = "#242426"; q.beginPath(); q.arc(x, y, 0.42, 0, 7); q.fill(); q.strokeStyle = "#77736b"; q.lineWidth = 0.05; q.stroke(); }
    for (let i = 0; i < n / 26; i++) { q.strokeStyle = "rgba(10,10,11,.5)"; q.lineWidth = 0.22; const x = r() * n, y = r.range(-3, 3), b = r.range(-2.5, 2.5); for (const o of [0, 1.5]) { q.beginPath(); q.moveTo(x, y + o); q.quadraticCurveTo(x + 4, y + o, x + 8, y + o + b); q.stroke(); } }
    q.restore();
  }
  for (let i = 0; i < L.length * 1.6; i++) { const p = along(L, r() * L.length), o = r.range(-7.6, 7.6); q.save(); q.translate(p.x - p.dy * o, p.y + p.dx * o); q.rotate(r() * 6); const v = r(); q.fillStyle = v < 0.5 ? "rgba(190,184,165,.5)" : v < 0.75 ? "rgba(110,80,45,.6)" : "rgba(25,25,26,.7)"; q.fillRect(0, 0, r.range(0.1, 0.34), r.range(0.08, 0.26)); q.restore(); }
  return c;
}
