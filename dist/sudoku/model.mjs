// Sudoku rules, generation, grading and hints. Pure functions: no DOM, safe to test in Node.
// A grid is an array of 81 numbers, 0 for an empty cell, read row by row.
export const LEVELS = ['easy', 'medium', 'hard', 'expert'];
export const row = i => (i / 9) | 0;
export const col = i => i % 9;
export const box = i => ((i / 27) | 0) * 3 + (((i % 9) / 3) | 0);
const range = n => Array.from({length: n}, (_, i) => i);
export const units = [
  ...range(9).map(r => range(9).map(c => r * 9 + c)),
  ...range(9).map(c => range(9).map(r => r * 9 + c)),
  ...range(9).map(b => range(9).map(k => (((b / 3) | 0) * 3 + ((k / 3) | 0)) * 9 + (b % 3) * 3 + (k % 3))),
];
export const unitsOf = range(81).map(i => [row(i), 9 + col(i), 18 + box(i)]);
export const peers = range(81).map(i => [...new Set(unitsOf[i].flatMap(u => units[u]))].filter(p => p !== i));
const ALL = 0x3fe; // bits 1..9
const bits = m => { let n = 0; while (m) { m &= m - 1; n++; } return n; };
const digit = bit => 31 - Math.clz32(bit);
export const digitsOf = m => range(9).map(d => d + 1).filter(d => m & (1 << d));

// Deterministic generator so a puzzle number always gives the same puzzle.
export function random(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, rand) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Backtracking search over bitmasks. Stops once `limit` solutions are found.
export function solve(grid, limit = 2, rand = null) {
  const g = Array.from(grid), used = new Array(27).fill(0);
  for (let i = 0; i < 81; i++) {
    if (!g[i]) continue;
    const bit = 1 << g[i];
    for (const u of unitsOf[i]) {
      if (used[u] & bit) return {count: 0, solution: null};
      used[u] |= bit;
    }
  }
  let count = 0, solution = null;
  const search = () => {
    let best = -1, bestMask = 0, bestCount = 10;
    for (let i = 0; i < 81; i++) {
      if (g[i]) continue;
      const [a, b, c] = unitsOf[i], mask = ALL & ~(used[a] | used[b] | used[c]), n = bits(mask);
      if (n < bestCount) { best = i; bestMask = mask; bestCount = n; if (n < 2) break; }
    }
    if (best < 0) { count++; solution ??= g.slice(); return count >= limit; }
    let options = digitsOf(bestMask);
    if (rand) shuffle(options, rand);
    const [a, b, c] = unitsOf[best];
    for (const d of options) {
      const bit = 1 << d;
      g[best] = d; used[a] |= bit; used[b] |= bit; used[c] |= bit;
      if (search()) return true;
      used[a] &= ~bit; used[b] &= ~bit; used[c] &= ~bit;
    }
    g[best] = 0;
    return false;
  };
  search();
  return {count, solution};
}
export const unique = grid => solve(grid, 2).count === 1;

// --- Human-style solving -------------------------------------------------------
// Technique levels: 1 singles, 2 locked candidates, 3 naked/hidden subsets, 4 X-Wing.
export const TECHNIQUES = {
  'naked single': 1, 'hidden single': 1, 'pointing': 2, 'claiming': 2,
  'naked pair': 3, 'naked triple': 3, 'hidden pair': 3, 'x-wing': 4,
};
export function candidates(grid) {
  return range(81).map(i => {
    if (grid[i]) return 0;
    let mask = ALL;
    for (const p of peers[i]) if (grid[p]) mask &= ~(1 << grid[p]);
    return mask;
  });
}
const unitName = u => (u < 9 ? 'row ' + (u + 1) : u < 18 ? 'column ' + (u - 8) : 'box ' + (u - 17));

// Finds a single placement, or the next elimination when no placement is available.
function findStep(g, cand) {
  for (let i = 0; i < 81; i++) if (!g[i] && bits(cand[i]) === 1) return {technique: 'naked single', cell: i, digit: digit(cand[i])};
  for (let u = 0; u < 27; u++) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d, spots = units[u].filter(i => !g[i] && cand[i] & bit);
      if (spots.length === 1 && !units[u].some(i => g[i] === d)) return {technique: 'hidden single', cell: spots[0], digit: d, unit: u};
    }
  }
  const remove = (technique, cells, mask, unit) => {
    const hits = cells.filter(i => !g[i] && cand[i] & mask);
    return hits.length ? {technique, eliminate: hits, mask, unit} : null;
  };
  // Pointing: a digit confined to one line inside a box leaves the rest of that line.
  // Claiming: a digit confined to one box inside a line leaves the rest of that box.
  for (let u = 0; u < 27; u++) {
    for (let d = 1; d <= 9; d++) {
      const bit = 1 << d, spots = units[u].filter(i => !g[i] && cand[i] & bit);
      if (spots.length < 2) continue;
      if (u >= 18) {
        for (const line of [row, col]) {
          if (spots.every(i => line(i) === line(spots[0]))) {
            const lu = line === row ? row(spots[0]) : 9 + col(spots[0]);
            const step = remove('pointing', units[lu].filter(i => box(i) !== u - 18), bit, u);
            if (step) return step;
          }
        }
      } else if (spots.every(i => box(i) === box(spots[0]))) {
        const step = remove('claiming', units[18 + box(spots[0])].filter(i => !units[u].includes(i)), bit, u);
        if (step) return step;
      }
    }
  }
  for (let u = 0; u < 27; u++) {
    const open = units[u].filter(i => !g[i]);
    for (const size of [2, 3]) {
      const pick = (start, chosen, mask) => {
        if (chosen.length === size) {
          if (bits(mask) !== size) return null;
          return remove(size === 2 ? 'naked pair' : 'naked triple', open.filter(i => !chosen.includes(i)), mask, u);
        }
        for (let k = start; k < open.length; k++) {
          const m = mask | cand[open[k]];
          if (bits(m) > size) continue;
          const step = pick(k + 1, [...chosen, open[k]], m);
          if (step) return step;
        }
        return null;
      };
      const step = pick(0, [], 0);
      if (step) return step;
    }
    for (let a = 1; a <= 9; a++) {
      for (let b = a + 1; b <= 9; b++) {
        const pair = (1 << a) | (1 << b);
        const sa = open.filter(i => cand[i] & (1 << a)), sb = open.filter(i => cand[i] & (1 << b));
        if (sa.length === 2 && sb.length === 2 && sa[0] === sb[0] && sa[1] === sb[1]) {
          const step = remove('hidden pair', sa, ALL & ~pair, u);
          if (step) return step;
        }
      }
    }
  }
  for (let d = 1; d <= 9; d++) {
    const bit = 1 << d;
    for (const [lines, cross] of [[0, 9], [9, 0]]) {
      const where = range(9).map(k => units[lines + k].filter(i => !g[i] && cand[i] & bit));
      for (let a = 0; a < 9; a++) {
        if (where[a].length !== 2) continue;
        const keyA = where[a].map(lines ? row : col);
        for (let b = a + 1; b < 9; b++) {
          if (where[b].length !== 2) continue;
          const keyB = where[b].map(lines ? row : col);
          if (keyA[0] !== keyB[0] || keyA[1] !== keyB[1]) continue;
          const corners = [...where[a], ...where[b]];
          const others = keyA.flatMap(k => units[cross + k]).filter(i => !corners.includes(i));
          const step = remove('x-wing', others, bit, lines + a);
          if (step) return step;
        }
      }
    }
  }
  return null;
}

