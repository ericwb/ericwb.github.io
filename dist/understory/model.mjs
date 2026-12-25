// Understory rules. A state is plain data (arrays and numbers) so it can be
// copied for undo, simulated for the forecast and saved as JSON.
//
// The forest is a side view: COLS columns, heights 0 (ground) to TOP. Every
// piece of tree fills one cell and hangs from a parent cell. Underground there
// are DEPTH rows of soil for roots.
export const COLS = 19, TOP = 9, DEPTH = 3, CELLS = COLS * (TOP + 1);
export const SEASONS = ['Spring', 'Summer', 'Autumn'];
export const STAGES = ['Seedling', 'Sapling', 'Young tree', 'Great tree', 'Old-growth tree'];
export const OLD_GROWTH = 5; // the trunk every win needs
// Sideways drift of sunlight for each step down: spring sun stands in the east
// (left), summer sun overhead, autumn sun in the west (right).
export const DRIFT = [1, 0, -1];
export const FULL = 3, DAPPLED = 1;
const LIGHT = [FULL, DAPPLED, 0];
export const COST = {branch: 2, root: 2, leaf: 1};
export const TRUNK_COST = [0, 6, 10, 14, 24];
// A trunk can only thicken on a wide enough base: pieces of root needed.
export const TRUNK_ROOTS = [0, 3, 6, 10, 14];
export const MAX_HEIGHT = [0, 3, 5, 7, 9, 9];
export const MAX_LEAN = [0, 3, 6, 10, 15, 22];
export const WATER = {'.': 3, w: 6}, TAPROOT = 5; // the first root drinks more
export const WOOD_PER_SUGAR = 5;
export const WITHER = 2;

// Neighbors: rate is the most branches bought in a season; up, light and side
// weigh height, light and spread when choosing where; spread and top are limits.
export const SPECIES = {
  birch: {name: 'Birch', rate: [1, 1, 1], up: 3, light: .5, side: 1.5, spread: 1, top: 7},
  pine: {name: 'Pine', rate: [1, 1, 1], up: 1.6, light: .4, side: 1.2, spread: 2, top: 8},
  oak: {name: 'Oak', rate: [1, 2, 1], up: 1, light: 1, side: .15, spread: 4, top: 6},
  hazel: {name: 'Hazel', rate: [1, 2, 1], up: .3, light: .8, side: .2, spread: 4, top: 3},
  beech: {name: 'Old beech', still: true},
};

export const cell = (x, h) => h * COLS + x;
export const xOf = c => c % COLS;
export const hOf = c => (c / COLS) | 0;
export const seasonOf = s => s.turn % 3;
export const yearOf = s => ((s.turn / 3) | 0) + 1;

export function copy(s) {
  return {...s, owner: s.owner.slice(), parent: s.parent.slice(), leaf: s.leaf.slice(), dark: s.dark.slice(),
    root: s.root.slice(), rootOwner: s.rootOwner.slice(), their: s.their.map(t => t && {...t}), intents: s.intents, standing: s.standing.slice()};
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
    root: Array(COLS * DEPTH).fill(-1), rootOwner: Array(COLS * DEPTH).fill(-1), intents: [], standing: [true, ...level.rivals.map(() => true)],
    // Neighbors keep sugar and a trunk of their own. Index 0 is the player, held above.
    their: [null, ...level.rivals.map(() => ({sugar: 6, girth: 1}))],
  };
  const put = (who, c, from, leaf) => { s.owner[c] = who; s.parent[c] = from; s.leaf[c] = leaf; };
  put(0, cell(level.x, 0), -1, 0);
  put(0, cell(level.x, 1), cell(level.x, 0), 1);
  s.root[level.x] = -2;
  s.rootOwner[level.x] = 0;
  level.rivals.forEach((r, i) => {
    const who = i + 1;
    put(who, cell(r.x, 0), -1, 0);
    s.root[r.x] = -2;
    s.rootOwner[r.x] = who;
    if (SPECIES[r.sp].still) {
      for (let h = 1; h <= r.top; h++) put(who, cell(r.x, h), cell(r.x, h - 1), h >= r.top - 1 ? 1 : 0);
      for (let k = 1; k <= r.spread; k++) for (const side of [-1, 1]) {
        const x = r.x + side * k;
        if (x < 0 || x >= COLS) continue;
        for (const h of k === r.spread ? [r.top - 1] : [r.top - 1, r.top]) put(who, cell(x, h), cell(x - side, h), 1);
      }
    } else put(who, cell(r.x, 1), cell(r.x, 0), 1);
  });
  // Older neighbors have lived a few seasons already, by the same rules.
  const oldest = Math.max(0, ...level.rivals.map(r => r.age ?? 0));
  for (let k = oldest; k > 0; k--) {
    const season = (3 - k % 3) % 3;
    level.rivals.forEach((r, i) => {
      if ((r.age ?? 0) >= k) for (const p of planFor(s, level, i + 1, season)) growPlan(s, p);
    });
    const light = lightMap(s, season);
    level.rivals.forEach((r, i) => { if ((r.age ?? 0) >= k && !SPECIES[r.sp].still) feed(s, level, i + 1, season, light); });
  }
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

