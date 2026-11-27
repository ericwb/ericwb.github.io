import {
  W,
  H,
  PY,
  road,
  branch,
  clamp,
  sectorAt,
  featureAt,
  sectorFeatures,
  weatherAt,
  waterAt,
  branchAt,
  THEMES,
  SECTOR,
  SECTORS,
  BOSS_AT,
  VAN_WINDOW,
} from "./model.mjs";
const TAU = Math.PI * 2,
  hash = (n) => {
    const v = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
    return v - Math.floor(v);
  },
  smooth = (u) => u * u * (3 - 2 * u);

// ---------------------------------------------------------------- primitives
function poly(c, pts, fill, stroke, width = 1) {
  c.beginPath();
  for (let i = 0; i < pts.length; i++)
    i ? c.lineTo(pts[i][0], pts[i][1]) : c.moveTo(pts[i][0], pts[i][1]);
  c.closePath();
  if (fill) {
    c.fillStyle = fill;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}
function oval(c, x, y, rx, ry, color, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, TAU);
  c.fillStyle = color;
  c.fill();
}
function line(c, x, y, xx, yy, color, width = 1, cap = "butt") {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = cap;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(xx, yy);
  c.stroke();
  c.lineCap = "butt";
}
function text(
  c,
  value,
  x,
  y,
  size = 12,
  color = "#e4ecdf",
  align = "left",
  weight = 600,
  family = '"DM Sans",sans-serif',
  spacing = 0,
) {
  c.fillStyle = color;
  c.font = `${weight} ${size}px ${family}`;
  c.textAlign = align;
  c.letterSpacing = spacing + "px";
  c.fillText(value, x, y);
  c.letterSpacing = "0px";
}
const DISPLAY = 'Outfit,"DM Sans",sans-serif';
function round(c, x, y, w, h, r, color, stroke, sw = 1) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  if (color) {
    c.fillStyle = color;
    c.fill();
  }
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = sw;
    c.stroke();
  }
}
function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) =>
    Array.isArray(s)
      ? g.addColorStop(s[0], s[1])
      : g.addColorStop(i / (stops.length - 1), s),
  );
  return g;
}
function rad(c, x, y, r0, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) =>
    Array.isArray(s)
      ? g.addColorStop(s[0], s[1])
      : g.addColorStop(i / (stops.length - 1), s),
  );
  return g;
}
const sy = (g, z) => PY - (z - g.distance);

// ------------------------------------------------- sprite & texture caching
// Static artwork is rendered once to an offscreen canvas at 2× and stamped.
// Without offscreen canvases (tests, very old browsers) it is drawn directly.
function canvasOf(w, h) {
  try {
    if (typeof globalThis.OffscreenCanvas === "function")
      return new globalThis.OffscreenCanvas(w, h);
    const d = globalThis.document;
    if (d && typeof d.createElement === "function") {
      const cv = d.createElement("canvas");
      cv.width = w;
      cv.height = h;
      return cv;
    }
  } catch {}
  return null;
}
const sprites = new Map(),
  SS = 2;
function sprite(key, w, h, draw) {
  let s = sprites.get(key);
  if (s === undefined) {
    s = null;
    const cv = canvasOf(Math.ceil(w * SS), Math.ceil(h * SS)),
      cx = cv?.getContext?.("2d");
    if (cx && typeof cx.drawImage === "function") {
      cx.scale(SS, SS);
      cx.translate(w / 2, h / 2);
      draw(cx);
      s = cv;
    }
    sprites.set(key, s);
  }
  return s;
}
function stamp(c, key, w, h, x, y, draw, rot = 0, alpha = 1) {
  const s = sprite(key, w, h, draw);
  if (alpha !== 1) c.globalAlpha = alpha;
  if (s) {
    if (rot) {
      c.save();
      c.translate(x, y);
      c.rotate(rot);
      c.drawImage(s, -w / 2, -h / 2, w, h);
      c.restore();
    } else c.drawImage(s, x - w / 2, y - h / 2, w, h);
  } else {
    c.save();
    c.translate(x, y);
    if (rot) c.rotate(rot);
    draw(c);
    c.restore();
  }
  if (alpha !== 1) c.globalAlpha = 1;
}
const patterns = new Map();
function pattern(c, key) {
  if (patterns.has(key)) return patterns.get(key);
  let p = null;
  const T = 256,
    cv = canvasOf(T, T),
    cx = cv?.getContext?.("2d");
  if (cx && typeof cx.drawImage === "function") {
    TEXTURES[key](cx, T, rng(key.length * 977 + key.charCodeAt(0)));
    p = c.createPattern(cv, "repeat") || null;
  }
  patterns.set(key, p);
  return p;
}
function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
function speckle(c, T, r, n, colors, size = [0.6, 2]) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = colors[Math.floor(r() * colors.length)];
    const s = size[0] + r() * (size[1] - size[0]),
      x = r() * T,
      y = r() * T;
    c.beginPath();
    c.ellipse(x, y, s, s * (0.6 + r() * 0.5), r() * 3, 0, TAU);
    c.fill();
  }
}
function blades(c, T, r, n, colors) {
  c.lineWidth = 1.1;
  for (let i = 0; i < n; i++) {
    const x = r() * T,
      y = r() * T;
    c.strokeStyle = colors[Math.floor(r() * colors.length)];
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + (r() - 0.5) * 5, y - 3 - r() * 4);
    c.stroke();
  }
}

// ------------------------------------------------------------------ palettes
const PAL = {
  forest: {
    ground: "#3e5b3a",
    g2: "#527347",
    g3: "#2c4530",
    shoulder: "#7b7461",
    accent: "#79b862",
  },
  river: {
    ground: "#5e7c43",
    g2: "#7a9659",
    g3: "#4a6536",
    shoulder: "#8b8468",
    accent: "#63b6c8",
  },
  desert: {
    ground: "#c79c66",
    g2: "#dcb47e",
    g3: "#a97d4e",
    shoulder: "#b48e62",
    accent: "#eba45b",
  },
  city: {
    ground: "#4d535a",
    g2: "#5b6268",
    g3: "#3d4349",
    shoulder: "#8b8f8f",
    accent: "#a58bff",
  },
  snow: {
    ground: "#dce6ee",
    g2: "#f3f7fa",
    g3: "#b9cada",
    shoulder: "#c6d1d9",
    accent: "#bfe3f7",
  },
  coast: {
    ground: "#9b985a",
    g2: "#b4ac6a",
    g3: "#7d814f",
    shoulder: "#c3b285",
    accent: "#ff9a6a",
  },
};
const TEXTURES = {
  forest(c, T, r) {
    c.fillStyle = PAL.forest.ground;
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 900, ["#4a6a41", "#34503333", "#2b432d", "#5a7a4a"], [1, 5]);
    speckle(c, T, r, 160, ["#6b5a3c66", "#7a684555"], [1, 2.5]);
    blades(c, T, r, 260, ["#6d8f55", "#5b7c49", "#26402a"]);
  },
  river(c, T, r) {
    c.fillStyle = PAL.river.ground;
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 900, ["#6c8a4c", "#55733d", "#82a060", "#4b6838"], [1, 5]);
    blades(c, T, r, 320, ["#8eab64", "#6a8a49", "#47612f"]);
    speckle(c, T, r, 40, ["#f2ecd0", "#f3d66b", "#e8a5b8"], [1, 1.6]);
  },
  desert(c, T, r) {
    c.fillStyle = PAL.desert.ground;
    c.fillRect(0, 0, T, T);
    for (let i = 0; i < 26; i++) {
      const y = r() * T,
        a = r() * 4;
      c.strokeStyle = i % 2 ? "#e2bd8a55" : "#a1764a44";
      c.lineWidth = 1.5;
      c.beginPath();
      for (let x = -4; x <= T + 4; x += 8)
        x < 0
          ? c.moveTo(x, y + Math.sin(x * 0.05 + a) * 4)
          : c.lineTo(x, y + Math.sin(x * 0.05 + a) * 4);
      c.stroke();
    }
    speckle(c, T, r, 700, ["#d6ae78", "#b68858", "#e6c592", "#9f7449"], [0.6, 2.2]);
    speckle(c, T, r, 30, ["#8d6a4a", "#7a5c43"], [1.5, 3.5]);
  },
  city(c, T, r) {
    c.fillStyle = PAL.city.ground;
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 700, ["#585e64", "#454b51", "#62686e"], [0.6, 2]);
    c.strokeStyle = "#3c4147";
    c.lineWidth = 1;
    for (let i = 0; i <= T; i += 32) {
      line(c, i, 0, i, T, "#3d4248", 1);
      line(c, 0, i, T, i, "#3d4248", 1);
    }
    speckle(c, T, r, 12, ["#33383d88", "#2d323766"], [4, 10]);
  },
  snow(c, T, r) {
    c.fillStyle = PAL.snow.ground;
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 500, ["#cdd9e4", "#eef3f7", "#c3d2df", "#f7fafc"], [1.5, 7]);
    speckle(c, T, r, 200, ["#ffffff"], [0.4, 1]);
    for (let i = 0; i < 14; i++) {
      const y = r() * T;
      c.strokeStyle = "#c4d3e022";
      c.lineWidth = 3;
      c.beginPath();
      c.moveTo(0, y);
      c.bezierCurveTo(T / 3, y + 8, (2 * T) / 3, y - 8, T, y);
      c.stroke();
    }
  },
  coast(c, T, r) {
    c.fillStyle = PAL.coast.ground;
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 800, ["#a9a464", "#8b8c53", "#c0b479", "#7a7e4b"], [1, 4.5]);
    speckle(c, T, r, 40, ["#d6c493aa"], [4, 10]);
    blades(c, T, r, 200, ["#c1b877", "#87884e"]);
  },
  asphalt(c, T, r) {
    c.fillStyle = "#383e43";
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 2600, ["#454c51", "#2e3439", "#4c5358", "#30363b", "#565d61"], [0.4, 1.3]);
    speckle(c, T, r, 20, ["#2a2f3433", "#4a50551c"], [8, 22]);
  },
  sand(c, T, r) {
    c.fillStyle = "#e2cf9f";
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 900, ["#d5c08e", "#ecdcb0", "#c9b17c", "#f3e6c2"], [0.5, 1.8]);
  },
  works(c, T, r) {
    c.fillStyle = "#6c655a";
    c.fillRect(0, 0, T, T);
    speckle(c, T, r, 1600, ["#857d70", "#57514a", "#9a9182", "#4a4540"], [0.8, 2.6]);
  },
};

// ----------------------------------------------------------- scenery sprites
function shadowBlob(c, x, y, rx, ry, a = 0.28) {
  oval(c, x, y, rx, ry, `rgba(10,22,18,${a})`);
}
function pine(c, R, v, snow = false) {
  shadowBlob(c, R * 0.35, R * 0.32, R * 0.95, R * 0.8, 0.3);
  const layers = [
    [1, snow ? "#2e4a3f" : "#1f3a2a"],
    [0.76, snow ? "#3d5e4d" : "#2b4d33"],
    [0.52, snow ? "#4f7360" : "#3b6340"],
    [0.28, snow ? "#668a76" : "#507a4c"],
  ];
  const n = 9 + (v % 3);
  layers.forEach(([s, color], li) => {
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
      const a = (i / (n * 2)) * TAU + li * 0.3 + v,
        rr = R * s * (i % 2 ? 0.58 : 1);
      pts.push([Math.cos(a) * rr - li * 1.2, Math.sin(a) * rr - li * 1.4]);
    }
    poly(c, pts, color);
    if (snow && li < 3) {
      for (let i = 0; i < n; i++) {
        const a = (i / n) * TAU + li * 0.3 + v + 0.1,
          rr = R * s * 0.82;
        oval(c, Math.cos(a) * rr - li, Math.sin(a) * rr - li - 1, R * 0.12, R * 0.08, "#f1f6f9", a);
      }
    }
  });
  oval(c, -R * 0.12, -R * 0.14, R * 0.1, R * 0.1, snow ? "#f4f8fb" : "#6f9a5c");
}
function oak(c, R, v, palette = ["#2f4e2c", "#3f6a37", "#5a8a47", "#7aa95b"]) {
  shadowBlob(c, R * 0.4, R * 0.35, R * 1.05, R * 0.9, 0.3);
  const r = rng(v * 31 + 7);
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU,
      d = R * 0.45 * r();
    oval(c, Math.cos(a) * d, Math.sin(a) * d, R * 0.55, R * 0.5, palette[0]);
  }
  for (let i = 0; i < 7; i++) {
    const a = r() * TAU,
      d = R * 0.4 * r();
    oval(c, Math.cos(a) * d - 2, Math.sin(a) * d - 3, R * 0.42, R * 0.38, palette[1]);
  }
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU,
      d = R * 0.3 * r();
    oval(c, Math.cos(a) * d - R * 0.18, Math.sin(a) * d - R * 0.2, R * 0.26, R * 0.22, palette[2]);
  }
  for (let i = 0; i < 4; i++)
    oval(c, -R * 0.3 + r() * R * 0.2, -R * 0.35 + r() * R * 0.2, R * 0.11, R * 0.09, palette[3]);
}
function bush(c, R, v, palette) {
  oak(c, R, v, palette);
}
function rock(c, R, v, colors = ["#7c7a72", "#a3a196", "#5e5d57"], cap) {
  const r = rng(v * 17 + 3),
    pts = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU,
      rr = R * (0.7 + r() * 0.35);
    pts.push([Math.cos(a) * rr, Math.sin(a) * rr * 0.85]);
  }
  poly(c, pts.map(([x, y]) => [x + R * 0.3, y + R * 0.3]), "rgba(10,20,20,.28)");
  poly(c, pts, colors[0]);
  poly(c, [pts[3], pts[4], pts[5], pts[6], [0, 0]], colors[1]);
  poly(c, [pts[0], pts[1], pts[2], [0, 0]], colors[2]);
  if (cap) poly(c, pts.slice(3, 7).concat([[R * 0.1, -R * 0.05]]), cap);
}
function cactus(c, R, v) {
  // The long shadow is the readable side silhouette of a saguaro.
  c.fillStyle = "rgba(90,55,30,.2)";
  c.beginPath();
  c.roundRect(2, -4, R * 2.2, 8, 4);
  c.roundRect(R * 0.75, -R * 0.75, 7, R * 0.75, 3.5);
  c.roundRect(R * 1.35, 0, 7, R * 0.6, 3.5);
  c.fill();
  oval(c, 0, 0, R * 0.42, R * 0.42, "#3f7046");
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    line(c, 0, 0, Math.cos(a) * R * 0.4, Math.sin(a) * R * 0.4, "#2c5535", 1.2);
  }
  oval(c, -R * 0.1, -R * 0.1, R * 0.17, R * 0.17, "#6a9c66");
  for (const s of v % 2 ? [-1, 1] : [1]) {
    oval(c, s * R * 0.7, R * 0.1 * s, R * 0.24, R * 0.24, "#3b6a43");
    oval(c, s * R * 0.66, R * 0.06 * s, R * 0.1, R * 0.1, "#6a9c66");
  }
}
function scrub(c, R, v) {
  const r = rng(v * 13 + 1);
  shadowBlob(c, R * 0.3, R * 0.3, R * 0.8, R * 0.6, 0.18);
  for (let i = 0; i < 14; i++) {
    const a = r() * TAU,
      l = R * (0.4 + r() * 0.6);
    line(c, 0, 0, Math.cos(a) * l, Math.sin(a) * l, i % 3 ? "#8a7048" : "#a08a5a", 1.4);
  }
  for (let i = 0; i < 6; i++)
    oval(c, (r() - 0.5) * R, (r() - 0.5) * R, R * 0.18, R * 0.14, "#8c8f58");
}
function mesa(c, R, v) {
  const r = rng(v * 41 + 9),
    base = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * TAU,
      rr = R * (0.75 + r() * 0.3);
    base.push([Math.cos(a) * rr * 1.25, Math.sin(a) * rr]);
  }
  poly(c, base.map(([x, y]) => [x + R * 0.55, y + R * 0.45]), "rgba(80,40,20,.3)");
  const tiers = ["#8f4f33", "#a9603d", "#c0764b", "#d58f5f"];
  tiers.forEach((color, i) => {
    const s = 1 - i * 0.18;
    poly(c, base.map(([x, y]) => [x * s - i * 3, y * s - i * 3]), color);
    c.strokeStyle = "#f0b07a55";
    c.lineWidth = 1;
    c.stroke();
  });
  for (let i = 0; i < 6; i++)
    line(c, (r() - 0.5) * R, (r() - 0.5) * R * 0.6, (r() - 0.5) * R, (r() - 0.5) * R * 0.6, "#7a3f2a66", 1);
}
function palm(c, R, v) {
  c.save();
  c.translate(R * 0.5, R * 0.4);
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + v;
    c.fillStyle = "rgba(30,40,20,.25)";
    c.beginPath();
    c.ellipse(Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, R * 0.5, R * 0.13, a, 0, TAU);
    c.fill();
  }
  c.restore();
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + v;
    c.save();
    c.rotate(a);
    c.fillStyle = i % 2 ? "#4f7d3c" : "#3d6a31";
    c.beginPath();
    c.moveTo(0, 0);
    c.quadraticCurveTo(R * 0.5, -R * 0.22, R, 0);
    c.quadraticCurveTo(R * 0.5, R * 0.18, 0, 0);
    c.fill();
    line(c, 2, 0, R * 0.95, 0, "#7fae5e", 1);
    c.restore();
  }
  oval(c, 0, 0, R * 0.14, R * 0.14, "#8a6a3e");
}
function hay(c, R) {
  shadowBlob(c, R * 0.4, R * 0.35, R, R * 0.9, 0.3);
  oval(c, 0, 0, R, R, "#c9a85a");
  c.strokeStyle = "#a48543";
  c.lineWidth = 1.4;
  c.beginPath();
  for (let a = 0; a < TAU * 3; a += 0.2) {
    const rr = (a / (TAU * 3)) * R * 0.9;
    a ? c.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : c.moveTo(0, 0);
  }
  c.stroke();
  oval(c, -R * 0.3, -R * 0.35, R * 0.3, R * 0.2, "#e6c97c88");
}
function log(c, R, v) {
  c.save();
  c.rotate(v);
  round(c, -R + 5, -R * 0.18 + 5, R * 2, R * 0.36, R * 0.18, "rgba(10,20,10,.3)");
  round(c, -R, -R * 0.18, R * 2, R * 0.36, R * 0.18, "#6b4f33");
  line(c, -R + 4, -R * 0.06, R - 4, -R * 0.06, "#8c6a46", 2);
  oval(c, R - 2, 0, R * 0.12, R * 0.17, "#b9956a");
  c.restore();
}
function pond(c, R, v, frozen = false) {
  const r = rng(v * 7 + 2),
    pts = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * TAU,
      rr = R * (0.8 + r() * 0.25);
    pts.push([Math.cos(a) * rr * 1.4, Math.sin(a) * rr]);
  }
  poly(c, pts.map(([x, y]) => [x * 1.08, y * 1.1]), frozen ? "#c6d6e3" : "#5d6b3f");
  poly(c, pts, frozen ? lin(c, -R, -R, R, R, ["#e5f1f8", "#a9c8dc", "#cfe2ee"]) : lin(c, -R, -R, R, R, ["#3f7a83", "#285866"]));
  if (frozen) {
    for (let i = 0; i < 6; i++)
      line(c, (r() - 0.5) * R * 2, (r() - 0.5) * R, (r() - 0.5) * R * 2, (r() - 0.5) * R, "#ffffffaa", 1);
  } else {
    for (let i = 0; i < 5; i++)
      oval(c, (r() - 0.5) * R * 1.8, (r() - 0.5) * R, 5, 4, "#5f8f48");
    line(c, -R * 0.6, -R * 0.3, R * 0.1, -R * 0.4, "#ffffff44", 2);
  }
}
const SCENERY = {
  forest(c, v, k) {
    if (k < 0.55) pine(c, 30 + (v % 4) * 6, v);
    else if (k < 0.8) oak(c, 26 + (v % 3) * 7, v);
    else if (k < 0.92) bush(c, 14, v, ["#2c4a2b", "#3d6534", "#58833f", "#76a052"]);
    else if (k < 0.97) log(c, 22, v);
    else rock(c, 14, v);
  },
  river(c, v, k) {
    if (k < 0.45) oak(c, 26 + (v % 3) * 8, v, ["#3a5a2c", "#4f7a3a", "#6a9850", "#8cbc66"]);
    else if (k < 0.6) pine(c, 24, v);
    else if (k < 0.78) bush(c, 13, v, ["#3a5a2c", "#4f7a3a", "#6a9850", "#9ec46e"]);
    else if (k < 0.93) hay(c, 13);
    else rock(c, 12, v);
  },
  desert(c, v, k) {
    if (k < 0.32) cactus(c, 22 + (v % 3) * 3, v);
    else if (k < 0.72) scrub(c, 13 + (v % 3) * 3, v);
    else if (k < 0.92) rock(c, 15 + (v % 3) * 4, v, ["#a5653f", "#c98458", "#7f4a30"]);
    else mesa(c, 70 + (v % 3) * 14, v);
  },
  snow(c, v, k) {
    if (k < 0.66) pine(c, 28 + (v % 4) * 5, v, true);
    else if (k < 0.86) rock(c, 15 + (v % 3) * 4, v, ["#6f7a83", "#97a3ab", "#4f5961"], "#f2f6f9");
    else if (k < 0.96) bush(c, 12, v, ["#8ea2b0", "#c8d6e0", "#e8f0f5", "#ffffff"]);
    else pond(c, 40, v, true);
  },
  coast(c, v, k) {
    if (k < 0.4) palm(c, 30 + (v % 3) * 5, v);
    else if (k < 0.7) bush(c, 13, v, ["#5d6b35", "#7a8743", "#97a356", "#b8c070"]);
    else if (k < 0.9) rock(c, 15 + (v % 3) * 4, v, ["#8a8378", "#b3ab9c", "#6a645b"]);
    else scrub(c, 14, v);
  },
};
const SIZE_OF = { mesa: 260, pond: 150 };

