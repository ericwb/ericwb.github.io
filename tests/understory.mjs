import assert from "node:assert/strict";
import * as m from "../dist/understory/model.mjs";
import { LEVELS, playable, pickWild, wild, read, write } from "../dist/understory/levels.mjs";
import { WILD } from "../dist/understory/solutions.mjs";
import { solve } from "../dist/understory/gardener.mjs";

const { cell } = m, FLAT = ".".repeat(19);
const open = { id: "test", x: 9, sugar: 200, seasons: 9, par: 6, lights: [[9, 3]], trees: [], soil: [FLAT, FLAT, FLAT] };
const grow = (s, level, ...moves) => {
  for (const [type, x, h] of moves) {
    s = m.act(s, level, type === "trunk" ? { type } : { type, at: type === "root" ? h * m.COLS + x : cell(x, h) });
    assert.ok(s, `${type} ${x},${h} is allowed`);
  }
  return s;
};

// Costs, limits and counting moves. Undo relies on act leaving the old state alone.
let s = m.start(open), before = JSON.stringify(s);
let t = grow(s, open, ["branch", 9, 2], ["root", 8, 0]);
assert.equal(JSON.stringify(s), before);
assert.deepEqual([t.sugar, t.moves], [196, 2]);
assert.equal(m.act(s, open, { type: "branch", at: cell(9, 4) }), null, "out of reach");
assert.equal(m.act({ ...s, sugar: 1 }, open, { type: "branch", at: cell(9, 2) }), null, "costs sugar");
assert.equal(m.act(s, open, { type: "trunk" }), null, "a trunk needs roots");
t = grow(t, open, ["branch", 9, 3]);
assert.equal(m.branchTargets(t).has(cell(9, 4)), false, "a seedling stops at height 3");
t = grow(t, open, ["trunk"]);
assert.equal(m.branchTargets(t).has(cell(9, 4)), true);
assert.equal(t.sugar, 190);
assert.equal(m.act(t, open, { type: "prune", at: cell(9, 1) }), null, "the first shoot stays");
assert.equal(m.height(grow(t, open, ["prune", 9, 2])), 1, "a cut takes everything above it");
assert.equal(m.rootTargets(s, { ...open, soil: ["........#..........", FLAT, FLAT] }).has(8), false, "rock stops roots");

// Light: one leaf in the way is shade, along the season's slant.
s = m.start({ ...open, trees: [{ sp: "hazel", x: 3, top: 3, spread: 1 }] });
assert.equal(s.leaf[cell(3, 3)], 1);
assert.deepEqual([0, 1, 2].map((k) => m.isLit(s, cell(5, 1), k)), [false, true, true]);

// Sugar is the lower of sunlit leaves and water.
s = grow(m.start(open), open, ["branch", 8, 1], ["branch", 10, 1]);
let e = m.endSeason(s, open).events;
assert.deepEqual([e.sun, e.water, e.made], [3, 2, 2]);
s = grow(s, { ...open, soil: ["........w..........", FLAT, FLAT] }, ["root", 8, 0]);
assert.equal(m.water(s, { ...open, soil: ["........w..........", FLAT, FLAT] }), 6);
assert.equal(m.water(s, { ...open, dry: true }, 1), 0, "dry summers");

// Storms snap a crown that leans too far, only after autumn.
s = grow(m.start(open), open, ["branch", 10, 1], ["branch", 11, 1], ["branch", 12, 1]);
assert.equal(m.balanced(s, open), false);
assert.equal(m.endSeason(s, open).events.snapped.length, 0);
let r = m.endSeason({ ...s, turn: 2 }, open);
assert.ok(r.events.snapped.length > 0 && m.balanced(r.state, open));

// Winning takes everything at once.
const won = (girth, moves, turn = 1) => m.endSeason({ ...grow(m.start(open), open, ...moves), girth, turn }, open).state.status;
const up = [["branch", 9, 2], ["branch", 9, 3]];
assert.equal(won(4, up), "won");
assert.equal(won(3, up), "play", "needs an old-growth trunk");
assert.equal(won(4, [["branch", 9, 2]]), "play", "needs the spot");
s = { ...grow({ ...m.start(open), girth: 4 }, open, ...up, ["branch", 9, 4]), turn: 1 };
assert.equal(m.endSeason(s, open).state.status, "play", "the leaf must be in the sun");
s = grow({ ...m.start(open), girth: 4 }, open, ...up, ["branch", 10, 1], ["branch", 11, 1], ["branch", 12, 1], ["branch", 13, 1]);
assert.equal(m.endSeason(s, open).state.status, "play", "the crown must balance");
assert.equal(m.endSeason({ ...m.start(open), turn: 8 }, open).state.status, "late");

