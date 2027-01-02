// The gardener solves puzzles: it sets the move targets, proves that a puzzle
// can be finished and gives hints. It searches by number of moves, keeping the
// most promising trees for every season at each step (a beam search), so the
// first solution it meets is the shortest one it can find.
import {act, branchTargets, rootTargets, endSeason, isLit, solved, sunlit, water, lean, rootCount, seasonOf, seasonsLeft, spots, lastTurn, start,
  CELLS, COLS, COST, OLD_GROWTH, MAX_LEAN, TRUNK_COST, TRUNK_ROOTS, xOf, hOf} from './model.mjs?v=puzzle';

// Steps from every cell to each glowing spot, around trees that never fall.
function distances(level) {
  const s = start(level), wall = c => s.owner[c] > 0 && level.trees[s.owner[c] - 1].falls === undefined;
  return spots(level).map(goal => {
    const far = new Array(CELLS).fill(99), queue = [goal];
    far[goal] = 0;
    for (let i = 0; i < queue.length; i++) {
      const c = queue[i], x = xOf(c), h = hOf(c);
      for (const [dx, dh] of [[0, 1], [-1, 1], [1, 1], [-1, 0], [1, 0]]) {
        const nx = x - dx, nh = h - dh, to = nh * COLS + nx;
        if (nx < 0 || nx >= COLS || nh < 1 || far[to] < 99 || wall(to)) continue;
        far[to] = far[c] + 1; queue.push(to);
      }
    }
    return far;
  });
}

// Lower is better: moves still needed, sugar still missing, a crown out of balance.
function outlook(s, level, far, taste) {
  const mine = [];
  for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0) mine.push(c);
  let steps = 0;
  for (const f of far) { let near = 99; for (const c of mine) if (f[c] < near) near = f[c]; if (near === 99) return Infinity; steps += near; }
  const roots = Math.max(0, (s.girth < OLD_GROWTH ? TRUNK_ROOTS[OLD_GROWTH - 1] : 0) - rootCount(s));
  let need = steps * COST.branch + roots * COST.root, trunks = 0;
  for (let g = s.girth; g < OLD_GROWTH; g++) { need += TRUNK_COST[g]; trunks++; }
  let supply = s.sugar;
  const left = seasonsLeft(s, level) - 1, base = seasonOf(s), income = [0, 1, 2].map(k => k < left ? Math.min(sunlit(s, (base + k) % 3), water(s, level, (base + k) % 3)) : 0);
  for (let k = 0; k < left; k++) supply += income[k % 3];
  const over = Math.max(0, Math.abs(lean(s, level)) - MAX_LEAN[Math.max(s.girth, 3)]);
  let shaded = 0;
  for (const c of spots(level)) if (s.owner[c] === 0 && ![0, 1, 2].some(k => k <= left && isLit(s, c, (base + k) % 3))) shaded++;
  return steps + roots + trunks + Math.max(0, need - supply) * taste.thrift + over * taste.poise + shaded * 2 - Math.min(20, supply - need) * .02;
}

const WEIGHT = Array.from({length: 400}, (_, i) => [Math.imul(i + 1, 0x9e3779b1) ^ Math.imul(i + 17, 0x85ebca6b), Math.imul(i + 5, 0xc2b2ae35) ^ Math.imul(i + 91, 0x27d4eb2f)]);
function keyOf(s) {
  let a = Math.imul(s.sugar + 1, 7919) ^ Math.imul(s.girth, 104729), b = a;
  const mark = i => { a = (Math.imul(a, 1) + Math.imul(WEIGHT[i][0], WEIGHT[i][1] | 1)) | 0; b = (b + Math.imul(WEIGHT[i][1], 0x1000193) + WEIGHT[i][0]) | 0; };
  for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0) mark(c);
  for (let i = 0; i < s.rootOwner.length; i++) if (s.rootOwner[i] === 0) mark(CELLS + i);
  return a + ':' + b;
}

const TASTES = [{thrift: .5, poise: .5}, {thrift: 1, poise: .3}, {thrift: .25, poise: 1}];
// Returns {moves, actions} or null. without lists kinds of move to forbid,
// which shows whether a puzzle really needs them.
export function solve(level, from = start(level), {width = 60, limit = 40, taste = TASTES[0], without = []} = {}) {
  if (from.status !== 'play') return null;
  const far = distances(level), last = lastTurn(level), can = kind => !without.includes(kind);
  const node = (s, prev, action) => ({s, prev, action, score: outlook(s, level, far, taste)});
  let layer = new Map([[from.turn, [node(from, null, null)]]]);
  const trail = n => { const list = []; for (; n.prev; n = n.prev) list.push(n.action); return list.reverse(); };
  for (let moves = 0; moves <= limit; moves++) {
    const next = new Map();
    let any = false;
    for (let turn = from.turn; turn < last; turn++) {
      const seen = new Set(), bucket = [];
      for (const n of (layer.get(turn) ?? []).sort((a, b) => a.score - b.score)) {
        if (n.score === Infinity || bucket.length >= width) break;
        const key = keyOf(n.s);
        if (!seen.has(key)) { seen.add(key); bucket.push(n); }
      }
      for (const n of bucket) {
        any = true;
        const {s} = n;
        if (solved(s, level)) return {moves, actions: [...trail(n), {type: 'end'}]};
        const later = endSeason(s, level).state;
        if (later.status === 'play') { if (!layer.has(turn + 1)) layer.set(turn + 1, []); layer.get(turn + 1).push(node(later, n, {type: 'end'})); }
        const children = [];
        if (can('branch') && s.sugar >= COST.branch) for (const at of branchTargets(s).keys()) children.push({type: 'branch', at});
        if (can('root') && s.sugar >= COST.root) for (const at of rootTargets(s, level).keys()) children.push({type: 'root', at});
        if (can('trunk') && s.girth < OLD_GROWTH) children.push({type: 'trunk'});
        if (can('prune')) for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0) children.push({type: 'prune', at: c});
        for (const action of children) {
          const t = act(s, level, action);
          if (!t) continue;
          if (!next.has(turn)) next.set(turn, []);
          next.get(turn).push(node(t, n, action));
        }
      }
    }
    if (!any) return null;
    layer = next;
  }
  return null;
}

// The shortest solution over several tastes.
export function best(level, from = start(level), options = {}) {
  let found = null;
  for (const taste of TASTES) {
    const run = solve(level, from, {...options, taste, limit: found ? found.moves - 1 : options.limit ?? 40});
    if (run) found = run;
  }
  return found;
}