// ------------------------------------------------------------- ground layer
function themeIndex(z) {
  return sectorAt(z).theme;
}
function fillPattern(c, key, y0, h, off, alpha = 1) {
  const p = pattern(c, key);
  if (alpha !== 1) c.globalAlpha = alpha;
  if (p) {
    c.save();
    c.translate(0, off);
    c.fillStyle = p;
    c.fillRect(0, y0 - off, W, h);
    c.restore();
  } else {
    c.fillStyle = PAL[key]?.ground ?? "#555";
    c.fillRect(0, y0, W, h);
  }
  if (alpha !== 1) c.globalAlpha = 1;
}
function ground(c, g) {
  const off = ((g.distance % 256) + 256) % 256,
    BAND = 8,
    BLEND = 1100;
  let runStart = 0,
    runKey = null;
  const flush = (end) => {
    if (runKey !== null && end > runStart)
      fillPattern(c, THEMES[runKey].id, runStart, end - runStart, off);
  };
  for (let y = 0; y < H; y += BAND) {
    const z = g.distance + PY - (y + BAND / 2),
      s = sectorAt(z);
    if (s.local < BLEND && z > SECTOR) {
      flush(y);
      runKey = null;
      const prev = sectorAt(z - s.local - 1).theme;
      fillPattern(c, THEMES[prev].id, y, BAND, off);
      fillPattern(c, THEMES[s.theme].id, y, BAND, off, smooth(s.local / BLEND));
      runStart = y + BAND;
      continue;
    }
    if (s.theme !== runKey) {
      flush(y);
      runKey = s.theme;
      runStart = y;
    }
  }
  flush(H);
}
// Things that sit beside the road, anchored to the world.
function scenery(c, g) {
  const water = g.route === "water",
    ROW = 92,
    start = Math.floor((g.distance + PY - H - 160) / ROW),
    end = Math.ceil((g.distance + PY + 160) / ROW);
  for (let row = end; row >= start; row--)
    for (let col = 0; col < 13; col++) {
      const id = row * 29 + col,
        z = row * ROW + hash(id + 600) * 70,
        x = col * 98 + hash(id) * 75 - 20,
        roll = hash(id + 87),
        theme = THEMES[themeIndex(z)].id;
      if (theme === "city") continue;
      const density = theme === "forest" ? 0.6 : theme === "snow" ? 0.5 : theme === "desert" ? 0.26 : 0.36;
      if (roll > density) continue;
      const kind = hash(id + 33),
        v = Math.floor(hash(id + 44) * 12),
        big = theme === "desert" && kind >= 0.92 ? "mesa" : theme === "snow" && kind >= 0.96 ? "pond" : null,
        size = big ? SIZE_OF[big] : 96,
        r = road(z, waterAt(g, z)),
        clear = r.width / 2 + (big ? 200 : 62) + (r.walls ? 60 : 0);
      if (Math.abs(x - r.x) < clear) continue;
      if (theme === "coast" && x < r.x) continue; // ocean side
      if (riverAt(g, z, 160)) continue;
      const b = branchAt(g.gateZ, z) ?? (g.waterFrom != null ? branchAt(g.waterFrom, z) : null);
      if (b && Math.abs(x - b.x) < 140) continue;
      if (g.gateZ - z < 260 && z - g.gateZ < 300 && x > r.x) continue;
      const y = sy(g, z);
      if (y < -size || y > H + size) continue;
      stamp(c, `${theme}:${big ?? Math.floor(kind * 20)}:${v}`, size, size, x, y, (cx) =>
        SCENERY[theme](cx, v, kind),
      );
    }
}
// River and inlet water under bridges (z range of the bridge deck).
function riverAt(g, z, pad = 0) {
  const s = sectorAt(z),
    id = THEMES[s.theme].id;
  for (const f of sectorFeatures(z))
    if (f.type === "bridge" && s.local > f.from + 120 - pad && s.local < f.to - 120 + pad)
      return { from: z - s.local + f.from + 120, to: z - s.local + f.to - 120, coast: id === "coast" };
  return null;
}
function bridgeWater(c, g) {
  const seen = new Set();
  for (let y = -40; y <= H + 40; y += 40) {
    const z = g.distance + PY - y,
      rv = riverAt(g, z);
    if (!rv || seen.has(rv.from)) continue;
    seen.add(rv.from);
    const y0 = sy(g, rv.to),
      y1 = sy(g, rv.from);
    // banks
    c.fillStyle = rv.coast ? "#d9c592" : "#6c6a48";
    c.beginPath();
    c.moveTo(0, y0 - 26);
    for (let x = 0; x <= W; x += 40) c.lineTo(x, y0 - 18 + Math.sin(x * 0.02 + rv.from) * 10);
    c.lineTo(W, y1 + 26);
    for (let x = W; x >= 0; x -= 40) c.lineTo(x, y1 + 18 + Math.sin(x * 0.03 + rv.to) * 10);
    c.fill();
    const top = (x) => y0 + Math.sin(x * 0.02 + rv.from) * 10,
      bot = (x) => y1 + Math.sin(x * 0.03 + rv.to) * 10;
    c.beginPath();
    c.moveTo(0, top(0));
    for (let x = 0; x <= W; x += 30) c.lineTo(x, top(x));
    for (let x = W; x >= 0; x -= 30) c.lineTo(x, bot(x));
    c.closePath();
    c.fillStyle = lin(c, 0, y0, 0, y1, rv.coast ? ["#2f8a99", "#1c5f74", "#2f8a99"] : ["#3a7a7e", "#21545f", "#3a7a7e"]);
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 70; i++) {
      const wy = y0 + hash(i * 3 + rv.from) * (y1 - y0),
        wx = ((hash(i) * W + g.time * (rv.coast ? 18 : 55)) % (W + 80)) - 40;
      line(c, wx, wy, wx + 18 + hash(i + 8) * 26, wy + 1, "#c8ece355", 1.4);
    }
    c.restore();
    // reeds or foam at the waterline
    for (let x = 6; x < W; x += 22) {
      const k = hash(x + rv.from);
      if (rv.coast) {
        line(c, x, top(x) + 3, x + 14, top(x) + 3, "#f2f8f399", 2, "round");
        line(c, x + 4, bot(x) - 3, x + 18, bot(x) - 3, "#f2f8f399", 2, "round");
      } else if (k < 0.6) {
        for (const yy of [top(x) + 2, bot(x) - 2])
          for (let j = 0; j < 3; j++) line(c, x + j * 3, yy, x + j * 3 + 2, yy - 7, "#5f7a3a", 1.5);
      }
    }
  }
}

// ----------------------------------------------------------- coast & ocean
function ocean(c, g) {
  const s0 = sectorAt(g.distance + PY - H),
    s1 = sectorAt(g.distance + PY);
  if (THEMES[s0.theme].id !== "coast" && THEMES[s1.theme].id !== "coast") return;
  const shore = (z) => {
      const r = road(z),
        s = sectorAt(z),
        on = THEMES[s.theme].id === "coast";
      let fade = on ? smooth(clamp(s.local / 900, 0, 1)) * smooth(clamp((SECTOR - s.local) / 900, 0, 1)) : 0;
      return { x: r.x - r.width / 2 - 60 - 40 * fade - Math.sin(z * 0.003) * 22 * fade, fade, beach: r.x - r.width / 2 - 26 };
    },
    pts = [],
    sand = [];
  for (let y = -20; y <= H + 20; y += 10) {
    const z = g.distance + PY - y,
      s = shore(z),
      sx = s.fade > 0 ? s.x : -200;
    pts.push([sx, y]);
    sand.push([s.fade > 0 ? s.beach : -200, y]);
  }
  const sandPoly = [[-10, -20], ...sand, [-10, H + 20]];
  const p = pattern(c, "sand");
  c.save();
  c.beginPath();
  sandPoly.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.clip();
  c.translate(0, ((g.distance % 256) + 256) % 256);
  c.fillStyle = p ?? "#e2cf9f";
  c.fillRect(0, -300, W, H + 600);
  c.restore();
  // ocean
  c.beginPath();
  c.moveTo(-10, -20);
  pts.forEach(([x, y]) => c.lineTo(x, y));
  c.lineTo(-10, H + 20);
  c.closePath();
  c.fillStyle = lin(c, 0, 0, 420, 0, ["#0f4a66", "#1b6f86", "#2f9aa6"]);
  c.fill();
  c.save();
  c.clip();
  for (let i = 0; i < 60; i++) {
    const yy = (hash(i) * (H + 100) + g.distance * 1 + 0) % (H + 100) - 50,
      xx = hash(i + 9) * 380 - 40;
    line(c, xx, yy, xx + 30 + hash(i + 3) * 40, yy + 2, "#d8f3f033", 1.5);
  }
  c.restore();
  // breaking surf following the shoreline
  for (let k = 0; k < 3; k++) {
    const phase = (g.time * 0.35 + k / 3) % 1;
    c.strokeStyle = `rgba(240,250,248,${0.75 * (1 - phase)})`;
    c.lineWidth = 3 - phase * 2;
    c.beginPath();
    pts.forEach(([x, y], i) => {
      const xx = x - 6 - phase * 34 + Math.sin(y * 0.05 + k) * 3;
      i ? c.lineTo(xx, y) : c.moveTo(xx, y);
    });
    c.stroke();
  }
  c.strokeStyle = "#f6fbf8";
  c.lineWidth = 4;
  c.beginPath();
  pts.forEach(([x, y], i) => (i ? c.lineTo(x + 2, y) : c.moveTo(x + 2, y)));
  c.stroke();
}

// --------------------------------------------------------------- city blocks
function cityBlocks(c, g, lights) {
  const B = 300,
    start = Math.floor((g.distance + PY - H - 300) / B),
    end = Math.ceil((g.distance + PY + 300) / B);
  for (let n = end; n >= start; n--) {
    const z0 = n * B + 24,
      z1 = n * B + B - 24,
      zm = (z0 + z1) / 2;
    if (THEMES[themeIndex(zm)].id !== "city") continue;
    const tunnelZone = [z0, zm, z1, z0 - 300, z1 + 300].some((z) => road(z).tunnel > 0);
    for (const side of [-1, 1]) {
      const id = n * 2 + (side > 0 ? 1 : 0),
        rs = [road(z0), road(zm), road(z1)];
      const edge =
        side < 0
          ? Math.min(...rs.map((r) => r.x - r.width / 2)) - 74
          : Math.max(...rs.map((r) => r.x + r.width / 2)) + 74;
      const y0 = sy(g, z1),
        y1 = sy(g, z0);
      if (y1 < -60 || y0 > H + 60) continue;
      if (tunnelZone) {
        // Cut-and-cover tunnel roof with vents and a park strip.
        const x0 = side < 0 ? 0 : edge - 20,
          x1 = side < 0 ? edge + 20 : W;
        round(c, x0, y0 - 24, x1 - x0, y1 - y0 + 48, 0, "#3f554a");
        for (let i = 0; i < 3; i++) {
          const tx = side < 0 ? edge - 60 - i * 110 : edge + 60 + i * 110;
          stamp(c, `forest:park:${(id + i) % 6}`, 80, 80, tx, (y0 + y1) / 2 + (i - 1) * 60, (cx) =>
            oak(cx, 22, (id + i) % 6),
          );
        }
        continue;
      }
      const depth = 170 + hash(id) * 260,
        x0 = side < 0 ? edge - depth : edge,
        x1 = side < 0 ? edge : edge + depth,
        h = 10 + hash(id + 5) * 40;
      building(c, x0, y0, x1 - x0, y1 - y0, h, id, g.time);
      if (hash(id + 3) < 0.6) {
        const d2 = 150 + hash(id + 9) * 200,
          xb0 = side < 0 ? x0 - d2 - 26 : x1 + 26,
          xb1 = side < 0 ? x0 - 26 : x1 + 26 + d2;
        building(c, xb0, y0 + 10, xb1 - xb0, y1 - y0 - 20, 10 + hash(id + 7) * 50, id + 99, g.time);
      }
    }
  }
}
function building(c, x, y, w, h, height, id, time) {
  const roofs = ["#5b6068", "#6d665e", "#4c535c", "#73706a", "#3f464f", "#62584f"],
    roof = roofs[Math.floor(hash(id + 1) * roofs.length)];
  // cast shadow, longer for taller buildings
  c.fillStyle = "rgba(8,12,20,.42)";
  c.beginPath();
  c.moveTo(x + w, y);
  c.lineTo(x + w + height, y + height * 0.8);
  c.lineTo(x + w + height, y + h + height * 0.8);
  c.lineTo(x + height, y + h + height * 0.8);
  c.lineTo(x, y + h);
  c.lineTo(x + w, y + h);
  c.closePath();
  c.fill();
  round(c, x, y, w, h, 2, roof);
  round(c, x + 4, y + 4, w - 8, h - 8, 2, null, "#ffffff22", 2);
  line(c, x, y + 1, x + w, y + 1, "#ffffff30", 2);
  const r = rng(id * 97 + 5),
    n = 2 + Math.floor(r() * 4);
  for (let i = 0; i < n; i++) {
    const bw = 16 + r() * 30,
      bh = 12 + r() * 22,
      bx = x + 10 + r() * Math.max(1, w - bw - 20),
      by = y + 10 + r() * Math.max(1, h - bh - 20);
    round(c, bx + 4, by + 4, bw, bh, 2, "rgba(0,0,0,.3)");
    round(c, bx, by, bw, bh, 2, r() < 0.5 ? "#8b9096" : "#a39d92");
    for (let k = 1; k < 4; k++) line(c, bx + 3, by + (k * bh) / 4, bx + bw - 3, by + (k * bh) / 4, "#00000026", 1);
  }
  if (r() < 0.5) {
    const cx = x + w * (0.3 + r() * 0.4),
      cy = y + h * (0.3 + r() * 0.4);
    oval(c, cx + 5, cy + 5, 15, 15, "rgba(0,0,0,.3)");
    oval(c, cx, cy, 15, 15, "#7a6f63");
    oval(c, cx - 4, cy - 4, 6, 6, "#9a8f83");
  }
  // lit skylights
  const sk = Math.floor(r() * 5);
  for (let i = 0; i < sk; i++) {
    const bx = x + 12 + r() * Math.max(1, w - 34),
      by = y + 12 + r() * Math.max(1, h - 26),
      on = hash(id * 7 + i + Math.floor(time * 0.2)) > 0.2;
    round(c, bx, by, 14, 9, 1, on ? "#ffd98a" : "#3a4048");
  }
  if (hash(id + 21) < 0.15 && w > 150 && h > 150) {
    const cx = x + w / 2,
      cy = y + h / 2;
    oval(c, cx, cy, 34, 34, "#4b5057");
    c.strokeStyle = "#e7e2c8";
    c.lineWidth = 3;
    c.beginPath();
    c.arc(cx, cy, 28, 0, TAU);
    c.stroke();
    text(c, "H", cx, cy + 10, 28, "#e7e2c8", "center", 700, DISPLAY);
  }
}
export function lampPositions(g) {
  const out = [],
    S = 180,
    start = Math.floor((g.distance + PY - H - 100) / S),
    end = Math.ceil((g.distance + PY + 100) / S);
  for (let n = start; n <= end; n++) {
    const z = n * S;
    const s = sectorAt(z),
      id = THEMES[s.theme].id;
    if (id !== "city") continue;
    const r = road(z),
      y = sy(g, z);
    if (r.tunnel) continue;
    out.push({ x: r.x - r.width / 2 - 30, y, side: -1 }, { x: r.x + r.width / 2 + 30, y: y - 90, side: 1 });
    if (r.median > 30) out.push({ x: r.x, y: y - 45, side: 0 });
  }
  return out;
}

