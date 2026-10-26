import {
  W,
  H,
  GROUND,
  speciesForPlanet,
  rescueRules,
} from "./model.mjs?v=red-ark";
const palettes = [
  ["#112b48", "#b880a5", "#504f92", "#52d9c5"],
  ["#301c49", "#e5a88b", "#685083", "#cfda7c"],
  ["#102f3c", "#9ec5a5", "#326b78", "#fdaf87"],
];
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
export function asteroid(c, m, t = 0) {
  const seed = (m.seed ?? (m.side ?? 0) * 13) + 1,
    r = 21 + rockHash(seed * 11) * 5;
  const x = m.drawX ?? m.x,
    y = m.drawY ?? m.y;
  const angle =
    (m.age ?? t) * (0.35 + rockHash(seed * 9) * 0.55) * (seed % 2 ? 1 : -1);
  c.save();
  c.translate(x, y);
  // Only sparse loose fragments trail the rock; no solid rectangular exhaust.
  const speed = Math.hypot(m.vx || 0, m.vy || 0) || 1,
    dx = (m.vx || 0) / speed,
    dy = (m.vy || 0) / speed;
  for (let i = 0; i < 4; i++) {
    let d = r + 10 + i * 10;
    c.globalAlpha = 0.18 - i * 0.035;
    ellipse(
      c,
      -dx * d + dy * Math.sin(seed + i) * 5,
      -dy * d - dx * Math.sin(seed + i) * 5,
      1.5 - i * 0.2,
      1.2,
      "#b5ada2",
    );
  }
  c.globalAlpha = 1;
  c.rotate(angle);
  c.beginPath();
  const points = [];
  for (let i = 0; i < 13; i++) {
    let a = (i / 13) * Math.PI * 2,
      rr = r * (0.72 + rockHash(seed * 53 + i * 7) * 0.35);
    points.push([Math.cos(a) * rr, Math.sin(a) * rr]);
  }
  points.forEach(([px, py], i) => (i ? c.lineTo(px, py) : c.moveTo(px, py)));
  c.closePath();
  // Keep the illumination in the upper-left as the rocky body tumbles.
  const lx = -Math.cos(angle) * 11 - Math.sin(angle) * 15,
    ly = Math.sin(angle) * 11 - Math.cos(angle) * 15;
  let stone = c.createRadialGradient(lx, ly, 1, 0, 0, r * 1.25);
  stone.addColorStop(0, "#c5bca7");
  stone.addColorStop(0.48, "#8f8c7f");
  stone.addColorStop(0.8, "#585b57");
  stone.addColorStop(1, "#242d30");
  c.fillStyle = stone;
  c.fill();
  c.strokeStyle = "#a9a79488";
  c.lineWidth = 0.8;
  c.stroke();
  c.save();
  c.clip();
  for (let i = 0; i < 7; i++) {
    const a = rockHash(seed * 17 + i * 3) * Math.PI * 2,
      dist = rockHash(seed * 31 + i) * r * 0.72,
      px = Math.cos(a) * dist,
      py = Math.sin(a) * dist,
      cr = 1.7 + rockHash(seed * 23 + i) * 4;
    const pit = c.createRadialGradient(
      px - cr * 0.3,
      py - cr * 0.4,
      0.2,
      px,
      py,
      cr,
    );
    pit.addColorStop(0, "#242e30");
    pit.addColorStop(0.65, "#4b514b");
    pit.addColorStop(0.9, "#7b7e70");
    pit.addColorStop(1, "#c1b69b");
    ellipse(c, px, py, cr, cr * 0.7, pit);
  }
  line(
    c,
    [
      [-r * 0.8, -r * 0.15],
      [-r * 0.25, -r * 0.38],
      [r * 0.05, -r * 0.12],
      [r * 0.55, -r * 0.5],
    ],
    "#d0c5a644",
    0.9,
  );
  line(
    c,
    [
      [r * 0.7, r * 0.05],
      [r * 0.25, r * 0.28],
      [r * 0.05, r * 0.7],
    ],
    "#273231aa",
    1.1,
  );
  if (m.special) {
    line(
      c,
      [
        [-r * 0.5, r * 0.6],
        [-r * 0.15, r * 0.15],
        [r * 0.25, r * 0.25],
        [r * 0.55, -r * 0.35],
      ],
      "#e1b5ee",
      1.5,
    );
    line(
      c,
      [
        [-r * 0.15, r * 0.15],
        [-r * 0.25, -r * 0.3],
      ],
      "#bd9cd9",
      1,
    );
  }
  for (let i = 0; i < 17; i++) {
    const px = (rockHash(seed * 67 + i * 5) - 0.5) * r * 1.7,
      py = (rockHash(seed * 43 + i * 7) - 0.5) * r * 1.7;
    ellipse(c, px, py, 0.45, 0.45, i % 2 ? "#dacdbb77" : "#202b2b88");
  }
  c.restore();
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
export function creature(c, b, g) {
  const species = speciesForPlanet(g.level),
    col = species.color,
    accent = species.accent;
  const w = species.width,
    h = species.height,
    walk = Math.sin(g.time * (8 + Math.abs(b.vx || 0) * 0.04) + b.id * 2),
    lift = b.state === "lifting";
  c.save();
  c.translate(b.x, b.y);
  c.rotate(lift ? Math.sin(g.time * 8) * 0.08 : walk * 0.035);
  c.translate(0, lift ? 0 : -Math.abs(walk) * 2);
  const limb = (points, width = 3, color = col) =>
    line(c, points, color, width);
  const poly = (points, color) => {
    c.beginPath();
    points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.closePath();
    c.fillStyle = color;
    c.fill();
  };
  // Different anatomies share the same ground and pickup attachment point.
  if (species.kind === "tentacle") {
    for (let i = 0; i < 5; i++) {
      let x = (i - 2) * 7;
      limb(
        [
          [x, 3],
          [x + Math.sin(g.time * 6 + i) * 4, 11],
          [x + (lift ? Math.sin(g.time * 9 + i) * 8 : walk * 3), 17],
        ],
        3.5,
      );
    }
  } else {
    const count =
      species.kind === "tripod"
        ? 3
        : ["shellback", "beetle", "spikeback"].includes(species.kind)
          ? 4
          : 2;
    for (let i = 0; i < count; i++) {
      const x = (i - (count - 1) / 2) * (count === 2 ? 17 : 9),
        stride = Math.sin(g.time * 11 + i * Math.PI) * 5;
      limb(
        [
          [x, 4],
          [x + stride * 0.4, 11],
          [x + (lift ? Math.sin(g.time * 7 + i) * 6 : stride), 17],
        ],
        3.8,
      );
    }
  }
  if (species.kind === "glider") {
    poly(
      [
        [-w + 3, 0],
        [-w - 18, -17],
        [-w - 9, 7],
        [-w + 5, 9],
      ],
      accent,
    );
    poly(
      [
        [w - 3, 0],
        [w + 18, -17],
        [w + 9, 7],
        [w - 5, 9],
      ],
      accent,
    );
  } else if (species.kind === "hopper") {
    limb(
      [
        [-w + 4, -h + 2],
        [-w - 4, -h - 15],
        [-w - 8, -h - 12],
      ],
      3,
      accent,
    );
    limb(
      [
        [w - 4, -h + 2],
        [w + 4, -h - 15],
        [w + 8, -h - 12],
      ],
      3,
      accent,
    );
  } else if (species.kind === "beetle") {
    limb(
      [
        [-7, -h],
        [-9, -h - 14],
        [-15, -h - 16],
      ],
      2,
      accent,
    );
    limb(
      [
        [7, -h],
        [9, -h - 14],
        [15, -h - 16],
      ],
      2,
      accent,
    );
  } else if (species.kind === "spikeback") {
    for (let i = 0; i < 5; i++) {
      let x = (i - 2) * 6;
      poly(
        [
          [x - 4, -h + 5],
          [x, -h - 11 - Math.abs(i - 2) * 2],
          [x + 4, -h + 5],
        ],
        accent,
      );
    }
  }
  if (species.kind === "longneck") {
    limb(
      [
        [0, 2],
        [0, -h - 18],
      ],
      10,
    );
    ellipse(c, 0, -h - 20, 11, 9, col);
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
    species.kind === "tentacle" ? w + 2 : w,
    species.kind === "shellback" ? h + 2 : h,
    paint,
  );
  c.shadowBlur = 0;
  if (species.kind === "shellback") {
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
  } else if (species.kind === "beetle") {
    limb(
      [
        [0, -h],
        [0, h],
      ],
      1.5,
      "#153b4966",
    );
    for (let i of [-1, 1]) ellipse(c, i * 8, 0, 3, 5, accent);
  } else
    for (let i = 0; i < species.markings; i++) {
      const x = (i - (species.markings - 1) / 2) * 5;
      ellipse(c, x, 2 + (i % 2) * 3, 1.5, 2, accent);
    }
  const headY =
    species.kind === "longneck"
      ? -h - 22
      : species.kind === "shellback"
        ? 2
        : -h * 0.55;
  const eyeCount = species.kind === "tripod" ? 1 : species.eyes;
  for (let i = 0; i < eyeCount; i++) {
    let x = (i - (eyeCount - 1) / 2) * 8;
    if (species.kind === "tentacle" || species.kind === "tripod") {
      limb(
        [
          [x, -h + 1],
          [x, headY - 6],
        ],
        3,
      );
    }
    ellipse(
      c,
      x,
      headY,
      eyeCount === 1 ? 7 : 4.6,
      eyeCount === 1 ? 7 : 5.2,
      "#f2f4d9",
    );
    ellipse(
      c,
      x + (lift ? 0 : Math.sign(b.vx || 1)),
      headY + (lift ? -2 : 0),
      eyeCount === 1 ? 3 : 2,
      eyeCount === 1 ? 3.4 : 2.7,
      "#173142",
    );
  }
  limb(
    [
      [-4, headY + 9],
      [0, headY + 11],
      [4, headY + 9],
    ],
    1.4,
    "#173e4e",
  );
  if (!["tentacle", "glider", "beetle"].includes(species.kind)) {
    const armY = lift ? -15 : walk * 4;
    limb(
      [
        [-w + 1, -1],
        [-w - 8, armY],
      ],
      3,
    );
    limb(
      [
        [w - 1, -1],
        [w + 8, -armY],
      ],
      3,
    );
  }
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
            y + (y - 360) * Math.min(1, g.phaseTime) * 0.45,
          ],
        ],
        "#c5e5ff99",
        1,
      );
    }
  }
  c.globalAlpha = 1;
}
export function render(c, g, { hud = true } = {}) {
  const t = g.time,
    p = palettes[(g.level - 1) % 3],
    rescue =
      g.phase === "rescue" || (g.phase === "over" && g.endPhase === "rescue");
  c.save();
  let bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, rescue ? "#040b1d" : "#010208");
  bg.addColorStop(1, rescue ? p[0] : "#040610");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  starfield(c, g, rescue);
  if (rescue) {
    const planetGlow = c.createRadialGradient(980, 150, 10, 980, 150, 190);
    planetGlow.addColorStop(0, p[1] + "44");
    planetGlow.addColorStop(1, p[1] + "00");
    c.fillStyle = planetGlow;
    c.fillRect(780, 0, 420, 360);
    ellipse(c, 990, 155, 62, 62, p[1]);
    ellipse(c, 970, 142, 58, 60, "#15223a");
    for (let layer = 0; layer < 3; layer++) {
      c.fillStyle = [p[2] + "66", p[2], p[0]][layer];
      c.beginPath();
      c.moveTo(0, H);
      for (let x = 0; x <= W; x += 20)
        c.lineTo(
          x,
          560 +
            layer * 42 -
            Math.sin(x * 0.008 + layer * 3) * 48 -
            Math.sin(x * 0.023 + layer) * 20,
        );
      c.lineTo(W, H);
      c.fill();
    }
    c.fillStyle = "#182939";
    c.fillRect(0, GROUND, W, H - GROUND);
    line(
      c,
      [
        [0, GROUND],
        [W, GROUND],
      ],
      p[3],
      3,
    );
    for (let i = 0; i < 25; i++) {
      let x = i * 51 + 12;
      line(
        c,
        [
          [x, GROUND + 24 + (i % 4) * 18],
          [x + 23, GROUND + 24 + (i % 4) * 18],
        ],
        "#80b6ba22",
        2,
      );
    }
    for (let side = 0; side < 2; side++) {
      const x = side ? 1135 : 65,
        y = side ? 780 - (g.turretY || 390) : g.turretY || 390;
      line(
        c,
        [
          [x, 230],
          [x, GROUND],
        ],
        "#6c8e9b44",
        5,
      );
      c.fillStyle = "#45647b";
      c.fillRect(x - 20, y - 19, 40, 38);
      ellipse(c, x + (side ? -19 : 19), y, 8, 8, "#ffb19c");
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
    ark(c, 600, 140, t, 0.9);
    line(
      c,
      [
        [570, 186],
        [630, 186],
      ],
      "#8af6df",
      3,
    );
    if (!g.shuttle.docked) {
      const s = g.shuttle;
      if (s.beam) {
        const rules = rescueRules(g);
        let end = Math.min(GROUND, s.y + rules.reach),
          grad = c.createLinearGradient(0, s.y, 0, end);
        grad.addColorStop(0, "#9affdf70");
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
      c.shadowBlur = 12;
      c.shadowColor = "#ff987f";
      line(
        c,
        [
          [l.x, l.y],
          [l.x - Math.sign(l.vx) * 29, l.y],
        ],
        "#ffc6a6",
        4,
      );
      c.shadowBlur = 0;
    }
  } else {
    ark(c, 600, 360, t, 1.2);
    if (g.phase === "defense") {
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        line(
          c,
          [
            [600 + dx * 180, 360 + dy * 120],
            [600 + dx * 195, 360 + dy * 135],
          ],
          "#9ccfdc33",
          2,
        );
      }
      for (const m of g.meteors) asteroid(c, m, t);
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
    }
  }
  for (const p of g.particles) {
    c.globalAlpha = Math.min(1, p.life * 2);
    ellipse(c, p.x, p.y, 3, 3, p.color);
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
      `SECTOR ${String(g.level).padStart(2, "0")}  /  ${g.rescued} RESCUED`,
      600,
      28,
    );
    c.fillStyle = g.warning ? "#ffb99c" : "#8de7d6";
    c.font = "600 18px sans-serif";
    c.fillText(
      g.phase === "defense"
        ? "METEOR DEFENSE"
        : g.phase === "warp"
          ? "SPECIES SECURED • NEXT PLANET"
          : g.phase === "over"
            ? "THE ARK HAS GONE SILENT"
            : g.warning
              ? "METEOR WARNING — RETURN TO ARK"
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
        g.shuttle.docked
          ? "↓ Launch shuttle · Hold Space to beam creatures aboard"
          : g.warning
            ? "↑ Return to the docking bay at the top center"
            : `Track the creature · Hold Space to lock & lift · Cargo ${g.shuttle.cargo.length}/2 · ↑ Dock at Ark`,
        600,
        730,
      );
      c.textAlign = "left";
    }
  }
  c.restore();
}
