import { view } from "../immersive-view.mjs?v=1";
import { W, H, terrain, clamp, FINISH } from "./model.mjs";
const hash = (n) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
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
  c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
function text(c, s, x, y, size = 12, color = "#e8e8ed", align = "left") {
  c.font = `600 ${size}px "DM Sans", sans-serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(s, x, y);
}
// Left and right edges of the visible view: wider than the world in immersive full screen.
const VX0 = () => Math.min(0, view.x1 > view.x0 ? view.x0 : 0),
  VX1 = () => Math.max(W, view.x1 > view.x0 ? view.x1 : W);
function sky(c, g, cam) {
  const grad = c.createLinearGradient(0, 0, 0, 580);
  grad.addColorStop(0, "#070d22");
  grad.addColorStop(0.55, "#202449");
  grad.addColorStop(1, "#655373");
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 155; i++) {
    const x = (((hash(i + 1) * 1800 - cam * 0.025) % 1800) + 1800) % 1800,
      y = 80 + hash(i + 200) * 360,
      r = hash(i + 500) > 0.95 ? 1.8 : 0.5 + hash(i + 90);
    c.globalAlpha = 0.3 + hash(i + 700) * 0.65;
    c.fillStyle = "#e7eaff";
    c.fillRect(x, y, r, r);
  }
  c.globalAlpha = 1;
  const ex = 925 - ((cam * 0.008) % 210),
    ey = 179;
  let glow = c.createRadialGradient(ex, ey, 37, ex, ey, 92);
  glow.addColorStop(0, "#64cce222");
  glow.addColorStop(1, "#64cce200");
  c.fillStyle = glow;
  c.fillRect(ex - 95, ey - 95, 190, 190);
  c.save();
  c.beginPath();
  c.arc(ex, ey, 53, 0, Math.PI * 2);
  c.clip();
  let earth = c.createLinearGradient(ex - 50, ey - 45, ex + 55, ey + 45);
  earth.addColorStop(0, "#99dce4");
  earth.addColorStop(0.5, "#396c9e");
  earth.addColorStop(1, "#101d45");
  c.fillStyle = earth;
  c.fillRect(ex - 60, ey - 60, 120, 120);
  for (let i = 0; i < 18; i++) {
    const a = i * 2.4,
      x = ex + Math.sin(a) * 37,
      y = ey + Math.cos(a * 1.8) * 43;
    path(
      c,
      [
        [x - 15, y - 5],
        [x + 6, y - 14],
        [x + 17, y - 3],
        [x + 8, y + 11],
        [x - 12, y + 6],
      ],
      i % 3 ? "#609b9399" : "#e1efdeaa",
    );
  }
  c.rotate(-0.1);
  c.strokeStyle = "#c4eff670";
  c.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.ellipse(ex + 10, ey - 35 + i * 21, 65, 6, 0, 0, Math.PI * 1.2);
    c.stroke();
  }
  c.restore();
  c.strokeStyle = "#9fe4ee70";
  c.lineWidth = 1.5;
  c.beginPath();
  c.arc(ex, ey, 53, 0, Math.PI * 2);
  c.stroke();
  // Layered ridges have independent scroll rates; no repeating bitmap backdrop.
  for (const [layer, base, amp, color, rate] of [
    [0, 435, 115, "#32334f", 0.1],
    [1, 484, 96, "#494561", 0.2],
    [2, 535, 65, "#665970", 0.36],
  ]) {
    const pts = [[VX0() - 30, 620]];
    for (let sx = Math.floor((VX0() - 30) / 18) * 18; sx <= VX1() + 30; sx += 18) {
      const x = sx + cam * rate;
      const y =
        base -
        Math.abs(Math.sin(x * 0.0043 + layer * 3)) * amp -
        Math.sin(x * 0.011 + layer) * amp * 0.22;
      pts.push([sx, y]);
    }
    pts.push([VX1() + 30, 620]);
    path(c, pts, color);
    c.strokeStyle = layer === 2 ? "#97809b55" : "#9a8ca733";
    c.lineWidth = 1;
    c.beginPath();
    const sx0 = Math.floor((VX0() - 20) / 18) * 18;
    for (let sx = sx0; sx <= VX1() + 20; sx += 18) {
      const x = sx + cam * rate,
        y =
          base -
          Math.abs(Math.sin(x * 0.0043 + layer * 3)) * amp -
          Math.sin(x * 0.011 + layer) * amp * 0.22;
      sx === sx0 ? c.moveTo(sx, y) : c.lineTo(sx, y);
    }
    c.stroke();
  }
}
function ground(c, g, cam) {
  const grad = c.createLinearGradient(0, 560, 0, H);
  grad.addColorStop(0, "#988a9c");
  grad.addColorStop(0.12, "#756d87");
  grad.addColorStop(0.55, "#46445e");
  grad.addColorStop(1, "#292f46");
  const gx0 = Math.floor((VX0() - 10) / 8) * 8,
    gx1 = VX1() + 10;
  const pts = [[gx0, H]];
  for (let sx = gx0; sx <= gx1; sx += 8) pts.push([sx, terrain(cam + sx)]);
  pts.push([gx1, H]);
  path(c, pts, grad);
  c.lineWidth = 3;
  c.strokeStyle = "#ccbbcb";
  c.beginPath();
  let drawing = false;
  for (let sx = Math.floor(VX0() / 6) * 6; sx <= VX1(); sx += 6) {
    const y = terrain(cam + sx),
      gap = g.obstacles.some(
        (o) =>
          !o.dead &&
          o.kind === "pit" &&
          Math.abs(cam + sx - o.x) < o.width / 2 - 4,
      );
    if (gap) {
      drawing = false;
      continue;
    }
    drawing ? c.lineTo(sx, y) : c.moveTo(sx, y);
    drawing = true;
  }
  c.stroke();
  // Stable world-space stones, fractured strata, and fine regolith grain.
  const first = Math.floor((cam + VX0()) / 44) - 1,
    last = Math.ceil((cam + VX1()) / 44) + 1;
  for (let n = first; n < last; n++)
    for (let j = 0; j < 7; j++) {
      const id = n * 13 + j,
        x = n * 44 + hash(id) * 43 - cam,
        y = terrain(cam + x) + 10 + hash(id + 700) * 155,
        r = 1 + hash(id + 101) * 6;
      path(
        c,
        [
          [x - r, y],
          [x - r * 0.3, y - r * 0.5],
          [x + r * 0.9, y - r * 0.2],
          [x + r, y + r * 0.25],
          [x, y + r * 0.4],
        ],
        j % 3 ? "#b3a0b128" : "#161f3b44",
      );
    }
  c.strokeStyle = "#bfb2c224";
  c.lineWidth = 1;
  for (let n = Math.floor((cam + VX0()) / 170) - 1; n < Math.ceil((cam + VX1()) / 170) + 1; n++) {
    const x = n * 170 - cam,
      y = 625 + hash(n + 52) * 80;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(x + 60, y - 8);
    c.lineTo(x + 120, y + 3);
    c.stroke();
  }
  for (const o of g.obstacles) {
    if (o.dead || o.kind !== "pit" || Math.abs(o.x - cam - W / 2) > W) continue;
    const x = o.x - cam,
      y = terrain(o.x),
      r = o.width / 2;
    let hole = c.createLinearGradient(0, y, 0, y + 90);
    hole.addColorStop(0, "#262840");
    hole.addColorStop(0.3, "#10182c");
    hole.addColorStop(1, "#292f46");
    path(
      c,
      [
        [x - r - 8, y - 1],
        [x - r + 8, y + 12],
        [x - r * 0.65, y + 44],
        [x - r * 0.25, y + 76],
        [x + r * 0.35, y + 70],
        [x + r * 0.68, y + 39],
        [x + r - 9, y + 11],
        [x + r + 8, y - 1],
      ],
      hole,
    );
    c.strokeStyle = "#d1b8c3";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x - r - 18, y - 3);
    c.lineTo(x - r - 2, y - 4);
    c.lineTo(x - r + 11, y + 15);
    c.moveTo(x + r - 10, y + 13);
    c.lineTo(x + r + 2, y - 4);
    c.lineTo(x + r + 17, y - 3);
    c.stroke();
    path(
      c,
      [
        [x - r + 10, y + 18],
        [x - r * 0.62, y + 37],
        [x - r * 0.3, y + 54],
        [x - r * 0.52, y + 18],
      ],
      "#756174",
    );
    path(
      c,
      [
        [x + r - 10, y + 18],
        [x + r * 0.75, y + 41],
        [x + r * 0.58, y + 26],
      ],
      "#51435f",
    );
    for (let k = 0; k < 7; k++) {
      const xx = x - r - 25 + (k * (o.width + 50)) / 6,
        yy = y + hash(k + o.x) * 5;
      path(
        c,
        [
          [xx - 4, yy],
          [xx, yy - 4 - hash(k) * 4],
          [xx + 5, yy + 2],
        ],
        "#a998a8",
      );
    }
  }
  // Checkpoint pylons sit in the landscape rather than floating on the HUD.
  for (
    let cp = Math.max(1, Math.floor(cam / 1000));
    cp <= Math.min(25, Math.ceil((cam + W) / 1000));
    cp++
  ) {
    const x = cp * 1000 - cam,
      y = terrain(cp * 1000);
    c.fillStyle = "#b2b7c1";
    c.fillRect(x, y - 108, 4, 108);
    path(
      c,
      [
        [x + 3, y - 108],
        [x + 48, y - 108],
        [x + 37, y - 75],
        [x + 3, y - 75],
      ],
      "#dccf9b",
    );
    text(
      c,
      String.fromCharCode(65 + cp),
      x + 20,
      y - 85,
      20,
      "#292e44",
      "center",
    );
    ellipse(c, x + 2, y, 12, 4, "#c3b4c3");
  }
}
function rock(c, o, cam, t) {
  const x = o.x - cam,
    y = terrain(o.x);
  if (x < -150 || x > W + 150) return;
  if (o.kind === "tank") {
    c.save();
    c.translate(x, y - 23);
    c.fillStyle = "#303c4b";
    c.beginPath();
    c.roundRect(-41, 4, 82, 19, 9);
    c.fill();
    for (let i = -3; i <= 3; i++) ellipse(c, i * 11, 14, 6, 6, "#83919a");
    path(
      c,
      [
        [-34, 4],
        [-25, -17],
        [20, -17],
        [34, 4],
      ],
      "#788c83",
      "#b8c5ab",
    );
    c.fillStyle = "#b4c6ab";
    c.fillRect(-43, -21, 40, 7);
    c.fillStyle = "#455d65";
    c.fillRect(-14, -30, 30, 14);
    ellipse(c, 6, -30, 15, 4, "#9eb8a5");
    c.restore();
    return;
  }
  if (o.kind === "mine") {
    ellipse(c, x, y - 3, o.width * 0.6, 7, "#352e43");
    c.fillStyle = "#696885";
    c.beginPath();
    c.ellipse(x, y - 8, o.width * 0.5, 12, 0, Math.PI, Math.PI * 2);
    c.fill();
    ellipse(c, x, y - 15, 5, 3, Math.sin(t * 9) > 0 ? "#ff7c7a" : "#79394f");
    return;
  }
  const r = o.width * 0.52,
    h = o.height;
  const pts = [
    [-r, 0],
    [-r * 0.9, -h * 0.55],
    [-r * 0.4, -h],
    [r * 0.35, -h * 0.91],
    [r * 0.86, -h * 0.5],
    [r, 0],
  ];
  c.save();
  c.translate(x, y);
  let grad = c.createLinearGradient(-r, -h, r, 0);
  grad.addColorStop(0, "#d2b1ab");
  grad.addColorStop(0.4, "#a18a91");
  grad.addColorStop(1, "#51475e");
  path(c, pts, grad, "#d3b9b455");
  path(
    c,
    [
      [-r * 0.4, -h],
      [0, -h * 0.52],
      [r * 0.35, -h * 0.91],
    ],
    "#e3c3b34d",
  );
  c.strokeStyle = "#514359";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(-r * 0.1, -h * 0.76);
  c.lineTo(r * 0.17, -h * 0.4);
  c.lineTo(0, -5);
  c.stroke();
  c.restore();
}
function wheel(c, x, y, a, r = 19) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  ellipse(c, 0, 0, r, r, "#18243a");
  c.strokeStyle = "#7b99a8";
  c.lineWidth = 4;
  c.beginPath();
  c.arc(0, 0, r - 3, 0, Math.PI * 2);
  c.stroke();
  c.strokeStyle = "#1b2a40";
  c.lineWidth = 3;
  for (let i = 0; i < 12; i++) {
    const q = (i * Math.PI) / 6;
    c.beginPath();
    c.moveTo(Math.cos(q) * (r - 5), Math.sin(q) * (r - 5));
    c.lineTo(Math.cos(q) * (r + 1), Math.sin(q) * (r + 1));
    c.stroke();
  }
  ellipse(c, 0, 0, 11, 11, "#c6dad5");
  c.strokeStyle = "#547480";
  c.lineWidth = 2;
  for (let i = 0; i < 5; i++) {
    const q = i * Math.PI * 0.4;
    c.beginPath();
    c.moveTo(0, 0);
    c.lineTo(Math.cos(q) * 10, Math.sin(q) * 10);
    c.stroke();
  }
  ellipse(c, 0, 0, 4, 4, "#42606f");
  c.restore();
}
export function buggy(c, g, cam) {
  const p = g.player,
    x = p.x - cam,
    base = terrain(p.x) - p.y;
  if (g.state === "crashing" || g.state === "over") return;
  ellipse(
    c,
    x + 4,
    terrain(p.x) + 4,
    clamp(66 - p.y * 0.15, 22, 66),
    6,
    "#11182e55",
  );
  c.save();
  c.translate(x, base - 39 + p.suspension);
  const pitch = p.grounded
    ? Math.atan2(terrain(p.x + 48) - terrain(p.x - 48), 96) * 0.6
    : clamp(-p.vy * 0.00032, -0.13, 0.15);
  c.rotate(pitch);
  if (p.invulnerable > 0 && Math.sin(g.time * 20) < 0) c.globalAlpha = 0.55;
  // Far wheels and exposed suspension behind the rover's body.
  for (const xx of [-43, 0, 43]) {
    ellipse(c, xx - 5, 15, 16, 16, "#253d52");
    c.strokeStyle = "#b2c4c2";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(xx - 6, -2);
    c.lineTo(xx, 21 - p.suspension);
    c.lineTo(xx + 11, -2);
    c.stroke();
  }
  let paint = c.createLinearGradient(0, -30, 0, 13);
  paint.addColorStop(0, "#ffb4b6");
  paint.addColorStop(0.4, "#d87e99");
  paint.addColorStop(1, "#803b64");
  path(
    c,
    [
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
    ],
    paint,
    "#f0b0b9",
  );
  // Separate forward and overhead barrels are the classic paired weapons.
  c.fillStyle = "#526578";
  c.fillRect(48, 10, 34, 8);
  c.fillStyle = "#c4dee0";
  c.fillRect(53, 8, 22, 3);
  c.fillStyle = "#22364d";
  c.fillRect(79, 10, 5, 8);
  c.fillStyle = "#9aa9bf";
  c.fillRect(0, -63, 9, 23);
  c.fillStyle = "#e2e5dc";
  c.fillRect(-2, -65, 13, 5);
  let glass = c.createLinearGradient(-12, -42, 27, -15);
  glass.addColorStop(0, "#c8fff0");
  glass.addColorStop(0.4, "#6cbcc4");
  glass.addColorStop(1, "#213b63");
  path(
    c,
    [
      [-12, -39],
      [17, -39],
      [27, -20],
      [-19, -20],
    ],
    glass,
    "#fae6d4",
  );
  path(
    c,
    [
      [-9, -36],
      [-3, -36],
      [-10, -23],
      [-15, -23],
    ],
    "#d3fff0aa",
  );
  c.strokeStyle = "#efb4b5";
  c.lineWidth = 2;
  c.beginPath();
  c.moveTo(4, -40);
  c.lineTo(4, -20);
  c.stroke();
  c.fillStyle = "#5b4260";
  c.fillRect(-58, -7, 24, 12);
  c.strokeStyle = "#d9a5b2";
  c.lineWidth = 1;
  for (let i = 0; i < 5; i++) {
    c.beginPath();
    c.moveTo(-54 + i * 4, -5);
    c.lineTo(-54 + i * 4, 2);
    c.stroke();
  }
  path(
    c,
    [
      [-66, 8],
      [68, 8],
      [61, 17],
      [-60, 17],
    ],
    "#39485c",
    "#c4c4c7",
  );
  c.fillStyle = "#b1c5cc";
  c.fillRect(61, 10, 23, 6);
  c.fillStyle = "#22364d";
  c.fillRect(80, 10, 5, 6);
  c.fillStyle = "#eee5cc";
  c.fillRect(60, -9, 9, 5);
  c.fillStyle = "#ff8c7c";
  c.fillRect(-66, -7, 6, 6);
  text(c, "09", 33, 3, 13, "#ffe2d6", "center");
  for (const xx of [-43, 0, 43]) {
    const wy = p.grounded
      ? terrain(p.x + xx) - terrain(p.x) + 20 - p.suspension
      : 20;
    wheel(c, xx, wy, p.wheel);
  }
  c.restore();
  if (p.grounded && p.speed > 220) {
    const dx = x - 69,
      dy = base - 8;
    for (let i = 0; i < 9; i++) {
      const age = (g.time * 2.7 + i * 0.13) % 1,
        sx = dx - age * 90;
      ellipse(
        c,
        sx,
        dy - age * 15 + Math.sin(i) * 5,
        2 + age * 9,
        1 + age * 4,
        `rgba(181,163,187,${(1 - age) * 0.12})`,
      );
    }
  }
}
function ufo(c, u, g, cam) {
  if (!u.alive) return;
  const x = g.player.x + u.offset - cam,
    y = u.y;
  const accent = u.kind === "crater" ? "#ffad8a" : "#9cf2ce";
  c.save();
  c.translate(x, y);
  c.rotate(Math.cos(g.time * 2 + u.phase) * 0.07);
  let glow = c.createRadialGradient(0, 13, 1, 0, 13, 45);
  glow.addColorStop(0, u.kind === "crater" ? "#ff907444" : "#7bffc844");
  glow.addColorStop(1, "#7bffc800");
  c.fillStyle = glow;
  c.fillRect(-50, -25, 100, 90);
  ellipse(
    c,
    0,
    14,
    22,
    5,
    u.charge > 0 && Math.sin(g.time * 26) > 0 ? "#fff3ca" : accent,
  );
  if (u.charge > 0) {
    c.strokeStyle = "#ffbd8e";
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(-12, 22);
    c.lineTo(0, 30);
    c.lineTo(12, 22);
    c.stroke();
  }
  path(
    c,
    [
      [-36, 0],
      [-22, -10],
      [-14, -20],
      [13, -20],
      [24, -10],
      [37, 0],
      [23, 11],
      [-23, 11],
    ],
    "#445c7b",
    accent,
  );
  let dome = c.createLinearGradient(0, -26, 0, -7);
  dome.addColorStop(0, accent);
  dome.addColorStop(1, "#273e63");
  c.fillStyle = dome;
  c.beginPath();
  c.ellipse(0, -10, 18, 17, 0, Math.PI, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#b8f4e8aa";
  c.lineWidth = 2;
  c.stroke();
  c.strokeStyle = "#a7c9d3";
  c.beginPath();
  c.moveTo(-33, 0);
  c.lineTo(34, 0);
  c.stroke();
  for (let i = -2; i <= 2; i++)
    ellipse(
      c,
      i * 11,
      5,
      2.5,
      2,
      Math.sin(g.time * 7 + i) > 0 ? accent : "#172842",
    );
  c.restore();
}
function hud(c, g, best) {
  c.fillStyle = "#071023d9";
  c.fillRect(0, 0, W, 86);
  c.strokeStyle = "#b6afc030";
  c.lineWidth = 1;
  c.beginPath();
  c.moveTo(0, 85);
  c.lineTo(W, 85);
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
  text(c, "SCORE", 425, 29, 10, "#9fabc0");
  text(c, String(g.score).padStart(6, "0"), 425, 60, 27, "#f4edda");
  text(c, "YOUR BEST", 635, 29, 10, "#9fabc0");
  text(c, best.toLocaleString(), 635, 57, 21, "#d6c8e4");
  text(c, "PATROL CARS", 874, 29, 10, "#9fabc0");
  for (let i = 0; i < Math.min(g.lives, 7); i++) {
    path(
      c,
      [
        [878 + i * 30, 46],
        [882 + i * 30, 39],
        [893 + i * 30, 39],
        [900 + i * 30, 46],
        [900 + i * 30, 52],
        [878 + i * 30, 52],
      ],
      "#dd96b1",
    );
    ellipse(c, 884 + i * 30, 54, 3, 3, "#b9d5d9");
    ellipse(c, 895 + i * 30, 54, 3, 3, "#b9d5d9");
  }
  text(
    c,
    `${Math.round(g.player.speed * 0.28)} KM/H`,
    W - 28,
    58,
    15,
    "#c5d9d9",
    "right",
  );
  c.fillStyle = "#081126e8";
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
  path(
    c,
    [
      [px, y - 7],
      [px - 4, y - 12],
      [px + 4, y - 12],
    ],
    "#ffcbb3",
  );
  if (g.noticeTime > 0) {
    const a = Math.min(1, g.noticeTime);
    c.globalAlpha = a;
    c.fillStyle = "#111d35cf";
    const width = Math.min(730, g.notice.length * 9 + 48);
    c.beginPath();
    c.roundRect((W - width) / 2, 108, width, 40, 8);
    c.fill();
    text(c, g.notice, W / 2, 134, 15, "#f5dec3", "center");
    c.globalAlpha = 1;
  }
}
export function render(c, g, best = 0, { hud: showHud = true } = {}) {
  c.save();
  const cam = Math.max(0, g.player.x - 285);
  sky(c, g, cam);
  c.save();
  if (g.shake > 0)
    c.translate(
      Math.sin(g.time * 82) * g.shake * 6,
      Math.cos(g.time * 63) * g.shake * 4,
    );
  ground(c, g, cam);
  for (const o of g.obstacles)
    if (!o.dead && o.kind !== "pit") rock(c, o, cam, g.time);
  for (const u of g.ufos) ufo(c, u, g, cam);
  for (const b of g.bombs) {
    const x = b.x - cam;
    let glow = c.createRadialGradient(x, b.y, 1, x, b.y, 22);
    glow.addColorStop(0, "#ffb88a99");
    glow.addColorStop(1, "#ff997700");
    c.fillStyle = glow;
    c.fillRect(x - 24, b.y - 24, 48, 48);
    c.strokeStyle = "#ff9f87";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(x - b.vx * 0.05, b.y - b.vy * 0.07);
    c.lineTo(x, b.y);
    c.stroke();
    ellipse(c, x, b.y, 4, 7, "#fff3d0");
  }
  for (const s of g.shots) {
    const x = s.x - cam;
    c.strokeStyle = "#a4ffdf33";
    c.lineWidth = 9;
    c.beginPath();
    c.moveTo(x - s.vx * 0.014, s.y - s.vy * 0.014);
    c.lineTo(x, s.y);
    c.stroke();
    c.strokeStyle = "#d7fff3";
    c.lineWidth = 3;
    c.stroke();
  }
  buggy(c, g, cam);
  for (const p of g.particles) {
    c.globalAlpha = clamp(p.life * 1.7, 0, 1);
    c.fillStyle = p.color;
    c.save();
    c.translate(p.x - cam, p.y);
    c.rotate(p.life * 8);
    c.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
    c.restore();
  }
  c.globalAlpha = 1;
  for (const w of g.wreck) {
    c.save();
    c.translate(w.x - cam, w.y);
    c.rotate(w.a);
    if (w.kind === "wheel") wheel(c, 0, 0, w.a, 16);
    else
      path(
        c,
        [
          [-15, -7],
          [8, -10],
          [17, 4],
          [-6, 9],
        ],
        "#cd829e",
        "#f0b3be",
      );
    c.restore();
  }
  c.restore();
  if (showHud) hud(c, g, best);
  c.restore();
}