export const girthOf = (s, who) => who ? s.their[who].girth : s.girth;
export const sugarOf = (s, who) => who ? s.their[who].sugar : s.sugar;
export const rootCount = (s, who = 0) => { let n = 0; for (const o of s.rootOwner) if (o === who) n++; return n; };
const setSugar = (s, who, v) => { if (who) s.their[who].sugar = v; else s.sugar = v; };

// Whether a neighbor's planned growth is still possible, and doing it.
function canGrow(s, p) {
  if (p.type === 'trunk') return rootCount(s, p.who) >= TRUNK_ROOTS[s.their[p.who].girth];
  if (p.type === 'root') return s.root[p.to] === -1 && s.rootOwner[p.from] === p.who;
  if (p.type === 'leaf') return s.owner[p.to] === p.who;
  return s.owner[p.to] < 0 && s.owner[p.from] === p.who && hOf(p.to) <= MAX_HEIGHT[s.their[p.who].girth] && !crosses(s, p.from, p.to);
}
export function growPlan(s, p) {
  const t = s.their[p.who];
  if (p.type === 'trunk') { t.sugar -= TRUNK_COST[t.girth]; t.girth++; return; }
  t.sugar -= COST[p.type];
  if (p.type === 'root') { s.root[p.to] = p.from; s.rootOwner[p.to] = p.who; return; }
  if (p.type === 'branch') { s.owner[p.to] = p.who; s.parent[p.to] = p.from; }
  s.leaf[p.to] = 1; s.dark[p.to] = 0;
}

// What a neighbor buys this season: at most level.pace things. It pays the same prices and obeys the same
// height, root and balance limits as the player; species only differ in taste.
function planFor(s, level, who, season) {
  const r = level.rivals[who - 1], sp = SPECIES[r.sp], out = [];
  if (sp.still || !s.standing[who]) return out;
  const n = copy(s), me = n.their[who], maps = [0, 1, 2].map(k => lightMap(s, k)), now = maps[season];
  const buy = p => { p.who = who; growPlan(n, p); out.push(p); };
  let sun = sunlit(n, now, who).sun, branches = 0;
  for (let k = 0; k < (level.pace ?? 2) && me.sugar > 0; k++) {
    if (!n.leaf.some((l, c) => l && n.owner[c] === who)) {
      let best = -1;
      for (let c = COLS; c < CELLS; c++) if (n.owner[c] === who && (best < 0 || now[c] >= now[best])) best = c;
      if (best < 0) break;
      buy({type: 'leaf', to: best}); sun += now[best];
      continue;
    }
    const drink = water(n, level, who, season), tall = height(n, who), stuck = me.girth < 4 && MAX_HEIGHT[me.girth] < sp.top && tall >= MAX_HEIGHT[me.girth];
    const shortOfRoots = stuck && rootCount(n, who) < TRUNK_ROOTS[me.girth];
    if (stuck && !shortOfRoots && me.sugar >= TRUNK_COST[me.girth]) { buy({type: 'trunk'}); continue; }
    if (me.sugar < COST.branch) break;
    if (sun > drink || (shortOfRoots && sun >= 6)) {
      let best = null, wet = -1;
      // Neighbors keep to soil nearer their trunk than the player's, so the
      // player is never walled in.
      if (rootCount(n, who) < 12) for (const [to, {from}] of rootTargets(n, level, who)) {
        const x = to % COLS;
        if (Math.abs(x - r.x) > 3 || Math.abs(x - level.x) <= Math.abs(x - r.x)) continue;
        const value = WATER[soilAt(level, to)] - Math.abs(to % COLS - r.x) * .1 + hash(to, who, 1) * .3;
        if (value > wet) { wet = value; best = {type: 'root', to, from}; }
      }
      if (best) { buy(best); continue; }
    }
    // Save up for the trunk once there is an income to save.
    if ((stuck && !shortOfRoots && sun >= 9) || branches >= sp.rate[season]) break;
    let best = null, top = -Infinity;
    const pull = lean(n, level, who), limit = MAX_LEAN[me.girth];
    for (const [to, {from}] of reach(n, who, Math.min(sp.top, MAX_HEIGHT[me.girth]))) {
      const dx = xOf(to) - r.x, h = hOf(to), light = maps[0][to] + maps[1][to] + maps[2][to];
      if (Math.abs(dx) > sp.spread || (r.sp === 'pine' && h === 1) || light < 3) continue;
      if (Math.abs(pull + dx) > limit && Math.abs(pull + dx) > Math.abs(pull)) continue;
      const score = sp.up * h + sp.light * light - sp.side * Math.abs(dx) + hash(to, who, s.turn + (level.seed ?? 0) * 31);
      if (score > top) { top = score; best = {type: 'branch', to, from}; }
    }
    if (!best) break;
    buy(best); branches++; sun += now[best.to];
  }
  return out;
}
const plans = (s, level) => level.rivals.flatMap((r, i) => planFor(s, level, i + 1, seasonOf(s)));

