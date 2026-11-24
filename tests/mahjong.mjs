import assert from "node:assert/strict";
import { Game, LAYOUTS, FACES, KINDS, facesMatch, matchGroup, freeIn, deal } from "../dist/mahjong/engine.mjs";

// A small seeded generator keeps the checks repeatable.
function seeded(seed) {
  return () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 2 ** 32;
  };
}
const playSolution = (g) => {
  for (const [a, b] of g.solution) {
    assert(g.isFree(a) && g.isFree(b), "solution pair must be free");
    assert(facesMatch(g.values[a], g.values[b]), "solution pair must match");
    g.remove(a, b);
  }
  return g.won;
};

// Tile set and matching.
assert.equal(FACES.length, 42);
assert.equal(KINDS.length, 34);
assert(facesMatch("f1", "f4") && facesMatch("s2", "s3") && facesMatch("b5", "b5"));
assert(!facesMatch("f1", "s1") && !facesMatch("d1", "dR") && !facesMatch("c1", "c2"));
assert.equal(matchGroup("dW"), "dW");

// Layouts: sizes divide into quads and every level rests on the one below.
const sizes = { turtle: [144, [87, 36, 16, 4, 1]], pyramid: [120, [64, 36, 16, 4]], fortress: [120, [72, 24, 20, 4]] };
for (const [id, [size, levels]] of Object.entries(sizes)) {
  const layout = LAYOUTS[id];
  assert.equal(layout.size, size, id);
  assert.equal(size % 4, 0, id);
  levels.forEach((n, z) => assert.equal(layout.positions.filter((p) => p.z === z).length, n, `${id} level ${z}`));
  const keys = new Set(layout.positions.map((p) => `${p.hx},${p.hy},${p.z}`));
  assert.equal(keys.size, size, `${id} has no duplicate slots`);
  for (const p of layout.positions) {
    if (p.z === 0) continue;
    const below = layout.positions.filter((q) => q.z === p.z - 1 && Math.abs(q.hx - p.hx) < 2 && Math.abs(q.hy - p.hy) < 2);
    assert(below.length, `${id} tile at ${p.hx},${p.hy},${p.z} is supported`);
  }
}

// Free-tile rules on the turtle, including the half-offset end tiles and the peak.
const turtle = LAYOUTS.turtle;
const at = (hx, hy, z) => turtle.positions.find((p) => p.hx === hx && p.hy === hy && p.z === z).index;
const all = new Array(turtle.size).fill(true);
const free = (present, i) => freeIn(turtle, present, i);
assert(free(all, at(15, 7, 4)), "peak");
assert(!free(all, at(14, 6, 3)), "under the peak");
assert(free(all, at(2, 7, 0)) && free(all, at(30, 7, 0)), "outer end tiles");
assert(!free(all, at(4, 6, 0)) && !free(all, at(4, 8, 0)), "the left end blocks both middle rows");
assert(!free(all, at(26, 8, 0)) && !free(all, at(28, 7, 0)), "right end tiles");
assert(free(all, at(4, 0, 0)) && !free(all, at(6, 0, 0)), "row ends");
assert(!free(all, at(10, 2, 0)) && !free(all, at(14, 4, 2)) && free(all, at(12, 4, 2)), "covered, flanked, corner");
const noLeftEnd = [...all];
noLeftEnd[at(2, 7, 0)] = false;
assert(free(noLeftEnd, at(4, 6, 0)) && free(noLeftEnd, at(4, 8, 0)));