// --------------------------------------------------------------------- road
function edgePath(g, side, water, inset = 0) {
  const pts = [];
  for (let y = -40; y <= H + 40; y += 10) {
    const r = road(g.distance + PY - y, water),
      d = typeof inset === "function" ? inset(r) : inset;
    pts.push([r.x + side * (r.width / 2 + d), y]);
  }
  return pts;
}
function strokeTrace(c, g, f, color, width, dash) {
  c.beginPath();
  let first = true;
  for (let y = -40; y <= H + 40; y += 10) {
    const z = g.distance + PY - y,
      x = f(road(z), z);
    if (x === null) {
      first = true;
      continue;
    }
    first ? c.moveTo(x, y) : c.lineTo(x, y);
    first = false;
  }
  c.strokeStyle = color;
  c.lineWidth = width;
  if (dash) c.setLineDash(dash);
  c.stroke();
  if (dash) c.setLineDash([]);
}
function roadSurface(c, g) {
  const left = edgePath(g, -1, false),
    right = edgePath(g, 1, false);
  const theme = THEMES[themeIndex(g.distance + 200)].id;
  // shoulders: gravel strip beyond the edge lines
  const sh = (r) => 22 * (1 - Math.max(r.bridge || 0, r.tunnel || 0)),
    leftS = edgePath(g, -1, false, sh),
    rightS = edgePath(g, 1, false, sh);
  poly(c, [...leftS, ...rightS.slice().reverse()], PAL[theme].shoulder);
  // asphalt
  c.save();
  c.beginPath();
  [...left, ...right.slice().reverse()].forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.clip();
  const p = pattern(c, "asphalt");
  c.translate(0, ((g.distance % 256) + 256) % 256);
  c.fillStyle = p ?? "#383e43";
  c.fillRect(0, -300, W, H + 600);
  c.restore();
  // Climate tint on the asphalt (bleached desert, cold pass, dark city).
  const tint = { desert: "rgba(210,170,120,.10)", snow: "rgba(200,220,240,.10)", city: "rgba(10,15,25,.16)", coast: "rgba(240,190,140,.05)" }[theme];
  if (tint) poly(c, [...left, ...right.slice().reverse()], tint);
  for (let y = -40; y <= H + 40; y += 10) {
    const r = road(g.distance + PY - y);
    if (!r.bridge) continue;
    c.fillStyle = `rgba(190,186,170,${0.16 * r.bridge})`;
    c.fillRect(r.x - r.width / 2, y - 5, r.width, 10);
  }
  // worn wheel paths
  for (const lane of [-1.5, -0.5, 0.5, 1.5])
    for (const dx of [-12, 12])
      strokeTrace(c, g, (r) => r.x + (lane * r.width) / 4 + dx, "rgba(15,20,25,.16)", 7);
  // patches and cracks anchored to the road
  const P = 150;
  for (let n = Math.floor((g.distance + PY - H - P) / P); n <= Math.ceil((g.distance + PY + P) / P); n++) {
    const z = n * P,
      r = road(z),
      y = sy(g, z),
      k = hash(n * 3.1);
    if (r.bridge || r.tunnel) continue;
    if (k < 0.12) {
      // a faint resurfaced patch: irregular, soft-edged, with a sealed seam
      const x = r.x + (hash(n + 4) - 0.5) * r.width * 0.7;
      stamp(c, `patch:${n % 5}`, 150, 90, x, y, (cx) => {
        const rr = rng((n % 5) + 31),
          pts = [];
        for (let i = 0; i < 14; i++) {
          const a = (i / 14) * TAU,
            w = 1 + (rr() - 0.5) * 0.25;
          pts.push([Math.cos(a) * 52 * w, Math.sin(a) * 24 * w]);
        }
        smoothBlob(cx, pts);
        cx.fillStyle = "rgba(24,28,32,.12)";
        cx.fill();
        cx.strokeStyle = "rgba(12,14,16,.22)";
        cx.lineWidth = 1.2;
        cx.stroke();
      });
    } else if (k < 0.3) {
      const x = r.x + (hash(n + 6) - 0.5) * r.width * 0.8;
      c.strokeStyle = "rgba(15,18,22,.32)";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(x, y);
      for (let i = 1; i < 5; i++) c.lineTo(x + (hash(n + i) - 0.5) * 14 + i * 3, y - i * 7);
      c.stroke();
    } else if (k > 0.94 && theme === "city") {
      const x = r.x + (hash(n + 2) - 0.5) * r.width * 0.6;
      oval(c, x, y, 11, 9, "#2a2f33");
      oval(c, x, y, 8, 6.5, "#4b5155");
      line(c, x - 6, y, x + 6, y, "#2a2f33", 1);
    }
  }
}
function markings(c, g) {
  // edge lines
  for (const side of [-1, 1]) {
    strokeTrace(c, g, (r) => r.x + side * (r.width / 2 - 8), "#e8e7d6", 4);
    // rumble strips
    strokeTrace(c, g, (r) => r.x + side * (r.width / 2 - 3), "rgba(240,240,225,.35)", 5, [2, 7]);
  }
  // lane dashes, world-anchored
  const D = 90;
  for (let n = Math.floor((g.distance + PY - H - D) / D); n <= Math.ceil((g.distance + PY + D) / D); n++) {
    const z = n * D,
      y = sy(g, z),
      r = road(z),
      rr = road(z + 40),
      y2 = sy(g, z + 40);
    const lanes = (q) =>
      q.median > 10
        ? [-1, 1].map((side) => q.x + side * (q.median + (q.width / 2 - q.median) / 2))
        : [-1, 0, 1].map((k) => q.x + (k * q.width) / 4);
    const a = lanes(r),
      b = lanes(rr);
    if (a.length !== b.length) continue;
    a.forEach((x, i) => line(c, x, y, b[i], y2, "#e6e6d4dd", 3.5));
  }
  // yellow inner edges beside a median or island
  for (const side of [-1, 1])
    strokeTrace(c, g, (r) => (r.median > 10 ? r.x + side * (r.median + 8) : null), "#e7c66e", 3);
}
function median(c, g) {
  const pts = [],
    back = [];
  let any = false;
  for (let y = -40; y <= H + 40; y += 10) {
    const r = road(g.distance + PY - y);
    if (r.median > 1) any = true;
    pts.push([r.x - r.median, y]);
    back.push([r.x + r.median, y]);
  }
  if (!any) return;
  poly(c, [...pts, ...back.reverse()], "#2d3f2a");
  strokeTrace(c, g, (r) => (r.median > 1 ? r.x - r.median : null), "#b9b6a8", 4);
  strokeTrace(c, g, (r) => (r.median > 1 ? r.x + r.median : null), "#b9b6a8", 4);
  const S = 120;
  for (let n = Math.floor((g.distance + PY - H - S) / S); n <= Math.ceil((g.distance + PY + S) / S); n++) {
    const z = n * S,
      r = road(z);
    if (r.median < 50) continue;
    const y = sy(g, z);
    if (r.median > 120) {
      const theme = THEMES[themeIndex(z)].id;
      for (const dx of [-0.45, 0.4]) {
        const v = Math.abs(n * 7 + (dx > 0 ? 3 : 0)) % 12,
          k = hash(n * 3 + dx);
        stamp(c, `${theme}:island:${v}`, 96, 96, r.x + dx * r.median + (hash(n + dx) - 0.5) * 30, y + dx * 40, (cx) =>
          theme === "city" ? oak(cx, 24, v) : SCENERY[theme === "coast" || theme === "desert" ? theme : theme](cx, v, k * 0.6),
        );
      }
      continue;
    }
    stamp(c, `median:${n % 4}`, 50, 50, r.x + (hash(n) - 0.5) * 20, y, (cx) =>
      bush(cx, 12, n % 4, ["#2c4a2b", "#3d6534", "#58833f", "#76a052"]),
    );
  }
}
function lamps(c, g) {
  for (const l of lampPositions(g)) {
    const toward = l.side === 0 ? 0 : -l.side;
    oval(c, l.x + 16, l.y + 16, 5, 5, "rgba(0,0,0,.35)");
    line(c, l.x + 14, l.y + 14, l.x + toward * 34 + 14, l.y + 14, "rgba(0,0,0,.3)", 3);
    oval(c, l.x, l.y, 4.5, 4.5, "#596068");
    if (l.side !== 0) {
      line(c, l.x, l.y, l.x + toward * 34, l.y, "#6b737b", 3);
      round(c, l.x + toward * 34 - 7, l.y - 4, 14, 8, 3, "#fff1c2");
    } else {
      for (const s of [-1, 1]) {
        line(c, l.x, l.y, l.x + s * 30, l.y, "#6b737b", 3);
        round(c, l.x + s * 30 - 7, l.y - 4, 14, 8, 3, "#fff1c2");
      }
    }
  }
}
// Bridges: concrete deck, rails, joints and the deck's shadow on the water.
function bridge(c, g) {
  for (let y = -40; y <= H + 40; y += 10) {
    const r = road(g.distance + PY - y);
    if (!r.bridge) continue;
    // drawn per strip so it follows the deck as it narrows and curves
    const a = r.bridge;
    c.fillStyle = `rgba(5,20,30,${0.35 * a})`;
    c.fillRect(r.x + r.width / 2 + 10, y - 1, 36 * a, 12);
  }
  strokeTrace(c, g, (r) => (r.walls ? r.x - r.width / 2 - 6 : null), "#cfd3cf", 9);
  strokeTrace(c, g, (r) => (r.walls ? r.x + r.width / 2 + 6 : null), "#cfd3cf", 9);
  strokeTrace(c, g, (r) => (r.walls ? r.x - r.width / 2 - 6 : null), "#8c938f", 3, [3, 14]);
  strokeTrace(c, g, (r) => (r.walls ? r.x + r.width / 2 + 6 : null), "#8c938f", 3, [3, 14]);
  const J = 160;
  for (let n = Math.floor((g.distance + PY - H) / J); n <= Math.ceil((g.distance + PY) / J); n++) {
    const z = n * J,
      r = road(z);
    if (!r.walls || !r.bridge) continue;
    const y = sy(g, z);
    line(c, r.x - r.width / 2, y, r.x + r.width / 2, y, "rgba(200,200,190,.25)", 3);
    line(c, r.x - r.width / 2, y + 3, r.x + r.width / 2, y + 3, "rgba(10,10,10,.3)", 1.5);
  }
}
function tunnel(c, g) {
  // Walls and portals; darkness is added by the lighting pass.
  strokeTrace(c, g, (r) => (r.walls && r.tunnel ? r.x - r.width / 2 - 14 : null), "#76797a", 26);
  strokeTrace(c, g, (r) => (r.walls && r.tunnel ? r.x + r.width / 2 + 14 : null), "#76797a", 26);
  strokeTrace(c, g, (r) => (r.walls && r.tunnel ? r.x - r.width / 2 - 2 : null), "#c9c8b8", 3);
  strokeTrace(c, g, (r) => (r.walls && r.tunnel ? r.x + r.width / 2 + 2 : null), "#c9c8b8", 3);
  const s = sectorAt(g.distance),
    base = g.distance - s.local;
  for (const k of [-1, 0, 1]) {
    const b = base + k * SECTOR,
      name = THEMES[sectorAt(b + 10).theme].id === "city" ? "HARBOR TUNNEL" : "SNOWSHED";
    for (const f of sectorFeatures(b + 10)) {
    if (f.type !== "tunnel") continue;
    for (const [z, dir] of [
      [b + f.from, 1],
      [b + f.to, -1],
    ]) {
      const y = sy(g, z);
      if (y < -120 || y > H + 120) continue;
      const r = road(z);
      round(c, r.x - r.width / 2 - 70, y - 30, r.width + 140, 34, 3, "#8f918c");
      round(c, r.x - r.width / 2 - 70, y - 30, r.width + 140, 8, 3, "#b4b5ae");
      line(c, r.x - r.width / 2 - 70, y + 4, r.x + r.width / 2 + 70, y + 4, "rgba(0,0,0,.45)", 6);
      for (let i = -3; i <= 3; i++) round(c, r.x + i * 70 - 10, y - 22, 20, 6, 2, "#fff0b8");
      text(c, dir > 0 ? name : "", r.x, y - 10, 11, "#3a3d3c", "center", 700, DISPLAY, 3);
    }
    }
  }
}
function narrowing(c, g) {
  // The closed part of the carriageway: torn-up works, snowbanks or rock walls.
  for (let y = -40; y <= H + 40; y += 10) {
    const z = g.distance + PY - y,
      r = road(z);
    if (!r.narrow) continue;
    const base = 628 + Math.sin(z * 0.0005) * 28;
    for (const side of [-1, 1]) {
      const inner = r.x + side * (r.width / 2),
        outer = r.x + side * (base / 2 + 4),
        x0 = Math.min(inner, outer),
        w = Math.abs(outer - inner);
      if (w < 1) continue;
      if (r.style === "works") {
        c.fillStyle = pattern(c, "works") ?? "#6c655a";
        c.save();
        c.translate(0, ((g.distance % 256) + 256) % 256);
        c.fillRect(x0, y - 5 - ((g.distance % 256) + 256) % 256, w, 11);
        c.restore();
      } else if (r.style === "banks") {
        c.fillStyle = "#eef4f8";
        c.fillRect(x0, y - 5, w, 11);
      } else {
        c.fillStyle = "#a35f3c";
        c.fillRect(x0, y - 5, w, 11);
      }
    }
  }
}
function roadworks(c, g) {
  const S = 46;
  for (let n = Math.floor((g.distance + PY - H - S) / S); n <= Math.ceil((g.distance + PY + S) / S); n++) {
    const z = n * S,
      r = road(z);
    if (!r.narrow || r.narrow < 0.05) continue;
    const y = sy(g, z);
    for (const side of [-1, 1]) {
      const x = r.x + side * (r.width / 2 + 8);
      if (r.style === "works") {
        stamp(c, "cone", 22, 22, x, y, (cx) => {
          oval(cx, 3, 3, 8, 8, "rgba(0,0,0,.3)");
          oval(cx, 0, 0, 8, 8, "#e86a2a");
          oval(cx, 0, 0, 5.5, 5.5, "#f6f1e4");
          oval(cx, 0, 0, 3.5, 3.5, "#f08a3c");
          oval(cx, -1, -1, 1.5, 1.5, "#ffe0b8");
        });
        if (n % 9 === 0) {
          const bx = r.x + side * (r.width / 2 + 50);
          stamp(c, "barrier", 70, 22, bx, y, (cx) => {
            round(cx, -32, -6, 68, 14, 2, "rgba(0,0,0,.3)");
            round(cx, -34, -8, 68, 12, 2, "#f3efe2");
            cx.save();
            cx.beginPath();
            cx.rect(-34, -8, 68, 12);
            cx.clip();
            for (let i = -40; i < 40; i += 12) poly(cx, [[i, -8], [i + 6, -8], [i + 18, 4], [i + 12, 4]], "#e3542a");
            cx.restore();
            oval(cx, -28, -10, 3, 3, "#ffb340");
            oval(cx, 28, -10, 3, 3, "#ffb340");
          });
        }
      } else if (r.style === "banks") {
        stamp(c, `bank:${n % 5}`, 60, 40, x + side * 8, y, (cx) => {
          oval(cx, 6, 6, 24, 15, "rgba(80,110,140,.25)");
          oval(cx, 0, 0, 24, 15, "#f4f8fb");
          oval(cx, -5, -4, 14, 8, "#ffffff");
          oval(cx, 6, 5, 12, 6, "#d5e1ea");
        });
      } else {
        stamp(c, `boulder:${n % 6}`, 60, 60, x + side * 14, y, (cx) => rock(cx, 16 + (n % 3) * 3, n % 6, ["#a5653f", "#c98458", "#7f4a30"]));
      }
    }
  }
  // Excavator and roller parked inside the works.
  const E = 1400;
  for (let n = Math.floor((g.distance + PY - H - 200) / E); n <= Math.ceil((g.distance + PY + 200) / E); n++) {
    const z = n * E + 400,
      r = road(z);
    if (!r.narrow || r.narrow < 1 || r.style !== "works") continue;
    const base = 628 + Math.sin(z * 0.0005) * 28,
      side = n % 2 ? 1 : -1,
      x = r.x + side * (r.width / 2 + (base - r.width) / 4 + 2),
      y = sy(g, z);
    stamp(c, `digger:${side}`, 110, 110, x, y, (cx) => digger(cx, side));
  }
}
function digger(c, side) {
  round(c, -14, -22, 36, 52, 4, "rgba(0,0,0,.3)");
  round(c, -20, -26, 10, 52, 3, "#2b2b2b");
  round(c, 10, -26, 10, 52, 3, "#2b2b2b");
  round(c, -14, -18, 28, 34, 4, "#f0b52a");
  round(c, -10, -14, 14, 12, 2, "#2f4250");
  line(c, 0, -8, -side * 6, -48, "#d99a1d", 7, "round");
  line(c, -side * 6, -48, -side * 18, -40, "#d99a1d", 5, "round");
  round(c, -side * 18 - 9, -44, 18, 10, 2, "#6a6a62");
}
// Painted road text, warning signs and the sector welcome signs.
function signs(c, g) {
  const s0 = sectorAt(g.distance + PY + 300),
    base0 = g.distance + PY + 300 - s0.local;
  for (const k of [0, -1]) {
    const base = base0 + k * SECTOR,
      sk = sectorAt(base + 10),
      idx = sk.theme,
      id = THEMES[idx].id,
      mission = Math.floor(base / (SECTOR * SECTORS)) + 1;
    // welcome sign
    const wz = base + 420,
      wy = sy(g, wz);
    if (wy > -100 && wy < H + 100) {
      const r = road(wz);
      sign(c, r.x + r.width / 2 + 92, wy, THEMES[idx].name, `SECTOR ${sk.index + 1} · M${mission}`, "#1f5a46");
    }
    void id;
    for (const f of sectorFeatures(base + 10)) {
      const z = base + f.from - 950,
        y = sy(g, z);
      if (y < -120 || y > H + 120) continue;
      const r = road(z),
        label = { bridge: "BRIDGE", narrow: f.style === "works" ? "ROAD WORK" : "NARROWS", tunnel: "TUNNEL", ice: "ICE", median: "DIVIDED", fork: "ROAD SPLITS" }[f.type];
      warning(c, r.x + r.width / 2 + 70, y, f.type === "fork" ? "median" : f.type, label);
      const py = sy(g, z + 340);
      text(c, label === "DIVIDED" || label === "ROAD SPLITS" ? "KEEP RIGHT" : label === "ICE" ? "SLOW" : label, r.x + r.width / 4, py, 26, "rgba(236,234,214,.55)", "center", 700, DISPLAY, 4);
    }
    if (sk.index === SECTORS - 1) {
      const z = base + BOSS_AT - 700,
        y = sy(g, z);
      if (y > -120 && y < H + 120) {
        const r = road(z);
        warning(c, r.x - r.width / 2 - 70, y, "boss", "DANGER");
      }
    }
  }
}
function sign(c, x, y, title, sub, color) {
  c.save();
  c.translate(x, y);
  line(c, -40, 12, -40, 30, "#5f6a66", 4);
  line(c, 40, 12, 40, 30, "#5f6a66", 4);
  round(c, -66, -18, 140, 50, 5, "rgba(0,0,0,.3)");
  round(c, -72, -24, 144, 46, 5, color, "#e9efe6", 2);
  text(c, title, 0, -2, 14, "#f3f6ee", "center", 700, DISPLAY, 1);
  text(c, sub, 0, 13, 9, "#c7dccf", "center", 600, undefined, 1.5);
  c.restore();
}
function warning(c, x, y, type, label) {
  c.save();
  c.translate(x, y);
  line(c, 0, 18, 0, 34, "#5f6a66", 4);
  c.rotate(Math.PI / 4);
  round(c, -16, -16, 34, 34, 4, "rgba(0,0,0,.3)");
  round(c, -20, -20, 40, 40, 4, type === "boss" ? "#d64a3a" : "#f0c242", "#2a2a24", 2);
  c.rotate(-Math.PI / 4);
  const ink = "#2a2a24";
  if (type === "bridge") {
    line(c, -10, 4, 10, 4, ink, 3);
    c.strokeStyle = ink;
    c.lineWidth = 2.5;
    c.beginPath();
    c.arc(0, 10, 10, Math.PI, TAU);
    c.stroke();
  } else if (type === "narrow") {
    line(c, -8, -12, -4, 12, ink, 3);
    line(c, 8, -12, 4, 12, ink, 3);
  } else if (type === "tunnel") {
    c.fillStyle = ink;
    c.beginPath();
    c.arc(0, 6, 11, Math.PI, TAU);
    c.lineTo(11, 12);
    c.lineTo(-11, 12);
    c.fill();
  } else if (type === "ice") {
    for (let i = 0; i < 3; i++) line(c, 0, 0, Math.cos((i * Math.PI) / 3) * 12, Math.sin((i * Math.PI) / 3) * 12, ink, 2.5);
    for (let i = 0; i < 3; i++) line(c, 0, 0, -Math.cos((i * Math.PI) / 3) * 12, -Math.sin((i * Math.PI) / 3) * 12, ink, 2.5);
  } else if (type === "median") {
    line(c, -6, -12, -6, 12, ink, 3);
    line(c, 6, -12, 6, 12, ink, 3);
    oval(c, 0, 0, 3, 8, "#3c7a3c");
  } else text(c, "!", 0, 9, 24, "#fff3e0", "center", 800, DISPLAY);
  text(c, label, 0, 50, 9, "#f2f0e4", "center", 700, undefined, 1.5);
  c.restore();
}
function iceSheen(c, g) {
  const S = 70;
  for (let n = Math.floor((g.distance + PY - H - S) / S); n <= Math.ceil((g.distance + PY + S) / S); n++) {
    const z = n * S,
      r = road(z);
    if (!r.ice) continue;
    const y = sy(g, z);
    for (let k = 0; k < 1; k++) {
      if (hash(n * 5.3) < 0.45) continue;
      const x = r.x + (hash(n * 2 + k) - 0.5) * r.width * 0.9,
        w = 50 + hash(n + k * 9) * 110;
      stamp(c, `ice:${(n + k) % 5}`, 170, 70, x, y + k * 30, (cx) => {
        const rr = rng((n + k) % 5 + 3),
          pts = [];
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * TAU;
          pts.push([Math.cos(a) * (60 + rr() * 22), Math.sin(a) * (18 + rr() * 9)]);
        }
        poly(cx, pts, "rgba(206,232,246,.22)");
        poly(cx, pts.map(([x, y]) => [x * 0.7, y * 0.6]), "rgba(225,242,252,.18)");
        line(cx, -40, -4, 20, -9, "rgba(255,255,255,.6)", 2, "round");
        line(cx, -10, 6, 34, 2, "rgba(255,255,255,.35)", 1.5, "round");
      }, 0, r.ice * (w / 200 + 0.35));
    }
  }
  // frosted road edges
  for (const side of [-1, 1])
    strokeTrace(c, g, (r) => (r.ice ? r.x + side * (r.width / 2 - 20) : null), "rgba(235,245,252,.45)", 30);
}
function gate(c, g, gz) {
  if (gz - g.distance > 1500 || gz - g.distance < -500) return;
  const path = [];
  for (let z = gz - 700; z <= gz + 80; z += 12) {
    const b = branchAt(gz, z);
    if (b) path.push([b.x - b.width / 2, sy(g, z)]);
  }
  for (let z = gz + 80; z >= gz - 700; z -= 12) {
    const b = branchAt(gz, z);
    if (b) path.push([b.x + b.width / 2, sy(g, z)]);
  }
  poly(c, path.map(([x, y]) => [x, y]), "#9c9478");
  poly(c, path.map(([x, y], i) => [x + (i < path.length / 2 ? 12 : -12), y]), "#3c4247");
  const b = branchAt(gz, gz),
    y = sy(g, gz);
  if (b && y > -260 && y < H + 220) {
    // the slipway water beyond the boathouse
    round(c, b.x - 120, y - 260, 240, 180, 10, lin(c, 0, y - 260, 0, y - 80, ["#1d5662", "#2f7c84"]));
    for (let i = 0; i < 8; i++) line(c, b.x - 100 + hash(i) * 180, y - 240 + i * 20, b.x - 70 + hash(i) * 180, y - 239 + i * 20, "#bde6dd55", 1.5);
    round(c, b.x - 98, y - 100, 196, 162, 6, "rgba(0,0,0,.35)");
    round(c, b.x - 104, y - 108, 208, 160, 6, "#7a4e35");
    for (let i = 0; i < 9; i++) line(c, b.x - 96 + i * 24, y - 104, b.x - 96 + i * 24, y + 48, "#5f3c29", 2);
    poly(c, [[b.x - 104, y - 30], [b.x, y - 108], [b.x + 104, y - 30]], "#8d5c3e");
    line(c, b.x - 104, y - 30, b.x + 104, y - 30, "#4b2f21", 3);
    round(c, b.x - 50, y + 4, 100, 48, 3, "#171f24");
    round(c, b.x - 70, y - 72, 140, 26, 4, "#e9e1c6");
    text(c, "BOATHOUSE", b.x, y - 54, 14, "#4b2f21", "center", 700, DISPLAY, 2);
    const signZ = gz - 420,
      sg = branchAt(gz, signZ);
    if (sg) sign(c, sg.x + 120, sy(g, signZ), "BOATS →", "WATER ROUTE", "#245a6a");
  }
}
function skids(c, g) {
  c.lineCap = "round";
  for (const s of g.skids) {
    const y = sy(g, s.z);
    if (y < -20 || y > H + 20 || waterAt(g, s.z)) continue;
    line(c, s.x, y, s.x - Math.sin(s.a) * 16, y + 14, "rgba(16,20,22,.45)", 5);
  }
  c.lineCap = "butt";
}
function decals(c, g) {
  for (const d of g.decals) {
    const y = sy(g, d.z);
    if (y < -80 || y > H + 80) continue;
    stamp(c, `scorch:${d.seed % 4}`, 120, 120, d.x, y, (cx) => {
      const r = rng((d.seed % 4) + 11);
      cx.fillStyle = rad(cx, 0, 0, 4, 52, ["rgba(10,8,6,.75)", "rgba(20,14,10,.45)", "rgba(20,14,10,0)"]);
      cx.beginPath();
      cx.arc(0, 0, 52, 0, TAU);
      cx.fill();
      for (let i = 0; i < 9; i++) {
        const a = r() * TAU;
        line(cx, Math.cos(a) * 18, Math.sin(a) * 18, Math.cos(a) * (30 + r() * 14), Math.sin(a) * (30 + r() * 14), "rgba(10,8,6,.22)", 3, "round");
      }
    }, 0, clamp(1 - (g.distance - d.z) / 900, 0, 1) * (d.r / 30));
  }
}
function waterRoute(c, g) {
  const left = edgePath(g, -1, true, 0),
    right = edgePath(g, 1, true, 0);
  const lb = edgePath(g, -1, true, 26),
    rb = edgePath(g, 1, true, 26);
  poly(c, [...lb, ...rb.slice().reverse()], "#b7a77a");
  poly(c, [...edgePath(g, -1, true, 10), ...edgePath(g, 1, true, 10).reverse()], "#8a7b57");
  const body = [...left, ...right.slice().reverse()];
  poly(c, body, lin(c, 300, 0, 900, 0, ["#1c5560", "#2f7b82", "#3a8b8f", "#2f7b82", "#1c5560"]));
  c.save();
  c.beginPath();
  body.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
  c.clip();
  const S = 34;
  for (let n = Math.floor((g.distance + PY - H) / S); n <= Math.ceil((g.distance + PY) / S); n++) {
    const z = n * S,
      y = sy(g, z),
      r = road(z, true);
    for (let j = 0; j < 7; j++) {
      const x = r.x - r.width * 0.45 + j * r.width * 0.15 + Math.sin(n * 1.3 + j + g.time) * 14;
      c.strokeStyle = "rgba(200,240,230,.16)";
      c.lineWidth = 1.6;
      c.beginPath();
      c.moveTo(x, y);
      c.quadraticCurveTo(x + 14, y - 5, x + 28 + hash(n + j) * 20, y);
      c.stroke();
    }
  }
  // sun glints
  for (let i = 0; i < 26; i++) {
    const x = 300 + hash(i) * 600,
      y = (hash(i + 4) * H + g.distance * 1) % H,
      a = 0.5 + 0.5 * Math.sin(g.time * 4 + i);
    oval(c, x, y, 3 * a + 1, 1, `rgba(255,255,240,${0.45 * a})`);
  }
  c.restore();
  for (const side of [-1, 1]) {
    c.beginPath();
    edgePath(g, side, true, 2).forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.strokeStyle = "rgba(235,250,245,.55)";
    c.lineWidth = 3;
    c.stroke();
  }
  // jetties and moored dinghies on the banks
  const J = 520;
  for (let n = Math.floor((g.distance + PY - H - J) / J); n <= Math.ceil((g.distance + PY + J) / J); n++) {
    const z = n * J,
      r = road(z, true),
      y = sy(g, z),
      side = n % 2 ? 1 : -1,
      x = r.x + side * (r.width / 2 - 30);
    round(c, x - 30, y - 8, 60, 16, 2, "#7b5a3c");
    for (let i = -2; i <= 2; i++) line(c, x + i * 12, y - 8, x + i * 12, y + 8, "#5a402a", 1);
    stamp(c, `dinghy:${n % 3}`, 50, 30, x - side * 6, y + 22, (cx) => {
      oval(cx, 3, 3, 20, 9, "rgba(0,0,0,.25)");
      oval(cx, 0, 0, 20, 9, ["#d65a3c", "#e8e2cc", "#3a7a5a"][n % 3]);
      oval(cx, 0, 0, 15, 6, "#6b5038");
    });
  }
}

