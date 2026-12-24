// Understory rules. A state is plain data (arrays and numbers) so it can be
// copied for undo, simulated for the forecast and saved as JSON.
//
// The forest is a side view: COLS columns, heights 0 (ground) to TOP. Every
// piece of tree fills one cell and hangs from a parent cell. Underground there
// are DEPTH rows of soil for roots.
export const COLS = 19, TOP = 9, DEPTH = 3, CELLS = COLS * (TOP + 1);
export const SEASONS = ['Spring', 'Summer', 'Autumn'];
export const STAGES = ['Seedling', 'Sapling', 'Young tree', 'Great tree'];
// Sideways drift of sunlight for each step down: spring sun stands in the east
// (left), summer sun overhead, autumn sun in the west (right).
export const DRIFT = [1, 0, -1];
export const FULL = 3, DAPPLED = 1;
const LIGHT = [FULL, DAPPLED, 0];
export const COST = {branch: 2, root: 2, leaf: 1};
export const TRUNK_COST = [0, 6, 10, 14];
export const MAX_HEIGHT = [0, 3, 5, 7, 9];
export const MAX_LEAN = [0, 3, 6, 10, 15];
export const WATER = {'.': 2, w: 5};
export const WITHER = 2;

export const SPECIES = {
  birch: {name: 'Birch', rate: [1, 1, 0], up: 3, light: .5, side: 1.5, spread: 1, top: 7},
  pine: {name: 'Pine', rate: [1, 1, 1], up: 1.6, light: .4, side: 1.2, spread: 2, top: 8},
  oak: {name: 'Oak', rate: [1, 2, 1], up: 1, light: 1, side: .15, spread: 4, top: 6},
  hazel: {name: 'Hazel', rate: [2, 1, 1], up: .3, light: .8, side: .2, spread: 4, top: 3},
  beech: {name: 'Old beech', still: true},
};

export const cell = (x, h) => h * COLS + x;
export const xOf = c => c % COLS;
export const hOf = c => (c / COLS) | 0;
export const seasonOf = s => s.turn % 3;
export const yearOf = s => ((s.turn / 3) | 0) + 1;

export function copy(s) {
  return {...s, owner: s.owner.slice(), parent: s.parent.slice(), leaf: s.leaf.slice(), dark: s.dark.slice(),
    root: s.root.slice(), intents: s.intents, standing: s.standing.slice()};
}

const hash = (a, b, c) => {
  let n = Math.imul(a + 1, 374761393) ^ Math.imul(b + 7, 668265263) ^ Math.imul(c + 3, 2147483647);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

export function start(level) {
  const s = {
    turn: 0, sugar: level.sugar ?? 6, girth: 1, status: 'play',
    owner: Array(CELLS).fill(-1), parent: Array(CELLS).fill(-1), leaf: Array(CELLS).fill(0), dark: Array(CELLS).fill(0),
    root: Array(COLS * DEPTH).fill(-1), intents: [], standing: [true, ...level.rivals.map(() => true)],
  };
  const put = (who, c, from, leaf) => { s.owner[c] = who; s.parent[c] = from; s.leaf[c] = leaf; };
  put(0, cell(level.x, 0), -1, 0);
  put(0, cell(level.x, 1), cell(level.x, 0), 1);
  s.root[level.x] = -2;
  level.rivals.forEach((r, i) => {
    const who = i + 1;
    put(who, cell(r.x, 0), -1, 0);
    if (SPECIES[r.sp].still) {
      for (let h = 1; h <= r.top; h++) put(who, cell(r.x, h), cell(r.x, h - 1), h >= r.top - 1 ? 1 : 0);
      for (let k = 1; k <= r.spread; k++) for (const side of [-1, 1]) {
        const x = r.x + side * k;
        if (x < 0 || x >= COLS) continue;
        for (const h of k === r.spread ? [r.top - 1] : [r.top - 1, r.top]) put(who, cell(x, h), cell(x - side, h), 1);
      }
    } else put(who, cell(r.x, 1), cell(r.x, 0), 1);
  });
  // Older rivals get a head start, growing in turn as they would in play.
  const oldest = Math.max(0, ...level.rivals.map(r => r.age ?? 0));
  for (let k = oldest; k > 0; k--) level.rivals.forEach((r, i) => {
    if ((r.age ?? 0) < k) return;
    const plan = planFor(s, level, i + 1, 1, k);
    if (plan.length) put(i + 1, plan[0].to, plan[0].from, 1);
  });
  s.intents = plans(s, level);
  return s;
}

// Light reaching every cell (what a leaf there would catch) in a season.
export function lightMap(s, season) {
  const drift = DRIFT[season], shade = new Uint8Array(CELLS), out = new Uint8Array(CELLS);
  for (let h = TOP; h >= 0; h--) for (let x = 0; x < COLS; x++) {
    const c = h * COLS + x, sx = x - drift;
    if (h < TOP && sx >= 0 && sx < COLS) {
      const above = c + COLS - drift;
      shade[c] = shade[above] + s.leaf[above];
    }
    out[c] = LIGHT[Math.min(2, shade[c])];
  }
  return out;
}

const depthOf = (s, c) => { let n = 0; while (s.parent[c] >= 0) { c = s.parent[c]; n++; } return n; };
// Two diagonal branches may not cross.
function crosses(s, from, to) {
  const dx = xOf(to) - xOf(from);
  if (!dx || hOf(to) === hOf(from)) return false;
  const above = from + COLS, beside = from + dx;
  return s.owner[above] >= 0 && s.parent[above] === beside;
}
const REACH = [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]];
function reach(s, who, cap) {
  const found = new Map();
  for (let c = 0; c < CELLS; c++) {
    if (s.owner[c] !== who) continue;
    const x = xOf(c), h = hOf(c);
    for (let k = 0; k < 5; k++) {
      const nx = x + REACH[k][0], nh = h + REACH[k][1];
      if (nx < 0 || nx >= COLS || nh > cap || nh < 1) continue;
      const to = cell(nx, nh);
      if (s.owner[to] >= 0 || crosses(s, c, to)) continue;
      const far = depthOf(s, c) + (k > 2 ? .5 : k ? .1 : 0), old = found.get(to);
      if (!old || far < old.far) found.set(to, {from: c, far});
    }
  }
  return found;
}

