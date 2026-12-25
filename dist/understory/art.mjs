// Everything drawn on the canvas: sky, distant forest, light shafts, soil and
// trees. World units are 1200 x 800; the visible view can be wider or taller.
import {COLS, TOP, DEPTH, CELLS, DRIFT, SPECIES, cell, xOf, hOf, soilAt, lightMap, OLD_GROWTH} from './model.mjs?v=oldgrowth';

export const W = 1200, H = 800, UNIT = 60, GROUND = 610;
export const px = x => 60 + x * UNIT;
export const py = h => GROUND - h * UNIT;
export const rx = i => 60 + (i % COLS) * UNIT;
export const ry = i => GROUND + 32 + ((i / COLS) | 0) * UNIT;

const noise = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
const rgb = hex => [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16));
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return '#' + p.map((v, k) => Math.round(v + (q[k] - v) * t).toString(16).padStart(2, '0')).join(''); };
const surface = (w, h) => { const c = document.createElement('canvas'); c.width = Math.ceil(w); c.height = Math.ceil(h); return c; };
export const ease = t => t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);

// ---- Leaves -----------------------------------------------------------
// [deep, middle, bright] for spring, summer and autumn.
const LEAVES = [
  {shape: 'maple', tones: [['#2f7a2c', '#62b93c', '#c3ec6a'], ['#22702c', '#4fae38', '#a9e052'], ['#a8321c', '#e8662a', '#ffc04a']]},
  {shape: 'round', tones: [['#4a7b52', '#7fb277', '#bfdfa4'], ['#33664a', '#5c9468', '#94c08a'], ['#8d7a2c', '#c8ad48', '#ecd982']]},
  {shape: 'needle', tones: [['#1c4a45', '#2f6d5f', '#5f9f86'], ['#173f3e', '#295f55', '#4f8d78'], ['#1b4440', '#2f6455', '#5c8f76']]},
  {shape: 'lobed', tones: [['#4b6a35', '#768f49', '#a9b96c'], ['#2e5534', '#4c7845', '#7a9d5c'], ['#5e4022', '#8d6433', '#bf9550']]},
  {shape: 'round', tones: [['#50733f', '#83a45a', '#b9cc84'], ['#3a6440', '#618a55', '#8eae70'], ['#6e6a2a', '#a29a44', '#cec472']]},
  {shape: 'round', tones: [['#3e6c50', '#669674', '#9cc09a'], ['#275244', '#437662', '#6f9f82'], ['#6d4227', '#a2683c', '#cf9a60']]},
];
// The player's own tree: the same species in clearer, warmer colors.
const OWN = [LEAVES[0].tones,
  [['#3f8f2e', '#86cc3f', '#dcf57c'], ['#2f7d30', '#6fbd3a', '#c4ea5c'], ['#b8801a', '#f2c02c', '#ffec7a']],
  [['#1f7a35', '#4fb344', '#b4e36a'], ['#1b6c34', '#41a23f', '#9dd65a'], ['#24703a', '#58a845', '#c0da62']],
  [['#4d8423', '#8fbd35', '#d8ec70'], ['#2f7426', '#64aa35', '#b4dd55'], ['#8f3d14', '#d9752a', '#ffbd55']],
  [['#4d8a2c', '#93c741', '#dcf07a'], ['#35782a', '#70b23a', '#bfe25c'], ['#a08a1c', '#dcc238', '#f8ec78']],
  [['#3a8a3c', '#74c452', '#cdf080'], ['#277438', '#50a944', '#a4de62'], ['#9c4616', '#e88530', '#ffc862']],
];
const KIND = {maple: 0, birch: 1, pine: 2, oak: 3, hazel: 4, beech: 5};
export const kindOf = (level, who) => KIND[who ? level.rivals[who - 1].sp : level.sp] ?? 0;
const SHADE = {3: 0, 1: .3, 0: .6};
const sprites = new Map(), SPRITE = 104;

