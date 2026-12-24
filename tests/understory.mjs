import assert from "node:assert/strict";
import * as m from "../dist/understory/model.mjs";
import { LEVELS, WILD, wildGlade } from "../dist/understory/levels.mjs";
import { solve } from "../dist/understory/gardener.mjs";

const { cell } = m;
const open = {
  id: "test", years: 6, x: 9, sugar: 200, goal: { height: 9, sun: 999 }, pars: [6, 8], rivals: [],
  soil: ["...................", "........w#.........", "..................."],
};
const branch = (s, x, h, level = open) => m.act(s, level, { type: "branch", at: cell(x, h) });

// Growing: cost, reach, height limit and occupied cells.
let s = m.start(open);
assert.equal(m.height(s), 1);
let n = branch(s, 9, 2);
assert.equal(n.sugar, 198);
assert.equal(s.sugar, 200, "actions never change the state they start from");
assert.equal(branch(n, 9, 2), null, "a spot is only grown once");
assert.equal(branch(s, 12, 2), null, "too far away");
n = branch(n, 9, 3);
assert.equal(branch(n, 9, 4), null, "a seedling stops at height 3");
const thick = m.act(n, open, { type: "trunk" });
assert.equal(thick.sugar, n.sugar - 6);
assert.ok(branch(thick, 9, 4));
assert.equal(m.act({ ...s, sugar: 1 }, open, { type: "branch", at: cell(9, 2) }), null);
// A branch hangs from the part nearest the ground.
n = branch(branch(s, 10, 1), 10, 2);
assert.equal(n.parent[cell(10, 2)], cell(10, 1));

// Light: full, dappled, dark, following the sun through the year.
s = branch(branch(m.start(open), 9, 2), 9, 3);
let light = m.lightMap(s, 1);
assert.deepEqual([3, 2, 1].map((h) => light[cell(9, h)]), [3, 1, 0]);
light = m.lightMap(s, 0);
assert.deepEqual([light[cell(9, 1)], light[cell(10, 2)], light[cell(8, 2)]], [3, 1, 3], "spring shade falls to the right");
light = m.lightMap(s, 2);
assert.deepEqual([light[cell(10, 2)], light[cell(8, 2)]], [3, 1], "autumn shade falls to the left");

// Sugar is the lower of sun and water, less upkeep; pockets give more; rocks block.
s = m.start(open);
let r = m.endSeason(s, open);
assert.deepEqual([r.events.sun, r.events.water, r.events.made, r.events.upkeep], [3, 2, 2, 0]);
assert.equal(r.state.sugar, 202);
n = m.act(s, open, { type: "root", at: 19 + 8 });
assert.equal(m.water(n, open), 7);
assert.equal(m.act(s, open, { type: "root", at: 19 + 9 }), null, "rock");
assert.equal(m.water({ ...n, turn: 1 }, { ...open, dry: true }), 3, "dry summers halve water");

// Two dark seasons wither a leaf; it can be regrown.
s = branch(branch(m.start(open), 9, 2), 9, 3);
s = { ...s, turn: 1 };
r = m.endSeason(s, open);
assert.equal(r.state.dark[cell(9, 1)], 1);
r = m.endSeason({ ...r.state, turn: 1 }, open);
assert.deepEqual(r.events.withered, [cell(9, 1)]);
assert.equal(r.state.leaf[cell(9, 1)], 0);
n = m.act(r.state, open, { type: "leaf", at: cell(9, 1) });
assert.equal(n.leaf[cell(9, 1)], 1);

// Hunger drops leaves instead of letting sugar go negative.
s = m.start(open);
for (const x of [10, 11, 12, 13, 14, 15]) s = branch(s, x, 1);
s = { ...s, sugar: 0, root: s.root.map(() => -1) };
r = m.endSeason(s, open);
assert.equal(r.state.sugar, 0);
assert.equal(r.events.starved.length, 2);