// Where a rival grows next: each species weighs height, light and spread.
function planFor(s, level, who, count, salt) {
  const r = level.rivals[who - 1], sp = SPECIES[r.sp];
  if (sp.still || !s.standing[who] || count < 1) return [];
  const maps = [0, 1, 2].map(k => lightMap(s, k)), options = [];
  for (const [to, {from}] of reach(s, who, sp.top)) {
    const dx = Math.abs(xOf(to) - r.x), h = hOf(to);
    if (dx > sp.spread || (r.sp === 'pine' && h === 1)) continue;
    const light = maps[0][to] + maps[1][to] + maps[2][to];
    if (!light) continue;
    options.push({who, to, from, score: sp.up * h + sp.light * light - sp.side * dx + hash(to, who, salt)});
  }
  return options.sort((a, b) => b.score - a.score).slice(0, count).map(({who, to, from}) => ({who, to, from}));
}
function plans(s, level) {
  const season = seasonOf(s), light = lightMap(s, season), sum = level.rivals.map(() => 0), taken = new Set(), out = [];
  for (let c = 0; c < CELLS; c++) if (s.owner[c] > 0 && s.leaf[c]) sum[s.owner[c] - 1] += light[c];
  level.rivals.forEach((r, i) => {
    const sp = SPECIES[r.sp];
    if (sp.still) return;
    // A rival kept in the shade has less to grow with.
    const count = Math.min(sp.rate[season], Math.ceil(sum[i] / 5));
    for (const p of planFor(s, level, i + 1, count, s.turn)) if (!taken.has(p.to)) { taken.add(p.to); out.push(p); }
  });
  return out;
}

export const branchTargets = s => reach(s, 0, MAX_HEIGHT[s.girth]);
export function rootTargets(s, level) {
  const found = new Map();
  for (let i = 0; i < s.root.length; i++) {
    if (s.root[i] === -1) continue;
    const x = i % COLS, d = (i / COLS) | 0;
    for (const [dx, dd] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) {
      const nx = x + dx, nd = d + dd, to = nd * COLS + nx;
      if (nx < 0 || nx >= COLS || nd >= DEPTH || s.root[to] !== -1 || found.has(to) || !WATER[soilAt(level, to)]) continue;
      found.set(to, {from: i});
    }
  }
  return found;
}
// Rocks (#) stop roots; so does the ground right under another trunk.
export function soilAt(level, i) {
  if (i < COLS && level.rivals.some(r => r.x === i)) return '#';
  return level.soil[(i / COLS) | 0][i % COLS];
}

export function water(s, level) {
  let total = 0;
  for (let i = 0; i < s.root.length; i++) if (s.root[i] !== -1) total += WATER[soilAt(level, i)] ?? 2;
  return level.dry && seasonOf(s) === 1 ? Math.floor(total / 2) : total;
}
export const wood = s => { let n = 0; for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0) n++; return n; };
export const upkeep = s => Math.floor(wood(s) / 3);
export function height(s) { let top = 0; for (let c = 0; c < CELLS; c++) if (s.owner[c] === 0) top = hOf(c); return top; }
// Sideways pull of the crown: each leaf counts its distance from the trunk.
export function lean(s, level) {
  let sum = 0;
  for (let c = 0; c < CELLS; c++) if (s.owner[c] === 0 && s.leaf[c]) sum += xOf(c) - level.x;
  return sum;
}
export function sunlit(s, light = lightMap(s, seasonOf(s))) {
  let full = 0, sun = 0;
  for (let c = 0; c < CELLS; c++) if (s.owner[c] === 0 && s.leaf[c]) { sun += light[c]; if (light[c] === FULL) full++; }
  return {full, sun};
}

function cut(s, c) {
  // Remove a cell and everything growing from it.
  const gone = [c], who = s.owner[c];
  for (let i = 0; i < gone.length; i++)
    for (let k = 0; k < CELLS; k++) if (s.owner[k] === who && s.parent[k] === gone[i]) gone.push(k);
  for (const g of gone) { s.owner[g] = -1; s.parent[g] = -1; s.leaf[g] = 0; s.dark[g] = 0; }
  return gone;
}

