import assert from 'node:assert/strict';
import {units, peers, solve, unique, grade, hint, generate, conflicts, candidates, LEVELS, row, col, box} from '../dist/sudoku/model.mjs';
import {newGame, restore, place, toggleNote, erase, undo, restart, fillNotes, nextHint, formatTime} from '../dist/sudoku/session.mjs';

const parse = s => [...s].map(c => (c === '.' ? 0 : +c));
const valid = g => units.every(u => new Set(u.map(i => g[i])).size === 9 && u.every(i => g[i] >= 1 && g[i] <= 9));

// Board geometry
assert.equal(units.length, 27);
assert(peers.every(p => p.length === 20));
assert.deepEqual(units[18 + 4], [30, 31, 32, 39, 40, 41, 48, 49, 50]);
assert(peers[0].includes(80) === false && peers[0].includes(20) && peers[0].includes(72));
assert.equal(box(80), 8);

// Solver and uniqueness
const classic = parse('53..7....6..195....98....6.8...6...34..8.3..17...2...6.6....28....419..5....8..79');
const {count, solution} = solve(classic);
assert.equal(count, 1);
assert(valid(solution));
assert.equal(solution.slice(0, 9).join(''), '534678912');
assert(!unique(new Array(81).fill(0)));
assert.equal(solve(parse('55' + '.'.repeat(79))).count, 0, 'contradictory givens have no solution');

// Grading by technique
assert.deepEqual(grade(classic), {level: 1, solved: true}, 'singles solve the classic newspaper puzzle');
// Arto Inkala's "hardest" puzzle: unique, and beyond every technique the grader knows.
const inkala = parse('8..........36......7..9.2...5...7.......457.....1...3...1....68..85...1..9....4..');
assert(unique(inkala));
assert.deepEqual(grade(inkala), {level: 5, solved: false});
assert.equal(hint(inkala), null, 'no human step found, so the game reveals a cell instead');

// Generated puzzles: unique, consistent with their solution, graded to the requested level
for (const level of LEVELS) {
  for (const seed of [1, 2, 3]) {
    const p = generate(level, seed);
    assert(unique(p.puzzle), `${level} #${seed} has one solution`);
    assert(valid(p.solution));
    assert(p.puzzle.every((v, i) => !v || v === p.solution[i]));
    const symmetric = p.puzzle.every((v, i) => !!v === !!p.puzzle[80 - i]);
    assert(symmetric, 'clues are rotationally symmetric');
    const want = {easy: 1, medium: 2, hard: 3}[level];
    if (want) assert.equal(grade(p.puzzle).level, want, `${level} #${seed} needs its level's technique`);
    else assert(grade(p.puzzle).level >= 4);
  }
}
assert.deepEqual(generate('hard', 77), generate('hard', 77), 'puzzle numbers are reproducible');
assert(generate('easy', 1).puzzle.filter(Boolean).length >= 36);

// Hints always point to a correct cell with a reason
for (const level of ['easy', 'medium', 'hard']) {
  const p = generate(level, 5), g = p.puzzle.slice();
  for (;;) {
    const h = hint(g);
    if (!h) break;
    assert.equal(h.digit, p.solution[h.cell], `${level} hint is right`);
    assert(!g[h.cell] && h.text.length > 10);
    g[h.cell] = h.digit;
  }
  assert.deepEqual(g, p.solution, `${level} solves by hints alone`);
}
const medium = generate('medium', 5);
assert(hint(medium.puzzle) !== null);
assert.deepEqual(conflicts(parse('11' + '.'.repeat(79))), new Set([0, 1]));
assert.equal(candidates(classic)[2], (1 << 1) | (1 << 2) | (1 << 4), 'row 1 col 3 can be 1, 2 or 4');

// Session: entries, notes, undo, restart, hints, scoring
const g = newGame('easy', 11), open = g.puzzle.findIndex(v => !v), right = g.solution[open];
assert.equal(place(g, g.puzzle.findIndex(Boolean), 5), null, 'givens are locked');
const peer = peers[open].find(p => !g.puzzle[p]);
assert(toggleNote(g, peer, right));
assert(toggleNote(g, open, 3));
let result = place(g, open, right);
assert.equal(result.wrong, false);
assert.equal(g.notes[peer] & (1 << right), 0, 'placing clears that note from peers');
assert.equal(g.notes[open], 0);
assert.equal(undo(g), open);
assert.equal(g.values[open], 0);
assert(g.notes[peer] & (1 << right) && g.notes[open] & (1 << 3), 'undo restores notes too');
const wrongDigit = right % 9 + 1;
result = place(g, open, wrongDigit);
assert(result.wrong);
assert.equal(g.mistakes, 1);
let h = nextHint(g);
assert(h.fix && h.cell === open && g.flagged.includes(open), 'hint points out a wrong entry first');
assert(erase(g, open));
assert(!g.flagged.includes(open));
h = nextHint(g);
assert.equal(h.digit, g.solution[h.cell]);
assert.equal(g.hints, 2);
place(g, open, right);
assert(restart(g));
assert.deepEqual(g.values, g.puzzle);
undo(g);
assert.equal(g.values[open], right, 'restart can be undone');
assert(fillNotes(g));
assert(g.values.every((v, i) => v || g.notes[i]));
// Finishing a row reports the completed units; the last cell solves the puzzle.
const near = newGame('easy', 12);
const blanks = near.puzzle.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
for (const i of blanks.slice(0, -1)) place(near, i, near.solution[i]);
const last = blanks.at(-1);
result = place(near, last, near.solution[last]);
assert(result.solved && near.solved);
assert.deepEqual(result.units, [row(last), 9 + col(last), 18 + box(last)]);
assert.equal(place(near, last, 0), null, 'a solved puzzle is locked');

// Saved games
const saved = JSON.stringify(g);
assert.deepEqual(restore(saved).values, g.values);
assert.equal(restore('{"level":"easy"}'), null);
assert.equal(restore('not json'), null);
assert.equal(restore(JSON.stringify({...g, values: g.values.map((v, i) => (g.puzzle[i] ? 0 : v))})), null, 'given cells must match');
assert.equal(restore(JSON.stringify(near)), null, 'solved games start fresh');
assert.equal(formatTime(0), '0:00');
assert.equal(formatTime(754000), '12:34');
assert.equal(formatTime(3723000), '1:02:03');
console.log('PASS: geometry, solver, uniqueness, technique grading, generated levels, hints, notes, undo, restart, mistakes, saves and timer');