// Solves with the techniques above. `level` is the hardest technique needed (5 = beyond them).
export function grade(puzzle) {
  const g = Array.from(puzzle), cand = candidates(g);
  let level = 0;
  for (;;) {
    if (g.every(Boolean)) return {level, solved: true};
    const step = findStep(g, cand);
    if (!step) return {level: 5, solved: false};
    level = Math.max(level, TECHNIQUES[step.technique]);
    if (step.eliminate) for (const i of step.eliminate) cand[i] &= ~step.mask;
    else {
      g[step.cell] = step.digit;
      cand[step.cell] = 0;
      for (const p of peers[step.cell]) cand[p] &= ~(1 << step.digit);
    }
  }
}

// The next placement a person could find on `grid`, with the reasoning that led to it.
export function hint(grid) {
  const g = Array.from(grid), cand = candidates(g), used = [];
  for (let guard = 0; guard < 400; guard++) {
    const step = findStep(g, cand);
    if (!step) return null;
    if (!step.eliminate) {
      const reason = step.technique === 'naked single'
        ? `${step.digit} is the only number left for this cell.`
        : `${step.digit} fits only here in ${unitName(step.unit)}.`;
      const advanced = [...new Set(used)];
      return {
        cell: step.cell, digit: step.digit, technique: step.technique, uses: advanced,
        text: advanced.length ? `Using ${advanced.join(' and ')}: ${reason}` : reason,
      };
    }
    used.push(step.technique.replace('x-wing', 'an X-Wing'));
    for (const i of step.eliminate) cand[i] &= ~step.mask;
  }
  return null;
}

// --- Puzzles ---------------------------------------------------------------------
const TARGET = {
  easy: {floor: 36, accept: g => g.level === 1},
  medium: {floor: 28, accept: g => g.level === 2},
  hard: {floor: 17, accept: g => g.level === 3},
  expert: {floor: 17, accept: g => g.level >= 4},
};
function dig(solution, rand, floor) {
  const puzzle = solution.slice();
  let clues = 81;
  // Remove clues in symmetric pairs, keeping the puzzle uniquely solvable.
  for (const i of shuffle(range(41), rand)) {
    const pair = i === 40 ? [40] : [i, 80 - i];
    if (clues - pair.length < floor) continue;
    const saved = pair.map(k => puzzle[k]);
    for (const k of pair) puzzle[k] = 0;
    if (unique(puzzle)) clues -= pair.length;
    else pair.forEach((k, n) => (puzzle[k] = saved[n]));
  }
  return puzzle;
}
export function generate(level = 'easy', seed = 1) {
  const target = TARGET[level] ?? TARGET.easy, rand = random(seed);
  let fallback = null;
  for (let attempt = 0; attempt < 240; attempt++) {
    const solution = solve(new Array(81).fill(0), 1, rand).solution;
    const puzzle = dig(solution, rand, target.floor), rating = grade(puzzle);
    const result = {puzzle, solution, level, seed, rating: rating.level};
    if (target.accept(rating)) return result;
    if (!fallback || Math.abs(rating.level - LEVELS.indexOf(level) - 1) < Math.abs(fallback.rating - LEVELS.indexOf(level) - 1)) fallback = result;
  }
  return fallback;
}

// Cells whose value repeats within a row, column or box.
export function conflicts(grid) {
  const bad = new Set();
  for (const unit of units) {
    const seen = new Map();
    for (const i of unit) {
      if (!grid[i]) continue;
      if (seen.has(grid[i])) { bad.add(i); bad.add(seen.get(grid[i])); }
      else seen.set(grid[i], i);
    }
  }
  return bad;
}
export const complete = (grid, solution) => grid.every((v, i) => v === solution[i]);
// Units newly finished (all nine correct) by placing a value at `cell`.
export const finishedUnits = (grid, solution, cell) =>
  unitsOf[cell].filter(u => units[u].every(i => grid[i] && grid[i] === solution[i]));
