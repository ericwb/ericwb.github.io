// Chinese checkers rules and computer players. No DOM.
// The star has 121 holes in cube coordinates (q, r, s = -q-r): a central
// hexagon of 61 plus six points of 10. Corners are numbered clockwise as seen
// on screen, starting at the bottom, so corner c faces corner (c + 3) % 6.

export const holes = [];
const index = new Map();
for (let q = -8; q <= 8; q++)
  for (let r = -8; r <= 8; r++) {
    const s = -q - r;
    const a = q <= 4 && r <= 4 && s <= 4, b = q >= -4 && r >= -4 && s >= -4;
    if (a || b) { index.set(q + ',' + r, holes.length); holes.push({q, r, s}); }
  }
export const holeAt = (q, r) => index.get(q + ',' + r) ?? -1;

const directions = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
// neighbors[i][d]: the hole one step from i in direction d, or -1.
export const neighbors = holes.map(({q, r}) => directions.map(([dq, dr]) => holeAt(q + dq, r + dr)));

const inCorner = [
  h => h.r > 4, h => h.q < -4, h => h.s > 4,
  h => h.r < -4, h => h.q > 4, h => h.s < -4,
];
export const corners = inCorner.map(test => holes.flatMap((h, i) => test(h) ? [i] : []));
export const cornerOf = holes.map(h => inCorner.findIndex(test => test(h)));
const tipCoords = [[-4, 8], [-8, 4], [-4, -4], [4, -8], [8, -4], [4, 4]];
export const tips = tipCoords.map(([q, r]) => holeAt(q, r));
export const opposite = c => (c + 3) % 6;
export const distance = (i, j) => {
  const a = holes[i], b = holes[j];
  return (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.s - b.s)) / 2;
};

export const SEATS = {2: [0, 3], 3: [0, 2, 4], 4: [0, 2, 3, 5], 6: [0, 1, 2, 3, 4, 5]};
export const COLORS = ['Red', 'Amber', 'Green', 'Blue', 'Violet', 'Ivory'];

export function opening(players = 2) {
  const seats = SEATS[players];
  const board = Array(holes.length).fill(-1);
  seats.forEach((corner, p) => { for (const i of corners[corner]) board[i] = p; });
  return {seats, board, turn: 0, winner: -1, ply: 0, last: null};
}

export const home = (s, p) => s.seats[p];
export const goal = (s, p) => opposite(s.seats[p]);
// Distance from each hole to each corner's tip, precomputed.
const tipDistance = tips.map(t => holes.map((_, i) => distance(i, t)));

// May player p end a move on hole i? Marbles hop through other corners but
// only stop in their own starting corner or their goal, so nobody can camp in
// a third player's way.
function canStop(s, p, i) {
  const c = cornerOf[i];
  return c < 0 || c === s.seats[p] || c === opposite(s.seats[p]);
}

// Every move for the marble on `from`: a step to an empty neighbor, or a chain
// of jumps, each over one adjacent marble to the empty hole beyond. Each
// destination appears once, with the shortest path that reaches it.
export function movesFrom(s, from) {
  const p = s.board[from];
  if (p < 0) return [];
  const result = [];
  for (const to of neighbors[from])
    if (to >= 0 && s.board[to] < 0 && canStop(s, p, to)) result.push({from, to, path: [from, to]});
  const seen = new Set([from]);
  const queue = [[from]];
  while (queue.length) {
    const path = queue.shift(), at = path[path.length - 1];
    for (let d = 0; d < 6; d++) {
      const over = neighbors[at][d];
      if (over < 0 || over === from || s.board[over] < 0) continue;
      const land = neighbors[over][d];
      if (land < 0 || seen.has(land) || (s.board[land] >= 0 && land !== from)) continue;
      seen.add(land);
      const next = [...path, land];
      queue.push(next);
      if (canStop(s, p, land) && !result.some(m => m.to === land)) result.push({from, to: land, path: next});
    }
  }
  return result;
}

export function moves(s, p = s.turn) {
  if (s.winner >= 0) return [];
  const result = [];
  for (let i = 0; i < s.board.length; i++) if (s.board[i] === p) result.push(...movesFrom(s, i));
  return result;
}

// Player p has finished when every goal hole is filled and each one holds
// either p's marble or a marble that belongs to that corner's own player. A
// rival who never leaves home therefore cannot keep anyone from winning.
export function finished(s, p) {
  const target = goal(s, p), owner = s.seats.indexOf(target);
  let own = 0;
  for (const i of corners[target]) {
    const m = s.board[i];
    if (m === p) own++;
    else if (m < 0 || m !== owner) return false;
  }
  return own > 0;
}

export function play(s, move) {
  const board = s.board.slice();
  const p = board[move.from];
  board[move.to] = p;
  board[move.from] = -1;
  const next = {...s, board, ply: s.ply + 1, last: {player: p, path: move.path}};
  if (finished(next, p)) return {...next, winner: p};
  // Pass the turn on, skipping anyone left without a move.
  for (let k = 1; k <= s.seats.length; k++) {
    const turn = (p + k) % s.seats.length;
    if (moves({...next, turn}, turn).length) return {...next, turn};
  }
  return {...next, turn: (p + 1) % s.seats.length, winner: -2}; // nobody can move: a draw
}

export const inGoal = (s, p) => corners[goal(s, p)].filter(i => s.board[i] === p).length;

// Lower is better: total distance of p's marbles to the goal tip, with extra
// weight on the furthest marble so stragglers are not left behind. The ten
// holes nearest the tip are exactly the goal corner, so the minimum is a full
// goal.
function cost(s, p) {
  const tip = tipDistance[goal(s, p)];
  let sum = 0, worst = 0;
  for (let i = 0; i < s.board.length; i++)
    if (s.board[i] === p) { sum += tip[i]; worst = Math.max(worst, tip[i]); }
  return sum + 1.5 * worst;
}

function value(s, p) {
  if (s.winner === p) return 1e6;
  return -cost(s, p);
}

export const LEVELS = ['easy', 'medium', 'hard'];

export function computerMove(s, level = 'medium', random = Math.random) {
  const p = s.turn, legal = moves(s, p);
  if (!legal.length) return null;
  const noise = level === 'easy' ? 5 : level === 'medium' ? 0.6 : 0.05;
  let best = -Infinity, choice = legal[0];
  for (const move of legal) {
    const after = play(s, move);
    let score = value(after, p);
    if (level === 'hard' && after.winner !== p) {
      // Look one more move of our own ahead: set up the jump ladder for next turn.
      const again = {...after, turn: p, winner: -1};
      let follow = -Infinity;
      for (const second of moves(again, p)) follow = Math.max(follow, value(play(again, second), p));
      if (follow > -Infinity) score = score * 0.45 + follow * 0.55;
      // Do not hand the next player a long jump through our marbles.
      if (after.turn !== p && after.winner < 0) {
        const rival = after.turn, before = cost(after, rival);
        let gain = 0;
        for (const reply of moves(after, rival)) gain = Math.max(gain, before - cost(play(after, reply), rival));
        score -= 0.25 * gain;
      }
    }
    // A little randomness varies play and breaks ties; much more on Easy.
    score += random() * noise;
    if (score > best) { best = score; choice = move; }
  }
  return choice;
}
