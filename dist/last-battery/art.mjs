// Last Battery: Canvas artwork. Everything is drawn from the model each frame;
// only the dusk landscape is cached. Alpha is always restored with save/restore.
import { W, H, GROUND, TOP, ROOF, PIVOT, WALL, groundAt, BARREL, BARREL_SPREAD, BREACH_TIME, GRENADE_FLIGHT, WIRE_AT, WIRE_REACH, CUT_TIME, MEDALS, MEDAL_SHOW, SKY, SPRITE_SCALE, skyAt, laserBeam, muzzle, pressure } from "./model.mjs";

const TAU = Math.PI * 2;
let backdrop = null;
// The visible area in world coordinates. Normally the 1200 x 800 battlefield;
// in a wide or tall full screen it reaches past the sides and above the top.
let VIEW = { x0: 0, y0: 0, w: W, h: H };
// How far the land is painted past each side of the battlefield.
const EXT = 520;

function layer(w, h) {
  if (typeof OffscreenCanvas === "function") return new OffscreenCanvas(w, h);
  if (globalThis.document?.createElement) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    return c;
  }
  return null;
}

function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function ridge(ctx, base, amp, seed, color, step = 24) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(-EXT, H);
  for (let x = -EXT; x <= W + EXT + step; x += step) {
    const y =
      base -
      amp * (0.55 * Math.sin(x * 0.0042 + seed) + 0.3 * Math.sin(x * 0.011 + seed * 2.3) + 0.15 * Math.sin(x * 0.027 + seed * 5.1));
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W + EXT, H);
  ctx.closePath();
  ctx.fill();
}

function pines(ctx, base, count, seed, color, size) {
  // The forest floor: ground in the forest's own color, its top just above
  // the tree bases, so every tree rises out of it rather than hovering over
  // the lighter ridge behind.
  ridge(ctx, base + 1, 4, seed * 1.9, color, 12);
  ctx.fillStyle = color;
  // The battlefield's own trees, then more on the land past each side.
  const total = Math.round(count * (1 + (2 * EXT) / W));
  for (let i = 0; i < total; i++) {
    const x = i < count ? hash(seed + i) * W : -EXT + hash(seed + i) * (W + 2 * EXT),
      near = Math.abs(x - PIVOT.x) < 150;
    if (i >= count && x > 0 && x < W) continue;
    if (near) continue;
    const h = size * (0.6 + hash(seed + i * 3.7) * 0.7),
      y = base + hash(seed + i * 9.1) * 10;
    ctx.beginPath();
    ctx.moveTo(x, y - h);
    ctx.lineTo(x + h * 0.32, y);
    ctx.lineTo(x - h * 0.32, y);
    ctx.closePath();
    ctx.fill();
  }
}

// The sky is painted live from the sky clock: its colors blend from
// afternoon through dusk to night and back; the sun arcs from the left to
// sink behind the far range on the right, and the clouds catch its light.
const SKY_DAY = ["#2f5f98", "#4d7db3", "#7fa3c6", "#b9c2c0", "#e3d3a6"],
  SKY_DUSK = ["#141a3a", "#36325e", "#8c4f63", "#e08a58", "#f6c47a"],
  SKY_NIGHT = ["#04060e", "#090d1e", "#10162d", "#181c38", "#1f2242"],
  STOPS = [0, 0.38, 0.66, 0.86, 1];
