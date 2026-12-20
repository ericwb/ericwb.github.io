import { view } from "../immersive-view.mjs?v=1";
import {
  W,
  H,
  terrain,
  clamp,
  FINISH,
  pitParts,
  multiplier,
} from "./model.mjs?v=lunar-2";
// One sun, low in the upper left, lights everything: lit faces look left and up,
// and with no air to soften them, shadows are hard and fall to the right.
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const TAU = Math.PI * 2;
function path(c, points, fill, stroke) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.stroke();
  }
}
function ellipse(c, x, y, rx, ry, color) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
function glow(c, x, y, r, color, alpha = 1) {
  const gr = c.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${color},${alpha})`);
  gr.addColorStop(0.35, `rgba(${color},${alpha * 0.35})`);
  gr.addColorStop(1, `rgba(${color},0)`);
  c.fillStyle = gr;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function text(c, s, x, y, size = 12, color = "#e8e8ed", align = "left", weight = 600) {
  c.font = `${weight} ${size}px "DM Sans", sans-serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(s, x, y);
}
const mix = (a, b, t) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(",")})`;
// Left and right edges of the visible view: wider than the world in immersive full screen.
const VX0 = () => Math.min(0, view.x1 > view.x0 ? view.x0 : 0),
  VX1 = () => Math.max(W, view.x1 > view.x0 ? view.x1 : W);

// Regolith grain: a tile of speckles made once, laid over the ground as a pattern.
let grain = null,
  grainFor = null;
function regolith(c) {
  if (grainFor === c) return grain;
  grainFor = c;
  grain = null;
  let tile = null;
  if (typeof OffscreenCanvas === "function") tile = new OffscreenCanvas(256, 256);
  else if (typeof document !== "undefined" && document.createElement)
    tile = Object.assign(document.createElement("canvas"), { width: 256, height: 256 });
  const t = tile?.getContext?.("2d");
  if (!t) return null;
  for (let i = 0; i < 2600; i++) {
    const x = hash(i * 3.1) * 256,
      y = hash(i * 7.7 + 1) * 256,
      r = 0.4 + hash(i + 9) ** 3 * 2.4,
      light = hash(i * 1.3 + 4) > 0.55;
    t.fillStyle = light
      ? `rgba(235,230,220,${0.05 + hash(i + 2) * 0.12})`
      : `rgba(10,10,16,${0.06 + hash(i + 5) * 0.16})`;
    t.fillRect(x, y, r, r * 0.7);
  }
  grain = c.createPattern?.(tile, "repeat") ?? null;
  return grain;
}

function earth(c, ex, ey, r, t) {
  glow(c, ex, ey, r * 1.6, "110,170,255", 0.12);
  c.save();
  c.beginPath();
  c.arc(ex, ey, r, 0, TAU);
  c.clip();
  const sea = c.createRadialGradient(ex - r * 0.35, ey - r * 0.35, r * 0.1, ex, ey, r * 1.05);
  sea.addColorStop(0, "#4f97d6");
  sea.addColorStop(0.55, "#1f5a9e");
  sea.addColorStop(1, "#0c2552");
  c.fillStyle = sea;
  c.fillRect(ex - r, ey - r, r * 2, r * 2);
  // Continents drift slowly as the Earth turns.
  const spin = (t * 0.004) % 1;
  for (let i = 0; i < 9; i++) {
    const cx = ex - r * 1.4 + ((hash(i + 3) + spin) % 1) * r * 2.8,
      cy = ey + (hash(i + 11) - 0.5) * r * 1.4,
      s = r * (0.22 + hash(i + 19) * 0.3);
    const pts = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU,
        q = s * (0.6 + hash(i * 9 + k) * 0.6);
      pts.push([cx + Math.cos(a) * q, cy + Math.sin(a) * q * 0.75]);
    }
    path(c, pts, i % 3 === 0 ? "#b49c6c" : "#5f8a4f");
  }
  ellipse(c, ex, ey - r * 0.97, r * 0.55, r * 0.14, "#eef4f8");
  c.lineCap = "round";
  for (let i = 0; i < 11; i++) {
    c.strokeStyle = `rgba(255,255,255,${0.35 + hash(i + 45) * 0.45})`;
    c.lineWidth = 1.5 + hash(i + 40) * 3.5;
    c.beginPath();
    const y = ey + (hash(i + 55) - 0.5) * r * 1.7,
      x = ex - r * 1.2 + ((hash(i + 50) + spin * 1.3) % 1) * r * 2.4,
      len = 0.4 + hash(i + 65) * 1.1;
    c.ellipse(x, y, r * (0.15 + hash(i + 60) * 0.35), r * (0.04 + hash(i + 62) * 0.08), (hash(i + 64) - 0.5) * 0.8, hash(i + 66) * 3, hash(i + 66) * 3 + len);
    c.stroke();
  }
  c.lineCap = "butt";
  // Night side, facing away from the sun at the upper left.
  const night = c.createLinearGradient(ex - r * 0.75, ey - r * 0.55, ex + r * 0.75, ey + r * 0.55);
  night.addColorStop(0, "rgba(2,4,12,0)");
  night.addColorStop(0.5, "rgba(2,4,12,0)");
  night.addColorStop(0.6, "rgba(2,4,12,0.88)");
  night.addColorStop(1, "rgba(2,4,12,0.97)");
  c.fillStyle = night;
  c.fillRect(ex - r, ey - r, r * 2, r * 2);
  for (let i = 0; i < 26; i++) {
    const a = hash(i + 70) * TAU,
      d = Math.sqrt(hash(i + 80)) * r * 0.9,
      x = ex + Math.cos(a) * d,
      y = ey + Math.sin(a) * d;
    if ((x - ex) * 0.8 + (y - ey) * 0.6 < r * 0.25) continue;
    c.fillStyle = `rgba(255,214,140,${0.35 + hash(i + 90) * 0.5})`;
    c.fillRect(x, y, 1.3, 1.3);
  }
  c.restore();
  c.save();
  c.beginPath();
  c.arc(ex, ey, r + 1, Math.PI * 0.75, Math.PI * 1.85);
  c.strokeStyle = "rgba(140,200,255,0.75)";
  c.lineWidth = 2.5;
  c.stroke();
  c.restore();
}
function sky(c, g, cam) {
  const grad = c.createLinearGradient(0, 0, 0, 580);
  grad.addColorStop(0, "#010207");
  grad.addColorStop(0.7, "#04060d");
  grad.addColorStop(1, "#0a0c14");
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  const x0 = VX0(),
    span = Math.max(1900, VX1() - x0 + 120);
  // The Milky Way as a faint diagonal band, then the star field.
  c.save();
  c.translate(W * 0.5, 330);
  c.rotate(-0.32);
  const band = c.createLinearGradient(0, -90, 0, 90);
  band.addColorStop(0, "rgba(150,160,210,0)");
  band.addColorStop(0.5, "rgba(150,160,210,0.07)");
  band.addColorStop(1, "rgba(150,160,210,0)");
  c.fillStyle = band;
  c.fillRect(-1400, -90, 2800, 180);
  c.restore();
  const drift = cam * 0.02;
  for (let i = 0; i < 520; i++) {
    const inBand = i < 260;
    let x = (((hash(i + 1) * span - drift) % span) + span) % span + x0 - 60,
      y;
    if (inBand) {
      const along = hash(i + 1) * span - W * 0.5 - x0;
      y = 330 + Math.tan(-0.32) * along * 0.95 + (hash(i + 300) - 0.5) * 120 * hash(i + 301);
    } else y = 90 + hash(i + 200) * 470;
    if (y < 86 || y > 560) continue;
    const big = hash(i + 500) > 0.97,
      r = big ? 1.9 : inBand ? 0.6 + hash(i + 90) * 0.6 : 0.7 + hash(i + 90) * 0.9,
      tint = hash(i + 600);
    c.globalAlpha = (inBand ? 0.25 : 0.35) + hash(i + 700) * 0.6;
    c.fillStyle = tint > 0.85 ? "#ffe2bd" : tint > 0.7 ? "#cfdcff" : "#f4f5ff";
    c.fillRect(x, y, r, r);
    if (big) {
      c.fillRect(x - 2.5, y + r / 2 - 0.3, r + 5, 0.6);
      c.fillRect(x + r / 2 - 0.3, y - 2.5, 0.6, r + 5);
    }
  }
  c.globalAlpha = 1;
  // The sun, low in the upper left, and a faint lens streak.
  const sx = 90 - cam * 0.003,
    sy = 128;
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, sx, sy, 230, "255,244,220", 0.22);
  glow(c, sx, sy, 60, "255,250,236", 0.9);
  const streak = c.createLinearGradient(sx - 420, 0, sx + 420, 0);
  streak.addColorStop(0, "rgba(255,240,220,0)");
  streak.addColorStop(0.5, "rgba(255,240,220,0.32)");
  streak.addColorStop(1, "rgba(255,240,220,0)");
  c.fillStyle = streak;
  c.fillRect(sx - 420, sy - 1.2, 840, 2.4);
  c.restore();
  ellipse(c, sx, sy, 15, 15, "#fffdf6");
  earth(c, 925 - ((cam * 0.008) % 210), 182, 50, g.time);
}
// Rounded lunar highlands in three layers. Each strip is shaded by how squarely its slope faces the sun.
const RIDGES = [
  { base: 432, amp: 118, rate: 0.08, lit: [118, 116, 118], shade: [30, 30, 36], seed: 0 },
  { base: 486, amp: 96, rate: 0.17, lit: [140, 137, 136], shade: [36, 36, 41], seed: 1 },
  { base: 540, amp: 62, rate: 0.32, lit: [164, 160, 156], shade: [44, 43, 48], seed: 2 },
];
function ridgeY(r, x) {
  const l = r.seed;
  return (
    r.base -
    Math.pow(Math.abs(Math.sin(x * 0.0041 + l * 3)), 1.35) * r.amp -
    Math.sin(x * 0.011 + l) * r.amp * 0.2 -
    Math.sin(x * 0.029 + l * 2) * r.amp * 0.05
  );
}
function ridges(c, cam) {
  const step = 6,
    x0 = Math.floor((VX0() - 30) / step) * step,
    x1 = VX1() + 30;
  for (const r of RIDGES) {
    const pts = [];
    for (let sx = x0; sx <= x1; sx += step) pts.push([sx, ridgeY(r, sx + cam * r.rate)]);
    path(c, [[x0, 640], ...pts, [x1, 640]], mix(r.shade, r.lit, 0.35));
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i],
        wx = (ax + bx) / 2 + cam * r.rate,
        // Light from the slope over a wide window, so faces shade smoothly.
        s = (ridgeY(r, wx + 28) - ridgeY(r, wx - 28)) / 56,
        light = clamp(0.42 - s * 1.7, 0, 1);
      path(
        c,
        [
          [ax - 0.4, ay],
          [bx + 0.4, by],
          [bx + 0.4, 640],
          [ax - 0.4, 640],
        ],
        mix(r.shade, r.lit, light),
      );
    }
    // Lower slopes fall into shade; sunlit crests catch a bright edge.
    c.save();
    c.beginPath();
    c.moveTo(x0, 640);
    pts.forEach(([x, y]) => c.lineTo(x, y));
    c.lineTo(x1, 640);
    c.closePath();
    c.clip();
    const fade = c.createLinearGradient(0, r.base - r.amp * 0.4, 0, r.base + 40);
    fade.addColorStop(0, `rgba(${r.shade.join(",")},0)`);
    fade.addColorStop(1, `rgba(${r.shade.join(",")},0.75)`);
    c.fillStyle = fade;
    c.fillRect(x0, r.base - r.amp, x1 - x0, 260);
    c.restore();
    c.lineWidth = 1.2;
    c.strokeStyle = `rgba(${r.lit.map((v) => Math.min(255, v + 70)).join(",")},0.5)`;
    c.beginPath();
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1],
        [bx, by] = pts[i];
      if (by < ay + 1) {
        c.moveTo(ax, ay);
        c.lineTo(bx, by);
      }
    }
    c.stroke();
  }
}
// The flat mare between the highlands and the road: shallow craters and the odd outpost.
function plain(c, cam) {
  const rate = 0.55,
    span = 90;
  const first = Math.floor((cam * rate + VX0()) / span) - 1,
    last = Math.ceil((cam * rate + VX1()) / span) + 1;
  for (let n = first; n < last; n++) {
    if (hash(n + 0.5) < 0.45) continue;
    const x = n * span + hash(n + 2.2) * 60 - cam * rate,
      y = 552 + hash(n + 4.1) * 22,
      rx = 8 + hash(n + 7.3) * 26 * ((y - 545) / 30),
      ry = rx * 0.16;
    ellipse(c, x, y, rx * 1.15, ry * 1.4, "rgba(200,195,186,0.22)");
    ellipse(c, x, y, rx, ry, "#2d2c32");
    ellipse(c, x + rx * 0.22, y + ry * 0.2, rx * 0.72, ry * 0.62, "#6f6c6c");
  }
  const outposts = 2600;
  for (
    let n = Math.floor((cam * 0.45 + VX0()) / outposts) - 1;
    n <= Math.ceil((cam * 0.45 + VX1()) / outposts);
    n++
  ) {
    if (hash(n + 33) < 0.35) continue;
    const x = n * outposts + 400 + hash(n + 34) * 900 - cam * 0.45,
      y = 560;
    c.fillStyle = "#3f3e44";
    c.fillRect(x - 40, y - 4, 92, 5);
    c.beginPath();
    c.arc(x, y - 4, 16, Math.PI, TAU);
    c.fillStyle = "#77757a";
    c.fill();
    c.beginPath();
    c.arc(x, y - 4, 16, Math.PI * 1.35, TAU);
    c.lineTo(x, y - 4);
    c.fillStyle = "#4a494f";
    c.fill();
    ellipse(c, x + 30, y - 6, 9, 6, "#6d6b70");
    c.fillStyle = "#86848a";
    c.fillRect(x + 46, y - 34, 2, 30);
    c.strokeStyle = "#86848a";
    c.lineWidth = 1.5;
    c.beginPath();
    c.arc(x + 47, y - 36, 7, Math.PI * 0.85, Math.PI * 1.9);
    c.stroke();
    if (Math.sin(cam * 0.02 + n) > 0.6) glow(c, x + 47, y - 34, 8, "255,90,80", 0.9);
  }
}
function pitHole(c, x, y, r) {
  // Ejecta rims rise above the surface on both sides.
  path(
    c,
    [
      [x - r - 30, y + 1],
      [x - r - 14, y - 5],
      [x - r - 2, y - 7],
      [x - r + 6, y + 2],
    ],
    "#bcb7ae",
  );
  path(
    c,
    [
      [x + r - 6, y + 2],
      [x + r + 2, y - 7],
      [x + r + 14, y - 5],
      [x + r + 30, y + 1],
    ],
    "#7b7873",
  );
  const bowl = [[x - r - 2, y - 7]];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI - (i / 12) * Math.PI;
    bowl.push([x + Math.cos(a) * (r - 2), y + 2 + Math.sin(a) * Math.min(62, r * 0.85)]);
  }
  bowl.push([x + r + 2, y - 7]);
  const deep = c.createLinearGradient(0, y - 6, 0, y + 80);
  deep.addColorStop(0, "#08080c");
  deep.addColorStop(1, "#020205");
  path(c, bowl, deep);
  // The far (right) inner wall faces the sun and is brightly lit; the near wall is in black shadow.
  const wall = c.createLinearGradient(x + r, y, x, y + 60);
  wall.addColorStop(0, "#c9c3b8");
  wall.addColorStop(0.55, "#7a756f");
  wall.addColorStop(1, "#2b2a2e");
  const d = Math.min(62, r * 0.85),
    lit = [[x + r + 2, y - 7]];
  for (let i = 0; i <= 6; i++) {
    const a = (i / 6) * Math.PI * 0.5;
    lit.push([x + Math.cos(a) * (r - 2), y + 2 + Math.sin(a) * d]);
  }
  // The shadow line curves across the floor from the near rim.
  for (let i = 6; i >= 0; i--) {
    const a = (i / 6) * Math.PI * 0.5;
    lit.push([x + Math.cos(a) * (r - 2) * 0.55 + r * 0.18, y + 2 + Math.sin(a) * d * 0.92]);
  }
  path(c, lit, wall);
  c.strokeStyle = "#e6e0d4";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(x - r - 30, y + 1);
  c.lineTo(x - r - 14, y - 5);
  c.lineTo(x - r - 2, y - 7);
  c.moveTo(x + r + 2, y - 7);
  c.lineTo(x + r - 8, y + 12);
  c.stroke();
  for (let k = 0; k < 8; k++) {
    const side = k % 2 ? 1 : -1,
      xx = x + side * (r + 12 + hash(k + x * 0.01) * 40),
      yy = y + hash(k * 3 + x * 0.01) * 6,
      s = 2 + hash(k + 7) * 4;
    rockChip(c, xx, yy, s);
  }
}
function rockChip(c, x, y, s) {
  path(c, [[x + s * 0.2, y], [x + s * 2.4, y + s * 0.2], [x + s * 1.2, y + s * 0.6]], "rgba(6,6,10,0.55)");
  path(c, [[x - s, y], [x - s * 0.4, y - s * 0.8], [x + s * 0.6, y - s * 0.7], [x + s, y]], "#9a958d");
  path(c, [[x - s * 0.4, y - s * 0.8], [x + s * 0.6, y - s * 0.7], [x - s * 0.1, y - s * 0.2]], "#c8c2b7");
}
function ground(c, g, cam) {
  const grad = c.createLinearGradient(0, 540, 0, H);
  grad.addColorStop(0, "#a8a39b");
  grad.addColorStop(0.12, "#8b8781");
  grad.addColorStop(0.5, "#5b5a5c");
  grad.addColorStop(1, "#2c2c33");
  const gx0 = Math.floor((VX0() - 10) / 8) * 8,
    gx1 = VX1() + 10,
    bottom = Math.max(H, view.y1 || H) + 30;
  const pts = [[gx0, bottom]];
  for (let sx = gx0; sx <= gx1; sx += 8) pts.push([sx, terrain(cam + sx)]);
  pts.push([gx1, bottom]);
  path(c, pts, grad);
  const pattern = regolith(c);
  if (pattern) {
    c.save();
    c.clip();
    c.translate(-(cam % 256), 0);
    c.fillStyle = pattern;
    c.fillRect(gx0 - 256, 530, gx1 - gx0 + 512, bottom - 530);
    c.restore();
  }
  // Craters pocking the foreground, smaller toward the horizon.
  const span = 130,
    first = Math.floor((cam + VX0()) / span) - 1,
    last = Math.ceil((cam + VX1()) / span) + 1;
  for (let n = first; n < last; n++) {
    if (hash(n * 1.7 + 0.3) < 0.35) continue;
    const wx = n * span + hash(n + 0.9) * 90,
      x = wx - cam,
      depth = hash(n + 5.5),
      y = terrain(wx) + 16 + depth * 96,
      k = 0.45 + depth * 0.9,
      rx = (7 + hash(n + 8.8) * 26) * k,
      ry = rx * (0.2 + depth * 0.12);
    ellipse(c, x, y, rx * 1.18, ry * 1.35, "rgba(214,208,196,0.25)");
    ellipse(c, x, y, rx, ry, "#2a292f");
    ellipse(c, x + rx * 0.24, y + ry * 0.16, rx * 0.74, ry * 0.68, "#6d6a68");
  }
  // Stones with lit tops and hard shadows.
  const first2 = Math.floor((cam + VX0()) / 44) - 1,
    last2 = Math.ceil((cam + VX1()) / 44) + 1;
  for (let n = first2; n < last2; n++)
    for (let j = 0; j < 4; j++) {
      const id = n * 13 + j,
        wx = n * 44 + hash(id) * 43,
        depth = hash(id + 700),
        y = terrain(wx) + 6 + depth * 110,
        s = (0.8 + hash(id + 101) * 3.2) * (0.5 + depth * 0.8);
      rockChip(c, wx - cam, y, s);
    }
  // Sunlit edge where the plain drops away out of sight.
  c.lineWidth = 2.5;
  c.strokeStyle = "#ddd7cb";
  c.beginPath();
  let drawing = false;
  for (let sx = Math.floor(VX0() / 6) * 6; sx <= VX1(); sx += 6) {
    const wx = cam + sx,
      y = terrain(wx),
      gap = g.obstacles.some(
        (o) =>
          !o.dead &&
          o.kind === "pit" &&
          pitParts(o).some(([dx, w]) => Math.abs(wx - o.x - dx) < w / 2 + 2),
      );
    if (gap) {
      drawing = false;
      continue;
    }
    drawing ? c.lineTo(sx, y) : c.moveTo(sx, y);
    drawing = true;
  }
  c.stroke();
  for (const o of g.obstacles) {
    if (o.dead || o.kind !== "pit" || Math.abs(o.x - cam - W / 2) > W + 300) continue;
    for (const [dx, w] of pitParts(o)) pitHole(c, o.x + dx - cam, terrain(o.x + dx), w / 2);
  }
  // A filled crater leaves a mound of rubble.
  for (const o of g.obstacles) {
    if (!o.filled || Math.abs(o.x - cam - W / 2) > W + 300) continue;
    const x = o.x - cam,
      y = terrain(o.x);
    ellipse(c, x, y + 2, o.width * 0.45, 7, "#6d6964");
    ellipse(c, x - 6, y, o.width * 0.32, 4, "#9a958c");
  }
  // Checkpoint beacons: lettered masts with a blinking lamp.
  for (
    let cp = Math.max(1, Math.floor((cam + VX0()) / 1000));
    cp <= Math.min(25, Math.ceil((cam + VX1()) / 1000));
    cp++
  ) {
    const x = cp * 1000 - cam,
      y = terrain(cp * 1000),
      passed = cp <= g.checkpoint;
    path(c, [[x + 4, y], [x + 70, y + 3], [x + 64, y + 6], [x, y + 3]], "rgba(6,6,10,0.5)");
    c.fillStyle = "#8f9299";
    c.fillRect(x - 2, y - 112, 5, 112);
    c.fillStyle = "#c9ccd2";
    c.fillRect(x - 2, y - 112, 2, 112);
    path(
      c,
      [
        [x + 3, y - 110],
        [x + 50, y - 110],
        [x + 50, y - 76],
        [x + 3, y - 76],
      ],
      passed ? "#cfe9d6" : "#e8d9a2",
      "#5b5a52",
    );
    text(c, String.fromCharCode(65 + cp), x + 26, y - 86, 21, "#24262e", "center", 700);
    path(c, [[x - 12, y], [x - 6, y - 8], [x + 8, y - 8], [x + 14, y]], "#77757a");
    const on = Math.sin(g.time * 5 + cp) > 0;
    ellipse(c, x + 0.5, y - 117, 4, 4, on ? (passed ? "#8fffc2" : "#ffcf7a") : "#555");
    if (on) {
      c.save();
      c.globalCompositeOperation = "lighter";
      glow(c, x + 0.5, y - 117, 22, passed ? "120,255,180" : "255,200,110", 0.7);
      c.restore();
    }
  }
}
// Dark boulders right in front of the lens give the road depth.
function foreground(c, cam) {
  const rate = 1.4,
    span = 330;
  for (
    let n = Math.floor((cam * rate + VX0()) / span) - 1;
    n <= Math.ceil((cam * rate + VX1()) / span) + 1;
    n++
  ) {
    if (hash(n + 77) < 0.5) continue;
    const x = n * span + hash(n + 78) * 200 - cam * rate,
      y = 690 + hash(n + 79) * 12,
      s = 26 + hash(n + 80) * 34;
    path(
      c,
      [
        [x - s, y + 30],
        [x - s * 0.9, y - s * 0.3],
        [x - s * 0.35, y - s * 0.7],
        [x + s * 0.4, y - s * 0.6],
        [x + s, y - s * 0.1],
        [x + s * 1.1, y + 30],
      ],
      "#1c1c22",
    );
    path(
      c,
      [
        [x - s * 0.9, y - s * 0.3],
        [x - s * 0.35, y - s * 0.7],
        [x + s * 0.1, y - s * 0.62],
        [x - s * 0.5, y - s * 0.2],
      ],
      "#3c3b40",
    );
  }
}
function castShadow(c, x, y, w, h) {
  // Long, hard shadows reaching right, away from the low sun.
  path(
    c,
    [
      [x - w * 0.35, y],
      [x + w * 0.45 + h * 1.5, y + 2],
      [x + w * 0.3 + h * 1.3, y + 6],
      [x - w * 0.3, y + 4],
    ],
    "rgba(4,4,9,0.62)",
  );
}
function rockShape(o) {
  const r = o.width * 0.52,
    h = o.height,
    n = 9,
    pts = [[-r, 0]];
  for (let i = 1; i < n; i++) {
    const a = Math.PI - (i / n) * Math.PI,
      j = 0.78 + hash(i * 7.3 + (o.homeX ?? o.x)) * 0.3;
    pts.push([Math.cos(a) * r * j, -Math.sin(a) * h * j]);
  }
  pts.push([r, 0]);
  return pts;
}
function hitFlash(c, o, draw) {
  if (!(o.hit > 0)) return;
  c.save();
  c.globalAlpha = clamp(o.hit / 0.12, 0, 1) * 0.7;
  draw("#fff4e0");
  c.restore();
}
function rock(c, o, x, y) {
  const pts = rockShape(o),
    h = o.height,
    r = o.width * 0.52;
  castShadow(c, x, y, o.width, h);
  c.save();
  c.translate(x, y);
  const body = c.createLinearGradient(-r, -h, r * 0.6, 0);
  body.addColorStop(0, "#d6d0c4");
  body.addColorStop(0.45, "#9c968d");
  body.addColorStop(1, "#4e4c50");
  path(c, pts, body);
  // Facets turned from the sun sit in deep shade.
  c.save();
  path(c, pts);
  c.clip();
  path(
    c,
    [
      [r * 0.1, -h * 1.2],
      [r * 1.3, -h * 1.2],
      [r * 1.3, 4],
      [-r * 0.2, 4],
      [-r * 0.05, -h * 0.45],
    ],
    "rgba(18,18,24,0.72)",
  );
  path(
    c,
    [
      [-r * 0.8, -h * 0.5],
      [-r * 0.35, -h * 0.95],
      [0, -h * 0.75],
      [-r * 0.45, -h * 0.35],
    ],
    "rgba(255,250,240,0.25)",
  );
  c.restore();
  c.strokeStyle = "rgba(240,235,225,0.55)";
  c.lineWidth = 1.5;
  c.beginPath();
  pts.slice(0, 6).forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.stroke();
  if (o.maxHp > 1 && o.hp < o.maxHp) {
    c.strokeStyle = "#1b1a20";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-r * 0.2, -h * 0.85);
    c.lineTo(r * 0.05, -h * 0.5);
    c.lineTo(-r * 0.1, -h * 0.25);
    c.lineTo(r * 0.15, -2);
    c.stroke();
  }
  hitFlash(c, o, (col) => path(c, pts, col));
  c.restore();
}
function boulder(c, o, x, y) {
  const r = 25,
    cy = y - r;
  castShadow(c, x, y, 50, 40);
  c.save();
  c.translate(x, cy);
  const body = c.createRadialGradient(-r * 0.45, -r * 0.45, 2, 0, 0, r * 1.05);
  body.addColorStop(0, "#d9d3c7");
  body.addColorStop(0.55, "#8e8982");
  body.addColorStop(1, "#2e2d33");
  ellipse(c, 0, 0, r, r * 0.96, body);
  c.save();
  c.beginPath();
  c.ellipse(0, 0, r, r * 0.96, 0, 0, TAU);
  c.clip();
  c.rotate(o.spin ?? 0);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.9 + 0.4,
      d = r * (0.25 + hash(i + 3) * 0.55),
      s = 2.5 + hash(i + 8) * 4;
    ellipse(c, Math.cos(a) * d, Math.sin(a) * d, s, s * 0.8, "rgba(30,30,36,0.55)");
    ellipse(c, Math.cos(a) * d + 1, Math.sin(a) * d + 1, s * 0.7, s * 0.55, "rgba(200,195,185,0.35)");
  }
  c.restore();
  if (o.hp < o.maxHp) {
    c.strokeStyle = "#16151a";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-6, -r + 3);
    c.lineTo(2, -6);
    c.lineTo(-3, 6);
    c.stroke();
  }
  hitFlash(c, o, (col) => ellipse(c, 0, 0, r, r, col));
  c.restore();
  if (o.rolling) {
    for (let i = 0; i < 5; i++) {
      const age = (lastTime * 2 + i / 5) % 1;
      c.fillStyle = `rgba(170,164,155,${(1 - age) * 0.4})`;
      c.fillRect(x + 20 + age * 30, y - 4 - Math.sin(age * Math.PI) * 18, 2.5, 2.5);
    }
  }
}
let lastTime = 0;
function mine(c, o, x, y, t) {
  const raise = o.kind === "popmine" ? (o.raised ?? 0) : 1;
  if (raise <= 0) {
    // Buried: only a small disturbed mound and a faint glint give it away.
    ellipse(c, x, y + 1, 16, 4, "#8d8982");
    ellipse(c, x - 3, y, 9, 2.5, "#aca79f");
    if (Math.sin(t * 2 + o.x) > 0.96) ellipse(c, x + 2, y - 1, 1.5, 1.5, "#ffe0d0");
    return;
  }
  const lift = (1 - raise) * 22;
  c.save();
  c.beginPath();
  c.rect(x - 60, y - 80, 120, 80.5);
  c.clip();
  c.translate(x, y + lift);
  castShadow(c, 0, 0, o.width, 14);
  const w = o.width * 0.5;
  const shell = c.createLinearGradient(-w, -20, w, 0);
  shell.addColorStop(0, "#9ea1a8");
  shell.addColorStop(0.5, "#575a63");
  shell.addColorStop(1, "#24252c");
  c.beginPath();
  c.ellipse(0, -2, w, 16, 0, Math.PI, TAU);
  c.fillStyle = shell;
  c.fill();
  ellipse(c, 0, -2, w * 1.1, 4, "#3a3b42");
  c.strokeStyle = "#7d8088";
  c.lineWidth = 2;
  for (const a of [-0.9, -0.45, 0, 0.45, 0.9]) {
    c.beginPath();
    c.moveTo(Math.sin(a) * w * 0.9, -2 - Math.cos(a) * 14);
    c.lineTo(Math.sin(a) * w * 1.2, -2 - Math.cos(a) * 19);
    c.stroke();
  }
  const on = Math.sin(t * (o.kind === "popmine" ? 18 : 9)) > 0;
  ellipse(c, 0, -15, 4, 3, on ? "#ff5a55" : "#5c2630");
  if (on) {
    c.globalCompositeOperation = "lighter";
    glow(c, 0, -15, 16, "255,70,60", 0.8);
  }
  c.restore();
}
function tank(c, o, x, y, t) {
  castShadow(c, x, y, 90, 50);
  c.save();
  c.translate(x, y - 23);
  // Tracks with moving links.
  c.fillStyle = "#1d1f26";
  c.beginPath();
  c.roundRect(-43, 3, 86, 21, 10);
  c.fill();
  c.strokeStyle = "#4b4e57";
  c.lineWidth = 2;
  const shift = (t * 14) % 8;
  for (let i = -44 + shift; i < 44; i += 8) {
    c.beginPath();
    c.moveTo(i, 4);
    c.lineTo(i, 6);
    c.moveTo(i, 21);
    c.lineTo(i, 23);
    c.stroke();
  }
  for (let i = -3; i <= 3; i++) {
    ellipse(c, i * 11.5, 14, 6, 6, "#6a6f78");
    ellipse(c, i * 11.5 - 1, 13, 3, 3, "#9aa0a8");
  }
  const hull = c.createLinearGradient(0, -18, 0, 4);
  hull.addColorStop(0, "#9aa69b");
  hull.addColorStop(1, "#3f4a46");
  path(c, [[-36, 4], [-26, -16], [22, -16], [36, 4]], hull);
  path(c, [[8, -16], [22, -16], [36, 4], [16, 4]], "rgba(10,12,16,0.45)");
  c.fillStyle = "#d3d9c8";
  c.fillRect(-26, -16, 30, 2);
  // Turret and barrel aimed back at the buggy.
  const recoil = o.fired && t - o.fired < 0.15 ? 5 * (1 - (t - o.fired) / 0.15) : 0;
  c.fillStyle = "#7a877f";
  c.fillRect(-46 + recoil, -22, 36, 6);
  c.fillStyle = "#c2cbbb";
  c.fillRect(-46 + recoil, -22, 36, 1.5);
  const tur = c.createLinearGradient(-15, -34, 15, -16);
  tur.addColorStop(0, "#b4c0b2");
  tur.addColorStop(1, "#46524d");
  c.fillStyle = tur;
  c.beginPath();
  c.roundRect(-16, -32, 32, 16, 5);
  c.fill();
  ellipse(c, -8, -25, 3.5, 3.5, Math.sin(t * 6) > 0 ? "#ff6b5e" : "#6e2a2a");
  c.fillStyle = "#8a948d";
  c.fillRect(8, -44, 2, 13);
  if (o.fired && t - o.fired < 0.09) {
    c.globalCompositeOperation = "lighter";
    glow(c, -50, -19, 26, "255,200,120", 1);
    c.globalCompositeOperation = "source-over";
  }
  hitFlash(c, o, (col) => path(c, [[-36, 4], [-26, -16], [22, -16], [36, 4]], col));
  c.restore();
}
function hazard(c, o, cam, t) {
  const x = o.x - cam,
    y = terrain(o.x);
  if (x < VX0() - 150 || x > VX1() + 150) return;
  if (o.kind === "tank") tank(c, o, x, y, t);
  else if (o.kind === "mine" || o.kind === "popmine") mine(c, o, x, y, t);
  else if (o.kind === "boulder") boulder(c, o, x, y);
  else rock(c, o, x, y);
}
function wheel(c, x, y, a, r = 19) {
  c.save();
  c.translate(x, y);
  // Woven-wire tyre with metal tread chevrons.
  ellipse(c, 0, 0, r, r, "#26272d");
  c.strokeStyle = "#5d6068";
  c.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    c.beginPath();
    c.arc(0, 0, r - 2 - i * 2.5, 0, TAU);
    c.stroke();
  }
  c.rotate(a);
  c.strokeStyle = "#b8bcc3";
  c.lineWidth = 2;
  for (let i = 0; i < 14; i++) {
    const q = (i * TAU) / 14;
    c.beginPath();
    c.moveTo(Math.cos(q - 0.13) * (r - 5), Math.sin(q - 0.13) * (r - 5));
    c.lineTo(Math.cos(q) * (r - 1.5), Math.sin(q) * (r - 1.5));
    c.lineTo(Math.cos(q + 0.13) * (r - 5), Math.sin(q + 0.13) * (r - 5));
    c.stroke();
  }
  const hub = c.createRadialGradient(-3, -3, 1, 0, 0, 10);
  hub.addColorStop(0, "#eef1f2");
  hub.addColorStop(1, "#6b7480");
  ellipse(c, 0, 0, 9.5, 9.5, hub);
  c.strokeStyle = "#3d4550";
  c.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const q = i * TAU * 0.2;
    c.beginPath();
    c.moveTo(Math.cos(q) * 3, Math.sin(q) * 3);
    c.lineTo(Math.cos(q) * 9, Math.sin(q) * 9);
    c.stroke();
  }
  ellipse(c, 0, 0, 3, 3, "#2a2f38");
  c.rotate(-a);
  // Sun-side rim highlight, shaded underside.
  c.strokeStyle = "rgba(255,250,240,0.4)";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, r - 0.5, Math.PI * 0.95, Math.PI * 1.6);
  c.stroke();
  c.restore();
}
export function buggy(c, g, cam) {
  const p = g.player,
    x = p.x - cam,
    ground = terrain(p.x),
    base = ground - p.y;
  if (g.state === "crashing" || g.state === "over") return;
  // Hard shadow on the ground, sliding right and shrinking with height.
  const lift = p.y;
  const sw = clamp(70 - lift * 0.18, 28, 70);
  path(
    c,
    [
      [x - sw + 14 + lift * 0.55, ground + 1],
      [x + sw + 36 + lift * 0.55, ground + 2],
      [x + sw + 26 + lift * 0.55, ground + 6],
      [x - sw + 10 + lift * 0.55, ground + 5],
    ],
    `rgba(4,4,9,${clamp(0.66 - lift * 0.003, 0.2, 0.66)})`,
  );
  // Wheel dust: on the Moon it flies in clean ballistic arcs and drops, with no billowing.
  if (p.grounded && p.speed > 150) {
    for (let w = 0; w < 2; w++)
      for (let i = 0; i < 12; i++) {
        const seed = i + w * 31,
          age = (g.time * 2.4 + hash(seed) + i / 12) % 1,
          vx = -(70 + hash(seed + 1) * 90) * (p.speed / 300),
          vy = -(55 + hash(seed + 2) * 85) * (p.speed / 330),
          T = age * 0.95,
          px = x + (w ? -43 : 0) - 16 + vx * T,
          py = ground - 2 + vy * T + 0.5 * 260 * T * T;
        if (py > ground + 2) continue;
        c.fillStyle = `rgba(190,184,174,${(1 - age) * 0.55})`;
        c.fillRect(px, py, 2.2, 2.2);
      }
  }
  c.save();
  c.translate(x, base - 39 + p.suspension);
  const pitch = p.grounded
    ? Math.atan2(terrain(p.x + 48) - terrain(p.x - 48), 96) * 0.6
    : clamp(-p.vy * 0.00032, -0.13, 0.15);
  c.rotate(pitch);
  if (p.invulnerable > 0 && Math.sin(g.time * 20) < 0) c.globalAlpha = 0.55;
  // Far-side wheels and suspension arms behind the body.
  for (const xx of [-43, 0, 43]) {
    ellipse(c, xx - 5, 15, 16, 16, "#1b1c22");
    c.strokeStyle = "#8c939b";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(xx - 8, -2);
    c.lineTo(xx, 19 - p.suspension * 0.5);
    c.lineTo(xx + 10, -2);
    c.stroke();
    c.strokeStyle = "#e0b040";
    c.lineWidth = 1.5;
    c.beginPath();
    for (let k = 0; k < 5; k++) c.lineTo(xx + 3 + (k % 2 ? 3 : -3), -1 + k * 3.4);
    c.stroke();
  }
  // Rear mast with a dish antenna.
  c.strokeStyle = "#a9afb6";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-50, -12);
  c.lineTo(-50, -48);
  c.stroke();
  c.save();
  c.translate(-50, -52);
  c.rotate(-0.5 + Math.sin(g.time * 0.7) * 0.15);
  c.beginPath();
  c.ellipse(0, 0, 13, 4.5, 0, 0, Math.PI);
  c.fillStyle = "#e9ecef";
  c.fill();
  c.strokeStyle = "#7a8189";
  c.lineWidth = 1;
  c.stroke();
  c.beginPath();
  c.moveTo(0, 1);
  c.lineTo(0, 8);
  c.stroke();
  c.restore();
  const paint = c.createLinearGradient(0, -44, 0, 14);
  paint.addColorStop(0, "#ffd0d2");
  paint.addColorStop(0.25, "#ef93aa");
  paint.addColorStop(0.6, "#c0577f");
  paint.addColorStop(1, "#5f2848");
  const hull = [
    [-67, -5],
    [-54, -18],
    [-25, -21],
    [-16, -43],
    [21, -43],
    [34, -20],
    [61, -14],
    [72, 1],
    [62, 13],
    [-61, 13],
  ];
  path(c, hull, paint, "#ffc6cf");
  // Specular sweep along the upper body.
  path(c, [[-52, -16], [-25, -19], [34, -18], [60, -12], [58, -9], [-50, -12]], "rgba(255,240,245,0.45)");
  c.strokeStyle = "rgba(70,20,45,0.6)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-30, -18);
  c.lineTo(-30, 10);
  c.moveTo(38, -17);
  c.lineTo(38, 10);
  c.moveTo(-61, 2);
  c.lineTo(66, 2);
  c.stroke();
  // Gold thermal foil over the rear equipment bay.
  const foil = c.createLinearGradient(-58, -10, -34, 6);
  foil.addColorStop(0, "#fff0a8");
  foil.addColorStop(0.4, "#d6a033");
  foil.addColorStop(0.7, "#f4d27a");
  foil.addColorStop(1, "#8c5d17");
  c.fillStyle = foil;
  c.fillRect(-58, -9, 25, 13);
  c.strokeStyle = "rgba(120,80,20,0.7)";
  for (let i = 0; i < 4; i++) {
    c.beginPath();
    c.moveTo(-58 + i * 7 + 3, -9);
    c.lineTo(-58 + i * 7, 4);
    c.stroke();
  }
  // Forward cannon and overhead turret.
  const heat = g.overheated ? 1 : g.heat;
  c.fillStyle = "#4b5563";
  c.fillRect(48, 9, 34, 9);
  c.fillStyle = "#c9d3da";
  c.fillRect(52, 9, 26, 2);
  c.fillStyle = heat > 0.5 ? `rgb(${Math.round(120 + heat * 135)},${Math.round(70 + (1 - heat) * 80)},60)` : "#2a3340";
  c.fillRect(78, 10, 6, 7);
  c.fillStyle = "#87919c";
  c.fillRect(0, -63, 9, 23);
  c.fillStyle = "#d5dade";
  c.fillRect(0, -63, 2.5, 23);
  c.fillStyle = heat > 0.5 ? `rgb(${Math.round(120 + heat * 135)},${Math.round(70 + (1 - heat) * 80)},60)` : "#e2e5dc";
  c.fillRect(-2, -66, 13, 5);
  if (g.power.spread > 0) {
    c.fillStyle = "#7dffb5";
    c.fillRect(-6, -58, 4, 10);
    c.fillRect(11, -58, 4, 10);
  }
  // Canopy with the driver's helmet and a sky reflection.
  const glass = c.createLinearGradient(-12, -42, 27, -15);
  glass.addColorStop(0, "#d8f4ff");
  glass.addColorStop(0.35, "#5d8fb0");
  glass.addColorStop(1, "#0d1830");
  path(c, [[-12, -39], [17, -39], [27, -20], [-19, -20]], glass, "#ffe8dc");
  ellipse(c, 6, -27, 7, 7, "rgba(240,240,236,0.85)");
  ellipse(c, 8, -27, 4.5, 3.5, "rgba(230,170,60,0.9)");
  path(c, [[-9, -36], [-3, -36], [-10, -23], [-15, -23]], "rgba(255,255,255,0.55)");
  c.strokeStyle = "#ffc6cf";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(4, -40);
  c.lineTo(4, -20);
  c.stroke();
  path(c, [[-66, 8], [68, 8], [61, 17], [-60, 17]], "#30343e", "#9da3ab");
  c.fillStyle = "#fff8de";
  c.fillRect(63, -8, 8, 5);
  c.fillStyle = "#ff6a5c";
  c.fillRect(-66, -7, 5, 6);
  text(c, "09", 22, 3, 12, "#ffeef0", "center", 700);
  for (const xx of [-43, 0, 43]) {
    const wy = p.grounded ? terrain(p.x + xx) - terrain(p.x) + 20 - p.suspension : 20;
    wheel(c, xx, wy, p.wheel);
  }
  if (g.muzzle > 0) {
    const k = g.muzzle / 0.06;
    c.globalCompositeOperation = "lighter";
    glow(c, 88, 13.5, 26 * k + 6, "255,230,160", 0.95);
    glow(c, 4.5, -70, 22 * k + 6, "190,255,230", 0.95);
    c.globalCompositeOperation = "source-over";
  }
  if (g.shield) {
    const pulse = 0.55 + Math.sin(g.time * 6) * 0.15;
    c.beginPath();
    c.ellipse(4, -18, 96, 62, 0, 0, TAU);
    c.fillStyle = `rgba(120,220,255,${pulse * 0.1})`;
    c.fill();
    c.strokeStyle = `rgba(150,235,255,${pulse})`;
    c.lineWidth = 2;
    c.stroke();
    c.strokeStyle = `rgba(220,250,255,${pulse * 0.6})`;
    c.beginPath();
    c.ellipse(4, -18, 96, 62, 0, Math.PI * 1.05 + g.time, Math.PI * 1.35 + g.time);
    c.stroke();
  }
  c.restore();
}
const UFO_COLORS = {
  scout: ["#9cf2ce", "120,255,200"],
  crater: ["#ffad8a", "255,150,110"],
  diver: ["#ff8cc8", "255,110,190"],
};
function saucer(c, u, g, x) {
  const [accent, rgb] = UFO_COLORS[u.kind] ?? UFO_COLORS.scout,
    y = u.y,
    big = u.kind === "crater" ? 1.12 : 1;
  c.save();
  c.translate(x, y);
  c.scale(big, big);
  c.rotate(Math.cos(g.time * 2 + u.phase) * 0.07);
  c.save();
  c.globalCompositeOperation = "lighter";
  const charging = u.charge > 0;
  glow(c, 0, 14, charging ? 50 : 34, charging ? "255,230,180" : rgb, charging ? 0.7 : 0.35);
  c.restore();
  // Underside, rim and upper hull in brushed metal.
  const under = c.createLinearGradient(0, 0, 0, 14);
  under.addColorStop(0, "#5e6672");
  under.addColorStop(1, "#1c2028");
  c.beginPath();
  c.ellipse(0, 3, 30, 10, 0, 0, Math.PI);
  c.fillStyle = under;
  c.fill();
  ellipse(c, 0, 12, 12, 3.5, charging && Math.sin(g.time * 26) > 0 ? "#fff3ca" : accent);
  const top = c.createLinearGradient(-30, -14, 30, 4);
  top.addColorStop(0, "#eef1f4");
  top.addColorStop(0.45, "#9aa3ae");
  top.addColorStop(1, "#3a414c");
  path(c, [[-38, 2], [-24, -8], [-12, -13], [12, -13], [24, -8], [38, 2], [24, 5], [-24, 5]], top);
  c.strokeStyle = "rgba(20,24,30,0.6)";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(-38, 2);
  c.lineTo(38, 2);
  c.stroke();
  // Running lights circle the rim.
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + g.time * 3,
      lx = Math.cos(a) * 33,
      front = Math.sin(a) > 0;
    if (!front) continue;
    ellipse(c, lx, 3, 2.2, 1.6, accent);
  }
  const dome = c.createRadialGradient(-5, -20, 1, 0, -12, 18);
  dome.addColorStop(0, "#ffffff");
  dome.addColorStop(0.3, accent);
  dome.addColorStop(1, "#14213a");
  c.beginPath();
  c.ellipse(0, -11, 15, 13, 0, Math.PI, TAU);
  c.fillStyle = dome;
  c.fill();
  c.restore();
}
function diver(c, u, g, x) {
  const [accent, rgb] = UFO_COLORS.diver,
    k = u.dive ? Math.cos(Math.PI * u.dive) : 1;
  c.save();
  c.translate(x, u.y);
  c.rotate(u.dive ? -0.6 * Math.sin(Math.PI * u.dive) * Math.sign(k || 1) : 0);
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, 30, 0, 30, rgb, 0.6);
  c.restore();
  const hull = c.createLinearGradient(0, -14, 0, 12);
  hull.addColorStop(0, "#f2e6ee");
  hull.addColorStop(0.5, "#9a7d93");
  hull.addColorStop(1, "#3a2638");
  path(c, [[-34, 0], [-8, -12], [24, -9], [32, 0], [24, 9], [-8, 12]], hull);
  path(c, [[-6, -11], [8, -26], [18, -9]], "#6c4d68");
  path(c, [[-6, 11], [8, 24], [18, 9]], "#4a3248");
  path(c, [[-28, 0], [-10, -6], [-2, 0], [-10, 6]], "#ffd6ec");
  ellipse(c, 30, 0, 4, 6, accent);
  c.restore();
}
function carrier(c, u, g, x) {
  const y = u.y;
  c.save();
  c.translate(x, y);
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, -118, 12, 40, "255,150,90", 0.7);
  glow(c, 118, 12, 40, "255,150,90", 0.7);
  glow(c, 0, 40, 70, "255,170,110", u.fireIn < 0.5 ? 0.6 : 0.2);
  c.restore();
  const hull = c.createLinearGradient(0, -46, 0, 34);
  hull.addColorStop(0, "#d8dde3");
  hull.addColorStop(0.35, "#8a929d");
  hull.addColorStop(1, "#262b33");
  const shape = [
    [-150, 6],
    [-118, -20],
    [-60, -30],
    [-36, -48],
    [36, -48],
    [60, -30],
    [118, -20],
    [150, 6],
    [110, 26],
    [40, 34],
    [-40, 34],
    [-110, 26],
  ];
  path(c, shape, hull, "#c9d0d8");
  path(c, [[36, -48], [60, -30], [118, -20], [150, 6], [110, 26], [40, 34], [20, -46]], "rgba(8,10,16,0.4)");
  c.strokeStyle = "rgba(20,24,32,0.55)";
  c.lineWidth = 1;
  c.beginPath();
  for (const xx of [-90, -60, -30, 0, 30, 60, 90]) {
    c.moveTo(xx, -26);
    c.lineTo(xx + 4, 28);
  }
  c.moveTo(-140, 6);
  c.lineTo(140, 6);
  c.stroke();
  for (let i = 0; i < 9; i++) {
    const on = Math.sin(g.time * 2 + i * 1.3) > -0.4;
    c.fillStyle = on ? "#ffe7b0" : "#3c3a3a";
    c.fillRect(-56 + i * 13, -24, 6, 3);
  }
  // Engine pods and the bomb bay.
  for (const s of [-1, 1]) {
    const pod = c.createLinearGradient(0, -6, 0, 26);
    pod.addColorStop(0, "#b4bcc6");
    pod.addColorStop(1, "#30353e");
    c.fillStyle = pod;
    c.beginPath();
    c.roundRect(s * 118 - 22, -4, 44, 26, 10);
    c.fill();
    ellipse(c, s * 118, 22, 14, 4, "#ffb070");
  }
  ellipse(c, 0, 30, 32, 6, u.fireIn < 0.5 ? "#ffcf8a" : "#552d1e");
  c.fillStyle = "#dc4c3e";
  c.fillRect(-4, -56, 8, 8);
  if (Math.sin(g.time * 8) > 0) {
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(c, 0, -52, 16, "255,80,70", 0.9);
    c.restore();
  }
  if (u.hit > 0) {
    c.globalAlpha = clamp(u.hit / 0.12, 0, 1) * 0.6;
    path(c, shape, "#fff4e4");
  }
  c.restore();
}
function ufo(c, u, g, cam) {
  if (!u.alive) return;
  const x = g.player.x + u.offset - cam;
  if (u.kind === "carrier") carrier(c, u, g, x);
  else if (u.kind === "diver") diver(c, u, g, x);
  else saucer(c, u, g, x);
}
const PICKUP = {
  shield: ["S", "130,225,255", "#bdeeff"],
  rapid: ["R", "255,200,110", "#ffe2a8"],
  spread: ["W", "130,255,170", "#c4ffd8"],
};
function pickup(c, k, g, cam) {
  const [letter, rgb, light] = PICKUP[k.kind],
    x = k.x - cam,
    bob = k.grounded ? Math.sin(g.time * 4 + k.id) * 2 : 0,
    y = k.y + bob;
  if (k.grounded) path(c, [[x - 10, terrain(k.x)], [x + 30, terrain(k.x) + 2], [x + 22, terrain(k.x) + 5], [x - 12, terrain(k.x) + 4]], "rgba(4,4,9,0.5)");
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, x, y, 34 + Math.sin(g.time * 6) * 4, rgb, 0.55);
  c.restore();
  c.save();
  c.translate(x, y);
  if (!k.grounded) c.rotate(g.time * 3);
  const body = c.createLinearGradient(-12, -12, 12, 12);
  body.addColorStop(0, "#f4f6f8");
  body.addColorStop(1, "#5b6470");
  c.fillStyle = body;
  c.beginPath();
  c.roundRect(-12, -12, 24, 24, 6);
  c.fill();
  c.strokeStyle = light;
  c.lineWidth = 2;
  c.stroke();
  c.rotate(k.grounded ? 0 : -g.time * 3);
  text(c, letter, 0, 5, 14, "#14202c", "center", 700);
  c.restore();
}
function projectiles(c, g, cam) {
  for (const b of g.bombs) {
    const x = b.x - cam;
    c.save();
    c.globalCompositeOperation = "lighter";
    if (b.ground) {
      glow(c, x, b.y, 18, "255,190,120", 0.7);
      c.strokeStyle = "rgba(255,190,120,0.55)";
      c.lineWidth = 4;
      c.beginPath();
      c.moveTo(x, b.y);
      c.lineTo(x + 34, b.y);
      c.stroke();
      c.restore();
      ellipse(c, x, b.y, 7, 3, "#fff2d6");
      continue;
    }
    glow(c, x, b.y, 26, b.crater ? "255,140,90" : "255,210,140", 0.75);
    c.strokeStyle = b.crater ? "rgba(255,140,100,0.6)" : "rgba(255,220,160,0.6)";
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x - b.vx * 0.08, b.y - b.vy * 0.1);
    c.lineTo(x, b.y);
    c.stroke();
    c.restore();
    ellipse(c, x, b.y, 4.5, 6.5, "#fff6e0");
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  for (const s of g.shots) {
    const x = s.x - cam,
      up = s.vy !== 0;
    c.strokeStyle = up ? "rgba(120,255,210,0.28)" : "rgba(255,220,140,0.28)";
    c.lineWidth = 10;
    c.beginPath();
    c.moveTo(x - s.vx * 0.018, s.y - s.vy * 0.018);
    c.lineTo(x, s.y);
    c.stroke();
    c.strokeStyle = up ? "#d9fff2" : "#fff1cf";
    c.lineWidth = 3;
    c.stroke();
  }
  c.restore();
}
function effects(c, g, cam) {
  for (const p of g.particles) {
    const a = clamp(p.life * 1.7, 0, 1);
    if (p.kind === "dust") {
      c.fillStyle = p.color;
      c.globalAlpha = a * 0.8;
      c.fillRect(p.x - cam, p.y, p.size, p.size);
    } else if (p.kind === "debris") {
      c.globalAlpha = a;
      c.save();
      c.translate(p.x - cam, p.y);
      c.rotate(p.life * 9);
      path(c, [[-p.size, -p.size * 0.4], [p.size * 0.6, -p.size * 0.7], [p.size, p.size * 0.5], [-p.size * 0.3, p.size * 0.6]], "#4f4d52");
      c.restore();
    }
  }
  c.globalAlpha = 1;
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const p of g.particles) {
    if (p.kind === "dust" || p.kind === "debris") continue;
    c.globalAlpha = clamp(p.life * 1.7, 0, 1);
    c.fillStyle = p.color;
    c.fillRect(p.x - cam - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.7);
  }
  c.globalAlpha = 1;
  for (const f of g.flashes) {
    const k = f.life / f.max,
      x = f.x - cam;
    glow(c, x, f.y, f.r * (1.2 - k * 0.3), "255,236,200", k * 0.9);
    const ring = f.r * (0.4 + (1 - k) * 1.6);
    c.strokeStyle = `rgba(255,225,180,${k * k * 0.35})`;
    c.lineWidth = 1.5;
    c.beginPath();
    c.ellipse(x, f.y, ring, ring * 0.35, 0, 0, TAU);
    c.stroke();
  }
  c.restore();
}
function vignette(c) {
  const v = c.createRadialGradient(W / 2, H * 0.5, 380, W / 2, H * 0.5, 900);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.45)");
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
}
function bar(c, x, y, w, h, k, fill, back = "#1b2337") {
  c.fillStyle = back;
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.fill();
  if (k <= 0) return;
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, Math.max(h, w * clamp(k, 0, 1)), h, h / 2);
  c.fill();
}
function hud(c, g, best) {
  c.fillStyle = "#050913e0";
  c.fillRect(0, 0, W, 86);
  c.strokeStyle = "#b6afc030";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, 85.5);
  c.lineTo(W, 85.5);
  c.stroke();
  text(c, "MOON / PATROL", 30, 30, 13, "#e4b5c5");
  text(
    c,
    `CIRCUIT ${String(g.round).padStart(2, "0")}   /   ${g.difficulty.toUpperCase()}`,
    30,
    56,
    10,
    "#a8a9c3",
  );
  text(c, "SCORE", 330, 29, 10, "#9fabc0");
  text(c, String(g.score).padStart(6, "0"), 330, 60, 27, "#f4edda");
  text(c, "YOUR BEST", 520, 29, 10, "#9fabc0");
  text(c, best.toLocaleString(), 520, 57, 21, "#d6c8e4");
  text(c, "PATROL CARS", 690, 29, 10, "#9fabc0");
  for (let i = 0; i < Math.min(g.lives, 7); i++) {
    const lx = 694 + i * 30;
    path(c, [[lx, 46], [lx + 4, 39], [lx + 15, 39], [lx + 22, 46], [lx + 22, 52], [lx, 52]], "#e79ab4");
    ellipse(c, lx + 6, 54, 3, 3, "#c9d3d9");
    ellipse(c, lx + 17, 54, 3, 3, "#c9d3d9");
  }
  if (g.shield) {
    text(c, "SHIELD", 694 + Math.min(g.lives, 7) * 30 + 8, 52, 10, "#9fe9ff", "left", 700);
  }
  text(c, "CANNON HEAT", 930, 29, 10, "#9fabc0");
  const hot = g.overheated;
  bar(
    c,
    930,
    40,
    130,
    9,
    g.power.rapid > 0 ? 1 : g.heat,
    g.power.rapid > 0 ? "#ffd28a" : hot ? (Math.sin(g.time * 20) > 0 ? "#ff5c4d" : "#8a2a22") : g.heat > 0.7 ? "#ff9b5e" : "#7fe0c0",
  );
  text(c, g.power.rapid > 0 ? "RAPID · COOLED" : hot ? "OVERHEATED" : "READY", 930, 66, 10, hot ? "#ff8a7a" : "#a9b8c9");
  text(c, `${Math.round(g.player.speed * 0.28)}`, W - 28, 52, 24, "#e0ecec", "right", 700);
  text(c, "KM/H", W - 28, 68, 9, "#9fabc0", "right");
  // Active power-ups as chips in the lower left of the field.
  let chip = 24;
  for (const [key, label, color] of [
    ["rapid", "RAPID", "#ffd28a"],
    ["spread", "SPREAD", "#9dffc4"],
  ]) {
    const left = g.power[key];
    if (left <= 0) continue;
    c.fillStyle = "#0a1224cc";
    c.beginPath();
    c.roundRect(chip, 648, 116, 28, 6);
    c.fill();
    text(c, label, chip + 10, 667, 11, color, "left", 700);
    bar(c, chip + 62, 658, 44, 6, left / 9, color);
    chip += 124;
  }
  // Combo multiplier in the upper right of the field.
  const m = multiplier(g);
  if (m > 1 && g.comboTime > 0) {
    text(c, `×${m}`, W - 30, 134, 34, "#ffe3a3", "right", 700);
    text(c, `${g.combo} CHAIN`, W - 30, 152, 10, "#e3c9a0", "right");
    bar(c, W - 110, 160, 80, 4, g.comboTime / 3, "#ffd28a");
  }
  // Carrier armour.
  const boss = g.ufos.find((u) => u.kind === "carrier" && u.alive);
  if (boss) {
    text(c, "CARRIER", W / 2, 106, 10, "#ffb4a0", "center", 700);
    bar(c, W / 2 - 160, 113, 320, 7, boss.hp / boss.maxHp, "#ff7a62");
  }
  c.fillStyle = "#050913e8";
  c.fillRect(0, 689, W, 71);
  text(c, "SECTOR NINE", 30, 713, 10, "#a6a9bf");
  text(c, `${Math.floor(g.sectionTime)}s`, W - 30, 713, 12, "#c4cbd3", "right");
  const left = 180,
    right = 1070,
    y = 729;
  c.strokeStyle = "#62708c";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(left, y);
  c.lineTo(right, y);
  c.stroke();
  c.strokeStyle = "#b2e9d0";
  c.lineWidth = 3;
  c.beginPath();
  c.moveTo(left, y);
  c.lineTo(left + (right - left) * clamp(g.player.x / FINISH, 0, 1), y);
  c.stroke();
  for (let i = 0; i < 26; i++) {
    const x = left + ((right - left) * i) / 25,
      major = [0, 4, 9, 14, 19, 25].includes(i);
    c.fillStyle = i <= g.checkpoint ? "#b9ecd7" : "#60738f";
    c.fillRect(x - 1, y - 3, 2, major ? 8 : 4);
    if (major || i === g.checkpoint)
      text(
        c,
        String.fromCharCode(65 + i),
        x,
        y - 12,
        11,
        i === g.checkpoint ? "#fff0c9" : "#a9b5c7",
        "center",
      );
  }
  const px = left + (right - left) * clamp(g.player.x / FINISH, 0, 1);
  path(c, [[px, y - 7], [px - 4, y - 12], [px + 4, y - 12]], "#ffcbb3");
  if (g.noticeTime > 0) {
    const top = boss ? 132 : 108;
    c.save();
    c.globalAlpha = Math.min(1, g.noticeTime);
    c.fillStyle = "#0b1428d8";
    const width = Math.min(760, g.notice.length * 9 + 48);
    c.beginPath();
    c.roundRect((W - width) / 2, top, width, 40, 8);
    c.fill();
    text(c, g.notice, W / 2, top + 26, 15, "#f5dec3", "center");
    c.restore();
  }
}
export function render(c, g, best = 0, { hud: showHud = true } = {}) {
  c.save();
  lastTime = g.time;
  const cam = Math.max(0, g.player.x - 285);
  sky(c, g, cam);
  c.save();
  if (g.shake > 0)
    c.translate(
      Math.sin(g.time * 82) * g.shake * 6,
      Math.cos(g.time * 63) * g.shake * 4,
    );
  ridges(c, cam);
  plain(c, cam);
  ground(c, g, cam);
  for (const o of g.obstacles) if (!o.dead && o.kind !== "pit") hazard(c, o, cam, g.time);
  for (const k of g.pickups) pickup(c, k, g, cam);
  for (const u of g.ufos) ufo(c, u, g, cam);
  projectiles(c, g, cam);
  buggy(c, g, cam);
  for (const w of g.wreck) {
    c.save();
    c.translate(w.x - cam, w.y);
    c.rotate(w.a);
    if (w.kind === "wheel") wheel(c, 0, 0, w.a, 16);
    else path(c, [[-15, -7], [8, -10], [17, 4], [-6, 9]], "#cd829e", "#f0b3be");
    c.restore();
  }
  effects(c, g, cam);
  foreground(c, cam);
  c.restore();
  vignette(c);
  if (showHud) hud(c, g, best);
  c.restore();
}