// Nobody competes: other trees never change, except a beech on its date.
for (const level of [...LEVELS.map((l) => playable(l.id)), ...WILD.map((w) => playable("wild", w[0]))]) {
  let q = m.start(level);
  const others = (z) => z.owner.map((o) => (o > 0 ? o : 0)).join("");
  for (let k = 0; k < level.seasons && q.status === "play"; k++) {
    const was = others(q), falls = level.trees.some((tree) => tree.falls === q.turn);
    q = m.endSeason(q, level).state;
    assert.equal(others(q) !== was, falls, `${level.name} stands still`);
  }
}

// Every puzzle is well formed and solved by its recorded solution in par moves.
const replay = (level, list = read(level.solution)) => {
  let q = m.start(level);
  for (const a of list) { q = a.type === "end" ? m.endSeason(q, level).state : m.act(q, level, a); assert.ok(q, `${level.name}: bad move`); }
  return q;
};
assert.equal(LEVELS.length, 12);
assert.ok(WILD.length >= 40);
const layouts = new Set(), columns = new Set();
for (const level of [...LEVELS.map((l) => playable(l.id)), ...WILD.map((w) => playable("wild", w[0]))]) {
  const q = m.start(level), end = replay(level);
  assert.ok(level.soil.length === m.DEPTH && level.soil.every((row) => row.length === m.COLS), level.name);
  assert.ok(m.spots(level).every((c) => q.owner[c] < 1 || level.trees[q.owner[c] - 1].falls !== undefined), `${level.name}: a spot is blocked`);
  assert.ok(end.status === "won" && end.moves === level.par, `${level.name} is not solved as recorded`);
  assert.equal(write(read(level.solution)), level.solution);
  assert.deepEqual([level.par, level.par + 2, level.par + 3].map((n) => m.starsFor(level, n)), [3, 2, 1]);
  if (level.id === "wild") { layouts.add(JSON.stringify([level.x, level.trees, level.soil])); columns.add(level.x); }
}
assert.equal(layouts.size, WILD.length);
assert.ok(columns.size >= 6, "random puzzles start in many places");
assert.deepEqual(wild(WILD[0][0]), wild(WILD[0][0]));
assert.notEqual(pickWild([WILD[0][0]], () => 0), WILD[0][0]);

// Puzzles that teach an idea cannot be solved without it.
const level = (id) => LEVELS.find((l) => l.id === id), quick = { width: 25 };
assert.ok(solve(level("first"), undefined, quick));
assert.equal(solve(level("prune"), undefined, { ...quick, without: ["prune"] }), null);
for (const id of ["thirst", "dry"]) assert.equal(solve({ ...level(id), soil: level(id).soil.map((row) => row.replaceAll("w", id === "dry" ? "." : "#")) }, undefined, quick), null, `${id} needs its pockets`);
assert.equal(solve({ ...level("fall"), trees: level("fall").trees.map(({ falls, ...tree }) => tree) }, undefined, quick), null, "the beech has to fall");

// Falling debris can hold several separate branches; drawing it must not throw.
const pen = new Proxy({}, { get: (o, k) => o[k] ?? (() => pen), set: (o, k, v) => ((o[k] = v), true) });
globalThis.document = { createElement: () => ({ getContext: () => pen }) };
const { treeShape, drawTree } = await import("../dist/understory/art.mjs");
s = m.start(open);
for (const [x, h] of [[8, 3], [7, 3], [11, 2]]) { s.owner[cell(x, h)] = 0; s.leaf[cell(x, h)] = 1; }
s.parent[cell(7, 3)] = cell(8, 3);
s.owner[cell(9, 0)] = s.owner[cell(9, 1)] = -1;
const debris = treeShape(s, 0);
assert.equal(debris.nodes.filter((node) => node.from < 0).length, 2);
drawTree(pen, debris, open, { time: 0, wind: 1, leafScale: 1, grow: () => 1, season: () => 0 });

console.log(`PASS: growth, light, water, storms, balance, still forests and winning; all ${LEVELS.length} puzzles and ${WILD.length} random ones solved as recorded.`);