function leafShape(g, shape, size) {
  g.beginPath();
  if (shape === 'needle') { g.rect(-size * 1.35, -.9, size * 2.7, 1.8); return; }
  if (shape === 'round') { g.ellipse(0, 0, size, size * .7, 0, 0, 7); return; }
  if (shape === 'lobed') {
    for (const [x, r] of [[-.75, .34], [-.2, .5], [.35, .44], [.85, .28]]) { g.moveTo(x * size + r * size, 0); g.arc(x * size, 0, r * size, 0, 7); }
    return;
  }
  // Maple: five points around the stem.
  for (let k = 0; k <= 10; k++) {
    const a = -Math.PI + k / 10 * Math.PI * 2, r = size * (k % 2 ? .52 : k === 5 ? 1.25 : k === 0 || k === 10 ? .55 : 1.08);
    g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}

function leafSprite(kind, season, light, variant, own) {
  const key = own * 10000 + kind * 1000 + season * 100 + light * 10 + variant, found = sprites.get(key);
  if (found) return found;
  const c = surface(SPRITE * 2, SPRITE * 2), g = c.getContext('2d'), {shape} = LEAVES[kind], tone = (own ? OWN : LEAVES.map(l => l.tones))[kind][season];
  g.scale(2, 2);
  g.translate(SPRITE / 2, SPRITE / 2);
  const count = shape === 'needle' ? 74 : shape === 'maple' ? 50 : 58, list = [];
  for (let k = 0; k < count; k++) {
    const a = noise(key, k) * 6.283, r = Math.sqrt(noise(k, variant + kind * 7)) * 37;
    list.push([Math.cos(a) * r, Math.sin(a) * r * .84, k / count, noise(k, 9 + variant)]);
  }
  for (const [x, y, t, n] of list) {
    const up = Math.max(0, Math.min(1, t * .7 + (24 - y) / 100 + n * .22 - .12));
    let color = up < .5 ? mix(tone[0], tone[1], up * 2) : mix(tone[1], tone[2], up * 2 - 1);
    color = mix(color, '#122b30', SHADE[light]);
    g.save();
    g.translate(x, y);
    g.rotate(shape === 'needle' ? (n - .5) * 1.5 + Math.sign(x) * .25 : n * 6.283);
    g.fillStyle = color;
    leafShape(g, shape, shape === 'needle' ? 9 : shape === 'maple' ? 8.4 : shape === 'lobed' ? 7.4 : 6.6);
    g.fill();
    if (shape !== 'needle') { g.strokeStyle = mix(color, light === 3 ? '#ffffff' : '#0d2024', .22); g.lineWidth = .7; g.beginPath(); g.moveTo(-5, 0); g.lineTo(5, 0); g.stroke(); }
    g.restore();
  }
  sprites.set(key, c);
  return c;
}
export function drawLeaf(ctx, who, level, season, light, variant, x, y, scale, turn = 0) {
  const kind = kindOf(level, who);
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(turn);
  ctx.scale(scale, scale);
  ctx.drawImage(leafSprite(kind, season, light, variant, who ? 0 : 1), -SPRITE / 2, -SPRITE / 2, SPRITE, SPRITE);
  ctx.restore();
}

// ---- Background -------------------------------------------------------
const X0 = -760, X1 = 1960, BW = X1 - X0;
const SKIES = [
  {sky: ['#7fb8d0', '#bfe0d6', '#f0efca'], far: '#a9cbb9', near: '#4f8a72', sun: '#fff6cf', grass: ['#7cba4a', '#4a8a36']},
  {sky: ['#4b9ed2', '#93cde0', '#e2f1cf'], far: '#93c0a8', near: '#357159', sun: '#fffbe2', grass: ['#69ad42', '#3c7c33']},
  {sky: ['#7a7fae', '#dda98c', '#fbdca0'], far: '#c5a184', near: '#75604f', sun: '#ffe0a0', grass: ['#a79a45', '#6f7434']},
  {sky: ['#7f93ad', '#b4c3cf', '#e4e8ea'], far: '#b3c1ca', near: '#6f8492', sun: '#ffffff', grass: ['#eef4f7', '#c3d2dc']},
];
export const NIGHT = 3; // index of winter in SKIES
const RISE = 260; // room above the view for full screen on tall windows
const backdrops = [];
function backdrop(k) {
  if (backdrops[k]) return backdrops[k];
  const c = surface(BW, GROUND + 40 + RISE), g = c.getContext('2d'), tone = SKIES[k];
  g.translate(0, RISE);
  for (let layer = 0; layer < 3; layer++) {
    const color = mix(tone.far, tone.near, [0, .32, .68][layer]), step = [54, 78, 118][layer], base = GROUND + 30;
    g.fillStyle = color;
    g.globalAlpha = [.55, .6, .62][layer];
    // One path per layer keeps overlapping crowns an even tint.
    g.beginPath();
    for (let x = -60, i = 0; x < BW + 60; i++) {
      const n = noise(i, layer + 3), w = [9, 14, 22][layer] * (.7 + n * .6), top = [150, 120, 40][layer] + noise(i, layer + 11) * 170;
      const at = x + n * step * .5;
      g.moveTo(at - w * .3, top); g.lineTo(at + w * .3, top); g.lineTo(at + w * .62, base); g.lineTo(at - w * .62, base); g.closePath();
      const blobs = k === 3 ? 0 : 9;
      if (n > .62) { // a conifer
        for (let t = 0; t < 15; t++) { const y = top - 50 + t * 19, half = (9 + t * 4.6) * (.6 + layer * .3) * (.8 + noise(t, i) * .4); g.moveTo(at, y - 26); g.quadraticCurveTo(at + half * .3, y, at + half, y + 14 + noise(i, t) * 8); g.quadraticCurveTo(at, y + 8, at - half, y + 14 + noise(t, i + 5) * 8); g.quadraticCurveTo(at - half * .3, y, at, y - 26); }
      } else for (let b = 0; b < blobs; b++) {
        // A clump of foliage: a soft core fringed with small leafy lobes.
        const r = (18 + noise(i * 9 + b, layer) * 22) * (.7 + layer * .32), bx = at + (noise(b, i + layer) - .5) * step * 1.15, by = top + (noise(i, b * 3 + layer) - .35) * 120;
        g.moveTo(bx + r * .8, by); g.arc(bx, by, r * .8, 0, 7);
        for (let f = 0; f < 26; f++) {
          const t = f / 26 * 6.283 + noise(b, f) * .3, d = r * (.72 + noise(f + b * 7, i) * .5), q = r * (.1 + noise(i + f, b) * .15), lx = bx + Math.cos(t) * d, ly = by + Math.sin(t) * d * .85;
          g.moveTo(lx + q * 1.5, ly); g.ellipse(lx, ly, q * 1.5, q, 0, 0, 7);
        }
      }
      if (k === 3) for (let b = 0; b < 7; b++) { // bare winter boughs
        const y = top + b * 26, d = b % 2 ? 1 : -1, l = (52 - b * 4) * (.6 + layer * .3);
        g.moveTo(at, y + 26); g.lineTo(at + d * l, y - 26); g.lineTo(at + d * l + 2, y - 23); g.lineTo(at, y + 34); g.closePath();
      }
      x += step * (.7 + n * .7);
    }
    g.fill('nonzero');
    // Mist gathers at the foot of each layer.
    g.globalAlpha = .55;
    const mist = g.createLinearGradient(0, GROUND - 260, 0, GROUND + 30);
    mist.addColorStop(0, tone.sky[2] + '00');
    mist.addColorStop(1, tone.sky[2]);
    g.fillStyle = mist;
    g.fillRect(0, GROUND - 260, BW, 300);
    g.globalAlpha = 1;
  }
  return backdrops[k] = c;
}

export function drawSky(ctx, view, k, alpha) {
  const tone = SKIES[k];
  ctx.save();
  ctx.globalAlpha = alpha;
  const sky = ctx.createLinearGradient(0, Math.min(0, view.y0), 0, GROUND);
  tone.sky.forEach((c, i) => sky.addColorStop([0, .55, 1][i], c));
  ctx.fillStyle = sky;
  ctx.fillRect(view.x0 - 5, view.y0 - 5, view.x1 - view.x0 + 10, GROUND - view.y0 + 10);
  ctx.restore();
}
export function drawSun(ctx, at, k, bright) {
  const x = 600 + at * 560, y = 34 + at * at * 46, tone = SKIES[k];
  ctx.save();
  ctx.globalAlpha = bright;
  ctx.globalCompositeOperation = 'lighter';
  const halo = ctx.createRadialGradient(x, y, 8, x, y, 300);
  halo.addColorStop(0, tone.sun);
  halo.addColorStop(.12, tone.sun + '88');
  halo.addColorStop(.4, tone.sun + '26');
  halo.addColorStop(1, tone.sun + '00');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(x, y, 300, 0, 7); ctx.fill();
  ctx.restore();
}
export function drawForest(ctx, k, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(backdrop(k), X0, -RISE);
  ctx.restore();
}

// ---- Light shafts -----------------------------------------------------
// Painted small and scaled up, which softens every edge.
const LX = 13, LS = .2, LTOP = TOP + 6;
export function lightShafts(state, season) {
  const map = lightMap(state, season), drift = DRIFT[season], cols = COLS + LX * 2;
  const make = () => { const c = surface(cols * UNIT * LS, LTOP * UNIT * LS); const g = c.getContext('2d'); g.scale(LS, LS); g.translate(LX * UNIT - 30, (LTOP - 1) * UNIT - GROUND + 30); return [c, g]; };
  const [glow, g] = make(), [gloom, d] = make();
  g.fillStyle = '#fff2b0';
  d.fillStyle = '#0c2430';
  for (let h = LTOP - 1; h >= 0; h--) for (let x = -LX; x < COLS + LX; x++) {
    let light = 3;
    if (x >= 0 && x < COLS && h <= TOP) light = map[cell(x, h)];
    else { // beyond the grid, follow the ray back up through any leaves it crossed
      let shade = 0;
      for (let k = 1; h + k <= TOP; k++) { const rayX = x - drift * k; if (rayX >= 0 && rayX < COLS) shade += state.leaf[cell(rayX, h + k)]; }
      light = shade > 1 ? 0 : shade ? 1 : 3;
    }
    const lane = x + drift * h, cx = px(x), y = py(h), s = drift * 30;
    const quad = (c, a, b) => { c.beginPath(); c.moveTo(cx - s + a, y - 30); c.lineTo(cx - s + b, y - 30); c.lineTo(cx + s + b, y + 30); c.lineTo(cx + s + a, y + 30); c.fill(); };
    if (light) for (let k = 0; k < 3; k++) {
      g.globalAlpha = (light === 3 ? .3 : .11) * (.62 + noise(lane, k) * .76);
      quad(g, -30 + k * 20, -10 + k * 20);
    }
    if (light < 3) { d.globalAlpha = light ? .17 : .4; quad(d, -30, 30); }
  }
  return {glow, gloom, map};
}
export function drawShafts(ctx, shafts, alpha) {
  const x = 30 - LX * UNIT, w = (COLS + LX * 2) * UNIT, y = GROUND - 30 - (LTOP - 1) * UNIT, h = LTOP * UNIT;
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.globalAlpha = alpha;
  ctx.drawImage(shafts.gloom, x, y, w, h);
  ctx.globalCompositeOperation = 'screen';
  ctx.drawImage(shafts.glow, x, y, w, h);
  ctx.restore();
}

// ---- Soil -------------------------------------------------------------
export function soilLayer(level) {
  const c = surface(BW, 700), g = c.getContext('2d');
  g.translate(-X0, -(GROUND - 20));
  const earth = g.createLinearGradient(0, GROUND, 0, GROUND + 260);
  earth.addColorStop(0, '#3a2a1e'); earth.addColorStop(.12, '#5a3d28'); earth.addColorStop(.5, '#4a3123'); earth.addColorStop(1, '#2a1c17');
  g.fillStyle = earth;
  g.beginPath(); g.moveTo(X0, GROUND + 6);
  for (let x = X0; x <= X1; x += 20) g.lineTo(x, GROUND + 2 + Math.sin(x * .013) * 2);
  g.lineTo(X1, GROUND + 700); g.lineTo(X0, GROUND + 700); g.fill();
  for (let k = 0; k < 2600; k++) {
    const x = X0 + noise(k, 1) * BW, y = GROUND + 10 + noise(k, 2) * 640, s = 1 + noise(k, 3) * 3.4;
    g.fillStyle = noise(k, 4) > .5 ? '#7a553655' : '#1b110d66';
    g.beginPath(); g.ellipse(x, y, s * 1.5, s, noise(k, 5) * 3, 0, 7); g.fill();
  }
  for (let i = 0; i < COLS * DEPTH; i++) {
    const kind = level.soil[(i / COLS) | 0][i % COLS], x = rx(i), y = ry(i);
    if (kind === 'w') {
      const wet = g.createRadialGradient(x, y, 3, x, y, 36);
      wet.addColorStop(0, '#6cc6ea'); wet.addColorStop(.45, '#3088b4dd'); wet.addColorStop(.75, '#1e4c6388'); wet.addColorStop(1, '#1e4c6300');
      g.fillStyle = wet;
      g.beginPath(); g.arc(x, y, 36, 0, 7); g.fill();
      g.strokeStyle = '#d5f4ffb0'; g.lineWidth = 1.6;
      for (const [dx, dy, r] of [[-7, -4, 8], [8, 4, 6], [-3, 9, 4]]) { g.beginPath(); g.arc(x + dx, y + dy, r, 3.5, 5.1); g.stroke(); }
    } else if (kind === '#') {
      for (let k = 0; k < 3; k++) {
        const a = [[-9, 7, 19], [11, 6, 17], [1, -8, 19]][k], n = noise(i, k);
        g.save(); g.translate(x + a[0], y + a[1]); g.rotate(n * 3);
        const rock = g.createLinearGradient(0, -a[2], 0, a[2]);
        rock.addColorStop(0, '#a5a19a'); rock.addColorStop(1, '#55534f');
        g.fillStyle = rock; g.strokeStyle = '#2b2622'; g.lineWidth = 1.5;
        g.beginPath();
        for (let p = 0; p < 7; p++) { const t = p / 7 * 6.283, r = a[2] * (.78 + noise(p, i + k) * .28); g.lineTo(Math.cos(t) * r, Math.sin(t) * r * .8); }
        g.closePath(); g.fill(); g.stroke(); g.restore();
      }
    }
  }
  return c;
}
export function drawSoil(ctx, layer) { ctx.drawImage(layer, X0, GROUND - 20); }

const blades = [];
for (let k = 0; k < 900; k++) blades.push([X0 + noise(k, 21) * BW, 6 + noise(k, 22) * 15, (noise(k, 23) - .5) * 10, noise(k, 24)]);
export function drawGrass(ctx, view, k, wind, snow) {
  const [light, dark] = SKIES[k].grass;
  ctx.fillStyle = dark;
  ctx.beginPath(); ctx.moveTo(view.x0 - 5, GROUND + 13);
  for (let x = Math.floor(view.x0 / 24) * 24 - 24; x <= view.x1 + 24; x += 24) ctx.lineTo(x, GROUND - 3 + Math.sin(x * .021) * 3);
  ctx.lineTo(view.x1 + 5, GROUND + 13);
  for (let x = Math.ceil(view.x1 / 24) * 24 + 24; x >= view.x0 - 24; x -= 24) ctx.lineTo(x, GROUND + 9 + noise(x, 5) * 7);
  ctx.fill();
  for (const shade of [0, 1]) {
    ctx.strokeStyle = shade ? light : dark; ctx.lineWidth = 2.1; ctx.lineCap = 'round'; ctx.beginPath();
    for (const [x, h, bend, n] of blades) {
      if ((n > .45) !== !!shade || x < view.x0 || x > view.x1) continue;
      ctx.moveTo(x, GROUND + 2); ctx.quadraticCurveTo(x, GROUND - h * .5, x + bend + wind * 3, GROUND - h);
    }
    ctx.stroke();
  }
  if (snow > .01) {
    ctx.save(); ctx.globalAlpha = snow; ctx.fillStyle = '#f5f9fb'; ctx.beginPath(); ctx.moveTo(view.x0 - 5, GROUND + 11);
    for (let x = Math.floor(view.x0 / 40) * 40 - 40; x <= view.x1 + 40; x += 40) ctx.quadraticCurveTo(x + 20, GROUND - 13 - noise(x, 2) * 9, x + 40, GROUND - 6);
    ctx.lineTo(view.x1 + 5, GROUND + 11); ctx.fill(); ctx.restore();
  }
}

// ---- Trees ------------------------------------------------------------
const BARK = [
  ['#4b2c1b', '#8d5a34', '#c98f58'],
  ['#77766f', '#d9d6c8', '#fbf8ec'],
  ['#432a22', '#7c4c36', '#a8704f'],
  ['#36322b', '#645a4a', '#8f836c'],
  ['#3f3a28', '#6d6644', '#958c60'],
  ['#4b5150', '#80877f', '#aeb3a5'],
];
// The branches of one tree, parents first, with the wood each one carries.
export function treeShape(state, who) {
  const cells = [];
  for (let c = 0; c < CELLS; c++) if (state.owner[c] === who && state.parent[c] < 0) cells.push(c);
  for (let i = 0; i < cells.length; i++) for (let c = 0; c < CELLS; c++) if (state.owner[c] === who && state.parent[c] === cells[i]) cells.push(c);
  const at = new Map(cells.map((c, i) => [c, i])), load = cells.map(() => 1);
  for (let i = cells.length - 1; i > 0; i--) if (at.has(state.parent[cells[i]])) load[at.get(state.parent[cells[i]])] += load[i];
  return {who, girth: who ? state.their[who].girth : state.girth, nodes: cells.map((c, i) => ({c, from: at.get(state.parent[c]) ?? -1, load: load[i], leaf: state.leaf[c], thirsty: state.dark[c],
    x: px(xOf(c)) + (hOf(c) ? (noise(c, 1) - .5) * 15 : 0), y: py(hOf(c)) + (hOf(c) ? (noise(c, 2) - .5) * 13 : 4)}))};
}

function limb(ctx, p, q, cx, cy, a, b, tones) {
  const N = 7, left = [], right = [];
  for (let k = 0; k <= N; k++) {
    const t = k / N, u = 1 - t, x = u * u * p.x + 2 * u * t * cx + t * t * q.x, y = u * u * p.y + 2 * u * t * cy + t * t * q.y;
    let dx = 2 * u * (cx - p.x) + 2 * t * (q.x - cx), dy = 2 * u * (cy - p.y) + 2 * t * (q.y - cy);
    const l = Math.hypot(dx, dy) || 1, w = (a + (b - a) * t) / 2;
    dx /= l; dy /= l;
    left.push([x + dy * w, y - dx * w]); right.push([x - dy * w, y + dx * w]);
  }
  ctx.fillStyle = tones[1];
  ctx.beginPath();
  for (const s of left) ctx.lineTo(s[0], s[1]);
  for (let k = N; k >= 0; k--) ctx.lineTo(right[k][0], right[k][1]);
  ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(q.x, q.y, b / 2, 0, 7); ctx.fill();
  // A dark right edge and a lit left edge round the wood.
  const edge = (side, other, share, color) => {
    ctx.fillStyle = color; ctx.beginPath();
    for (const s of side) ctx.lineTo(s[0], s[1]);
    for (let k = N; k >= 0; k--) ctx.lineTo(side[k][0] + (other[k][0] - side[k][0]) * share, side[k][1] + (other[k][1] - side[k][1]) * share);
    ctx.fill();
  };
  const leftish = left[3][0] < right[3][0];
  if (b > 24) { // thick old wood: furrows that run on from limb to limb
    const lit = leftish ? left : right, dim = leftish ? right : left, wide = (a + b) / 2;
    ctx.lineCap = ctx.lineJoin = 'round';
    for (const [f, w, tone, alpha] of [[.07, .13, 2, .55], [.2, .05, 2, .5], [.34, .035, 0, .45], [.47, .03, 2, .4], [.58, .045, 0, .5], [.7, .06, 0, .55], [.83, .12, 0, .6], [.94, .11, 0, .85]]) {
      ctx.globalAlpha = alpha; ctx.strokeStyle = tones[tone]; ctx.lineWidth = wide * w; ctx.beginPath();
      for (let k = 0; k <= N; k++) { const g = f + Math.sin(k * 1.9 + f * 40) * .012 * Math.sin(Math.PI * k / N); ctx.lineTo(lit[k][0] + (dim[k][0] - lit[k][0]) * g, lit[k][1] + (dim[k][1] - lit[k][1]) * g); }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    return {left, right};
  }
  edge(leftish ? right : left, leftish ? left : right, .34, tones[0]);
  edge(leftish ? left : right, leftish ? right : left, .24, tones[2]);
  return {left, right};
}

// Old growth: buttress roots, furrowed bark, burls and moss on the lower trunk.
function ancient(ctx, spots, nodes, base, tones) {
  const foot = spots[0], x = foot.x;
  for (const [side, reach, w] of [[-1, 1.25, .34], [1, 1.25, .34], [-1, .7, .26], [1, .75, .26]]) {
    ctx.fillStyle = side < 0 ? tones[1] : tones[0];
    ctx.beginPath(); ctx.moveTo(x + side * base * .18, GROUND - 46);
    ctx.quadraticCurveTo(x + side * base * .5, GROUND - 14, x + side * base * reach, GROUND + 9);
    ctx.lineTo(x + side * base * (reach - w * 1.6), GROUND + 9); ctx.fill();
  }
  const next = nodes.findIndex(n => n.from === 0), top = spots[next] || foot, h = foot.y - top.y;
  const bx = x + base * .14 + (top.x - x) * .5, by = foot.y - h * .5;
  ctx.fillStyle = tones[0]; ctx.beginPath(); ctx.ellipse(bx, by, 8, 10, .2, 0, 7); ctx.fill();
  ctx.fillStyle = '#1c1712'; ctx.beginPath(); ctx.ellipse(bx, by, 4.5, 6.5, .2, 0, 7); ctx.fill();
  for (let k = 0; k < 26; k++) { // moss
    const mx = x + (noise(k, 81) - .62) * base * 1.35, my = GROUND + 5 - noise(k, 82) * noise(k, 83) * 48;
    if (Math.abs(mx - x) > base * (.42 + Math.max(0, my - GROUND + 22) / 48)) continue;
    ctx.fillStyle = ['#4f7a35', '#6d9a42', '#8ab552'][k % 3]; ctx.beginPath(); ctx.ellipse(mx, my, 4 + noise(k, 84) * 4, 2.6, 0, 0, 7); ctx.fill();
  }
}

// opts: time, wind, season(c), light (map), grow(c) 0..1, leafScale, alpha
export function drawTree(ctx, tree, level, o) {
  const {who, nodes} = tree;
  if (!nodes.length) return;
  const kind = kindOf(level, who), tones = BARK[kind], old = !who && tree.girth >= OLD_GROWTH && !hOf(nodes[0].c), total = nodes[0].load;
  let base = who ? (kind === 5 ? 44 : 6 + tree.girth * [0, 5, 6, 7, 4][kind]) : [0, 13, 21, 30, 42, 86][tree.girth];
  if (hOf(nodes[0].c)) base = Math.min(base, 5 + 3 * Math.sqrt(total));
  const width = n => Math.max(3.4, base * Math.pow(n.load / total, .55));
  const spots = [];
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i], h = hOf(n.c), sway = Math.sin(o.time * .9 + n.x * .011 + h * .35) * h * h * .055 * o.wind, g = o.grow(n.c);
    const spot = {x: n.x + sway, y: n.y, g, w: width(n)};
    if (n.from >= 0 && g < 1) { const p = spots[n.from]; spot.x = p.x + (spot.x - p.x) * g; spot.y = p.y + (spot.y - p.y) * g; spot.w *= .4 + g * .6; }
    spots.push(spot);
  }
  const foot = spots[0];
  ctx.fillStyle = tones[1];
  for (let i = nodes.length - 1; i > 0; i--) {
    if (nodes[i].from < 0) continue; // a fallen piece can hold several separate branches
    const n = nodes[i], q = spots[i], p = spots[n.from], gp = nodes[n.from].from, dx = q.x - p.x, dy = q.y - p.y, len = Math.hypot(dx, dy);
    let ix = 0, iy = -1;
    if (gp >= 0) { ix = p.x - spots[gp].x; iy = p.y - spots[gp].y; const l = Math.hypot(ix, iy) || 1; ix /= l; iy /= l; }
    const startW = n.from ? Math.min(p.w, q.w * 1.45) : base * 1.12;
    const shape = limb(ctx, p, q, p.x + ix * len * .42 + dx * .12, p.y + iy * len * .42 + dy * .12, startW, q.w, tones);
    if (kind === 1 && q.w > 5) { // birch marks
      ctx.fillStyle = '#4a4a46';
      for (let k = 1; k < 7; k += 2) { const a = shape.left[k], b = shape.right[k], s = noise(n.c, k) > .5 ? 0 : .55; ctx.beginPath(); ctx.ellipse(a[0] + (b[0] - a[0]) * (s + .22), a[1] + (b[1] - a[1]) * (s + .22), q.w * .2, 1.4, 0, 0, 7); ctx.fill(); }
    }
  }
  // Root flare where the trunk meets the ground.
  if (!hOf(nodes[0].c)) {
  ctx.fillStyle = tones[1];
  ctx.beginPath(); ctx.moveTo(foot.x - base * .52, GROUND - 14); ctx.quadraticCurveTo(foot.x - base * .6, GROUND + 5, foot.x - base * 1.1, GROUND + 9);
  ctx.lineTo(foot.x + base * 1.1, GROUND + 9); ctx.quadraticCurveTo(foot.x + base * .6, GROUND + 5, foot.x + base * .52, GROUND - 14); ctx.fill();
  }
  if (old) ancient(ctx, spots, nodes, base, tones);
  if (who && kind === 5) { // the hollow
    ctx.fillStyle = '#1c1d1a'; ctx.beginPath(); ctx.ellipse(foot.x + 2, py(2) + 8, 10, 20, .1, 0, 7); ctx.fill();
    ctx.strokeStyle = tones[2]; ctx.lineWidth = 2.5; ctx.stroke();
  }
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i], q = spots[i];
    if (!hOf(n.c)) continue;
    const keep = kind === 2 ? 1 : o.leafScale, size = q.g * keep * (n.leaf ? 1 : 0);
    if (size < .02) {
      if (!n.leaf && !who && q.w < 30 && q.g === 1 && o.leafScale > .5) { ctx.fillStyle = '#d7b98a'; ctx.beginPath(); ctx.arc(q.x, q.y, 3.6, 0, 7); ctx.fill(); }
      continue;
    }
    const light = o.light ? o.light[n.c] : 3, turn = Math.sin(o.time * 1.3 + n.c) * .035 * o.wind;
    if (!who) { // a faint warm rim keeps the player's crown easy to find
      const rim = ctx.createRadialGradient(q.x, q.y, 22, q.x, q.y, 54);
      rim.addColorStop(0, '#fff3a05a'); rim.addColorStop(1, '#fff3a000');
      ctx.fillStyle = rim; ctx.beginPath(); ctx.arc(q.x, q.y, 54 * size, 0, 7); ctx.fill();
    }
    drawLeaf(ctx, who, level, o.season(n.c), light, n.c % 3, q.x, q.y, size * (n.thirsty ? .8 : 1), turn);
  }
}

