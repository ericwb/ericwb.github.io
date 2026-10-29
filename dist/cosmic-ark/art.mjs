import {
  W,
  H,
  GROUND,
  DEFENSE_CENTER_Y,
  PLANET_ARK_Y,
  SHUTTLE_DOCK_Y,
  ARK_SCALE,
  planetForLevel,
  speciesForPlanet,
  rescueRules,
} from "./model.mjs?v=ocean-and-biome-worlds";
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fill();
}
function line(c, points, color, width = 2) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.stroke();
}
// Broad, red, split-hull silhouette and uninterrupted white core from the reference.
export function ark(c, x, y, t, scale = 1) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  const upper = [
    [-150, -8],
    [-129, -10],
    [-108, -13],
    [-86, -16],
    [-65, -19],
    [-43, -23],
    [-21, -27],
    [21, -27],
    [43, -23],
    [65, -19],
    [86, -16],
    [108, -13],
    [129, -10],
    [150, -8],
    [150, -3],
    [-150, -3],
  ];
  const lower = upper.map(([x, y]) => [x, -y]);
  function hull(points, top) {
    c.beginPath();
    points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
    c.closePath();
    const paint = c.createLinearGradient(0, top ? -27 : 3, 0, top ? -3 : 27);
    paint.addColorStop(0, top ? "#ffa6a5" : "#a32137");
    paint.addColorStop(0.38, top ? "#ec7078" : "#e35c69");
    paint.addColorStop(0.78, top ? "#c53b4e" : "#f88d92");
    paint.addColorStop(1, top ? "#8f1b32" : "#ffaeac");
    c.fillStyle = paint;
    c.fill();
    c.save();
    c.clip();
    for (let i = 0; i < 5; i++) {
      c.fillStyle = i % 2 ? "#ffb5ad16" : "#79152f1a";
      c.fillRect(-150, top ? -25 + i * 4 : 5 + i * 4, 300, 1.2);
    }
    const sheen = c.createLinearGradient(-150, 0, 150, 0);
    sheen.addColorStop(0, "#35001744");
    sheen.addColorStop(0.44, "#ffe5d51f");
    sheen.addColorStop(0.65, "#ffd4c80a");
    sheen.addColorStop(1, "#4a001a44");
    c.fillStyle = sheen;
    c.fillRect(-150, -30, 300, 60);
    c.restore();
  }
  hull(upper, true);
  hull(lower, false);
  // Dark space separates the two hulls; the long luminous core bridges the gap.
  c.fillStyle = "#220715";
  c.fillRect(-150, -3, 300, 6);
  c.fillStyle = "#ff7a85";
  c.fillRect(-150, -8, 300, 2);
  c.fillRect(-150, 6, 300, 2);
  c.shadowColor = "#ffcdc4";
  c.shadowBlur = 7;
  c.fillStyle = `rgba(255,239,217,${0.93 + Math.sin(t * 1.6) * 0.035})`;
  c.fillRect(-129, -1.4, 258, 2.8);
  c.shadowBlur = 0;
  c.fillStyle = "#fff9ed";
  c.fillRect(-129, -0.6, 258, 1.2);
  c.restore();
}
function rockHash(seed) {
  let n = Math.imul(seed ^ 0x45d9f3b, 0x45d9f3b);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
let asteroidAtlas = null;
const asteroidFrames = [
  [24, 81, 610, 524],
  [691, 81, 538, 535],
  [28, 674, 635, 473],
  [741, 667, 489, 539],
];
export async function loadArtAssets(loader) {
  const url = new URL("./assets/asteroids.png", import.meta.url);
  if (loader) asteroidAtlas = await loader(url);
  else if (typeof Image !== "undefined")
    asteroidAtlas = await new Promise((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = () => reject(new Error("Asteroid artwork could not load"));
      im.src = url.href;
    });
  return !!asteroidAtlas;
}
export function asteroid(c, m, t = 0) {
  const seed = (m.seed ?? (m.side ?? 0) * 13) + 1,
    angle =
      (m.age ?? t) * (0.25 + rockHash(seed * 9) * 0.4) * (seed % 2 ? 1 : -1);
  const frame = asteroidFrames[seed % asteroidFrames.length],
    size = 60 + rockHash(seed * 11) * 7;
  const scale = size / Math.max(frame[2], frame[3]),
    w = frame[2] * scale,
    h = frame[3] * scale;
  c.save();
  c.translate(m.drawX ?? m.x, m.drawY ?? m.y);
  c.rotate(angle);
  if (asteroidAtlas) {
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    if (m.special) {
      c.shadowColor = "#d6b27b";
      c.shadowBlur = 4;
    }
    c.drawImage(asteroidAtlas, ...frame, -w / 2, -h / 2, w, h);
    c.shadowBlur = 0;
  } else {
    // A compact stone silhouette is available if the local image cannot load.
    const points = [
      [-29, -8],
      [-19, -22],
      [1, -28],
      [16, -18],
      [28, -5],
      [20, 16],
      [3, 24],
      [-17, 16],
      [-22, 3],
    ];
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    const shade = c.createLinearGradient(-20, -20, 20, 20);
    shade.addColorStop(0, "#a29f96");
    shade.addColorStop(0.5, "#686a64");
    shade.addColorStop(1, "#202a2c");
    c.fillStyle = shade;
    c.fill();
    line(
      c,
      [
        [-19, -9],
        [-3, -17],
        [8, -2],
        [-4, 12],
      ],
      "#252f30",
      3,
    );
  }
  c.restore();
}
export function shuttle(c, x, y, t) {
  c.save();
  c.translate(x, y);
  ellipse(c, 0, 17, 24, 4, "#78efff44");
  c.fillStyle = "#d4e2dc";
  c.beginPath();
  c.moveTo(-31, 8);
  c.lineTo(-16, -9);
  c.lineTo(14, -9);
  c.lineTo(31, 8);
  c.lineTo(18, 15);
  c.lineTo(-18, 15);
  c.closePath();
  c.fill();
  ellipse(c, 0, -7, 15, 9, "#58cfdf");
  line(
    c,
    [
      [-26, 9],
      [26, 9],
    ],
    "#547b91",
    3,
  );
  ellipse(c, -16, 15, 4, 3 + Math.sin(t * 20), "#ffca81");
  ellipse(c, 16, 15, 4, 3 + Math.cos(t * 20), "#ffca81");
  c.restore();
}
function aquaticCreature(c, b, g) {
  const s = speciesForPlanet(g.level),
    swish = Math.sin(g.time * 9 + b.id * 2),
    dir = b.vx < 0 ? -1 : 1;
  c.save();
  c.translate(b.x, b.y);
  c.scale(dir, 1);
  c.rotate(Math.sin(g.time * 2 + b.id) * 0.06);
  c.fillStyle = s.accent;
  c.beginPath();
  c.moveTo(-14, 0);
  c.lineTo(-27, swish * 4 - 9);
  c.quadraticCurveTo(-21, swish * 4, -27, swish * 4 + 9);
  c.closePath();
  c.fill();
  ellipse(c, 0, 0, 19, 10, s.color);
  ellipse(c, -1, -2, 15, 5, "#e9fff533");
  c.fillStyle = s.accent;
  c.beginPath();
  c.moveTo(-6, -7);
  c.lineTo(-11, -18 + swish * 2);
  c.lineTo(7, -9);
  c.closePath();
  c.fill();
  c.beginPath();
  c.moveTo(-3, 4);
  c.quadraticCurveTo(-14, 15 + swish * 3, -17, 10);
  c.lineTo(3, 8);
  c.closePath();
  c.fill();
  for (let i = 0; i < Math.min(3, s.eyes); i++) {
    ellipse(c, 10 - i * 5, -3 + (i % 2) * 5, 3.1, 3.1, "#efffe8");
    ellipse(c, 11 - i * 5, -3 + (i % 2) * 5, 1.6, 1.9, "#17373b");
  }
  for (let i = 0; i < 3; i++)
    line(
      c,
      [
        [2 - i * 3, 0],
        [1 - i * 3, 5],
      ],
      s.accent,
      1,
    );
  c.restore();
  if (b.y > planetForLevel(g.level).water.surface)
    for (let i = 0; i < 2; i++) {
      const phase = (g.time * 0.65 + b.id * 0.3 + i * 0.5) % 1;
      ellipse(
        c,
        b.x - 22 - b.vx * phase * 0.1,
        b.y - 6 - phase * 22,
        1.4,
        1.4,
        "#9de8ec77",
      );
    }
}
function waterHabitat(c, g, water) {
  const grad = c.createLinearGradient(0, water.surface, 0, water.bottom);
  grad.addColorStop(0, "#276a7f");
  grad.addColorStop(0.4, "#174959");
  grad.addColorStop(1, "#092c3c");
  c.fillStyle = grad;
  c.fillRect(0, water.surface, W, H - water.surface);
  for (let i = 0; i < 18; i++) {
    const x = water.left + 20 + (i * (water.right - water.left - 40)) / 18,
      y = water.bottom - 5;
    line(
      c,
      [
        [x, y],
        [x + Math.sin(g.time * 1.3 + i) * 5, y - 18 - (i % 4) * 5],
      ],
      "#4e9b7777",
      2,
    );
  }
  for (let i = 0; i < 8; i++) {
    const x = water.left + 30 + (i * (water.right - water.left - 60)) / 8;
    line(
      c,
      [
        [x, water.surface + Math.sin(g.time * 2 + i) * 1.3],
        [x + 18, water.surface + Math.sin(g.time * 2 + i + 0.6) * 1.3],
      ],
      "#8ad5d799",
      1.5,
    );
  }
}
export function creature(c, b, g) {
  if (b.aquatic) {
    aquaticCreature(c, b, g);
    return;
  }
  const s = speciesForPlanet(g.level),
    col = s.color,
    accent = s.accent,
    w = s.width,
    h = s.height,
    lift = b.state === "lifting",
    walk = Math.sin(g.time * (8 + Math.abs(b.vx || 0) * 0.04) + b.id * 2);
  c.save();
  c.translate(b.x, b.y);
  c.rotate(lift ? Math.sin(g.time * 8) * 0.06 : walk * 0.03);
  const bounce = lift ? 0 : Math.abs(walk) * (s.legs === 1 ? 5 : 2);
  c.translate(0, -bounce);
  const limb = (points, width = 3, color = col) =>
    line(c, points, color, width);
  const poly = (points, color) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  // Limbs are deliberately independent of the body family.
  for (let i = 0; i < s.legs; i++) {
    const x = s.legs === 1 ? 0 : (i / (s.legs - 1) - 0.5) * w * 1.5,
      phase = g.time * (s.legs === 1 ? 9 : 11) + i * Math.PI,
      step = Math.sin(phase) * 4;
    const footX = x + (lift ? Math.sin(g.time * 7 + i) * 5 : step),
      footY = 17 + (s.legs === 1 ? bounce * 0.65 : 0);
    if (s.kind === "tentacle")
      limb(
        [
          [x, 3],
          [x + Math.sin(g.time * 6 + i) * 5, 10],
          [footX, footY],
        ],
        s.legs > 4 ? 2.4 : 3.5,
      );
    else
      limb(
        [
          [x, 4],
          [x + step * 0.5, 11],
          [footX, footY],
        ],
        s.legs === 1 ? 5 : s.legs > 4 ? 2.4 : 3.7,
      );
  }
  if (s.legs === 0) ellipse(c, 0, 15, w * 0.8, 3, accent);
  // Arms spread up each flank. A single arm stays visibly asymmetric.
  for (let i = 0; i < s.arms; i++) {
    const side = i % 2 === 0 ? -1 : 1,
      row = Math.floor(i / 2),
      rows = Math.ceil(s.arms / 2),
      y = rows === 1 ? -1 : -h + 5 + (row * (h + 2)) / Math.max(1, rows - 1),
      motion = Math.sin(g.time * 7 + i * 1.7) * 3;
    limb(
      [
        [side * (w - 2), y],
        [side * (w + 7 + row), y + (lift ? -7 : motion)],
        [side * (w + 14 + row * 2), y + (lift ? -14 : motion * 2)],
      ],
      s.arms > 4 ? 2.3 : 3.1,
    );
    ellipse(
      c,
      side * (w + 14 + row * 2),
      y + (lift ? -14 : motion * 2),
      1.8,
      1.8,
      col,
    );
  }
  if (s.kind === "glider") {
    poly(
      [
        [-w + 3, 1],
        [-w - 15, -14],
        [-w - 8, 8],
        [-w + 5, 8],
      ],
      accent,
    );
    poly(
      [
        [w - 3, 1],
        [w + 15, -14],
        [w + 8, 8],
        [w - 5, 8],
      ],
      accent,
    );
  } else if (s.kind === "hopper" || s.kind === "beetle") {
    for (const side of [-1, 1]) {
      limb(
        [
          [side * (w - 5), -h + 2],
          [side * (w + 1), -h - 13],
        ],
        1.5,
        accent,
      );
      ellipse(c, side * (w + 1), -h - 13, 2, 2, col);
    }
  } else if (s.kind === "spikeback") {
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 6;
      poly(
        [
          [x - 4, -h + 5],
          [x, -h - 10 - Math.abs(i - 2) * 2],
          [x + 4, -h + 5],
        ],
        accent,
      );
    }
  }
  if (s.kind === "longneck") {
    limb(
      [
        [0, 2],
        [0, -h - 18],
      ],
      10,
    );
    ellipse(c, 0, -h - 20, 12, 10, col);
  }
  const paint = c.createLinearGradient(0, -h, 0, h);
  paint.addColorStop(0, col);
  paint.addColorStop(1, accent);
  if (b.lock > 0) {
    c.shadowColor = "#baffdf";
    c.shadowBlur = 4;
  }
  ellipse(
    c,
    0,
    0,
    s.kind === "tentacle" ? w + 2 : w,
    s.kind === "shellback" ? h + 2 : h,
    paint,
  );
  c.shadowBlur = 0;
  if (s.kind === "shellback") {
    ellipse(c, 0, -3, w - 2, h, accent);
    for (let i = -1; i <= 1; i++)
      limb(
        [
          [i * 7, -h + 1],
          [i * 9, h - 2],
        ],
        1.2,
        "#ebf6ce88",
      );
  } else if (s.kind === "beetle") {
    limb(
      [
        [0, -h],
        [0, h],
      ],
      1.5,
      "#153b4966",
    );
    for (const side of [-1, 1]) ellipse(c, side * 8, 0, 3, 5, accent);
  } else
    for (let i = 0; i < s.markings; i++)
      ellipse(
        c,
        (i - (s.markings - 1) / 2) * 5,
        3 + (i % 2) * 3,
        1.5,
        2,
        accent,
      );
  if (s.habitat === "ice") {
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      line(
        c,
        [
          [Math.cos(a) * (w - 2), Math.sin(a) * h * 0.65],
          [Math.cos(a) * (w + 1), Math.sin(a) * (h * 0.65 + 2)],
        ],
        "#f1ffff",
        1.4,
      );
    }
  } else if (s.habitat === "lava") {
    line(
      c,
      [
        [-w * 0.6, -h * 0.3],
        [-3, 0],
        [2, -h * 0.2],
        [w * 0.65, 2],
      ],
      "#ffc25b",
      1.4,
    );
    line(
      c,
      [
        [2, -h * 0.2],
        [0, 5],
        [5, 9],
      ],
      s.accent,
      1.3,
    );
  } else if (s.habitat === "forest") {
    for (const side of [-1, 1]) {
      poly(
        [
          [side * 4, -h + 1],
          [side * 15, -h - 10],
          [side * 12, -h + 1],
        ],
        s.accent,
      );
      line(
        c,
        [
          [side * 6, -h],
          [side * 12, -h - 7],
        ],
        "#b8d69b",
        0.8,
      );
    }
  } else if (s.habitat === "desert") {
    for (const side of [-1, 1])
      poly(
        [
          [side * 4, -h + 1],
          [side * 11, -h - 10],
          [side * 13, -h + 2],
        ],
        s.accent,
      );
  }
  const headY =
    s.kind === "longneck"
      ? -h - 20
      : s.eyeStalks
        ? -h - 7
        : s.kind === "shellback"
          ? 0
          : -h * 0.45;
  const rows = s.eyes > 3 ? 2 : 1,
    columns = Math.ceil(s.eyes / rows),
    spacing =
      s.eyes === 1
        ? 0
        : s.kind === "longneck"
          ? 6
          : Math.min(9, (w * 1.3) / Math.max(1, columns - 1));
  const radius = s.eyes === 1 ? 7 : s.eyes > 3 ? 3.6 : 4.6;
  for (let i = 0; i < s.eyes; i++) {
    const row = Math.floor(i / columns),
      count = Math.min(columns, s.eyes - row * columns),
      x = ((i % columns) - (count - 1) / 2) * spacing,
      y = headY + (row - (rows - 1) / 2) * 8;
    if (s.eyeStalks && s.kind !== "longneck")
      limb(
        [
          [x, -h + 3],
          [x, y],
        ],
        2.6,
      );
    ellipse(c, x, y, radius, radius * 1.08, "#f2f4d9");
    ellipse(
      c,
      x + (lift ? 0 : Math.sign(b.vx || 1)) * 0.8,
      y + (lift ? -1.2 : 0),
      radius * 0.43,
      radius * 0.51,
      "#173142",
    );
    ellipse(c, x - 0.7, y - 1, radius * 0.15, radius * 0.15, "#ffffff");
  }
  const mouthY = headY + (rows === 2 ? 12 : 9);
  limb(
    [
      [-4, mouthY],
      [0, mouthY + 2],
      [4, mouthY],
    ],
    1.3,
    "#173e4e",
  );
  c.restore();
}
function starfield(c, g, rescue) {
  for (let i = 0; i < 420; i++) {
    const depth = rockHash(i * 13 + 31),
      radius = i < 18 ? 1.2 + depth * 0.7 : 0.35 + depth * 0.65;
    let x =
        (rockHash(i * 19 + 71) * W - g.time * (0.2 + depth * 0.7) + W * 100) %
        W,
      y = rockHash(i * 23 + 111) * H;
    const alpha =
      (0.22 + depth * 0.7) * (0.9 + Math.sin(g.time * 0.65 + i) * 0.1);
    c.globalAlpha = rescue ? alpha * 0.75 : alpha;
    if (i < 18) {
      const glow = c.createRadialGradient(x, y, 0, x, y, 5);
      glow.addColorStop(0, "#b9d5ff77");
      glow.addColorStop(1, "#b9d5ff00");
      c.fillStyle = glow;
      c.fillRect(x - 5, y - 5, 10, 10);
    }
    ellipse(
      c,
      x,
      y,
      radius,
      radius,
      i % 9 === 0 ? "#ffe5b9" : i % 7 === 0 ? "#b9d4ff" : "#e7f0ff",
    );
    if (i < 6) {
      line(
        c,
        [
          [x - 3.5, y],
          [x + 3.5, y],
        ],
        "#c6ddff77",
        0.6,
      );
      line(
        c,
        [
          [x, y - 3.5],
          [x, y + 3.5],
        ],
        "#c6ddff77",
        0.6,
      );
    }
    if (g.phase === "warp") {
      line(
        c,
        [
          [x, y],
          [
            x + (x - 600) * Math.min(1, g.phaseTime) * 0.45,
            y + (y - DEFENSE_CENTER_Y) * Math.min(1, g.phaseTime) * 0.45,
          ],
        ],
        "#c5e5ff99",
        1,
      );
    }
  }
  c.globalAlpha = 1;
}
function moon(c, m) {
  c.save();
  c.translate(m.x, m.y);
  if (m.ringed) {
    c.save();
    c.rotate(-0.3);
    c.strokeStyle = m.color + "66";
    c.lineWidth = 7;
    c.beginPath();
    c.ellipse(0, 0, m.radius * 1.65, m.radius * 0.3, 0, 0, Math.PI * 2);
    c.stroke();
    c.restore();
  }
  const halo = c.createRadialGradient(
    0,
    0,
    m.radius * 0.8,
    0,
    0,
    m.radius * 1.5,
  );
  halo.addColorStop(0, m.color + "20");
  halo.addColorStop(1, m.color + "00");
  c.fillStyle = halo;
  c.fillRect(-m.radius * 1.5, -m.radius * 1.5, m.radius * 3, m.radius * 3);
  c.save();
  c.beginPath();
  c.arc(0, 0, m.radius, 0, Math.PI * 2);
  c.clip();
  const globe = c.createRadialGradient(
    -m.radius * 0.4,
    -m.radius * 0.4,
    1,
    0,
    0,
    m.radius * 1.3,
  );
  globe.addColorStop(0, m.color);
  globe.addColorStop(0.7, m.color);
  globe.addColorStop(1, "#27364e");
  ellipse(c, 0, 0, m.radius, m.radius, globe);
  for (let i = 0; i < 12; i++) {
    const a = rockHash(m.seed + i * 11) * Math.PI * 2,
      d = rockHash(m.seed + i * 7) * m.radius * 0.86,
      x = Math.cos(a) * d,
      y = Math.sin(a) * d,
      r = 2 + rockHash(m.seed + i * 19) * m.radius * 0.13;
    ellipse(c, x, y, r, r * 0.65, "#28344533");
    line(
      c,
      [
        [x - r * 0.6, y + r * 0.4],
        [x + r * 0.5, y + r * 0.6],
      ],
      "#f8e6d433",
      0.8,
    );
  }
  ellipse(
    c,
    m.direction * m.radius * m.phase * 2,
    0,
    m.radius,
    m.radius * 1.06,
    "#071021ec",
  );
  c.restore();
  if (m.ringed) {
    c.save();
    c.rotate(-0.3);
    c.strokeStyle = m.color + "99";
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(0, 0, m.radius * 1.65, m.radius * 0.3, 0, 0, Math.PI);
    c.stroke();
    c.restore();
  }
  c.restore();
}
function drawPlanet(c, g, world) {
  const seed = world.seed;
  for (const m of world.moons) moon(c, m);
  if (world.water) {
    const horizon = world.water.surface - 95,
      ocean = c.createLinearGradient(0, horizon, 0, world.water.surface);
    ocean.addColorStop(0, world.far);
    ocean.addColorStop(1, "#287489");
    c.fillStyle = ocean;
    c.fillRect(0, horizon, W, world.water.surface - horizon);
    for (let row = 0; row < 18; row++) {
      const depth = row / 18,
        y = horizon + depth * depth * 95;
      for (let x = -60; x < W; x += 84) {
        const drift = Math.sin(g.time * 0.7 + row) * 8;
        line(
          c,
          [
            [x + drift, y + Math.sin(x * 0.03 + g.time + row) * 1.2],
            [
              x + 18 + depth * 35 + drift,
              y + Math.sin(x * 0.03 + g.time + row + 0.8) * 1.2,
            ],
          ],
          row % 3 ? "#a4e1db28" : "#102d4c33",
          0.6 + depth,
        );
      }
    }
    waterHabitat(c, g, world.water);
    return;
  }

  for (let layer = 0; layer < 3; layer++) {
    c.fillStyle = [world.far, world.mid, world.near][layer];
    c.beginPath();
    c.moveTo(0, H);
    for (let x = 0; x <= W; x += 10) {
      const offset = seed * 0.3 + layer * 67,
        baseline = 565 + layer * 32;
      let height = 0;
      if (world.terrain === "dunes")
        height =
          Math.sin((x + offset) * 0.009) * 28 +
          Math.sin(x * 0.003 + layer) * 18;
      else if (world.terrain === "hills")
        height =
          Math.sin((x + offset) * 0.008) * 35 +
          Math.cos(x * 0.014 + layer) * 13;
      else if (world.terrain === "spires")
        height =
          Math.pow(Math.max(0, Math.sin((x + offset) * 0.018)), 5) * 95 +
          Math.sin(x * 0.006 + layer) * 12;
      else if (world.terrain === "peaks")
        height =
          (1 - Math.abs((((((x + offset) / 95) % 2) + 2) % 2) - 1)) * 78 +
          Math.sin(x * 0.017) * 12;
      else if (world.terrain === "mesas")
        height =
          Math.round((Math.sin((x + offset) * 0.009) + 1) * 2) * 15 +
          Math.sin(x * 0.04) * 2;
      else if (world.terrain === "volcanic")
        height =
          Math.pow(Math.max(0, Math.sin((x + offset) * 0.012)), 2) * 76 +
          Math.sin(x * 0.043) * 9;
      else
        height =
          Math.abs(Math.sin((x + offset) * 0.008)) * 66 +
          Math.sin(x * 0.028) * 10;
      c.lineTo(x, baseline - height);
    }
    c.lineTo(W, H);
    c.closePath();
    c.fill();
  }
  if (world.environment === "forest") {
    for (let i = 0; i < 28; i++) {
      const x = 20 + i * 44 + (rockHash(seed + i * 11) - 0.5) * 25,
        y = 615 + rockHash(seed + i * 17) * 15,
        h = 75 + rockHash(seed + i * 19) * 90;
      line(
        c,
        [
          [x, y],
          [x - 2, y - h * 0.65],
          [x + 3, y - h],
        ],
        "#183c30",
        5,
      );
      for (let branch = 0; branch < 4; branch++) {
        const side = branch % 2 ? -1 : 1,
          cy = y - h * 0.4 - branch * h * 0.15,
          cx = x + side * (14 + branch * 2);
        line(
          c,
          [
            [x, cy + 18],
            [cx, cy],
          ],
          "#173d2d",
          2,
        );
        ellipse(
          c,
          cx,
          cy,
          17 + branch * 2,
          14,
          branch % 2 ? "#28583e" : "#326847",
        );
      }
    }
  }
  // Recessed landscape features stay behind the creatures and the walking surface.
  for (let i = 0; i < 18; i++) {
    const x = 35 + rockHash(seed + i * 23) * 1130,
      y = 594 + rockHash(seed + i * 17) * 43,
      size = 10 + rockHash(seed + i * 31) * 22;
    c.globalAlpha = 0.4 + rockHash(seed + i) * 0.35;
    if (world.feature === "crystals") {
      const crystal = c.createLinearGradient(
        x - size,
        y - size * 2,
        x + size,
        y,
      );
      crystal.addColorStop(0, world.edge);
      crystal.addColorStop(1, world.near);
      c.fillStyle = crystal;
      c.beginPath();
      c.moveTo(x - size * 0.5, y);
      c.lineTo(x - size * 0.3, y - size * 1.8);
      c.lineTo(x, y - size * 2.3);
      c.lineTo(x + size * 0.5, y - size * 0.7);
      c.lineTo(x + size * 0.35, y);
      c.closePath();
      c.fill();
      line(
        c,
        [
          [x, y - size * 2.3],
          [x - size * 0.08, y],
        ],
        world.edge,
        1,
      );
    } else if (world.feature === "forest") {
      const tall = size * 2.7;
      line(
        c,
        [
          [x, y],
          [x + Math.sin(i) * 4, y - tall],
        ],
        "#233c2b",
        size * 0.19,
      );
      for (let tier = 0; tier < 3; tier++) {
        const cy = y - tall + tier * size * 0.6;
        c.fillStyle = tier % 2 ? "#3e7752" : "#2b6045";
        c.beginPath();
        c.moveTo(x - size * (0.6 + tier * 0.15), cy + size * 0.7);
        c.quadraticCurveTo(x - size, cy, x, cy - size * 0.4);
        c.quadraticCurveTo(
          x + size,
          cy,
          x + size * (0.6 + tier * 0.15),
          cy + size * 0.7,
        );
        c.closePath();
        c.fill();
      }
    } else if (world.feature === "ferns") {
      line(
        c,
        [
          [x, y],
          [x, y - size * 1.7],
        ],
        world.edge,
        2,
      );
      for (let j = 0; j < 4; j++) {
        const stem = y - j * size * 0.35;
        line(
          c,
          [
            [x - size * (0.6 - j * 0.1), stem - size * 0.3],
            [x, stem],
            [x + size * (0.6 - j * 0.1), stem - size * 0.3],
          ],
          world.edge,
          1.5,
        );
      }
    } else if (world.feature === "fungi") {
      line(
        c,
        [
          [x, y],
          [x, y - size],
        ],
        world.edge,
        2.3,
      );
      ellipse(c, x, y - size, size * 0.65, size * 0.25, world.edge);
      ellipse(c, x, y - size + 2, size * 0.48, 2, world.mid);
    } else if (world.feature === "pillars") {
      c.fillStyle = world.mid;
      c.fillRect(x - size * 0.2, y - size * 1.8, size * 0.4, size * 1.8);
      ellipse(c, x, y - size * 1.8, size * 0.4, size * 0.12, world.edge);
    } else if (world.feature === "arches") {
      c.strokeStyle = world.mid;
      c.lineWidth = size * 0.22;
      c.beginPath();
      c.moveTo(x - size * 0.6, y);
      c.quadraticCurveTo(x - size * 0.3, y - size * 2, x + size * 0.6, y);
      c.stroke();
    } else if (world.feature === "lava") {
      line(
        c,
        [
          [x - size, y],
          [x - size * 0.2, y - size * 0.3],
          [x + size * 0.1, y - 3],
          [x + size, y - size * 0.4],
        ],
        "#f5a36c",
        2,
      );
    } else ellipse(c, x, y, size * 0.65, size * 0.18, world.mid);
  }
  c.globalAlpha = 1;
  c.fillStyle = world.ground;
  c.fillRect(0, GROUND, W, H - GROUND);
  line(
    c,
    [
      [0, GROUND],
      [W, GROUND],
    ],
    world.edge,
    2.5,
  );
  for (let i = 0; i < 55; i++) {
    const x = rockHash(seed + i * 37) * W,
      y = GROUND + 13 + rockHash(seed + i * 43) * 85,
      length = 3 + rockHash(seed + i * 7) * 20;
    if (world.feature === "lava")
      line(
        c,
        [
          [x, y],
          [x + length * 0.5, y - 4],
          [x + length, y + 2],
        ],
        "#e995654d",
        1.2,
      );
    else if (world.feature === "ferns" || world.feature === "fungi")
      line(
        c,
        [
          [x, y],
          [x - 3, y - 6],
          [x + 2, y - 1],
        ],
        world.edge + "44",
        1.1,
      );
    else
      line(
        c,
        [
          [x, y],
          [x + length, y - (i % 3)],
        ],
        world.edge + "33",
        1,
      );
  }
}
export function render(c, g, { hud = true } = {}) {
  const t = g.time,
    world = planetForLevel(g.level),
    rescue =
      ["rescue", "planetDefense"].includes(g.phase) ||
      (g.phase === "over" && ["rescue", "planetDefense"].includes(g.endPhase));
  c.save();
  let bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, rescue ? world.skyTop : "#010208");
  bg.addColorStop(1, rescue ? world.skyBottom : "#040610");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  starfield(c, g, rescue);
  if (rescue) {
    drawPlanet(c, g, world);

    for (let side = 0; side < 2; side++) {
      const x = side ? 1135 : 65,
        y = side ? (g.turretYRight ?? 410) : (g.turretY ?? 410);
      line(
        c,
        [
          [x, 230],
          [x, GROUND],
        ],
        "#6c8e9b44",
        5,
      );
      const charged = !!g.laserCharging,
        flash = charged && Math.floor((g.laserClock || 0) * 6) % 2 === 0;
      c.fillStyle = flash ? "#fff0c1" : charged ? "#b27b57" : "#45647b";
      c.fillRect(x - 20, y - 19, 40, 38);
      c.shadowBlur = flash ? 18 : 0;
      c.shadowColor = "#ffb28b";
      ellipse(
        c,
        x + (side ? -19 : 19),
        y,
        charged ? 10 : 8,
        charged ? 10 : 8,
        flash ? "#fffde8" : "#ffb19c",
      );
      c.shadowBlur = 0;
      line(
        c,
        [
          [x - 14, y - 24],
          [x + 14, y - 24],
        ],
        "#ffbd9f",
        3,
      );
    }
    for (const m of g.meteors) asteroid(c, m, t);
    if (!g.arkDestroyed) ark(c, 600, PLANET_ARK_Y, t, ARK_SCALE);
    if (!g.arkDestroyed)
      line(
        c,
        [
          [570, SHUTTLE_DOCK_Y + 1],
          [630, SHUTTLE_DOCK_Y + 1],
        ],
        g.warning ? "#ffbd80" : "#8af6df",
        3,
      );
    if (!g.shuttle.docked) {
      const s = g.shuttle;
      if (s.beam) {
        const rules = rescueRules(g);
        let end = Math.min(
            world.water ? world.water.bottom : GROUND,
            s.y + rules.reach,
          ),
          grad = c.createLinearGradient(0, s.y, 0, end);
        grad.addColorStop(0, g.warning ? "#ffbe8170" : "#9affdf70");
        grad.addColorStop(1, "#9affdf08");
        c.fillStyle = grad;
        c.beginPath();
        c.moveTo(s.x - 12, s.y + 15);
        c.lineTo(s.x + 12, s.y + 15);
        c.lineTo(s.x + rules.width, end);
        c.lineTo(s.x - rules.width, end);
        c.closePath();
        c.fill();
        for (let i = 0; i < 5; i++) {
          let span = Math.max(1, end - s.y - 20),
            y = s.y + 20 + (((((i * span) / 5 - t * 85) % span) + span) % span);
          line(
            c,
            [
              [s.x - rules.width * 0.8, y],
              [s.x + rules.width * 0.8, y],
            ],
            "#a1ffe64a",
            1,
          );
        }
      }
      shuttle(c, s.x, s.y, t);
      for (let i = 0; i < s.cargo.length; i++)
        ellipse(c, s.x - 6 + i * 12, s.y + 5, 3, 3, "#a8ffba");
    }
    for (const b of g.creatures)
      if (!["cargo", "saved"].includes(b.state)) creature(c, b, g);
    for (const l of g.lasers) {
      c.globalAlpha = Math.min(1, (l.life ?? 0.14) / 0.14);
      c.shadowBlur = 18;
      c.shadowColor = "#ff987f";
      line(
        c,
        [
          [84, l.y],
          [1116, l.y],
        ],
        "#ff9d80",
        8,
      );
      line(
        c,
        [
          [84, l.y],
          [1116, l.y],
        ],
        "#fff6d5",
        2.5,
      );
      c.shadowBlur = 0;
      c.globalAlpha = 1;
    }
  } else {
    if (!g.arkDestroyed) ark(c, 600, DEFENSE_CENTER_Y, t, ARK_SCALE);
    if (g.phase === "defense") {
      for (const m of g.meteors) asteroid(c, m, t);
    }
  }
  for (const s of g.shots) {
    c.shadowBlur = 18;
    c.shadowColor = "#91f5ff";
    line(
      c,
      [
        [s.x, s.y],
        [s.x - s.vx * 0.035, s.y - s.vy * 0.035],
      ],
      "#b6ffff",
      5,
    );
    c.shadowBlur = 0;
  }
  if (g.warning && ["rescue", "planetDefense"].includes(g.phase)) {
    c.strokeStyle = `rgba(255,172,109,${0.35 + Math.sin(g.time * 5) * 0.15})`;
    c.lineWidth = 5;
    c.strokeRect(2, 85, W - 4, H - 88);
    const incoming = g.meteors
      .map((m) => Math.max(0, (Math.abs(m.x - 600) - 151) / Math.abs(m.vx)))
      .sort((a, b) => a - b)[0];
    const eta = incoming ?? 0;
    c.fillStyle = "#321c17dd";
    c.fillRect(414, 87, 372, 26);
    c.textAlign = "center";
    c.fillStyle = "#ffdbac";
    c.font = "600 15px sans-serif";
    c.fillText(
      `${g.shuttle.docked ? "FIRE AT THE ASTEROID" : "WEAPONS LOCKED"} · IMPACT IN ${eta.toFixed(1)}s`,
      600,
      109,
    );
    c.textAlign = "left";
  }
  for (const p of g.particles) {
    c.globalAlpha = Math.min(1, p.life * 2);
    if (p.shard) {
      c.save();
      c.translate(p.x, p.y);
      c.rotate(t * p.spin);
      c.fillStyle = p.color;
      c.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
      c.restore();
    } else ellipse(c, p.x, p.y, 3, 3, p.color);
  }
  c.globalAlpha = 1;
  if (g.flash) {
    c.fillStyle = `rgba(255,138,93,${g.flash * 0.4})`;
    c.fillRect(0, 0, W, H);
  }
  if (hud) {
    c.fillStyle = "#080f26cc";
    c.fillRect(0, 0, W, 83);
    c.font = "600 14px sans-serif";
    c.fillStyle = "#9baec4";
    c.fillText("ENERGY", 32, 28);
    c.fillStyle = "#243750";
    c.fillRect(32, 40, 200, 10);
    c.fillStyle = g.fuel < 11 ? "#ff987f" : "#89edd6";
    c.fillRect(32, 40, (g.fuel / 40) * 200, 10);
    c.fillStyle = "#edf4ed";
    c.font = "600 25px sans-serif";
    c.fillText(String(g.score).padStart(6, "0"), W - 160, 45);
    c.font = "14px sans-serif";
    c.textAlign = "center";
    c.fillStyle = "#bbd1df";
    c.fillText(
      `SECTOR ${String(g.level).padStart(2, "0")}${rescue ? " · " + world.name.toUpperCase() : ""} / ${g.rescued} RESCUED`,
      600,
      28,
    );
    c.fillStyle = g.warning ? "#ffb99c" : "#8de7d6";
    c.font = "600 18px sans-serif";
    c.fillText(
      g.phase === "defense"
        ? "METEOR DEFENSE"
        : g.phase === "planetDefense"
          ? "DEFEND THE ARK · PLANETARY ORBIT"
          : g.phase === "warp"
            ? "SPECIES SECURED • NEXT PLANET"
            : g.phase === "over"
              ? g.arkDestroyed
                ? "THE ARK WAS DESTROYED"
                : "THE ARK HAS GONE SILENT"
              : g.warning
                ? "ASTEROID INBOUND — ABORT PICKUP & RETURN"
                : "SURFACE RESCUE",
      600,
      57,
    );
    c.textAlign = "left";
    if (rescue) {
      c.fillStyle = "#0a1427dd";
      c.fillRect(280, 705, 640, 38);
      c.textAlign = "center";
      c.font = "16px sans-serif";
      c.fillStyle = "#d5e9e7";
      c.fillText(
        g.phase === "over"
          ? "MOTHERSHIP LOST · MISSION OVER"
          : g.phase === "planetDefense"
            ? "Tap toward the incoming asteroid to fire · Release between shots"
            : g.shuttle.docked
              ? "↓ Launch shuttle · Hold Space to beam creatures aboard"
              : g.warning
                ? "DROP THE BEAM · ↑ Return to the top-center docking bay NOW"
                : g.laserCharging
                  ? "EMITTERS FLASHING — MOVE UP OR DOWN BEFORE THE ZAP"
                  : `Hold Space to lift · Release to move · Cargo ${g.shuttle.cargo.length}/2 · ↑ Dock at Ark`,
        600,
        730,
      );
      c.textAlign = "left";
    }
  }
  c.restore();
}
