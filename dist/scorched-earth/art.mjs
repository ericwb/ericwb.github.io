import {
  W,
  H,
  TOP,
  current,
  groundAt,
  occupied,
  clamp,
} from "./model.mjs?v=talking-tanks";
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
          grain = hash(xx, yy, g.landSeed) * 0.15,
          seam = Math.sin(
            y * 0.31 +
              Math.sin(x * 0.02) * 2 +
              noise(x * 0.014, y * 0.01, g.landSeed + 91) * 4,
          ),
          strata = seam > 0.94 ? -0.09 : seam < -0.95 ? 0.07 : 0,
          fractures = noise(x * 0.11 - y * 0.015, y * 0.09, g.landSeed + 3),
          ridge = noise(x * 0.018 - y * 0.009, y * 0.025, 21),
          pebbles = hash(xx >> 2, yy >> 2, g.landSeed + 75),
          light = clamp(
            0.38 +
              coarse * 0.26 +
              grain +
              strata +
              (ridge - 0.5) * 0.18 -
              (Math.abs(fractures - 0.52) < 0.012 ? 0.19 : 0) +
              (pebbles > 0.984 ? 0.19 : pebbles < 0.014 ? -0.12 : 0),
            0.05,
            0.95,
          ),
          i = (yy * W * 2 + xx) * 4;
        for (let ch = 0; ch < 3; ch++)
          rgb[i + ch] = p.rock[ch] + (p.light[ch] - p.rock[ch]) * light;
        const cap =
          depth <
          (g.theme === "alpine"
            ? 3 + noise(x * 0.08, y * 0.12, g.landSeed + 4) * 3
            : 1.4);
        if (cap && g.theme === "alpine") {
          for (let ch = 0; ch < 3; ch++)
            rgb[i + ch] = [209, 218, 214][ch] + grain * 35;
        } else if (cap && g.theme === "night") {
          for (let ch = 0; ch < 3; ch++)
            rgb[i + ch] = [63, 91, 62][ch] + grain * 32;
        } else if (cap && g.theme === "desert") {
          for (let ch = 0; ch < 3; ch++)
            rgb[i + ch] = [180, 141, 102][ch] + grain * 30;
        } else if (
          g.theme === "volcanic" &&
          fractures > 0.86 &&
          fractures < 0.875 &&
          depth > 3 &&
          depth < 55
        ) {
          rgb[i] = Math.min(255, rgb[i] + 23);
          rgb[i + 1] = Math.min(255, rgb[i + 1] + 7);
        }
        rgb[i + 3] = 255;
      }
    cached = { canvas: c, ctx, image, rgb, seed: g.landSeed, version: -1 };
    cache.set(g, cached);
  }
  const fx = effects.get(g),
    serial = fx?.scorchSerial ?? 0;
  if (cached.version !== g.terrainVersion || cached.scorch !== serial) {
    // Blackened, irregular char around new explosion craters is painted
    // into the base colours once, so old scorches cost nothing later.
    const base = cached.rgb;
    for (const sc of fx?.scorches || []) {
      if (sc.id <= (cached.baked || 0)) continue;
      const reach = sc.r + 7,
        x0 = Math.max(0, Math.floor((sc.x - reach) * 2)),
        x1 = Math.min(W * 2 - 1, Math.ceil((sc.x + reach) * 2)),
        y0 = Math.max(0, Math.floor((sc.y - reach) * 2)),
        y1 = Math.min(H * 2 - 1, Math.ceil((sc.y + reach) * 2));
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const band = Math.hypot(x / 2 - sc.x, y / 2 - sc.y) - sc.r;
          if (band < -4 || band > 7) continue;
          const at = (y * W * 2 + x) * 4,
            ragged = 0.6 + noise(x * 0.35, y * 0.35, sc.r | 0) * 0.8,
            k = clamp(0.5 * ragged * (band < 0 ? 1 : 1 - band / 7), 0, 0.62);
          base[at] = base[at] * (1 - k) + 26 * k;
          base[at + 1] = base[at + 1] * (1 - k) + 20 * k;
          base[at + 2] = base[at + 2] * (1 - k) + 18 * k;
        }
    }
    cached.baked = serial;
    const d = cached.image.data;
    d.set(cached.rgb);
    const exposed = new Int16Array(W),
      lightMap = new Float32Array(W * H),
      T = g.terrain,
      // Running distances (in pixels) to open air straight up, up-right and
      // to the left; one pass each keeps rebuilds cheap after every crater.
      up = new Uint8Array(W * H),
      diag = new Uint8Array(W * H),
      left = new Uint8Array(W * H);
    for (let x = 0; x < W; x++) exposed[x] = groundAt(g, x);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!T[i]) continue;
        up[i] = y && T[i - W] ? Math.min(99, up[i - W] + 1) : 1;
        diag[i] =
          y && x < W - 1 && T[i - W + 1] ? Math.min(99, diag[i - W + 1] + 1) : 1;
        left[i] = x ? (T[i - 1] ? Math.min(99, left[i - 1] + 1) : 1) : 99;
      }
    // Earth with open air toward the sun (upper right) is lit, faces with air
    // only on the shadow side fall into shade, deeper earth sits in its own
    // shadow and cave roofs are dark.
    for (let y = TOP; y < H; y++)
      for (let x = 0; x < W; x++) {
        const i = y * W + x;
        if (!T[i]) continue;
        let f = 1;
        const sun = Math.min(up[i] * 1.1, diag[i] * 1.3);
        if (sun <= 6) f += 0.17 * (1 - (sun - 1) / 6);
        if (left[i] <= 5) f -= 0.24 * (1 - (left[i] - 1) / 5);
        f *= 1 - 0.24 * Math.min(1, (y - exposed[x]) / 170);
        if (y < H - 1 && !T[i + W]) f *= 0.7;
        else if (y > exposed[x] && up[i] === 1) f *= 0.84;
        lightMap[i] = f;
      }
    for (let y = 0; y < H * 2; y++)
      for (let x = 0; x < W * 2; x++) {
        const at = (y * W * 2 + x) * 4;
        if (!g.terrain[(y >> 1) * W + (x >> 1)]) d[at + 3] = 0;
        else {
          const xx = x >> 1,
            yy = y >> 1,
            depth = yy - exposed[xx];
          if (depth < 3 && g.theme === "alpine") {
            d[at] = 209;
            d[at + 1] = 218;
            d[at + 2] = 214;
          } else if (depth < 2 && g.theme === "night") {
            d[at] = 65;
            d[at + 1] = 91;
            d[at + 2] = 62;
          } else if (depth < 1) {
            d[at] = Math.min(255, d[at] * 1.16);
            d[at + 1] = Math.min(255, d[at + 1] * 1.13);
            d[at + 2] = Math.min(255, d[at + 2] * 1.1);
          }
          const f = lightMap[yy * W + xx];
          if (f !== 1) {
            d[at] *= f;
            d[at + 1] *= f;
            d[at + 2] *= f;
          }
        }
      }
    cached.ctx.putImageData(cached.image, 0, 0);
    cached.version = g.terrainVersion;
    cached.scorch = serial;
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
  if (g.theme === "night") {
    ellipse(c, sunX, sunY, 13, 13, p.sun);
    // Faint maria on the lit limb, then the earthshine-shadowed disc.
    ellipse(c, sunX + 6, sunY + 3, 2.4, 1.8, "#c9c6ae");
    ellipse(c, sunX + 4, sunY - 6, 1.6, 1.3, "#d2cfb8");
    ellipse(c, sunX - 6, sunY - 4, 11, 11, "#263349");
  } else {
    // Wide bloom, then a disc with soft limb darkening.
    const bloom = c.createRadialGradient(sunX, sunY, 14, sunX, sunY, 60);
    bloom.addColorStop(0, p.sun + "55");
    bloom.addColorStop(1, p.sun + "00");
    c.fillStyle = bloom;
    c.fillRect(sunX - 60, sunY - 60, 120, 120);
    const disc = c.createRadialGradient(sunX - 3, sunY - 3, 2, sunX, sunY, 20);
    disc.addColorStop(0, "#fffdf4");
    disc.addColorStop(0.6, p.sun);
    disc.addColorStop(0.92, p.sun + "f0");
    disc.addColorStop(1, p.sun + "00");
    c.fillStyle = disc;
    c.beginPath();
    c.arc(sunX, sunY, 20, 0, TAU);
    c.fill();
  }
  // Three distant ridges share one terrain vocabulary, but atmospheric
  // perspective reduces contrast and detail with distance.
  for (let band = 0; band < 3; band++) {
    const heights = [];
    for (let x = 0; x <= W; x += 2) {
      const n = noise(x * 0.009, band * 7, g.landSeed + 17),
        j = noise(x * 0.04, band * 8, g.landSeed + 65);
      heights.push([x, 155 + band * 32 + n * 66 + j * 12]);
    }
    const shape = [[0, H], ...heights, [W, H]];
    const shade = c.createLinearGradient(0, 130 + band * 34, 0, H);
    shade.addColorStop(0, p.back[band]);
    shade.addColorStop(
      1,
      g.theme === "night"
        ? ["#182835", "#213b3c", "#263e38"][band]
        : g.theme === "alpine"
          ? ["#5c778c", "#627c86", "#6a8389"][band]
          : g.theme === "volcanic"
            ? ["#3b303e", "#4c3541", "#624348"][band]
            : ["#596272", "#6c6470", "#806964"][band],
    );
    path(c, shape, shade);
    c.save();
    c.beginPath();
    heights.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
    c.lineTo(W, H);
    c.lineTo(0, H);
    c.clip();
    // Lighting follows the same slopes as the silhouettes. Short broken
    // contours read as erosion rather than repeating geometric marks.
    for (let i = 5; i < heights.length - 5; i += 4) {
      const [x, y] = heights[i],
        flank = heights[i + 2][1] - heights[i - 2][1],
        length = 7 + hash(i, band, g.landSeed) * 15;
      if (hash(i, band + 8, g.landSeed) < 0.43) continue;
      line(
        c,
        x,
        y + 2,
        x + Math.sign(flank || 1) * length,
        y + 5 + length * 0.42,
        g.theme === "alpine"
          ? "#dce7e61c"
          : g.theme === "night"
            ? "#95aeba14"
            : "#e7c6aa19",
        0.55,
      );
      if (g.theme === "alpine" && band < 2 && y < 205 && flank < 0)
        line(
          c,
          x,
          y + 1,
          x + length * 0.35,
          y + length * 0.56,
          "#e4edf236",
          1.4,
        );
    }
    c.restore();
    // Pale haze settles into the valleys, separating the near landscape.
    if (band === 2) {
      const haze = c.createLinearGradient(0, 195, 0, 335);
      haze.addColorStop(0, "#f7dcc000");
      haze.addColorStop(1, g.theme === "night" ? "#85ad9e0a" : "#f7dcc014");
      c.fillStyle = haze;
      c.fillRect(0, 195, W, 140);
    }
  }
  // Soft cumulus drift with the wind: shaded undersides, sunlit tops.
  const tint = {
      desert: ["255,228,204", "118,108,128"],
      alpine: ["246,249,250", "126,146,164"],
      night: ["128,144,170", "40,52,74"],
      volcanic: ["196,150,142", "70,52,64"],
    }[g.theme] || ["246,240,232", "120,120,136"],
    lit = puffSprite("cloud-lit-" + g.theme, tint[0]),
    shade = puffSprite("cloud-shade-" + g.theme, tint[1]),
    strength = g.theme === "night" ? 0.35 : g.theme === "volcanic" ? 0.6 : 0.75;
  c.save();
  for (let i = 0; i < 6; i++) {
    const span = 70 + hash(i, 2, g.landSeed) * 90,
      x =
        ((((hash(i, 5, g.landSeed) * 900 + g.time * g.wind * 0.01) % 900) +
          900) %
          900) -
        130,
      y = 46 + hash(i, 8, g.landSeed) * 70,
      lumps = Math.round(span / 8);
    for (const [img, dy, alpha] of [
      [shade, 3, 0.55],
      [lit, 0, 0.8],
    ]) {
      c.globalAlpha = alpha * strength;
      for (let j = 0; j < lumps; j++) {
        const u = j / (lumps - 1),
          px = x + u * span,
          // Taller in the middle, flatter at the ends: a cumulus profile.
          rr = (10 + Math.sin(u * Math.PI) * 12) * (0.8 + hash(i, j, 41) * 0.4),
          py = y - Math.sin(u * Math.PI) * 6 + hash(j, i, 77) * 3;
        c.drawImage(img, px - rr, py - rr + dy, rr * 2, rr * 1.5);
      }
    }
  }
  c.restore();
}
export function tank(c, t, g, showName = true) {
  if (!t.alive) return;
  const x = t.x,
    y = t.y,
    type = t.tankType || "battle";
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
  // A low armored hull, articulated gun and layered running gear, all at
  // the same world scale as the collision body and projectile muzzle.
  const rgb = t.color.match(/[0-9a-f]{2}/gi).map((v) => parseInt(v, 16));
  const paint = (light = 1) =>
    `rgb(${rgb.map((v, i) => Math.round(Math.min(255, (v * 0.44 + [69, 75, 65][i] * 0.56) * light))).join(",")})`;
  if (type !== "emplacement") {
    const metal = c.createLinearGradient(0, -6, 0, 0);
    metal.addColorStop(0, "#61655d");
    metal.addColorStop(0.35, "#222927");
    metal.addColorStop(1, "#101717");
    c.lineWidth = 0.35;
    // The far track is visible above the near tread, behind the hull.
    path(
      c,
      [
        [-10, -5.3],
        [-8.5, -7],
        [8, -7],
        [10.4, -5.1],
        [9, -2],
        [-9, -2],
      ],
      "#333c36",
      "#111917",
    );
    c.fillStyle = metal;
    c.beginPath();
    c.roundRect(-10.7, -5.1, 21.4, 5.2, 2.3);
    c.fill();
    c.strokeStyle = "#111816";
    c.stroke();
    // Six separate rubber-rimmed road wheels, hub caps and suspension arms.
    for (let i = 0; i < 6; i++) {
      const wx = -7.5 + i * 3;
      line(c, wx - 0.7, -4.4, wx, -2.5, "#a5a593", 0.48);
      ellipse(c, wx, -2.5, 1.45, 1.65, "#111817");
      ellipse(c, wx, -2.55, 1.13, 1.27, "#74796c");
      ellipse(c, wx, -2.45, 0.83, 0.97, paint(0.78));
      ellipse(c, wx, -2.5, 0.3, 0.35, "#a8aa94");
    }
    for (const side of [-1, 1]) {
      ellipse(c, side * 9, -3.1, 1.15, 1.25, "#181e1b");
      ellipse(c, side * 9, -3.1, 0.7, 0.8, "#808273");
      ellipse(c, side * 9, -3.1, 0.25, 0.3, "#252e26");
    }
    // Individual steel shoes wrap around the sprockets, rather than zigzag wheels.
    for (let i = -8.5; i < 9; i += 1.35) {
      line(c, i, -0.35, i + 0.8, -0.35, "#8b8875", 0.38);
      line(c, i, -4.85, i + 0.75, -4.85, "#7d806e", 0.3);
    }
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++) {
        const a = -1.1 + i * 0.7;
        line(
          c,
          side * (9.1 + Math.cos(a) * 1.3),
          -2.6 + Math.sin(a) * 1.9,
          side * (9.1 + Math.cos(a) * 1.7),
          -2.6 + Math.sin(a) * 2.1,
          "#858371",
          0.3,
        );
      }
    c.save();
    c.scale(t.angle > 90 ? -1 : 1, 1);
    const armor = c.createLinearGradient(0, -8, 0, -3.6);
    armor.addColorStop(0, paint(1.26));
    armor.addColorStop(0.3, paint());
    armor.addColorStop(1, paint(0.62));
    c.lineWidth = 0.28;
    path(
      c,
      [
        [-10, -5.7],
        [-8.5, -7.3],
        [6.2, -7.3],
        [10.5, -5.4],
        [9.5, -3.9],
        [-9.5, -3.9],
      ],
      armor,
      "#202b24",
    );
    // Sloped glacis, engine deck and fender overhang.
    path(
      c,
      [
        [-8.5, -7.3],
        [-6.6, -8.1],
        [5.6, -8.1],
        [10.5, -5.4],
        [6.2, -7.3],
      ],
      paint(1.32),
    );
    path(
      c,
      [
        [6.2, -7.3],
        [10.5, -5.4],
        [9.5, -3.9],
        [7.7, -4.2],
      ],
      paint(0.85),
    );
    line(c, -10.5, -5.25, 10, -5.25, paint(1.6), 0.3);
    // Segmented side skirts with hinges, bolts, scratches and a recognition panel.
    for (let i = 0; i < (type === "classic" ? 0 : 5); i++) {
      const sx = -8.7 + i * 3.2;
      path(
        c,
        [
          [sx, -5.6],
          [sx + 2.9, -5.6],
          [sx + 2.5, -3.65],
          [sx, -3.8],
        ],
        paint(i % 2 ? 0.92 : 0.99),
        "#29342b",
      );
      ellipse(c, sx + 0.4, -5.25, 0.14, 0.14, "#c6bd9b");
      line(c, sx + 0.6, -4.2, sx + 1.2, -4.35, "#c1b18a65", 0.16);
    }
    c.fillStyle = t.color;
    c.fillRect(-2.4, -5.35, 2.6, 1.35);
    line(c, -1.1, -5.3, -1.1, -4.1, "#e1ddbd", 0.4);
    for (let i = 0; i < 5; i++)
      line(c, -7.6 + i * 0.55, -7.55, -7.2 + i * 0.55, -7.15, "#26312a", 0.25);
    // Stowage box, exhaust and a restrained whip antenna.
    path(
      c,
      [
        [-9, -7.1],
        [-9, -8.3],
        [-6.9, -8.3],
        [-6.7, -7.3],
      ],
      paint(0.7),
      "#253027",
    );
    line(c, -10, -5.9, -9, -5.9, "#101816", 0.8);
    line(c, -4.1, -9.3, -4.5, -15, "#252f29", 0.22);
    line(c, -4.5, -15, -4.4, -16.4, "#b4b6a0", 0.17);
    c.restore();
  } else {
    const concrete = c.createLinearGradient(0, -7, 0, 0);
    concrete.addColorStop(0, "#a4a491");
    concrete.addColorStop(1, "#535e55");
    c.lineWidth = 0.3;
    path(
      c,
      [
        [-10, 0],
        [-8, -5.7],
        [-5.5, -7],
        [5.5, -7],
        [8, -5.7],
        [10, 0],
      ],
      concrete,
      "#29352d",
    );
    path(
      c,
      [
        [-8, -5.7],
        [-5.5, -7],
        [5.5, -7],
        [8, -5.7],
      ],
      "#b6b49e",
    );
    for (let i = -7; i < 8; i += 2.5)
      line(c, i, -4.8, i + 0.7, -0.5, "#36473c70", 0.25);
    line(c, -9, -0.7, 9, -0.7, "#29382e", 0.7);
    c.fillStyle = t.color;
    c.fillRect(-2, -4.3, 4, 1.3);
  }
  // The gun rotates about the real firing pivot; a shaded round tube with
  // a thicker mantlet, thermal sleeve and dark open muzzle.
  c.save();
  c.translate(0, -7);
  c.rotate((-t.angle * Math.PI) / 180);
  c.translate(-t.recoil * 1.2, 0);
  const gun = c.createLinearGradient(0, -0.65, 0, 0.65);
  gun.addColorStop(0, "#bec1aa");
  gun.addColorStop(0.28, paint(1.35));
  gun.addColorStop(0.7, paint(0.83));
  gun.addColorStop(1, "#26322b");
  c.fillStyle = gun;
  c.fillRect(2, -0.64, 9, 1.28);
  c.fillRect(4.8, -0.88, 2.3, 1.76);
  line(c, 5, -0.8, 5, 0.8, "#b5b69e", 0.2);
  line(c, 7, -0.7, 7, 0.7, "#27372b", 0.3);
  c.fillStyle = paint(0.55);
  c.fillRect(10.5, -0.79, 0.7, 1.58);
  line(c, 11.15, -0.48, 11.15, 0.48, "#0b1210", 0.36);
  c.restore();
  c.save();
  c.scale(t.angle > 90 ? -1 : 1, 1);
  if (type === "classic") {
    const cast = c.createRadialGradient(-1, -10.7, 0.3, 0, -8, 5.5);
    cast.addColorStop(0, paint(1.55));
    cast.addColorStop(0.55, paint());
    cast.addColorStop(1, paint(0.55));
    c.beginPath();
    c.moveTo(-5.6, -7.5);
    c.quadraticCurveTo(-5.6, -11.6, -0.5, -11.9);
    c.quadraticCurveTo(4.5, -11.6, 4.6, -7.7);
    c.lineTo(2.8, -7.2);
    c.lineTo(-4.3, -7.2);
    c.closePath();
    c.fillStyle = cast;
    c.fill();
    path(
      c,
      [
        [2.8, -9.5],
        [4.7, -9.1],
        [4.7, -7.2],
        [2.8, -7.2],
      ],
      paint(0.85),
      "#28372c",
    );
    ellipse(c, -1.4, -11.5, 1.6, 0.6, paint(0.7));
    ellipse(c, -1.4, -11.8, 1.5, 0.4, paint(1.4));
    c.fillStyle = t.color;
    c.fillRect(-3.4, -9.2, 1.3, 1);
    for (const xx of [-3, -1, 1]) ellipse(c, xx, -7.4, 0.14, 0.14, "#c3c1a1");
  } else if (type === "destroyer") {
    path(
      c,
      [
        [-7, -7.1],
        [-5.5, -10],
        [1.8, -10],
        [5.6, -7.3],
        [4.8, -5.8],
        [-6, -5.8],
      ],
      paint(0.92),
      "#24342a",
    );
    path(
      c,
      [
        [-5.5, -10],
        [-3.7, -11],
        [1, -11],
        [1.8, -10],
      ],
      paint(1.5),
    );
    path(
      c,
      [
        [1, -11],
        [1.8, -10],
        [5.6, -7.3],
        [4.8, -5.8],
        [3.1, -7.2],
      ],
      paint(1.18),
    );
    c.fillStyle = "#17241d";
    c.fillRect(-3.5, -9.4, 2.5, 0.7);
    line(c, -3.3, -9.3, -1.3, -9.3, "#8ca9a1", 0.2);
    c.fillStyle = t.color;
    c.fillRect(-5.8, -7.9, 1.3, 1);
    for (let i = 0; i < 3; i++)
      line(c, -5 + i, -6.9, -4.5 + i, -6.9, "#c4bd9c", 0.15);
  } else if (type === "emplacement") {
    ellipse(c, 0, -6.4, 3.9, 0.6, "#26372c");
    path(
      c,
      [
        [-3.8, -6.5],
        [-3.2, -10.7],
        [1.8, -11.3],
        [4.6, -8.2],
        [3.7, -6.5],
      ],
      paint(),
      "#24332a",
    );
    path(
      c,
      [
        [-3.2, -10.7],
        [-2, -11.8],
        [1, -11.8],
        [1.8, -11.3],
      ],
      paint(1.5),
    );
    path(
      c,
      [
        [1.8, -11.3],
        [4.6, -8.2],
        [3.7, -6.5],
        [2.5, -8.3],
      ],
      paint(0.7),
    );
    line(c, -2.8, -8.3, 1.4, -8.3, paint(1.5), 0.3);
    c.fillStyle = t.color;
    c.fillRect(-2.8, -9.7, 1.3, 1);
  } else {
    // A faceted cast turret with a visible roof plane, cupola and optics.
    ellipse(c, 0, -7.1, 4.4, 0.4, "#202d24");
    const turret = c.createLinearGradient(0, -11, 0, -7);
    turret.addColorStop(0, paint(1.38));
    turret.addColorStop(0.35, paint(1.07));
    turret.addColorStop(1, paint(0.68));
    path(
      c,
      [
        [-5, -8],
        [-4.6, -10.1],
        [-1.8, -11.1],
        [2.9, -10.8],
        [4.9, -8.6],
        [3.5, -7.2],
        [-3.9, -7.2],
      ],
      turret,
      "#263229",
    );
    path(
      c,
      [
        [-4.6, -10.1],
        [-1.8, -11.1],
        [2.9, -10.8],
        [3.8, -9.9],
        [-1, -10.1],
      ],
      paint(1.5),
    );
    path(
      c,
      [
        [2.9, -9.7],
        [4.6, -9],
        [4.6, -7.5],
        [3.3, -7.3],
      ],
      paint(0.8),
    );
    line(c, -4.1, -8.5, 1.9, -8.5, paint(0.58), 0.22);
    ellipse(c, -1.4, -11.1, 1.8, 0.62, paint(0.7));
    ellipse(c, -1.4, -11.4, 1.65, 0.48, paint(1.38));
    c.fillStyle = "#172728";
    c.fillRect(0.8, -11.55, 0.9, 0.7);
    line(c, 0.9, -11.45, 1.5, -11.45, "#9eccc5", 0.2);
    c.fillStyle = t.color;
    c.fillRect(-3.6, -9.4, 1, 0.85);
    for (const xx of [-3.5, -0.5, 1.5])
      ellipse(c, xx, -7.9, 0.15, 0.15, "#b4b39a");
  }
  c.restore();
  // Fine, fixed paint wear breaks up pristine armor without flickering.
  c.save();
  c.beginPath();
  c.rect(-8.5, -5.4, 16, 1.4);
  c.rect(-3.7, -9.5, 6.7, 1.7);
  c.clip();
  for (let i = 0; i < 38; i++) {
    const sx = hash(i, 1, t.id + 83) * 18 - 9;
    const sy = hash(i, 2, t.id + 83) * 7 - 10.5;
    line(
      c,
      sx,
      sy,
      sx + 0.15 + hash(i, 3, 45) * 0.55,
      sy - 0.1,
      i % 3 ? "#18271f55" : "#d3c49d65",
      0.12,
    );
  }
  c.restore();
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
    c.arc(x, y - 7, r, 0, TAU);
    c.fill();
    c.strokeStyle = t.shieldType === "super" ? "#d2a5f6aa" : "#b2e5eb9a";
    c.lineWidth = 0.65;
    c.stroke();
    // The shield is a sphere. Dirt hides the portions it occupies, while
    // craters and tunnels reveal the lower arc as they open underneath it.
    c.beginPath();
    c.arc(x, y - 7, r + 2, 0, TAU);
    c.clip();
    c.drawImage(terrain(g), 0, 0, W, H);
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
  // Earth-moving blasts are drawn entirely as dust and clods by the effects
  // layer; explosive ones get a brief white-hot core under the fireball.
  if (["dirt", "riot"].includes(b.kind)) return;
  const heat = Math.max(0, 1 - age * 3.2) * 0.85;
  if (heat <= 0) return;
  const r = Math.max(1, b.r * (0.3 + 0.4 * Math.min(1, age * 7)));
  const mid =
    b.color && b.kind !== "death"
      ? b.color.slice(0, 7) +
        Math.round(heat * 200)
          .toString(16)
          .padStart(2, "0")
      : `rgba(255,214,138,${heat * 0.85})`;
  c.save();
  c.globalCompositeOperation = "lighter";
  const core = c.createRadialGradient(b.x, b.y, 0, b.x, b.y, r);
  core.addColorStop(0, `rgba(255,252,236,${heat})`);
  core.addColorStop(0.35, mid);
  core.addColorStop(1, "rgba(255,110,40,0)");
  c.fillStyle = core;
  c.fillRect(b.x - r, b.y - r, r * 2, r * 2);
  c.restore();
}
// Comic-style speech bubble above a tank; follows it while it is alive.
function speech(c, s, g) {
  const t = g.tanks[s.tank],
    tx = t?.alive ? t.x : s.x,
    ty = t?.alive ? t.y : s.y,
    left = s.until - g.time,
    fade = clamp(left / 0.4, 0, 1),
    pop = clamp((2.6 - left) / 0.12, 0, 1),
    size = 6.2;
  c.save();
  c.globalAlpha = fade;
  c.font = `600 ${size}px system-ui, sans-serif`;
  const textW = c.measureText(s.text)?.width ?? s.text.length * size * 0.5,
    w = textW + 10,
    h = 13,
    // Lift above a deployed parachute so the canopy stays visible.
    lift = t?.alive && t.chute ? 54 : 37,
    y = Math.max(TOP + 16, ty - lift - h),
    x = clamp(tx - w / 2, 3, W - w - 3),
    tip = clamp(tx, x + 5, x + w - 5),
    below = y + h > ty - 12,
    r = 4;
  c.translate(tx, y + h);
  c.scale(0.6 + 0.4 * pop, 0.6 + 0.4 * pop);
  c.translate(-tx, -(y + h));
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  if (!below) {
    c.lineTo(tip + 3, y + h);
    c.lineTo(tip, y + h + 5);
    c.lineTo(tip - 3, y + h);
  }
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
  c.fillStyle = s.kind === "death" ? "#2a1d1cee" : "#f6f1dfee";
  c.fill();
  c.strokeStyle = t?.color || "#e8e6d2";
  c.lineWidth = 0.9;
  c.stroke();
  label(
    c,
    s.text,
    x + w / 2,
    y + 9,
    size,
    s.kind === "death" ? "#f0d9c4" : "#1d2328",
    "center",
  );
  c.restore();
}
// ---------------------------------------------------------------------------
// Visual-only effects: fireballs, smoke, flying earth, sparks, muzzle flashes
// and scorched ground. They live outside the game model and use their own
// randomness, so battles stay deterministic.
const effects = new WeakMap(),
  sprites = new Map();
