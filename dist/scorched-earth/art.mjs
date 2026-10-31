import {
  W,
  H,
  TOP,
  current,
  groundAt,
  occupied,
  clamp,
} from "./model.mjs?v=scorch-launch";
const TAU = Math.PI * 2;
const palettes = {
  desert: {
    sky: ["#162c49", "#526379", "#edb58a"],
    sun: "#ffdfaf",
    rock: [112, 80, 62],
    light: [174, 129, 91],
    cap: "#c8aa74",
    back: ["#5d6573", "#776b71", "#8f7368"],
  },
  alpine: {
    sky: ["#152f49", "#6c95ad", "#d5d8cc"],
    sun: "#fff3d7",
    rock: [66, 78, 84],
    light: [107, 126, 132],
    cap: "#e0e8e6",
    back: ["#66849a", "#7b98a4", "#8da8ab"],
  },
  night: {
    sky: ["#0a1228", "#263349", "#68746c"],
    sun: "#e8e5ce",
    rock: [51, 66, 65],
    light: [84, 112, 97],
    cap: "#92a781",
    back: ["#26354c", "#344653", "#475d62"],
  },
  volcanic: {
    sky: ["#181c30", "#51424e", "#ca7b60"],
    sun: "#f4c68a",
    rock: [66, 51, 51],
    light: [104, 76, 65],
    cap: "#b08264",
    back: ["#3d3543", "#57404b", "#735048"],
  },
};
function hash(x, y, s) {
  let n = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ (s | 0);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x, y, s) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    u = x - ix,
    v = y - iy,
    fx = u * u * (3 - 2 * u),
    fy = v * v * (3 - 2 * v);
  return (
    (hash(ix, iy, s) * (1 - fx) + hash(ix + 1, iy, s) * fx) * (1 - fy) +
    (hash(ix, iy + 1, s) * (1 - fx) + hash(ix + 1, iy + 1, s) * fx) * fy
  );
}
let makeCanvas = (w, h) => {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
};
export function setCanvasFactory(fn) {
  makeCanvas = fn;
}
const cache = new WeakMap();
function terrain(g) {
  let cached = cache.get(g);
  if (!cached || cached.seed !== g.landSeed) {
    const c = makeCanvas(W * 2, H * 2),
      ctx = c.getContext("2d"),
      image = ctx.createImageData(W * 2, H * 2),
      rgb = new Uint8ClampedArray(W * H * 4 * 4),
      p = palettes[g.theme] || palettes.desert;
    for (let yy = 0; yy < H * 2; yy++)
      for (let xx = 0; xx < W * 2; xx++) {
        const x = xx / 2,
          y = yy / 2,
          base = g.surface[x | 0],
          depth = y - base,
          coarse = noise(x * 0.055, y * 0.024, g.landSeed),
          grain = hash(xx, yy, g.landSeed) * 0.13,
          stratum =
            Math.sin(
              y * 0.23 +
                Math.sin(x * 0.025) * 1.2 +
                noise(x * 0.02, y * 0.01, 7) * 3,
            ) * 0.035,
          cracks = noise(x * 0.16 + y * 0.04, y * 0.055, g.landSeed + 3),
          ridge = noise(x * 0.018 - y * 0.009, y * 0.025, 21),
          light = clamp(
            0.24 +
              coarse * 0.45 +
              grain +
              stratum * 2.5 +
              (ridge - 0.5) * 0.42 -
              (Math.abs(cracks - 0.48) < 0.025 ? 0.11 : 0),
            0.05,
            0.95,
          ),
          i = (yy * W * 2 + xx) * 4;
        for (let ch = 0; ch < 3; ch++)
          rgb[i + ch] = p.rock[ch] + (p.light[ch] - p.rock[ch]) * light;
        if (depth < 4 && g.theme === "alpine") {
          for (let ch = 0; ch < 3; ch++)
            rgb[i + ch] = [201, 216, 220][ch] + grain * 90;
        } else if (depth < 2) {
          for (let ch = 0; ch < 3; ch++) rgb[i + ch] *= 1.2;
        }
        rgb[i + 3] = 255;
      }
    cached = { canvas: c, ctx, image, rgb, seed: g.landSeed, version: -1 };
    cache.set(g, cached);
  }
  if (cached.version !== g.terrainVersion) {
    const d = cached.image.data;
    d.set(cached.rgb);
    for (let y = 0; y < H * 2; y++)
      for (let x = 0; x < W * 2; x++) {
        const at = (y * W * 2 + x) * 4;
        if (!g.terrain[(y >> 1) * W + (x >> 1)]) d[at + 3] = 0;
        else if (y > 1 && !g.terrain[((y >> 1) - 1) * W + (x >> 1)]) {
          d[at] = Math.min(255, d[at] * 1.25);
          d[at + 1] = Math.min(255, d[at + 1] * 1.25);
          d[at + 2] = Math.min(255, d[at + 2] * 1.2);
        }
      }
    cached.ctx.putImageData(cached.image, 0, 0);
    cached.version = g.terrainVersion;
  }
  return cached.canvas;
}
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), 0, 0, TAU);
  c.fill();
}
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
function line(c, x, y, x2, y2, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x2, y2);
  c.stroke();
}
function label(c, text, x, y, size, color = "#eceddc", align = "left") {
  c.font = `600 ${size}px system-ui, sans-serif`;
  c.fillStyle = color;
  c.textAlign = align;
  c.fillText(text, x, y);
}
function sky(c, g) {
  const p = palettes[g.theme] || palettes.desert,
    grad = c.createLinearGradient(0, 0, 0, H);
  p.sky.forEach((color, i) => grad.addColorStop(i / 2, color));
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
  if (g.theme === "night")
    for (let i = 0; i < 150; i++) {
      const x = hash(i, 7, g.landSeed) * W,
        y = hash(i, 11, g.landSeed) * 220;
      ellipse(
        c,
        x,
        y,
        0.25 + hash(i, 6, 32) * 0.6,
        0.4,
        `rgba(224,234,230,${0.15 + hash(i, 8, 14) * 0.55})`,
      );
    }
  const sunX = 470,
    sunY = g.theme === "night" ? 65 : 120,
    glow = c.createRadialGradient(sunX, sunY, 2, sunX, sunY, 120);
  glow.addColorStop(0, g.theme === "night" ? "#c4e3ff19" : "#ffce9833");
  glow.addColorStop(1, "#ffce9800");
  c.fillStyle = glow;
  c.fillRect(300, 0, 340, 290);
  ellipse(
    c,
    sunX,
    sunY,
    g.theme === "night" ? 13 : 20,
    g.theme === "night" ? 13 : 20,
    p.sun,
  );
  if (g.theme === "night") {
    ellipse(c, sunX - 6, sunY - 4, 11, 11, "#263349");
  }
  for (let band = 0; band < 3; band++) {
    const points = [[0, H]];
    for (let x = 0; x <= W; x += 3) {
      const n = noise(x * 0.009, band * 7, g.landSeed + 17),
        j = noise(x * 0.04, band * 8, g.landSeed + 65),
        h = 155 + band * 32 + n * 66 + j * 12;
      points.push([x, h]);
    }
    points.push([W, H]);
    path(c, points, p.back[band]);
    if (g.theme === "alpine" && band < 2) {
      for (let x = 3; x < W; x += 7) {
        const n = noise(x * 0.009, band * 7, g.landSeed + 17),
          j = noise(x * 0.04, band * 8, g.landSeed + 65),
          y = 155 + band * 32 + n * 66 + j * 12;
        if (n < 0.35)
          path(
            c,
            [
              [x, y],
              [x + 6, y + 1],
              [x + 2, y + 8],
            ],
            "#c7d8df42",
          );
      }
    }
  }
  // Thin wind-stretched clouds, kept well behind the destructible battlefield.
  for (let i = 0; i < 8; i++) {
    const x =
        ((hash(i, 5, g.landSeed) * 900 + g.time * g.wind * 0.002) % 850) - 100,
      y = 45 + hash(i, 8, g.landSeed) * 75,
      w = 50 + hash(i, 2, 9) * 110;
    c.save();
    c.globalAlpha = g.theme === "night" ? 0.035 : 0.08;
    for (let j = 0; j < 4; j++)
      ellipse(
        c,
        x + j * 18,
        y + Math.sin(j) * 3,
        w * (1 - j * 0.18),
        2 + j,
        "#fff0df",
      );
    c.restore();
  }
}
export function tank(c, t, g, showName = true) {
  if (!t.alive) return;
  const x = t.x,
    y = t.y;
  ellipse(c, x, y + 1, 11, 2, "#10181970");
  if (t.chute) {
    const cy = y - 37;
    c.strokeStyle = "#d7d9c3";
    c.lineWidth = 0.5;
    for (const dx of [-15, -8, 0, 8, 15])
      line(c, x + dx, cy, x + (dx > 0 ? 5 : -5), y - 7, "#dad4bb", 0.5);
    c.beginPath();
    c.arc(x, cy, 16, Math.PI, TAU);
    c.lineTo(x + 16, cy);
    c.quadraticCurveTo(x + 8, cy - 4, x, cy);
    c.quadraticCurveTo(x - 8, cy - 4, x - 16, cy);
    c.fillStyle = t.color;
    c.fill();
    for (const dx of [-8, 0, 8]) line(c, x, cy - 16, x + dx, cy, "#fff7", 0.6);
  }
  c.save();
  c.translate(x, y);
  c.fillStyle = "#182329";
  c.beginPath();
  c.roundRect(-10, -5, 20, 5, 2.4);
  c.fill();
  for (let i = -7; i <= 7; i += 3.5) {
    ellipse(c, i, -2.5, 1.6, 1.6, "#738080");
    ellipse(c, i, -2.5, 0.8, 0.8, "#303e43");
  }
  for (let i = -9; i < 10; i += 2.8)
    line(c, i, -0.6, i + 1.2, -0.6, "#a2a7a0", 0.5);
  const steel = c.createLinearGradient(0, -11, 0, -3);
  steel.addColorStop(0, "#e9e9c2");
  steel.addColorStop(0.12, t.color);
  steel.addColorStop(0.6, t.color);
  steel.addColorStop(1, "#29363c");
  path(
    c,
    [
      [-9, -5],
      [-7, -8],
      [6, -8],
      [9, -5],
      [8, -3],
      [-8, -3],
    ],
    steel,
    "#10232b",
  );
  c.lineWidth = 0.6;
  c.save();
  c.translate(0, -8);
  c.rotate((-t.angle * Math.PI) / 180);
  c.translate(-t.recoil * 1.3, 0);
  line(c, 0, 1, 13, 1, "#15242c", 3.2);
  line(c, 0, -0.2, 13, -0.2, "#c1c8b3", 2);
  line(c, 0, 0.5, 13, 0.5, t.color, 1.5);
  line(c, 12, -1, 12, 1.5, "#26363a", 2);
  c.restore();
  ellipse(c, 0, -8, 5.5, 3.1, steel);
  line(c, -3, -10, 2, -10, "#eff0d0", 0.6);
  ellipse(c, -1, -10.4, 2.2, 0.8, "#425051");
  if (t.energy < 65) {
    path(
      c,
      [
        [-5, -6],
        [-2, -5],
        [0, -7],
        [3, -4],
      ],
      null,
      "#20292b",
    );
    if (t.energy < 30) {
      for (let i = 0; i < 4; i++) {
        const age = (g.time * 0.6 + i * 0.23) % 1;
        ellipse(
          c,
          -5 - age * 3,
          y * 0 - 11 - age * 18,
          1 + age * 3,
          1 + age * 4,
          `rgba(40,42,44,${(1 - age) * 0.45})`,
        );
      }
    }
  }
  c.restore();
  if (t.shield > 0) {
    c.save();
    const r = 23,
      grad = c.createRadialGradient(x, y - 7, 8, x, y - 7, r);
    grad.addColorStop(0, "#74d9e400");
    grad.addColorStop(0.8, "#8bddf011");
    grad.addColorStop(1, t.shieldType === "super" ? "#c49ce377" : "#89dce25a");
    c.fillStyle = grad;
    c.beginPath();
    c.arc(x, y - 7, r, Math.PI, TAU + 0.22);
    c.fill();
    c.strokeStyle = t.shieldType === "super" ? "#d2a5f6aa" : "#b2e5eb9a";
    c.lineWidth = 0.65;
    c.stroke();
    c.restore();
  }
  if (showName) {
    const active =
      g.phase === "defense" ? g.defender === t.id : current(g)?.id === t.id;
    c.save();
    if (active) {
      path(
        c,
        [
          [x - 3, y - 32],
          [x + 3, y - 32],
          [x, y - 28],
        ],
        t.color,
      );
    }
    label(c, t.name, x, y - (t.shield > 0 ? 37 : 21), 6.5, t.color, "center");
    c.fillStyle = "#14252cbb";
    c.fillRect(x - 10, y - 17, 20, 2);
    c.fillStyle = t.energy > 30 ? t.color : "#f08568";
    c.fillRect(x - 10, y - 17, t.energy / 5, 2);
    c.restore();
  }
}
function blast(c, b, g) {
  const age = b.age / b.duration;
  if (b.kind === "laser") {
    c.save();
    c.globalAlpha = 1 - age;
    line(c, b.x, b.y, b.x2, b.y2, "#fa658a44", 8 + b.r * 0.4);
    line(c, b.x, b.y, b.x2, b.y2, "#f672a8", 2);
    line(c, b.x, b.y, b.x2, b.y2, "#fff4ec", 0.7);
    c.restore();
    return;
  }
  if (b.kind === "disrupter") {
    c.save();
    c.globalAlpha = (1 - age) * 0.3;
    line(c, 0, H - age * H, W, H - age * H, "#ccead1", 2);
    c.restore();
    return;
  }
  if (b.kind === "charge") {
    c.save();
    c.translate(b.x, b.y);
    c.rotate(-b.angle);
    const grad = c.createLinearGradient(0, 0, b.r, 0);
    grad.addColorStop(0, "#fcf4d6a0");
    grad.addColorStop(1, "#c8b09a00");
    c.globalAlpha = 1 - age;
    path(
      c,
      [
        [0, 0],
        [b.r, -b.r * 0.5],
        [b.r, b.r * 0.5],
      ],
      grad,
    );
    c.restore();
    return;
  }
  const r = b.r * Math.min(1, age * 4),
    dirt = ["dirt", "riot"].includes(b.kind);
  c.save();
  if (!dirt) {
    c.globalCompositeOperation = "screen";
    const glow = c.createRadialGradient(
      b.x,
      b.y,
      0,
      b.x,
      b.y,
      Math.max(1, r * 1.4),
    );
    glow.addColorStop(0, b.color || "#fff4bd");
    glow.addColorStop(0.2, b.color || "#ffd477");
    glow.addColorStop(0.65, b.color ? b.color + "99" : "#ee713caa");
    glow.addColorStop(1, "#cf3e1000");
    c.globalAlpha = Math.max(0, 1 - age * 1.1);
    c.fillStyle = glow;
    c.fillRect(b.x - r * 1.4, b.y - r * 1.4, r * 2.8, r * 2.8);
  }
  c.globalCompositeOperation = "source-over";
  for (let i = 0; i < 32; i++) {
    const a = hash(i, 1, b.x) * TAU,
      s = 0.3 + hash(i, 2, b.y) * 0.8,
      dist = r * s,
      px = b.x + Math.cos(a) * dist,
      py = b.y + Math.sin(a) * dist + age * age * 28,
      sz = (dirt ? 1.8 : 1) * (1 - age) + 0.25;
    c.globalAlpha = (1 - age) * 0.9;
    c.fillStyle = dirt ? "#c4a37c" : i % 3 ? "#ffbe64" : "#fff1ca";
    c.fillRect(px, py, sz, sz * 0.8);
  }
  if (!dirt)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU,
        rr = r * (0.65 + hash(i, 4, b.x) * 0.25);
      ellipse(
        c,
        b.x + Math.cos(a) * rr * 0.7,
        b.y + Math.sin(a) * rr * 0.6 - age * 15,
        r * 0.16,
        r * 0.13,
        `rgba(61,49,46,${Math.sin(age * Math.PI) * 0.14})`,
      );
    }
  c.restore();
}
export function render(c, g, { hud = true } = {}) {
  c.save();
  c.scale(c.canvas.width / W, c.canvas.height / H);
  sky(c, g);
  if (g.shake) {
    c.translate(
      Math.sin(g.time * 85) * g.shake * 0.35,
      Math.cos(g.time * 76) * g.shake * 0.22,
    );
  }
  c.drawImage(terrain(g), 0, 0, W, H);
  // A thin highlight follows the *current* surface, including every crater.
  c.strokeStyle = g.theme === "alpine" ? "#e1ece67a" : "#ddc2954a";
  c.lineWidth = 0.45;
  c.beginPath();
  for (let x = 0; x < W; x++) {
    const y = groundAt(g, x);
    x ? c.lineTo(x, y) : c.moveTo(x, y);
  }
  c.stroke();
  for (const trace of g.traces) {
    c.strokeStyle = trace.color + "80";
    c.lineWidth = 0.7;
    c.beginPath();
    trace.points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
  }
  for (const t of g.tanks) tank(c, t, g);
  // Added dirt covers a buried tank, just as terrain covers the projectile.
  const buried = g.tanks.filter((t) => t.alive && occupied(g, t.x, t.y - 8));
  if (buried.length) {
    for (const t of buried) {
      c.save();
      c.beginPath();
      c.rect(t.x - 15, t.y - 24, 30, 28);
      c.clip();
      c.drawImage(terrain(g), 0, 0, W, H);
      c.restore();
      label(c, "BURIED", t.x, t.y - 28, 5.5, t.color, "center");
    }
  }
  for (const f of g.fires) {
    const life = 1 - f.age / f.life;
    ellipse(c, f.x, f.y, 2.6, 1.2, `rgba(255,161,55,${life})`);
    const flicker = Math.sin(g.time * 30 + f.x) * 1.5;
    path(
      c,
      [
        [f.x - 2, f.y],
        [f.x - 1, f.y - 5 - flicker],
        [f.x + 0.5, f.y - 3],
        [f.x + 2, f.y],
      ],
      f.hot ? "#fff0bccc" : "#ffab43bb",
    );
  }
  for (const b of g.burrowers) {
    ellipse(c, b.x, b.y, 2, 2, "#e0b26c");
  }
  for (const p of g.projectiles) {
    const trail = p.trail.slice(-10);
    c.strokeStyle = (p.color || g.tanks[p.owner].color) + "80";
    c.lineWidth = 0.9;
    c.beginPath();
    trail.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.stroke();
    if (p.y < 12) {
      path(
        c,
        [
          [p.x - 3, 17],
          [p.x + 3, 17],
          [p.x, 12],
        ],
        g.tanks[p.owner].color,
      );
      label(c, `${Math.round(-p.y)} ↑`, p.x, 26, 5.5, "#e8e6d2", "center");
    } else {
      ellipse(c, p.x, p.y, 3.5, 3.5, "#ffe9aa15");
      ellipse(c, p.x, p.y, p.rolling ? 2 : 1.5, p.rolling ? 2 : 1.5, "#fff0c5");
    }
  }
  for (const b of g.blasts) blast(c, b, g);
  const wallColors = {
    concrete: "#e7e8dc",
    rubber: "#ee8072",
    padded: "#99c786",
    spring: "#88e2e4",
    wrap: "#edd16f",
  };
  if (wallColors[g.config.walls]) {
    c.strokeStyle = wallColors[g.config.walls];
    c.lineWidth = 1.5;
    c.strokeRect(0.75, TOP, W - 1.5, H - TOP);
  }
  if (hud) {
    c.fillStyle = "#101d2b80";
    c.fillRect(0, 0, W, 30);
    label(c, `ROUND ${Math.max(1, g.round)} / ${g.config.rounds}`, 15, 18, 7.5);
    const wind = g.wind
      ? `${g.wind < 0 ? "←" : "→"} ${Math.abs(g.wind)}`
      : "CALM";
    label(c, `WIND  ${wind}`, W - 15, 18, 8, "#c5e1e7", "right");
    const t = current(g);
    if (t) {
      label(
        c,
        g.phase === "flight"
          ? `${t.name} · shot in flight`
          : g.phase === "settle"
            ? "Terrain settling"
            : g.phase === "aim"
              ? `${t.name}${t.human ? " · your turn" : " · aiming"}`
              : "",
        W / 2,
        18,
        8,
        t.color,
        "center",
      );
    }
    if (["flight", "settle"].includes(g.phase)) {
      const m = g.messages.at(-1);
      if (m) {
        c.fillStyle = "#12212caa";
        c.fillRect(W / 2 - 110, H - 27, 220, 17);
        label(c, m.text, W / 2, H - 15, 6.5, "#e8e5d0", "center");
      }
    }
  }
  c.restore();
}
