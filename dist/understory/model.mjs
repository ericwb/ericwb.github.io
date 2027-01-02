// Understory rules. A state is plain data (arrays and numbers) so it can be
// copied for undo, searched by the gardener and saved as JSON.
//
// The forest is a side view: COLS columns, heights 0 (ground) to TOP. Every
// piece of tree fills one cell and hangs from a parent cell. Underground there
// are DEPTH rows of soil for roots. Only the player grows: the other trees
// stand still, except an old beech that falls on a date shown from the start.
export const COLS = 19, TOP = 9, DEPTH = 3, CELLS = COLS * (TOP + 1);
export const SEASONS = ['Spring', 'Summer', 'Autumn'];
export const STAGES = ['Seedling', 'Sapling', 'Great tree', 'Old-growth tree'];
export const OLD_GROWTH = 4; // the trunk every win needs
// Sideways drift of sunlight for each step down: spring sun stands in the east
// (left), summer sun overhead, autumn sun in the west (right).
export const DRIFT = [1, 0, -1];
export const COST = {branch: 2, root: 2};
export const TRUNK_COST = [0, 4, 6, 8];
// A trunk can only thicken on a wide enough base: pieces of root needed.
export const TRUNK_ROOTS = [0, 2, 4, 6];
export const MAX_HEIGHT = [0, 3, 5, 7, 9];
export const MAX_LEAN = [0, 2, 4, 6, 8];
export const WATER = {'.': 1, w: 4}, TAPROOT = 2; // the first root drinks more
export const SPECIES = {maple: 'Maple', birch: 'Birch', pine: 'Pine', oak: 'Oak', hazel: 'Hazel', beech: 'Old beech'};

export const cell = (x, h) => h * COLS + x;
export const xOf = c => c % COLS;
export const hOf = c => (c / COLS) | 0;
export const seasonOf = s => s.turn % 3;
export const lastTurn = level => (level.first ?? 0) + level.seasons;
export const seasonsLeft = (s, level) => lastTurn(level) - s.turn;

export const copy = s => ({...s, owner: s.owner.slice(), parent: s.parent.slice(), leaf: s.leaf.slice(), root: s.root.slice(), rootOwner: s.rootOwner.slice(), standing: s.standing.slice()});

// The cells of a full-grown neighbor as [dx, h, parent dx, parent h, leafy].
function treeCells({sp, top, spread = 1}) {
  const list = [];
  for (let h = 1; h <= top; h++) list.push([0, h, 0, h - 1, sp === 'pine' ? h > 1 : sp === 'birch' ? h > top - 4 : sp === 'hazel' ? true : h >= top - 1]);
  const rows = {birch: [top - 1, top - 2], pine: Array.from({length: Math.max(0, top - 3)}, (_, k) => k + 2), hazel: [1, 2]}[sp];
  for (let k = 1; k <= spread; k++) for (const side of [-1, 1])
    for (const h of rows ? (sp === 'pine' && k > 1 ? rows.slice(0, 2) : rows) : k === spread ? [top - 1] : [top - 1, top]) list.push([side * k, h, side * (k - 1), h, true]);
  return list;
}