export function drawRoots(ctx, state, level, grow) {
  const mine = ['#5d4029', '#b48a5c', '#e3c391'], theirs = ['#3a2c25', '#94806d', '#b5a28e'];
  const load = i => { let n = 1; for (let k = 0; k < state.root.length; k++) if (state.root[k] === i) n += load(k); return n; };
  level.rivals.forEach((r, i) => { // the old beech has shallow, rotten roots
    if (!SPECIES[r.sp].still || !state.standing[i + 1]) return;
    const x = px(r.x);
    for (const [dx, dy] of [[-22, 34], [3, 46], [24, 32]]) limb(ctx, {x, y: GROUND + 4}, {x: x + dx, y: GROUND + dy}, x + dx * .2, GROUND + dy * .6, 13, 2, theirs);
  });
  for (let i = 0; i < state.root.length; i++) {
    const from = state.root[i], who = state.rootOwner[i];
    if (from === -1 || (who && SPECIES[level.rivals[who - 1].sp].still)) continue;
    const tones = who ? theirs : mine, girth = who ? state.their[who].girth : state.girth;
    const g = grow(i), a = from === -2 ? {x: rx(i), y: GROUND + 2} : {x: rx(from), y: ry(from)}, b = {x: a.x + (rx(i) - a.x) * g, y: a.y + (ry(i) - a.y) * g};
    const w = 4 + Math.sqrt(load(i)) * 3.4, start = from === -2 ? 8 + girth * 5 : w * 1.15;
    limb(ctx, a, b, (a.x + b.x) / 2 + (noise(i, 3) - .5) * 16, (a.y + b.y) / 2 + 7, start, w * .72, tones);
    if (g === 1) { ctx.strokeStyle = tones[1]; ctx.lineWidth = 1.6; ctx.beginPath(); for (let k = 0; k < 5; k++) { const t = noise(i, k) * 3.4 - .1; ctx.moveTo(b.x, b.y); ctx.lineTo(b.x + Math.cos(t) * 21, b.y + Math.sin(t) * 17); } ctx.stroke(); }
  }
}
