import { view } from "../immersive-view.mjs?v=1";
import { W, H, SEA_Y, POSTS, shieldActive, canFire } from "./model.mjs";
const C = {
  gold: "#e9c994",
  ivory: "#eff4df",
  cyan: "#8ef0db",
  sea: "#17444d",
  pink: "#f3a2c2",
};
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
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
function text(c, s, x, y, size = 14, color = C.ivory, align = "left") {
  c.font = `${size >= 18 ? "600" : "500"} ${size}px sans-serif`;
  c.textAlign = align;
  c.fillStyle = color;
  c.fillText(s, x, y);
  c.textAlign = "left";
}
function noise(n) {
  let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}
export function vessel(c, e, t) {
  c.save();
  c.translate(e.x, e.y);
  c.scale(e.dir, 1);
  c.translate(0, Math.sin(t * 3 + e.id) * 1.2);
  const bandit = e.kind === "bandit";
  if (bandit) {
    const metal = c.createLinearGradient(0, -12, 0, 12);
    metal.addColorStop(0, "#ffe1ab");
    metal.addColorStop(0.45, "#d1728c");
    metal.addColorStop(1, "#7b456e");
    path(
      c,
      [
        [-28, -4],
        [-12, -11],
        [7, -8],
        [30, -1],
        [12, 7],
        [-19, 7],
      ],
      metal,
      "#e8b0a1",
      1,
    );
    path(
      c,
      [
        [-15, -6],
        [-22, -18],
        [-7, -11],
        [4, -6],
      ],
      "#eb8e95",
    );
    ellipse(c, 4, -4, 9, 3, "#8be4e1");
    ellipse(c, -25, 3, 7 + Math.sin(t * 32) * 2, 3, "#ffd5a0");
    path(
      c,
      [
        [0, 4],
        [25, 0],
      ],
      null,
      "#fff0c4",
      1.5,
    );
  } else if (e.kind === "carrier") {
    const metal = c.createLinearGradient(0, -17, 0, 18);
    metal.addColorStop(0, "#e1d7b7");
    metal.addColorStop(0.5, "#8e91a3");
    metal.addColorStop(1, "#384d72");
    for (const x of [-27, 27]) {
      ellipse(c, x, 0, 22, 13, metal);
      ellipse(c, x, -3, 13, 5, "#6dbbce");
      path(
        c,
        [
          [x - 17, 4],
          [x + 16, 4],
        ],
        null,
        "#e7b4d2",
        2,
      );
    }
    path(
      c,
      [
        [-30, -4],
        [31, -4],
        [44, 2],
        [26, 7],
        [-25, 7],
        [-42, 2],
      ],
      metal,
    );
    ellipse(c, 4, -8, 14, 7, "#5b758c");
    path(
      c,
      [
        [-9, -7],
        [16, -7],
      ],
      null,
      "#c8f0e7",
      2,
    );
  } else {
    const metal = c.createLinearGradient(0, -18, 0, 16);
    metal.addColorStop(0, "#f2c8b3");
    metal.addColorStop(0.5, e.kind === "skimmer" ? "#c88ca7" : "#869fb7");
    metal.addColorStop(1, "#3e536e");
    path(
      c,
      [
        [-49, 4],
        [-33, -8],
        [-5, -8],
        [7, -17],
        [27, -13],
        [36, -4],
        [52, 0],
        [32, 12],
        [-36, 12],
      ],
      metal,
      "#bfc6d2",
      1,
    );
    path(
      c,
      [
        [-38, 2],
        [44, 2],
      ],
      null,
      "#f2d4b3",
      2.5,
    );
    path(
      c,
      [
        [-6, -8],
        [17, -8],
      ],
      null,
      "#8ae2e0",
      4,
    );
    for (const x of [-24, 0, 24]) {
      ellipse(c, x, 11, 5, 3, "#293c58");
      ellipse(c, x, 13, 3, 2 + Math.sin(t * 20 + x) * 0.8, "#8ee5e0");
    }
    path(
      c,
      [
        [-42, -1],
        [-56, -4],
      ],
      null,
      "#d394bd",
      3,
    );
  }
  if (e.state === "charging") {
    const pulse = 0.6 + Math.sin(t * 28) * 0.25;
    c.globalAlpha = pulse;
    c.shadowBlur = 16;
    c.shadowColor = "#f3a2c2";
    ellipse(c, 0, 14, bandit ? 5 : 8, 4, "#ffe8f0");
    c.shadowBlur = 0;
    path(
      c,
      [
        [-4, 18],
        [-20, 70],
        [20, 70],
        [4, 18],
      ],
      "#ef9bc716",
    );
  }
  c.restore();
}
function windows(c, x, y, count, step = 15) {
  for (let i = 0; i < count; i++) {
    c.fillStyle = i % 3 ? "#9febdb" : "#f5daa0";
    c.fillRect(x + i * step, y, 5, 9);
  }
}
function generator(c, b, t) {
  const x = b.x,
    y = b.y;
  c.fillStyle = "#496f71";
  c.fillRect(x - 12, y - 26, 24, 26);
  path(
    c,
    [
      [x - 18, y - 26],
      [x + 18, y - 26],
    ],
    null,
    C.gold,
    3,
  );
  ellipse(c, x, y - b.h * 0.68, b.w * 0.55, 8, "#244b59");
  c.save();
  c.translate(x, y - b.h * 0.68);
  c.rotate(t * 1.8);
  c.strokeStyle = "#a2efce";
  c.lineWidth = 2;
  c.beginPath();
  c.ellipse(0, 0, b.w * 0.48, 10, 0, 0, Math.PI * 2);
  c.stroke();
  path(
    c,
    [
      [-b.w * 0.45, 0],
      [b.w * 0.45, 0],
    ],
    null,
    C.gold,
    2,
  );
  c.restore();
  ellipse(c, x, y - b.h * 0.68, 5, 5, "#e9f5bf");
  windows(c, x - 7, y - 20, 2, 9);
}
function building(c, b, g) {
  const x = b.x,
    y = b.y,
    w = b.w,
    h = b.h;
  if (!b.alive) {
    c.save();
    c.globalAlpha = 0.75;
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
      "#3e646a",
      "#78908488",
      1,
    );
    for (let i = 0; i < 4; i++) {
      let dx = (i - 1.5) * w * 0.18;
      path(
        c,
        [
          [x + dx, y - 4],
          [x + dx + 7, y - 8],
        ],
        null,
        "#c2a27a66",
        2,
      );
    }
    c.restore();
    return;
  }
  c.save();
  if (b.rebuild > 0) {
    const progress = 1 - b.rebuild;
    c.beginPath();
    c.rect(x - w * 0.65, y - h * progress - 5, w * 1.3, h * progress + 8);
    c.clip();
    c.globalAlpha = 0.4 + progress * 0.6;
  }
  const metal = c.createLinearGradient(0, y - h, 0, y);
  metal.addColorStop(0, "#c2cfae");
  metal.addColorStop(0.35, "#769f97");
  metal.addColorStop(1, "#345e68");
  if (b.kind === "command") {
    path(
      c,
      [
        [x - 55, y],
        [x - 46, y - 20],
        [x - 34, y - 20],
        [x - 34, y - 57],
        [x - 20, y - 57],
        [x - 20, y - 70],
        [x + 20, y - 70],
        [x + 20, y - 57],
        [x + 35, y - 57],
        [x + 35, y - 20],
        [x + 47, y - 20],
        [x + 55, y],
      ],
      metal,
      "#d4d9b3",
      1,
    );
    path(
      c,
      [
        [x - 40, y - 22],
        [x + 40, y - 22],
      ],
      null,
      C.gold,
      3,
    );
    for (const dx of [-22, 0, 22]) {
      ellipse(c, x + dx, y - 46, 5, 10, "#99dccb");
    }
    ellipse(c, x, y - 70, 25, 10, "#3b6977");
    ellipse(c, x, y - 72, 20, 7, "#95e7d7");
    path(
      c,
      [
        [x - 8, y - 82],
        [x - 8, y - 69],
        [x + 8, y - 69],
        [x + 8, y - 82],
      ],
      "#cfd4b0",
    );
  } else if (b.kind === "dome") {
    c.fillStyle = "#548283";
    c.fillRect(x - w * 0.48, y - 13, w * 0.96, 13);
    const glass = c.createLinearGradient(0, y - h, 0, y);
    glass.addColorStop(0, "#b0efda99");
    glass.addColorStop(0.55, "#6bbab055");
    glass.addColorStop(1, "#d2d6a077");
    c.fillStyle = glass;
    c.beginPath();
    c.ellipse(x, y - 13, w * 0.46, h * 0.7, 0, Math.PI, Math.PI * 2);
    c.lineTo(x + w * 0.46, y - 10);
    c.lineTo(x - w * 0.46, y - 10);
    c.closePath();
    c.fill();
    c.strokeStyle = "#e5d3a5";
    c.lineWidth = 2;
    c.stroke();
    for (const f of [-0.5, 0, 0.5]) {
      c.beginPath();
      c.ellipse(
        x,
        y - 13,
        w * (0.15 + Math.abs(f) * 0.3),
        h * 0.7,
        0,
        Math.PI,
        Math.PI * 2,
      );
      c.strokeStyle = "#d5e8ba77";
      c.lineWidth = 1;
      c.stroke();
    }
    windows(c, x - 39, y - 10, 6, 14);
    ellipse(c, x - 16, y - 35, 18, 6, "#e9fae326");
  } else if (b.kind === "bridge") {
    for (const dx of [-60, -20, 20, 60]) {
      path(
        c,
        [
          [x + dx - 8, y],
          [x + dx - 8, y - 26],
          [x + dx - 13, y - 26],
          [x + dx, y - 51],
          [x + dx + 13, y - 26],
          [x + dx + 8, y - 26],
          [x + dx + 8, y],
        ],
        metal,
        "#b9c8a7",
        1,
      );
      ellipse(c, x + dx, y - 37, 4, 4, "#b1f0da");
    }
    path(
      c,
      [
        [x - 81, y - 22],
        [x + 81, y - 22],
      ],
      null,
      "#d6d6ac",
      5,
    );
    path(
      c,
      [
        [x - 81, y - 18],
        [x + 81, y - 18],
      ],
      null,
      "#6cb5b0",
      2,
    );
  } else if (b.kind === "generator") generator(c, b, g.time);
  else {
    c.fillStyle = metal;
    c.fillRect(x - w * 0.5, y - 12, w, 12);
    for (let i = 0; i < 5; i++) {
      const dx = (i - 2) * 20,
        height = i % 2 ? 24 : 34;
      path(
        c,
        [
          [x + dx - 8, y - 12],
          [x + dx - 8, y - height],
          [x + dx + 8, y - height],
          [x + dx + 8, y - 12],
        ],
        metal,
      );
      ellipse(c, x + dx, y - height, 8, 3, "#b4ceac");
      windows(c, x + dx - 2, y - height + 5, 1);
    }
    path(
      c,
      [
        [x - w * 0.5, y - 10],
        [x + w * 0.5, y - 10],
      ],
      null,
      C.gold,
      2,
    );
  }
  if (b.flash > 0) {
    c.globalAlpha = b.flash * 0.55;
    c.fillStyle = "#fff4c9";
    c.fillRect(x - w * 0.5, y - h, w, h);
  }
  c.restore();
  if (b.rebuild > 0) {
    const top = y - h * (1 - b.rebuild);
    path(
      c,
      [
        [x - w * 0.55, top],
        [x + w * 0.55, top],
      ],
      null,
      "#a6fff1",
      2,
    );
  }
}
function post(c, g, name) {
  const p = POSTS[name],
    active = canFire(g, name),
    selected = g.selected === name && g.mode !== "coop";
  if (name === "center") {
    if (!g.city[0].alive) return;
    path(
      c,
      [
        [p.x - 8, p.y + 9],
        [p.x - 6, p.y],
        [p.x + 6, p.y],
        [p.x + 8, p.y + 9],
      ],
      active ? "#f2ddae" : "#66877d",
    );
  } else {
    const side = name === "left" ? 1 : -1;
    path(
      c,
      [
        [p.x - 28, p.y + 45],
        [p.x - 24, p.y + 24],
        [p.x + 24, p.y + 24],
        [p.x + 28, p.y + 45],
      ],
      "#436a70",
      "#9bb7a2",
      1,
    );
    path(
      c,
      [
        [p.x - side * 13, p.y + 28],
        [p.x - side * 20, p.y + 21],
        [p.x - 4, p.y - 3],
        [p.x + 5, p.y + 2],
      ],
      "#c3cda8",
      "#ecdfb6",
      1.5,
    );
    ellipse(c, p.x - side * 14, p.y + 25, 11, 7, "#2d535e");
  }
  if (selected) {
    ellipse(c, p.x, p.y + 16, 11, 3, "#8beedb33");
  }
  if (g.cooldowns[name] > 0.1) {
    c.shadowBlur = 18;
    c.shadowColor = "#c9ffe5";
    ellipse(c, p.x, p.y, 7, 6, "#efffe4");
    c.shadowBlur = 0;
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
function escapeCraft(c, g) {
  const t = g.phaseTime;
  if (t < 1.6) return;
  const p = g.escape,
    s = 0.28;
  c.save();
  c.translate(p.x, p.y);
  c.rotate(-Math.min(0.4, (t - 1.6) * 0.06));
  c.scale(s, s);
  path(
    c,
    [
      [-150, -8],
      [-85, -16],
      [-21, -27],
      [21, -27],
      [85, -16],
      [150, -8],
      [150, 8],
      [85, 16],
      [21, 27],
      [-21, 27],
      [-85, 16],
      [-150, 8],
    ],
    "#e57a84",
  );
  path(
    c,
    [
      [-135, 0],
      [135, 0],
    ],
    null,
    "#fff3d1",
    5,
  );
  c.restore();
  const stretch = Math.max(0, t - 1.6);
  path(
    c,
    [
      [p.x - 3, p.y + 8],
      [p.x - stretch * 8, p.y + 25 + stretch * 15],
    ],
    null,
    "#a7eddb55",
    3,
  );
}
export function render(c, g, { hud = true } = {}) {
  c.save();
  let sky = c.createLinearGradient(0, 0, 0, SEA_Y);
  sky.addColorStop(0, "#050d1d");
  sky.addColorStop(0.65, "#12283b");
  sky.addColorStop(1, "#315259");
  c.fillStyle = sky;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 170; i++) {
    const x = noise(i * 13 + 3) * W,
      y = 82 + noise(i * 17 + 8) * (SEA_Y - 110),
      alpha = 0.18 + noise(i * 19) * 0.6;
    c.globalAlpha = alpha * (0.9 + Math.sin(g.time * 0.6 + i) * 0.1);
    ellipse(
      c,
      x,
      y,
      i % 19 === 0 ? 1.5 : 0.7,
      i % 19 === 0 ? 1.5 : 0.7,
      "#d9e9e7",
    );
  }
  c.globalAlpha = 1;
  const glow = c.createRadialGradient(1010, 150, 20, 1010, 150, 140);
  glow.addColorStop(0, "#a3c7c522");
  glow.addColorStop(1, "#a3c7c500");
  c.fillStyle = glow;
  c.fillRect(850, 0, 350, 320);
  ellipse(c, 1010, 150, 43, 43, "#afc5b9");
  ellipse(c, 1029, 139, 39, 41, "#102237");
  for (let i = 0; i < 5; i++) {
    const y = 480 + i * 14;
    path(
      c,
      [
        [0, y],
        [W, y],
      ],
      null,
      "#84c4bc05",
      1,
    );
  }
  const sea = c.createLinearGradient(0, SEA_Y, 0, H);
  sea.addColorStop(0, "#1b5560");
  sea.addColorStop(1, "#092432");
  c.fillStyle = sea;
  c.fillRect(0, SEA_Y, W, H - SEA_Y);
  c.save();
  c.beginPath();
  c.rect(0, SEA_Y, W, H - SEA_Y);
  c.clip();
  for (let i = 0; i < 9; i++) {
    let x = ((i * 167 + Math.sin(g.time * 0.1) * 20) % 1400) - 100;
    path(
      c,
      [
        [x, SEA_Y],
        [x + 45, SEA_Y],
        [x + 160, H],
        [x + 60, H],
      ],
      "#9ee4d607",
    );
  }
  for (let i = 0; i < 45; i++) {
    const x = noise(i * 31) * W,
      y =
        SEA_Y +
        ((((noise(i * 17) * 240 - g.time * (3 + (i % 4))) % 240) + 240) % 240);
    c.strokeStyle = "#b7f0e929";
    c.lineWidth = 0.8;
    c.beginPath();
    c.arc(x, y, 0.8 + (i % 3) * 0.45, 0, Math.PI * 2);
    c.stroke();
  }
  c.restore();
  const terrace = terraceInView();
  const bed = c.createLinearGradient(0, 560, 0, H);
  bed.addColorStop(0, "#426f63");
  bed.addColorStop(0.5, "#254f4c");
  bed.addColorStop(1, "#123139");
  path(c, terrace, bed, "#76b29b88", 2);
  c.save();
  path(c, terrace, "#ffffff00");
  c.clip();
  const stoneLight = c.createLinearGradient(0, 0, W, 0);
  stoneLight.addColorStop(0, "#a1c0a308");
  stoneLight.addColorStop(0.45, "#163e4b22");
  stoneLight.addColorStop(0.55, "#c4d3aa0c");
  stoneLight.addColorStop(1, "#0a253444");
  c.fillStyle = stoneLight;
  c.fillRect(0, SEA_Y, W, H - SEA_Y);
  for (let i = 0; i < 85; i++) {
    const x = noise(i * 47 + 7) * W,
      y = 580 + noise(i * 59 + 11) * 220;
    path(
      c,
      [
        [x, y],
        [x + 12 + noise(i * 31) * 53, y - 2],
        [x + 35, y + 2],
      ],
      null,
      i % 3 ? "#92b29f15" : "#0a263033",
      1,
    );
  }
  for (let i = 0; i < terrace.length - 3; i++) {
    const a = terrace[i],
      b = terrace[i + 1];
    if (a[1] === b[1] && b[0] > a[0]) {
      path(
        c,
        [
          [a[0] + 2, a[1] + 4],
          [b[0] - 2, b[1] + 4],
        ],
        null,
        "#b0c49d44",
        2,
      );
    }
  }
  c.restore();
  for (let i = 0; i < 36; i++) {
    let x = noise(i * 79) * W,
      y = 765 + noise(i * 41) * 32;
    path(
      c,
      [
        [x, y],
        [x + 25, y - 2],
      ],
      null,
      "#8cb7a522",
      1,
    );
  }
  if (shieldActive(g)) {
    c.save();
    c.beginPath();
    c.moveTo(100, 790);
    c.lineTo(100, 550);
    c.quadraticCurveTo(600, 440, 1100, 550);
    c.lineTo(1100, 790);
    c.closePath();
    const field = c.createLinearGradient(0, 500, 0, 790);
    field.addColorStop(0, "#9af6df09");
    field.addColorStop(1, "#9af6df00");
    c.fillStyle = field;
    c.fill();
    c.strokeStyle = `rgba(143,238,214,${0.13 + Math.sin(g.time * 1.5) * 0.025})`;
    c.lineWidth = 1.1;
    c.stroke();
    c.restore();
  }
  for (const b of g.city) building(c, b, g);
  for (const name of ["left", "center", "right"]) post(c, g, name);
  path(
    c,
    [
      [view.x1 > view.x0 ? Math.min(0, view.x0) : 0, SEA_Y],
      [view.x1 > view.x0 ? Math.max(W, view.x1) : W, SEA_Y],
    ],
    null,
    "#9de4cb66",
    1.5,
  );
  for (let i = 0; i < 22; i++) {
    const x = (i * 71 + g.time * 7) % W;
    path(
      c,
      [
        [x, SEA_Y + 2 + (i % 3) * 3],
        [x + 18, SEA_Y + 2 + (i % 3) * 3],
      ],
      null,
      "#b6e9cb28",
      1,
    );
  }
  for (const e of g.enemies) if (e.alive) vessel(c, e, g.time);
  for (const shot of g.shots) {
    c.shadowColor = "#95f5db";
    c.shadowBlur = 12;
    path(
      c,
      [
        [shot.x, shot.y],
        [shot.x - shot.vx * 0.03, shot.y - shot.vy * 0.03],
      ],
      null,
      "#c5ffe7",
      3,
    );
    c.shadowBlur = 0;
  }
  for (const ray of g.rays) {
    c.globalAlpha = Math.min(1, ray.life / 0.025);
    c.shadowBlur = 16;
    c.shadowColor = C.pink;
    path(
      c,
      [
        [ray.x, ray.y],
        [ray.toX, ray.toY],
      ],
      null,
      "#f1a0c0",
      7,
    );
    path(
      c,
      [
        [ray.x, ray.y],
        [ray.toX, ray.toY],
      ],
      null,
      "#fff1ed",
      2,
    );
    c.shadowBlur = 0;
  }
  c.globalAlpha = 1;
  for (const p of g.particles) {
    c.globalAlpha = Math.min(1, p.life * 1.7);
    ellipse(c, p.x, p.y, p.size, p.size, p.color);
  }
  c.globalAlpha = 1;
  if (g.shockwave > 0) {
    c.globalAlpha = g.shockwave * 0.3;
    ellipse(
      c,
      600,
      SEA_Y,
      Math.max(1, (0.7 - g.shockwave) * W),
      Math.max(1, (0.7 - g.shockwave) * H),
      "#b5f6e00d",
    );
    c.globalAlpha = 1;
  }
  if (["evacuating", "over"].includes(g.phase)) escapeCraft(c, g);
  if (hud) {
    c.fillStyle = "#061323e8";
    c.fillRect(0, 0, W, 78);
    text(c, "ATLANTIS", 25, 33, 22, C.gold);
    text(c, "THE CITY BENEATH THE SEA", 26, 56, 10, "#8faeb2");
    text(
      c,
      `WAVE ${String(g.wave).padStart(2, "0")}`,
      345,
      32,
      20,
      C.cyan,
      "center",
    );
    text(
      c,
      g.mode === "coop"
        ? "LOCAL CO-OP"
        : g.mode === "sentries"
          ? "SIDE BATTERIES"
          : "FULL DEFENSE",
      345,
      55,
      10,
      "#98b9b7",
      "center",
    );
    const alive = g.city.filter((b) => b.alive).length;
    text(c, `CITY ${alive}/7`, 590, 27, 13, C.ivory, "center");
    for (let i = 0; i < 7; i++) {
      c.fillStyle = g.city[i].alive
        ? i === 0
          ? "#e4ce9d"
          : "#9adcc3"
        : "#41535e";
      c.fillRect(544 + i * 14, 39, 9, 13);
    }
    text(
      c,
      shieldActive(g) ? "FIELD ONLINE" : "FIELD DOWN",
      792,
      31,
      13,
      shieldActive(g) ? C.cyan : "#f5ab98",
      "center",
    );
    text(
      c,
      `${g.reserves} REBUILD CREDIT${g.reserves === 1 ? "" : "S"}`,
      792,
      54,
      10,
      "#a4bdb5",
      "center",
    );
    text(c, String(g.score).padStart(6, "0"), 1170, 35, 24, C.ivory, "right");
    text(c, "MISSION POINTS", 1170, 56, 10, "#9db4b2", "right");
    if (g.banditWarning > 0) {
      text(c, "BANDIT APPROACHING", 600, 108, 15, "#ffd49b", "center");
    } else if (g.noticeTime > 0 && g.phase === "playing")
      text(c, g.notice, 600, 105, 14, "#c7ded1", "center");
  }
  if (g.phase === "intermission") {
    c.fillStyle = "#041827b8";
    c.fillRect(0, 78, W, H - 78);
    text(c, `WAVE ${g.wave} REPELLED`, 600, 270, 42, C.ivory, "center");
    text(
      c,
      `+${g.lastBonus.toLocaleString()} CITY SURVIVAL BONUS`,
      600,
      320,
      19,
      C.gold,
      "center",
    );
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
  }
  if (g.phase === "evacuating" && g.phaseTime > 2.3) {
    text(c, "ATLANTIS FALLS.", 600, 180, 26, C.ivory, "center");
    text(c, "Something survives.", 600, 211, 17, C.gold, "center");
  }
  c.restore();
}