// One tree's harvest: sugar in, upkeep out, leaves dropped when it runs short.
function feed(n, level, who, season, light) {
  const {full, sun} = sunlit(n, light, who), drink = water(n, level, who, season), made = Math.min(sun, drink), eat = upkeep(n, who), starved = [];
  let left = sugarOf(n, who) + made - eat;
  if (left < 0) {
    const leaves = [];
    for (let c = 0; c < CELLS; c++) if (n.owner[c] === who && n.leaf[c]) leaves.push(c);
    leaves.sort((a, b) => light[a] - light[b] || a - b);
    for (const c of leaves.slice(0, -left)) { n.leaf[c] = 0; starved.push(c); }
    left = 0;
  }
  setSugar(n, who, left);
  return {sun, full, water: drink, made, upkeep: eat, starved};
}
// A storm snaps the outermost branches on the heavy side of a crown.
function storm(n, level, who) {
  const limit = MAX_LEAN[girthOf(n, who)], base = baseOf(level, who), gone = [];
  for (let pull = lean(n, level, who); Math.abs(pull) > limit; pull = lean(n, level, who)) {
    let worst = -1, far = 0;
    for (let c = 0; c < CELLS; c++) {
      if (n.owner[c] !== who || !n.leaf[c]) continue;
      const out = (xOf(c) - base) * Math.sign(pull) + hOf(c) / 100;
      if (out > far) { far = out; worst = c; }
    }
    gone.push(...cut(n, worst));
  }
  return gone;
}

// Whether the trunk is what holds the player back: as tall as it allows, or as
// tall as the glade asks, and not yet old growth.
export const outgrown = (s, level) => s.girth < OLD_GROWTH && height(s) >= Math.min(level.goal.height, MAX_HEIGHT[s.girth]);

export const branchTargets = s => reach(s, 0, MAX_HEIGHT[s.girth]);
export function rootTargets(s, level, who = 0) {
  const found = new Map();
  for (let i = 0; i < s.root.length; i++) {
    if (s.rootOwner[i] !== who) continue;
    const x = i % COLS, d = (i / COLS) | 0;
    for (const [dx, dd] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) {
      const nx = x + dx, nd = d + dd, to = nd * COLS + nx;
      if (nx < 0 || nx >= COLS || nd >= DEPTH || s.root[to] !== -1 || found.has(to) || !WATER[soilAt(level, to)]) continue;
      found.set(to, {from: i});
    }
  }
  return found;
}
export const soilAt = (level, i) => level.soil[(i / COLS) | 0][i % COLS]; // rocks (#) stop roots
export const baseOf = (level, who) => who ? level.rivals[who - 1].x : level.x;