export function start(level) {
  const s = {turn: level.first ?? 0, sugar: level.sugar, moves: 0, girth: level.girth ?? 1, status: 'play',
    owner: Array(CELLS).fill(-1), parent: Array(CELLS).fill(-1), leaf: Array(CELLS).fill(0),
    root: Array(COLS * DEPTH).fill(-1), rootOwner: Array(COLS * DEPTH).fill(-1), standing: [true, ...level.trees.map(() => true)]};
  const put = (who, c, from, leaf) => { s.owner[c] = who; s.parent[c] = from; s.leaf[c] = leaf; };
  put(0, cell(level.x, 0), -1, 0);
  put(0, cell(level.x, 1), cell(level.x, 0), 1);
  // Growth the player starts with: each piece hangs from an earlier neighbor.
  for (const [x, h] of level.grown ?? []) {
    const from = REACH.map(([dx, dh]) => [x - dx, h - dh]).find(([a, b]) => a >= 0 && a < COLS && b > 0 && s.owner[cell(a, b)] === 0);
    put(0, cell(x, h), cell(...from), 1);
  }
  s.root[level.x] = -2; s.rootOwner[level.x] = 0;
  for (const [x, d] of level.roots ?? []) {
    const from = REACH.map(([dx, dd]) => [x - dx, d - dd]).find(([a, b]) => a >= 0 && a < COLS && b >= 0 && s.rootOwner[b * COLS + a] === 0);
    s.root[d * COLS + x] = from[1] * COLS + from[0]; s.rootOwner[d * COLS + x] = 0;
  }
  level.trees.forEach((t, i) => {
    put(i + 1, cell(t.x, 0), -1, 0);
    for (const [dx, h, px, ph, leaf] of treeCells(t)) {
      const x = t.x + dx, from = cell(t.x + px, ph);
      if (x < 0 || x >= COLS || s.owner[cell(x, h)] >= 0 || s.owner[from] !== i + 1) continue;
      put(i + 1, cell(x, h), from, leaf ? 1 : 0);
    }
  });
  return s;
}

// A leaf is lit when no other leaf stands between it and the sun.
export function isLit(s, c, season) {
  const step = COLS - DRIFT[season];
  for (let x = xOf(c), at = c; ;) {
    x -= DRIFT[season]; at += step;
    if (at >= CELLS || x < 0 || x >= COLS) return true;
    if (s.leaf[at]) return false;
  }
}
export function lightMap(s, season) {
  const out = new Uint8Array(CELLS);
  for (let c = 0; c < CELLS; c++) out[c] = isLit(s, c, season) ? 1 : 0;
  return out;
}

// Two diagonal branches may not cross.
function crosses(s, from, to) {
  const dx = xOf(to) - xOf(from);
  if (!dx || hOf(to) === hOf(from)) return false;
  const above = from + COLS, beside = from + dx;
  return s.owner[above] >= 0 && s.parent[above] === beside;
}
const REACH = [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]];
export function branchTargets(s) {
  const cap = MAX_HEIGHT[s.girth], found = new Map();
  for (let c = 0; c < CELLS; c++) {
    if (s.owner[c] !== 0) continue;
    const x = xOf(c), h = hOf(c);
    for (let k = 0; k < 5; k++) {
      const nx = x + REACH[k][0], nh = h + REACH[k][1], to = nh * COLS + nx;
      if (nx < 0 || nx >= COLS || nh > cap || nh < 1 || s.owner[to] >= 0) continue;
      const old = found.get(to);
      if ((old && old.far <= k) || crosses(s, c, to)) continue;
      found.set(to, {from: c, far: k});
    }
  }
  return found;
}
export const soilAt = (level, i) => level.soil[(i / COLS) | 0][i % COLS]; // rocks (#) stop roots
export function rootTargets(s, level) {
  const found = new Map();
  for (let i = 0; i < s.root.length; i++) {
    if (s.rootOwner[i] !== 0) continue;
    const x = i % COLS, d = (i / COLS) | 0;
    for (const [dx, dd] of REACH) {
      const nx = x + dx, nd = d + dd, to = nd * COLS + nx;
      if (nx < 0 || nx >= COLS || nd >= DEPTH || s.root[to] !== -1 || found.has(to) || soilAt(level, to) === '#') continue;
      found.set(to, {from: i});
    }
  }
  return found;
}

export const rootCount = s => { let n = 0; for (const o of s.rootOwner) if (o === 0) n++; return n; };
export function water(s, level, season = seasonOf(s)) {
  let total = 0;
  for (let i = 0; i < s.root.length; i++) if (s.rootOwner[i] === 0) {
    const wet = soilAt(level, i) === 'w';
    if (level.dry && season === 1 && !wet) continue; // only pockets last through a dry summer
    total += s.root[i] === -2 ? TAPROOT : WATER[wet ? 'w' : '.'];
  }
  return total;
}
export function sunlit(s, season = seasonOf(s)) {
  let n = 0;
  for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0 && s.leaf[c] && isLit(s, c, season)) n++;
  return n;
}
export function height(s, who = 0) { let top = 0; for (let c = 0; c < CELLS; c++) if (s.owner[c] === who) top = hOf(c); return top; }
// Sideways pull of the crown: each leaf counts its distance from the trunk.
export function lean(s, level) {
  let sum = 0;
  for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0 && s.leaf[c]) sum += xOf(c) - level.x;
  return sum;
}
export const balanced = (s, level) => Math.abs(lean(s, level)) <= MAX_LEAN[s.girth];
// Glowing spots that hold one of your leaves in the sun this season.
export const spots = level => level.lights.map(([x, h]) => cell(x, h));
export const reached = (s, level, season = seasonOf(s)) => spots(level).filter(c => s.owner[c] === 0 && s.leaf[c] && isLit(s, c, season));
export const solved = (s, level) => s.girth >= OLD_GROWTH && reached(s, level).length === level.lights.length && balanced(s, level);