// The launch quay where the boat route starts and the slipway back to the road.
function waterBand(g) {
  if (g.waterFrom == null) return null;
  const y0 = sy(g, g.waterUntil),
    y1 = sy(g, g.waterFrom);
  if (y1 < -60 || y0 > H + 60) return null;
  return { y0: Math.max(-60, y0), y1: Math.min(H + 60, y1) };
}
function quays(c, g) {
  if (g.waterFrom == null) return;
  // wooden quay edge where the highway branch meets the water
  let y = sy(g, g.waterFrom);
  if (y > -60 && y < H + 60) {
    const r = road(g.waterFrom, true);
    round(c, r.x - r.width / 2 - 40, y - 8, r.width + 80, 16, 2, "#6f5034");
    for (let x = r.x - r.width / 2 - 36; x < r.x + r.width / 2 + 40; x += 14) line(c, x, y - 8, x, y + 8, "#4f3824", 1.2);
    for (let x = r.x - r.width / 2 - 30; x < r.x + r.width / 2 + 40; x += 70) {
      oval(c, x, y, 5, 5, "#2b2f31");
      oval(c, x - 1, y - 1, 2.5, 2.5, "#6a7072");
    }
  }
  // concrete slipway up to the highway
  const z0 = g.waterUntil - 220,
    z1 = g.waterUntil + 40;
  const ya = sy(g, z1),
    yb = sy(g, z0);
  if (yb < -40 || ya > H + 40) return;
  const r = road(g.waterUntil, true),
    w = r.width * 0.62;
  c.fillStyle = lin(c, 0, yb, 0, ya, ["rgba(120,150,150,.35)", "#9c9a90", "#b9b6aa"]);
  c.fillRect(r.x - w / 2, ya, w, yb - ya);
  for (let yy = ya + 8; yy < yb - 4; yy += 9) line(c, r.x - w / 2 + 4, yy, r.x + w / 2 - 4, yy, "rgba(60,60,55,.35)", 2);
  for (const s of [-1, 1]) {
    round(c, r.x + s * (w / 2 + 4) - 5, ya, 10, yb - ya, 2, "#7d7a70");
    for (let yy = ya + 10; yy < yb; yy += 60) {
      oval(c, r.x + s * (w / 2 + 4), yy, 6, 6, "#2f3335");
      oval(c, r.x + s * (w / 2 + 4) - 1, yy - 1, 3, 3, "#ffd27a");
    }
  }
  // foam where the ramp enters the water
  for (let i = 0; i < 12; i++)
    oval(c, r.x - w / 2 + (i + 0.5) * (w / 12), yb + Math.sin(g.time * 4 + i) * 2, 9, 3, "rgba(235,250,245,.6)");
  text(c, "DOCK · HIGHWAY", r.x, ya + 22, 13, "rgba(40,40,36,.7)", "center", 700, DISPLAY, 3);
}