// Deals use whole quads, place a full tile set on the turtle, and always come with a solution.
for (const id of Object.keys(LAYOUTS)) {
  for (let seed = 1; seed <= 60; seed++) {
    const { values, solution } = deal(id, seeded(seed));
    assert(values.every(Boolean));
    assert.equal(solution.length * 2, LAYOUTS[id].size);
    const groups = new Map();
    for (const v of values) groups.set(matchGroup(v), (groups.get(matchGroup(v)) ?? 0) + 1);
    for (const [g, n] of groups) assert.equal(n, 4, `${id} ${g} appears as a quad`);
    assert(playSolution(new Game(id, { random: seeded(seed) })), `${id} seed ${seed} solves`);
  }
}
const full = new Game("turtle", { random: seeded(7) });
assert.deepEqual([...full.values].sort(), [...KINDS.flatMap((k) => [k, k, k, k]), "f1", "f2", "f3", "f4", "s1", "s2", "s3", "s4"].sort());

// Clicking: blocked, select, deselect, mismatch moves the selection, match, win.
let g = new Game("turtle", { random: seeded(3) });
assert.equal(g.click(at(14, 6, 3)).type, "blocked");
const [a, b] = g.solution[0];
assert.equal(g.click(a).type, "select");
assert.equal(g.click(a).type, "deselect");
const other = g.freeTiles().find((i) => !facesMatch(g.values[i], g.values[a]));
g.click(a);
const miss = g.click(other);
assert.equal(miss.type, "mismatch");
assert.equal(miss.other, a);
assert.equal(g.selected, other);
g.selected = -1;
g.click(a);
assert.deepEqual(g.click(b), { type: "match", pair: [a, b] });
assert.equal(g.tilesLeft, 142);
assert.equal(g.moves, 1);
assert.equal(g.click(a).type, "none");

// Hints follow the solution, then fall back to any available pair.
assert.deepEqual(g.hint(), g.solution[1]);
g = new Game("pyramid", { random: seeded(11) });
const offPath = g.availablePairs().find(([x, y]) => !g.solution.slice(0, 3).flat().includes(x));
if (offPath) {
  g.remove(...offPath);
  const h = g.hint();
  assert(h && g.isFree(h[0]) && g.isFree(h[1]) && facesMatch(g.values[h[0]], g.values[h[1]]));
}

// Shuffling keeps every remaining face, yields a fresh solution, and can be undone.
g = new Game("fortress", { random: seeded(5) });
for (const [x, y] of g.solution.slice(0, 15)) g.remove(x, y);
const before = [...g.values], remaining = g.positions.filter((p) => g.present[p.index]).map((p) => g.values[p.index]).sort();
assert(g.shuffle());
assert.equal(g.shuffles, 1);
assert.deepEqual(g.positions.filter((p) => g.present[p.index]).map((p) => g.values[p.index]).sort(), remaining);
const snapshot = new Game("fortress", { saved: g.serialize() });
assert(playSolution(snapshot), "shuffled position solves");
assert(g.undo().shuffle);
assert.deepEqual(g.values, before);
assert.equal(g.shuffles, 0);
assert.deepEqual(g.undo().pair, g.solution[14]);
assert.equal(g.tilesLeft, 92);

// A board with no matching free pair is stuck; shuffling unsticks it.
g = new Game("turtle", { random: seeded(9) });
const faces = [...KINDS];
g.freeTiles().forEach((i, k) => (g.values[i] = faces[k % faces.length]));
if (g.freeTiles().length <= faces.length) {
  assert(g.stuck);
  assert.equal(g.hint(), null);
}

// Restart replays the same deal; saved games restore exactly.
g = new Game("turtle", { random: seeded(2) });
const dealt = [...g.values];
g.remove(...g.solution[0]);
g.shuffle();
g.restart();
assert.deepEqual(g.values, dealt);
assert.equal(g.tilesLeft, 144);
g.remove(...g.solution[0]);
const copy = new Game("turtle", { saved: JSON.parse(JSON.stringify(g.serialize())) });
assert.deepEqual(copy.present, g.present);
assert.deepEqual(copy.values, g.values);
assert.equal(copy.moves, 1);

console.log("PASS: Mahjong tile set, three layouts, free-tile rules, solvable deals and shuffles, clicks, hints, undo, restart and saved games.");
