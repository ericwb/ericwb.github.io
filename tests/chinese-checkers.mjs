import assert from 'node:assert/strict';
import {holes, holeAt, neighbors, corners, cornerOf, opposite, opening, moves, movesFrom, play, finished,
  computerMove, inGoal, SEATS} from '../dist/chinese-checkers/model.mjs';

// The star: 61 holes in the hexagon and 10 in each of six points.
assert.equal(holes.length, 121);
assert.deepEqual(corners.map(c => c.length), [10, 10, 10, 10, 10, 10]);
assert.equal(cornerOf.filter(c => c < 0).length, 61);
for (let c = 0; c < 6; c++) assert.equal(opposite(opposite(c)), c);
assert.equal(neighbors[holeAt(0, 0)].filter(n => n >= 0).length, 6);
assert.equal(neighbors[holeAt(-4, 8)].filter(n => n >= 0).length, 2, 'a tip hole has two neighbors');

for (const n of [2, 3, 4, 6]) {
  const s = opening(n);
  assert.equal(s.seats.length, n);
  for (let p = 0; p < n; p++) assert.equal(s.board.filter(m => m === p).length, 10);
  // Every goal is either empty (3 players) or a rival's home.
  for (const seat of s.seats) assert.equal(SEATS[n].includes(opposite(seat)), n !== 3);
  const first = computerMove(s, 'hard');
  assert(moves(s).some(m => m.from === first.from && m.to === first.to));
}

// Steps and chained hops. Build a small position by hand on an empty board.
const empty = {...opening(2), board: Array(121).fill(-1)};
const at = (q, r) => holeAt(q, r);
const lone = {...empty, board: empty.board.map((_, i) => i === at(0, 0) ? 0 : -1)};
assert.equal(movesFrom(lone, at(0, 0)).length, 6, 'a lone marble steps to six neighbors');

const ladder = {...empty, board: empty.board.slice()};
ladder.board[at(0, 2)] = 0;          // mover
ladder.board[at(0, 1)] = 1;          // hop over to (0,0)
ladder.board[at(0, -1)] = 0;         // then over to (0,-2)
ladder.board[at(1, -3)] = 1;         // then diagonally over to (2,-4)
const reach = movesFrom(ladder, at(0, 2));
const chain = reach.find(m => m.to === at(2, -4));
assert(chain, 'hops chain through several marbles');
assert.deepEqual(chain.path, [at(0, 2), at(0, 0), at(0, -2), at(2, -4)]);
assert(reach.some(m => m.to === at(0, 0)), 'a chain may stop after any hop');
assert(!reach.some(m => m.to === at(0, -1)), 'cannot land on a marble');
assert(!reach.some(m => m.to === at(0, -4)), 'no hopping over an empty hole');
const after = play({...ladder, turn: 0}, chain);
assert.equal(after.board[at(2, -4)], 0);
assert.equal(after.board[at(0, 2)], -1);
assert.equal(after.board.filter(m => m >= 0).length, 4, 'hopping captures nothing');
assert.equal(after.turn, 1);

// Marbles never stop in a third player's point, though they may pass through it.
const three = opening(3);  // seats 0, 2, 4: corners 1, 3 and 5 are goals
const side = {...three, board: three.board.map(() => -1)};
side.board[at(-4, 3)] = 0;   // red, beside the lower-left point (corner 1, not red's)
side.board[at(-5, 3)] = 1;
assert.equal(cornerOf[at(-6, 3)], 1);
assert(!movesFrom(side, at(-4, 3)).some(m => cornerOf[m.to] === 1), 'red cannot stop in corner 1');
assert(movesFrom({...side, board: side.board.map((m, i) => i === at(-4, 3) ? 2 : m), turn: 2}, at(-4, 3))
  .some(m => cornerOf[m.to] === 1), 'violet, starting opposite corner 1, can');

// Winning: fill the goal. A rival left at home does not block it.
const win = {...opening(2), board: Array(121).fill(-1)};
for (const i of corners[3]) win.board[i] = 0;
assert(finished(win, 0));
win.board[corners[3][0]] = 1;   // a blue marble never left home
assert(finished(win, 0), 'the owner’s leftover marble counts toward the goal');
const gap = corners[3].find(i => i !== corners[3][0] && neighbors[i].some(n => n >= 0 && cornerOf[n] < 0));
win.board[gap] = -1;
assert(!finished(win, 0), 'a hole still empty');
const near = {...win, board: win.board.slice(), turn: 0};
const outside = neighbors[gap].find(n => n >= 0 && cornerOf[n] < 0);
near.board[outside] = 0;
const finishing = movesFrom(near, outside).find(m => m.to === gap);
assert(finishing);
assert.equal(play(near, finishing).winner, 0);
assert.equal(inGoal(play(near, finishing), 0), 9);
assert.deepEqual(moves(play(near, finishing)), [], 'no moves after the game ends');

// Computer players finish games at every level and table size.
for (const [n, level] of [[2, 'easy'], [2, 'hard'], [3, 'medium'], [4, 'medium'], [6, 'easy']]) {
  let s = opening(n), seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  while (s.winner === -1 && s.ply < 1200) s = play(s, computerMove(s, level, random));
  assert(s.winner >= 0, `${n}-player ${level} game finished`);
  assert.equal(inGoal(s, s.winner) + corners[opposite(s.seats[s.winner])].filter(i => s.board[i] >= 0 && s.board[i] !== s.winner).length, 10);
}
console.log('PASS: star geometry, openings, steps, hop chains, corner rules, goal blocking, wins and computer games');