// ----------------------------------------------------------------- vehicles
function carPath(c, w, L, pinch = 0.74) {
  c.beginPath();
  c.moveTo(-w * pinch, -L);
  c.quadraticCurveTo(0, -L - 3, w * pinch, -L);
  c.quadraticCurveTo(w, -L + 3, w, -L * 0.6);
  c.lineTo(w * 0.98, L * 0.7);
  c.quadraticCurveTo(w * 0.96, L, w * 0.72, L);
  c.lineTo(-w * 0.72, L);
  c.quadraticCurveTo(-w * 0.96, L, -w * 0.98, L * 0.7);
  c.lineTo(-w, -L * 0.6);
  c.quadraticCurveTo(-w, -L + 3, -w * pinch, -L);
  c.closePath();
}
function paintShade(c, w, [hi, mid, lo]) {
  return lin(c, -w, 0, w, 0, [
    [0, lo],
    [0.12, mid],
    [0.3, hi],
    [0.55, mid],
    [0.85, mid],
    [1, lo],
  ]);
}
function wheels(c, w, L, front = 0.58, rear = 0.6, tw = 7, th = 17) {
  for (const s of [-1, 1])
    for (const yy of [-L * front, L * rear]) {
      round(c, s * (w - 1.5) - tw / 2, yy - th / 2, tw, th, 2.5, "#0f161b");
      line(c, s * (w - 1.5), yy - th / 2 + 3, s * (w - 1.5), yy + th / 2 - 3, "#2d383f", 1);
    }
}
function glassPane(c, pts, dark = false) {
  const ys = pts.map((p) => p[1]),
    y0 = Math.min(...ys),
    y1 = Math.max(...ys);
  poly(c, pts, lin(c, 0, y0, 0, y1, dark ? ["#3b4c5a", "#17222c", "#0f1820"] : ["#b8dde2", "#5d8097", "#1d3448"]), "rgba(220,235,230,.35)");
  line(c, pts[0][0] * 0.6, y0 + (y1 - y0) * 0.7, pts[0][0] * 0.1, y0 + (y1 - y0) * 0.2, "rgba(255,255,255,.35)", 2);
}
function softShadow(c, w, L) {
  oval(c, 7, 9, w + 7, L + 6, "rgba(5,12,16,.18)");
  oval(c, 5, 7, w + 3, L + 2, "rgba(5,12,16,.25)");
}
function lamps2(c, w, L, front = "#fff4cf", rear = "#c8483a") {
  round(c, -w * 0.82, -L + 1, w * 0.42, 3.5, 1.5, front);
  round(c, w * 0.4, -L + 1, w * 0.42, 3.5, 1.5, front);
  round(c, -w * 0.85, L - 4, w * 0.4, 3, 1, rear);
  round(c, w * 0.45, L - 4, w * 0.4, 3, 1, rear);
}
function mirrors(c, w, y, color) {
  round(c, -w - 4, y, 6, 4, 2, color);
  round(c, w - 2, y, 6, 4, 2, color);
}
const CIVIL = [
  ["#f1e5c8", "#d5c29b", "#9b8a6c"],
  ["#e1735e", "#b84d3c", "#7d2e25"],
  ["#9fbc84", "#6f9160", "#46613f"],
  ["#e5c06a", "#c39a45", "#8a6a2d"],
  ["#c9ccc9", "#a1a6a6", "#6c7272"],
  ["#b06f92", "#874f6e", "#5a3348"],
];
function sedan(c, w, L, paint, wagon = false) {
  softShadow(c, w, L);
  wheels(c, w, L);
  carPath(c, w, L);
  c.fillStyle = paintShade(c, w, paint);
  c.fill();
  c.strokeStyle = paint[2];
  c.lineWidth = 1;
  c.stroke();
  line(c, -w * 0.3, -L + 6, -w * 0.2, -L * 0.42, "rgba(255,255,255,.25)", 1.5);
  line(c, w * 0.3, -L + 6, w * 0.2, -L * 0.42, "rgba(0,0,0,.15)", 1.5);
  const ws = -L * 0.38,
    rs = -L * 0.1,
    re = wagon ? L * 0.62 : L * 0.36;
  glassPane(c, [
    [-w * 0.8, ws + 11],
    [-w * 0.64, ws],
    [w * 0.64, ws],
    [w * 0.8, ws + 11],
  ]);
  poly(c, [[-w * 0.8, rs + 2], [-w * 0.76, re], [w * 0.76, re], [w * 0.8, rs + 2]], lin(c, -w, 0, w, 0, [paint[1], paint[0], paint[1]]));
  line(c, -w * 0.82, rs, -w * 0.78, re, "rgba(20,30,40,.7)", 2.5);
  line(c, w * 0.82, rs, w * 0.78, re, "rgba(20,30,40,.7)", 2.5);
  glassPane(c, [
    [-w * 0.74, re + 1],
    [w * 0.74, re + 1],
    [w * 0.62, re + (wagon ? 8 : 11)],
    [-w * 0.62, re + (wagon ? 8 : 11)],
  ], true);
  if (wagon) {
    for (let i = -1; i <= 1; i++) line(c, i * w * 0.4, rs + 6, i * w * 0.4, re - 4, "rgba(30,30,30,.35)", 1.5);
  }
  mirrors(c, w, ws + 4, paint[1]);
  lamps2(c, w, L);
}
function interceptor(c) {
  const w = 21,
    L = 42,
    paint = ["#fbfaf2", "#d9dcd6", "#8f9a9c"];
  softShadow(c, w, L);
  wheels(c, w + 1, L, 0.56, 0.6, 8, 18);
  carPath(c, w, L, 0.62);
  c.fillStyle = paintShade(c, w, paint);
  c.fill();
  c.strokeStyle = "#ffffffcc";
  c.lineWidth = 1;
  c.stroke();
  // twin stripes
  for (const s of [-1, 1]) {
    c.fillStyle = "#1f6c8c";
    c.beginPath();
    c.moveTo(s * 3, -L + 1);
    c.lineTo(s * 8, -L + 1);
    c.lineTo(s * 8, L - 1);
    c.lineTo(s * 3, L - 1);
    c.fill();
  }
  // hood scoop & vents
  poly(c, [[-6, -L + 12], [6, -L + 12], [5, -L + 24], [-5, -L + 24]], "#20292f");
  for (let i = 0; i < 3; i++) line(c, -4, -L + 15 + i * 3, 4, -L + 15 + i * 3, "#5b6a72", 1);
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) line(c, s * 12, -L + 14 + i * 4, s * 17, -L + 13 + i * 4, "#7f8b8e", 1.2);
  // gun muzzles under the nose
  round(c, -14, -L - 6, 4, 10, 1, "#2a353c");
  round(c, 10, -L - 6, 4, 10, 1, "#2a353c");
  // cockpit
  glassPane(c, [
    [-w * 0.82, -6],
    [-w * 0.6, -18],
    [w * 0.6, -18],
    [w * 0.82, -6],
  ]);
  poly(c, [[-w * 0.82, -5], [-w * 0.74, 14], [w * 0.74, 14], [w * 0.82, -5]], lin(c, -w, 0, w, 0, ["#c9cdc7", "#ffffff", "#c9cdc7"]));
  for (const s of [-1, 1]) {
    c.fillStyle = "#1f6c8c";
    c.fillRect(s > 0 ? 3 : -8, -5, 5, 19);
  }
  glassPane(c, [
    [-w * 0.72, 15],
    [w * 0.72, 15],
    [w * 0.6, 24],
    [-w * 0.6, 24],
  ], true);
  for (let i = 0; i < 4; i++) line(c, -10, 17 + i * 2, 10, 17 + i * 2, "#c9cdc744", 1);
  // spoiler
  round(c, -w - 2, L - 8, w * 2 + 4, 5, 2, "#1d262c");
  round(c, -w + 1, L - 7, w * 2 - 2, 2, 1, "#4a565c");
  mirrors(c, w, -6, "#d9dcd6");
  round(c, -w * 0.82, -L + 1, w * 0.4, 3, 1.5, "#fff8d8");
  round(c, w * 0.42, -L + 1, w * 0.4, 3, 1.5, "#fff8d8");
  round(c, -9, L - 2, 5, 4, 1, "#3a4246");
  round(c, 4, L - 2, 5, 4, 1, "#3a4246");
}
const HOSTILE = ["#7fa6d8", "#3f6aa6", "#1f3e6e"];
function switchblade(c) {
  const w = 20,
    L = 41;
  softShadow(c, w, L);
  wheels(c, w + 1, L);
  for (const s of [-1, 1]) for (const yy of [-L * 0.58, L * 0.6]) oval(c, s * (w + 1), yy, 3, 3, "#b8c6cc");
  carPath(c, w, L, 0.7);
  c.fillStyle = paintShade(c, w, HOSTILE);
  c.fill();
  poly(c, [[-w * 0.6, -L + 4], [0, -L + 22], [w * 0.6, -L + 4]], "#1a2f52");
  glassPane(c, [
    [-w * 0.8, -4],
    [-w * 0.62, -15],
    [w * 0.62, -15],
    [w * 0.8, -4],
  ]);
  round(c, -w * 0.78, -3, w * 1.56, 20, 3, "#13203a");
  glassPane(c, [
    [-w * 0.72, 18],
    [w * 0.72, 18],
    [w * 0.6, 27],
    [-w * 0.6, 27],
  ], true);
  mirrors(c, w, -4, "#3f6aa6");
  lamps2(c, w, L, "#e9f2ff", "#e05a4a");
}
function enforcer(c) {
  const w = 20,
    L = 54;
  softShadow(c, w, L);
  wheels(c, w + 1, L, 0.66, 0.66);
  carPath(c, w, L, 0.8);
  c.fillStyle = paintShade(c, w, ["#5d6f9e", "#2f3f6d", "#18234a"]);
  c.fill();
  line(c, -w * 0.3, -L + 6, -w * 0.25, -L * 0.5, "rgba(255,255,255,.22)", 1.5);
  glassPane(c, [
    [-w * 0.82, -L * 0.4 + 12],
    [-w * 0.64, -L * 0.4],
    [w * 0.64, -L * 0.4],
    [w * 0.82, -L * 0.4 + 12],
  ]);
  round(c, -w * 0.8, -L * 0.4 + 12, w * 1.6, L * 0.95, 4, "#1b2546");
  for (let i = 0; i < 4; i++) round(c, -w * 0.86, -L * 0.15 + i * 14, 3, 10, 1, "#3a4c6e");
  for (let i = 0; i < 4; i++) round(c, w * 0.86 - 3, -L * 0.15 + i * 14, 3, 10, 1, "#3a4c6e");
  // roof hatch and gunner
  oval(c, 0, 6, 10, 10, "#0f1630");
  oval(c, 0, 6, 7, 7, "#2a3552");
  oval(c, -1.5, 4.5, 2.5, 2.5, "#55637f");
  glassPane(c, [
    [-w * 0.74, L * 0.62],
    [w * 0.74, L * 0.62],
    [w * 0.6, L * 0.78],
    [-w * 0.6, L * 0.78],
  ], true);
  mirrors(c, w, -L * 0.36, "#2f3f6d");
  lamps2(c, w, L, "#e9f2ff", "#e05a4a");
}
function bully(c) {
  const w = 24,
    L = 43;
  softShadow(c, w, L);
  wheels(c, w + 1, L, 0.6, 0.6, 9, 19);
  round(c, -w, -L, w * 2, L * 2, 5, paintShade(c, w, ["#6d8ab3", "#36557f", "#1b304f"]));
  // armor plates with rivets
  for (const [y0, h] of [
    [-L + 3, 18],
    [-L + 24, 34],
    [-L + 61, 22],
  ]) {
    round(c, -w + 3, y0, w * 2 - 6, h, 2, null, "#203856", 2);
    for (const x of [-w + 7, w - 7]) for (const y of [y0 + 4, y0 + h - 4]) oval(c, x, y, 1.6, 1.6, "#a9bcd3");
  }
  // bull bar
  round(c, -w - 3, -L - 6, w * 2 + 6, 6, 2, "#9aa3a8");
  for (let i = -2; i <= 2; i++) line(c, i * 9, -L - 6, i * 9, -L, "#6c757a", 2);
  // slit windows
  round(c, -w * 0.7, -L + 18, w * 1.4, 4, 1, "#9dc5dd");
  round(c, -w * 0.6, L - 12, w * 1.2, 3, 1, "#5c7488");
  round(c, -w * 0.5, -6, w, 16, 2, "#22385a");
  oval(c, 0, 2, 5, 5, "#506b8f");
  lamps2(c, w, L, "#e9f2ff", "#e05a4a");
}
function layer(c) {
  const w = 25,
    L = 62;
  softShadow(c, w, L);
  wheels(c, w + 1, L, 0.72, 0.4, 9, 18);
  for (const s of [-1, 1]) round(c, s * (w - 1.5) - 4.5, L * 0.72 - 9, 9, 18, 2.5, "#0f161b");
  round(c, -w + 2, -L, w * 2 - 4, 40, 6, paintShade(c, w, HOSTILE));
  glassPane(c, [
    [-w * 0.75, -L + 12],
    [-w * 0.6, -L + 4],
    [w * 0.6, -L + 4],
    [w * 0.75, -L + 12],
  ]);
  round(c, -w * 0.7, -L + 13, w * 1.4, 22, 3, "#294a7c");
  round(c, -w, -L + 42, w * 2, L * 2 - 44, 3, "#3b4f63");
  round(c, -w + 3, -L + 45, w * 2 - 6, L * 2 - 50, 2, "#24323f");
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const x = -12 + i * 12,
        y = -L + 54 + j * 16;
      oval(c, x, y, 5.5, 5.5, "#4c5c66");
      oval(c, x, y, 3, 3, "#2a343a");
      oval(c, x, y, 1.2, 1.2, "#ff6a4a");
    }
  poly(c, [[-9, L], [9, L], [6, L + 10], [-6, L + 10]], "#7d8a92");
  round(c, -w, L - 6, 8, 5, 1, "#ffb340");
  round(c, w - 8, L - 6, 8, 5, 1, "#ffb340");
}
function tire(c, x, y, w = 8, h = 17) {
  round(c, x - w / 2, y - h / 2, w, h, 3, "#0d1317");
  for (let i = -h / 2 + 3; i < h / 2 - 1; i += 3) line(c, x - w / 2 + 1, y + i, x + w / 2 - 1, y + i, "#232c32", 1);
}
function hauler(c, paint) {
  const w = 25,
    L = 84;
  softShadow(c, w, L);
  // tandem axles on the trailer, drive and steer axles on the tractor
  for (const s of [-1, 1]) {
    for (const yy of [L - 34, L - 16]) {
      tire(c, s * (w - 1), yy, 9, 16);
      tire(c, s * (w - 9), yy, 7, 15);
    }
    tire(c, s * (w - 3), -L + 12, 8, 15);
    for (const yy of [-L + 40, -L + 55]) tire(c, s * (w - 3), yy, 8, 14);
  }
  // tractor: long hood, grille, cab, sleeper, stacks and tanks
  const body = paintShade(c, w - 2, paint);
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-w * 0.62, -L - 2);
  c.quadraticCurveTo(0, -L - 6, w * 0.62, -L - 2);
  c.quadraticCurveTo(w * 0.8, -L + 4, w * 0.82, -L + 18);
  c.lineTo(w - 3, -L + 22);
  c.lineTo(w - 3, -L + 56);
  c.lineTo(-w + 3, -L + 56);
  c.lineTo(-w + 3, -L + 22);
  c.lineTo(-w * 0.82, -L + 18);
  c.quadraticCurveTo(-w * 0.8, -L + 4, -w * 0.62, -L - 2);
  c.fill();
  c.strokeStyle = paint[2];
  c.lineWidth = 1;
  c.stroke();
  round(c, -w * 0.55, -L - 5, w * 1.1, 5, 2, "#b9c0c2");
  for (let i = -3; i <= 3; i++) line(c, i * 3.5, -L - 4, i * 3.5, -L, "#6c7478", 1);
  line(c, 0, -L + 2, 0, -L + 18, "rgba(255,255,255,.22)", 2);
  for (const s of [-1, 1]) {
    round(c, s * w * 0.55 - 3, -L - 1, 6, 3, 1, "#fff4cf");
    // fuel tank and step
    round(c, s * (w - 1) - 3.5, -L + 26, 7, 16, 3, lin(c, 0, -L + 26, 0, -L + 42, ["#e9eef0", "#9aa4a8", "#d3d9db"]));
    // exhaust stack and mirror arm
    oval(c, s * (w - 4), -L + 24, 3.2, 3.2, "#8d969a");
    oval(c, s * (w - 4), -L + 24, 1.6, 1.6, "#2a2f32");
    line(c, s * (w - 6), -L + 20, s * (w + 4), -L + 18, "#2a3236", 1.5);
    round(c, s * (w + 3) - 2, -L + 14, 4, 8, 1, "#2a3236");
  }
  glassPane(c, [
    [-w * 0.74, -L + 30],
    [-w * 0.62, -L + 21],
    [w * 0.62, -L + 21],
    [w * 0.74, -L + 30],
  ]);
  round(c, -w * 0.74, -L + 31, w * 1.48, 24, 3, lin(c, -w, 0, w, 0, [paint[1], paint[0], paint[1]]));
  round(c, -w * 0.5, -L + 35, w, 4, 2, "rgba(255,255,255,.18)");
  oval(c, w * 0.3, -L + 44, 2.5, 2.5, "#f2b33a");
  oval(c, -w * 0.3, -L + 44, 2.5, 2.5, "#f2b33a");
  // fifth wheel gap
  round(c, -w * 0.5, -L + 56, w, 6, 2, "#1d2428");
  // trailer: ribbed reefer box with roof seams, side stripe and rear doors
  const tx0 = -w,
    ty0 = -L + 60,
    th = L * 2 - 62;
  round(c, tx0, ty0, w * 2, th, 3, lin(c, -w, 0, w, 0, ["#8f979a", "#eef0ec", "#f7f7f2", "#d9dcd8", "#8d9497"]));
  for (let y = ty0 + 7; y < ty0 + th - 4; y += 7) line(c, tx0 + 2, y, -tx0 - 2, y, "rgba(70,80,86,.18)", 1);
  line(c, tx0 + 1, ty0 + 1, tx0 + 1, ty0 + th - 1, "rgba(0,0,0,.25)", 2);
  line(c, -tx0 - 1, ty0 + 1, -tx0 - 1, ty0 + th - 1, "rgba(255,255,255,.4)", 1.5);
  round(c, -6, ty0 + 6, 12, 14, 2, "#8a9396");
  round(c, -4, ty0 + 8, 8, 10, 1, "#5a6468");
  for (const s of [-1, 1]) round(c, s * (w - 4) - 2.5, ty0 + 24, 5, th - 40, 2, paint[1]);
  round(c, tx0, ty0 + th - 9, w * 2, 9, 2, "#c4c9c8");
  line(c, 0, ty0 + th - 9, 0, ty0 + th, "#7a8386", 1.5);
  for (const s of [-1, 1]) {
    round(c, s * 14 - 4, ty0 + th - 3, 8, 3, 1, "#c8483a");
    round(c, s * (w - 2) - 3, ty0 + th + 1, 6, 4, 1, "#1d2428");
  }
}
function bike(c, hostile) {
  softShadow(c, 9, 26);
  round(c, -3.5, -28, 7, 16, 3, "#10181d");
  round(c, -3.5, 12, 7, 17, 3, "#10181d");
  round(c, -6, -16, 12, 30, 5, hostile ? "#2f5a99" : "#c0583c");
  line(c, -13, -14, 13, -14, "#aab7bc", 2.5, "round");
  oval(c, 0, 2, 11, 9, hostile ? "#1d2c48" : "#8a6a4a");
  oval(c, 0, -6, 7.5, 8.5, hostile ? "#3b6fc2" : "#e8dcc0");
  if (hostile) round(c, -5, -12, 10, 4, 2, "#a7d4ff");
  else oval(c, -2, -8, 2.5, 2.5, "#ffffff88");
  round(c, -4, 16, 8, 8, 2, hostile ? "#1d2c48" : "#5c3c2c");
}
export function car(c, x, y, opts = {}) {
  const { kind = "interceptor", a = 0, time = 0, oncoming = false, paint = 0 } = opts;
  const big = kind === "hauler" || kind === "layer",
    sz = big ? 190 : kind === "enforcer" ? 130 : 110;
  const draw = {
    interceptor,
    switchblade,
    enforcer,
    bully,
    layer,
    rider: (cx) => bike(cx, true),
    bike: (cx) => bike(cx, false),
    sedan: (cx) => sedan(cx, 20, 41, CIVIL[paint % CIVIL.length]),
    wagon: (cx) => sedan(cx, 20, 45, CIVIL[(paint + 2) % CIVIL.length], true),
    hauler: (cx) => hauler(cx, CIVIL[paint % CIVIL.length]),
  }[kind] ?? interceptor;
  const key = `car:${kind}:${["sedan", "wagon", "hauler"].includes(kind) ? paint % CIVIL.length : 0}`;
  stamp(c, key, sz * 0.7, sz, x, y, draw, a + (oncoming ? Math.PI : 0));
  c.save();
  c.translate(x, y);
  c.rotate(a + (oncoming ? Math.PI : 0));
  if (opts.braking) {
    const L = kind === "interceptor" ? 42 : 41;
    for (const s of [-1, 1]) oval(c, s * 11, L - 1, 9, 5, "rgba(255,70,50,.55)");
  }
  if (opts.blades) {
    for (const side of [-1, 1]) {
      line(c, side * 20, 18, side * 37, 18, "#d5e0db", 3);
      c.save();
      c.translate(side * 36, 18);
      c.rotate(time * 28);
      poly(c, [[0, -9], [3, -3], [9, -1], [3, 2], [0, 9], [-3, 3], [-9, 0], [-3, -2]], "#c2d2d8", "#f0e5c2");
      c.restore();
    }
  }
  if (kind === "bully" && opts.ram) {
    const ph = opts.ram.phase;
    if (ph === "windup" || ph === "slam") {
      // the tell: hazard lights strobing and tire smoke as it digs in
      const on = Math.sin(time * 40) > 0;
      for (const s of [-1, 1]) {
        oval(c, s * 18, -38, 4, 4, on ? "#ffb340" : "#7a4a14");
        if (on) oval(c, s * 18, -38, 11, 11, "rgba(255,179,64,.35)");
      }
      for (let i = 0; i < 4; i++) {
        const k = (time * 4 + i / 4) % 1;
        oval(c, (i % 2 ? 1 : -1) * 24, 30 + k * 34, 6 + k * 10, 6 + k * 10, `rgba(200,204,206,${0.45 * (1 - k)})`);
      }
    }
  }
  if (opts.charge > 0) {
    const on = Math.sin(time * 25) > 0;
    oval(c, 0, 6, 12, 12, on ? "rgba(255,214,150,.6)" : "rgba(255,150,90,.3)");
    line(c, 0, 6, 0, -18, "#2a3552", 3);
  }
  if (opts.hit > 0 && opts.width) {
    // A quick metallic glint across the body and a few sparks where it was struck.
    const hw = opts.width / 2 - 2,
      hl = opts.length / 2 - 3,
      k = opts.hit / 0.1;
    c.save();
    carPath(c, hw, hl, 0.74);
    c.clip();
    c.globalCompositeOperation = "lighter";
    c.fillStyle = lin(c, -hw, -hl, hw, hl, [
      [0, "rgba(255,240,200,0)"],
      [0.45, `rgba(255,236,190,${0.35 * k})`],
      [0.6, "rgba(255,236,190,0)"],
    ]);
    c.fillRect(-hw, -hl, hw * 2, hl * 2);
    c.restore();
    for (let i = 0; i < 4; i++) {
      const a = hash(i + Math.floor(time * 30)) * TAU;
      line(c, 0, -hl * 0.6, Math.cos(a) * 12, -hl * 0.6 + Math.sin(a) * 12, `rgba(255,240,190,${k})`, 1.5, "round");
    }
  }
  const health = opts.health ?? 100;
  if (health < 65) {
    c.strokeStyle = "rgba(40,52,58,.8)";
    c.lineWidth = 1.4;
    c.beginPath();
    c.moveTo(-13, -26);
    c.lineTo(-3, -19);
    c.lineTo(-9, -7);
    c.moveTo(5, 22);
    c.lineTo(10, 29);
    c.lineTo(5, 34);
    c.stroke();
  }
  if (health < 35) {
    for (let i = 0; i < 6; i++) {
      const age = (time * 1.3 + i * 0.17) % 1;
      oval(c, (hash(i) * 2 - 1) * 10 + age * 6, -20 + age * 60, 4 + age * 10, 5 + age * 12, `rgba(70,76,80,${(1 - age) * 0.45})`);
    }
    if (health < 20) oval(c, -4, -24, 4 + Math.sin(time * 30) * 1.5, 5, "rgba(255,170,80,.8)");
  }
  c.restore();
}
function boatShape(c, enemy, kind) {
  oval(c, 6, 8, 26, 50, "rgba(8,40,50,.35)");
  const hull = lin(c, -24, 0, 24, 0, enemy ? ["#203f66", "#7ea7d0", "#2b5480"] : ["#9fb4b2", "#fbfaf0", "#a8bdbb"]);
  c.beginPath();
  c.moveTo(0, -54);
  c.bezierCurveTo(14, -44, 24, -16, 24, 18);
  c.lineTo(20, 42);
  c.lineTo(-20, 42);
  c.lineTo(-24, 18);
  c.bezierCurveTo(-24, -16, -14, -44, 0, -54);
  c.closePath();
  c.fillStyle = hull;
  c.fill();
  c.strokeStyle = enemy ? "#b4cbe0" : "#ffffff";
  c.lineWidth = 1.2;
  c.stroke();
  // deck
  c.beginPath();
  c.moveTo(0, -42);
  c.bezierCurveTo(10, -34, 17, -12, 17, 14);
  c.lineTo(15, 36);
  c.lineTo(-15, 36);
  c.lineTo(-17, 14);
  c.bezierCurveTo(-17, -12, -10, -34, 0, -42);
  c.closePath();
  c.fillStyle = enemy ? "#2c4a70" : "#c9b48c";
  c.fill();
  if (!enemy) for (let y = -30; y < 34; y += 6) line(c, -15, y, 15, y, "rgba(120,90,60,.35)", 1);
  else {
    c.fillStyle = "#e6eef5";
    c.fillRect(-2, -40, 4, 76);
  }
  glassPane(c, [
    [-15, -2],
    [-11, -16],
    [11, -16],
    [15, -2],
  ]);
  round(c, -13, 0, 26, 18, 4, enemy ? "#1a2f4c" : "#3b4a50");
  oval(c, -6, 8, 4, 4, enemy ? "#3b5a85" : "#d8d0bc");
  oval(c, 6, 8, 4, 4, enemy ? "#3b5a85" : "#d8d0bc");
  round(c, -10, 38, 20, 7, 2, "#2a3438");
  if (enemy && kind === "barrel") {
    for (const x of [-7, 7]) {
      oval(c, x, 26, 6, 6, "#c98d52");
      oval(c, x, 26, 4, 4, "#a46f3c");
    }
  } else if (enemy) {
    round(c, -16, -36, 5, 22, 2, "#14233a");
    round(c, 11, -36, 5, 22, 2, "#14233a");
  } else {
    line(c, 0, -54, 0, -42, "#1f6c8c", 3);
    c.fillStyle = "#1f6c8c";
    c.fillRect(-2, 18, 4, 18);
  }
}
function boat(c, x, y, g, enemy = false, kind = "torpedo", a = 0, speed = 1) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  // churned water right at the stern and spray off the bow; the spreading
  // wake itself is world-anchored foam left on the water (see particles)
  const t = g.time;
  for (let i = 0; i < 6; i++) {
    const k = (i / 6 + t * 2.2 * speed) % 1;
    oval(c, Math.sin(i * 2.1 + t * 7) * (4 + k * 6), 42 + k * 22, 5 + k * 5, 3 + k * 3, `rgba(240,252,248,${0.6 * (1 - k)})`);
  }
  for (const side of [-1, 1]) oval(c, side * 13, -40 + Math.sin(t * 9 + side) * 2, 4, 2.5, "rgba(240,252,248,.45)");
  c.restore();
  stamp(c, `boat:${enemy}:${kind}`, 70, 120, x, y, (cx) => boatShape(cx, enemy, kind), a);
}
// The weapons supply truck. The base (shadow, ramp, doorway light) is drawn
// under the player and the body (tractor, trailer roof, doors) over it, so the
// interceptor visibly drives up the ramp and disappears inside the trailer.
const TRUCK_REAR = 80; // trailer rear edge, px behind the truck's centre
function truckBase(c, v, g) {
  const x = v.x,
    y = sy(g, v.z);
  oval(c, x + 10, y - 6, 46, 104, "rgba(5,15,20,.2)");
  oval(c, x + 7, y - 8, 42, 100, "rgba(5,15,20,.26)");
  if (v.status !== "approach" && g.state !== "servicing") return;
  const ry = y + TRUCK_REAR;
  // warm light spilling out of the open doors onto the ramp and road
  c.fillStyle = rad(c, x, ry, 4, 120, [
    [0, "rgba(255,214,140,.55)"],
    [1, "rgba(255,214,140,0)"],
  ]);
  c.beginPath();
  c.moveTo(x - 30, ry);
  c.lineTo(x - 70, ry + 130);
  c.lineTo(x + 70, ry + 130);
  c.lineTo(x + 30, ry);
  c.fill();
  // folding steel ramp with treads, side rails and lit chevrons
  c.fillStyle = lin(c, 0, ry, 0, ry + 46, ["#6f7a7c", "#a9b1b0", "#8a9494"]);
  c.fillRect(x - 27, ry - 2, 54, 46);
  for (let yy = ry + 4; yy < ry + 44; yy += 5) line(c, x - 24, yy, x + 24, yy, "rgba(40,48,50,.55)", 1.5);
  for (const s of [-1, 1]) {
    round(c, x + s * 27 - 2, ry - 2, 4, 48, 1, "#3d4648");
    oval(c, x + s * 27, ry + 44, 3, 3, "#ffb340");
  }
  const pulse = (g.time * 2) % 1;
  for (let i = 0; i < 3; i++) {
    const yy = ry + 56 + i * 16 + pulse * 16;
    c.globalAlpha = 0.75 * (1 - (i + pulse) / 3);
    poly(c, [[x - 18, yy + 8], [x, yy], [x + 18, yy + 8], [x + 18, yy + 13], [x, yy + 5], [x - 18, yy + 13]], "#ffd27a");
  }
  c.globalAlpha = 1;
}
function truckSprite(c) {
  const amber = ["#f3c46a", "#d79a3a", "#8f5f22"];
  // tires: steer axle, tandem drive, tandem trailer
  for (const s of [-1, 1]) {
    tire(c, s * 30, -94, 9, 18);
    for (const yy of [-58, -40]) tire(c, s * 32, yy, 10, 16);
    for (const yy of [44, 64]) {
      tire(c, s * 38, yy, 10, 18);
      tire(c, s * 29, yy, 8, 17);
    }
  }
  // tractor: hood, bumper, grille, cab, sleeper, stacks, tanks, mirrors
  const body = paintShade(c, 28, amber);
  c.fillStyle = body;
  c.beginPath();
  c.moveTo(-19, -122);
  c.quadraticCurveTo(0, -127, 19, -122);
  c.quadraticCurveTo(25, -116, 25, -100);
  c.lineTo(29, -96);
  c.lineTo(29, -50);
  c.lineTo(-29, -50);
  c.lineTo(-29, -96);
  c.lineTo(-25, -100);
  c.quadraticCurveTo(-25, -116, -19, -122);
  c.fill();
  c.strokeStyle = amber[2];
  c.lineWidth = 1.2;
  c.stroke();
  round(c, -22, -127, 44, 6, 2, "#c9d0d2");
  for (let i = -4; i <= 4; i++) line(c, i * 4, -126, i * 4, -121, "#6c7478", 1);
  for (const s of [-1, 1]) {
    round(c, s * 17 - 4, -124, 8, 3, 1, "#fff4cf");
    oval(c, s * 17, -126, 6, 3, "rgba(255,244,207,.35)");
  }
  line(c, -8, -120, -8, -101, "rgba(0,0,0,.18)", 1);
  line(c, 8, -120, 8, -101, "rgba(0,0,0,.18)", 1);
  line(c, 0, -121, 0, -101, "rgba(255,255,255,.3)", 2);
  glassPane(c, [
    [-23, -86],
    [-19, -97],
    [19, -97],
    [23, -86],
  ]);
  round(c, -24, -85, 48, 32, 4, lin(c, -24, 0, 24, 0, [amber[1], amber[0], amber[1]]));
  round(c, -18, -80, 36, 5, 2, "rgba(255,255,255,.2)");
  for (const s of [-1, 1]) {
    oval(c, s * 15, -66, 2.5, 2.5, "#ff9a2a");
    round(c, s * 31 - 4, -80, 8, 22, 3, lin(c, 0, -80, 0, -58, ["#eef2f3", "#9aa4a8", "#d6dcde"]));
    oval(c, s * 26, -50, 3.8, 3.8, "#8d969a");
    oval(c, s * 26, -50, 2, 2, "#22272a");
    line(c, s * 24, -94, s * 36, -97, "#2a3236", 1.6);
    round(c, s * 36 - 2.5, -103, 5, 10, 1, "#2a3236");
  }
  round(c, -14, -50, 28, 8, 2, "#1d2428");
  // trailer: dark armored box with gold livery, roof vents and a light bar
  const top = -44,
    rear = TRUCK_REAR;
  round(c, -38, top, 76, rear - top, 4, lin(c, -38, 0, 38, 0, ["#1a2328", "#3b4a52", "#46565e", "#33424a", "#172026"]));
  for (let yy = top + 8; yy < rear - 6; yy += 8) line(c, -36, yy, 36, yy, "rgba(0,0,0,.22)", 1);
  line(c, -37, top + 2, -37, rear - 2, "rgba(255,255,255,.12)", 1.5);
  for (const s of [-1, 1]) round(c, s * 31 - 3, top + 6, 6, rear - top - 14, 2, "#d79a3a");
  round(c, -30, top + 4, 60, 7, 3, "#2a3338");
  for (let i = -3; i <= 3; i++) oval(c, i * 8, top + 7.5, 2, 2, i % 2 ? "#ffb340" : "#ff5a3a");
  for (const yy of [top + 30, rear - 30]) {
    round(c, -12, yy - 8, 24, 16, 2, "#2c363b");
    for (let k = -2; k <= 2; k++) line(c, -9, yy + k * 3, 9, yy + k * 3, "#526068", 1);
  }
  // supply emblem: gold disc with crossed wrench and shell
  const ey = (top + rear) / 2;
  oval(c, 0, ey, 19, 19, "#121a1e");
  oval(c, 0, ey, 16, 16, lin(c, -16, ey - 16, 16, ey + 16, ["#ffd98a", "#d79a3a", "#9a6a28"]));
  c.save();
  c.translate(0, ey);
  c.rotate(-0.7);
  round(c, -2.5, -11, 5, 22, 2, "#1c2428");
  oval(c, 0, -11, 5.5, 5.5, "#1c2428");
  oval(c, 0, -12.5, 2.4, 2.4, "#d79a3a");
  c.rotate(1.4);
  round(c, -3, -10, 6, 17, 3, "#1c2428");
  poly(c, [[-3, -10], [0, -15], [3, -10]], "#1c2428");
  c.restore();
  // bumper bar along the rear sill
  round(c, -38, rear - 5, 76, 5, 1, "#59666c");
}
function truck(c, v, g, open) {
  const x = v.x,
    y = sy(g, v.z);
  stamp(c, "supply-truck", 120, 280, x, y - 10, (cx) => {
    cx.translate(0, 10);
    truckSprite(cx);
  });
  if (open) {
    // rear doors swung open flat against the trailer sides
    for (const s of [-1, 1]) {
      c.save();
      c.translate(x + s * 38, y + TRUCK_REAR);
      round(c, s > 0 ? 0 : -6, -40, 6, 40, 1, "#2f3c43");
      line(c, s > 0 ? 3 : -3, -36, s > 0 ? 3 : -3, -4, "#d79a3a", 1.5);
      c.restore();
    }
    round(c, x - 34, y + TRUCK_REAR - 4, 68, 4, 1, "rgba(255,214,140,.8)");
  }
  if (g.state === "servicing") {
    // rearm progress on the roof
    const k = clamp(1 - g.serviceTime / 2.6, 0, 1);
    round(c, x - 30, y - 70, 60, 8, 4, "rgba(0,0,0,.6)");
    round(c, x - 28, y - 68, 56 * k, 4, 2, "#9ee08a");
    const spark = Math.sin(g.time * 30) > 0;
    if (spark) oval(c, x + Math.sin(g.time * 7) * 20, y + 20, 3, 3, "#fff1c0");
  }
}
// Layered flame tongues streaming back in the wind, with a heat glow and embers.
// Everything is additive, so overlapping tongues build a ragged, glowing fire.
function flames(c, x, y, size, time, seed) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.globalCompositeOperation = "lighter";
  c.fillStyle = rad(c, 0, 14, 0, 60, [
    [0, "rgba(255,140,40,.5)"],
    [0.5, "rgba(255,80,20,.18)"],
    [1, "rgba(255,60,10,0)"],
  ]);
  c.fillRect(-60, -46, 120, 120);
  const tongue = (dx, w, len, sway, stops) => {
    const tipX = dx + sway;
    c.fillStyle = lin(c, 0, -w, 0, len, stops);
    c.beginPath();
    c.moveTo(dx - w, 0);
    c.quadraticCurveTo(dx, -w * 1.3, dx + w, 0);
    c.bezierCurveTo(dx + w * 0.8, len * 0.4, tipX + w * 0.5 + sway * 0.3, len * 0.7, tipX, len);
    c.bezierCurveTo(tipX - w * 0.4, len * 0.72, dx - w * 0.9, len * 0.35, dx - w, 0);
    c.fill();
  };
  // outer licks: deep orange-red, long and restless
  for (let k = 0; k < 8; k++) {
    const t = time * (7 + k * 1.9) + seed * 3.1 + k * 2.3,
      flick = 0.55 + 0.45 * Math.abs(Math.sin(t) * Math.sin(t * 1.63 + k)),
      dx = (k - 3.5) * 4.2 + Math.sin(t * 0.5) * 2,
      sway = Math.sin(t * 0.7 + k) * 10;
    tongue(dx, 7 + (k % 3), (42 + (k % 4) * 12) * flick, sway, [
      [0, "rgba(255,110,30,.75)"],
      [0.45, "rgba(230,60,15,.45)"],
      [1, "rgba(150,20,5,0)"],
    ]);
  }
  // hotter middle
  for (let k = 0; k < 5; k++) {
    const t = time * (11 + k * 2.7) + seed * 2 + k * 1.3,
      flick = 0.6 + 0.4 * Math.abs(Math.sin(t) * Math.cos(t * 1.3)),
      dx = (k - 2) * 3.4;
    tongue(dx, 5.5, (26 + (k % 2) * 8) * flick, Math.sin(t * 0.8) * 5, [
      [0, "rgba(255,205,90,.8)"],
      [1, "rgba(255,130,30,0)"],
    ]);
  }
  // white-hot core at the seat of the fire
  tongue(0, 5, 14 + Math.sin(time * 17 + seed) * 3, Math.sin(time * 9) * 2, [
    [0, "rgba(255,252,230,.95)"],
    [1, "rgba(255,225,140,0)"],
  ]);
  // embers flung back off the fire
  for (let k = 0; k < 9; k++) {
    const u = (time * 1.2 + k / 9 + seed * 0.21) % 1,
      ex = Math.sin(k * 2.7 + seed) * 22 * u + Math.sin(time * 5 + k) * 4,
      ey = 10 + u * 95;
    c.fillStyle = `rgba(255,${200 - u * 100},90,${1 - u})`;
    c.fillRect(ex - 1.2, ey - 1.2, 2.4, 2.4);
  }
  c.restore();
}
function bossRig(c, b, g) {
  const x = b.x,
    y = sy(g, b.z);
  stamp(c, "boss", 150, 260, x, y, (cx) => {
    oval(cx, 10, 12, 46, 108, "rgba(5,10,15,.22)");
    oval(cx, 7, 8, 42, 104, "rgba(5,10,15,.3)");
    for (const s of [-1, 1]) {
      for (const yy of [-84, -64]) round(cx, s * 36 - 5, yy - 10, 10, 20, 2, "#0d1418");
      for (const yy of [30, 54, 78]) round(cx, s * 38 - 6, yy - 11, 12, 22, 2, "#0d1418");
    }
    // tractor
    round(cx, -32, -100, 64, 56, 8, lin(cx, -32, 0, 32, 0, ["#1f2a38", "#56677c", "#36475a", "#1b2633"]));
    round(cx, -36, -104, 72, 8, 3, "#8a949c");
    for (let i = -3; i <= 3; i++) line(cx, i * 9, -104, i * 9, -97, "#56606a", 2);
    glassPane(cx, [
      [-25, -84],
      [-20, -94],
      [20, -94],
      [25, -84],
    ], true);
    round(cx, -26, -82, 52, 30, 4, "#2d3a4b");
    line(cx, -26, -67, 26, -67, "#3f78c8", 3);
    for (const s of [-1, 1]) {
      round(cx, s * 30 - 3, -64, 6, 20, 2, "#8a949c");
      oval(cx, s * 30, -64, 3, 3, "#2a2f33");
    }
    // armored trailer
    round(cx, -38, -40, 76, 140, 5, lin(cx, -38, 0, 38, 0, ["#18212c", "#4a5a6c", "#2e3b4a", "#161e28"]));
    for (const [y0, h] of [
      [-36, 40],
      [8, 40],
      [52, 44],
    ]) {
      round(cx, -34, y0, 68, h, 3, null, "#0f161f", 2);
      for (const xx of [-29, 29]) for (const yy of [y0 + 5, y0 + h - 5]) oval(cx, xx, yy, 1.8, 1.8, "#9fb0c2");
    }
    line(cx, -38, -2, 38, -2, "#3f78c8", 3);
    // rear hazard stripes and mine chute
    cx.save();
    cx.beginPath();
    cx.rect(-38, 90, 76, 10);
    cx.clip();
    for (let i = -50; i < 50; i += 12) poly(cx, [[i, 90], [i + 6, 90], [i + 16, 100], [i + 10, 100]], "#e8b830");
    cx.restore();
    round(cx, -12, 96, 24, 10, 2, "#0b0f13");
  });
  c.save();
  c.translate(x, y);
  // turret follows the player
  const ty = 30;
  oval(c, 3, ty + 3, 24, 24, "rgba(0,0,0,.35)");
  oval(c, 0, ty, 23, 23, "#2a3644");
  oval(c, 0, ty, 19, 19, "#4a5b6e");
  c.save();
  c.translate(0, ty);
  c.rotate(-b.turret + Math.PI);
  for (const s of [-1, 1]) round(c, s * 6 - 2.5, -42, 5, 32, 2, "#1a222c");
  round(c, -12, -14, 24, 26, 5, "#3a4a5c");
  round(c, -6, -10, 12, 8, 2, b.fireIn < 0.4 ? "#ff8a5a" : "#7fb4ff");
  c.restore();
  // exhaust smoke from the stacks
  for (let i = 0; i < 6; i++) {
    const k = (g.time * 1.4 + i / 6) % 1;
    for (const s of [-1, 1]) oval(c, s * 30 + k * 8, -64 + k * 70, 4 + k * 10, 4 + k * 10, `rgba(60,64,70,${0.35 * (1 - k)})`);
  }
  // Battle damage: fires break out across the armor as the rig weakens.
  const health = b.hp / b.maxHp,
    fires = health < 0.2 ? 5 : health < 0.35 ? 3 : health < 0.5 ? 1 : 0;
  const SPOTS = [
    [-14, -12, 1.1],
    [18, 40, 0.9],
    [-20, 66, 0.85],
    [12, -78, 0.75],
    [-6, 20, 1],
  ];
  for (let i = 0; i < fires; i++) {
    const [fx, fy, size] = SPOTS[i];
    // charred, buckled plating under the fire
    oval(c, fx, fy + 4, 15 * size, 12 * size, "rgba(18,12,8,.75)");
    oval(c, fx + 2, fy + 2, 9 * size, 7 * size, "rgba(70,30,15,.6)");
  }
  for (let i = 0; i < fires; i++) {
    const [fx, fy, size] = SPOTS[i];
    // a sooty plume rolling back off the flame tips
    for (let k = 0; k < 7; k++) {
      const u = (g.time * 0.8 + k / 7 + i * 0.37) % 1,
        sz = (16 + u * 40) * size,
        px = fx + u * 26 + Math.sin(u * 6 + i + k) * 10,
        py = fy + 50 * size + u * 170;
      c.globalAlpha = 0.7 * (1 - u) * Math.min(1, u * 6);
      c.fillStyle = rad(c, px, py, 0, sz, [
        [0, "rgba(78,74,72,.95)"],
        [0.6, "rgba(62,58,56,.6)"],
        [1, "rgba(50,48,46,0)"],
      ]);
      c.fillRect(px - sz, py - sz, sz * 2, sz * 2);
    }
    c.globalAlpha = 1;
    flames(c, fx, fy, size * 1.5, g.time, i);
  }
  if (b.hit > 0) {
    // brief sparks of light on the plating rather than a full white-out
    c.globalCompositeOperation = "lighter";
    c.globalAlpha = 0.16;
    round(c, -38, -40, 76, 140, 5, "#ffd9a0");
    c.globalAlpha = 1;
    c.globalCompositeOperation = "source-over";
  }
  c.restore();
}
function heliBody(c) {
  const hull = ["#3c4a3a", "#6f8263", "#4d5e45"];
  // tail boom with fin, stabiliser and stripes
  c.fillStyle = lin(c, -6, 0, 6, 0, [hull[0], hull[1], hull[0]]);
  c.beginPath();
  c.moveTo(-6, 18);
  c.lineTo(6, 18);
  c.lineTo(3.2, 86);
  c.lineTo(-3.2, 86);
  c.closePath();
  c.fill();
  for (let y = 30; y < 84; y += 10) line(c, -4.5, y, 4.5, y, "rgba(0,0,0,.22)", 1);
  round(c, -22, 66, 44, 7, 3, lin(c, -22, 0, 22, 0, [hull[0], hull[1], hull[2]]));
  line(c, -20, 69, 20, 69, "rgba(255,255,255,.15)", 1);
  round(c, -2.5, 78, 5, 16, 2, "#2f3a2d");
  round(c, -20, 66, 6, 7, 2, "#2f63a8");
  round(c, 14, 66, 6, 7, 2, "#2f63a8");
  // skids
  for (const s of [-1, 1]) {
    round(c, s * 24 - 2, -44, 4, 58, 2, "#99a28c");
    line(c, s * 24, -34, s * 13, -34, "#6e7563", 2.5);
    line(c, s * 24, -2, s * 13, -2, "#6e7563", 2.5);
  }
  // stub wings with rocket pods and a chin gun
  for (const s of [-1, 1]) {
    round(c, s > 0 ? 10 : -34, -18, 24, 9, 3, lin(c, 0, -18, 0, -9, ["#5e7054", "#3c4a3a"]));
    round(c, s * 30 - 5, -27, 10, 24, 4, "#2a3328");
    for (let i = 0; i < 3; i++) oval(c, s * 30 + (i - 1) * 2.6, -26, 1.4, 1.4, "#0f1410");
  }
  // fuselage
  c.fillStyle = lin(c, -18, -60, 18, 20, ["#a9b893", hull[1], hull[2], "#33402f"]);
  c.beginPath();
  c.moveTo(0, -64);
  c.bezierCurveTo(14, -62, 18, -40, 18, -16);
  c.bezierCurveTo(18, 6, 12, 20, 0, 22);
  c.bezierCurveTo(-12, 20, -18, 6, -18, -16);
  c.bezierCurveTo(-18, -40, -14, -62, 0, -64);
  c.fill();
  c.strokeStyle = "#263022";
  c.lineWidth = 1.2;
  c.stroke();
  // panel lines, engine deck, intakes, exhausts and blue hostile flash
  line(c, -14, -6, 14, -6, "rgba(0,0,0,.25)", 1);
  line(c, -16, -24, 16, -24, "rgba(0,0,0,.2)", 1);
  round(c, -9, -8, 18, 26, 5, lin(c, -9, 0, 9, 0, ["#3a4636", "#5c6d52", "#3a4636"]));
  for (const s of [-1, 1]) {
    oval(c, s * 11, -12, 4, 6, "#1d241b");
    oval(c, s * 11, -12, 2.5, 4, "#4a5644");
    round(c, s * 8 - 3, 12, 6, 9, 2, "#2a2a26");
    oval(c, s * 8, 19, 2.3, 2.3, "#141412");
  }
  round(c, -3, 0, 6, 12, 2, "#2f63a8");
  // tandem canopy with frames and crew helmets
  const glass = [
    [0, -62],
    [9, -56],
    [11, -40],
    [9, -26],
    [-9, -26],
    [-11, -40],
    [-9, -56],
  ];
  poly(c, glass, lin(c, 0, -62, 0, -26, ["#c9e6ea", "#5f879c", "#1d3448"]), "#1b241a", 1.4);
  line(c, -10.5, -43, 10.5, -43, "#1b241a", 1.6);
  line(c, 0, -62, 0, -26, "rgba(27,36,26,.6)", 1);
  oval(c, 0, -50, 4, 4, "#d9d2b8");
  oval(c, 0, -34, 4, 4, "#d9d2b8");
  line(c, -6, -58, -2, -46, "rgba(255,255,255,.55)", 1.5, "round");
  // chin turret
  oval(c, 0, -66, 4.5, 4.5, "#2a3328");
  line(c, 0, -66, 0, -78, "#151b14", 2.5);
  // rotor mast
  oval(c, 0, -14, 6, 6, "#2a3328");
  oval(c, 0, -14, 3.5, 3.5, "#8e9883");
}
function helicopter(c, h, g) {
  const x = h.x,
    y = sy(g, h.z),
    dying = h.dying > 0 ? 1 - h.dying / 1.6 : 0,
    alt = 1 - dying * 0.85,
    scale = 1.22 * (1 - dying * 0.25);
  // shadow on the ground, closer as it falls
  c.save();
  c.translate(x + 60 * alt, y + 95 * alt);
  c.rotate(h.spin || 0);
  c.globalAlpha = 0.2 + dying * 0.2;
  stamp(c, "heli-shadow", 140, 190, 0, 10, (cx) => {
    cx.fillStyle = "#05161a";
    cx.beginPath();
    cx.ellipse(0, -20, 18, 42, 0, 0, TAU);
    cx.fill();
    cx.fillRect(-4, 10, 8, 76);
    cx.fillRect(-22, 62, 44, 8);
    cx.beginPath();
    cx.arc(0, -14, 72, 0, TAU);
    cx.globalAlpha = 0.25;
    cx.fill();
  });
  c.restore();
  c.save();
  c.translate(x, y);
  c.rotate((h.spin || 0) + Math.sin(g.time * 1.1) * 0.1);
  c.scale(scale, scale);
  stamp(c, "heli2", 120, 190, 0, 10, heliBody);
  // tail rotor
  c.save();
  c.translate(0, 82);
  c.rotate(g.time * 70);
  line(c, -10, 0, 10, 0, "rgba(210,220,200,.7)", 2.5);
  c.restore();
  // nav lights and the bomb bay warning
  const blink = Math.sin(g.time * 8) > 0.6;
  oval(c, -34, -14, 2.2, 2.2, blink ? "#ff4a3a" : "#5a1a14");
  oval(c, 34, -14, 2.2, 2.2, blink ? "#4aff7a" : "#14501f");
  if (h.charge > 0) {
    const on = Math.sin(g.time * 24) > 0;
    oval(c, 0, 4, 10, 10, on ? "rgba(255,210,130,.55)" : "rgba(255,140,80,.25)");
    oval(c, 0, 4, 4, 4, on ? "#ffd58d" : "#af7856");
  }
  // main rotor: motion-blur disc, faint tip ring and four blades
  c.translate(0, -14);
  c.fillStyle = rad(c, 0, 0, 8, 78, [
    [0, "rgba(220,228,210,.02)"],
    [0.85, "rgba(220,228,210,.08)"],
    [1, "rgba(220,228,210,0)"],
  ]);
  c.beginPath();
  c.arc(0, 0, 78, 0, TAU);
  c.fill();
  c.strokeStyle = "rgba(235,240,225,.18)";
  c.lineWidth = 2;
  c.beginPath();
  c.arc(0, 0, 74, 0, TAU);
  c.stroke();
  c.rotate(g.time * (dying ? 20 : 46));
  for (let i = 0; i < 4; i++) {
    c.rotate(Math.PI / 2);
    poly(c, [[2, -3.2], [75, -4], [77, 0], [2, 3]], "rgba(30,36,28,.75)");
    for (let k = 1; k < 4; k++) {
      c.save();
      c.rotate(-k * 0.09);
      poly(c, [[2, -3], [75, -4], [77, 0], [2, 3]], `rgba(30,36,28,${0.22 / k})`);
      c.restore();
    }
  }
  oval(c, 0, 0, 6, 6, "#4a5444");
  oval(c, 0, 0, 3, 3, "#a7ae96");
  c.restore();
  if (h.dying > 0) {
    for (let i = 0; i < 3; i++) {
      const k = (g.time * 3 + i / 3) % 1;
      stamp(c, "fire", 64, 64, x + Math.sin(i * 2) * 10, y + 10 + k * 20, fireball, 0, 0.8 * (1 - k));
    }
  }
}
// --------------------------------------------------------- hazards & effects
function hazards(c, g) {
  for (const h of g.hazards) {
    const y = sy(g, h.z);
    if (y < -120 || y > H + 140) continue;
    if (h.kind === "oil") {
      // the slick spreads out over a moment after it hits the road
      const grow = 0.45 + 0.55 * smooth(clamp(h.age / 0.45, 0, 1));
      c.save();
      c.translate(h.x, y);
      c.scale(grow, 0.6 + 0.4 * grow);
      stamp(c, `slick:${h.id % 4}`, 130, 190, 0, 10, (cx) => oilSlick(cx, h.id % 4));
      c.restore();
    } else if (h.kind === "smoke") {
      continue; // drawn above the traffic by smokeScreen()
    } else if (h.kind === "flame") {
      for (let i = 0; i < 16; i++) {
        const u = i / 16,
          xx = h.x + Math.sin(i * 2.3 + g.time * 19) * (13 + u * 20),
          yy = y + u * 90;
        stamp(c, "fire", 64, 64, xx, yy, fireball, 0, 0.8 * (1 - u * 0.5));
      }
    } else if (h.kind === "crater") {
      stamp(c, `crater:${h.id % 3}`, 120, 100, h.x, y, (cx) => {
        oval(cx, 0, 0, 46, 37, "#5a4f40");
        oval(cx, 0, 0, 40, 32, "#1c1a17");
        oval(cx, 3, 4, 31, 24, "#2b2620");
        oval(cx, -12, -10, 14, 6, "#7a6a54", -0.3);
        const r = rng(h.id % 3);
        for (let i = 0; i < 10; i++) {
          const a = r() * TAU;
          oval(cx, Math.cos(a) * 46, Math.sin(a) * 37, 4 + r() * 4, 3 + r() * 3, "#3a332a");
        }
      });
    } else if (h.kind === "barrel") {
      stamp(c, "barrel", 44, 54, h.x, y, (cx) => {
        oval(cx, 4, 5, 15, 21, "rgba(0,0,0,.3)");
        round(cx, -15, -20, 30, 40, 8, lin(cx, -15, 0, 15, 0, ["#8a5a32", "#e0a368", "#a46a3a"]));
        line(cx, -14, -10, 14, -10, "#4a4a44", 4);
        line(cx, -14, 10, 14, 10, "#4a4a44", 4);
        oval(cx, 0, -2, 5, 5, "#f2d23a");
      });
    } else if (h.kind === "block") {
      stamp(c, "block", 84, 60, h.x, y, (cx) => {
        round(cx, -34, -16, 76, 38, 4, "rgba(0,0,0,.35)");
        round(cx, -38, -20, 76, 36, 5, lin(cx, 0, -20, 0, 16, ["#d9d6cc", "#b2aea3", "#8c887e"]));
        round(cx, -34, -16, 68, 10, 3, "#e9e6dc");
        cx.save();
        cx.beginPath();
        cx.rect(-38, 2, 76, 12);
        cx.clip();
        for (let i = -50; i < 50; i += 14) poly(cx, [[i, 2], [i + 7, 2], [i + 19, 14], [i + 12, 14]], "#e8572a");
        cx.restore();
        line(cx, -38, 16, 38, 16, "rgba(0,0,0,.3)", 2);
      });
      const on = Math.sin(g.time * 9 + h.id) > 0;
      for (const dx of [-26, 26]) {
        oval(c, h.x + dx, y - 22, 4, 4, on ? "#ffb340" : "#6a4a20");
        if (on) oval(c, h.x + dx, y - 22, 12, 12, "rgba(255,179,64,.25)");
      }
    } else if (h.kind === "mine") {
      const blink = Math.sin(g.time * 10 + h.id) > 0;
      stamp(c, "mine", 40, 40, h.x, y, (cx) => {
        oval(cx, 3, 4, 13, 13, "rgba(0,0,0,.35)");
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          line(cx, 0, 0, Math.cos(a) * 15, Math.sin(a) * 15, "#2a3036", 3, "round");
        }
        oval(cx, 0, 0, 11, 11, "#3c454d");
        oval(cx, -3, -3, 5, 5, "#5c6770");
      });
      oval(c, h.x, y, 3, 3, blink ? "#ff5040" : "#6a2a22");
      if (blink) oval(c, h.x, y, 9, 9, "rgba(255,80,60,.25)");
    }
  }
}
function smoothBlob(c, pts) {
  // closed curve through the midpoints of a polygon: smooth, liquid edges
  const n = pts.length,
    mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  c.beginPath();
  const m0 = mid(pts[n - 1], pts[0]);
  c.moveTo(m0[0], m0[1]);
  for (let i = 0; i < n; i++) {
    const m = mid(pts[i], pts[(i + 1) % n]);
    c.quadraticCurveTo(pts[i][0], pts[i][1], m[0], m[1]);
  }
  c.closePath();
}
function oilSlick(c, v) {
  const r = rng(v * 13 + 7);
  // an irregular splash: one main pool plus overlapping lobes, wider than long
  const lobes = [[0, 6, 40, 34]];
  for (let i = 0; i < 5; i++) {
    const a = r() * TAU,
      d = 18 + r() * 16;
    lobes.push([Math.cos(a) * d * 1.1, Math.sin(a) * d * 0.9 + 6, 13 + r() * 13, 11 + r() * 11]);
  }
  const shape = (grow = 0) => {
    c.beginPath();
    for (const [x, y, rx, ry] of lobes) {
      const pts = [],
        rr = rng(Math.round(x * 7 + y * 13 + v));
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * TAU,
          w = 1 + (rr() - 0.5) * 0.3;
        pts.push([x + Math.cos(a) * (rx + grow) * w, y + Math.sin(a) * (ry + grow) * w]);
      }
      const n = pts.length,
        mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2],
        m0 = mid(pts[n - 1], pts[0]);
      c.moveTo(m0[0], m0[1]);
      for (let k = 0; k < n; k++) {
        const m = mid(pts[k], pts[(k + 1) % n]);
        c.quadraticCurveTo(pts[k][0], pts[k][1], m[0], m[1]);
      }
      c.closePath();
    }
  };
  // damp stain soaked into the asphalt around the pool
  shape(7);
  c.fillStyle = "rgba(8,10,12,.32)";
  c.fill("nonzero");
  shape();
  c.fillStyle = "#07090b";
  c.fill("nonzero");
  // faint iridescent swirls floating on the surface
  c.save();
  shape();
  c.clip("nonzero");
  c.globalCompositeOperation = "lighter";
  for (const [x, y, col] of [
    [-14, -6, "rgba(110,60,170,.22)"],
    [10, 12, "rgba(30,130,140,.2)"],
    [2, -18, "rgba(160,130,40,.12)"],
    [-6, 22, "rgba(70,80,170,.16)"],
  ]) {
    c.fillStyle = rad(c, x + r() * 8, y + r() * 8, 0, 18 + r() * 10, [col, "rgba(0,0,0,0)"]);
    c.fillRect(-70, -70, 140, 140);
  }
  c.restore();
  // drips trailing back toward the car that dumped it
  let dy = -34,
    ds = 9;
  for (let i = 0; i < 6; i++) {
    oval(c, (r() - 0.5) * 6, dy, ds * 0.8, ds, "#07090b");
    dy -= ds * 1.7 + r() * 5;
    ds *= 0.72;
  }
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU,
      d = 48 + r() * 18,
      sz = 1.5 + r() * 3;
    oval(c, Math.cos(a) * d, Math.sin(a) * d * 0.85 + 6, sz, sz * 0.8, "#07090b");
  }
  // glossy reflections: soft curved streaks, not a sticker shine
  c.lineCap = "round";
  c.strokeStyle = "rgba(220,230,240,.28)";
  c.lineWidth = 2.5;
  c.beginPath();
  c.arc(-4, 4, 24, Math.PI * 1.1, Math.PI * 1.45);
  c.stroke();
  c.strokeStyle = "rgba(220,230,240,.14)";
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(6, 8, 16, Math.PI * 0.05, Math.PI * 0.35);
  c.stroke();
  c.lineCap = "butt";
}
function billow(c, v) {
  // a cauliflower clump of smoke, lit from the upper left
  const r = rng(v * 29 + 3);
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU,
      d = 10 + r() * 14,
      rr = 13 + r() * 9,
      x = Math.cos(a) * d,
      y = Math.sin(a) * d;
    c.fillStyle = rad(c, x + 4, y + 5, 0, rr, [
      [0, "rgba(120,126,130,.9)"],
      [1, "rgba(120,126,130,0)"],
    ]);
    c.beginPath();
    c.arc(x + 4, y + 5, rr, 0, TAU);
    c.fill();
  }
  for (let i = 0; i < 9; i++) {
    const a = r() * TAU,
      d = 8 + r() * 14,
      rr = 12 + r() * 9,
      x = Math.cos(a) * d - 2,
      y = Math.sin(a) * d - 3;
    c.fillStyle = rad(c, x - 3, y - 3, 0, rr, [
      [0, "rgba(236,240,240,.95)"],
      [0.6, "rgba(200,206,208,.8)"],
      [1, "rgba(180,186,190,0)"],
    ]);
    c.beginPath();
    c.arc(x, y, rr, 0, TAU);
    c.fill();
  }
}
function smokeScreen(c, g) {
  for (const h of g.hazards) {
    if (h.kind !== "smoke" || !h.cells) continue;
    const fade = clamp(h.life / 1.8, 0, 1);
    for (let i = h.cells.length - 1; i >= 0; i--) {
      const cell = h.cells[i],
        y = sy(g, cell.z);
      if (y < -120 || y > H + 120) continue;
      const k = cell.r / 34;
      c.save();
      c.translate(cell.x, y);
      c.scale(k, k);
      stamp(c, `billow:${cell.seed}`, 96, 96, 0, 0, (cx) => billow(cx, cell.seed), cell.spin, 0.92 * fade);
      c.restore();
    }
    // dense jet still pouring out of the exhaust
    if (h.emit > 0 && g.state === "playing") {
      const p = g.player;
      for (let k = 0; k < 4; k++) {
        const u = (g.time * 6 + k / 4) % 1;
        stamp(c, `billow:${k}`, 96, 96, p.x + Math.sin(k * 2.3) * 8 * u, PY + 46 + u * 40, (cx) => billow(cx, k), u, 0.85 * (1 - u * 0.4));
      }
    }
  }
}
function fireball(c) {
  c.fillStyle = rad(c, 0, 0, 0, 30, [
    [0, "rgba(255,252,220,1)"],
    [0.25, "rgba(255,214,120,.95)"],
    [0.55, "rgba(245,120,40,.7)"],
    [1, "rgba(160,40,20,0)"],
  ]);
  c.beginPath();
  c.arc(0, 0, 30, 0, TAU);
  c.fill();
}
function puff(c) {
  c.fillStyle = rad(c, 0, 0, 0, 30, [
    [0, "rgba(120,124,128,.7)"],
    [0.6, "rgba(90,94,98,.45)"],
    [1, "rgba(70,74,78,0)"],
  ]);
  c.beginPath();
  c.arc(0, 0, 30, 0, TAU);
  c.fill();
}
function particles(c, g, layer) {
  for (const p of g.particles) {
    const y = sy(g, p.z);
    if (y < -60 || y > H + 60) continue;
    const u = clamp(p.life / (p.max || 1), 0, 1);
    if (layer === "smoke") {
      if (p.kind !== "smoke") continue;
      const s = p.size * 2;
      stamp(c, "puff", 64, 64, p.x, y, puff, 0, u * 0.9);
      void s;
      continue;
    }
    if (p.kind === "smoke") continue;
    if (p.kind === "fire") {
      const s = p.size * (0.7 + (1 - u) * 0.9);
      c.globalCompositeOperation = "lighter";
      c.globalAlpha = u;
      const sp = sprite("fire", 64, 64, fireball);
      if (sp) c.drawImage(sp, p.x - s, y - s, s * 2, s * 2);
      else oval(c, p.x, y, s * 0.6, s * 0.6, "#ffb060");
      c.globalAlpha = 1;
      c.globalCompositeOperation = "source-over";
    } else if (p.kind === "spark") {
      line(c, p.x, y, p.x - p.vx * 0.03, y + p.vz * 0.03, `rgba(255,240,190,${u})`, 2, "round");
    } else if (p.kind === "foam") {
      continue; // drawn under the hulls by foamLayer()
    } else if (p.kind === "splash") {
      oval(c, p.x, y, p.size * 0.8, p.size * 0.8, `rgba(235,250,248,${u * 0.8})`);
    } else {
      c.globalAlpha = clamp(u * 1.6, 0, 1);
      c.save();
      c.translate(p.x, y);
      c.rotate(p.spin || 0);
      c.fillStyle = p.color;
      c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      c.restore();
      c.globalAlpha = 1;
    }
  }
}
// Smoke columns drawn larger in world space for scale.
// Foam patches spreading and fading where the hulls passed.
function foamLayer(c, g) {
  for (const p of g.particles) {
    if (p.kind !== "foam") continue;
    const y = sy(g, p.z);
    if (y < -40 || y > H + 40) continue;
    const u = clamp(p.life / p.max, 0, 1),
      s = p.size * (1 + (1 - u) * 1.4);
    oval(c, p.x, y, s, s * 0.6, `rgba(236,250,246,${0.42 * u})`);
    if (u > 0.4) oval(c, p.x - s * 0.2, y - s * 0.1, s * 0.45, s * 0.25, `rgba(255,255,255,${0.35 * u})`);
  }
}
function smokeLayer(c, g) {
  for (const p of g.particles) {
    if (p.kind !== "smoke") continue;
    const y = sy(g, p.z);
    if (y < -80 || y > H + 80) continue;
    const u = clamp(p.life / (p.max || 1), 0, 1),
      s = p.size * 1.6;
    const sp = sprite("puff", 64, 64, puff);
    c.globalAlpha = u * 0.85;
    if (sp) c.drawImage(sp, p.x - s, y - s, s * 2, s * 2);
    else oval(c, p.x, y, s * 0.6, s * 0.6, "rgba(90,94,98,.4)");
    c.globalAlpha = 1;
  }
}
function shots(c, g) {
  for (const s of g.shots) {
    const y = sy(g, s.z);
    if (y < -40 || y > H + 40) continue;
    if (s.kind === "missile") {
      const a = Math.atan2(s.vx, s.vz - g.player.speed);
      c.save();
      c.translate(s.x, y);
      c.rotate(a);
      stamp(c, "fire", 64, 64, 0, 24, fireball, 0, 0.9);
      round(c, -3.5, -14, 7, 26, 3, "#e8efe0");
      poly(c, [[0, -20], [-3.5, -12], [3.5, -12]], "#d1483a");
      poly(c, [[-3.5, 8], [-8, 14], [-3.5, 12]], "#9aa59a");
      poly(c, [[3.5, 8], [8, 14], [3.5, 12]], "#9aa59a");
      c.restore();
    } else if (s.kind === "torpedo") {
      oval(c, s.x, y, 4, 12, "#2a3a48");
      line(c, s.x, y + 12, s.x, y + 40, "rgba(240,252,248,.5)", 3);
    } else {
      const dx = s.vx * 0.022,
        dy = (s.vz - (s.enemy ? 0 : g.player.speed)) * 0.022;
      line(c, s.x, y, s.x - dx, y + dy, s.enemy ? "rgba(255,120,80,.35)" : "rgba(255,230,150,.35)", 7, "round");
      line(c, s.x, y, s.x - dx * 0.8, y + dy * 0.8, s.enemy ? "#ffb08a" : "#fff7d6", 2.4, "round");
    }
  }
}
function bombs(c, g) {
  for (const b of g.bombs) {
    const y = sy(g, b.z),
      u = clamp(b.age / b.fall, 0, 1);
    // target reticle on the road
    c.strokeStyle = `rgba(255,90,60,${0.25 + u * 0.5})`;
    c.lineWidth = 2;
    c.setLineDash([6, 6]);
    c.beginPath();
    c.ellipse(b.x, y, 78 * (1.3 - u * 0.3), 60 * (1.3 - u * 0.3), 0, 0, TAU);
    c.stroke();
    c.setLineDash([]);
    oval(c, b.x + 12 * (1 - u), y + 8, 9 + u * 8, 7 + u * 5, "rgba(10,20,25,.4)");
    c.save();
    c.translate(b.x, y - 70 * (1 - u));
    c.rotate(b.age * 6);
    round(c, -5, -10, 10, 20, 4, "#36423f");
    poly(c, [[-5, -7], [-10, -13], [10, -13], [5, -7]], "#8a9a8c");
    c.restore();
  }
}
function popups(c, g) {
  for (const p of g.popups) {
    const y = sy(g, p.z) - 30,
      u = clamp(p.life / 1.3, 0, 1);
    c.globalAlpha = clamp(u * 2, 0, 1);
    text(c, p.text, p.x + 1.5, y + 1.5, 17, "rgba(0,0,0,.6)", "center", 800, DISPLAY);
    text(c, p.text, p.x, y, 17, p.color, "center", 800, DISPLAY);
    c.globalAlpha = 1;
  }
}