// Player actions: {type: 'branch' | 'leaf' | 'root' | 'trunk' | 'prune', at}.
// Returns a new state, or null if the action is not allowed.
export function act(s, level, action) {
  if (s.status !== 'play') return null;
  const {type, at} = action, n = copy(s);
  if (type === 'branch') {
    const spot = branchTargets(s).get(at);
    if (!spot || s.sugar < COST.branch) return null;
    n.owner[at] = 0; n.parent[at] = spot.from; n.leaf[at] = 1; n.dark[at] = 0; n.sugar -= COST.branch;
  } else if (type === 'leaf') {
    if (s.owner[at] !== 0 || s.leaf[at] || hOf(at) < 1 || s.sugar < COST.leaf) return null;
    n.leaf[at] = 1; n.dark[at] = 0; n.sugar -= COST.leaf;
  } else if (type === 'root') {
    const spot = rootTargets(s, level).get(at);
    if (!spot || s.sugar < COST.root) return null;
    n.root[at] = spot.from; n.sugar -= COST.root;
  } else if (type === 'trunk') {
    if (s.girth > 3 || s.sugar < TRUNK_COST[s.girth]) return null;
    n.sugar -= TRUNK_COST[s.girth]; n.girth++;
  } else if (type === 'prune') {
    if (s.owner[at] !== 0 || hOf(at) < 1 || (hOf(at) === 1 && xOf(at) === level.x)) return null;
    cut(n, at);
  } else return null;
  return n;
}

// Finish the season: rivals grow, the sun shines, sugar is made, neglected
// leaves wither and, after autumn, a storm tests the balance of the crown.
export function endSeason(s, level) {
  const n = copy(s), season = seasonOf(s), events = {grown: [], blocked: [], withered: [], starved: [], snapped: [], fell: []};
  for (const p of s.intents) {
    if (n.owner[p.to] >= 0 || n.owner[p.from] !== p.who || crosses(n, p.from, p.to)) { events.blocked.push(p); continue; }
    n.owner[p.to] = p.who; n.parent[p.to] = p.from; n.leaf[p.to] = 1; n.dark[p.to] = 0;
    events.grown.push(p);
  }
  const light = lightMap(n, season), {full, sun} = sunlit(n, light);
  const drink = water(n, level), made = Math.min(sun, drink), eat = upkeep(n);
  Object.assign(events, {light, sun, water: drink, made, upkeep: eat, full});
  n.sugar += made - eat;
  if (n.sugar < 0) {
    // Hungry: drop the leaves that earn least.
    const leaves = [];
    for (let c = 0; c < CELLS; c++) if (n.owner[c] === 0 && n.leaf[c]) leaves.push(c);
    leaves.sort((a, b) => light[a] - light[b] || a - b);
    for (const c of leaves.slice(0, -n.sugar)) { n.leaf[c] = 0; events.starved.push(c); }
    n.sugar = 0;
  }
  for (let c = 0; c < CELLS; c++) {
    const who = n.owner[c];
    if (who < 0 || !n.leaf[c] || (who && SPECIES[level.rivals[who - 1].sp].still)) continue;
    n.dark[c] = light[c] ? 0 : n.dark[c] + 1;
    if (n.dark[c] >= WITHER) { n.leaf[c] = 0; n.dark[c] = 0; events.withered.push(c); }
  }
  // Rivals drop dead twigs, which opens the space again.
  for (const c of events.withered) if (n.owner[c] > 0 && !n.parent.includes(c) && hOf(c) > 1) cut(n, c);
  if (sun >= level.goal.sun && height(n) >= level.goal.height && !events.starved.length) {
    n.status = 'won';
    return {state: n, events};
  }
  if (season === 2) {
    const limit = MAX_LEAN[n.girth];
    for (let pull = lean(n, level); Math.abs(pull) > limit; pull = lean(n, level)) {
      let worst = -1, far = 0;
      for (let c = 0; c < CELLS; c++) {
        if (n.owner[c] !== 0 || !n.leaf[c]) continue;
        const out = (xOf(c) - level.x) * Math.sign(pull) + hOf(c) / 100;
        if (out > far) { far = out; worst = c; }
      }
      events.snapped.push(...cut(n, worst));
    }
  }
  level.rivals.forEach((r, i) => {
    if (r.falls !== undefined && s.turn === r.falls) {
      n.standing[i + 1] = false;
      events.fell.push(i + 1);
      cut(n, cell(r.x, 0));
    }
  });
  n.turn++;
  if (!n.leaf.some((l, c) => l && n.owner[c] === 0) && n.sugar < COST.leaf) n.status = 'dead';
  else if (n.turn >= level.years * 3) n.status = 'late';
  n.intents = plans(n, level);
  return {state: n, events};
}

// Stars for winning after a number of seasons.
export const starsFor = (level, seasons) => seasons <= level.pars[0] ? 3 : seasons <= level.pars[1] ? 2 : 1;
