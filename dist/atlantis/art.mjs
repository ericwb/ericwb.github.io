import { view } from "../immersive-view.mjs?v=1";
import {
  W,
  H,
  SEA_Y,
  POSTS,
  shieldActive,
  canFire,
  fieldY,
  multiplier,
} from "./model.mjs?v=deep-2";
const C = {
  gold: "#e9c994",
  ivory: "#eff4df",
  cyan: "#8ef0db",
  sea: "#17444d",
  pink: "#f3a2c2",
};
const TAU = Math.PI * 2;
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), 0, 0, TAU);
  c.fill();
}
function path(c, points, fill, stroke, width = 1) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  if (fill) {
    c.closePath();
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function text(c, s, x, y, size = 14, color = C.ivory, align = "left", weight) {
  c.font = `${weight ?? (size >= 18 ? 600 : 500)} ${size}px "DM Sans", sans-serif`;
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(s, x, y);
  c.textAlign = "left";
}
function glow(c, x, y, r, rgb, alpha = 1) {
  const gr = c.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${alpha})`);
  gr.addColorStop(0.35, `rgba(${rgb},${alpha * 0.35})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = gr;
  c.fillRect(x - r, y - r, r * 2, r * 2);
}
function noise(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
function bar(c, x, y, w, h, k, fill, back = "#16303b") {
  c.fillStyle = back;
  c.beginPath();
  c.roundRect(x, y, w, h, h / 2);
  c.fill();
  if (k <= 0) return;
  c.fillStyle = fill;
  c.beginPath();
  c.roundRect(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
  c.fill();
}
// Left and right edges of the visible view: wider than the world in immersive full screen.
const VX0 = () => (view.x1 > view.x0 ? Math.min(0, view.x0) : 0),
  VX1 = () => (view.x1 > view.x0 ? Math.max(W, view.x1) : W),
  VY1 = () => (view.x1 > view.x0 ? Math.max(H, view.y1) : H);

// Each wave has its own hour: dusk, night, dawn, then a storm, round and round.
const PALETTES = [
  {
    name: "dusk",
    sky: ["#0c1631", "#3d3c66", "#d98a6c"],
    stars: 0.45,
    light: { x: 200, y: 520, r: 26, color: "#ffd2a0", rgb: "255,190,140", sun: true },
    cloud: "120,96,130",
    cloudLit: "255,190,150",
    island: "#1e1a2c",
    water: ["#2a6070", "#123546", "#061722"],
    rays: "255,210,170",
  },
  {
    name: "night",
    sky: ["#02060e", "#0b1b32", "#23435c"],
    stars: 1,
    light: { x: 1010, y: 150, r: 40, color: "#eef0e2", rgb: "220,235,240" },
    cloud: "40,58,80",
    cloudLit: "170,200,215",
    island: "#08121d",
    water: ["#1b5560", "#0d3040", "#041320"],
    rays: "190,235,240",
  },
  {
    name: "dawn",
    sky: ["#14233f", "#5d6c90", "#f2b58b"],
    stars: 0.2,
    light: { x: 1030, y: 515, r: 30, color: "#fff0d0", rgb: "255,220,170", sun: true },
    cloud: "150,140,170",
    cloudLit: "255,215,175",
    island: "#2a2b3e",
    water: ["#2f6f78", "#16404f", "#071a26"],
    rays: "255,230,190",
  },
  {
    name: "storm",
    sky: ["#080d14", "#1d2830", "#3a4a4f"],
    stars: 0,
    light: { x: 760, y: 120, r: 0, color: "#000", rgb: "180,200,210" },
    cloud: "28,36,44",
    cloudLit: "90,110,120",
    island: "#0b1116",
    water: ["#1a4a52", "#0b2a35", "#03101a"],
    rays: "170,200,210",
  },
];
function palette(g) {
  return PALETTES[(Math.max(1, g.wave) - 1) % 4];
}
function surfaceY(x, t) {
  return SEA_Y + Math.sin(x * 0.021 + t * 1.6) * 2.2 + Math.sin(x * 0.053 - t * 2.3) * 1.1;
}

function sky(c, g, pal) {
  const t = g.time;
  const grad = c.createLinearGradient(0, 0, 0, SEA_Y);
  grad.addColorStop(0, pal.sky[0]);
  grad.addColorStop(0.62, pal.sky[1]);
  grad.addColorStop(1, pal.sky[2]);
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  const x0 = VX0(),
    span = VX1() - x0;
  if (pal.stars > 0)
    for (let i = 0; i < 230; i++) {
      const x = x0 + noise(i * 13 + 3) * span,
        y = 80 + noise(i * 17 + 8) * (SEA_Y - 150),
        fade = 1 - (y - 80) / (SEA_Y - 120);
      c.globalAlpha = (0.15 + noise(i * 19) * 0.7) * pal.stars * fade * (0.85 + Math.sin(t * 1.3 + i) * 0.15);
      c.fillStyle = noise(i * 7) > 0.85 ? "#ffe6c8" : "#e4eeff";
      const r = noise(i * 23) > 0.96 ? 1.8 : 0.9;
      c.fillRect(x, y, r, r);
    }
  c.globalAlpha = 1;
  const L = pal.light;
  if (L.r > 0) {
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(c, L.x, L.y, L.sun ? 320 : 190, L.rgb, L.sun ? 0.35 : 0.18);
    c.restore();
    if (L.sun) {
      // A low sun, half sunk behind the horizon.
      c.save();
      c.beginPath();
      c.rect(L.x - 60, L.y - 60, 120, SEA_Y - 14 - (L.y - 60));
      c.clip();
      ellipse(c, L.x, L.y, L.r, L.r, L.color);
      c.restore();
    } else moon(c, L);
  }
  clouds(c, g, pal);
  // Distant islands and the far sea surface leading to the horizon.
  const hz = SEA_Y - 14;
  const far = c.createLinearGradient(0, hz, 0, SEA_Y);
  far.addColorStop(0, pal.sky[2]);
  far.addColorStop(1, pal.water[0]);
  c.fillStyle = far;
  c.fillRect(x0, hz, span, 15);
  for (const [ix, iw, ih] of [
    [140, 220, 26],
    [455, 90, 12],
    [880, 260, 34],
    [1290, 160, 20],
    [-160, 140, 18],
  ]) {
    c.beginPath();
    c.moveTo(ix - iw / 2, hz + 1);
    c.bezierCurveTo(ix - iw * 0.3, hz - ih * 0.9, ix + iw * 0.05, hz - ih * 1.15, ix + iw * 0.22, hz - ih * 0.7);
    c.bezierCurveTo(ix + iw * 0.35, hz - ih * 0.45, ix + iw * 0.42, hz - ih * 0.2, ix + iw / 2, hz + 1);
    c.fillStyle = pal.island;
    c.fill();
  }
  // Glitter path where the light meets the far water.
  if (L.r > 0) {
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let i = 0; i < 26; i++) {
      const y = hz + 1 + (i / 26) * 13,
        spread = 10 + (i / 26) * 70,
        x = L.x + (noise(i * 31 + Math.floor(t * 6)) - 0.5) * spread * 2,
        w = 4 + noise(i * 5 + Math.floor(t * 5)) * 18;
      c.fillStyle = `rgba(${L.rgb},${0.55 - i * 0.015})`;
      c.fillRect(x - w / 2, y, w, 1);
    }
    c.restore();
  }
}
function moon(c, L) {
  const { x, y, r } = L;
  c.save();
  c.beginPath();
  c.arc(x, y, r, 0, TAU);
  c.clip();
  const face = c.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
  face.addColorStop(0, "#fbfaf1");
  face.addColorStop(1, "#c8c6b8");
  c.fillStyle = face;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  for (const [dx, dy, s] of [
    [-0.3, -0.2, 0.28],
    [0.15, -0.35, 0.18],
    [0.25, 0.1, 0.24],
    [-0.1, 0.35, 0.16],
    [-0.45, 0.2, 0.12],
  ])
    ellipse(c, x + dx * r, y + dy * r, s * r, s * r * 0.8, "rgba(120,120,112,0.35)");
  // Waning gibbous: the shadow side faces away from the hidden sun.
  const shade = c.createLinearGradient(x - r, y, x + r, y);
  shade.addColorStop(0, "rgba(6,12,24,0)");
  shade.addColorStop(0.68, "rgba(6,12,24,0)");
  shade.addColorStop(0.82, "rgba(6,12,24,0.88)");
  c.fillStyle = shade;
  c.fillRect(x - r, y - r, r * 2, r * 2);
  c.restore();
}
function clouds(c, g, pal) {
  const t = g.time,
    x0 = VX0(),
    span = VX1() - x0 + 600,
    storm = pal.name === "storm",
    n = storm ? 14 : 7;
  for (let i = 0; i < n; i++) {
    const speed = 4 + noise(i * 11) * 8,
      cx = x0 - 300 + ((((noise(i * 3 + 1) * span + t * speed) % span) + span) % span),
      cy = (storm ? 110 : 140) + noise(i * 7 + 2) * (storm ? 150 : 230),
      w = (storm ? 240 : 160) + noise(i * 5) * 220,
      h = w * (storm ? 0.14 : 0.09);
    const body = c.createLinearGradient(0, cy - h * 1.8, 0, cy + h);
    body.addColorStop(0, `rgba(${pal.cloudLit},${storm ? 0.35 : 0.22})`);
    body.addColorStop(0.55, `rgba(${pal.cloud},${storm ? 0.85 : 0.3})`);
    body.addColorStop(1, `rgba(${pal.cloud},${storm ? 0.95 : 0.4})`);
    // All the puffs go in one path so their overlaps merge into a single soft shape.
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const px = cx + (k - 2.5) * w * 0.17,
        py = cy - Math.sin((k / 5) * Math.PI) * h * 0.7,
        r = h * (0.7 + noise(i * 13 + k) * 0.6);
      c.moveTo(px + r * 1.7, py);
      c.ellipse(px, py, r * 1.7, r, 0, 0, TAU);
    }
    c.rect(cx - w * 0.5, cy - h * 0.2, w, h * 0.55);
    c.fillStyle = body;
    c.fill();
  }
}

