// Procedural tile artwork. Every face is drawn on a 60 x 80 unit face; sprites
// add the jade-backed body, bevel and corner index, rendered at any pixel scale.

export const TILE_W = 60, TILE_H = 80, DEPTH = 8, RADIUS = 7;
export const FONT = '"Noto Serif TC", "Songti TC", "PMingLiU", "MingLiU", serif';
export const GLYPHS = "一二三四五六七八九萬東南西北中發春夏秋冬梅蘭菊竹";

const NUMERALS = "一二三四五六七八九";
const INK = "#1c2433", RED = "#b8232f", GREEN = "#17784a", BLUE = "#1d5aa6";

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

function glyph(c, text, x, y, size, color, weight = 700) {
  c.fillStyle = color;
  c.font = `${weight} ${size}px ${FONT}`;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y);
}

function index(c, text, color) {
  c.fillStyle = color;
  c.font = `800 9px "DM Sans", system-ui, sans-serif`;
  c.textAlign = "left";
  c.textBaseline = "top";
  c.fillText(text, 5, 4.5);
}

// ---- Dots -----------------------------------------------------------------
function coin(c, x, y, r, color) {
  c.save();
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fffaf0";
  c.beginPath();
  c.arc(x, y, r * 0.72, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r * 0.52, 0, Math.PI * 2);
  c.fill();
  c.strokeStyle = "#fffaf0";
  c.lineWidth = r * 0.09;
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    c.beginPath();
    c.moveTo(x + Math.cos(a) * r * 0.16, y + Math.sin(a) * r * 0.16);
    c.lineTo(x + Math.cos(a) * r * 0.46, y + Math.sin(a) * r * 0.46);
    c.stroke();
  }
  c.fillStyle = "#fffaf0";
  c.beginPath();
  c.arc(x, y, r * 0.14, 0, Math.PI * 2);
  c.fill();
  c.restore();
}