// Storms after autumn snap a crown that leans too far, and only then.
s = m.start(open);
for (const x of [10, 11, 12]) s = branch(s, x, 1);
assert.equal(m.lean(s, open), 6);
assert.equal(m.endSeason({ ...s, turn: 1 }, open).events.snapped.length, 0);
r = m.endSeason({ ...s, turn: 2 }, open);
assert.deepEqual(r.events.snapped, [cell(12, 1)]);
assert.ok(Math.abs(m.lean(r.state, open)) <= m.MAX_LEAN[1]);

// Pruning takes everything above; the first shoot has to stay.
n = m.act(s, open, { type: "prune", at: cell(10, 1) });
assert.equal(m.wood(n), 1);
assert.equal(m.act(s, open, { type: "prune", at: cell(9, 1) }), null);

// Neighbors do what they show, and lose a spot the player takes first.
const beside = { ...open, rivals: [{ sp: "birch", x: 11 }] };
s = m.start(beside);
assert.equal(s.intents.length, 1);
const wanted = s.intents[0].to;
assert.equal(m.endSeason(s, beside).state.owner[wanted], 1);
s = { ...s, intents: [{ who: 1, from: cell(11, 1), to: cell(10, 2) }] };
r = m.endSeason(branch(s, 10, 2, beside), beside);
assert.equal(r.events.blocked.length, 1);
assert.equal(r.state.owner[cell(10, 2)], 0);

// Diagonal branches of different trees may not cross.
s = branch(m.start(beside), 10, 2, beside);
assert.equal(s.parent[cell(10, 2)], cell(9, 1));
s.owner[cell(10, 1)] = 1;
s.parent[cell(10, 1)] = cell(11, 0);
s.intents = [{ who: 1, from: cell(10, 1), to: cell(9, 2) }];
assert.equal(m.endSeason(s, beside).events.blocked.length, 1);

// The old beech falls when promised and frees its space.
const gap = LEVELS.find((l) => l.id === "gap");
s = { ...m.start(gap), turn: 5 };
assert.ok(s.owner.includes(1));
r = m.endSeason(s, gap);
assert.deepEqual(r.events.fell, [1]);
assert.ok(!r.state.owner.includes(1));

// Time runs out; stars reward quick finishes; states survive saving.
r = m.endSeason({ ...m.start(open), turn: 17 }, open);
assert.equal(r.state.status, "late");
assert.deepEqual([6, 8, 9].map((t) => m.starsFor(open, t)), [3, 2, 1]);
s = m.start(gap);
assert.deepEqual(m.endSeason(JSON.parse(JSON.stringify(s)), gap), m.endSeason(s, gap));

// Every glade is well formed and the gardener can win it, the eight set glades
// with three stars.
let seed = 5;
const random = () => (seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296;
function winnable(level, tries) {
  assert.ok(level.soil.length === 3 && level.soil.every((row) => row.length === m.COLS), level.name);
  assert.ok(level.pars[0] < level.pars[1] && level.pars[1] <= level.years * 3, level.name + " star targets");
  let best = null;
  for (let k = 0; k < 6 && (!best || (level.id !== "wild" && best.turns > level.pars[0])); k++) {
    const run = solve(level, m.start(level), tries, random);
    if (run && (!best || run.turns < best.turns)) best = run;
  }
  assert.ok(best, `${level.name} cannot be won`);
  if (level.id !== "wild") assert.ok(best.turns <= level.pars[0], `${level.name} cannot be won with three stars`);
  // Replay the win action by action: no illegal move, no negative sugar.
  let state = m.start(level);
  for (const a of best.actions) {
    state = a.type === "end" ? m.endSeason(state, level).state : m.act(state, level, a);
    assert.ok(state && state.sugar >= 0);
  }
  assert.equal(state.status, "won");
}
assert.equal(new Set(LEVELS.map((l) => l.id)).size, 8);
for (const level of LEVELS) winnable(level, 40);
for (const [n] of WILD) winnable(wildGlade(n), 6);
console.log(`PASS: growth, light, water, hunger, storms, pruning, neighbors, falling trees and stars; all ${LEVELS.length} glades won with three stars and ${WILD.length} wild glades won.`);