function water(c, g, pal) {
  const t = g.time,
    x0 = VX0(),
    x1 = VX1(),
    bottom = VY1();
  const sea = c.createLinearGradient(0, SEA_Y, 0, H);
  sea.addColorStop(0, pal.water[0]);
  sea.addColorStop(0.4, pal.water[1]);
  sea.addColorStop(1, pal.water[2]);
  c.fillStyle = sea;
  c.fillRect(0, SEA_Y, W, H - SEA_Y);
  c.save();
  c.beginPath();
  c.rect(x0 - 10, SEA_Y, x1 - x0 + 20, bottom - SEA_Y + 10);
  c.clip();
  // Light shafts from the surface sway with the waves above.
  c.globalCompositeOperation = "lighter";
  const lean = (pal.light.x - 600) / 1600;
  for (let i = 0; i < 11; i++) {
    const base = x0 + ((i * 137 + Math.sin(t * 0.25 + i) * 30) % (x1 - x0 + 200)) - 100,
      w = 18 + noise(i * 9) * 46,
      a = (0.05 + 0.04 * Math.sin(t * 0.7 + i * 1.7)) * (pal.name === "storm" ? 0.5 : 1);
    const shaft = c.createLinearGradient(0, SEA_Y, 0, SEA_Y + 230);
    shaft.addColorStop(0, `rgba(${pal.rays},${a})`);
    shaft.addColorStop(1, `rgba(${pal.rays},0)`);
    c.fillStyle = shaft;
    path(c, [
      [base, SEA_Y],
      [base + w, SEA_Y],
      [base + w * 1.8 - lean * 240, SEA_Y + 240],
      [base - w * 0.4 - lean * 240, SEA_Y + 240],
    ], shaft);
  }
  c.globalCompositeOperation = "source-over";
  // Drifting marine snow.
  for (let i = 0; i < 70; i++) {
    const x = x0 + ((noise(i * 31) * (x1 - x0) + Math.sin(t * 0.3 + i) * 14 + t * (2 + (i % 3))) % (x1 - x0)),
      y = SEA_Y + 8 + ((((noise(i * 17) * 240 + t * (3 + (i % 4))) % 240) + 240) % 240);
    c.fillStyle = `rgba(210,240,235,${0.12 + noise(i * 3) * 0.2})`;
    c.fillRect(x, y, 1.4, 1.4);
  }
  // Fish schools cruise between the terraces.
  for (let s = 0; s < 3; s++) {
    const dir = s % 2 ? -1 : 1,
      speed = 22 + s * 9,
      loop = x1 - x0 + 400,
      sx = dir > 0 ? x0 - 200 + ((t * speed + s * 500) % loop) : x1 + 200 - ((t * speed + s * 500) % loop),
      sy = 600 + s * 34 + Math.sin(t * 0.6 + s) * 10;
    for (let f = 0; f < 9; f++) {
      const fx = sx + (noise(s * 40 + f) - 0.5) * 70,
        fy = sy + (noise(s * 41 + f) - 0.5) * 26 + Math.sin(t * 3 + f) * 2;
      c.save();
      c.translate(fx, fy);
      c.scale(dir, 1);
      ellipse(c, 0, 0, 5, 1.8, "rgba(170,210,215,0.45)");
      path(c, [[-5, 0], [-8, -2], [-8, 2]], "rgba(170,210,215,0.45)");
      c.restore();
    }
  }
  c.restore();
}
function surface(c, g, pal) {
  const t = g.time,
    x0 = VX0() - 4,
    x1 = VX1() + 4;
  // The underside of the surface: a bright, rippling skin of light.
  c.save();
  c.beginPath();
  c.moveTo(x0, SEA_Y + 16);
  for (let x = x0; x <= x1; x += 8) c.lineTo(x, surfaceY(x, t));
  c.lineTo(x1, SEA_Y + 16);
  c.closePath();
  const skin = c.createLinearGradient(0, SEA_Y - 3, 0, SEA_Y + 16);
  skin.addColorStop(0, `rgba(${pal.rays},0.35)`);
  skin.addColorStop(1, `rgba(${pal.rays},0)`);
  c.fillStyle = skin;
  c.fill();
  c.beginPath();
  for (let x = x0; x <= x1; x += 8) x === x0 ? c.moveTo(x, surfaceY(x, t)) : c.lineTo(x, surfaceY(x, t));
  c.strokeStyle = `rgba(${pal.rays},0.65)`;
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
  // Rain dimples the surface in a storm.
  if (pal.name === "storm")
    for (let i = 0; i < 26; i++) {
      const x = x0 + noise(i * 7 + Math.floor(t * 8)) * (x1 - x0),
        k = (t * 8) % 1;
      c.strokeStyle = `rgba(200,220,230,${0.3 * (1 - k)})`;
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(x, surfaceY(x, t), 2 + k * 8, 0.8 + k * 1.5, 0, 0, TAU);
      c.stroke();
    }
}