const rnd = (a, b) => a + (b - a) * Math.random();
// Soft, lumpy puff textures. Several offset blobs per sprite keep smoke and
// cloud edges irregular instead of perfectly round.
function puffSprite(key, rgb, lumps = 7) {
  let s = sprites.get(key);
  if (s) return s;
  s = makeCanvas(64, 64);
  const x = s.getContext("2d");
  for (let i = 0; i <= lumps; i++) {
    const a = hash(i, 3, key.length) * TAU,
      d = i ? 7 + hash(i, 4, 9) * 9 : 0,
      cx = 32 + Math.cos(a) * d,
      cy = 32 + Math.sin(a) * d * 0.8,
      r = i ? 12 + hash(i, 5, 2) * 8 : 24,
      grad = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, `rgba(${rgb},${i ? 0.42 : 0.7})`);
    grad.addColorStop(0.55, `rgba(${rgb},${i ? 0.22 : 0.32})`);
    grad.addColorStop(1, `rgba(${rgb},0)`);
    x.fillStyle = grad;
    x.fillRect(0, 0, 64, 64);
  }
  sprites.set(key, s);
  return s;
}
function fireSprite(key, stops) {
  let s = sprites.get(key);
  if (s) return s;
  s = makeCanvas(64, 64);
  const x = s.getContext("2d"),
    grad = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  for (const [at, color] of stops) grad.addColorStop(at, color);
  x.fillStyle = grad;
  x.fillRect(0, 0, 64, 64);
  sprites.set(key, s);
  return s;
}
const hotFire = () =>
  fireSprite("fire-hot", [
    [0, "rgba(255,244,206,1)"],
    [0.22, "rgba(255,206,112,0.95)"],
    [0.55, "rgba(246,128,44,0.55)"],
    [1, "rgba(170,44,12,0)"],
  ]);