function bigCoin(c) {
  const x = 30, y = 41;
  c.save();
  c.fillStyle = BLUE;
  c.beginPath();
  c.arc(x, y, 22, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = "#fffaf0";
  c.beginPath();
  c.arc(x, y, 19, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = GREEN;
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * 14, y + Math.sin(a) * 14, 4.2, 2.3, a, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
  coin(c, x, y, 10.5, RED);
}

const DOTS = {
  2: [[30, 25, GREEN], [30, 57, BLUE]],
  3: [[18, 23, BLUE], [30, 42, RED], [42, 61, GREEN]],
  4: [[18, 25, BLUE], [42, 25, GREEN], [18, 57, GREEN], [42, 57, BLUE]],
  5: [[17, 22, BLUE], [43, 22, GREEN], [30, 41, RED], [17, 60, GREEN], [43, 60, BLUE]],
  6: [[19, 19, GREEN], [41, 19, GREEN], [19, 43, RED], [41, 43, RED], [19, 63, RED], [41, 63, RED]],
  7: [[17, 19, GREEN], [30, 26, GREEN], [43, 33, GREEN], [20, 51, RED], [40, 51, RED], [20, 67, RED], [40, 67, RED]],
  8: [[19, 14, BLUE], [41, 14, BLUE], [19, 32, BLUE], [41, 32, BLUE], [19, 50, BLUE], [41, 50, BLUE], [19, 68, BLUE], [41, 68, BLUE]],
  9: [15, 30, 45].flatMap((x) => [[x, 20, BLUE], [x, 41, RED], [x, 62, GREEN]]),
};
const DOT_R = { 2: 11, 3: 9, 4: 9.5, 5: 8.5, 6: 8.2, 7: 6.6, 8: 7.4, 9: 7 };

// ---- Bamboo ---------------------------------------------------------------
function stick(c, x, y, h, color) {
  const w = 5.6;
  c.save();
  const g = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, color);
  g.addColorStop(0.45, "#ffffffaa");
  g.addColorStop(0.55, color);
  g.addColorStop(1, color);
  c.fillStyle = color;
  rr(c, x - w / 2, y - h / 2, w, h, 2.6);
  c.fill();
  c.globalAlpha = 0.35;
  c.fillStyle = g;
  rr(c, x - w / 2, y - h / 2, w, h, 2.6);
  c.fill();
  c.globalAlpha = 1;
  c.fillStyle = "#fffaf0";
  for (const t of [-0.5, 0, 0.5]) {
    c.fillRect(x - w / 2 - 0.6, y + t * h * 0.7 - 0.7, w + 1.2, 1.4);
  }
  c.restore();
}

const BAMBOO = {
  2: [[30, 25, GREEN], [30, 57, BLUE]],
  3: [[30, 25, GREEN], [20, 57, BLUE], [40, 57, BLUE]],
  4: [[20, 25, GREEN], [40, 25, BLUE], [20, 57, BLUE], [40, 57, GREEN]],
  5: [[17, 25, GREEN], [43, 25, BLUE], [30, 41, RED], [17, 57, BLUE], [43, 57, GREEN]],
  6: [[16, 25, GREEN], [30, 25, GREEN], [44, 25, GREEN], [16, 57, BLUE], [30, 57, BLUE], [44, 57, BLUE]],
  7: [[30, 17, RED], [16, 41, GREEN], [30, 41, GREEN], [44, 41, GREEN], [16, 65, BLUE], [30, 65, BLUE], [44, 65, BLUE]],
  8: [[12, 25, GREEN], [24, 25, GREEN], [36, 25, GREEN], [48, 25, GREEN], [12, 57, BLUE], [24, 57, BLUE], [36, 57, BLUE], [48, 57, BLUE]],
  9: [16, 30, 44].flatMap((x, i) => [[x, 17, i === 1 ? RED : GREEN], [x, 41, i === 1 ? RED : BLUE], [x, 65, i === 1 ? RED : GREEN]]),
};
const STICK_H = { 2: 24, 3: 24, 4: 24, 5: 22, 6: 24, 7: 19, 8: 24, 9: 19 };

function bird(c) {
  c.save();
  c.translate(30, 43);
  // Tail fan.
  for (let k = -3; k <= 3; k++) {
    c.save();
    c.rotate(Math.PI * 0.72 + k * 0.17);
    c.fillStyle = k % 2 ? GREEN : BLUE;
    c.beginPath();
    c.ellipse(0, 15, 3.4, 13, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = "#e9b93a";
    c.beginPath();
    c.arc(0, 24, 2.1, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }
  // Body and wing.
  c.fillStyle = GREEN;
  c.beginPath();
  c.ellipse(5, 2, 11, 8, -0.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = BLUE;
  c.beginPath();
  c.ellipse(3, 4, 7, 4.5, -0.3, 0, Math.PI * 2);
  c.fill();
  // Head, crest and beak.
  c.fillStyle = RED;
  c.beginPath();
  c.arc(13, -9, 5.2, 0, Math.PI * 2);
  c.fill();
  c.beginPath();
  c.moveTo(17.5, -10);
  c.lineTo(23, -8.2);
  c.lineTo(17.5, -6.8);
  c.fillStyle = "#e9b93a";
  c.fill();
  c.strokeStyle = RED;
  c.lineWidth = 1.2;
  for (const a of [-0.3, 0, 0.3]) {
    c.beginPath();
    c.moveTo(12, -13);
    c.lineTo(12 + Math.sin(a) * 6 - 2, -19 + Math.abs(a) * 3);
    c.stroke();
  }
  c.fillStyle = "#fffaf0";
  c.beginPath();
  c.arc(14.4, -10, 1.5, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = INK;
  c.beginPath();
  c.arc(14.7, -10, 0.8, 0, Math.PI * 2);
  c.fill();
  // Legs on a branch.
  c.strokeStyle = "#7b4a2a";
  c.lineWidth = 1.4;
  c.beginPath();
  c.moveTo(-12, 20);
  c.quadraticCurveTo(4, 15, 22, 19);
  c.stroke();
  c.beginPath();
  c.moveTo(4, 8);
  c.lineTo(3, 17);
  c.moveTo(8, 8);
  c.lineTo(9, 17);
  c.stroke();
  c.restore();
}

// ---- Flowers and seasons ----------------------------------------------------
function petals(c, x, y, count, r, len, w, color, center) {
  c.fillStyle = color;
  for (let k = 0; k < count; k++) {
    const a = (k * Math.PI * 2) / count - Math.PI / 2;
    c.beginPath();
    c.ellipse(x + Math.cos(a) * r, y + Math.sin(a) * r, len, w, a, 0, Math.PI * 2);
    c.fill();
  }
  c.fillStyle = center;
  c.beginPath();
  c.arc(x, y, Math.max(1.6, r * 0.55), 0, Math.PI * 2);
  c.fill();
}

function branch(c, points, color = "#6b4026", width = 1.6) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(...points[0]);
  for (const p of points.slice(1)) c.lineTo(...p);
  c.stroke();
}

function leaf(c, x, y, len, angle, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(0, 0);
  c.quadraticCurveTo(len * 0.5, -len * 0.28, len, 0);
  c.quadraticCurveTo(len * 0.5, len * 0.28, 0, 0);
  c.fill();
  c.restore();
}

const MOTIFS = {
  f1(c) { // plum
    branch(c, [[12, 44], [24, 34], [33, 30], [47, 18]]);
    branch(c, [[24, 34], [27, 22]]);
    petals(c, 33, 30, 5, 3.3, 3.2, 2.6, "#e2587a", "#f7d046");
    petals(c, 46, 18, 5, 2.6, 2.6, 2.1, "#ee7d98", "#f7d046");
    petals(c, 27, 21, 5, 2.6, 2.6, 2.1, "#e2587a", "#f7d046");
    petals(c, 16, 41, 5, 2.2, 2.2, 1.8, "#ee7d98", "#f7d046");
  },
  f2(c) { // orchid
    for (const [a, l] of [[-2.2, 24], [-1.9, 26], [-1.25, 23], [-0.9, 21]]) leaf(c, 30, 46, l, a, GREEN);
    petals(c, 22, 22, 3, 3.5, 4.4, 2.2, "#8c5bc6", "#f2d14b");
    petals(c, 38, 18, 3, 3, 3.8, 2, "#a77ad8", "#f2d14b");
  },
  f3(c) { // chrysanthemum
    leaf(c, 30, 46, 14, -2.5, GREEN);
    leaf(c, 30, 46, 14, -0.7, GREEN);
    petals(c, 30, 26, 16, 6, 5.2, 1.7, "#e69c1c", "#c24d1a");
    petals(c, 30, 26, 10, 3, 3.4, 1.4, "#f5c542", "#c24d1a");
  },
  f4(c) { // bamboo
    for (const [x, top] of [[23, 10], [37, 16]]) {
      c.fillStyle = GREEN;
      rr(c, x - 2.2, top, 4.4, 48 - top, 2);
      c.fill();
      c.fillStyle = "#0f5532";
      for (let y = top + 9; y < 46; y += 11) c.fillRect(x - 2.8, y, 5.6, 1.3);
    }
    for (const [x, y, a, l] of [[23, 20, -2.6, 14], [23, 20, -2.1, 12], [37, 25, -0.5, 14], [37, 25, -1.0, 12], [23, 36, -2.8, 11], [37, 40, -0.3, 11]]) leaf(c, x, y, l, a, "#2f9a5f");
  },
  s1(c) { // spring sprout
    branch(c, [[30, 48], [30, 22]], GREEN, 2);
    for (const [y, a] of [[40, -0.6], [34, -2.5], [27, -0.9], [22, -2.2]]) leaf(c, 30, y, 13, a, "#47a861");
    petals(c, 30, 15, 6, 2.8, 2.7, 1.9, "#f08aa5", "#f7d046");
  },
  s2(c) { // summer sun
    c.fillStyle = "#e9a33a";
    for (let k = 0; k < 12; k++) {
      const a = (k * Math.PI) / 6;
      c.beginPath();
      c.moveTo(30 + Math.cos(a) * 11, 28 + Math.sin(a) * 11);
      c.lineTo(30 + Math.cos(a + 0.13) * 18, 28 + Math.sin(a + 0.13) * 18);
      c.lineTo(30 + Math.cos(a + 0.26) * 11, 28 + Math.sin(a + 0.26) * 11);
      c.fill();
    }
    c.fillStyle = RED;
    c.beginPath();
    c.arc(30, 28, 10.5, 0, Math.PI * 2);
    c.fill();
  },
  s3(c) { // autumn maple
    c.save();
    c.translate(30, 29);
    c.fillStyle = "#d4561c";
    c.beginPath();
    // Five pointed lobes with small teeth, open at the stem.
    for (let k = 0; k <= 60; k++) {
      const a = Math.PI / 2 + 0.35 + (k / 60) * (Math.PI * 2 - 0.7);
      const lobe = Math.pow(Math.abs(Math.cos(((a - Math.PI / 2) * 5) / 2)), 3);
      const r = 7 + lobe * 11 + (k % 2 ? 0 : 1.6) * lobe;
      c.lineTo(Math.cos(a) * r, -Math.sin(a) * r * -1);
    }
    c.lineTo(0, 4);
    c.fill();
    c.strokeStyle = "#8a2c0e";
    c.lineWidth = 0.9;
    for (const a of [-Math.PI / 2, -Math.PI / 2 - 1.26, -Math.PI / 2 + 1.26, Math.PI / 2 - 0.9, Math.PI / 2 + 0.9]) {
      c.beginPath();
      c.moveTo(0, 2);
      c.lineTo(Math.cos(a) * 14, Math.sin(a) * 14);
      c.stroke();
    }
    branch(c, [[0, 2], [2, 19]], "#7b2a10", 1.6);
    c.restore();
  },
  s4(c) { // winter snowflake
    c.save();
    c.translate(30, 27);
    c.strokeStyle = "#3d7fc9";
    c.lineWidth = 2;
    c.lineCap = "round";
    for (let k = 0; k < 6; k++) {
      c.rotate(Math.PI / 3);
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -16);
      c.moveTo(0, -9);
      c.lineTo(-4.5, -13);
      c.moveTo(0, -9);
      c.lineTo(4.5, -13);
      c.stroke();
    }
    c.restore();
  },
};
const BONUS_CHAR = { f1: "梅", f2: "蘭", f3: "菊", f4: "竹", s1: "春", s2: "夏", s3: "秋", s4: "冬" };
const WIND_CHAR = { wE: "東", wS: "南", wW: "西", wN: "北" };

export function faceLabel(face) {
  const named = { dR: "Red dragon", dG: "Green dragon", dW: "White dragon", wE: "East wind", wS: "South wind", wW: "West wind", wN: "North wind",
    f1: "Plum flower", f2: "Orchid flower", f3: "Chrysanthemum flower", f4: "Bamboo flower", s1: "Spring season", s2: "Summer season", s3: "Autumn season", s4: "Winter season" };
  return named[face] ?? `${face.slice(1)} of ${{ c: "characters", d: "dots", b: "bamboo" }[face[0]]}`;
}

// Draws one face on a 60 x 80 face whose top-left is the origin.
export function drawFace(c, face) {
  const kind = face[0], n = Number(face.slice(1));
  if (face === "dR") return glyph(c, "中", 30, 42, 46, RED, 900);
  if (face === "dG") return glyph(c, "發", 30, 42, 42, GREEN, 900);
  if (face === "dW") {
    c.strokeStyle = BLUE;
    c.lineWidth = 3;
    rr(c, 11, 12, 38, 58, 4);
    c.stroke();
    c.lineWidth = 1.2;
    rr(c, 16, 17, 28, 48, 2.5);
    c.stroke();
    return;
  }
  if (kind === "w") {
    index(c, face[1], RED);
    return glyph(c, WIND_CHAR[face], 30, 43, 40, INK, 900);
  }
  if (kind === "c") {
    index(c, String(n), INK);
    glyph(c, NUMERALS[n - 1], 30, 24, 25, INK, 900);
    return glyph(c, "萬", 30, 56, 30, RED, 900);
  }
  if (kind === "d") {
    index(c, String(n), BLUE);
    if (n === 1) return bigCoin(c);
    for (const [x, y, color] of DOTS[n]) coin(c, x, y, DOT_R[n], color);
    return;
  }
  if (kind === "b") {
    index(c, String(n), GREEN);
    if (n === 1) return bird(c);
    for (const [x, y, color] of BAMBOO[n]) stick(c, x, y, STICK_H[n], color);
    return;
  }
  // Flowers and seasons: painted motif above their character.
  index(c, String(n), kind === "f" ? "#a0406a" : "#2c6aa8");
  MOTIFS[face](c);
  glyph(c, BONUS_CHAR[face], 30, 64, 18, kind === "f" ? "#8a2f52" : "#1f4f87", 900);
}

// A whole tile: drop shadow excluded, body with depth, beveled ivory face and art.
// Returns a canvas `(TILE_W + DEPTH + 2 * pad) * scale` wide, face at (pad, pad).
export const SPRITE_PAD = 2;
export function tileSprite(face, scale, create) {
  const w = TILE_W + DEPTH + SPRITE_PAD * 2, h = TILE_H + DEPTH + SPRITE_PAD * 2;
  const canvas = create(Math.ceil(w * scale), Math.ceil(h * scale)), c = canvas.getContext("2d");
  c.scale(scale, scale);
  c.translate(SPRITE_PAD, SPRITE_PAD);
  // Body: jade back, then a thin ivory layer under the face.
  for (let t = DEPTH; t > 0; t -= 0.5) {
    const jade = t > DEPTH * 0.45;
    const shade = jade ? 28 + (DEPTH - t) * 5 : 205 + (DEPTH * 0.45 - t) * 9;
    c.fillStyle = jade ? `rgb(${shade * 0.35}, ${shade * 1.6}, ${shade * 1.15})` : `rgb(${shade}, ${shade - 12}, ${shade - 34})`;
    rr(c, t, t, TILE_W, TILE_H, RADIUS);
    c.fill();
  }
  // Face.
  const g = c.createLinearGradient(0, 0, TILE_W * 0.4, TILE_H);
  g.addColorStop(0, "#fffdf7");
  g.addColorStop(1, "#efe5cf");
  c.fillStyle = g;
  rr(c, 0, 0, TILE_W, TILE_H, RADIUS);
  c.fill();
  c.strokeStyle = "#ffffffd0";
  c.lineWidth = 1.2;
  rr(c, 1, 1, TILE_W - 2, TILE_H - 2, RADIUS - 1);
  c.stroke();
  c.strokeStyle = "#c9b996";
  c.lineWidth = 0.6;
  rr(c, 0.3, 0.3, TILE_W - 0.6, TILE_H - 0.6, RADIUS);
  c.stroke();
  drawFace(c, face);
  return canvas;
}

export function shadowSprite(scale, create) {
  const pad = 14, w = TILE_W + DEPTH + pad * 2, h = TILE_H + DEPTH + pad * 2;
  const canvas = create(Math.ceil(w * scale), Math.ceil(h * scale)), c = canvas.getContext("2d");
  c.scale(scale, scale);
  c.shadowColor = "rgba(0, 10, 6, 0.62)";
  c.shadowBlur = 8 * scale;
  c.shadowOffsetX = 200 * scale;
  c.fillStyle = "#000";
  rr(c, pad - 200 + DEPTH * 1.25, pad + DEPTH * 1.35, TILE_W, TILE_H, RADIUS);
  c.fill();
  return canvas;
}
export const SHADOW_PAD = 14;

// The back of a tile: the same body with a jade face and a carved border.
export function backSprite(scale, create) {
  const w = TILE_W + DEPTH + SPRITE_PAD * 2, h = TILE_H + DEPTH + SPRITE_PAD * 2;
  const canvas = create(Math.ceil(w * scale), Math.ceil(h * scale)), c = canvas.getContext("2d");
  c.scale(scale, scale);
  c.translate(SPRITE_PAD, SPRITE_PAD);
  for (let t = DEPTH; t > 0; t -= 0.5) {
    const ivory = t > DEPTH * 0.55;
    const shade = ivory ? 196 + (DEPTH - t) * 4 : 30 + t * 4;
    c.fillStyle = ivory ? `rgb(${shade}, ${shade - 12}, ${shade - 34})` : `rgb(${shade * 0.35}, ${shade * 1.6}, ${shade * 1.15})`;
    rr(c, t, t, TILE_W, TILE_H, RADIUS);
    c.fill();
  }
  const g = c.createLinearGradient(0, 0, TILE_W * 0.5, TILE_H);
  g.addColorStop(0, "#2f8f68");
  g.addColorStop(1, "#14573f");
  c.fillStyle = g;
  rr(c, 0, 0, TILE_W, TILE_H, RADIUS);
  c.fill();
  c.strokeStyle = "#8fd3b366";
  c.lineWidth = 1.2;
  rr(c, 1, 1, TILE_W - 2, TILE_H - 2, RADIUS - 1);
  c.stroke();
  c.strokeStyle = "#e9d28c88";
  c.lineWidth = 1;
  rr(c, 7, 7, TILE_W - 14, TILE_H - 14, 4);
  c.stroke();
  c.fillStyle = "#e9d28c77";
  c.save();
  c.translate(TILE_W / 2, TILE_H / 2);
  c.rotate(Math.PI / 4);
  c.fillRect(-6, -6, 12, 12);
  c.restore();
  return canvas;
}