const TERRACE = [
  [0, 583],
  [90, 583],
  [90, 726],
  [245, 726],
  [245, 685],
  [270, 685],
  [270, 660],
  [420, 660],
  [420, 630],
  [440, 630],
  [440, 605],
  [535, 605],
  [535, 590],
  [550, 590],
  [550, 565],
  [650, 565],
  [650, 753],
  [730, 753],
  [730, 703],
  [920, 703],
  [920, 670],
  [1000, 670],
  [1000, 619],
  [1125, 619],
  [1125, 583],
  [1200, 583],
  [1200, 800],
  [0, 800],
];
// The seabed terrace for this frame: its outer ledges run out to the edges of
// the view, which is wider (or taller) than the world in immersive full screen.
function terraceInView() {
  const wide = view.x1 > view.x0,
    x0 = wide ? Math.min(0, view.x0) - 4 : 0,
    x1 = wide ? Math.max(W, view.x1) + 4 : W,
    y1 = wide ? Math.max(H, view.y1) + 4 : H,
    t = TERRACE.map((p) => [...p]),
    n = t.length;
  t[0][0] = x0;
  t[n - 3][0] = x1;
  t[n - 2] = [x1, y1];
  t[n - 1] = [x0, y1];
  return t;
}
function seabed(c, g, pal) {
  const t = g.time,
    terrace = terraceInView();
  const bed = c.createLinearGradient(0, 560, 0, H);
  bed.addColorStop(0, "#6f8d82");
  bed.addColorStop(0.45, "#3b5d5a");
  bed.addColorStop(1, "#16303a");
  path(c, terrace, bed);
  c.save();
  path(c, terrace);
  c.clip();
  // Dressed stone courses and staggered joints.
  c.strokeStyle = "rgba(10,30,36,0.35)";
  c.lineWidth = 1;
  c.beginPath();
  for (let y = 572; y < VY1(); y += 15) {
    c.moveTo(VX0(), y);
    c.lineTo(VX1(), y);
    const row = Math.round(y / 15);
    for (let x = VX0() - (row % 2) * 22; x < VX1(); x += 44) {
      c.moveTo(x, y);
      c.lineTo(x, y + 15);
    }
  }
  c.stroke();
  c.strokeStyle = "rgba(200,225,210,0.08)";
  c.beginPath();
  for (let y = 573; y < VY1(); y += 15) {
    c.moveTo(VX0(), y);
    c.lineTo(VX1(), y);
  }
  c.stroke();
  c.restore();
  // Sediment on each ledge, lit by rippling caustics.
  for (let i = 0; i < terrace.length - 3; i++) {
    const a = terrace[i],
      b = terrace[i + 1];
    if (a[1] !== b[1] || b[0] <= a[0]) continue;
    const y = a[1];
    path(c, [[a[0], y], [b[0], y], [b[0], y + 5], [a[0], y + 5]], "#a8b79a");
    path(c, [[a[0], y + 5], [b[0], y + 5], [b[0], y + 9], [a[0], y + 9]], "rgba(20,40,42,0.35)");
    c.save();
    c.globalCompositeOperation = "lighter";
    for (let x = a[0] + 6; x < b[0] - 6; x += 11) {
      const k = Math.sin(x * 0.09 + t * 2.1) * Math.sin(x * 0.037 - t * 1.3);
      if (k < 0.25) continue;
      c.fillStyle = `rgba(${pal.rays},${(k - 0.25) * 0.7})`;
      c.fillRect(x, y, 7, 2);
    }
    c.restore();
  }
  // Coral and sponges on a few ledges.
  for (const [x, y, s, col] of [
    [40, 583, 1, "#c47a8a"],
    [180, 726, 0.8, "#d29a6a"],
    [300, 660, 0.7, "#9a7ec2"],
    [960, 670, 0.9, "#c47a8a"],
    [1160, 583, 0.8, "#d29a6a"],
    [700, 753, 0.6, "#9a7ec2"],
  ]) {
    for (let k = 0; k < 4; k++) {
      c.strokeStyle = col;
      c.lineWidth = 3 * s;
      c.lineCap = "round";
      c.beginPath();
      c.moveTo(x + k * 6 * s, y);
      c.quadraticCurveTo(x + k * 6 * s + Math.sin(t + k) * 3, y - 10 * s, x + k * 7 * s - 4, y - (14 + k * 3) * s);
      c.stroke();
    }
    c.lineCap = "butt";
  }
}
function kelp(c, g) {
  const t = g.time;
  for (const [x, y, h] of [
    [70, 583, 70],
    [110, 726, 90],
    [228, 726, 60],
    [445, 605, 40],
    [742, 753, 80],
    [905, 703, 55],
    [1015, 670, 50],
    [1140, 583, 65],
  ]) {
    for (let s = 0; s < 2; s++) {
      const sx = x + s * 9,
        sway = Math.sin(t * 0.9 + sx * 0.05) * 14;
      c.strokeStyle = s ? "#2f6b4a" : "#3e7f55";
      c.lineWidth = 2.5;
      c.beginPath();
      c.moveTo(sx, y);
      c.quadraticCurveTo(sx + sway * 0.5, y - h * 0.5, sx + sway, y - h);
      c.stroke();
      for (let k = 1; k < 5; k++) {
        const f = k / 5,
          lx = sx + sway * f * f,
          ly = y - h * f;
        ellipse(c, lx + (k % 2 ? 5 : -5), ly, 5, 2, s ? "rgba(60,120,80,0.8)" : "rgba(80,140,90,0.8)");
      }
    }
  }
}