const ember = () =>
  fireSprite("fire-ember", [
    [0, "rgba(214,86,34,0.8)"],
    [0.5, "rgba(130,40,22,0.45)"],
    [1, "rgba(60,22,18,0)"],
  ]);
function effectState(g) {
  let s = effects.get(g);
  if (!s || g.time < s.time - 0.001) {
    s = {
      time: g.time,
      land: null,
      seen: new WeakSet(),
      puffs: [],
      flames: [],
      bits: [],
      flashes: [],
      scorches: [],
      scorchSerial: 0,
      recoil: [],
    };
    effects.set(g, s);
  }
  return s;
}
function earthColor(p) {
  const k = Math.random();
  return `rgb(${p.rock.map((v, i) => Math.round(v + (p.light[i] - v) * k)).join()})`;
}
function spawnBlast(g, s, b) {
  const p = palettes[g.theme] || palettes.desert,
    r = Math.max(4, b.r),
    x = b.x,
    y = b.y;
  if (["laser", "disrupter"].includes(b.kind)) return;
  const dirt = ["dirt", "riot", "charge"].includes(b.kind),
    plasma = b.kind === "plasma",
    death = b.kind === "death",
    scale = Math.sqrt(r / 30);
  // Flung earth: clods follow ballistic arcs and come to rest on the ground.
  const clods = Math.min(60, (dirt ? 18 : 12) + r * 0.5);
  for (let i = 0; i < clods; i++) {
    const a = -Math.PI * rnd(0.08, 0.92),
      v = rnd(50, 170) * scale;
    s.bits.push({
      x: x + rnd(-r, r) * 0.3,
      y: y + rnd(-r, r) * 0.2,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      size: rnd(0.6, 1.7),
      color: earthColor(p),
      age: 0,
      life: rnd(1.6, 2.8),
    });
  }
  if (death)
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI * rnd(0.15, 0.85),
        v = rnd(60, 150);
      s.bits.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        size: rnd(1, 2.2),
        color: b.color || "#555",
        age: 0,
        life: rnd(2.2, 3.4),
        spin: true,
      });
    }
  // Dust instead of flame for earth-moving weapons.
  if (dirt) {
    const dust = p.light.join();
    for (let i = 0; i < Math.min(14, 4 + r / 6); i++)
      s.puffs.push({
        x: x + rnd(-r, r) * 0.6,
        y: y + rnd(-r, r) * 0.4,
        vx: rnd(-8, 8),
        vy: rnd(-14, -4),
        r: r * rnd(0.2, 0.4),
        grow: rnd(4, 9),
        buoy: -3,
        age: -rnd(0, 0.15),
        life: rnd(1.2, 2.2),
        alpha: 0.4,
        key: "dust-" + g.theme,
        rgb: dust,
      });
    return;
  }
  s.flashes.push({ x, y, r, age: 0, life: 0.3 + r / 260, cool: plasma });
  if (plasma) return;
  s.scorchSerial++;
  s.scorches.push({ x, y, r, id: s.scorchSerial });
  if (s.scorches.length > 80) s.scorches.shift();
  // Fireball lobes rise and cool from white-yellow to deep red embers.
  for (let i = 0; i < Math.min(28, 6 + r / 3); i++) {
    const a = rnd(0, TAU),
      d = r * rnd(0, 0.5);
    s.flames.push({
      // Big blasts stack many lobes; dim each so the core doesn't blow out.
      heat: Math.min(1, 30 / r),
      x: x + Math.cos(a) * d,
      y: y + Math.sin(a) * d * 0.7,
      vx: rnd(-10, 10),
      vy: rnd(-34, -8) * scale,
      r: r * rnd(0.22, 0.48),
      grow: r * rnd(0.25, 0.6),
      age: -rnd(0, 0.08),
      life: rnd(0.45, 0.9) * (death ? 1.4 : 1),
    });
  }
  // Sparks streak outward and arc down.
  for (let i = 0; i < Math.min(40, 8 + r / 3); i++) {
    const a = rnd(0, TAU),
      v = rnd(90, 260) * scale;
    s.bits.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v - 40,
      size: 0.5,
      age: 0,
      life: rnd(0.25, 0.7),
      spark: true,
    });
  }
  // A dark column of smoke follows the flame and drifts with the wind.
  const tone = death ? "34,30,30" : "74,66,62";
  for (let i = 0; i < Math.min(30, 8 + r / 3); i++)
    s.puffs.push({
      x: x + rnd(-r, r) * 0.5,
      y: y + rnd(-r, r) * 0.3,
      vx: rnd(-10, 10),
      // A spread of rise speeds stretches the cloud into a plume.
      vy: rnd(-40, -6) * scale,
      r: r * rnd(0.14, 0.3),
      grow: rnd(4, 10) * scale,
      buoy: -rnd(2, 12),
      age: -rnd(0.12, 0.6),
      life: rnd(2.4, 4.4) * (death ? 1.4 : 1),
      alpha: death ? 0.55 : 0.38,
      key: "smoke-" + tone,
      rgb: tone,
    });
}
function spawnMuzzle(s, t) {
  const a = (t.angle * Math.PI) / 180,
    x = t.x + Math.cos(a) * 12,
    y = t.y - 7 - Math.sin(a) * 12;
  s.flashes.push({ x, y, r: 7, age: 0, life: 0.14, muzzle: true, a });
  for (let i = 0; i < 5; i++)
    s.puffs.push({
      x: x + Math.cos(a) * i * 1.5,
      y: y - Math.sin(a) * i * 1.5,
      vx: Math.cos(a) * rnd(10, 26),
      vy: -Math.sin(a) * rnd(10, 26) - 4,
      r: rnd(1.6, 3),
      grow: rnd(4, 7),
      buoy: -4,
      age: 0,
      life: rnd(0.9, 1.6),
      alpha: 0.5,
      key: "smoke-gun",
      rgb: "170,164,152",
    });
}
function updateEffects(g) {
  const s = effectState(g),
    dt = clamp(g.time - s.time, 0, 0.1);
  s.time = g.time;
  if (s.land !== g.landSeed) {
    s.land = g.landSeed;
    s.puffs = [];
    s.flames = [];
    s.bits = [];
    s.flashes = [];
    s.scorches = [];
    s.scorchSerial++;
  }
  for (const b of g.blasts)
    if (!s.seen.has(b)) {
      s.seen.add(b);
      spawnBlast(g, s, b);
    }
  for (const t of g.tanks) {
    const before = s.recoil[t.id] ?? 0;
    if (t.alive && t.recoil > before + 0.5) spawnMuzzle(s, t);
    s.recoil[t.id] = t.recoil;
  }
  if (!dt) return s;
  // Burning napalm sends up thin, wind-blown smoke.
  for (const f of g.fires)
    if (Math.random() < dt * 2.2)
      s.puffs.push({
        x: f.x,
        y: f.y - 4,
        vx: 0,
        vy: rnd(-16, -8),
        r: rnd(2, 3.5),
        grow: rnd(4, 8),
        buoy: -6,
        age: 0,
        life: rnd(1.6, 2.6),
        alpha: 0.42,
        key: "smoke-74,66,62",
        rgb: "74,66,62",
      });
  const drift = g.wind * 0.08;
  for (const q of s.puffs) {
    q.age += dt;
    if (q.age < 0) continue;
    q.vx += (drift - q.vx) * dt * 0.7;
    q.vy += q.buoy * dt;
    q.vy *= 1 - dt * 0.6;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.r += q.grow * dt;
  }
  for (const q of s.flames) {
    q.age += dt;
    if (q.age < 0) continue;
    q.vx += (drift * 0.5 - q.vx) * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    q.r += q.grow * dt;
  }
  for (const q of s.bits) {
    q.age += dt;
    if (q.rest) continue;
    q.vy += (q.spark ? 220 : 260) * dt;
    q.vx += g.wind * 0.02 * dt;
    q.x += q.vx * dt;
    q.y += q.vy * dt;
    if (!q.spark && q.vy > 0 && occupied(g, q.x, q.y)) {
      q.y = groundAt(g, q.x, q.y - 4) - 0.4;
      q.rest = true;
    }
  }
  for (const f of s.flashes) f.age += dt;
  s.puffs = s.puffs.filter((q) => q.age < q.life && q.y > -60).slice(-450);
  s.flames = s.flames.filter((q) => q.age < q.life).slice(-200);
  s.bits = s.bits
    .filter((q) => q.age < q.life && q.x > -20 && q.x < W + 20 && q.y < H + 10)
    .slice(-600);
  s.flashes = s.flashes.filter((f) => f.age < f.life);
  return s;
}
function drawEffects(c, s) {
  c.save();
  // Smoke first so flames glow through it.
  for (const q of s.puffs) {
    if (q.age < 0) continue;
    const u = q.age / q.life,
      a = q.alpha * Math.min(1, q.age / 0.25) * Math.min(1, (1 - u) / 0.45);
    if (a <= 0.01) continue;
    c.globalAlpha = a;
    c.drawImage(puffSprite(q.key, q.rgb), q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
  }
  // Screen blending brightens like light but saturates softly, so stacked
  // flame lobes keep their colour instead of clipping to white.
  c.globalCompositeOperation = "screen";
  for (const q of s.flames) {
    if (q.age < 0) continue;
    const u = q.age / q.life,
      hot = (1 - u) ** 2,
      cool = u * (1 - u) * 2.4;
    c.globalAlpha = hot * 0.75 * q.heat;
    c.drawImage(hotFire(), q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
    c.globalAlpha = cool * 0.6;
    c.drawImage(ember(), q.x - q.r, q.y - q.r, q.r * 2, q.r * 2);
  }
  c.globalCompositeOperation = "lighter";
  for (const q of s.bits) {
    if (!q.spark) continue;
    const a = 1 - q.age / q.life;
    c.globalAlpha = a;
    line(c, q.x, q.y, q.x - q.vx * 0.025, q.y - q.vy * 0.025, "#ffd99a", 0.55);
  }
  c.globalCompositeOperation = "source-over";
  for (const q of s.bits) {
    if (q.spark) continue;
    c.globalAlpha = Math.min(1, (1 - q.age / q.life) * 3);
    c.fillStyle = q.color;
    const w = q.size * (q.spin ? 0.6 + Math.abs(Math.sin(q.age * 14)) : 1);
    c.fillRect(q.x - w / 2, q.y - q.size / 2, w, q.size * 0.8);
  }
  c.restore();
}
// Explosions briefly light the surrounding landscape.
function drawFlashes(c, s) {
  if (!s.flashes.length) return;
  c.save();
  c.globalCompositeOperation = "lighter";
  for (const f of s.flashes) {
    const k = (1 - f.age / f.life) ** 2,
      R = f.muzzle ? 16 : f.r * 4.5,
      grad = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, R);
    const col = f.cool ? "150,200,255" : "255,196,128";
    grad.addColorStop(0, `rgba(${col},${(f.muzzle ? 0.8 : 0.42) * k})`);
    grad.addColorStop(0.35, `rgba(${col},${(f.muzzle ? 0.25 : 0.16) * k})`);
    grad.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = grad;
    c.fillRect(f.x - R, f.y - R, R * 2, R * 2);
    if (!f.muzzle && f.r > 55) {
      c.fillStyle = `rgba(255,232,205,${0.1 * k * Math.min(1, f.r / 120)})`;
      c.fillRect(0, 0, W, H);
    }
  }
  c.restore();
}
function vignette(c) {
  const grad = c.createRadialGradient(W / 2, H * 0.55, H * 0.35, W / 2, H * 0.55, W * 0.72);
  grad.addColorStop(0, "rgba(8,10,16,0)");
  grad.addColorStop(1, "rgba(8,10,16,0.32)");
  c.fillStyle = grad;
  c.fillRect(0, 0, W, H);
}
export function render(c, g, { hud = true } = {}) {
  c.save();
  c.scale(c.canvas.width / W, c.canvas.height / H);
  const fxs = updateEffects(g);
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
  drawEffects(c, fxs);
  drawFlashes(c, fxs);
  vignette(c);
  for (const s of g.speech || []) speech(c, s, g);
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
