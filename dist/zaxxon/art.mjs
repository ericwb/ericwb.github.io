import { W, H, MAX_ALT, STAGES, clamp } from "./model.mjs";
const TAU = Math.PI * 2;
export function project(x, z, h = 0, distance = 0) {
  const d = z - distance;
  return {
    x: 440 + (x - 160) * 1.55 + d * 0.48,
    y: 620 + (x - 160) * 0.58 - d * 0.48 - h * 1.65,
  };
}
function poly(c, pts, color, stroke) {
  c.beginPath();
  pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
  c.closePath();
  c.fillStyle = color;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = 1;
    c.stroke();
  }
}
function segment(c, a, b, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(a.x, a.y);
  c.lineTo(b.x, b.y);
  c.stroke();
}
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}
function label(c, t, x, y, size = 14, color = "#d4eee5", align = "left") {
  c.fillStyle = color;
  c.font = `600 ${size}px sans-serif`;
  c.textAlign = align;
  c.fillText(t, x, y);
}
function box(
  c,
  g,
  x,
  z,
  w,
  d,
  h,
  color = ["#677a83", "#364b59", "#273b4d"],
  bottom = 0,
) {
  const p = (X, Z, H) => project(X, Z, H, g.distance),
    a = p(x - w, z - d, bottom),
    b = p(x + w, z - d, bottom),
    C = p(x + w, z + d, bottom),
    D = p(x - w, z + d, bottom),
    A = p(x - w, z - d, h),
    B = p(x + w, z - d, h),
    cc = p(x + w, z + d, h),
    dd = p(x - w, z + d, h);
  poly(c, [b, C, cc, B], color[2], "#9eb8b422");
  poly(c, [a, b, B, A], color[1], "#9eb8b422");
  poly(c, [A, B, cc, dd], color[0], "#c2d5ca44");
  return { a: A, b: B, c: cc, d: dd };
}
function floor(c, g) {
  const start = Math.max(0, Math.floor((g.distance - 500) / 100) * 100),
    end = Math.min(g.length, g.distance + 1500);
  for (let z = end; z >= start; z -= 100) {
    for (let x = 0; x < 320; x += 40) {
      const p = (X, Z) => project(X, Z, 0, g.distance);
      poly(
        c,
        [p(x, z), p(x + 40, z), p(x + 40, z + 100), p(x, z + 100)],
        (z / 100 + x / 40) % 2 ? "#2d4e5e" : "#315463",
        "#709ba338",
      );
    }
  }
  // Hexagonal deck plates preserve the original fortress's distinctive floor pattern.
  for (let col = 0; col < 9; col++) {
    const x = 16 + col * 36;
    for (let z = Math.floor(start / 70) * 70 - 70; z < end; z += 70) {
      const center = z + (col % 2) * 35;
      if (center < 0 || center > g.length) continue;
      const pts = [];
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        pts.push(
          project(
            clamp(x + Math.cos(a) * 23, 0, 320),
            center + Math.sin(a) * 40,
            1,
            g.distance,
          ),
        );
      }
      poly(
        c,
        pts,
        (col + Math.floor(z / 70)) % 13 === 0 ? "#706075" : "#537e7e",
        "#1e4552",
      );
    }
  }
  for (const x of [0, 320]) {
    const p = (Z, h) => project(x, Z, h, g.distance);
    poly(
      c,
      [p(start, 0), p(end, 0), p(end, -32), p(start, -32)],
      x ? "#142b3d" : "#203b4e",
    );
    segment(c, p(start, 1), p(end, 1), "#d8b97d", 3);
    for (let z = start; z < end; z += 100) {
      const a = project(x, z, 2, g.distance);
      ellipse(c, a.x, a.y, 2, 2, "#f5bf70");
    }
  }
}
function ship(c, g, o, enemy = false) {
  const q = project(o.x, o.z, o.h, g.distance);
  c.save();
  c.translate(q.x, q.y);
  c.rotate((o.bank ?? 0) * 0.22);
  const s = (x, z, h = 0) => {
    const p = project(160 + x, enemy ? -z : z, h, 0);
    return { x: p.x - 440, y: p.y - 620 };
  };
  const glow = c.createRadialGradient(-8, 15, 1, -8, 15, 25);
  glow.addColorStop(0, enemy ? "#f18d5ac0" : "#63d9ffce");
  glow.addColorStop(1, "#398cf000");
  c.fillStyle = glow;
  c.fillRect(-35, -10, 60, 55);
  poly(
    c,
    [s(-9, -20), s(0, -40 - Math.sin(g.time * 35) * 5), s(9, -20)],
    enemy ? "#ffc98e" : "#9feaff",
  );
  const wing = enemy
    ? ["#d39281", "#8f4d55", "#ecb596"]
    : ["#a6d8db", "#3e7b97", "#e4eee7"];
  poly(
    c,
    [
      s(-29, -15),
      s(-7, 11),
      s(0, 32),
      s(9, 10),
      s(30, -15),
      s(11, -7),
      s(6, -26),
      s(-6, -26),
      s(-11, -7),
    ],
    wing[1],
    "#142b40",
  );
  poly(
    c,
    [s(-29, -15), s(-7, 11), s(0, 32), s(0, 4), s(-12, -8)],
    wing[0],
    "#c7eeee88",
  );
  poly(
    c,
    [s(0, 32), s(9, 10), s(30, -15), s(10, -7), s(0, 4)],
    wing[2],
    "#c7eeee88",
  );
  poly(
    c,
    [s(-5, 0, 4), s(-4, 14, 5), s(0, 22, 5), s(5, 8, 4), s(4, -3, 4)],
    "#183f62",
    "#7be0e5",
  );
  segment(c, s(-21, -13), s(-8, -3), "#efbb77", 2);
  segment(c, s(13, -5), s(24, -13), "#efbb77", 2);
  c.restore();
}
function object(c, g, o) {
  const q = project(o.x, o.z, o.h, g.distance);
  if (o.kind === "fighter") {
    ship(c, g, o, true);
    return;
  }
  if (o.kind === "wall") {
    box(c, g, o.left / 2, o.z, o.left / 2, 9, 145, [
      "#a29d8a",
      "#706d68",
      "#4d5960",
    ]);
    box(c, g, (o.right + 320) / 2, o.z, (320 - o.right) / 2, 9, 145, [
      "#a29d8a",
      "#706d68",
      "#4d5960",
    ]);
    box(
      c,
      g,
      (o.left + o.right) / 2,
      o.z,
      (o.right - o.left) / 2,
      9,
      145,
      ["#d6c8a0", "#9e977f", "#69747a"],
      o.high,
    );
    if (o.low)
      box(c, g, (o.left + o.right) / 2, o.z, (o.right - o.left) / 2, 9, o.low, [
        "#a29d8a",
        "#706d68",
        "#4d5960",
      ]);
    const p = project((o.left + o.right) / 2, o.z, o.high + 8, g.distance);
    label(c, "PASSAGE", p.x, p.y, 9, "#fff0bd", "center");
    return;
  }
  if (o.kind === "barrier") {
    const a = project(0, o.z, o.height, g.distance),
      b = project(320, o.z, o.height, g.distance);
    segment(c, a, b, "#ec72ae99", 12);
    segment(c, a, b, "#ffd6e9", 2);
    for (const x of [0, 320])
      box(c, g, x, o.z, 5, 10, o.height + 8, ["#c0cbd1", "#536d82", "#30465c"]);
    return;
  }
  box(c, g, o.x, o.z, o.w + 4, o.d + 4, 5, ["#71888a", "#334c59", "#29404c"]);
  if (o.kind === "fuel") {
    box(c, g, o.x, o.z, 16, 17, 26, ["#cb9479", "#995c54", "#693f48"]);
    const a = project(o.x, o.z, 27, g.distance);
    ellipse(c, a.x, a.y, 12, 6, "#dfb68f");
    ellipse(c, a.x, a.y, 5, 2, "#6e4b50");
    label(c, "F", q.x, q.y - 20, 14, "#fff0cc", "center");
  }
  if (o.kind === "gun") {
    box(c, g, o.x, o.z, 12, 12, 14, ["#aebcb1", "#617e78", "#3d5960"]);
    const a = project(o.x, o.z, 22, g.distance),
      b = project(o.x, o.z - 25, 22, g.distance);
    ellipse(c, a.x, a.y, 14, 8, "#97aba2");
    segment(c, a, b, "#d5d8b3", 5);
  }
  if (o.kind === "radar") {
    box(c, g, o.x, o.z, 5, 5, 42, ["#c19b75", "#775d53", "#5b4c50"]);
    const a = project(o.x, o.z, 50, g.distance);
    c.save();
    c.translate(a.x, a.y);
    c.rotate(-0.4 + Math.sin(g.time * 2 + o.phase) * 0.3);
    c.strokeStyle = "#deab83";
    c.lineWidth = 3;
    c.beginPath();
    c.ellipse(0, 0, 20, 12, 0, 0, Math.PI);
    c.stroke();
    segment(c, { x: 0, y: 0 }, { x: 0, y: 13 }, "#e7c7a5", 2);
    c.restore();
  }
  if (o.kind === "missile") {
    box(c, g, o.x, o.z, 9, 11, 8, ["#c4a47c", "#786655", "#4d5157"]);
    const a = project(o.x, o.z, 36, g.distance);
    poly(
      c,
      [
        { x: a.x - 6, y: a.y + 28 },
        { x: a.x - 5, y: a.y },
        { x: a.x + 2, y: a.y - 9 },
        { x: a.x + 7, y: a.y },
        { x: a.x + 6, y: a.y + 28 },
      ],
      "#e6d5b3",
      "#af825e",
    );
  }
  if (o.kind === "parked") ship(c, g, { ...o, h: 9 }, true);
}
function boss(c, g) {
  const b = g.boss;
  if (!b || b.dead) return;
  if (b.launched) {
    const a = project(b.x, b.z, b.h, g.distance);
    c.save();
    c.translate(a.x, a.y);
    c.rotate(-0.7);
    poly(
      c,
      [
        { x: -10, y: 28 },
        { x: -8, y: -24 },
        { x: 0, y: -41 },
        { x: 8, y: -24 },
        { x: 10, y: 28 },
      ],
      "#f0c39b",
      "#9d675b",
    );
    ellipse(c, 0, 32, 9, 15, "#ffbd72");
    c.restore();
    return;
  }
  for (const d of [-1, 1]) {
    box(c, g, b.x + d * 27, b.z - 5, 16, 20, 20, [
      "#a7a49c",
      "#797d85",
      "#444f64",
    ]);
    box(
      c,
      g,
      b.x + d * 24,
      b.z,
      9,
      10,
      52,
      ["#a7a49c", "#797d85", "#444f64"],
      20,
    );
    box(
      c,
      g,
      b.x + d * 45,
      b.z,
      10,
      12,
      79,
      ["#b98072", "#795f67", "#444f64"],
      36,
    );
  }
  box(c, g, b.x, b.z, 29, 19, 91, ["#d0bbb1", "#a87371", "#635a6d"], 48);
  box(c, g, b.x, b.z + 3, 17, 14, 115, ["#b9c1b5", "#806f79", "#4b5369"], 91);
  const eye = project(b.x, b.z - 13, 105, g.distance);
  segment(
    c,
    { x: eye.x - 13, y: eye.y },
    { x: eye.x + 13, y: eye.y + 8 },
    "#ff9b8b",
    4,
  );
  const m = project(b.x, b.z - 22, 60, g.distance);
  ellipse(c, m.x, m.y, 11, 13, "#26394b");
  ellipse(c, m.x, m.y, 6, 9, "#ffd2a0");
  label(c, String(b.hp), m.x, m.y - 25, 13, "#fff0ca", "center");
}
export function render(c, g, { hud = true } = {}) {
  c.save();
  c.clearRect(0, 0, W, H);
  const bg = c.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#090e22");
  bg.addColorStop(1, "#172940");
  c.fillStyle = bg;
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 130; i++) {
    const x = (i * 173.17) % W,
      y = (i * 79.3 + g.distance * 0.045) % H;
    ellipse(
      c,
      x,
      y,
      i % 9 ? 1 : 1.7,
      i % 9 ? 1 : 1.7,
      i % 3 ? "#7b91a170" : "#d8dfc6a0",
    );
  }
  const planet = c.createRadialGradient(1060, 680, 5, 1100, 770, 260);
  planet.addColorStop(0, "#527b8560");
  planet.addColorStop(1, "#1b345000");
  c.fillStyle = planet;
  c.fillRect(750, 450, 450, 350);
  if (g.stage !== 1) floor(c, g);
  else {
    for (let i = 0; i < 5; i++) {
      const a = project(0, g.distance + 150 + i * 200, 0, g.distance),
        b = project(320, g.distance + 150 + i * 200, 0, g.distance);
      segment(c, a, b, "#6daeb31b");
    }
  }
  const p = g.player,
    shadow = project(p.x, g.distance, 0, g.distance);
  if (g.stage !== 1) {
    ellipse(c, shadow.x, shadow.y, 28, 11, "#081c2e88");
    segment(c, shadow, project(p.x, g.distance, p.h, g.distance), "#e5c79328");
  }
  const items = g.objects
    .filter(
      (o) =>
        o.alive &&
        o.z > g.distance - 280 &&
        o.z < g.distance + (g.stage === 1 ? 700 : 1400),
    )
    .map((o) => ({ z: o.z, draw: () => object(c, g, o) }));
  if (g.boss) items.push({ z: g.boss.z, draw: () => boss(c, g) });
  if (g.state !== "dying" && g.state !== "over")
    items.push({
      z: g.distance,
      draw: () => {
        c.save();
        if (p.invulnerable > 0)
          c.globalAlpha = 0.45 + Math.sin(g.time * 20) * 0.25;
        ship(c, g, { ...p, z: g.distance });
        c.restore();
      },
    });
  items.sort((a, b) => b.z - a.z);
  for (const item of items) item.draw();
  for (const s of g.shots) {
    const a = project(s.x, s.z, s.h, g.distance),
      b = project(s.x, s.z - 24, s.h, g.distance);
    segment(c, a, b, "#ffe4a0", 3);
  }
  for (const s of g.hostile) {
    const a = project(s.x, s.z, s.h, g.distance),
      b = project(s.x, s.z + 22, s.h, g.distance);
    segment(c, a, b, s.homing ? "#ffbb7b" : "#f59a9a", s.homing ? 5 : 3);
    ellipse(c, a.x, a.y, 3, 3, "#fff1c9");
  }
  for (const e of g.effects) {
    const a = project(e.x, e.z, e.h, g.distance),
      r = e.age * (e.large ? 100 : 55);
    c.save();
    c.globalAlpha = 1 - e.age / 1.1;
    for (let i = 0; i < 7; i++) {
      const angle = i * 2.4;
      ellipse(
        c,
        a.x + Math.cos(angle) * r * 0.6,
        a.y + Math.sin(angle) * r * 0.6,
        r * 0.4 + 4,
        r * 0.35 + 4,
        i % 2 ? "#e78551" : "#f5c77e",
      );
    }
    c.restore();
  }
  if (g.aim && g.state === "playing") {
    const a = project(p.x, g.distance + 170, p.h, g.distance);
    segment(
      c,
      { x: a.x - 6, y: a.y - 6 },
      { x: a.x + 6, y: a.y + 6 },
      "#fff2b5",
      2,
    );
    segment(
      c,
      { x: a.x - 6, y: a.y + 6 },
      { x: a.x + 6, y: a.y - 6 },
      "#fff2b5",
      2,
    );
  }
  if (hud) drawHud(c, g);
  c.restore();
}
function drawHud(c, g) {
  c.fillStyle = "#091325e8";
  c.fillRect(0, 0, W, 91);
  label(c, "ZAXXON", 28, 35, 22, "#f1d3a2");
  label(c, String(g.score).padStart(6, "0"), 28, 68, 25);
  label(c, STAGES[g.stage], 600, 33, 14, "#a8c7ce", "center");
  label(
    c,
    `CIRCUIT ${g.round}   /   ${g.difficulty.toUpperCase()}`,
    600,
    60,
    11,
    "#8b9eaf",
    "center",
  );
  label(c, `SHIPS ${Math.max(0, g.lives)}`, 1168, 35, 15, "#e6c99b", "right");
  label(
    c,
    g.stage === 1 ? `${g.spaceKills} / 20 FIGHTERS` : "WATCH YOUR SHADOW",
    1168,
    63,
    11,
    "#a4bbc6",
    "right",
  );
  c.fillStyle = "#091325dc";
  c.beginPath();
  c.roundRect(26, 128, 86, 292, 10);
  c.fill();
  label(c, "ALT", 69, 153, 12, "#c1dbd9", "center");
  c.fillStyle = "#2e4357";
  c.fillRect(62, 177, 14, 190);
  for (let i = 0; i <= 7; i++) {
    const y = 367 - (i * 190) / 7;
    segment(c, { x: 53, y }, { x: 82, y }, "#8da8ad", 1);
  }
  c.fillStyle = g.player.h < 12 ? "#e99781" : "#bce7dc";
  c.fillRect(64, 367 - (g.player.h / MAX_ALT) * 190, 10, 5);
  label(c, Math.round(g.player.h).toString(), 69, 396, 18, "#e1dbba", "center");
  c.fillStyle = "#091325e8";
  c.fillRect(0, H - 67, W, 67);
  label(c, "FUEL", 30, H - 37, 12, "#b7d4d0");
  c.fillStyle = "#2e4357";
  c.fillRect(90, H - 50, 250, 15);
  c.fillStyle = g.fuel < 20 ? "#f1a075" : "#adc9a1";
  c.fillRect(90, H - 50, (250 * g.fuel) / 100, 15);
  label(c, `${Math.ceil(g.fuel)}%`, 355, H - 37, 13);
  label(
    c,
    "← → STEER   ·   ↓ CLIMB / ↑ DIVE   ·   SPACE FIRE",
    1168,
    H - 33,
    11,
    "#aab9c5",
    "right",
  );
  if (g.noticeAge > 0) {
    c.fillStyle = "#0b1d30d9";
    c.beginPath();
    c.roundRect(360, 107, 480, 47, 8);
    c.fill();
    label(c, g.notice, 600, 137, 18, "#f5d9aa", "center");
  }
  if (g.boss && !g.boss.dead)
    label(
      c,
      g.boss.launched
        ? "MISSILE INBOUND — SHOOT IT!"
        : "SIX HITS ON THE MISSILE · ALT 60",
      690,
      198,
      13,
      "#ffc4a0",
      "center",
    );
}