function mix(a, b, k) {
  const pa = parseInt(a.slice(1), 16),
    pb = parseInt(b.slice(1), 16),
    ch = (p, sh) => (p >> sh) & 255,
    c = (sh) => Math.round(ch(pa, sh) + (ch(pb, sh) - ch(pa, sh)) * k);
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}
function hexOf(rgb) {
  const [r, g, b] = rgb.match(/\d+/g).map(Number);
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
// The sun's place on screen for a point along its arc (0 rising, 1 setting).
export function sunAt(u) {
  return { x: 220 + u * 685, y: 640 - Math.sin(Math.PI * Math.max(0, Math.min(1, u))) * 460 };
}
export function moonAt(u) {
  return { x: 140 + u * 920, y: 610 - Math.sin(Math.PI * Math.max(0, Math.min(1, u))) * 470 };
}
// The cloud bands, fixed in the sky for the current view.
function cloudBands() {
  return Array.from({ length: 7 + Math.round((VIEW.w - W) / 160) }, (_, i) => ({
    x: VIEW.x0 + hash(i * 4.4) * VIEW.w - 200,
    y: 300 + (i % 7) * 38 + hash(i) * 20,
    w: 260 + hash(i * 2.2) * 420,
    h: 5 + hash(i * 8.8) * 5,
    alpha: 0.12 + hash(i * 6.6) * 0.12,
    low: i > 3,
  }));
}
function cloudShape(ctx, c) {
  ctx.beginPath();
  ctx.ellipse(c.x + c.w / 2, c.y, c.w / 2, c.h, 0, 0, TAU);
  ctx.fill();
}
function rgba(hex, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${alpha})`;
}
// Clouds are nearer than the sun and moon. The bands are so sheer that a
// bright disc would shine straight through and seem to be in front, so where
// one crosses the disc it is drawn again, thick enough to cover it.
function veil(ctx, x, y, r, [high, low]) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, TAU);
  ctx.clip();
  for (const c of cloudBands()) {
    if (Math.abs(c.y - y) > r + c.h) continue;
    ctx.fillStyle = rgba(c.low ? low : high, 0.78);
    cloudShape(ctx, c);
  }
  ctx.restore();
}
function drawSky(ctx, g) {
  const sky = skyAt(g.sky ?? SKY.start),
    up = sky.sun > -0.12 && sky.sun < 1.12,
    // How high the sun stands, 0 at the horizon.
    rise = up ? Math.sin(Math.PI * Math.max(0, Math.min(1, sky.sun))) : 0,
    warm = Math.min(1, rise / 0.4),
    colors = SKY_DUSK.map((c, i) => (sky.dark > 0 ? mix(c, SKY_NIGHT[i], sky.dark) : mix(c, SKY_DAY[i], smoothK(warm))));
  const grad = ctx.createLinearGradient(0, 0, 0, GROUND);
  colors.forEach((c, i) => grad.addColorStop(STOPS[i], c));
  ctx.fillStyle = grad;
  ctx.fillRect(VIEW.x0, VIEW.y0, VIEW.w, VIEW.h);
  // Faint stars come out as the light goes.
  const starLight = Math.max(0, 1 - warm * 1.6) * (1 - sky.dark * 0.3);
  if (starLight > 0.02)
    for (let i = 0; i < 110 * (VIEW.w / W); i++) {
      const x = VIEW.x0 + hash(i * 1.3) * VIEW.w,
        y = VIEW.y0 + hash(i * 7.7) * (330 - VIEW.y0),
        r = hash(i * 3.1) < 0.12 ? 1.6 : 0.9;
      ctx.fillStyle = `rgba(255,248,226,${(0.25 + hash(i * 5.3) * 0.6) * (1 - y / 360) * starLight})`;
      ctx.fillRect(x, y, r, r);
    }
  if (up) {
    const p = sunAt(sky.sun),
      low = 1 - warm;
    const glow = ctx.createRadialGradient(p.x, p.y, 10, p.x, p.y, 220 + low * 40);
    glow.addColorStop(0, `rgba(255,${Math.round(236 - low * 10)},${Math.round(190 - low * 40)},0.95)`);
    glow.addColorStop(0.18, `rgba(255,${Math.round(220 - low * 30)},${Math.round(160 - low * 50)},${0.35 + low * 0.2})`);
    glow.addColorStop(1, "rgba(255,170,100,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - 270, p.y - 270, 540, 540);
    ctx.fillStyle = mix("#ffe2a4", "#fff8e4", warm);
    ctx.beginPath();
    ctx.arc(p.x, p.y, 34 - warm * 6, 0, TAU);
    ctx.fill();
  }
  // Thin cloud bands: pale by day, lit pink and gold from below at dusk.
  const tints = ["#be8caa", "#ffbe96"].map((dusk) => hexOf(mix(dusk, "#f4f1ea", smoothK(warm))));
  for (const c of cloudBands()) {
    ctx.fillStyle = rgba(tints[c.low ? 1 : 0], c.alpha * (1 + warm * 0.6));
    cloudShape(ctx, c);
  }
  if (up) {
    const p = sunAt(sky.sun);
    veil(ctx, p.x, p.y, 34.2 - warm * 6, tints.map((t) => hexOf(mix(t, hexOf(mix("#8c4f63", "#8d9aa6", warm)), 0.45))));
  }
  // How much daylight the land is in: full once the sun is well up.
  return sky.dark > 0 ? 0 : smoothK(warm);
}
function smoothK(k) {
  return k * k * (3 - 2 * k);
}

// The land: far ranges, forest, the plain and the hill. Painted once onto a
// transparent layer and laid over the live sky.
// Landscape colors: at dusk the far ranges are violet against the sunset;
// in daylight they are hazy blue-grey and the forest and grass are green.
const LAND = {
  dusk: {
    ridges: ["#6b4a68", "#4b3753", "#34283f", "#2c2236", "#211a29"],
    soil: ["#353a28", "#262b1e", "#14170f"],
    shade: "rgba(10,10,20,0.22)",
    glow: "rgba(240,170,100,0.12)",
    edge: "#566040",
    grass: ["#4d5a37", "#3a4529"],
    rock: "#4a4a42",
    rockLight: "rgba(230,190,140,0.18)",
  },
  day: {
    // Graded by distance: the far range a pale grey-green haze, each nearer
    // layer a little darker and greener, the near forest a deep muted green.
    ridges: ["#8a948c", "#6d7a6c", "#56634f", "#47543f", "#34402f"],
    soil: ["#465530", "#364228", "#1d2416"],
    shade: "rgba(10,20,10,0.14)",
    glow: "rgba(255,240,200,0.08)",
    edge: "#6f8048",
    grass: ["#5e7040", "#485832"],
    rock: "#6a6a60",
    rockLight: "rgba(255,250,235,0.22)",
  },
};
function paintBackdrop(ctx, P = LAND.dusk) {
  ridge(ctx, 590, 70, 1.7, P.ridges[0]);
  ridge(ctx, 625, 52, 4.2, P.ridges[1]);
  pines(ctx, 650, 70, 40, P.ridges[2], 34);
  ridge(ctx, 668, 26, 8.9, P.ridges[3]);
  pines(ctx, 690, 55, 90, P.ridges[4], 44);
  // Foreground: the plain, and the hill the battery holds, traced from the
  // same ground profile the soldiers walk on.
  const soil = ctx.createLinearGradient(0, TOP - 10, 0, H);
  soil.addColorStop(0, P.soil[0]);
  soil.addColorStop(0.35, P.soil[1]);
  soil.addColorStop(1, P.soil[2]);
  ctx.fillStyle = soil;
  ctx.beginPath();
  ctx.moveTo(-EXT, H);
  for (let x = -EXT; x <= W + EXT; x += 6) ctx.lineTo(x, groundAt(x));
  ctx.lineTo(W + EXT, H);
  ctx.closePath();
  ctx.fill();
  // Light on the hill: the sun sets behind and to the right, so the right
  // slope catches a warm glow and the left falls into shade, blending softly
  // across the hilltop.
  const light = ctx.createLinearGradient(PIVOT.x - 430, 0, PIVOT.x + 430, 0);
  light.addColorStop(0, "rgba(10,10,20,0)");
  light.addColorStop(0.2, P.shade);
  light.addColorStop(0.5, "rgba(10,10,20,0)");
  light.addColorStop(0.8, P.glow);
  light.addColorStop(1, "rgba(240,170,100,0)");
  ctx.fillStyle = light;
  ctx.beginPath();
  ctx.moveTo(PIVOT.x - 430, H);
  for (let x = PIVOT.x - 430; x <= PIVOT.x + 430; x += 6) ctx.lineTo(x, groundAt(x) + 1);
  ctx.lineTo(PIVOT.x + 430, H);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = P.edge;
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let x = -EXT; x <= W + EXT; x += 6) ctx[x > -EXT ? "lineTo" : "moveTo"](x, groundAt(x) + 1);
  ctx.stroke();
  for (let i = 0; i < 300 + 260; i++) {
    const x = i < 300 ? hash(i * 2.9 + 1) * W : -EXT + hash(i * 2.9 + 1) * (W + 2 * EXT),
      y = groundAt(x) + 2,
      h = 3 + hash(i * 1.9) * 7;
    ctx.strokeStyle = hash(i * 4.1) < 0.5 ? P.grass[0] : P.grass[1];
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (hash(i) - 0.5) * 4, y - h);
    ctx.stroke();
  }
  // A few rocks breaking through the slopes.
  for (let i = 0; i < 9; i++) {
    const side = i % 2 ? 1 : -1,
      x = PIVOT.x + side * (170 + hash(i * 7.7) * 220),
      y = groundAt(x) + 3,
      r = 3 + hash(i * 3.1) * 4;
    ctx.fillStyle = P.rock;
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.5, r, 0, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = P.rockLight;
    ctx.beginPath();
    ctx.ellipse(x + r * 0.4, y - r * 0.5, r * 0.7, r * 0.35, 0, 0, TAU);
    ctx.fill();
  }
}

// The land in dusk colors, with the daylight version laid over it as the
// sun climbs. Both are painted once and cached.
let dayLand = null;
function drawBackdrop(ctx, g) {
  const warm = drawSky(ctx, g);
  const paint = (palette) => {
    const c = layer(W + 2 * EXT, H);
    if (!c) return false;
    const x = c.getContext("2d");
    x.translate(EXT, 0);
    paintBackdrop(x, palette);
    return c;
  };
  if (backdrop === null) {
    backdrop = paint(LAND.dusk);
    dayLand = paint(LAND.day);
  }
  if (!backdrop || !dayLand) {
    paintBackdrop(ctx, warm > 0.5 ? LAND.day : LAND.dusk);
    return;
  }
  const sw = W + 2 * EXT;
  if (warm < 1) ctx.drawImage(backdrop, -EXT, 0, sw, H);
  if (warm > 0) {
    ctx.save();
    ctx.globalAlpha = warm;
    ctx.drawImage(dayLand, -EXT, 0, sw, H);
    ctx.restore();
  }
}

// One burlap sandbag: shaded, slightly sagging, with a seam and a tied ear.
function bag(ctx, x, y, w, h, seed) {
  const tone = 0.9 + hash(seed) * 0.18,
    c = (r, g, b) => `rgb(${Math.round(r * tone)},${Math.round(g * tone)},${Math.round(b * tone)})`,
    grad = ctx.createLinearGradient(0, y, 0, y + h);
  grad.addColorStop(0, c(176, 158, 116));
  grad.addColorStop(0.45, c(148, 131, 94));
  grad.addColorStop(1, c(96, 83, 58));
  ctx.fillStyle = grad;
  const sag = 1 + hash(seed * 1.7) * 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 3, y + 1);
  ctx.quadraticCurveTo(x + w / 2, y - sag, x + w - 3, y + 1);
  ctx.quadraticCurveTo(x + w + 1, y + h / 2, x + w - 2, y + h);
  ctx.quadraticCurveTo(x + w / 2, y + h + 1.5, x + 2, y + h);
  ctx.quadraticCurveTo(x - 1, y + h / 2, x + 3, y + 1);
  ctx.fill();
  ctx.strokeStyle = "rgba(60,50,34,0.85)";
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.strokeStyle = "rgba(70,58,40,0.55)";
  ctx.setLineDash([1.5, 1.5]);
  ctx.beginPath();
  ctx.moveTo(x + 3, y + h * 0.55);
  ctx.quadraticCurveTo(x + w / 2, y + h * 0.65, x + w - 3, y + h * 0.55);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = c(120, 105, 74);
  ctx.beginPath();
  ctx.ellipse(hash(seed * 3.1) < 0.5 ? x + 1.5 : x + w - 1.5, y + h * 0.4, 1.6, 2.4, 0, 0, TAU);
  ctx.fill();
}

// Staggered courses of bags, each course stepped in toward the bunker.
function sandbags(ctx, from, to, rows, base = TOP) {
  const dir = Math.sign(to - from);
  for (let r = 0; r < rows; r++) {
    const y = base - 11 - r * 10,
      start = from + dir * r * 9,
      offset = r % 2 ? 11 : 0;
    for (let i = -1; ; i++) {
      const near = start + dir * (offset + i * 22),
        far = near + dir * 22;
      if (dir * (near - to) >= 0) break;
      const a = Math.min(near, far),
        b = Math.max(near, far),
        x0 = dir > 0 ? Math.max(a, from) : a,
        x1 = dir > 0 ? b : Math.min(b, from);
      if (x1 - x0 < 8) continue;
      bag(ctx, x0, y, x1 - x0 - 0.5, 11, r * 31 + i * 7 + from);
    }
  }
}

function berm(ctx) {
  const soil = ctx.createLinearGradient(0, TOP - 26, 0, TOP + 4);
  soil.addColorStop(0, "#4a4a30");
  soil.addColorStop(0.5, "#33331f");
  soil.addColorStop(1, "#23281c");
  ctx.fillStyle = soil;
  ctx.beginPath();
  ctx.moveTo(410, TOP + 2);
  ctx.bezierCurveTo(445, TOP - 2, 470, TOP - 22, 520, TOP - 26);
  ctx.lineTo(680, TOP - 26);
  ctx.bezierCurveTo(730, TOP - 22, 755, TOP - 2, 790, TOP + 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "rgba(230,170,110,0.25)";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(680, TOP - 26);
  ctx.bezierCurveTo(730, TOP - 22, 755, TOP - 2, 790, TOP + 2);
  ctx.stroke();
  for (let i = 0; i < 46; i++) {
    const x = 418 + hash(i * 3.3 + 7) * 364,
      top = x < 520 ? TOP + 2 - ((x - 410) / 110) * 28 : x > 680 ? TOP + 2 - ((790 - x) / 110) * 28 : TOP - 26,
      h = 3 + hash(i * 1.7) * 6;
    ctx.strokeStyle = hash(i * 5.9) < 0.5 ? "#55603a" : "#3e4a2b";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, top + 2);
    ctx.lineTo(x + (hash(i * 2.2) - 0.5) * 5, top + 2 - h);
    ctx.stroke();
  }
}

function casemate(ctx, damage, time) {
  const L = WALL.left,
    R = WALL.right,
    top = ROOF;
  // Contact shadow where the concrete meets the earth.
  ctx.fillStyle = "rgba(10,10,8,0.45)";
  ctx.beginPath();
  ctx.ellipse(PIVOT.x, TOP - 1, 74, 6, 0, 0, TAU);
  ctx.fill();
  // The face: sunlit on the right (the sun sets behind it), shaded left.
  const face = ctx.createLinearGradient(L, 0, R, 0);
  face.addColorStop(0, "#5d5e58");
  face.addColorStop(0.55, "#7f7f76");
  face.addColorStop(1, "#9a9284");
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.moveTo(L, TOP);
  ctx.lineTo(L + 11, top + 4);
  ctx.lineTo(R - 11, top + 4);
  ctx.lineTo(R, TOP);
  ctx.closePath();
  ctx.fill();
  ctx.save();
  ctx.clip();
  // Board-form lines, aggregate speckle and rain streaks below the lip.
  ctx.strokeStyle = "rgba(40,40,36,0.22)";
  ctx.lineWidth = 1;
  for (let y = top + 12; y < TOP; y += 9) {
    ctx.beginPath();
    ctx.moveTo(L, y);
    ctx.lineTo(R, y + 0.5);
    ctx.stroke();
  }
  for (let i = 0; i < 140; i++) {
    ctx.fillStyle = hash(i * 1.3) < 0.5 ? "rgba(40,38,34,0.35)" : "rgba(200,195,180,0.25)";
    ctx.fillRect(L + hash(i * 2.7) * (R - L), top + hash(i * 4.9) * (TOP - top), 1, 1);
  }
  for (let i = 0; i < 9; i++) {
    const x = L + 14 + hash(i * 6.1) * (R - L - 28),
      len = 14 + hash(i * 3.7) * 34,
      streak = ctx.createLinearGradient(0, top + 6, 0, top + 6 + len);
    streak.addColorStop(0, "rgba(38,36,30,0.45)");
    streak.addColorStop(1, "rgba(38,36,30,0)");
    ctx.fillStyle = streak;
    ctx.fillRect(x, top + 6, 2 + hash(i) * 3, len);
  }
  // Footing: darker, damp concrete with moss at the base.
  const foot = ctx.createLinearGradient(0, TOP - 14, 0, TOP);
  foot.addColorStop(0, "rgba(30,34,24,0)");
  foot.addColorStop(1, "rgba(30,38,22,0.75)");
  ctx.fillStyle = foot;
  ctx.fillRect(L, TOP - 14, R - L, 14);
  // Battle damage grows as armor is lost: scorches and cracks.
  const scorches = [
    [575, 676, 22],
    [628, 694, 18],
    [600, 665, 26],
    [560, 703, 16],
  ];
  for (let i = 0; i < Math.min(damage, scorches.length); i++) {
    const [x, y, r] = scorches[i],
      s = ctx.createRadialGradient(x, y, 2, x, y, r);
    s.addColorStop(0, "rgba(12,10,8,0.85)");
    s.addColorStop(0.6, "rgba(25,20,16,0.45)");
    s.addColorStop(1, "rgba(25,20,16,0)");
    ctx.fillStyle = s;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  }
  const cracks = [
    [[556, 656], [561, 667], [558, 676], [564, 690]],
    [[641, 662], [636, 671], [640, 683], [633, 697], [636, 712]],
    [[603, 690], [611, 697], [608, 707]],
  ];
  ctx.strokeStyle = "rgba(25,24,20,0.9)";
  ctx.lineWidth = 1;
  for (let i = 0; i < Math.min(damage + 1, cracks.length); i++) {
    if (i === 0 && damage === 0) continue;
    ctx.beginPath();
    cracks[i].forEach(([x, y], j) => (j ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
  }
  ctx.restore();
  // Firing slit: recessed dark opening under a shadowing brow, with a sill.
  ctx.fillStyle = "#121410";
  ctx.beginPath();
  ctx.roundRect(PIVOT.x - 32, top + 18, 64, 9, 1.5);
  ctx.fill();
  ctx.fillStyle = "rgba(255,220,160,0.08)";
  ctx.fillRect(PIVOT.x - 30, top + 24, 60, 2);
  ctx.fillStyle = "#a8a092";
  ctx.fillRect(PIVOT.x - 35, top + 27, 70, 2.5);
  ctx.fillStyle = "#4a4a44";
  ctx.fillRect(PIVOT.x - 35, top + 15, 70, 3);
  // Steel door to the magazine, riveted, slightly ajar.
  const dx = R - 33;
  ctx.fillStyle = "#3c4234";
  ctx.fillRect(dx, top + 38, 15, TOP - top - 42);
  ctx.fillStyle = "#14160f";
  ctx.fillRect(dx - 2, top + 38, 2.5, TOP - top - 42);
  ctx.fillStyle = "#717a5e";
  for (const ry of [top + 42, TOP - 10]) for (const rx of [dx + 3, dx + 12]) ctx.fillRect(rx, ry, 1.2, 1.2);
  ctx.fillRect(dx + 2, top + 52, 4, 1.6);
  // Stencilled number.
  ctx.fillStyle = "rgba(225,215,190,0.55)";
  ctx.font = "700 8px 'DM Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillText("B-7", L + 22, top + 52);
  // Roof slab: a chamfered lip catching the sun.
  ctx.fillStyle = "#8a877c";
  ctx.beginPath();
  ctx.moveTo(L + 5, top + 6);
  ctx.lineTo(L + 9, top - 2);
  ctx.lineTo(R - 9, top - 2);
  ctx.lineTo(R - 5, top + 6);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#c4b49a";
  ctx.fillRect(L + 9, top - 2, R - L - 18, 2);
  ctx.fillStyle = "rgba(20,20,18,0.35)";
  ctx.fillRect(L + 6, top + 6, R - L - 12, 2);
  // Smoke curls up from a badly damaged pit.
  if (damage >= 2)
    for (let i = 0; i < 4; i++) {
      const k = (time * 0.35 + i / 4) % 1;
      ctx.save();
      ctx.globalAlpha = 0.35 * (1 - k);
      ctx.fillStyle = "#2c2a28";
      ctx.beginPath();
      ctx.arc(PIVOT.x - 24 + Math.sin(k * 5 + i) * 6 + k * 18, top - 6 - k * 70, 5 + k * 14, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
}

// The roof: a ring of sandbags round the gun, a radio mast, ammo boxes and netting.
function roofFurniture(ctx, back) {
  const top = ROOF - 2;
  if (back) {
    // Whip antenna with a small base, bending in the wind.
    ctx.strokeStyle = "#2a2b26";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(WALL.left + 18, top);
    ctx.quadraticCurveTo(WALL.left + 16, top - 50, WALL.left + 22, top - 92);
    ctx.stroke();
    ctx.fillStyle = "#2f3329";
    ctx.fillRect(WALL.left + 14, top - 7, 9, 7);
    return;
  }
  for (const [x, w, s] of [
    [WALL.left + 10, 22, 1],
    [WALL.left + 30, 18, 2],
    [WALL.right - 50, 18, 3],
    [WALL.right - 32, 22, 4],
  ])
    bag(ctx, x, top - 9, w, 9, s * 13.1);
  for (const [x, y, s] of [
    [WALL.left + 18, top - 17, 5],
    [WALL.right - 41, top - 17, 6],
  ])
    bag(ctx, x, y, 20, 8.5, s * 17.3);
  // Ammunition boxes stacked on the right of the pit.
  for (const [x, y] of [
    [WALL.right - 30, top - 18],
    [WALL.right - 25, top - 26],
  ]) {
    ctx.fillStyle = "#4b5533";
    ctx.fillRect(x, y, 14, 8);
    ctx.fillStyle = "#2f3622";
    ctx.fillRect(x, y, 14, 1.5);
    ctx.fillStyle = "#c9b35b";
    ctx.fillRect(x + 2, y + 3.5, 5, 1.2);
  }
  // Camouflage netting draped over the left corner.
  ctx.fillStyle = "rgba(48,58,34,0.92)";
  ctx.beginPath();
  ctx.moveTo(WALL.left + 2, top + 4);
  for (let i = 0; i <= 8; i++) ctx.lineTo(WALL.left + 4 + i * 4.5, top + 4 + (i % 2 ? 8 : 3) + i * 1.4);
  ctx.lineTo(WALL.left + 40, top - 6);
  ctx.quadraticCurveTo(WALL.left + 24, top - 12, WALL.left + 8, top - 4);
  ctx.closePath();
  ctx.fill();
  for (let i = 0; i < 26; i++) {
    ctx.fillStyle = hash(i * 9.1) < 0.5 ? "#5c6b3c" : "#6b5a36";
    ctx.fillRect(WALL.left + 6 + hash(i * 2.3) * 32, top - 6 + hash(i * 4.4) * 16, 2, 1.5);
  }
}

// Twin cannon in a fixed armored housing. Only the breech and barrels move,
// pivoting on trunnions at the top of the housing, so nothing swings outside it.
function gunMount(ctx, g) {
  const gun = g.gun,
    // Each barrel recoils on its own; the breech moves with the larger kick.
    back = Math.max(gun.recoil[0], gun.recoil[1]) * 7,
    // Steel only starts to glow once the barrels are properly hot.
    heat = Math.max(0, Math.min(1, (gun.heat / 100 - 0.4) / 0.6)),
    hurt = gun.hurt > 0 && Math.floor(g.time * 20) % 2,
    X = PIVOT.x,
    Y = PIVOT.y;
  // Pedestal under the housing.
  ctx.fillStyle = "#2f322a";
  ctx.fillRect(X - 14, Y + 16, 28, ROOF - Y - 16);
  ctx.fillStyle = "#3a3e33";
  ctx.beginPath();
  ctx.ellipse(X, Y + 17, 27, 4, 0, 0, TAU);
  ctx.fill();
  // Moving parts: barrels, recoil cylinder, breech and side magazines.
  ctx.save();
  ctx.translate(X, Y);
  ctx.rotate(gun.angle);
  ctx.lineCap = "butt";
  for (const [i, off] of [[0, -BARREL_SPREAD], [1, BARREL_SPREAD]]) {
    const back = gun.recoil[i] * 7,
      steel = ctx.createLinearGradient(off - 2.5, 0, off + 2.5, 0);
    steel.addColorStop(0, `rgb(${40 + heat * 170},${42 + heat * 40},40)`);
    steel.addColorStop(0.5, `rgb(${92 + heat * 150},${94 + heat * 50},86)`);
    steel.addColorStop(1, `rgb(${46 + heat * 160},${48 + heat * 30},44)`);
    ctx.fillStyle = steel;
    ctx.fillRect(off - 2.2, -BARREL + back + 4, 4.4, BARREL - 14);
    const jacket = ctx.createLinearGradient(off - 3.5, 0, off + 3.5, 0);
    jacket.addColorStop(0, "#2d3029");
    jacket.addColorStop(0.5, "#5a5e50");
    jacket.addColorStop(1, "#30332b");
    ctx.fillStyle = jacket;
    ctx.fillRect(off - 3.4, -32 + back, 6.8, 24);
    ctx.fillStyle = "#1a1c17";
    for (let y = -30; y < -12; y += 4) ctx.fillRect(off - 2, y + back, 4, 1.6);
    ctx.fillStyle = "#24261f";
    ctx.fillRect(off - 3.4, -BARREL + back, 6.8, 6);
    ctx.fillStyle = "#0e0f0c";
    ctx.fillRect(off - 3.4, -BARREL + back + 2.4, 6.8, 1.2);
  }
  ctx.fillStyle = "#3f4338";
  ctx.fillRect(-1.6, -26 + back * 0.4, 3.2, 18);
  // Breech block, kept within the trunnion radius so it turns inside the housing.
  const breech = ctx.createLinearGradient(-11, 0, 11, 0);
  breech.addColorStop(0, "#33372d");
  breech.addColorStop(1, "#5c6350");
  ctx.fillStyle = breech;
  ctx.beginPath();
  ctx.roundRect(-11, -12 + back * 0.5, 22, 18, 3);
  ctx.fill();
  ctx.fillStyle = "#4c5638";
  ctx.fillRect(-10, -17 + back * 0.5, 7, 6);
  ctx.fillRect(3, -17 + back * 0.5, 7, 6);
  ctx.fillStyle = "#c9b35b";
  ctx.fillRect(-9, -15.5 + back * 0.5, 5, 1);
  ctx.fillRect(4, -15.5 + back * 0.5, 5, 1);
  // Muzzle flash at whichever barrel just fired.
  for (const [i, off] of [[0, -BARREL_SPREAD], [1, BARREL_SPREAD]]) {
    if (gun.flash[i] <= 0) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, gun.flash[i]);
    // Anchored to the recoiling muzzle so it always leaves that barrel's mouth.
    const y = -BARREL + gun.recoil[i] * 7 - 8,
      f = ctx.createRadialGradient(off, y, 1, off, y, 16);
    f.addColorStop(0, "#fff6c8");
    f.addColorStop(0.4, "#ffc15a");
    f.addColorStop(1, "rgba(255,120,40,0)");
    ctx.fillStyle = f;
    ctx.beginPath();
    ctx.ellipse(off, y, 8, 16, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
  // Fixed armored housing: sloped cheeks, a flat top the guns rise from,
  // drawn over the breech so its lower half is always hidden.
  const plate = ctx.createLinearGradient(X - 28, 0, X + 28, 0);
  plate.addColorStop(0, hurt ? "#8e3d2a" : "#353d2b");
  plate.addColorStop(0.55, hurt ? "#c9583c" : "#56613f");
  plate.addColorStop(1, hurt ? "#d8704f" : "#6f7b52");
  ctx.fillStyle = plate;
  ctx.beginPath();
  ctx.moveTo(X - 29, Y + 18);
  ctx.lineTo(X - 27, Y + 8);
  ctx.quadraticCurveTo(X - 24, Y + 1, X - 15, Y);
  ctx.lineTo(X + 15, Y);
  ctx.quadraticCurveTo(X + 24, Y + 1, X + 27, Y + 8);
  ctx.lineTo(X + 29, Y + 18);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#22261c";
  ctx.lineWidth = 1.2;
  ctx.stroke();
  // Sunlit edge, a weld seam and the gunner's sighting slot.
  ctx.strokeStyle = "rgba(230,200,150,0.4)";
  ctx.beginPath();
  ctx.moveTo(X + 15, Y);
  ctx.quadraticCurveTo(X + 24, Y + 1, X + 27, Y + 8);
  ctx.stroke();
  ctx.strokeStyle = "rgba(20,22,16,0.6)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(X - 26, Y + 11);
  ctx.lineTo(X + 26, Y + 11);
  ctx.stroke();
  ctx.fillStyle = "#121410";
  ctx.fillRect(X - 21, Y + 4, 8, 2.4);
  ctx.fillStyle = "#2a2e23";
  for (const dx of [-23, -11, 11, 23])
    for (const dy of [6, 15]) {
      ctx.beginPath();
      ctx.arc(X + dx, Y + dy, 0.9, 0, TAU);
      ctx.fill();
    }
  // Trunnion cap the guns pivot on.
  ctx.fillStyle = "#3c4232";
  ctx.beginPath();
  ctx.arc(X, Y + 1, 4.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#7a8463";
  ctx.beginPath();
  ctx.arc(X, Y + 1, 1.6, 0, TAU);
  ctx.fill();
}

function drawBattery(ctx, g) {
  const gun = g.gun,
    over = g.phase === "over",
    damage = over ? 4 : g.rules.armor - gun.armor;
  berm(ctx);
  // Sandbag shoulders on both sides of the casemate.
  sandbags(ctx, WALL.left + 2, WALL.left - 70, 3);
  sandbags(ctx, WALL.right - 2, WALL.right + 70, 3);
  casemate(ctx, damage, g.time);
  roofFurniture(ctx, true);
  if (over && g.cause) {
    // The mount lies wrecked on the roof, barrels askew.
    ctx.save();
    ctx.translate(PIVOT.x + 6, ROOF - 6);
    ctx.rotate(1.15);
    ctx.fillStyle = "#24261f";
    ctx.fillRect(-4, -BARREL * 0.8, 5, BARREL * 0.8);
    ctx.fillRect(4, -BARREL * 0.65, 5, BARREL * 0.65);
    ctx.restore();
    ctx.fillStyle = "#1e201b";
    ctx.beginPath();
    ctx.moveTo(PIVOT.x - 24, ROOF - 2);
    ctx.lineTo(PIVOT.x - 14, ROOF - 16);
    ctx.lineTo(PIVOT.x + 4, ROOF - 12);
    ctx.lineTo(PIVOT.x + 20, ROOF - 2);
    ctx.closePath();
    ctx.fill();
    roofFurniture(ctx, false);
    return;
  }
  gunMount(ctx, g);
  roofFurniture(ctx, false);
}

// Main rotor seen nearly edge-on: a faint spinning disc, two blurred blades
// sweeping across it, and the hub on its mast.
function rotor(ctx, x, y, span, time, speed = 38) {
  ctx.save();
  const disc = ctx.createLinearGradient(x - span, 0, x + span, 0);
  disc.addColorStop(0, "rgba(40,42,40,0)");
  disc.addColorStop(0.15, "rgba(40,42,40,0.16)");
  disc.addColorStop(0.5, "rgba(40,42,40,0.22)");
  disc.addColorStop(0.85, "rgba(40,42,40,0.16)");
  disc.addColorStop(1, "rgba(40,42,40,0)");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(x, y, span, 3.2, 0, 0, TAU);
  ctx.fill();
  ctx.lineCap = "round";
  for (let b = 0; b < 2; b++) {
    const a = time * speed + b * Math.PI,
      depth = Math.sin(a) * 2.4;
    // Motion blur: a few fading copies trailing behind each blade.
    for (let k = 3; k >= 0; k--) {
      const ta = Math.cos(a - k * 0.18) * span;
      ctx.strokeStyle = `rgba(28,29,27,${k ? 0.12 : 0.85})`;
      ctx.lineWidth = k ? 3 : 2.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ta, y + depth);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#2a2d27";
  ctx.beginPath();
  ctx.ellipse(x, y, 4.5, 2.2, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

// A twin-skid utility helicopter facing right, lit from the low sun behind.
function heli(ctx, time, flash) {
  const paint = flash ? ["#f4eed6", "#e3dbbd", "#c9c0a0"] : ["#6f7d4c", "#56633b", "#3a4428"],
    line = flash ? "#b9b091" : "#2e3620";
  ctx.save();
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  // Skids and struts.
  ctx.strokeStyle = "#23271d";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-14, 10);
  ctx.lineTo(-18, 19);
  ctx.moveTo(14, 10);
  ctx.lineTo(17, 19);
  ctx.stroke();
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-30, 19);
  ctx.lineTo(25, 19);
  ctx.quadraticCurveTo(32, 19, 33, 14);
  ctx.stroke();
  // Tail boom, tapering to the fin.
  const boom = ctx.createLinearGradient(0, -6, 0, 5);
  boom.addColorStop(0, paint[0]);
  boom.addColorStop(1, paint[2]);
  ctx.fillStyle = boom;
  ctx.beginPath();
  ctx.moveTo(-14, -11);
  ctx.quadraticCurveTo(-30, -8, -61, -6.5);
  ctx.lineTo(-62, -2.5);
  ctx.quadraticCurveTo(-36, 1, -18, 7);
  ctx.closePath();
  ctx.fill();
  // Tail skid.
  ctx.strokeStyle = "#23271d";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-60, -3);
  ctx.lineTo(-63, 3);
  ctx.stroke();
  // Horizontal stabilizer.
  ctx.fillStyle = paint[2];
  ctx.beginPath();
  ctx.moveTo(-40, -1);
  ctx.lineTo(-48, 1);
  ctx.lineTo(-36, 1.5);
  ctx.closePath();
  ctx.fill();
  // Vertical fin, swept back.
  ctx.fillStyle = paint[1];
  ctx.beginPath();
  ctx.moveTo(-54, -6);
  ctx.lineTo(-62, -21);
  ctx.lineTo(-67, -21);
  ctx.lineTo(-63, -2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();
  // Tail rotor: a spinning disc with one visible blade.
  ctx.fillStyle = "rgba(40,42,40,0.2)";
  ctx.beginPath();
  ctx.arc(-62, -14, 9, 0, TAU);
  ctx.fill();
  const ta = time * 55;
  ctx.strokeStyle = "rgba(28,29,27,0.8)";
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-62 - Math.cos(ta) * 9, -14 - Math.sin(ta) * 9);
  ctx.lineTo(-62 + Math.cos(ta) * 9, -14 + Math.sin(ta) * 9);
  ctx.stroke();
  // Engine cowling and exhaust above the cabin.
  ctx.fillStyle = paint[1];
  ctx.beginPath();
  ctx.moveTo(-20, -11);
  ctx.quadraticCurveTo(-17, -20, -4, -20.5);
  ctx.lineTo(9, -20.5);
  ctx.quadraticCurveTo(17, -19.5, 18, -13);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < 4; i++) {
    ctx.moveTo(2 + i * 2.6, -19);
    ctx.lineTo(2 + i * 2.6, -15.5);
  }
  ctx.stroke();
  ctx.fillStyle = "#24271f";
  ctx.beginPath();
  ctx.roundRect(-25, -18.5, 8, 4.5, 2);
  ctx.fill();
  ctx.fillStyle = "rgba(90,70,60,0.5)";
  ctx.fillRect(-26, -17.5, 2, 2.5);
  // Fuselage: rounded cabin with a shaded belly and a warm sunlit top edge.
  const body = ctx.createLinearGradient(0, -14, 0, 12);
  body.addColorStop(0, paint[0]);
  body.addColorStop(0.45, paint[1]);
  body.addColorStop(1, paint[2]);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-26, -9);
  ctx.quadraticCurveTo(-18, -14.5, -4, -14.5);
  ctx.lineTo(18, -13.5);
  ctx.quadraticCurveTo(36, -11, 40, 0);
  ctx.quadraticCurveTo(40, 9, 27, 11.5);
  ctx.lineTo(-10, 11.5);
  ctx.quadraticCurveTo(-22, 11, -30, 1);
  ctx.quadraticCurveTo(-30, -5, -26, -9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (!flash) {
    ctx.strokeStyle = "rgba(255,196,130,0.45)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-18, -12.5);
    ctx.quadraticCurveTo(-4, -14.5, 18, -12.5);
    ctx.stroke();
    ctx.strokeStyle = "rgba(220,230,180,0.12)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-26, -4);
    ctx.quadraticCurveTo(5, -6, 37, -3);
    ctx.stroke();
    ctx.fillStyle = "rgba(10,12,8,0.25)";
    ctx.beginPath();
    ctx.moveTo(-22, 8);
    ctx.quadraticCurveTo(5, 13, 30, 9.5);
    ctx.lineTo(27, 11.5);
    ctx.lineTo(-10, 11.5);
    ctx.closePath();
    ctx.fill();
  }
  // Cockpit glazing: windscreen and chin window, framed.
  const glass = ctx.createLinearGradient(20, -12, 36, 6);
  glass.addColorStop(0, flash ? "#ffffff" : "#c9dfe0");
  glass.addColorStop(0.5, flash ? "#e8f2f2" : "#6f8f98");
  glass.addColorStop(1, flash ? "#d0dede" : "#2e4650");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(17, -12);
  ctx.quadraticCurveTo(33, -10.5, 38.5, -1);
  ctx.lineTo(37.5, 5);
  ctx.lineTo(27, 5);
  ctx.lineTo(22, -1);
  ctx.lineTo(17, -2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(27, -10);
  ctx.lineTo(27, 5);
  ctx.moveTo(22, -1);
  ctx.lineTo(38.5, -1);
  ctx.stroke();
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  ctx.beginPath();
  ctx.moveTo(19, -10);
  ctx.lineTo(24, -10.5);
  ctx.lineTo(20, -4);
  ctx.closePath();
  ctx.fill();
  // The sliding door, pushed back along its rail.
  ctx.fillStyle = flash ? paint[1] : "#4d5934";
  ctx.beginPath();
  ctx.roundRect(-25, -9.5, 13, 17, 2);
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.fillStyle = flash ? "#d8dede" : "#4a636a";
  ctx.beginPath();
  ctx.roundRect(-22.5, -7.5, 8, 6, 1.5);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.25)";
  ctx.fillRect(-22, -7, 3, 2);
  // Open cargo door: dark cabin, a door rail, a seated figure.
  ctx.fillStyle = "#1b1f17";
  ctx.beginPath();
  ctx.roundRect(-10, -8, 20, 15, 2);
  ctx.fill();
  ctx.fillStyle = "#3e4a2c";
  ctx.fillRect(-3, -3, 5, 8);
  ctx.fillStyle = "#2c3420";
  ctx.beginPath();
  ctx.arc(-0.5, -4.5, 2.6, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-12, -10);
  ctx.lineTo(13, -10);
  ctx.stroke();
  // Panel lines, a window, stencil marking and step.
  ctx.beginPath();
  ctx.moveTo(14, -12);
  ctx.lineTo(14, 10);
  ctx.moveTo(-24, 3);
  ctx.lineTo(-60, -3);
  ctx.stroke();
  // Rivet lines.
  ctx.fillStyle = flash ? "#c9c0a0" : "rgba(30,36,22,0.7)";
  for (let i = 0; i < 6; i++) ctx.fillRect(-56 + i * 6.5, -4.3 + i * 0.25, 1, 1);
  for (let i = 0; i < 4; i++) ctx.fillRect(15.5, -9 + i * 5, 1, 1);
  ctx.fillStyle = flash ? "#e8dfc2" : "#c9b35b";
  ctx.fillRect(-46, -4, 7, 2.2);
  ctx.fillRect(16, 4, 4, 1.6);
  // Anti-collision beacon on the belly.
  if (!flash && Math.sin(time * 9) > 0.6) {
    ctx.fillStyle = "#ff5a3c";
    ctx.beginPath();
    ctx.arc(4, 11.5, 1.8, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,90,60,0.3)";
    ctx.beginPath();
    ctx.arc(4, 11.5, 3.6, 0, TAU);
    ctx.fill();
  }
  // Mast, then the rotor on top.
  ctx.fillStyle = "#2b2f26";
  ctx.fillRect(-1.5, -24, 3, 6);
  ctx.restore();
  rotor(ctx, 0, -24, 54, time);
}

// Propeller disc seen edge-on: a faint vertical ellipse with blurred blades.
function prop(ctx, x, y, r, time) {
  ctx.save();
  const disc = ctx.createLinearGradient(0, y - r, 0, y + r);
  disc.addColorStop(0, "rgba(40,42,40,0)");
  disc.addColorStop(0.2, "rgba(40,42,40,0.2)");
  disc.addColorStop(0.8, "rgba(40,42,40,0.2)");
  disc.addColorStop(1, "rgba(40,42,40,0)");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.ellipse(x, y, 2.6, r, 0, 0, TAU);
  ctx.fill();
  ctx.lineCap = "round";
  for (let b = 0; b < 4; b++) {
    const a = time * 47 + (b * Math.PI) / 2;
    for (let k = 2; k >= 0; k--) {
      ctx.strokeStyle = `rgba(28,29,27,${k ? 0.12 : 0.7})`;
      ctx.lineWidth = k ? 2.6 : 1.8;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.sin(a - k * 0.25) * 1.6, y + Math.cos(a - k * 0.25) * r);
      ctx.stroke();
    }
  }
  ctx.fillStyle = "#2b2e28";
  ctx.beginPath();
  ctx.ellipse(x + 1.5, y, 3, 2.4, 0, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function nacelle(ctx, x, y, paint, line, far) {
  const g = ctx.createLinearGradient(0, y - 5, 0, y + 5);
  g.addColorStop(0, far ? paint[1] : paint[0]);
  g.addColorStop(1, paint[2]);
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.moveTo(x - 16, y - 4);
  ctx.lineTo(x + 8, y - 5);
  ctx.quadraticCurveTo(x + 15, y - 4.5, x + 16, y);
  ctx.quadraticCurveTo(x + 15, y + 4.5, x + 8, y + 5);
  ctx.lineTo(x - 12, y + 4);
  ctx.quadraticCurveTo(x - 18, y + 2, x - 16, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  // Intake lip and exhaust stack.
  ctx.fillStyle = "#1c1e19";
  ctx.fillRect(x + 6, y + 3, 5, 2);
  ctx.fillStyle = "#2a2825";
  ctx.fillRect(x - 10, y + 2.5, 5, 2);
  ctx.strokeStyle = line;
  ctx.beginPath();
  ctx.moveTo(x - 2, y - 4.8);
  ctx.lineTo(x - 2, y + 4.6);
  ctx.stroke();
}

// A twin-turboprop paratroop transport facing right: high wing, upswept tail
// with a rear ramp, gear sponson and an open jump door.
// The same airframe serves your side as the supply plane: pale gray with
// yellow identification bands and a closed cargo door.
function plane(ctx, time, flash, friendly = false) {
  const paint = flash ? ["#f4eed6", "#e3dbbd", "#c9c0a0"] : friendly ? ["#cfd2cb", "#a9ada5", "#767b74"] : ["#7c8670", "#5f6956", "#3f473a"],
    line = flash ? "#b9b091" : friendly ? "#545951" : "#30362b";
  ctx.save();
  ctx.lineJoin = "round";
  // Far engine, mostly hidden behind the fuselage.
  nacelle(ctx, 9, -15, ["#4a5244", "#454d40", "#2f352b"], line, true);
  prop(ctx, 26, -15, 12, time + 0.3);
  // Horizontal stabilizer on the far side.
  ctx.fillStyle = paint[2];
  ctx.beginPath();
  ctx.moveTo(-50, -7);
  ctx.lineTo(-66, -9);
  ctx.lineTo(-64, -6);
  ctx.closePath();
  ctx.fill();
  // Fin with a dorsal fillet.
  const fin = ctx.createLinearGradient(-64, 0, -36, 0);
  fin.addColorStop(0, paint[2]);
  fin.addColorStop(1, paint[1]);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-30, -9);
  ctx.quadraticCurveTo(-44, -11, -52, -26);
  ctx.lineTo(-62, -27);
  ctx.lineTo(-63, -6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-57, -26.5);
  ctx.lineTo(-59, -7);
  ctx.stroke();
  // Fuselage: rounded nose, flat belly, tail sweeping up to the cone.
  const body = ctx.createLinearGradient(0, -11, 0, 11);
  body.addColorStop(0, paint[0]);
  body.addColorStop(0.5, paint[1]);
  body.addColorStop(1, paint[2]);
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-63, -7);
  ctx.quadraticCurveTo(-40, -10, -20, -10);
  ctx.lineTo(42, -9.5);
  ctx.quadraticCurveTo(56, -8, 61, -1);
  ctx.quadraticCurveTo(62, 7, 52, 9);
  ctx.lineTo(-22, 9.5);
  ctx.quadraticCurveTo(-42, 8, -63, -3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (!flash) {
    ctx.strokeStyle = "rgba(255,196,130,0.4)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-50, -8.6);
    ctx.quadraticCurveTo(-20, -10.6, 42, -9.8);
    ctx.stroke();
    ctx.fillStyle = "rgba(10,12,8,0.25)";
    ctx.beginPath();
    ctx.moveTo(-30, 6);
    ctx.lineTo(54, 6);
    ctx.quadraticCurveTo(60, 7, 52, 9);
    ctx.lineTo(-22, 9.5);
    ctx.closePath();
    ctx.fill();
  }
  // Rear loading ramp outline on the upswept belly.
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(-24, 9.2);
  ctx.lineTo(-30, 1);
  ctx.quadraticCurveTo(-44, 0, -56, -4);
  ctx.stroke();
  // Cabin windows, then the open jump door just ahead of the ramp.
  ctx.fillStyle = flash ? "#e8f2f2" : "#2f3f44";
  for (let i = 0; i < 7; i++) {
    ctx.beginPath();
    ctx.arc(-8 + i * 6.5, -3, 1.4, 0, TAU);
    ctx.fill();
  }
  ctx.fillStyle = friendly ? paint[1] : "#14170f";
  ctx.beginPath();
  ctx.roundRect(-21, -7, 7, 13, 1);
  ctx.fill();
  if (!friendly) {
    ctx.fillStyle = "rgba(255,190,110,0.12)";
    ctx.fillRect(-20, -6, 2, 11);
  }
  ctx.strokeStyle = line;
  ctx.strokeRect(-21.5, -7.5, 8, 14);
  // Cockpit glazing on the nose.
  const glass = ctx.createLinearGradient(46, -9, 60, -1);
  glass.addColorStop(0, flash ? "#ffffff" : "#c9dfe0");
  glass.addColorStop(1, flash ? "#d0dede" : "#3a5560");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(44, -9);
  ctx.quadraticCurveTo(54, -8, 58.5, -3);
  ctx.lineTo(46, -3);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(51, -8.4);
  ctx.lineTo(50, -3);
  ctx.moveTo(55.5, -6.4);
  ctx.lineTo(54.5, -3);
  ctx.stroke();
  // Main gear sponson with a hint of the wheel well.
  ctx.fillStyle = paint[2];
  ctx.beginPath();
  ctx.moveTo(-8, 9);
  ctx.quadraticCurveTo(-6, 13, 2, 13);
  ctx.lineTo(18, 13);
  ctx.quadraticCurveTo(25, 13, 26, 9);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(4, 9.5);
  ctx.lineTo(4, 13);
  ctx.moveTo(14, 9.5);
  ctx.lineTo(14, 13);
  ctx.stroke();
  // High wing seen end-on: a thick root fairing along the cabin roof.
  ctx.fillStyle = paint[1];
  ctx.beginPath();
  ctx.moveTo(-16, -9.5);
  ctx.quadraticCurveTo(-10, -17, 6, -17.5);
  ctx.lineTo(22, -17);
  ctx.quadraticCurveTo(30, -15, 32, -9.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.stroke();
  // Near engine and its propeller.
  nacelle(ctx, 13, -13, paint, line, false);
  prop(ctx, 30, -13, 13, time);
  // Panel lines, a stripe and the serial stencil.
  ctx.strokeStyle = "rgba(30,36,26,0.6)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(40, -9.5);
  ctx.lineTo(40, 9);
  ctx.moveTo(-28, -9.8);
  ctx.lineTo(-28, 6);
  ctx.stroke();
  ctx.fillStyle = flash ? "#e8dfc2" : "#c9b35b";
  if (friendly && !flash) {
    // Identification bands round the rear fuselage and across the fin.
    ctx.fillStyle = "#f0c419";
    ctx.beginPath();
    ctx.moveTo(-36, -9.8);
    ctx.lineTo(-30, -9.9);
    ctx.lineTo(-30, 1.5);
    ctx.lineTo(-36, -0.5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-54, -21);
    ctx.lineTo(-62.3, -21.5);
    ctx.lineTo(-62.5, -17);
    ctx.lineTo(-56, -16.5);
    ctx.closePath();
    ctx.fill();
  } else ctx.fillRect(-48, -6, 10, 2);
  ctx.fillStyle = "rgba(225,215,190,0.6)";
  ctx.font = "700 5px 'DM Sans', sans-serif";
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = friendly ? "rgba(40,44,40,0.7)" : "rgba(225,215,190,0.6)";
  // Keep the stencil readable when the airframe is drawn mirrored.
  const label = friendly ? "SUPPLY 7" : "4T-112",
    mirrored = (ctx.getTransform?.()?.a ?? 1) < 0;
  if (mirrored) {
    ctx.save();
    ctx.translate(-44 + ctx.measureText(label).width, 4);
    ctx.scale(-1, 1);
    ctx.fillText(label, 0, 0);
    ctx.restore();
  } else ctx.fillText(label, -44, 4);
  // Navigation light on the fin tip.
  if (!flash && Math.sin(time * 7) > 0.5) {
    ctx.fillStyle = "#ff5a3c";
    ctx.beginPath();
    ctx.arc(-62, -27, 1.5, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
}

// A twin-engine medium bomber facing right: glazed nose, mid wing with two
// engines, dorsal turret, twin fins and a tail gunner. The bomb bay opens on
// the run in; a damaged bomber trails smoke from a burning engine.
function bomber(ctx, time, flash, hurt, bay = false) {
  const paint = flash ? ["#f2ead2", "#e0d8bc", "#cfc6a6", "#ece4cc"] : ["#4c535b", "#3a4047", "#272c31", "#8f979c"],
    line = flash ? "#b9b091" : "#1d2125";
  ctx.save();
  ctx.lineJoin = "round";
  // Far engine and fin, in shadow behind the fuselage.
  nacelle(ctx, 10, -4, ["#3a3f45", "#33383e", "#22262a"], line, true);
  prop(ctx, 27, -4, 12, time + 0.4);
  ctx.fillStyle = "#2a2f34";
  ctx.beginPath();
  ctx.moveTo(-50, -6);
  ctx.lineTo(-53, -22);
  ctx.quadraticCurveTo(-56, -26, -60, -23);
  ctx.lineTo(-61, -5);
  ctx.closePath();
  ctx.fill();
  // Horizontal tailplane.
  ctx.fillStyle = paint[2];
  ctx.beginPath();
  ctx.moveTo(-44, -4);
  ctx.lineTo(-64, -6);
  ctx.lineTo(-64, -2.5);
  ctx.lineTo(-46, -1.5);
  ctx.closePath();
  ctx.fill();
  // Fuselage: dark upper surfaces over a pale belly.
  const body = ctx.createLinearGradient(0, -9, 0, 9);
  body.addColorStop(0, paint[0]);
  body.addColorStop(0.5, paint[1]);
  body.addColorStop(0.62, paint[2]);
  body.addColorStop(0.64, paint[3]);
  body.addColorStop(1, flash ? paint[3] : "#6d7479");
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-66, -3);
  ctx.quadraticCurveTo(-50, -7, -30, -8);
  ctx.lineTo(40, -8.5);
  ctx.quadraticCurveTo(56, -8, 63, -1);
  ctx.quadraticCurveTo(63, 6, 52, 8);
  ctx.lineTo(-30, 8);
  ctx.quadraticCurveTo(-52, 5, -66, 1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 1;
  ctx.stroke();
  if (!flash) {
    ctx.strokeStyle = "rgba(255,190,130,0.35)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-52, -6.4);
    ctx.quadraticCurveTo(-20, -8.8, 40, -8.6);
    ctx.stroke();
  }
  // Glazed nose with framed panes.
  const glass = ctx.createLinearGradient(52, -8, 64, 6);
  glass.addColorStop(0, flash ? "#ffffff" : "#c9dfe0");
  glass.addColorStop(1, flash ? "#d0dede" : "#34505b");
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(52, -8.2);
  ctx.quadraticCurveTo(60, -7, 63, -1);
  ctx.quadraticCurveTo(63, 6, 56, 7.5);
  ctx.lineTo(52, 7.6);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.moveTo(56.5, -7.6);
  ctx.lineTo(56.5, 7.4);
  ctx.moveTo(52, 0);
  ctx.lineTo(63, 0);
  ctx.moveTo(52, -4.5);
  ctx.lineTo(61.5, -4.5);
  ctx.stroke();
  // Cockpit canopy.
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(34, -8.5);
  ctx.quadraticCurveTo(38, -14, 46, -13);
  ctx.quadraticCurveTo(50, -11, 51, -8.3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(42, -13.5);
  ctx.lineTo(42, -8.5);
  ctx.stroke();
  // Dorsal turret with twin guns covering the tail.
  ctx.fillStyle = flash ? "#ffffff" : "#7d98a2";
  ctx.beginPath();
  ctx.arc(4, -8.5, 4.6, Math.PI, 0);
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.stroke();
  ctx.strokeStyle = "#16191c";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(1, -11);
  ctx.lineTo(-10, -14);
  ctx.moveTo(1, -9.6);
  ctx.lineTo(-10, -12.4);
  ctx.stroke();
  // Tail gunner's glazing.
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(-60, -4.5);
  ctx.lineTo(-67, -2.5);
  ctx.lineTo(-67, 1.5);
  ctx.lineTo(-60, 2.5);
  ctx.closePath();
  ctx.fill();
  // Bomb bay: closed doors, or open with the bomb showing on the run in.
  if (bay) {
    ctx.fillStyle = "#101214";
    ctx.fillRect(-14, 6, 30, 4);
    ctx.fillStyle = "#26292a";
    ctx.beginPath();
    ctx.ellipse(1, 8, 9, 2.6, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#c9a04a";
    ctx.fillRect(-3, 6.5, 1.6, 3);
    ctx.strokeStyle = paint[2];
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-14, 8);
    ctx.lineTo(-16, 13);
    ctx.moveTo(16, 8);
    ctx.lineTo(18, 13);
    ctx.stroke();
  } else {
    ctx.strokeStyle = "rgba(20,24,28,0.6)";
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(-14, 7.8);
    ctx.lineTo(16, 7.8);
    ctx.moveTo(1, 5);
    ctx.lineTo(1, 8);
    ctx.stroke();
  }
  // Mid wing root and the near engine.
  ctx.fillStyle = paint[1];
  ctx.beginPath();
  ctx.moveTo(-8, 2);
  ctx.quadraticCurveTo(0, -2, 14, -2);
  ctx.lineTo(24, -1);
  ctx.quadraticCurveTo(28, 1, 26, 4);
  ctx.lineTo(-6, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.stroke();
  nacelle(ctx, 15, 1, [paint[0], paint[1], paint[2]], line, false);
  prop(ctx, 32, 1, 13, time);
  // Near fin, rounded, with a red identification band.
  const fin = ctx.createLinearGradient(-62, 0, -46, 0);
  fin.addColorStop(0, paint[2]);
  fin.addColorStop(1, paint[0]);
  ctx.fillStyle = fin;
  ctx.beginPath();
  ctx.moveTo(-46, -3);
  ctx.lineTo(-49, -21);
  ctx.quadraticCurveTo(-52, -27, -57, -24);
  ctx.lineTo(-59, -2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = line;
  ctx.stroke();
  if (!flash) {
    ctx.fillStyle = "#a8392c";
    ctx.beginPath();
    ctx.moveTo(-49.6, -18);
    ctx.lineTo(-57.4, -19);
    ctx.lineTo(-57.7, -15.5);
    ctx.lineTo(-49, -14.5);
    ctx.closePath();
    ctx.fill();
  }
  // Panel lines, exhaust staining and a serial.
  ctx.strokeStyle = "rgba(15,18,22,0.6)";
  ctx.lineWidth = 0.7;
  ctx.beginPath();
  ctx.moveTo(30, -8.5);
  ctx.lineTo(30, 8);
  ctx.moveTo(-24, -8);
  ctx.lineTo(-24, 7.8);
  ctx.moveTo(-44, -5.5);
  ctx.lineTo(-44, 4.5);
  ctx.stroke();
  ctx.fillStyle = "rgba(20,18,16,0.35)";
  ctx.beginPath();
  ctx.moveTo(4, 3);
  ctx.quadraticCurveTo(-8, 3.5, -18, 2.5);
  ctx.lineTo(-18, 4);
  ctx.quadraticCurveTo(-8, 5, 4, 5);
  ctx.closePath();
  ctx.fill();
  ctx.font = "700 5px 'DM Sans', sans-serif";
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "rgba(225,215,190,0.55)";
  const label = "7K-405",
    mirrored = (ctx.getTransform?.()?.a ?? 1) < 0;
  if (mirrored) {
    ctx.save();
    ctx.translate(-40 + ctx.measureText(label).width, 0);
    ctx.scale(-1, 1);
    ctx.textAlign = "left";
    ctx.fillText(label, 0, 0);
    ctx.restore();
  } else {
    ctx.textAlign = "left";
    ctx.fillText(label, -40, 0);
  }
  // One hit: the near engine burns and trails smoke.
  if (hurt) {
    // Smoke streams back from the engine, thickening and drifting up.
    for (let i = 0; i < 10; i++) {
      const k = (time * 1.4 + i / 10) % 1;
      ctx.save();
      ctx.globalAlpha = 0.75 * (1 - k);
      ctx.fillStyle = k < 0.15 ? "#4a3a30" : "#262423";
      ctx.beginPath();
      ctx.arc(2 - k * 70, -1 - k * 12 + Math.sin(k * 9 + i) * 2, 3 + k * 10, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    // Flames licking back over the nacelle.
    const flicker = Math.sin(time * 31),
      flame = ctx.createRadialGradient(6, 1, 0.5, 2, 0, 10);
    flame.addColorStop(0, "rgba(255,246,190,1)");
    flame.addColorStop(0.35, "rgba(255,170,60,0.95)");
    flame.addColorStop(1, "rgba(200,60,20,0)");
    ctx.fillStyle = flame;
    ctx.beginPath();
    ctx.moveTo(10, -2.5);
    ctx.quadraticCurveTo(-2, -6 - flicker * 2, -10 - flicker * 3, 0);
    ctx.quadraticCurveTo(-2, 5 + flicker, 10, 4);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawAircraft(ctx, g, a) {
  ctx.save();
  ctx.translate(a.x, a.y);
  if (a.vx < 0) ctx.scale(-1, 1);
  const k = SPRITE_SCALE[a.kind] ?? 1;
  ctx.scale(k, k);
  const flash = a.hit > 0.07;
  if (a.kind === "heli") heli(ctx, g.time + a.id, flash);
  else if (a.kind === "plane" || a.kind === "supply") plane(ctx, g.time + a.id, flash, a.kind === "supply");
  else bomber(ctx, g.time + a.id, flash, a.hp < 2, a.bombAt !== null && Math.abs(a.x - a.bombAt) < 170);
  ctx.restore();
}

// A fire: several tapering tongues of flame from a base point, pointing along
// `angle`, flickering in length and licking side to side. A white-hot root
// shades through yellow and orange to a smoky red tip.
function flame(ctx, x, y, angle, length, width, time, seed = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 4; i++) {
    const phase = time * (13 + i * 3.7) + seed * 0.37 + i * 1.9,
      len = length * (0.55 + 0.18 * i) * (0.82 + 0.18 * Math.sin(phase)),
      half = width * (0.5 - i * 0.07),
      lick = Math.sin(phase * 0.7 + i) * width * 0.35,
      off = (i - 1.5) * width * 0.18,
      grad = ctx.createLinearGradient(0, 0, len, 0);
    grad.addColorStop(0, "rgba(255,250,215,0.95)");
    grad.addColorStop(0.25, "rgba(255,206,90,0.9)");
    grad.addColorStop(0.6, "rgba(245,120,35,0.65)");
    grad.addColorStop(1, "rgba(150,40,20,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, off - half);
    ctx.quadraticCurveTo(len * 0.45, off - half * 1.1 + lick * 0.5, len, off + lick);
    ctx.quadraticCurveTo(len * 0.45, off + half * 1.1 + lick * 0.5, 0, off + half);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWreck(ctx, g, w) {
  ctx.save();
  ctx.translate(w.x, w.y);
  ctx.rotate(w.rot);
  if (w.dir < 0) ctx.scale(-1, 1);
  const k = SPRITE_SCALE[w.kind] ?? 1;
  ctx.scale(k, k);
  ctx.filter = w.airframe ? "brightness(0.62)" : "brightness(0.45)";
  if (w.kind === "heli") heli(ctx, 0, false);
  else if (w.kind === "plane" || w.kind === "supply") plane(ctx, g.time * 0.3, false, w.kind === "supply");
  else bomber(ctx, 0, false, false);
  ctx.filter = "none";
  if (w.airframe) {
    // The hit engine burns, flames streaming back over the wing.
    // Engine position: on the high wing for the transport, the mid wing for the bomber.
    const [ex, ey] = w.kind === "bomber" ? [12, 14] : [22, 0],
      f = Math.sin(g.time * 37),
      len = 22 + f * 5;
    ctx.save();
    ctx.translate(ex - 22, ey);
    const fire = ctx.createLinearGradient(20, 0, 20 - len, 0);
    fire.addColorStop(0, "rgba(255,248,200,1)");
    fire.addColorStop(0.35, "rgba(255,170,60,0.95)");
    fire.addColorStop(1, "rgba(190,50,20,0)");
    ctx.fillStyle = fire;
    ctx.beginPath();
    ctx.moveTo(22, -17);
    ctx.quadraticCurveTo(10, -22 - f * 2, 20 - len, -14 + f);
    ctx.quadraticCurveTo(8, -6, 22, -9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    if (w.broken) {
      ctx.fillStyle = `rgba(255,${150 + 60 * Math.sin(g.time * 41)},60,0.9)`;
      ctx.beginPath();
      ctx.arc(-28, -2, 6 + Math.sin(g.time * 29) * 1.5, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();
  if (!w.airframe) {
    // A falling helicopter burns at the engine deck. The flames are drawn in
    // world space so they stream away from its motion and rise, instead of
    // spinning with the wreck.
    const c = Math.cos(w.rot),
      sn = Math.sin(w.rot),
      lx = -6 * k * (w.dir < 0 ? -1 : 1),
      ly = -6 * k,
      ex = w.x + c * lx - sn * ly,
      ey = w.y + sn * lx + c * ly,
      speed = Math.hypot(w.vx, w.vy) || 1,
      dx = -w.vx / speed,
      dy = -w.vy / speed - 0.7;
    flame(ctx, ex, ey, Math.atan2(dy, dx), 30 * k, 11 * k, g.time, w.x);
  }
}

function canopy(ctx, torn, time) {
  const gores = 6,
    r = 19;
  for (let i = 0; i < gores; i++) {
    if (torn && (i === 2 || i === 3)) continue;
    const a0 = Math.PI + (i / gores) * Math.PI,
      a1 = Math.PI + ((i + 1) / gores) * Math.PI;
    ctx.fillStyle = i % 2 ? "#e9dcc0" : "#d4743d";
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, r, a0, a1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.fillStyle = "rgba(60,30,20,0.25)";
  ctx.beginPath();
  ctx.ellipse(0, 0, r, 4, 0, 0, Math.PI);
  ctx.fill();
  if (torn) {
    ctx.strokeStyle = "#e9dcc0";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.lineTo(4 + Math.sin(time * 30) * 6, -24);
    ctx.stroke();
  }
}

// Soldiers are drawn from a small skeleton: hips, knees, shoulders and elbows,
// posed per state, with tapered limbs, boots, webbing, pack and helmet.
// Angles: 0 points straight down, π straight up, positive leans forward (+x).
const KIT = {
  near: "#56633b",
  far: "#3b4628",
  torso: "#4f5c35",
  skin: "#c8976f",
  skinShade: "#9c6f4f",
  helmet: "#38412a",
  helmetLit: "#5d6a44",
  boot: "#1d1b17",
  web: "#2a2f1e",
  pack: "#4b4731",
  reserve: "#5f6b41",
  steel: "#1e1f1c",
  wood: "#5c3f26",
};

function along(x, y, a, l) {
  return [x + Math.sin(a) * l, y + Math.cos(a) * l];
}

function stroke(ctx, x0, y0, x1, y1, width, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

function leg(ctx, hx, hy, thigh, shin, color) {
  const [kx, ky] = along(hx, hy, thigh, 5.6),
    [fx, fy] = along(kx, ky, shin, 5.4);
  stroke(ctx, hx, hy, kx, ky, 3.4, color);
  stroke(ctx, kx, ky, fx, fy, 2.7, color);
  // Boot: a short wedge pointing forward from the ankle.
  const toe = shin + Math.PI / 2;
  ctx.fillStyle = KIT.boot;
  ctx.beginPath();
  ctx.ellipse(fx + Math.sin(toe) * 1.2, fy + Math.cos(toe) * 1.2 - 0.2, 2.3, 1.3, -(toe - Math.PI / 2) + Math.PI / 2 - Math.PI / 2, 0, TAU);
  ctx.fill();
}

function arm(ctx, sx, sy, upper, fore, color) {
  const [ex, ey] = along(sx, sy, upper, 4.4),
    [hx, hy] = along(ex, ey, fore, 4.1);
  stroke(ctx, sx, sy, ex, ey, 2.8, color);
  stroke(ctx, ex, ey, hx, hy, 2.3, color);
  ctx.fillStyle = KIT.skin;
  ctx.beginPath();
  ctx.arc(hx, hy, 1.15, 0, TAU);
  ctx.fill();
  return [hx, hy];
}

function rifle(ctx, x, y, angle, back = 5, front = 9) {
  const dx = Math.cos(angle),
    dy = Math.sin(angle);
  stroke(ctx, x - dx * back, y - dy * back, x - dx * (back - 3.5), y - dy * (back - 3.5), 2.2, KIT.wood);
  stroke(ctx, x - dx * (back - 3.5), y - dy * (back - 3.5), x + dx * front, y + dy * front, 1.3, KIT.steel);
  stroke(ctx, x + dx * 1, y + dy * 1, x + dx * 1 + dy * -1.8, y + dy * 1 - dx * -1.8, 1.1, KIT.steel);
}

function pose(kind, time) {
  if (kind === "hang")
    return {
      hip: [0, 0],
      lean: -0.04,
      legs: [
        [0.22, 0.06],
        [0.1, -0.08],
      ],
      arms: [
        [-2.95, -3.1],
        [2.8, 3.08],
      ],
      gear: "jump",
    };
  if (kind === "fall") {
    const f = Math.sin(time * 11);
    return {
      hip: [0, 0],
      lean: 0.12,
      legs: [
        [-0.35 + f * 0.2, -1.0],
        [0.55 - f * 0.25, -0.2],
      ],
      arms: [
        [-2.1 - f * 0.3, -2.6],
        [2.2 + f * 0.35, 2.7],
      ],
      gear: "jump",
    };
  }
  if (kind === "prone")
    // Lying flat behind the rifle, propped on the elbows, legs out behind.
    return {
      hip: [0, 8.6],
      lean: 1.47,
      legs: [
        [-1.52, -1.6],
        [-1.38, -1.72],
      ],
      arms: [
        [0.5, 1.5],
        [0.25, 1.52],
      ],
      gear: "aim",
    };
  if (kind === "cut") {
    // Kneeling at the wire, reaching forward with the cutters, working them.
    const snip = Math.sin(time * 9) * 0.18;
    return {
      hip: [0, 5.2],
      lean: 0.55,
      legs: [
        [0.25, -1.45],
        [1.5, 0.05],
      ],
      arms: [
        [1.35 + snip, 1.75 - snip],
        [1.2 - snip, 1.6 + snip],
      ],
      gear: "sling",
    };
  }
  if (kind === "throw") {
    // Up on one knee, then standing: the throwing arm cocked back with the
    // grenade (wind = 0..1), the other arm pointing at the bunker.
    const w = Math.min(1, time);
    return {
      hip: [0, 1.5 - 1.5 * w],
      lean: -0.12 * w,
      legs: [
        [-0.35, -0.2],
        [0.45, 0.2 - 0.5 * (1 - w)],
      ],
      arms: [
        [1.95, 1.75],
        [Math.PI + 0.35 + 0.45 * w, Math.PI + 0.1 + 0.6 * w],
      ],
      gear: "sling",
      grenade: true,
    };
  }
  // Walking at the ready: a gait cycle with the rifle carried across the chest.
  const p = time * 8,
    step = (q) => {
      const thigh = 0.42 * Math.sin(q),
        swing = Math.cos(q) > 0 ? 0.75 * Math.cos(q) : 0.08;
      return [thigh, thigh - swing];
    };
  return {
    hip: [0, -0.4 * Math.abs(Math.cos(p))],
    lean: 0.12,
    legs: [step(p + Math.PI), step(p)],
    arms: [
      [0.85, 2.15],
      [0.45, 2.3],
    ],
    gear: "carry",
  };
}

function soldier(ctx, kind, time) {
  const s = pose(kind, time),
    [hx, hy] = s.hip,
    [sx, sy] = along(hx, hy, Math.PI - s.lean, 8.6),
    [nx, ny] = along(sx, sy, Math.PI - s.lean, 1.6),
    [cx, cy] = along(nx, ny, Math.PI - s.lean * 0.6, 2.6);
  ctx.save();
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Far side: limbs in shadow.
  leg(ctx, hx - 0.6, hy, s.legs[0][0], s.legs[0][1], KIT.far);
  const farHand = arm(ctx, sx - 0.8, sy, s.arms[0][0], s.arms[0][1], KIT.far);
  // Back: a slung rifle when jumping, then the pack.
  const back = Math.PI - s.lean;
  if (s.gear === "jump" || s.gear === "sling") rifle(ctx, sx - 3.4, sy + 4, -Math.PI / 2 - s.lean - 0.5, 6, 6);
  const [px, py] = along(hx - 2.6, hy - 1.2, back, 4.2);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(s.lean);
  ctx.fillStyle = KIT.pack;
  ctx.beginPath();
  ctx.roundRect(-2.4, -4.4, 3.6, 7.6, 1.4);
  ctx.fill();
  ctx.restore();
  // Torso with a sunlit back edge, belt and harness.
  stroke(ctx, hx, hy, sx, sy, 5.4, KIT.torso);
  stroke(ctx, hx - 1.4, hy - 1, sx - 1.6, sy + 0.6, 1, "rgba(240,190,130,0.28)");
  const [bx, by] = along(hx, hy, back, 1.2);
  stroke(ctx, bx - 2.6 * Math.cos(s.lean), by - 2.6 * Math.sin(s.lean), bx + 2.6 * Math.cos(s.lean), by + 2.6 * Math.sin(s.lean), 1.3, KIT.web);
  stroke(ctx, sx - 1.6, sy + 0.3, hx + 1.8, hy - 1.6, 0.9, KIT.web);
  if (s.gear === "jump") {
    // Reserve parachute on the chest.
    const [rx, ry] = along(hx + 2.3, hy, back, 3.6);
    ctx.fillStyle = KIT.reserve;
    ctx.beginPath();
    ctx.roundRect(rx - 1, ry - 2.2, 2.6, 4.4, 1);
    ctx.fill();
  }
  // Near leg, in front of the body.
  leg(ctx, hx + 0.4, hy, s.legs[1][0], s.legs[1][1], KIT.near);
  // Head: neck, face in profile, helmet with brim, chin strap.
  stroke(ctx, sx, sy, nx, ny, 2, KIT.skinShade);
  ctx.fillStyle = KIT.skin;
  ctx.beginPath();
  ctx.ellipse(cx + 0.3, cy + 0.3, 2.1, 2.5, s.lean * 0.6, 0, TAU);
  ctx.fill();
  ctx.fillStyle = KIT.skinShade;
  ctx.beginPath();
  ctx.ellipse(cx - 0.9, cy + 0.5, 1.1, 2, s.lean * 0.6, 0, TAU);
  ctx.fill();
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(s.lean * 0.6);
  ctx.fillStyle = KIT.helmet;
  ctx.beginPath();
  ctx.arc(0, -0.4, 3.1, Math.PI, 0);
  ctx.lineTo(3.6, -0.1);
  ctx.lineTo(-3.4, 0.1);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = KIT.helmetLit;
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(0, -0.4, 2.5, Math.PI * 1.15, Math.PI * 1.6);
  ctx.stroke();
  ctx.strokeStyle = KIT.web;
  ctx.lineWidth = 0.5;
  ctx.beginPath();
  ctx.moveTo(-1.4, 0);
  ctx.lineTo(0.6, 2.6);
  ctx.stroke();
  ctx.fillStyle = "#1a1612";
  ctx.fillRect(1.3, 0.6, 0.7, 0.6);
  ctx.restore();
  // Near arm and the rifle in the hands.
  const nearHand = arm(ctx, sx + 0.5, sy + 0.3, s.arms[1][0], s.arms[1][1], KIT.near);
  let muzzle = null;
  if (s.gear === "aim") {
    rifle(ctx, nearHand[0] - 1.5, nearHand[1] - 0.4, -0.04, 5.5, 9);
    muzzle = [nearHand[0] + 7.5, nearHand[1] - 0.8];
  }
  if (s.grenade) {
    // A stick-less pineapple grenade in the throwing hand.
    ctx.fillStyle = "#3b4430";
    ctx.beginPath();
    ctx.ellipse(nearHand[0], nearHand[1] - 1.6, 1.6, 2.1, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#8d8f84";
    ctx.fillRect(nearHand[0] - 0.6, nearHand[1] - 4.2, 1.2, 1);
  }
  if (s.gear === "carry") {
    // At the ready: muzzle forward and up, stock back by the hip.
    rifle(ctx, (nearHand[0] + farHand[0]) / 2, (nearHand[1] + farHand[1]) / 2, -0.7, 5.5, 8);
  }
  ctx.restore();
  return muzzle;
}

function drawTrooper(ctx, g, t) {
  ctx.save();
  if (t.state === "chute" || t.state === "plummet") {
    const torn = t.state === "plummet",
      sway = torn ? Math.sin(g.time * 18 + t.id) * 0.3 : Math.sin(t.phase * 1.3) * 0.12;
    ctx.translate(t.x, t.y);
    ctx.rotate(sway);
    ctx.scale(1.2, 1.2);
    ctx.strokeStyle = "rgba(236,226,206,0.75)";
    ctx.lineWidth = 1;
    if (!torn) {
      ctx.beginPath();
      for (const x of [-18, -8, 8, 18]) {
        ctx.moveTo(x, -33);
        ctx.lineTo(x < 0 ? -1.6 : 1.4, -16.5);
      }
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(1.4, -16);
      ctx.lineTo(Math.sin(g.time * 25) * 4, -28);
      ctx.stroke();
    }
    ctx.save();
    ctx.translate(0, -33 + (torn ? -4 : 0));
    if (torn) ctx.scale(0.55, 0.8);
    canopy(ctx, torn, g.time);
    ctx.restore();
    soldier(ctx, torn ? "fall" : "hang", g.time);
    ctx.restore();
    return;
  }
  if (t.state === "freefall") ctx.translate(t.x, t.y - 13);
  else {
    // On the hill, soldiers lean with the slope under their feet.
    const slope = Math.atan2(groundAt(t.x + 3) - groundAt(t.x - 3), 6);
    ctx.translate(t.x, t.y);
    ctx.rotate(slope);
    ctx.translate(0, -13);
  }
  ctx.scale(1.2, 1.2);
  if (t.state === "freefall") {
    ctx.rotate(Math.sin(t.phase * 6) * 0.3);
    soldier(ctx, "fall", g.time);
  } else {
    if (t.side === "right") ctx.scale(-1, 1);
    if (t.state === "cutting") soldier(ctx, "cut", t.cut ?? 0);
    else if (t.state !== "wall") soldier(ctx, "walk", t.walk);
    else if (t.throwing || t.threw > 0) {
      // Winding up for the throw, then following through for a moment.
      const b = g.breach,
        wind = t.throwing && b ? (BREACH_TIME - b.time) / (BREACH_TIME - GRENADE_FLIGHT) : 1;
      soldier(ctx, "throw", t.throwing ? wind : 0.25);
    } else {
      const muzzle = soldier(ctx, "prone", 0);
      if (t.flash > 0 && muzzle) {
        // Muzzle flash toward the bunker.
        const [mx, my] = muzzle;
        ctx.fillStyle = "rgba(255,236,170,0.95)";
        ctx.beginPath();
        ctx.moveTo(mx, my - 1.4);
        ctx.lineTo(mx + 6, my);
        ctx.lineTo(mx, my + 1.4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = "rgba(255,170,60,0.7)";
        ctx.beginPath();
        ctx.arc(mx + 1, my, 2.2, 0, TAU);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

// Night: a dark wash over the whole scene with light cut through it where
// something glows (the gun's muzzle flashes, shells, bursts, fires, rifle
// flashes, the laser spot, a hooded lamp on the bunker). Aircraft then show
// only by their running lights and exhaust; the friendly plane shows green.
let shade = null;
function nightLights(g) {
  const lights = [[PIVOT.x, PIVOT.y + 30, 190, 0.55]];
  g.gun.flash.forEach((f, i) => {
    if (f > 0) {
      const m = muzzle(g, i);
      lights.push([m.x, m.y, 260 * f, 0.9 * f]);
    }
  });
  for (const sh of g.shells) {
    if (sh.tracer) {
      // A tracer lights its path: around its head and along its trail.
      lights.push([sh.x, sh.y, 48, 0.75]);
      lights.push([sh.x - sh.vx * 0.04, sh.y - sh.vy * 0.04, 34, 0.45]);
      continue;
    }
    const hot = Math.max(0, 1 - (sh.age ?? 0) / SHELL_COOL);
    if (hot > 0) lights.push([sh.x, sh.y, (sh.flak ? 30 : 22) * hot, 0.6 * hot]);
  }
  for (const e of g.effects) {
    const k = e.t / e.life;
    if (e.kind === "boom") lights.push([e.x, e.y, e.r * 4 * (1 - k * 0.5), 0.95 * (1 - k)]);
    else if (e.kind === "flak") lights.push([e.x, e.y, e.r * 3, 0.8 * Math.max(0, 1 - k * 3)]);
    else if (e.kind === "fire") lights.push([e.x, e.y, 34, 0.35 * (1 - k)]);
    else if (e.kind === "burn") lights.push([e.x, e.y - 10, 110, 0.6 * (1 - k * k)]);
    else if (e.kind === "tracer") lights.push([e.x, e.y, 40, 0.6 * (1 - k)]);
    else if (e.kind === "spark") lights.push([e.x, e.y, 36, 0.7 * (1 - k)]);
  }
  for (const w of g.wrecks) lights.push([w.x, w.y, 90, 0.6]);
  if (g.breach?.grenade) lights.push([g.breach.grenade.x, g.breach.grenade.y, 20, 0.3]);
  if (g.gun.laser) {
    const beam = laserBeam(g);
    lights.push([beam.endX, beam.endY, 46, 0.5]);
  }
  return lights;
}

function drawNight(ctx, g) {
  const d = g.dark ?? 0;
  if (d <= 0.005) return;
  if (shade === null || (shade && (shade.width !== Math.ceil(VIEW.w) || shade.height !== Math.ceil(VIEW.h)))) shade = layer(Math.ceil(VIEW.w), Math.ceil(VIEW.h)) || false;
  // Moonlight keeps the darkest sky just short of black, and the ground a
  // shade lighter so soldiers on the slopes stay faintly visible.
  const wash = (c) => {
    const grad = c.createLinearGradient(0, VIEW.y0, 0, H);
    grad.addColorStop(0, `rgba(3,5,18,${0.93 * d})`);
    grad.addColorStop(0.8, `rgba(6,9,24,${0.84 * d})`);
    grad.addColorStop(1, `rgba(6,9,22,${0.7 * d})`);
    c.fillStyle = grad;
    c.fillRect(VIEW.x0, VIEW.y0, VIEW.w, VIEW.h);
  };
  if (shade) {
    const s = shade.getContext("2d");
    s.save();
    // The layer holds the whole view; draw in world coordinates on it.
    s.setTransform(1, 0, 0, 1, -VIEW.x0, -VIEW.y0);
    s.clearRect(VIEW.x0, VIEW.y0, VIEW.w, VIEW.h);
    wash(s);
    s.globalCompositeOperation = "destination-out";
    for (const [x, y, r, k] of nightLights(g)) {
      if (r <= 1 || k <= 0) continue;
      const grad = s.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, `rgba(0,0,0,${Math.min(1, k)})`);
      grad.addColorStop(0.45, `rgba(0,0,0,${Math.min(1, k) * 0.45})`);
      grad.addColorStop(1, "rgba(0,0,0,0)");
      s.fillStyle = grad;
      s.fillRect(x - r, y - r, r * 2, r * 2);
    }
    s.restore();
    ctx.drawImage(shade, VIEW.x0, VIEW.y0, VIEW.w, VIEW.h);
  } else {
    ctx.save();
    wash(ctx);
    ctx.restore();
  }
  ctx.save();
  // The moon, climbing from behind the hills on the left and crossing to
  // set on the right; it fades in and out low over the horizon.
  const moon = moonPos(g);
  if (moon) {
    ctx.globalAlpha = moon.alpha;
    const halo = ctx.createRadialGradient(moon.x, moon.y, 4, moon.x, moon.y, MOON_R);
    halo.addColorStop(0, "rgba(230,232,255,0.35)");
    halo.addColorStop(1, "rgba(230,232,255,0)");
    ctx.fillStyle = halo;
    ctx.fillRect(moon.x - MOON_R, moon.y - MOON_R, MOON_R * 2, MOON_R * 2);
    ctx.fillStyle = "#e6e4d6";
    ctx.beginPath();
    ctx.arc(moon.x, moon.y, 17, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(170,170,160,0.5)";
    for (const [dx, dy, r] of [[-6, -6, 4], [7, 5, 3], [-3, 9, 2]]) {
      ctx.beginPath();
      ctx.arc(moon.x + dx, moon.y + dy, r, 0, TAU);
      ctx.fill();
    }
    veil(ctx, moon.x, moon.y, 17.2, ["#2a2d44", "#2a2d44"]);
  }
  ctx.globalAlpha = d;
  for (let i = 0; i < 70 * (VIEW.w / W); i++) {
    const x = VIEW.x0 + hash(i * 9.1 + 3) * VIEW.w,
      y = VIEW.y0 + hash(i * 4.7 + 1) * (420 - VIEW.y0),
      tw = 0.5 + 0.5 * Math.sin(g.time * (1 + hash(i) * 2) + i);
    // A star is hidden while an aircraft passes in front of it.
    if (g.aircraft.some((a) => Math.abs(x - a.x) < a.w && Math.abs(y - a.y) < a.h * 1.2)) continue;
    ctx.fillStyle = `rgba(235,236,255,${0.25 + 0.45 * tw})`;
    ctx.fillRect(x, y, 1.2, 1.2);
  }
  ctx.restore();
  // The moon is the farthest thing in the sky: anything flying across it
  // shows as a black silhouette against its light.
  moonSilhouettes(ctx, g);
  ctx.save();
  ctx.globalAlpha = d;
  // Running lights.
  for (const a of g.aircraft) runningLights(ctx, g, a);
  ctx.restore();
}

const MOON_R = 70;
// Where the moon is now, and how strongly it shows (it fades in as it clears
// the far range and as the dark deepens); null when it is down.
function moonPos(g) {
  const sky = skyAt(g.sky ?? 0);
  if (sky.moon <= 0 || sky.moon >= 1) return null;
  const p = moonAt(sky.moon),
    alpha = Math.max(0, Math.min(1, (520 - p.y) / 60)) * Math.min(1, sky.dark * 1.4);
  return alpha > 0.01 ? { ...p, alpha } : null;
}
let silLayer = null;
function moonSilhouettes(ctx, g) {
  const MOON = moonPos(g);
  if (!MOON) return;
  MOON.r = MOON_R;
  const near = (x, y, reach) => Math.hypot(x - MOON.x, y - MOON.y) < MOON.r + reach;
  const sky = [];
  for (const a of g.aircraft) if (near(a.x, a.y, a.w * 1.3)) sky.push(() => drawAircraft(silLayer.ctx, g, a));
  for (const w of g.wrecks) if (near(w.x, w.y, 90)) sky.push(() => drawWreck(silLayer.ctx, g, w));
  for (const t of g.troopers) if (t.state !== "ground" && t.state !== "wall" && t.state !== "cutting" && t.state !== "waiting" && near(t.x, t.y - 30, 60)) sky.push(() => drawTrooper(silLayer.ctx, g, t));
  for (const c of g.crates) if (near(c.x, c.y - 20, 60)) sky.push(() => drawCrate(silLayer.ctx, g, c));
  for (const b of g.bombs) if (near(b.x, b.y, 20)) sky.push(() => drawBomb(silLayer.ctx, b));
  if (!sky.length) return;
  if (silLayer === null) {
    const c = layer(W, H);
    silLayer = c ? { c, ctx: c.getContext("2d") } : false;
  }
  if (!silLayer) return;
  const x0 = MOON.x - MOON.r,
    y0 = MOON.y - MOON.r,
    size = MOON.r * 2,
    s = silLayer.ctx;
  s.save();
  s.clearRect(x0, y0, size, size);
  s.beginPath();
  s.rect(x0, y0, size, size);
  s.clip();
  for (const draw of sky) draw();
  // Keep only the shapes, filled near-black.
  s.globalCompositeOperation = "source-in";
  s.fillStyle = "rgb(6,7,14)";
  s.fillRect(x0, y0, size, size);
  // Then fade the silhouette with the moonlight behind it: solid over the
  // bright disc, thinning with the halo to nothing at its edge, so a sprite
  // darkens smoothly as it crosses rather than going black at a hard line.
  s.globalCompositeOperation = "destination-in";
  const fade = s.createRadialGradient(MOON.x, MOON.y, 0, MOON.x, MOON.y, MOON.r);
  fade.addColorStop(0, "rgba(0,0,0,1)");
  fade.addColorStop(19 / MOON.r, "rgba(0,0,0,1)");
  fade.addColorStop(24 / MOON.r, "rgba(0,0,0,0.38)");
  fade.addColorStop(0.6, "rgba(0,0,0,0.16)");
  fade.addColorStop(1, "rgba(0,0,0,0)");
  s.fillStyle = fade;
  s.fillRect(x0, y0, size, size);
  s.restore();
  ctx.save();
  ctx.globalAlpha = MOON.alpha;
  ctx.drawImage(silLayer.c, x0, y0, size, size, x0, y0, size, size);
  ctx.restore();
}

function glow(ctx, x, y, r, color) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function runningLights(ctx, g, a) {
  const dir = Math.sign(a.vx) || 1,
    blink = Math.sin(g.time * 7 + a.id * 1.7) > 0.55,
    beacon = a.friendly ? "rgba(110,255,140," : "rgba(255,60,50,";
  // Exhaust: a dull orange glow at the engines.
  glow(ctx, a.x - dir * a.w * 0.15, a.y + a.h * 0.1, a.kind === "heli" ? 12 : 16, "rgba(255,150,70,0.45)");
  // Beacon on top, flashing; a steady white light at the tail.
  if (blink) {
    glow(ctx, a.x, a.y - a.h * 0.55, 14, beacon + "0.9)");
    ctx.fillStyle = beacon + "1)";
    ctx.fillRect(a.x - 1.2, a.y - a.h * 0.55 - 1.2, 2.4, 2.4);
  }
  glow(ctx, a.x - dir * a.w * 0.85, a.y - a.h * 0.25, 7, "rgba(255,255,235,0.7)");
}

// A medal: a two-colored ribbon above a bronze disc stamped with a star.
// Drawn to fit a box of the given height, centered on x, top at y.
export function drawMedal(ctx, id, x, y, h = 44, earned = true) {
  const m = MEDALS.find((v) => v.id === id) ?? MEDALS[0],
    s = h / 44;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  if (!earned) ctx.globalAlpha = 0.28;
  // Ribbon: folded V, striped.
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.lineTo(9, 0);
  ctx.lineTo(9, 18);
  ctx.lineTo(0, 24);
  ctx.lineTo(-9, 18);
  ctx.closePath();
  ctx.fillStyle = m.ribbon[0];
  ctx.fill();
  ctx.fillStyle = m.ribbon[1];
  ctx.fillRect(-2.5, 0, 5, 21);
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  // Disc.
  const disc = ctx.createRadialGradient(-3, 27, 1, 0, 31, 11);
  disc.addColorStop(0, earned ? "#ffe6a0" : "#bdb6a2");
  disc.addColorStop(0.6, earned ? "#c9993f" : "#8c867a");
  disc.addColorStop(1, earned ? "#7a5520" : "#5a564e");
  ctx.fillStyle = disc;
  ctx.beginPath();
  ctx.arc(0, 32, 10.5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = "rgba(60,40,10,0.6)";
  ctx.stroke();
  // Star.
  ctx.fillStyle = earned ? "#7a5520" : "#4a463e";
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 ? 2.6 : 6,
      a = -Math.PI / 2 + (i * Math.PI) / 5;
    ctx.lineTo(Math.cos(a) * r, 32 + Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

// The medal just earned, shown under the top line for a few seconds.
function drawMedalToast(ctx, g, W) {
  if (!g.medal) return;
  const m = MEDALS.find((v) => v.id === g.medal.id);
  if (!m) return;
  const t = g.medal.t,
    k = Math.min(1, t / 0.3, (MEDAL_SHOW - t) / 0.4),
    y = 78 + (1 - Math.min(1, t / 0.3)) * -10;
  ctx.save();
  ctx.globalAlpha = Math.max(0, k);
  ctx.fillStyle = "rgba(12,14,24,0.72)";
  ctx.beginPath();
  ctx.roundRect?.(W / 2 - 190, y - 4, 380, 56, 10);
  if (!ctx.roundRect) ctx.rect(W / 2 - 190, y - 4, 380, 56);
  ctx.fill();
  drawMedal(ctx, m.id, W / 2 - 160, y, 46);
  text(ctx, `MEDAL · ${m.name.toUpperCase()}`, W / 2 - 130, y + 20, { size: 15, color: "#f0d58a", weight: 700, font: "'DM Sans', sans-serif" });
  text(ctx, m.how, W / 2 - 130, y + 39, { size: 12, color: "#d8d2c0", weight: 500, font: "'DM Sans', sans-serif" });
  ctx.restore();
}

// Barbed wire across each slope: wooden stakes holding a concertina coil,
// drawn as overlapping loops with a few barbs. It rolls out when strung, and
// stays until a soldier cuts through it; as he works, the coil in front of
// him parts and sags.
function drawWire(ctx, g) {
  if (!g.wire) return;
  const up = Math.min(1, (g.time - g.wire.left.at) / 0.6);
  ctx.save();
  for (const [side, sign] of [["left", -1], ["right", 1]]) {
    const wire = g.wire[side];
    if (!wire.up) continue;
    const cx = PIVOT.x + sign * WIRE_AT,
      span = WIRE_REACH * up,
      // The cutter works in from the outer side of the coil.
      progress = wire.cut / CUT_TIME;
    ctx.strokeStyle = "#4a3a26";
    ctx.lineWidth = 2;
    for (const off of [-span, 0, span]) {
      const x = cx + off,
        y = groundAt(x);
      ctx.beginPath();
      ctx.moveTo(x, y + 1);
      ctx.lineTo(x + sign * 1.5, y - 17);
      ctx.stroke();
    }
    ctx.strokeStyle = "rgba(178,180,170,0.85)";
    ctx.lineWidth = 0.9;
    for (let x = cx - span; x <= cx + span; x += 5) {
      // Loops near the cutter are opened up: drawn slack and low.
      const cut = (x - cx) * sign > span * (1 - 2 * progress),
        y = groundAt(x) - (cut ? 3 : 8);
      ctx.beginPath();
      ctx.ellipse(x, y, cut ? 5.5 : 5, cut ? 3 : 8, 0.35 * sign, 0, TAU);
      ctx.stroke();
    }
    ctx.fillStyle = "rgba(235,215,180,0.8)";
    for (let i = 0; i < 12 * up; i++) {
      const x = cx - span + (i / 11) * span * 2,
        y = groundAt(x) - 8 + Math.sin(i * 2.3) * 7;
      if ((x - cx) * sign <= span * (1 - 2 * progress)) ctx.fillRect(x - 0.6, y - 0.6, 1.4, 1.4);
    }
  }
  ctx.restore();
}

// The thrown grenade, tumbling on its way to the bunker with a smoking fuse.
function drawGrenade(ctx, g) {
  const n = g.breach?.grenade;
  if (!n) return;
  ctx.save();
  ctx.translate(n.x, n.y);
  ctx.rotate(n.spin);
  ctx.fillStyle = "#3b4430";
  ctx.beginPath();
  ctx.ellipse(0, 0, 2.6, 3.4, 0, 0, TAU);
  ctx.fill();
  ctx.fillStyle = "#8d8f84";
  ctx.fillRect(-1, -4.6, 2, 1.6);
  ctx.restore();
  ctx.save();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = "#cfc7b8";
  ctx.beginPath();
  ctx.arc(n.x - n.vx * 0.03, n.y - n.vy * 0.03, 2, 0, TAU);
  ctx.fill();
  ctx.restore();
}

function drawCrate(ctx, g, c) {
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(Math.sin(c.sway * 1.4) * 0.12);
  ctx.strokeStyle = "rgba(230,230,210,0.7)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-17, -30);
  ctx.lineTo(-9, -9);
  ctx.moveTo(17, -30);
  ctx.lineTo(9, -9);
  ctx.stroke();
  // The rare laser crate comes down under a red canopy.
  const laser = c.kind === "laser";
  ctx.fillStyle = laser ? "#d0564a" : "#7fae6a";
  ctx.beginPath();
  ctx.arc(0, -30, 18, Math.PI, 0);
  ctx.fill();
  ctx.fillStyle = laser ? "#9e3a32" : "#5c8a4c";
  ctx.fillRect(-6, -48, 12, 18);
  ctx.translate(0, 8);
  crateBox(ctx, c.kind);
  ctx.restore();
}

// The wooden crate itself, standing on y = 0, with its contents stenciled on.
function crateBox(ctx, kind) {
  ctx.fillStyle = "#a9773e";
  ctx.fillRect(-10, -18, 20, 18);
  ctx.strokeStyle = "#6a4a26";
  ctx.lineWidth = 2;
  ctx.strokeRect(-10, -18, 20, 18);
  ctx.fillStyle = "#fff3d0";
  ctx.font = "700 12px 'DM Sans', sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText({ repair: "+", flak: "F", cool: "C", laser: "L", wire: "W" }[kind], 0, -9);
}

// A crate that has just come down: it thumps and squashes, dust rolls out
// low along the surface, and the parachute spills its air and collapses over
// to one side. Then the crew haul it in and it fades away.
function drawLanding(ctx, e) {
  const t = e.t,
    fade = t < e.life - 0.45 ? 1 : Math.max(0, (e.life - t) / 0.45),
    canopy = e.crate === "laser" ? ["#d0564a", "#9e3a32"] : ["#7fae6a", "#5c8a4c"];
  // Dust kicked up by the impact, spreading sideways and settling.
  for (let i = 0; i < 6; i++) {
    const side = i % 2 ? 1 : -1,
      spread = (1 - Math.exp(-t * 5)) * (14 + i * 5),
      r = 5 + t * 9 + i,
      a = 0.42 * Math.max(0, 1 - t / 1.1);
    if (a <= 0) continue;
    ctx.globalAlpha = a;
    ctx.fillStyle = "#8f7d62";
    ctx.beginPath();
    ctx.ellipse(e.x + side * spread, e.y - 3 - t * 4, r, r * 0.42, 0, 0, TAU);
    ctx.fill();
  }
  ctx.globalAlpha = fade;
  // The canopy deflates: it sinks, leans over and settles flat on the
  // surface beside the crate.
  const p = Math.min(1, t / 0.75),
    ease = p * p * (3 - 2 * p),
    cx = e.x + e.dir * 30 * ease,
    cy = e.y - 38 + 36 * ease,
    w = 18 + 4 * ease,
    h = 16 * (1 - ease) + 2.5,
    tilt = e.dir * 0.35 * Math.sin(Math.PI * ease);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);
  ctx.fillStyle = canopy[0];
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.quadraticCurveTo(-w * 0.5, -h * 1.3, 0, -h);
  ctx.quadraticCurveTo(w * 0.5, -h * 1.3, w, 0);
  // A wrinkled hem as the cloth folds.
  for (let i = 4; i >= 0; i--) ctx.lineTo(-w + (i / 4) * 2 * w, (i % 2 ? 3 : 0) * ease);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = canopy[1];
  ctx.fillRect(-4, -h, 8, h);
  ctx.restore();
  // Rigging lines from the canopy's hem back to the crate.
  ctx.strokeStyle = "rgba(230,230,210,0.6)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (const s of [-1, 1]) {
    ctx.moveTo(cx + Math.cos(tilt) * w * s, cy + Math.sin(tilt) * w * s);
    ctx.lineTo(e.x + s * 6, e.y - 17);
  }
  ctx.stroke();
  // The crate itself, squashing for an instant on impact.
  const squash = t < 0.14 ? 1 - 0.16 * Math.sin((t / 0.14) * Math.PI) : 1;
  ctx.save();
  ctx.translate(e.x, e.y);
  ctx.scale(1 + (1 - squash) * 0.6, squash);
  crateBox(ctx, e.crate);
  ctx.restore();
}

function drawBomb(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(Math.atan2(b.vy, b.vx) - Math.PI / 2);
  ctx.fillStyle = "#26292a";
  ctx.beginPath();
  ctx.ellipse(0, 0, 4.5, 10, 0, 0, TAU);
  ctx.fill();
  ctx.fillRect(-6, -14, 12, 3);
  ctx.fillStyle = "#c9a04a";
  ctx.fillRect(-4.5, 2, 9, 2);
  ctx.restore();
}

// An airburst: a white-hot flash, shrapnel streaks, then a lumpy black cloud
// that billows out fast, slows, drifts with the wind and thins away.
function drawFlak(ctx, e) {
  const t = e.t,
    seed = Math.floor(e.x * 13 + e.y * 7),
    grow = 1 - Math.exp(-t * 7),
    size = e.r * 0.5 * (0.35 + 0.65 * grow) + t * 6,
    driftX = t * 14,
    driftY = -t * 5,
    fade = Math.max(0, 1 - Math.pow(t / e.life, 1.6));
  // Shrapnel: short bright streaks flung outward in the first moments.
  if (t < 0.35) {
    ctx.save();
    ctx.globalAlpha = 1 - t / 0.35;
    ctx.strokeStyle = "#ffe3a0";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = hash(seed + i) * TAU,
        reach = e.r * (0.5 + hash(seed + i * 2.7) * 0.6),
        d0 = reach * Math.min(1, t * 6),
        d1 = d0 + 10 + hash(seed + i * 5.1) * 14;
      ctx.moveTo(e.x + Math.cos(a) * d0, e.y + Math.sin(a) * d0);
      ctx.lineTo(e.x + Math.cos(a) * d1, e.y + Math.sin(a) * d1);
    }
    ctx.stroke();
    ctx.restore();
  }
  // Smoke: overlapping puffs at fixed offsets, so the cloud keeps its ragged shape.
  const puffs = 18;
  for (let pass = 0; pass < 2; pass++)
    for (let i = 0; i < puffs; i++) {
      const a = hash(seed + i * 3.3) * TAU,
        d = (i === 0 ? 0 : 0.25 + hash(seed + i * 1.9) * 0.7) * size,
        r = size * (0.26 + hash(seed + i * 4.7) * 0.22) * (pass ? 0.7 : 1),
        x = e.x + driftX + Math.cos(a) * d - (pass ? r * 0.18 : 0),
        y = e.y + driftY + Math.sin(a) * d * 0.8 - (pass ? r * 0.22 : 0);
      ctx.save();
      ctx.globalAlpha = fade * (pass ? 0.45 : 0.95);
      const grad = ctx.createRadialGradient(x, y, r * 0.1, x, y, r);
      if (pass) {
        // Upper-left highlights catch the low sun.
        grad.addColorStop(0, "rgba(118,92,92,0.9)");
        grad.addColorStop(0.75, "rgba(84,68,72,0.6)");
        grad.addColorStop(1, "rgba(70,58,62,0)");
      } else {
        grad.addColorStop(0, "rgba(16,14,16,1)");
        grad.addColorStop(0.82, "rgba(30,26,29,1)");
        grad.addColorStop(1, "rgba(40,34,40,0)");
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  // The burst itself: a hot core that flares and vanishes almost at once.
  if (t < 0.22) {
    const f = 1 - t / 0.22,
      r = e.r * (0.25 + 0.35 * (1 - f));
    ctx.save();
    ctx.globalAlpha = f;
    const flash = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
    flash.addColorStop(0, "rgba(255,255,235,1)");
    flash.addColorStop(0.3, "rgba(255,214,120,0.95)");
    flash.addColorStop(0.7, "rgba(240,120,40,0.5)");
    flash.addColorStop(1, "rgba(200,70,20,0)");
    ctx.fillStyle = flash;
    ctx.beginPath();
    ctx.arc(e.x, e.y, r, 0, TAU);
    ctx.fill();
    ctx.restore();
  }
}

function drawEffects(ctx, g) {
  for (const e of g.effects) {
    const k = e.t / e.life;
    ctx.save();
    if (e.kind === "smoke") {
      ctx.globalAlpha = 0.32 * (1 - k);
      ctx.fillStyle = "#3a3633";
      ctx.beginPath();
      ctx.arc(e.x, e.y - k * 30, e.r * (1 + k), 0, TAU);
      ctx.fill();
    } else if (e.kind === "flak") {
      drawFlak(ctx, e);
    } else if (e.kind === "spark") {
      // A tracer breaking up: bright splinters flung back from the strike.
      ctx.globalAlpha = 1 - k;
      ctx.strokeStyle = "#ffd9a0";
      ctx.lineWidth = 1.2;
      for (let i = 0; i < 7; i++) {
        const a = (e.a ?? 0) + (hash(i * 3.3 + e.x) - 0.5) * 2.4,
          r0 = 2 + k * 6,
          r1 = r0 + 4 + hash(i * 1.7 + e.y) * 8;
        ctx.beginPath();
        ctx.moveTo(e.x + Math.cos(a) * r0, e.y + Math.sin(a) * r0);
        ctx.lineTo(e.x + Math.cos(a) * r1, e.y + Math.sin(a) * r1);
        ctx.stroke();
      }
    } else if (e.kind === "fire") {
      // A scrap of flame shed from a burning wreck: a small licking tongue
      // that rises, shrinks and dies away.
      ctx.globalAlpha = 1 - k;
      flame(ctx, e.x, e.y - k * 12, -Math.PI / 2, e.r * 2.6 * (1 - k * 0.5), e.r * 1.1 * (1 - k * 0.4), e.t + e.x, e.y);
    } else if (e.kind === "burn") {
      // Wreckage burning on the ground: flickering flames under rising smoke.
      const fade = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3;
      ctx.globalAlpha = fade;
      ctx.fillStyle = "#1c1b19";
      ctx.beginPath();
      ctx.ellipse(e.x, e.y - 2, e.r, 5, 0, 0, TAU);
      ctx.fill();
      for (let i = 0; i < 6; i++) {
        const x = e.x - e.r * 0.8 + (i / 5) * e.r * 1.6,
          h = (10 + hash(i * 3.1 + e.x) * 14) * (0.75 + 0.25 * Math.sin(e.t * 17 + i * 2)),
          flame = ctx.createLinearGradient(0, e.y, 0, e.y - h);
        flame.addColorStop(0, "rgba(255,240,180,0.95)");
        flame.addColorStop(0.5, "rgba(255,150,50,0.85)");
        flame.addColorStop(1, "rgba(200,60,20,0)");
        ctx.fillStyle = flame;
        ctx.beginPath();
        ctx.moveTo(x - 5, e.y - 2);
        ctx.quadraticCurveTo(x - 4, e.y - h * 0.6, x + Math.sin(e.t * 9 + i) * 3, e.y - h);
        ctx.quadraticCurveTo(x + 4, e.y - h * 0.6, x + 5, e.y - 2);
        ctx.closePath();
        ctx.fill();
      }
      for (let i = 0; i < 4; i++) {
        const q = (e.t * 0.6 + i / 4) % 1;
        ctx.save();
        ctx.globalAlpha = fade * 0.4 * (1 - q);
        ctx.fillStyle = "#2a2826";
        ctx.beginPath();
        ctx.arc(e.x + Math.sin(q * 4 + i) * 8 + q * 14, e.y - 18 - q * 70, 6 + q * 14, 0, TAU);
        ctx.fill();
        ctx.restore();
      }
    } else if (e.kind === "shred") {
      ctx.globalAlpha = 1 - k;
      ctx.fillStyle = "#e9dcc0";
      for (let i = 0; i < 5; i++) ctx.fillRect(e.x + Math.cos(i * 1.3) * e.r * k, e.y + Math.sin(i * 2.1) * e.r * k, 4, 3);
    } else if (e.kind === "tracer") {
      // A rifle round's streak toward the bunker.
      const f = Math.min(1, k * 1.6),
        tx = e.x + (e.x1 - e.x) * f,
        ty = e.y + (e.y1 - e.y) * f;
      ctx.globalAlpha = 0.85 * (1 - k);
      ctx.strokeStyle = "#ffe3a0";
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(tx - (e.x1 - e.x) * 0.12, ty - (e.y1 - e.y) * 0.12);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    } else if (e.kind === "dust") {
      // Grit kicked off the sandbags or concrete by a round.
      ctx.globalAlpha = 0.5 * (1 - k);
      ctx.fillStyle = "#b7a98e";
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.arc(e.x + (i - 1) * 2.5 * (1 + k * 2), e.y - k * 6 - i, e.r * (0.5 + k), 0, TAU);
        ctx.fill();
      }
    } else if (e.kind === "landing") {
      drawLanding(ctx, e);
    } else {
      const r = e.r * (0.35 + 0.65 * Math.min(1, k * 2.5)),
        grad = ctx.createRadialGradient(e.x, e.y, 0, e.x, e.y, r);
      grad.addColorStop(0, "rgba(255,246,200,1)");
      grad.addColorStop(0.35, "rgba(255,170,70,0.95)");
      grad.addColorStop(0.7, "rgba(160,60,30,0.6)");
      grad.addColorStop(1, "rgba(50,30,25,0)");
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(e.x, e.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }
  for (const p of g.debris) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - p.t / p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x, p.y, p.size, p.size);
    ctx.restore();
  }
}

// The guidance beam: a thin red line from an emitter at the base of the barrels,
// stopping at the first aircraft, soldier, crate or bomb it meets, with a
// small spot where it lands. Kept faint so it guides without glaring.
// At night the beam shows: a thin red line with a soft halo and a bright
// spot on its target, drawn over the dark and growing with it. By day this
// adds nothing, and the beam stays faint.
function drawLaserGlow(ctx, g) {
  const night = g.dark ?? 0;
  if (!g.gun.laser || night <= 0.02) return;
  const beam = laserBeam(g);
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(beam.x, beam.y);
  ctx.lineTo(beam.endX, beam.endY);
  for (const [width, alpha, color] of [[7, 0.07, "#ff3020"], [3, 0.16, "#ff4030"], [1.1, 0.6, "#ff7060"]]) {
    ctx.globalAlpha = alpha * night;
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  const spot = (x, y, r, k) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, "rgba(255,230,220,1)");
    glow.addColorStop(0.3, "rgba(255,70,50,0.8)");
    glow.addColorStop(1, "rgba(255,40,30,0)");
    ctx.globalAlpha = k * night;
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  };
  spot(beam.x, beam.y, 7, 0.6);
  if (beam.hit) spot(beam.endX, beam.endY, 11 + Math.sin(g.time * 40) * 1.2, 0.9);
  ctx.restore();
}

function drawLaser(ctx, g) {
  const gun = g.gun;
  if (!gun.laser) return;
  const beam = laserBeam(g);
  ctx.save();
  ctx.lineCap = "round";
  ctx.globalCompositeOperation = "lighter";
  ctx.globalAlpha = 0.08;
  ctx.strokeStyle = "#ff3b30";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(beam.x, beam.y);
  ctx.lineTo(beam.endX, beam.endY);
  ctx.stroke();
  ctx.globalAlpha = 0.38;
  ctx.strokeStyle = "#ff5a4c";
  ctx.lineWidth = 1;
  ctx.stroke();
  const spot = (x, y, r) => {
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, "rgba(255,230,220,1)");
    glow.addColorStop(0.35, "rgba(255,70,50,0.85)");
    glow.addColorStop(1, "rgba(255,40,30,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.fill();
  };
  ctx.globalAlpha = 0.75;
  // A small emitter lens at the base of the barrels, and the spot on whatever
  // the beam has found.
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#1c1e19";
  ctx.beginPath();
  ctx.arc(beam.x, beam.y, 3.4, 0, TAU);
  ctx.fill();
  ctx.globalCompositeOperation = "lighter";
  spot(beam.x, beam.y, 4.5);
  if (beam.hit) spot(beam.endX, beam.endY, 5 + Math.sin(g.time * 40) * 0.8);
  ctx.restore();
}

// Tracers glow: a soft halo along the trail and a bloom around the burning
// head, added on top of everything (the night included) so they stay vivid.
function drawTracerGlow(ctx, g) {
  const night = g.dark ?? 0;
  ctx.save();
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  for (const s of g.shells) {
    if (!s.tracer) continue;
    const tail = 0.07,
      tx = s.x - s.vx * tail,
      ty = s.y - s.vy * tail;
    // Halo along the trail, narrow and faint.
    for (const [width, alpha] of [[6, 0.12], [3.5, 0.2]]) {
      const halo = ctx.createLinearGradient(s.x, s.y, tx, ty);
      halo.addColorStop(0, `rgba(255,120,50,${alpha * (1 + night * 0.6)})`);
      halo.addColorStop(1, "rgba(255,60,30,0)");
      ctx.strokeStyle = halo;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
    }
    // Bloom at the head.
    const r = 7 + night * 3,
      bloom = ctx.createRadialGradient(s.x, s.y, 0, s.x, s.y, r);
    bloom.addColorStop(0, `rgba(255,200,140,${0.55 + night * 0.25})`);
    bloom.addColorStop(0.35, "rgba(255,110,50,0.25)");
    bloom.addColorStop(1, "rgba(255,60,30,0)");
    ctx.fillStyle = bloom;
    ctx.fillRect(s.x - r, s.y - r, r * 2, r * 2);
    // The hot core, redrawn bright over the dark.
    const core = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * 0.05, s.y - s.vy * 0.05);
    core.addColorStop(0, "rgba(255,240,215,1)");
    core.addColorStop(1, "rgba(255,120,60,0)");
    ctx.strokeStyle = core;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * 0.05, s.y - s.vy * 0.05);
    ctx.stroke();
  }
  ctx.restore();
}

// A shell leaves the barrel white-hot and cools within a fifth of a second
// to dull gunmetal. A tracer burns red-orange all the way, with a fading
// trail behind it.
export const SHELL_COOL = 0.2;
function drawShells(ctx, g) {
  for (const s of g.shells) {
    ctx.save();
    if (s.tracer) {
      const tail = 0.07,
        tx = s.x - s.vx * tail,
        ty = s.y - s.vy * tail,
        trail = ctx.createLinearGradient(s.x, s.y, tx, ty);
      trail.addColorStop(0, "rgba(255,220,170,1)");
      trail.addColorStop(0.25, "rgba(255,120,60,0.85)");
      trail.addColorStop(1, "rgba(255,70,40,0)");
      ctx.strokeStyle = trail;
      ctx.lineWidth = 2.6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = "#fff2dc";
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.8, 0, TAU);
      ctx.fill();
      ctx.restore();
      continue;
    }
    const hot = Math.max(0, 1 - s.age / SHELL_COOL),
      len = s.flak ? 0.012 : 0.02 * (0.55 + 0.45 * hot);
    // White-hot through orange to gunmetal.
    ctx.strokeStyle = hot > 0.5 ? mix("#ff9a4a", s.flak ? "#ffd08a" : "#fff0b0", (hot - 0.5) * 2) : mix("#4d5156", "#ff9a4a", hot * 2);
    ctx.lineWidth = s.flak ? 4 : 2.2 + hot * 0.5;
    ctx.beginPath();
    ctx.moveTo(s.x, s.y);
    ctx.lineTo(s.x - s.vx * len, s.y - s.vy * len);
    ctx.stroke();
    ctx.restore();
  }
}

function text(ctx, value, x, y, { size = 16, color = "#f2ead8", align = "left", weight = 600, font = "'Space Grotesk', sans-serif" } = {}) {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillStyle = color;
  ctx.fillText(value, x, y);
}

function pressureMeter(ctx, g, side, x) {
  const need = g.rules.threshold,
    n = Math.min(need, pressure(g, side)),
    breach = g.breach?.side === side;
  text(ctx, side === "left" ? "◀ LEFT WALL" : "RIGHT WALL ▶", x, 754, { size: 11, color: breach ? "#ff9b7a" : "#b7c0a2", align: side === "left" ? "left" : "right", weight: 700, font: "'DM Sans', sans-serif" });
  for (let i = 0; i < need; i++) {
    const px = side === "left" ? x + i * 18 : x - 12 - i * 18;
    ctx.fillStyle = i < n ? (breach ? "#ff7a59" : "#e4c06a") : "#3a3f30";
    ctx.beginPath();
    ctx.roundRect(px, 764, 12, 16, 3);
    ctx.fill();
  }
}

// The HUD is laid out on the screen, not the battlefield: corners and the
// bottom strip at the real edges of the view, banners in its middle.
function drawHud(ctx, g) {
  const gun = g.gun,
    W = VIEW.w,
    H = VIEW.h,
    bottom = H - 800,
    middle = (H - 800) / 2;
  ctx.save();
  ctx.translate(VIEW.x0, VIEW.y0);
  text(ctx, g.score.toLocaleString("en-US"), 28, 44, { size: 30, weight: 600 });
  text(ctx, "SCORE", 30, 62, { size: 10, color: "#c7b9d6", weight: 700, font: "'DM Sans', sans-serif" });
  text(ctx, `WAVE ${g.wave}`, W - 28, 44, { size: 22, align: "right" });
  if (gun.laser) {
    // Laser status, top centre: on until a hit on the bunker knocks it out.
    ctx.fillStyle = "#ff5a4a";
    ctx.beginPath();
    ctx.arc(W / 2 - 72, 32, 4, 0, TAU);
    ctx.fill();
    text(ctx, "LASER GUIDANCE ON", W / 2 + 6, 36, { size: 13, color: "#ff8a7c", align: "center", weight: 700, font: "'DM Sans', sans-serif" });
  }
  if (gun.tracers) text(ctx, "TRACERS ON", 28, 84, { size: 10, color: "#ff9a6a", weight: 700, font: "'DM Sans', sans-serif" });
  drawMedalToast(ctx, g, W);
  // Bottom strip: heat, flak, armor and wall pressure.
  ctx.save();
  ctx.translate(0, bottom);
  pressureMeter(ctx, g, "left", 28);
  pressureMeter(ctx, g, "right", W - 28);
  const hx = 250,
    hw = 180;
  text(ctx, gun.overheated ? "OVERHEATED" : gun.cool > 0 ? `COOLANT ${Math.ceil(gun.cool)}s` : "BARREL HEAT", hx, 754, { size: 11, color: gun.overheated ? "#ff8f6b" : gun.cool > 0 ? "#9fe0ff" : "#b7c0a2", weight: 700, font: "'DM Sans', sans-serif" });
  ctx.fillStyle = "#2c3124";
  ctx.beginPath();
  ctx.roundRect(hx, 764, hw, 14, 7);
  ctx.fill();
  // With coolant on, the whole bar shows blue for as long as it lasts.
  const heat = gun.cool > 0 ? 1 : Math.min(1, gun.heat / 100);
  ctx.fillStyle = gun.cool > 0 ? "#7fd0f0" : gun.overheated ? "#ff6a4a" : heat > 0.7 ? "#f0a050" : "#d8c46a";
  if (heat > 0.01) {
    ctx.beginPath();
    ctx.roundRect(hx, 764, Math.max(14, hw * heat), 14, 7);
    ctx.fill();
  }
  const fx = W - 430;
  text(ctx, "FLAK", fx, 754, { size: 11, color: "#b7c0a2", weight: 700, font: "'DM Sans', sans-serif" });
  for (let i = 0; i < 6; i++) {
    ctx.fillStyle = i < gun.flak ? "#f0a050" : "#2c3124";
    ctx.beginPath();
    ctx.roundRect(fx + i * 15, 764, 9, 16, [4, 4, 1, 1]);
    ctx.fill();
  }
  text(ctx, "ARMOR", fx + 110, 754, { size: 11, color: "#b7c0a2", weight: 700, font: "'DM Sans', sans-serif" });
  for (let i = 0; i < g.rules.armor; i++) {
    ctx.fillStyle = i < gun.armor ? "#c7d2a4" : "#2c3124";
    ctx.fillRect(fx + 110 + i * 20, 764, 15, 16);
  }
  ctx.restore();
  if (g.breach) {
    // No words: a red pulse over the scene (and the alarm) is the warning.
    ctx.fillStyle = `rgba(255,60,40,${0.06 + 0.05 * Math.sin(g.time * 12)})`;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.translate(0, middle);
  if (g.phase === "intermission") {
    ctx.fillStyle = "rgba(10,12,28,0.45)";
    ctx.fillRect(0, 300, W, 110);
    text(ctx, `WAVE ${g.wave} HELD`, W / 2, 352, { size: 40, align: "center" });
    text(ctx, `BONUS +${g.bonus.toLocaleString("en-US")}`, W / 2, 386, { size: 16, color: "#f0c47a", align: "center", weight: 700, font: "'DM Sans', sans-serif" });
  } else if (g.clock < 2.6 && g.wave === 1 && g.phase === "playing") {
    ctx.save();
    ctx.globalAlpha = Math.min(1, (2.6 - g.clock) * 1.5);
    text(ctx, "HOLD THE HILL", W / 2, 360, { size: 40, align: "center" });
    ctx.restore();
  } else if (g.phase === "playing" && g.nightWave && !gun.tracers && g.time - (g.waveAt ?? 0) < 5) {
    // A night wave without tracers: recommend them for the first few seconds.
    const t = g.time - g.waveAt;
    ctx.save();
    ctx.globalAlpha = Math.min(1, t * 3, (5 - t) * 1.5);
    ctx.fillStyle = "rgba(10,12,28,0.55)";
    ctx.fillRect(W / 2 - 200, 322, 400, 56);
    text(ctx, "NIGHT", W / 2, 346, { size: 18, align: "center", color: "#c7c9e8" });
    text(ctx, "PRESS T FOR TRACERS", W / 2, 368, { size: 13, align: "center", color: "#ff9a6a", weight: 700, font: "'DM Sans', sans-serif" });
    ctx.restore();
  }
  ctx.restore();
}

export function render(ctx, g, { hud = true, view = null } = {}) {
  // A view wider or taller than the battlefield shows more of the world:
  // the battlefield sits in the middle, with extra sky above it.
  const vw = Math.max(W, view?.w ?? W),
    vh = Math.max(H, view?.h ?? H);
  VIEW = { x0: -(vw - W) / 2, y0: -(vh - H), w: vw, h: vh };
  ctx.save();
  ctx.translate(-VIEW.x0, -VIEW.y0);
  drawBackdrop(ctx, g);
  for (const a of g.aircraft) drawAircraft(ctx, g, a);
  for (const w of g.wrecks) drawWreck(ctx, g, w);
  drawBattery(ctx, g);
  // Crates come down in front of the bunker and gun, matching where their
  // landing is drawn, so they never pop from behind the turret to in front.
  for (const c of g.crates) drawCrate(ctx, g, c);
  drawWire(ctx, g);
  const grounded = (t) => t.state === "ground" || t.state === "wall" || t.state === "cutting" || t.state === "waiting";
  for (const t of g.troopers) if (grounded(t)) drawTrooper(ctx, g, t);
  for (const t of g.troopers) if (!grounded(t)) drawTrooper(ctx, g, t);
  for (const b of g.bombs) drawBomb(ctx, b);
  drawLaser(ctx, g);
  drawShells(ctx, g);
  drawGrenade(ctx, g);
  drawEffects(ctx, g);
  drawNight(ctx, g);
  drawLaserGlow(ctx, g);
  drawTracerGlow(ctx, g);
  if (hud) drawHud(ctx, g);
  ctx.restore();
}