function cut(s, c) {
  // Remove a cell and everything growing from it.
  const gone = [c], who = s.owner[c];
  for (let i = 0; i < gone.length; i++)
    for (let k = 0; k < CELLS; k++) if (s.owner[k] === who && s.parent[k] === gone[i]) gone.push(k);
  for (const g of gone) { s.owner[g] = -1; s.parent[g] = -1; s.leaf[g] = 0; }
  return gone;
}
// A storm snaps the outermost branches on the heavy side of the crown.
function storm(n, level) {
  const gone = [];
  while (!balanced(n, level)) {
    const pull = Math.sign(lean(n, level));
    let worst = -1, far = 0;
    for (let c = COLS; c < CELLS; c++) {
      if (n.owner[c] !== 0 || !n.leaf[c]) continue;
      const out = (xOf(c) - level.x) * pull + hOf(c) / 100;
      if (out > far) { far = out; worst = c; }
    }
    gone.push(...cut(n, worst));
  }
  return gone;
}

// Player moves: {type: 'branch' | 'root' | 'trunk' | 'prune', at}.
// Returns a new state, or null if the move is not allowed.
export function act(s, level, action) {
  if (s.status !== 'play') return null;
  const {type, at} = action, n = copy(s);
  if (type === 'branch') {
    const spot = branchTargets(s).get(at);
    if (!spot || s.sugar < COST.branch) return null;
    n.owner[at] = 0; n.parent[at] = spot.from; n.leaf[at] = 1; n.sugar -= COST.branch;
  } else if (type === 'root') {
    const spot = rootTargets(s, level).get(at);
    if (!spot || s.sugar < COST.root) return null;
    n.root[at] = spot.from; n.rootOwner[at] = 0; n.sugar -= COST.root;
  } else if (type === 'trunk') {
    if (s.girth >= OLD_GROWTH || s.sugar < TRUNK_COST[s.girth] || rootCount(s) < TRUNK_ROOTS[s.girth]) return null;
    n.sugar -= TRUNK_COST[s.girth]; n.girth++;
  } else if (type === 'prune') {
    if (s.owner[at] !== 0 || hOf(at) < 1 || (hOf(at) === 1 && xOf(at) === level.x)) return null;
    cut(n, at);
  } else return null;
  n.moves++;
  return n;
}

// Finish the season: the sun shines and sugar is made. If every glowing spot
// is reached the puzzle is solved; otherwise autumn brings a storm, and an old
// beech falls when its time has come.
export function endSeason(s, level) {
  const n = copy(s), sun = sunlit(s), drink = water(s, level), made = Math.min(sun, drink), events = {sun, water: drink, made, snapped: [], fell: []};
  n.sugar += made;
  if (solved(s, level)) { n.status = 'won'; return {state: n, events}; }
  if (seasonOf(s) === 2) events.snapped = storm(n, level);
  level.trees.forEach((t, i) => {
    if (t.falls !== s.turn) return;
    n.standing[i + 1] = false;
    events.fell.push(i + 1);
    cut(n, cell(t.x, 0));
  });
  n.turn++;
  if (n.turn >= lastTurn(level)) n.status = 'late';
  return {state: n, events};
}

// Stars for solving in a number of moves.
export const starsFor = (level, moves) => moves <= level.par ? 3 : moves <= level.par + 2 ? 2 : 1;