// ----------------------------------------------------------------- lighting
let lightCv = null,
  lightCx = null,
  lightTried = false;
function edgeFade(s) {
  return smooth(clamp(s.local / 1500, 0, 1)) * smooth(clamp((SECTOR - s.local) / 1500, 0, 1));
}
function nightAmount(z) {
  const s = sectorAt(z);
  return weatherAt(z).includes("night") ? edgeFade(s) : 0;
}
function lighting(c, g) {
  const night = nightAmount(g.distance + 200);
  let tunnelVisible = false;
  for (let y = 0; y <= H; y += 40) if (road(g.distance + PY - y).tunnel > 0.5) tunnelVisible = true;
  if (night <= 0.01 && !tunnelVisible) return;
  if (!lightTried) {
    lightTried = true;
    lightCv = canvasOf(W / 2, H / 2);
    lightCx = lightCv?.getContext?.("2d") ?? null;
    if (lightCx && typeof lightCx.drawImage !== "function") lightCx = null;
  }
  const p = g.player;
  if (!lightCx) {
    c.fillStyle = `rgba(6,10,26,${0.45 * Math.max(night, tunnelVisible ? 0.6 : 0)})`;
    c.fillRect(0, 0, W, H);
    return;
  }
  const L = lightCx;
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.globalCompositeOperation = "source-over";
  L.clearRect(0, 0, W / 2, H / 2);
  const q = 0.5;
  L.fillStyle = `rgba(6,10,28,${0.7 * night})`;
  L.fillRect(0, 0, W * q, H * q);
  // tunnel interior is darker still
  for (let y = -10; y <= H + 10; y += 10) {
    const r = road(g.distance + PY - y);
    if (!r.tunnel || !r.walls) continue;
    L.fillStyle = `rgba(4,6,14,${0.72 - 0.2 * night})`;
    L.fillRect((r.x - r.width / 2 - 28) * q, (y - 5) * q, (r.width + 56) * q, 10 * q);
  }
  L.globalCompositeOperation = "destination-out";
  const glow = (x, y, r, a = 1) => {
    x *= q;
    y *= q;
    r *= q;
    L.fillStyle = rad(L, x, y, 0, r, [
      [0, `rgba(0,0,0,${a})`],
      [0.5, `rgba(0,0,0,${a * 0.6})`],
      [1, "rgba(0,0,0,0)"],
    ]);
    L.beginPath();
    L.arc(x, y, r, 0, TAU);
    L.fill();
  };
  const cone = (x, y, len, spread, dir = -1, a = 0.95, rot = 0) => {
    x *= q;
    y *= q;
    len *= q;
    spread *= q;
    const tip = y + dir * len,
      t = (px, py) => [x + (px - x) * Math.cos(rot) - (py - y) * Math.sin(rot), y + (px - x) * Math.sin(rot) + (py - y) * Math.cos(rot)];
    L.fillStyle = lin(L, x, y, x, tip, [
      [0, `rgba(0,0,0,${a})`],
      [0.6, `rgba(0,0,0,${a * 0.55})`],
      [1, "rgba(0,0,0,0)"],
    ]);
    L.beginPath();
    L.moveTo(...t(x - 5, y));
    L.lineTo(...t(x - spread, tip));
    L.quadraticCurveTo(...t(x, tip + dir * 20), ...t(x + spread, tip));
    L.lineTo(...t(x + 5, y));
    L.closePath();
    L.fill();
  };
  if (g.state !== "crashing" && g.state !== "over") {
    cone(p.x, PY - 40, 360, 120, -1, 1, p.a);
    glow(p.x, PY, 80, 0.7);
  }
  for (const v of g.vehicles) {
    const y = sy(g, v.z);
    if (y < -300 || y > H + 300) continue;
    cone(v.x, y + (v.oncoming ? v.length / 2 : -v.length / 2), 180, 60, v.oncoming ? 1 : -1, 0.8);
    glow(v.x, y, 40, 0.5);
  }
  if (g.van) cone(g.van.x, sy(g, g.van.z) - 90, 200, 70, -1, 0.85);
  if (g.boss) {
    const y = sy(g, g.boss.z);
    cone(g.boss.x, y - 100, 260, 90, -1, 0.9);
    glow(g.boss.x, y, 80, 0.5);
  }
  for (const l of lampPositions(g)) glow(l.x + (l.side === 0 ? 0 : -l.side * 34), l.y, 150, 0.95);
  for (let y = -40; y <= H + 40; y += 10) {
    const z = g.distance + PY - y;
    if (Math.floor(z / 150) === Math.floor((z + 10) / 150)) continue;
    const r = road(z);
    if (!r.tunnel || !r.walls) continue;
    glow(r.x - r.width / 4, y, 95, 0.75);
    glow(r.x + r.width / 4, y, 95, 0.75);
  }
  for (const q of g.particles) if (q.kind === "fire") glow(q.x, sy(g, q.z), q.size * 3, 0.8);
  for (const h of g.hazards) if (h.kind === "flame") glow(h.x, sy(g, h.z), 90, 0.8);
  if (g.fireIn > 0.06) glow(p.x, PY - 60, 70, 0.6);
  if (g.helicopter) glow(p.x + Math.sin(g.time * 1.3) * 50, PY - 40 + Math.cos(g.time) * 40, 110, 0.6);
  L.globalCompositeOperation = "source-over";
  c.drawImage(lightCv, 0, 0, W, H);
  // warm sodium tint around the street lamps
  c.globalCompositeOperation = "lighter";
  for (const l of lampPositions(g)) {
    const x = l.x + (l.side === 0 ? 0 : -l.side * 34);
    c.fillStyle = rad(c, x, l.y, 0, 120, [
      [0, `rgba(255,170,80,${0.16 * night})`],
      [1, "rgba(255,170,80,0)"],
    ]);
    c.fillRect(x - 120, l.y - 120, 240, 240);
  }
  c.globalCompositeOperation = "source-over";
}
function atmosphere(c, g) {
  const z = g.distance + 200,
    s = sectorAt(z),
    w = weatherAt(z),
    edge = edgeFade(s);
  if (edge <= 0.01) return;
  const tint = (color) => {
    c.fillStyle = color;
    c.fillRect(0, 0, W, H);
  };
  if (w === "sunset" || w === "dusk") {
    c.globalCompositeOperation = "soft-light";
    c.fillStyle = lin(c, 0, 0, 0, H, [
      [0, `rgba(255,150,70,${(w === "dusk" ? 0.45 : 0.35) * edge})`],
      [1, `rgba(140,80,170,${(w === "dusk" ? 0.35 : 0.18) * edge})`],
    ]);
    c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = "source-over";
    tint(w === "dusk" ? `rgba(60,30,80,${0.12 * edge})` : `rgba(255,160,100,${0.05 * edge})`);
  }
  if (w === "dust") {
    tint(`rgba(210,150,90,${0.22 * edge})`);
    for (let i = 0; i < 60; i++) {
      const x = ((hash(i) * W + g.time * (260 + hash(i + 1) * 200)) % (W + 200)) - 100,
        y = (hash(i + 5) * H + g.distance * 0.6) % H;
      line(c, x, y, x + 40 + hash(i + 2) * 60, y + 6, `rgba(235,190,130,${0.3 * edge})`, 2, "round");
    }
  }
  if (THEMES[s.theme].id === "desert" && w !== "dust" && w !== "night") tint(`rgba(255,190,110,${0.06 * edge})`);
  if (w === "fog") {
    // visibility falls off up the road
    c.fillStyle = lin(c, 0, 0, 0, H, [
      [0, `rgba(215,222,226,${0.82 * edge})`],
      [0.45, `rgba(215,222,226,${0.45 * edge})`],
      [1, `rgba(215,222,226,${0.12 * edge})`],
    ]);
    c.fillRect(0, 0, W, H);
    for (let i = 0; i < 5; i++) {
      const x = ((hash(i) * W - g.time * 20) % (W + 600)) + W * 0.1 - 300,
        y = (hash(i + 3) * H + g.distance * 0.5) % (H + 300) - 150;
      c.save();
      c.translate(x, y);
      c.scale(1, 0.3);
      c.fillStyle = rad(c, 0, 0, 0, 320, [`rgba(232,238,240,${0.22 * edge})`, "rgba(232,238,240,0)"]);
      c.fillRect(-320, -320, 640, 640);
      c.restore();
    }
  }
  if (w.includes("rain")) {
    tint(`rgba(40,55,70,${0.18 * edge})`);
    // wet-road sheen and splashes
    for (let i = 0; i < 26; i++) {
      const x = 250 + hash(i) * 700,
        y = (hash(i + 4) * H + g.distance) % H,
        k = (g.time * 3 + hash(i + 9)) % 1;
      c.strokeStyle = `rgba(200,220,235,${0.35 * (1 - k) * edge})`;
      c.lineWidth = 1;
      c.beginPath();
      c.ellipse(x, y, 3 + k * 10, 1.5 + k * 4, 0, 0, TAU);
      c.stroke();
    }
    c.lineCap = "round";
    for (let i = 0; i < 170; i++) {
      const depth = 0.5 + hash(i + 3) * 0.8,
        x = (hash(i) * (W + 100) - g.time * 140 * depth + 4000) % (W + 100) - 50,
        y = (hash(i + 9) * H + g.time * 1300 * depth) % H;
      line(c, x, y, x - 6 * depth, y + 26 * depth, `rgba(200,215,230,${0.42 * edge})`, 1.2);
    }
    c.lineCap = "butt";
    if (hash(Math.floor(g.time * 0.7)) > 0.93 && (g.time * 0.7) % 1 < 0.08) tint(`rgba(230,240,255,${0.35 * edge})`);
  }
  if (w.startsWith("snow")) {
    tint(`rgba(190,215,240,${0.08 * edge})`);
    for (let i = 0; i < 150; i++) {
      const depth = 0.4 + hash(i + 3) * 0.9,
        x = (((hash(i) * W + Math.sin(g.time * 0.8 + i) * 24 + g.time * 30 * (hash(i + 5) - 0.4)) % W) + W) % W,
        y = (hash(i + 9) * H + g.time * 50 * depth + g.distance * 0.5 * depth) % H;
      oval(c, x, y, 1.2 * depth + 0.4, 1.2 * depth + 0.4, `rgba(255,255,255,${0.85 * edge})`);
    }
  }
}
function speedLines(c, g) {
  const p = g.player,
    k = clamp((p.speed - 420) / 85, 0, 1);
  if (k <= 0 || g.state !== "playing") return;
  for (let i = 0; i < 18; i++) {
    const side = i % 2 ? 1 : -1,
      x = side > 0 ? W - 20 - hash(i) * 200 : 20 + hash(i) * 200,
      y = (hash(i + 7) * H + g.time * (1400 + hash(i) * 600)) % (H + 200) - 100;
    line(c, x, y, x, y + 60 + hash(i + 2) * 80, `rgba(255,255,255,${0.12 * k})`, 2);
  }
}
function vignette(c, g) {
  c.fillStyle = rad(c, W / 2, H * 0.55, H * 0.45, H * 0.95, ["rgba(0,0,0,0)", "rgba(0,0,0,.38)"]);
  c.fillRect(0, 0, W, H);
  const p = g.player;
  if (p.hitFlash > 0) {
    c.fillStyle = rad(c, W / 2, H / 2, H * 0.35, H * 0.85, ["rgba(255,40,30,0)", `rgba(255,40,30,${p.hitFlash * 1.2})`]);
    c.fillRect(0, 0, W, H);
  }
  if (g.flash > 0) {
    c.fillStyle = `rgba(255,236,200,${Math.min(0.5, g.flash)})`;
    c.fillRect(0, 0, W, H);
  }
}
// Hostiles coming up from behind: chevrons at the bottom of the play area.
function radar(c, g) {
  for (const v of g.vehicles) {
    if (!v.enemy || v.dead) continue;
    const d = g.distance - v.z;
    if (d < 120 || d > 420) continue;
    const a = 1 - (d - 120) / 300,
      y = H - 96 + Math.sin(g.time * 10) * 2;
    c.globalAlpha = 0.4 + a * 0.6;
    poly(c, [[v.x - 14, y], [v.x, y - 12], [v.x + 14, y], [v.x + 8, y], [v.x, y - 6], [v.x - 8, y]], "#ff6a4a");
    c.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------------- HUD
function hudIcon(c, kind, x, y) {
  if (kind === "oil") {
    c.fillStyle = "#9fb4c8";
    c.beginPath();
    c.moveTo(x, y - 9);
    c.quadraticCurveTo(x + 8, y + 1, x, y + 7);
    c.quadraticCurveTo(x - 8, y + 1, x, y - 9);
    c.fill();
  } else if (kind === "flame") {
    oval(c, x, y, 6, 9, "#f5a448");
    oval(c, x, y + 2, 3, 5, "#fff1a9");
  } else if (kind === "smoke") {
    oval(c, x - 4, y + 2, 6, 5, "#b7c2c6");
    oval(c, x + 4, y + 1, 6, 6, "#cfd8db");
    oval(c, x, y - 4, 6, 5, "#e4eaec");
  } else if (kind === "missile") {
    c.save();
    c.translate(x, y);
    c.rotate(Math.PI / 4);
    round(c, -2.5, -9, 5, 16, 2, "#e8efe0");
    poly(c, [[0, -12], [-2.5, -8], [2.5, -8]], "#e0574a");
    c.restore();
  }
}
function hud(c, g, best) {
  const p = g.player,
    s = sectorAt(g.distance),
    theme = THEMES[s.theme];
  // top & bottom scrims
  c.fillStyle = lin(c, 0, 0, 0, 104, ["rgba(5,10,16,.88)", "rgba(5,10,16,.55)", "rgba(5,10,16,0)"]);
  c.fillRect(0, 0, W, 104);
  c.fillStyle = lin(c, 0, H - 96, 0, H, ["rgba(5,10,16,0)", "rgba(5,10,16,.6)", "rgba(5,10,16,.9)"]);
  c.fillRect(0, H - 96, W, 96);

  // mission / sector + progress strip
  text(c, `MISSION ${s.mission}`, 26, 26, 10, "#8fa7b3", "left", 700, undefined, 2.5);
  text(c, g.route === "water" ? "WATERWAY" : theme.name, 26, 50, 21, "#f2f1e6", "left", 700, DISPLAY, 1);
  const px = 26,
    pw = 300,
    seg = pw / SECTORS;
  for (let i = 0; i < SECTORS; i++) {
    const col = PAL[THEMES[sectorAt((s.mission - 1) * SECTOR * SECTORS + i * SECTOR + 1).theme].id].accent,
      fill = i < s.index ? 1 : i === s.index ? s.local / SECTOR : 0;
    round(c, px + i * seg + 1, 62, seg - 3, 6, 3, "rgba(255,255,255,.1)");
    if (fill > 0) round(c, px + i * seg + 1, 62, (seg - 3) * fill, 6, 3, col);
  }
  const bx = px + (SECTORS - 1) * seg + (seg * BOSS_AT) / SECTOR;
  c.save();
  c.translate(bx, 65);
  c.rotate(Math.PI / 4);
  round(c, -4.5, -4.5, 9, 9, 1, g.bossDone >= s.mission ? "#5b6a70" : "#ff5a48", "#0b1218", 1.5);
  c.restore();
  const mx = px + s.index * seg + (seg - 3) * (s.local / SECTOR);
  poly(c, [[mx, 72], [mx - 5, 80], [mx + 5, 80]], "#ffffff");
  text(c, `${(g.distance / 1000).toFixed(1)} KM`, px + pw + 12, 69, 10, "#8fa7b3", "left", 700, undefined, 1);

  // score
  text(c, String(g.score).padStart(7, "0"), W / 2, 46, 36, g.scoreLock > 0 ? "#e8a37a" : "#f6f3e4", "center", 700, DISPLAY, 2);
  text(c, g.scoreLock > 0 ? `SCORING PAUSED ${Math.ceil(g.scoreLock)}s` : `BEST ${Math.max(best, g.score).toLocaleString()}`, W / 2, 68, 10, g.scoreLock > 0 ? "#ff9a7a" : "#8fa7b3", "center", 700, undefined, 2);
  if (g.combo > 1) {
    const cx = W / 2 + 128,
      pulse = 1 + Math.max(0, g.comboTime - 2.7) * 0.8;
    c.save();
    c.translate(cx, 34);
    c.scale(pulse, pulse);
    round(c, -30, -15, 60, 30, 15, "#ff9a4a");
    text(c, `×${Math.min(4, g.combo)}`, 0, 7, 19, "#1a1208", "center", 800, DISPLAY);
    c.restore();
    round(c, cx - 28, 54, 56 * (g.comboTime / 3), 3, 1.5, "#ff9a4a");
  }

  // weapons
  const weapons = [
    [g.route === "water" ? "flame" : "oil", p.oil, "Z"],
    ["smoke", p.smoke, "X"],
    ["missile", p.missiles, "C"],
  ];
  weapons.forEach(([kind, n, key], i) => {
    const x = W - 300 + i * 92;
    round(c, x, 16, 82, 40, 8, "rgba(255,255,255,.06)", "rgba(255,255,255,.1)");
    hudIcon(c, kind, x + 18, 36);
    text(c, String(n).padStart(2, "0"), x + 36, 44, 20, n > 0 ? "#f2f1e6" : "#e8826a", "left", 700, DISPLAY);
    text(c, key, x + 72, 30, 9, "#8fa7b3", "right", 700);
  });
  text(c, "GUNS", W - 300, 75, 9, "#8fa7b3", "left", 700, undefined, 2);
  for (let i = 0; i < 3; i++) round(c, W - 262 + i * 18, 68, 14, 7, 2, i < p.gun ? "#ffd27a" : "rgba(255,255,255,.14)");
  text(c, g.player.gun >= 3 ? "SPREAD" : g.player.gun === 2 ? "RAPID" : "TWIN", W - 200, 75, 9, "#c9b78a", "left", 700, undefined, 1.5);

  // bottom: speed, armor, reserves, truck
  const kmh = Math.round(p.speed * 0.4);
  text(c, String(kmh), 26, H - 22, 34, "#f6f3e4", "left", 700, DISPLAY);
  text(c, "KM/H", 92, H - 24, 10, "#8fa7b3", "left", 700, undefined, 2);
  round(c, 26, H - 14, 110, 4, 2, "rgba(255,255,255,.1)");
  round(c, 26, H - 14, 110 * clamp((p.speed - 150) / 355, 0, 1), 4, 2, p.speed > 470 ? "#ffd27a" : "#9fd0e0");
  text(c, "ARMOR", 170, H - 46, 9, "#8fa7b3", "left", 700, undefined, 2);
  const segs = 12;
  for (let i = 0; i < segs; i++) {
    const on = p.health > (i / segs) * 100 + 0.01;
    round(c, 170 + i * 19, H - 36, 16, 14, 3, on ? (p.health < 35 ? "#ff7a5a" : p.health < 65 ? "#f0c060" : "#9ee08a") : "rgba(255,255,255,.08)");
  }
  if (g.grace > 0) text(c, `FREE REPLACEMENTS · ${Math.ceil(g.grace)}s`, 170, H - 8, 9, "#e3d2a4", "left", 700, undefined, 1.5);
  else {
    text(c, "RESERVES", 170, H - 8, 9, "#8fa7b3", "left", 700, undefined, 2);
    for (let i = 0; i < Math.min(g.lives, 8); i++) {
      round(c, 246 + i * 16, H - 17, 10, 12, 3, "#e9ebe0");
      round(c, 248 + i * 16, H - 14, 6, 3, 1, "#1f6c8c");
    }
  }
  const status =
    g.route === "water"
      ? `DOCK IN ${Math.max(0, (g.waterUntil - g.distance) / 1000).toFixed(1)} KM`
      : g.boss
        ? "TRUCK UNAVAILABLE · RIG ENGAGED"
        : g.van
          ? g.van.status === "approach"
            ? `TRUCK WAITING · BOARD IN ${Math.max(0, Math.ceil(VAN_WINDOW - (g.van.wait ?? g.van.age)))}s`
            : "WEAPONS TRUCK LEAVING"
          : g.callIn > 0
            ? `TRUCK READY IN ${Math.ceil(g.callIn)}s`
            : "V · CALL WEAPONS TRUCK";
  const ready = !g.van && g.callIn <= 0 && g.route !== "water" && !g.boss;
  c.font = '700 11px "DM Sans",sans-serif';
  const sw = Math.max(200, status.length * 8 + 30);
  round(c, W - 26 - sw, H - 48, sw, 32, 16, ready ? "rgba(255,210,122,.16)" : "rgba(255,255,255,.06)", ready ? "#ffd27a88" : "rgba(255,255,255,.12)");
  text(c, status, W - 26 - sw / 2, H - 28, 11, ready ? "#ffd27a" : "#c2d5d0", "center", 700, undefined, 1.2);

  // boss bar
  if (g.boss) {
    const b = g.boss,
      w = 440,
      x = (W - w) / 2;
    text(c, b.escaping ? "COMMAND RIG · ESCAPING" : "COMMAND RIG", W / 2, 98, 10, "#ff9a8a", "center", 700, undefined, 3);
    round(c, x, 104, w, 10, 5, "rgba(0,0,0,.55)", "rgba(255,120,100,.5)");
    round(c, x + 2, 106, (w - 4) * clamp(b.hp / b.maxHp, 0, 1), 6, 3, lin(c, x, 0, x + w, 0, ["#ff5a48", "#ffb35a"]));
  }
  // notice
  if (g.noticeTime > 0) {
    const y = g.boss ? 136 : 112;
    c.font = '700 12px "DM Sans",sans-serif';
    const w = Math.min(820, g.notice.length * 8.4 + 48);
    c.globalAlpha = clamp(g.noticeTime * 3, 0, 1);
    round(c, (W - w) / 2, y, w, 34, 17, "rgba(10,20,28,.82)", "rgba(255,210,150,.35)");
    text(c, g.notice, W / 2, y + 22, 12, "#f3dfb4", "center", 700, undefined, 1);
    c.globalAlpha = 1;
  }
  // sector banner
  if (g.banner && g.banner.time > 0 && !g.result) {
    const t = g.banner.time,
      a = clamp(Math.min((3.8 - t) * 3, t * 1.4), 0, 1),
      col = PAL[THEMES[s.theme].id].accent;
    c.globalAlpha = a;
    c.fillStyle = lin(c, 0, 0, W, 0, ["rgba(5,10,16,0)", "rgba(5,10,16,.6)", "rgba(5,10,16,.6)", "rgba(5,10,16,0)"]);
    c.fillRect(0, 232, W, 104);
    line(c, W / 2 - 220, 246, W / 2 + 220, 246, col, 1.5);
    line(c, W / 2 - 220, 322, W / 2 + 220, 322, col, 1.5);
    text(c, g.banner.sub, W / 2, 270, 12, col, "center", 700, undefined, 4);
    text(c, g.banner.title, W / 2, 310, 40, "#f8f6ea", "center", 700, DISPLAY, 6);
    c.globalAlpha = 1;
  }
  if (g.result) {
    const r = g.result,
      a = clamp(Math.min((6 - r.time) * 3, r.time * 1.5), 0, 1);
    c.globalAlpha = a;
    round(c, W / 2 - 240, 200, 480, 230, 14, "rgba(8,16,24,.92)", "#ffd27a77", 1.5);
    text(c, `MISSION ${r.mission} COMPLETE`, W / 2, 246, 13, "#ffd27a", "center", 700, undefined, 4);
    text(c, "Command rig destroyed", W / 2, 284, 28, "#f6f3e4", "center", 700, DISPLAY);
    const rows = [
      ["Hostiles stopped", String(r.kills)],
      ["Civilian incidents", String(r.civilians)],
      ["Mission bonus", `+${(r.bonus - (r.clean ? 2000 : 0)).toLocaleString()}`],
      ["Clean-road bonus", r.clean ? "+2,000" : "—"],
    ];
    rows.forEach(([k, v], i) => {
      text(c, k, W / 2 - 190, 322 + i * 24, 13, "#a9bcc4", "left", 600);
      text(c, v, W / 2 + 190, 322 + i * 24, 14, "#f6f3e4", "right", 700, DISPLAY);
    });
    c.globalAlpha = 1;
  }
}

// ------------------------------------------------------------------- render
export function render(c, g, best = 0, { showHud = true } = {}) {
  c.save();
  c.clearRect(0, 0, W, H);
  c.save();
  if (g.shake > 0)
    c.translate(Math.sin(g.time * 79) * g.shake * 5, Math.cos(g.time * 91) * g.shake * 5);
  const water = g.route === "water",
    band = waterBand(g);
  ground(c, g);
  ocean(c, g);
  bridgeWater(c, g);
  cityBlocks(c, g);
  scenery(c, g);
  const landVisible = !band || band.y0 > -40 || band.y1 < H + 40;
  if (landVisible) {
    c.save();
    if (band) {
      c.beginPath();
      c.rect(-50, -100, W + 100, band.y0 + 100);
      c.rect(-50, band.y1, W + 100, H + 100 - band.y1);
      c.clip();
    }
    if (g.route === "road") gate(c, g, g.gateZ);
    if (g.waterFrom != null) gate(c, g, g.waterFrom);
    narrowing(c, g);
    roadSurface(c, g);
    roadworks(c, g);
    median(c, g);
    iceSheen(c, g);
    markings(c, g);
    bridge(c, g);
    tunnel(c, g);
    signs(c, g);
    lamps(c, g);
    c.restore();
  }
  if (band) {
    c.save();
    c.beginPath();
    c.rect(-50, band.y0, W + 100, band.y1 - band.y0);
    c.clip();
    waterRoute(c, g);
    c.restore();
    quays(c, g);
  }
  decals(c, g);
  foamLayer(c, g);
  skids(c, g);
  hazards(c, g);
  for (const v of [...g.vehicles].sort((a, b) => b.z - a.z)) {
    if (v.dead) continue;
    const y = sy(g, v.z);
    if (y < -200 || y > H + 200) continue;
    if (water) boat(c, v.x, y, g, true, v.kind, v.a);
    else
      car(c, v.x, y, {
        ...v,
        time: g.time,
        health: v.hp < 2 && v.kind !== "rider" ? 35 : 100,
      });
  }
  if (g.van) truckBase(c, g.van, g);
  if (g.boss) bossRig(c, g.boss, g);
  shots(c, g);
  const p = g.player;
  if (g.state === "crashing" && g.crashTime > 0.15) {
    // The wreck slides and spins before (or after) it goes up.
    c.globalAlpha = clamp(g.crashTime / 0.5, 0, 1);
    if (water) boat(c, p.x, PY, g, false, "interceptor", p.a, 0.3);
    else car(c, p.x, PY, { a: p.a, time: g.time, health: 10 });
    if (g.crashBoom) {
      c.save();
      c.translate(p.x, PY);
      c.rotate(p.a);
      c.globalAlpha *= 0.65;
      round(c, -21, -42, 42, 84, 10, "#1b1714");
      c.restore();
    }
    c.globalAlpha = 1;
  }
  if (g.state !== "crashing" && g.state !== "over") {
    const y = PY;
    const blink = p.invulnerable > 0 && Math.sin(g.time * 20) < 0;
    if (blink) c.globalAlpha = 0.5;
    const drawCar = () =>
        car(c, p.x, y, {
          a: p.a + (p.slide ? Math.sin(g.time * 9) * 0.04 * p.slide : 0),
          time: g.time,
          health: p.health,
          braking: p.braking,
        }),
      drawBoat = () => boat(c, p.x, y, g, false, "interceptor", p.a, p.speed / 340);
    if (g.state === "transforming") {
      // Wheels fold up as the hull settles (or the reverse at the slipway).
      const t = smooth(clamp(g.transform.age / 1.25, 0, 1)),
        toBoat = g.transform.water,
        base = c.globalAlpha;
      c.globalAlpha = base * (toBoat ? 1 - t : t);
      drawCar();
      c.globalAlpha = base * (toBoat ? t : 1 - t);
      drawBoat();
      c.globalAlpha = base;
      for (let i = 0; i < 6; i++) {
        const k = (g.time * 2.5 + i / 6) % 1;
        stamp(c, "puff", 64, 64, p.x + (i - 2.5) * 12, y + 30 + k * 40, puff, 0, 0.35 * (1 - k) * Math.sin(t * Math.PI));
      }
    } else {
      if (water) drawBoat();
      else drawCar();
    }
    if (p.blowout > 0 && !water) {
      // smoke and a flapping shred off the slashed tire
      const wx = p.x + p.blowSide * 22,
        wy = y + 26;
      for (let i = 0; i < 4; i++) {
        const k = (g.time * 3 + i / 4) % 1;
        stamp(c, "puff", 64, 64, wx + p.blowSide * k * 10, wy + k * 60, puff, 0, 0.55 * (1 - k));
      }
      line(c, wx, wy, wx + p.blowSide * (8 + Math.sin(g.time * 40) * 5), wy + 10, "#111619", 3, "round");
    }
    c.globalAlpha = 1;
    if (g.fireIn > 0.06 && g.state === "playing") {
      const guns = p.gun >= 3 ? [-20, -12, 12, 20] : [-12, 12];
      c.globalCompositeOperation = "lighter";
      for (const dx of guns) {
        stamp(c, "fire", 64, 64, p.x + dx, PY - 56, fireball, 0, 0.5);
        poly(c, [[p.x + dx - 3.5, PY - 48], [p.x + dx, PY - 70], [p.x + dx + 3.5, PY - 48]], "#fff3c0");
      }
      c.globalCompositeOperation = "source-over";
    }
  }
  if (g.van) truck(c, g.van, g, g.van.status === "approach" || g.state === "servicing");
  smokeScreen(c, g);
  particles(c, g);
  smokeLayer(c, g);
  bombs(c, g);
  if (g.helicopter && !g.helicopter.dead) helicopter(c, g.helicopter, g);
  lighting(c, g);
  atmosphere(c, g);
  popups(c, g);
  speedLines(c, g);
  if (showHud) radar(c, g);

  c.restore();
  vignette(c, g);
  if (showHud) hud(c, g, best);
  c.restore();
}