export function water(s, level, who = 0, season = seasonOf(s)) {
  let total = 0;
  for (let i = 0; i < s.root.length; i++) if (s.rootOwner[i] === who) total += s.root[i] === -2 ? TAPROOT : WATER[soilAt(level, i)];
  return level.dry && season === 1 ? Math.floor(total / 2) : total;
}
export const wood = (s, who = 0) => { let n = 0; for (let c = COLS; c < CELLS; c++) if (s.owner[c] === who) n++; return n; };
export const upkeep = (s, who = 0) => Math.floor(wood(s, who) / WOOD_PER_SUGAR);
export function height(s, who = 0) { let top = 0; for (let c = 0; c < CELLS; c++) if (s.owner[c] === who) top = hOf(c); return top; }
// Sideways pull of a crown: each leaf counts its distance from the trunk.
export function lean(s, level, who = 0) {
  let sum = 0;
  for (let c = 0; c < CELLS; c++) if (s.owner[c] === who && s.leaf[c]) sum += xOf(c) - baseOf(level, who);
  return sum;
}
export function sunlit(s, light = lightMap(s, seasonOf(s)), who = 0) {
  let full = 0, sun = 0;
  for (let c = 0; c < CELLS; c++) if (s.owner[c] === who && s.leaf[c]) { sun += light[c]; if (light[c] === FULL) full++; }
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

// How many pieces of root the player could have in all, given the soil that
// rocks and neighbors leave open.
export function rootRoom(s, level) {
  const n = copy(s);
  for (let more = rootTargets(n, level); more.size; more = rootTargets(n, level)) for (const [to, {from}] of more) { n.root[to] = from; n.rootOwner[to] = 0; }
  return rootCount(n);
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
    n.root[at] = spot.from; n.rootOwner[at] = 0; n.sugar -= COST.root;
  } else if (type === 'trunk') {
    if (s.girth >= OLD_GROWTH || s.sugar < TRUNK_COST[s.girth] || rootCount(s) < TRUNK_ROOTS[s.girth]) return null;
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
  const n = copy(s), season = seasonOf(s), events = {grown: [], blocked: [], withered: [], snapped: [], broken: [], fell: []};
  for (const p of s.intents) {
    // Growth that lost its place is not paid for.
    if (!canGrow(n, p)) { events.blocked.push(p); continue; }
    growPlan(n, p);
    events.grown.push(p);
  }
  const light = lightMap(n, season), alive = who => n.standing[who] && !(who && SPECIES[level.rivals[who - 1].sp].still);
  Object.assign(events, {light}, feed(n, level, 0, season, light));
  const {sun} = events;
  for (let who = 1; who <= level.rivals.length; who++) if (alive(who)) feed(n, level, who, season, light);
  for (let c = 0; c < CELLS; c++) {
    const who = n.owner[c];
    if (who < 0 || !n.leaf[c] || (who && SPECIES[level.rivals[who - 1].sp].still)) continue;
    n.dark[c] = light[c] ? 0 : n.dark[c] + 1;
    if (n.dark[c] >= WITHER) { n.leaf[c] = 0; n.dark[c] = 0; events.withered.push(c); }
  }
  // Rivals drop dead twigs, which opens the space again.
  for (const c of events.withered) if (n.owner[c] > 0 && !n.parent.includes(c) && hOf(c) > 1) cut(n, c);
  if (sun >= level.goal.sun && height(n) >= level.goal.height && n.girth >= OLD_GROWTH && !events.starved.length) {
    n.status = 'won';
    return {state: n, events};
  }
  if (season === 2) {
    events.snapped = storm(n, level, 0);
    for (let who = 1; who <= level.rivals.length; who++) if (alive(who)) events.broken.push({who, cells: storm(n, level, who)});
    events.broken = events.broken.filter(b => b.cells.length);
  }
  level.rivals.forEach((r, i) => {
    if (r.falls !== undefined && s.turn === r.falls) {
      n.standing[i + 1] = false;
      events.fell.push(i + 1);
      cut(n, cell(r.x, 0));
      n.rootOwner.forEach((o, k) => { if (o === i + 1) { n.rootOwner[k] = -1; n.root[k] = -1; } });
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
