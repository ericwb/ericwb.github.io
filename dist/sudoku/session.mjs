// A game in progress: entries, pencil notes, undo history and scoring. No DOM.
import {generate, peers, complete, finishedUnits, hint, candidates, row, col, LEVELS} from './model.mjs';

export function newGame(level, seed) {
  const {puzzle, solution} = generate(level, seed);
  return {
    level, seed, puzzle, solution,
    values: puzzle.slice(), notes: new Array(81).fill(0),
    history: [], elapsed: 0, mistakes: 0, hints: 0, flagged: [], solved: false,
  };
}

// Restores a saved game, or returns null if it is damaged or from another version.
export function restore(raw) {
  try {
    const g = JSON.parse(raw);
    const grid = a => Array.isArray(a) && a.length === 81 && a.every(v => Number.isInteger(v) && v >= 0 && v <= 9);
    if (!g || !LEVELS.includes(g.level) || !grid(g.puzzle) || !grid(g.solution) || !grid(g.values)) return null;
    if (!Array.isArray(g.notes) || g.notes.length !== 81 || g.solved) return null;
    if (g.puzzle.some((v, i) => v && (g.values[i] !== v || g.solution[i] !== v))) return null;
    return {history: [], elapsed: 0, mistakes: 0, hints: 0, flagged: [], ...g};
  } catch { return null; }
}

export const editable = (g, i) => !g.solved && !g.puzzle[i];

function commit(g, changes) {
  if (!changes.length) return;
  g.history.push(changes);
  if (g.history.length > 500) g.history.shift();
}
function remember(changes, g, i) {
  if (!changes.some(c => c[0] === i)) changes.push([i, g.values[i], g.notes[i]]);
}

// Places `digit` (0 clears). Returns what happened, for sound and animation.
export function place(g, i, digit) {
  if (!editable(g, i) || g.values[i] === digit) return null;
  const changes = [];
  remember(changes, g, i);
  g.values[i] = digit;
  g.notes[i] = 0;
  g.flagged = g.flagged.filter(k => k !== i);
  if (digit) {
    const bit = 1 << digit;
    for (const p of peers[i]) if (g.notes[p] & bit) { remember(changes, g, p); g.notes[p] &= ~bit; }
  }
  commit(g, changes);
  const wrong = digit !== 0 && digit !== g.solution[i];
  if (wrong) g.mistakes++;
  const units = digit && !wrong ? finishedUnits(g.values, g.solution, i) : [];
  if (complete(g.values, g.solution)) g.solved = true;
  return {wrong, units, solved: g.solved};
}

export function toggleNote(g, i, digit) {
  if (!editable(g, i) || g.values[i]) return false;
  commit(g, [[i, g.values[i], g.notes[i]]]);
  g.notes[i] ^= 1 << digit;
  return true;
}

export function erase(g, i) {
  if (!editable(g, i)) return false;
  if (g.values[i]) return !!place(g, i, 0);
  if (!g.notes[i]) return false;
  commit(g, [[i, 0, g.notes[i]]]);
  g.notes[i] = 0;
  return true;
}

export function undo(g) {
  const changes = g.history.pop();
  if (!changes || g.solved) return null;
  for (const [i, value, notes] of [...changes].reverse()) { g.values[i] = value; g.notes[i] = notes; }
  return changes[0][0];
}

// Clears every entry and note; undo brings them back.
export function restart(g) {
  const changes = [];
  for (let i = 0; i < 81; i++) if (!g.puzzle[i] && (g.values[i] || g.notes[i])) changes.push([i, g.values[i], g.notes[i]]);
  for (const [i] of changes) { g.values[i] = 0; g.notes[i] = 0; }
  g.flagged = [];
  commit(g, changes);
  return changes.length > 0;
}

// Fills in pencil notes for every empty cell with its remaining candidates.
export function fillNotes(g) {
  const cand = candidates(g.values), changes = [];
  for (let i = 0; i < 81; i++) {
    if (g.values[i] || g.notes[i] === cand[i]) continue;
    changes.push([i, 0, g.notes[i]]);
    g.notes[i] = cand[i];
  }
  commit(g, changes);
  return changes.length > 0;
}

const where = i => `row ${row(i) + 1}, column ${col(i) + 1}`;
// The next helpful step: point out a wrong entry first, otherwise explain and fill a cell.
export function nextHint(g, preferred = null) {
  if (g.solved) return null;
  g.hints++;
  const wrong = g.values.findIndex((v, i) => v && v !== g.solution[i]);
  if (wrong >= 0) {
    if (!g.flagged.includes(wrong)) g.flagged.push(wrong);
    return {cell: wrong, fix: true, text: `The ${g.values[wrong]} in ${where(wrong)} doesn’t belong there. Clear it to keep going.`};
  }
  const step = hint(g.values);
  if (step) return {cell: step.cell, digit: step.digit, text: step.text[0].toUpperCase() + step.text.slice(1)};
  const cand = candidates(g.values);
  const empty = [...Array(81).keys()].filter(i => !g.values[i]);
  const cell = preferred !== null && !g.values[preferred] ? preferred
    : empty.reduce((a, b) => (bitCount(cand[b]) < bitCount(cand[a]) ? b : a));
  return {cell, digit: g.solution[cell], text: `There’s no short step from here, so here’s a cell: ${where(cell)} is ${g.solution[cell]}.`};
}
function bitCount(m) { let n = 0; while (m) { m &= m - 1; n++; } return n; }

export const formatTime = ms => {
  const s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
  return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0');
};