// Lit windows and lamps are gathered during drawing and glow after the depth haze.
let lights = [];
function lamp(x, y, r, rgb, a = 1) {
  lights.push([x, y, r, rgb, a]);
}
function marble(c, x0, y0, x1, y1) {
  const m = c.createLinearGradient(x0, y0, x1, y1);
  m.addColorStop(0, "#f1eedd");
  m.addColorStop(0.5, "#b9c4b4");
  m.addColorStop(1, "#6f8781");
  return m;
}
function windows(c, x, y, count, step = 15, flicker = 0) {
  for (let i = 0; i < count; i++) {
    const warm = i % 3 !== 1;
    c.fillStyle = warm ? "#ffe2a8" : "#a9f4e4";
    c.fillRect(x + i * step, y, 5, 8);
    lamp(x + i * step + 2.5, y + 4, 12, warm ? "255,210,140" : "150,245,225", 0.5 + 0.15 * Math.sin(flicker + i));
  }
}
function columns(c, x, y, w, h, n) {
  const step = w / (n - 1);
  for (let i = 0; i < n; i++) {
    const cx = x + i * step;
    c.fillStyle = marble(c, cx - 4, 0, cx + 4, 0);
    c.fillRect(cx - 3.5, y - h, 7, h);
    c.fillStyle = "rgba(40,60,60,0.35)";
    c.fillRect(cx + 1.5, y - h, 2, h);
    c.fillStyle = "#ece6cf";
    c.fillRect(cx - 5, y - h - 3, 10, 3);
    c.fillRect(cx - 5, y - 2, 10, 2);
  }
}
function generator(c, b, t) {
  const x = b.x,
    y = b.y;
  c.fillStyle = marble(c, x - 14, 0, x + 14, 0);
  c.fillRect(x - 13, y - 28, 26, 28);
  c.fillStyle = "rgba(20,40,44,0.35)";
  c.fillRect(x + 4, y - 28, 9, 28);
  path(c, [[x - 19, y - 28], [x + 19, y - 28]], null, C.gold, 3);
  const cy = y - b.h * 0.68;
  ellipse(c, x, cy, b.w * 0.55, 8, "#244b59");
  c.save();
  c.translate(x, cy);
  c.rotate(t * 1.8);
  c.strokeStyle = "#a2efce";
  c.lineWidth = 2.5;
  c.beginPath();
  c.ellipse(0, 0, b.w * 0.48, 10, 0, 0, TAU);
  c.stroke();
  path(c, [[-b.w * 0.45, 0], [b.w * 0.45, 0]], null, C.gold, 2);
  c.restore();
  const pulse = 0.7 + Math.sin(t * 4 + x) * 0.3;
  ellipse(c, x, cy, 5, 5, "#f2ffd8");
  lamp(x, cy, 46, "150,255,215", pulse);
  windows(c, x - 7, y - 20, 2, 9, t * 3);
  // A plume of bubbles vents from the generator's crown.
  for (let i = 0; i < 6; i++) {
    const k = (t * 0.5 + i / 6 + noise(b.x + i) * 0.3) % 1,
      by = cy - 12 - k * (cy - 12 - SEA_Y),
      bx = x + Math.sin(k * 9 + i) * 5;
    c.strokeStyle = `rgba(210,245,240,${0.5 * (1 - k)})`;
    c.lineWidth = 1;
    c.beginPath();
    c.arc(bx, by, 1.5 + k * 2, 0, TAU);
    c.stroke();
  }
}
function ruin(c, b, g) {
  const x = b.x,
    y = b.y,
    w = b.w;
  path(
    c,
    [
      [x - w * 0.5, y],
      [x - w * 0.42, y - 9],
      [x - w * 0.23, y - 6],
      [x - w * 0.1, y - 15],
      [x + w * 0.06, y - 5],
      [x + w * 0.26, y - 10],
      [x + w * 0.48, y],
    ],
    "#4b6764",
    "#8aa09466",
    1,
  );
  for (let i = 0; i < 3; i++) {
    const dx = (i - 1) * w * 0.28,
      h = 10 + noise(b.x + i) * 18;
    c.fillStyle = "#8b9d92";
    c.fillRect(x + dx - 3, y - h, 6, h);
    path(c, [[x + dx - 3, y - h], [x + dx + 3, y - h - 4], [x + dx + 3, y - h]], "#8b9d92");
  }
  // A thin smoke of silt and bubbles still rises from the wreck.
  for (let i = 0; i < 4; i++) {
    const k = (g.time * 0.3 + i / 4 + noise(b.x * 3 + i) * 0.2) % 1;
    c.fillStyle = `rgba(170,190,180,${0.15 * (1 - k)})`;
    c.beginPath();
    c.arc(x + (i - 1.5) * 10 + Math.sin(k * 5) * 6, y - 10 - k * 60, 4 + k * 10, 0, TAU);
    c.fill();
  }
}
function building(c, b, g) {
  const x = b.x,
    y = b.y,
    w = b.w,
    h = b.h,
    t = g.time;
  if (!b.alive) return ruin(c, b, g);
  c.save();
  if (b.rebuild > 0) {
    const progress = 1 - b.rebuild;
    c.beginPath();
    c.rect(x - w * 0.65, y - h * progress - 5, w * 1.3, h * progress + 8);
    c.clip();
    c.globalAlpha = 0.4 + progress * 0.6;
  }
  if (b.kind === "command") {
    // Stepped podium, a colonnaded temple and the field crystal above it.
    path(c, [[x - 56, y], [x - 48, y - 12], [x + 48, y - 12], [x + 56, y]], marble(c, x - 56, y - 12, x + 56, y));
    path(c, [[x - 46, y - 12], [x - 42, y - 20], [x + 42, y - 20], [x + 46, y - 12]], "#d7d6c2");
    columns(c, x - 36, y - 20, 72, 34, 6);
    path(c, [[x - 44, y - 54], [x + 44, y - 54], [x + 44, y - 60], [x - 44, y - 60]], "#e9e2c8");
    path(c, [[x - 46, y - 60], [x, y - 76], [x + 46, y - 60]], marble(c, x - 40, y - 76, x + 40, y - 60), C.gold, 1.5);
    c.fillStyle = "rgba(255,220,150,0.65)";
    c.fillRect(x - 30, y - 50, 60, 26);
    lamp(x, y - 37, 50, "255,210,140", 0.5);
    const p = 0.6 + Math.sin(t * 3) * 0.4,
      field = shieldActive(g) ? g.field / 100 : 0.15;
    path(c, [[x, y - 96], [x + 6, y - 82], [x, y - 76], [x - 6, y - 82]], "#c8fff0", "#ffffff", 1);
    lamp(x, y - 84, 40 + 30 * field, "140,255,225", (0.4 + 0.5 * field) * p);
  } else if (b.kind === "dome") {
    c.fillStyle = marble(c, x - w / 2, y - 14, x + w / 2, y);
    c.fillRect(x - w * 0.48, y - 14, w * 0.96, 14);
    for (let i = 0; i < 6; i++) {
      c.fillStyle = "rgba(20,40,48,0.6)";
      c.beginPath();
      c.arc(x - w * 0.38 + i * w * 0.152, y - 4, 5, Math.PI, TAU);
      c.fill();
    }
    const glass = c.createLinearGradient(x - w * 0.4, y - h, x + w * 0.3, y);
    glass.addColorStop(0, "rgba(200,255,240,0.75)");
    glass.addColorStop(0.45, "rgba(90,170,170,0.45)");
    glass.addColorStop(1, "rgba(30,70,90,0.6)");
    c.fillStyle = glass;
    c.beginPath();
    c.ellipse(x, y - 14, w * 0.46, h * 0.72, 0, Math.PI, TAU);
    c.closePath();
    c.fill();
    c.strokeStyle = "#e5d3a5";
    c.lineWidth = 2;
    c.stroke();
    for (const f of [-0.6, -0.2, 0.2, 0.6]) {
      c.beginPath();
      c.ellipse(x, y - 14, w * 0.46 * Math.abs(f), h * 0.72, 0, Math.PI, TAU);
      c.strokeStyle = "rgba(220,235,200,0.35)";
      c.lineWidth = 1;
      c.stroke();
    }
    c.beginPath();
    c.ellipse(x - w * 0.18, y - h * 0.55, w * 0.16, h * 0.16, -0.5, 0, TAU);
    c.fillStyle = "rgba(255,255,255,0.22)";
    c.fill();
    for (let i = 0; i < 5; i++) lamp(x - w * 0.3 + i * w * 0.15, y - 22 - (i % 2) * 8, 18, "255,215,150", 0.55);
    ellipse(c, x, y - 26, w * 0.25, 6, "rgba(255,225,160,0.5)");
  } else if (b.kind === "bridge") {
    c.fillStyle = marble(c, x - 85, y - 26, x + 85, y - 14);
    c.fillRect(x - 84, y - 26, 168, 8);
    for (let i = 0; i < 3; i++) {
      const ax = x - 40 + i * 40;
      c.strokeStyle = "#cfd6c0";
      c.lineWidth = 4;
      c.beginPath();
      c.arc(ax, y - 4, 18, Math.PI, TAU);
      c.stroke();
    }
    for (const dx of [-66, -20, 20, 66]) {
      const tower = marble(c, x + dx - 9, 0, x + dx + 9, 0);
      path(c, [[x + dx - 8, y], [x + dx - 8, y - 30], [x + dx, y - 52], [x + dx + 8, y - 30], [x + dx + 8, y]], tower);
      path(c, [[x + dx - 9, y - 30], [x + dx, y - 54], [x + dx + 9, y - 30]], null, C.gold, 1.5);
      ellipse(c, x + dx, y - 38, 3.5, 4, "#ffe2a8");
      lamp(x + dx, y - 38, 20, "255,210,140", 0.7);
    }
    for (let i = 0; i < 7; i++) {
      const lx = x - 75 + i * 25;
      ellipse(c, lx, y - 30, 2.5, 3, i % 2 ? "#a9f4e4" : "#ffd59a");
      lamp(lx, y - 30, 12, i % 2 ? "150,245,225" : "255,205,140", 0.6);
    }
  } else if (b.kind === "generator") generator(c, b, t);
  else {
    // Aqua Plain: a terrace of houses with domed roofs.
    c.fillStyle = marble(c, x - w / 2, y - 12, x + w / 2, y);
    c.fillRect(x - w * 0.5, y - 12, w, 12);
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 21,
        top = i % 2 ? 26 : 36;
      c.fillStyle = marble(c, x + dx - 9, 0, x + dx + 9, 0);
      c.fillRect(x + dx - 9, y - top, 18, top - 12);
      c.beginPath();
      c.arc(x + dx, y - top, 9, Math.PI, TAU);
      c.fillStyle = i % 2 ? "#7fb4b0" : "#c9a874";
      c.fill();
      windows(c, x + dx - 2.5, y - top + 6, 1, 0, t + i);
    }
    path(c, [[x - w * 0.5, y - 11], [x + w * 0.5, y - 11]], null, C.gold, 2);
  }
  if (b.flash > 0) {
    c.globalAlpha = b.flash * 0.55;
    c.fillStyle = "#fff4c9";
    c.fillRect(x - w * 0.5, y - h, w, h);
  }
  c.restore();
  if (b.rebuild > 0) {
    const top = y - h * (1 - b.rebuild);
    path(c, [[x - w * 0.55, top], [x + w * 0.55, top]], null, "#a6fff1", 2);
    lamp(x, top, 40, "160,255,235", 0.5);
  }
}
function forceField(c, g) {
  const up = shieldActive(g),
    energy = g.field / 100,
    t = g.time;
  if (!g.city[0].alive) return;
  c.save();
  if (!up) {
    // A failed field only crackles along its arch while it recharges.
    c.beginPath();
    c.moveTo(100, 550);
    c.quadraticCurveTo(600, 440, 1100, 550);
    c.setLineDash([6, 14]);
    c.strokeStyle = `rgba(255,170,150,${0.15 + 0.15 * Math.sin(t * 20)})`;
    c.lineWidth = 1;
    c.stroke();
    c.restore();
    return;
  }
  // The lattice shows in a band just inside the dome's skin.
  c.beginPath();
  c.moveTo(100, 550);
  c.quadraticCurveTo(600, 440, 1100, 550);
  c.lineTo(1100, 575);
  c.quadraticCurveTo(600, 488, 100, 575);
  c.closePath();
  const field = c.createLinearGradient(0, 495, 0, 575);
  field.addColorStop(0, `rgba(150,245,225,${0.06 + energy * 0.07})`);
  field.addColorStop(1, "rgba(150,245,225,0)");
  c.fillStyle = field;
  c.fill();
  c.clip();
  // Hexagonal lattice, shimmering across the dome.
  c.strokeStyle = `rgba(160,250,230,${0.05 + energy * 0.07})`;
  c.lineWidth = 1;
  c.beginPath();
  const s = 16;
  for (let row = 0; row < 4; row++)
    for (let col = 0; col < 40; col++) {
      const hx = 100 + col * s * 1.5,
        hy = 488 + row * s * 0.87 * 2 + (col % 2) * s * 0.87;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * TAU,
          px = hx + Math.cos(a) * s * 0.55,
          py = hy + Math.sin(a) * s * 0.55;
        k ? c.lineTo(px, py) : c.moveTo(px, py);
      }
      c.closePath();
    }
  c.stroke();
  const sweep = ((t * 0.25) % 1) * 1400 - 100;
  const band = c.createLinearGradient(sweep - 80, 0, sweep + 80, 0);
  band.addColorStop(0, "rgba(180,255,235,0)");
  band.addColorStop(0.5, `rgba(180,255,235,${0.08 * energy})`);
  band.addColorStop(1, "rgba(180,255,235,0)");
  c.fillStyle = band;
  c.fillRect(sweep - 80, 430, 160, 140);
  c.restore();
  c.save();
  c.beginPath();
  c.moveTo(100, 550);
  c.quadraticCurveTo(600, 440, 1100, 550);
  c.strokeStyle = `rgba(150,245,225,${0.2 + energy * 0.25 + Math.sin(t * 1.5) * 0.04})`;
  c.lineWidth = 1.5;
  c.stroke();
  c.restore();
  // Ripples where something struck the dome.
  for (const r of g.ripples) {
    if (r.flash) continue;
    const k = 1 - r.life / r.max;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.strokeStyle = `rgba(170,255,235,${(1 - k) * 0.7})`;
    c.lineWidth = 2;
    c.beginPath();
    c.ellipse(r.x, r.y, 10 + k * r.r, 4 + k * r.r * 0.3, 0, 0, TAU);
    c.stroke();
    c.restore();
  }
}
function post(c, g, name) {
  const p = POSTS[name],
    active = canFire(g, name),
    selected = g.selected === name && g.mode !== "coop",
    flash = g.muzzle?.[name] ?? 0;
  if (name === "center") {
    if (!g.city[0].alive) return;
    path(c, [[p.x - 8, p.y + 9], [p.x - 6, p.y], [p.x + 6, p.y], [p.x + 8, p.y + 9]], active ? "#f2ddae" : "#66877d");
  } else {
    const side = name === "left" ? 1 : -1;
    const base = c.createLinearGradient(0, p.y + 22, 0, p.y + 46);
    base.addColorStop(0, "#8fb3a6");
    base.addColorStop(1, "#2f525a");
    path(c, [[p.x - 28, p.y + 45], [p.x - 24, p.y + 24], [p.x + 24, p.y + 24], [p.x + 28, p.y + 45]], base, "#b5cdb5", 1);
    const bronze = c.createLinearGradient(p.x - 20, p.y, p.x + 20, p.y + 28);
    bronze.addColorStop(0, "#f2dca8");
    bronze.addColorStop(1, "#8a6a3a");
    path(c, [[p.x - side * 13, p.y + 28], [p.x - side * 20, p.y + 21], [p.x - 4, p.y - 3], [p.x + 5, p.y + 2]], bronze, "#ecdfb6", 1.5);
    ellipse(c, p.x - side * 14, p.y + 25, 11, 7, "#2d535e");
    ellipse(c, p.x - side * 14, p.y + 25, 4, 3, active ? "#9ff4dd" : "#3b5a5e");
  }
  if (selected) ellipse(c, p.x, p.y + 16, 12, 3, "rgba(139,238,219,0.35)");
  if (flash > 0) {
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(c, p.x, p.y, 34 * (flash / 0.08) + 8, "210,255,235", 0.9);
    c.restore();
  }
}
function engine(c, x, y, r, rgb, t, seed = 0) {
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, x, y, r * (0.85 + Math.sin(t * 30 + seed) * 0.15), rgb, 0.85);
  c.restore();
}
export function vessel(c, e, t) {
  c.save();
  c.translate(e.x, e.y);
  if (e.kind === "lancer" && e.state === "diving") {
    c.rotate(Math.PI / 2);
  } else c.scale(e.dir || 1, 1);
  if (e.kind !== "mother") c.translate(0, Math.sin(t * 3 + e.id) * 1.2);
  const k = e.kind;
  if (k === "bandit") {
    const metal = c.createLinearGradient(0, -12, 0, 12);
    metal.addColorStop(0, "#ffe9c2");
    metal.addColorStop(0.45, "#d1728c");
    metal.addColorStop(1, "#5d2f52");
    path(c, [[-28, -4], [-12, -11], [7, -8], [30, -1], [12, 7], [-19, 7]], metal, "#f0c0b0", 1);
    path(c, [[-15, -6], [-22, -18], [-7, -11], [4, -6]], "#eb8e95");
    ellipse(c, 6, -4, 9, 3, "#9ff0ea");
    ellipse(c, 4, -5, 4, 1.2, "rgba(255,255,255,0.8)");
    engine(c, -28, 2, 18, "255,200,140", t, e.id);
  } else if (k === "carrier") {
    const metal = c.createLinearGradient(0, -17, 0, 18);
    metal.addColorStop(0, "#efe7cc");
    metal.addColorStop(0.5, "#8e91a3");
    metal.addColorStop(1, "#2c3d5e");
    for (const x of [-27, 27]) {
      ellipse(c, x, 0, 22, 13, metal);
      ellipse(c, x, -4, 13, 4.5, "#7ecbdc");
      ellipse(c, x - 4, -5, 5, 1.5, "rgba(255,255,255,0.6)");
    }
    path(c, [[-30, -4], [31, -4], [44, 2], [26, 7], [-25, 7], [-42, 2]], metal);
    ellipse(c, 4, -8, 14, 7, "#5b758c");
    engine(c, -44, 2, 16, "150,240,230", t, e.id);
  } else if (k === "gunship") {
    const metal = c.createLinearGradient(0, -20, 0, 20);
    metal.addColorStop(0, "#d8dcd2");
    metal.addColorStop(0.5, "#6f7d8a");
    metal.addColorStop(1, "#27313f");
    path(c, [[-52, 6], [-40, -10], [-10, -14], [10, -22], [34, -16], [46, -6], [56, 2], [36, 15], [-40, 15]], metal, "#c9d0d4", 1);
    for (const px of [-30, -8, 14, 34]) path(c, [[px, -10], [px + 16, -10], [px + 14, 12], [px - 2, 12]], null, "rgba(20,26,34,0.6)", 1);
    c.fillStyle = "#3b4654";
    c.fillRect(16, 12, 26, 5);
    ellipse(c, 18, -14, 9, 4, "#ffb38a");
    if (e.hp < 2) {
      c.strokeStyle = "#1b1f26";
      c.lineWidth = 2;
      c.beginPath();
      c.moveTo(-10, -12);
      c.lineTo(-2, 0);
      c.lineTo(-12, 12);
      c.stroke();
      engine(c, -4, 0, 14, "255,150,90", t, 3);
    }
    engine(c, -52, 5, 20, "255,180,120", t, e.id);
  } else if (k === "layer") {
    const metal = c.createLinearGradient(0, -18, 0, 18);
    metal.addColorStop(0, "#e2e9d7");
    metal.addColorStop(0.5, "#7c9a8f");
    metal.addColorStop(1, "#24414a");
    c.fillStyle = metal;
    c.beginPath();
    c.ellipse(0, 0, 44, 15, 0, 0, TAU);
    c.fill();
    c.strokeStyle = "rgba(220,235,220,0.6)";
    c.stroke();
    ellipse(c, 10, -8, 14, 5, "#8be4e1");
    c.fillStyle = "#1c2c33";
    c.fillRect(-18, 9, 36, 7);
    for (let i = 0; i < 3; i++) ellipse(c, -12 + i * 12, 16, 4, 4, "#3a2a2a");
    ellipse(c, -12 + ((Math.floor(t * 4) % 3) * 12), 16, 2, 2, "#ff6b5e");
    engine(c, -44, 0, 16, "150,240,200", t, e.id);
  } else if (k === "lancer") {
    const metal = c.createLinearGradient(0, -10, 0, 10);
    metal.addColorStop(0, "#fff0e8");
    metal.addColorStop(0.5, "#c87a8e");
    metal.addColorStop(1, "#4d2238");
    path(c, [[-28, 0], [-6, -9], [26, -2], [32, 0], [26, 2], [-6, 9]], metal);
    path(c, [[-18, -5], [-26, -16], [-8, -7]], "#a84f6c");
    path(c, [[-18, 5], [-26, 16], [-8, 7]], "#7d3550");
    ellipse(c, 10, 0, 6, 2.5, "#ffd2e4");
    engine(c, -28, 0, e.state === "diving" ? 30 : 16, "255,140,190", t, e.id);
  } else if (k === "mother") {
    const metal = c.createLinearGradient(0, -34, 0, 34);
    metal.addColorStop(0, "#e9eee6");
    metal.addColorStop(0.35, "#8a98a2");
    metal.addColorStop(1, "#1f2a38");
    const hull = [[-118, 6], [-90, -14], [-50, -22], [-28, -36], [28, -36], [50, -22], [90, -14], [118, 6], [86, 24], [30, 32], [-30, 32], [-86, 24]];
    path(c, hull, metal, "#d6dde2", 1);
    path(c, [[28, -36], [50, -22], [90, -14], [118, 6], [86, 24], [30, 32], [14, -34]], "rgba(8,12,20,0.38)");
    for (let i = 0; i < 8; i++) {
      c.fillStyle = Math.sin(t * 2 + i) > -0.4 ? "#ffe7b0" : "#3c3a3a";
      c.fillRect(-48 + i * 13, -20, 6, 3);
    }
    ellipse(c, 0, 26, 30, 6, e.launchIn < 0.6 ? "#ffcf8a" : "#55301e");
    for (const s of [-1, 1]) engine(c, s * 104, 14, 34, "255,170,110", t, s);
    if (e.hit > 0) {
      c.globalAlpha = Math.min(1, e.hit / 0.15) * 0.6;
      path(c, hull, "#fff4e4");
      c.globalAlpha = 1;
    }
  } else {
    const metal = c.createLinearGradient(0, -18, 0, 16);
    metal.addColorStop(0, "#f8dcc8");
    metal.addColorStop(0.5, k === "skimmer" ? "#c88ca7" : "#869fb7");
    metal.addColorStop(1, "#2e4260");
    path(c, [[-49, 4], [-33, -8], [-5, -8], [7, -17], [27, -13], [36, -4], [52, 0], [32, 12], [-36, 12]], metal, "#cfd5de", 1);
    path(c, [[-38, 2], [44, 2]], null, "#f2d4b3", 2);
    path(c, [[-6, -8], [17, -8]], null, "#9df0ee", 4);
    path(c, [[-2, -10], [8, -10]], null, "rgba(255,255,255,0.7)", 1.5);
    for (const x of [-24, 0, 24]) {
      ellipse(c, x, 11, 5, 3, "#293c58");
      ellipse(c, x, 13, 3, 2 + Math.sin(t * 20 + x) * 0.8, "#9ef0e8");
    }
    engine(c, -52, 0, 16, "150,240,230", t, e.id);
  }
  if (e.hit > 0 && k !== "mother") {
    c.globalAlpha = Math.min(1, e.hit / 0.15) * 0.6;
    ellipse(c, 0, 0, e.rx, e.ry, "#fff4e0");
    c.globalAlpha = 1;
  }
  if (e.state === "charging") {
    const pulse = 0.6 + Math.sin(t * 28) * 0.25;
    c.save();
    c.globalCompositeOperation = "lighter";
    glow(c, 0, 14, 26, "255,150,200", pulse);
    c.restore();
    path(c, [[-4, 18], [-20, 70], [20, 70], [4, 18]], "rgba(239,155,199,0.09)");
  }
  c.restore();
}
// Each ship's lights glint on the water beneath it.
function reflections(c, g) {
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const e of g.enemies) {
    if (!e.alive || e.y > SEA_Y) continue;
    const k = Math.max(0, 1 - (SEA_Y - e.y) / 480);
    c.fillStyle = `rgba(200,240,240,${0.25 * k})`;
    for (let i = 0; i < 4; i++) {
      const w = (e.rx || 40) * (1 - i * 0.2),
        x = e.x + Math.sin(g.time * 4 + i * 2 + e.id) * 4;
      c.fillRect(x - w / 2, SEA_Y - 12 + i * 3, w, 1);
    }
  }
  c.restore();
}
function charges(c, g) {
  for (const ch of g.charges) {
    const wet = ch.y > SEA_Y;
    if (wet)
      for (let i = 0; i < 4; i++) {
        const k = (g.time * 2 + i / 4) % 1;
        c.strokeStyle = `rgba(210,245,240,${0.5 * (1 - k)})`;
        c.lineWidth = 1;
        c.beginPath();
        c.arc(ch.x + Math.sin(k * 6 + i) * 4, ch.y - 10 - k * 30, 1.5 + k * 1.5, 0, TAU);
        c.stroke();
      }
    c.strokeStyle = "#8a8f94";
    c.lineWidth = 2;
    c.beginPath();
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU;
      c.moveTo(ch.x + Math.cos(a) * 6, ch.y + Math.sin(a) * 6);
      c.lineTo(ch.x + Math.cos(a) * 10, ch.y + Math.sin(a) * 10);
    }
    c.stroke();
    const body = c.createRadialGradient(ch.x - 2, ch.y - 2, 1, ch.x, ch.y, 8);
    body.addColorStop(0, "#9aa3aa");
    body.addColorStop(1, "#262c33");
    ellipse(c, ch.x, ch.y, 7, 7, body);
    const on = Math.sin(g.time * 14 + ch.sway) > 0;
    ellipse(c, ch.x, ch.y - 2, 2, 2, on ? "#ff6b5e" : "#5b2a2a");
    if (on) {
      c.save();
      c.globalCompositeOperation = "lighter";
      glow(c, ch.x, ch.y - 2, 14, "255,90,80", 0.7);
      c.restore();
    }
  }
}
function beams(c, g) {
  for (const ray of g.rays) {
    const a = Math.min(1, ray.life / 0.025),
      t = (SEA_Y - ray.y) / (ray.toY - ray.y),
      inWater = t > 0 && t < 1,
      ex = inWater ? ray.x + (ray.toX - ray.x) * t : ray.toX,
      ey = inWater ? SEA_Y : ray.toY;
    c.save();
    c.globalAlpha = a;
    c.globalCompositeOperation = "lighter";
    c.lineCap = "round";
    c.strokeStyle = "rgba(241,140,190,0.55)";
    c.lineWidth = 12;
    c.beginPath();
    c.moveTo(ray.x, ray.y);
    c.lineTo(ex, ey);
    c.stroke();
    c.strokeStyle = "#fff1ed";
    c.lineWidth = 2.5;
    c.stroke();
    if (inWater) {
      // The beam bends toward the vertical as it enters the water and scatters.
      const dx = ray.toX - ex,
        dy = ray.toY - ey,
        bentX = ex + dx * 0.75;
      c.strokeStyle = "rgba(241,140,190,0.35)";
      c.lineWidth = 18;
      c.beginPath();
      c.moveTo(ex, ey);
      c.lineTo(bentX, ey + dy);
      c.stroke();
      c.strokeStyle = "rgba(255,230,240,0.6)";
      c.lineWidth = 2;
      c.stroke();
      glow(c, ex, ey, 40, "255,200,220", 0.8);
    }
    glow(c, ray.toX, ray.toY, 30, "255,190,210", 0.7);
    c.restore();
  }
}
function splashes(c, g) {
  for (const s of g.splashes) {
    const k = 1 - s.life / s.max,
      size = s.size;
    c.strokeStyle = `rgba(220,245,245,${(1 - k) * 0.7})`;
    c.lineWidth = 1.2;
    c.beginPath();
    c.ellipse(s.x, SEA_Y, 4 + k * 26 * size, 1 + k * 3 * size, 0, 0, TAU);
    c.stroke();
    c.fillStyle = `rgba(230,250,250,${(1 - k) * 0.8})`;
    for (let i = 0; i < 6; i++) {
      const vx = (i - 2.5) * 16 * size,
        vy = -(50 + (i % 3) * 20) * size,
        tt = k * 0.6;
      c.fillRect(s.x + vx * tt, SEA_Y + vy * tt + 0.5 * 300 * tt * tt, 2, 2);
    }
  }
}
function storm(c, g) {
  const t = g.time,
    x0 = VX0(),
    span = VX1() - x0;
  c.strokeStyle = "rgba(180,200,215,0.28)";
  c.lineWidth = 1;
  c.beginPath();
  for (let i = 0; i < 160; i++) {
    const x = x0 + ((noise(i * 3) * span + t * 220) % span),
      y = 80 + ((noise(i * 7) * 480 + t * 900) % 480);
    c.moveTo(x, y);
    c.lineTo(x - 5, y + 16);
  }
  c.stroke();
  if (g.lightning > 0) {
    const k = g.lightning / 0.35,
      lx = g.lightningX ?? 600;
    c.save();
    c.globalCompositeOperation = "lighter";
    c.fillStyle = `rgba(200,220,255,${0.25 * k})`;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = `rgba(235,240,255,${k})`;
    c.lineWidth = 2.5;
    c.beginPath();
    let x = lx,
      y = 90;
    c.moveTo(x, y);
    let seed = Math.floor(lx);
    while (y < SEA_Y - 14) {
      y += 24 + noise(seed++) * 26;
      x += (noise(seed++) - 0.5) * 50;
      c.lineTo(x, Math.min(y, SEA_Y - 14));
    }
    c.stroke();
    c.restore();
  }
}
function escapeCraft(c, g) {
  const t = g.phaseTime;
  if (t < 1.6) return;
  const p = g.escape,
    s = 0.28;
  c.save();
  c.globalCompositeOperation = "lighter";
  glow(c, p.x - 12, p.y + 10, 60, "255,190,170", 0.6);
  c.restore();
  c.save();
  c.translate(p.x, p.y);
  c.rotate(-Math.min(0.4, (t - 1.6) * 0.06));
  c.scale(s, s);
  path(c, [[-150, -8], [-85, -16], [-21, -27], [21, -27], [85, -16], [150, -8], [150, 8], [85, 16], [21, 27], [-21, 27], [-85, 16], [-150, 8]], "#e57a84");
  path(c, [[-135, 0], [135, 0]], null, "#fff3d1", 5);
  c.restore();
  const stretch = Math.max(0, t - 1.6);
  path(c, [[p.x - 3, p.y + 8], [p.x - stretch * 8, p.y + 25 + stretch * 15]], null, "rgba(167,237,219,0.35)", 3);
}
function effects(c, g) {
  for (const p of g.particles) {
    const a = Math.min(1, p.life * 1.7);
    if (p.kind === "bubble") {
      c.strokeStyle = `rgba(215,245,240,${a * 0.7})`;
      c.lineWidth = 1;
      c.beginPath();
      c.arc(p.x, p.y, p.size, 0, TAU);
      c.stroke();
    } else if (p.kind === "debris") {
      c.globalAlpha = a;
      c.fillStyle = p.y > SEA_Y ? "#3d4a52" : p.color;
      c.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size * 0.7);
      c.globalAlpha = 1;
    }
  }
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const p of g.particles) {
    if (p.kind === "bubble" || p.kind === "debris") continue;
    c.globalAlpha = Math.min(1, p.life * 1.7) * (p.y > SEA_Y ? 0.6 : 1);
    ellipse(c, p.x, p.y, p.size, p.size, p.color);
  }
  c.globalAlpha = 1;
  for (const r of g.ripples) {
    if (!r.flash) continue;
    const k = r.life / r.max;
    glow(c, r.x, r.y, r.r * (1.3 - k * 0.3), "255,236,200", k);
  }
  if (g.pulseFx > 0) {
    const k = 1 - g.pulseFx,
      rr = 40 + k * 900;
    c.strokeStyle = `rgba(150,255,230,${g.pulseFx * 0.8})`;
    c.lineWidth = 6 * g.pulseFx + 1;
    c.beginPath();
    c.ellipse(600, 480, rr, rr * 0.55, 0, Math.PI, TAU);
    c.stroke();
    glow(c, 600, 480, 120, "150,255,230", g.pulseFx * 0.6);
  }
  c.restore();
  if (g.shockwave > 0) {
    c.save();
    c.globalAlpha = g.shockwave * 0.3;
    ellipse(c, 600, SEA_Y, Math.max(1, (0.7 - g.shockwave) * W), Math.max(1, (0.7 - g.shockwave) * H), "rgba(181,246,224,0.05)");
    c.restore();
  }
}
function vignette(c) {
  const v = c.createRadialGradient(W / 2, H * 0.55, 380, W / 2, H * 0.55, 900);
  v.addColorStop(0, "rgba(0,0,0,0)");
  v.addColorStop(1, "rgba(0,0,0,0.4)");
  c.fillStyle = v;
  c.fillRect(0, 0, W, H);
}
function hud(c, g) {
  c.fillStyle = "rgba(5,16,29,0.92)";
  c.fillRect(0, 0, W, 78);
  text(c, "ATLANTIS", 25, 33, 22, C.gold);
  text(c, "THE CITY BENEATH THE SEA", 26, 56, 10, "#8faeb2");
  text(c, `WAVE ${String(g.wave).padStart(2, "0")}`, 300, 32, 20, C.cyan, "center");
  text(c, g.mode === "coop" ? "LOCAL CO-OP" : g.mode === "sentries" ? "SIDE BATTERIES" : "FULL DEFENSE", 300, 55, 10, "#98b9b7", "center");
  const ready = g.pulse >= 1 && g.city[0].alive;
  text(c, "TRIDENT", 445, 27, 10, "#98b9b7", "center");
  bar(c, 400, 35, 90, 7, g.pulse, ready ? (Math.sin(g.time * 8) > 0 ? "#b6fff0" : "#5fe0c4") : "#5fa8a0");
  text(c, !g.city[0].alive ? "OFFLINE" : ready ? "READY · E" : `${Math.floor(g.pulse * 100)}%`, 445, 60, 10, ready ? "#b6fff0" : "#a4bdb5", "center");
  const alive = g.city.filter((b) => b.alive).length;
  text(c, `CITY ${alive}/7`, 600, 27, 13, C.ivory, "center");
  for (let i = 0; i < 7; i++) {
    c.fillStyle = g.city[i].alive ? (i === 0 ? "#e4ce9d" : "#9adcc3") : "#41535e";
    c.fillRect(554 + i * 14, 39, 9, 13);
  }
  const up = shieldActive(g);
  text(c, !g.city[0].alive ? "FIELD LOST" : up ? `FIELD ${Math.round(g.field)}%` : "FIELD DOWN", 800, 27, 12, up ? C.cyan : "#f5ab98", "center", 600);
  bar(c, 740, 35, 120, 7, g.city[0].alive ? g.field / 100 : 0, up ? (g.field < 35 ? "#ffcf8a" : "#8ef0db") : "#f58c78");
  text(c, `${g.reserves} REBUILD CREDIT${g.reserves === 1 ? "" : "S"}`, 800, 60, 10, "#a4bdb5", "center");
  text(c, String(g.score).padStart(6, "0"), 1170, 35, 24, C.ivory, "right");
  text(c, "MISSION POINTS", 1170, 56, 10, "#9db4b2", "right");
  const m = multiplier(g);
  text(c, "CHAIN", 960, 27, 10, "#98b9b7", "center");
  text(c, `×${m}`, 960, 52, m > 1 ? 22 : 18, m > 1 ? "#ffe3a3" : "#6f8f8c", "center", 700);
  text(c, `${g.chain} HIT${g.chain === 1 ? "" : "S"}`, 960, 68, 9, "#a4bdb5", "center");
  const mother = g.enemies.find((e) => e.kind === "mother" && e.alive);
  let noteY = 105;
  if (mother) {
    text(c, "MOTHERSHIP", 600, 96, 10, "#ffb4a0", "center", 700);
    bar(c, 450, 102, 300, 6, mother.hp / mother.maxHp, "#ff7a62");
    noteY = 198;
  }
  if (g.banditWarning > 0) text(c, "BANDIT APPROACHING", 600, noteY + 3, 15, "#ffd49b", "center");
  else if (g.noticeTime > 0 && g.phase === "playing") text(c, g.notice, 600, noteY, 14, "#c7ded1", "center");
}
export function render(c, g, { hud: showHud = true } = {}) {
  lights = [];
  const pal = palette(g);
  c.save();
  if (g.shake > 0) c.translate(Math.sin(g.time * 70) * g.shake * 5, Math.cos(g.time * 53) * g.shake * 3);
  sky(c, g, pal);
  water(c, g, pal);
  seabed(c, g, pal);
  kelp(c, g);
  for (const b of g.city) building(c, b, g);
  // Depth haze: deeper water swallows colour and light.
  const haze = c.createLinearGradient(0, SEA_Y, 0, H);
  haze.addColorStop(0, "rgba(10,40,52,0)");
  haze.addColorStop(1, `rgba(${pal.name === "storm" ? "3,14,22" : "4,20,32"},0.5)`);
  c.fillStyle = haze;
  c.fillRect(0, SEA_Y, W, H - SEA_Y);
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const [x, y, r, rgb, a] of lights) glow(c, x, y, r, rgb, a * 0.6);
  c.restore();
  forceField(c, g);
  for (const name of ["left", "center", "right"]) post(c, g, name);
  surface(c, g, pal);
  reflections(c, g);
  charges(c, g);
  for (const e of g.enemies) if (e.alive) vessel(c, e, g.time);
  c.save();
  c.globalCompositeOperation = "lighter";
  c.lineCap = "round";
  for (const shot of g.shots) {
    c.strokeStyle = "rgba(150,245,220,0.3)";
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(shot.x, shot.y);
    c.lineTo(shot.x - shot.vx * 0.035, shot.y - shot.vy * 0.035);
    c.stroke();
    c.strokeStyle = "#e0fff2";
    c.lineWidth = 2.5;
    c.stroke();
  }
  c.restore();
  beams(c, g);
  splashes(c, g);
  effects(c, g);
  if (pal.name === "storm") storm(c, g);
  if (["evacuating", "over"].includes(g.phase)) escapeCraft(c, g);
  c.restore();
  vignette(c);
  if (showHud) hud(c, g);
  if (g.phase === "intermission") {
    c.fillStyle = "rgba(4,24,39,0.72)";
    c.fillRect(0, 78, W, H - 78);
    text(c, `WAVE ${g.wave} REPELLED`, 600, 270, 42, C.ivory, "center");
    text(c, `+${g.lastBonus.toLocaleString()} CITY SURVIVAL BONUS`, 600, 320, 19, C.gold, "center");
    text(
      c,
      g.lastRepairs.length
        ? `${g.lastRepairs.length} INSTALLATION${g.lastRepairs.length === 1 ? "" : "S"} REBUILT`
        : "THE CITY HOLDS. THE NEXT ATTACK IS COMING.",
      600,
      359,
      14,
      C.cyan,
      "center",
    );
    const next = PALETTES[g.wave % 4].name;
    text(c, `NEXT: ${next === "storm" ? "A STORM AT SEA" : next.toUpperCase()}${(g.wave + 1) % 3 === 0 ? " · MOTHERSHIP" : ""}`, 600, 392, 12, "#9db4b2", "center");
  }
  if (g.phase === "evacuating" && g.phaseTime > 2.3) {
    text(c, "ATLANTIS FALLS.", 600, 180, 26, C.ivory, "center");
    text(c, "Something survives.", 600, 211, 17, C.gold, "center");
  }
}
