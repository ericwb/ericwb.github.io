import assert from "node:assert/strict";
import * as m from "../dist/understory/model.mjs";
import { LEVELS, playable, pickForest } from "../dist/understory/levels.mjs";
import { FORESTS } from "../dist/understory/forests.mjs";
import { playOut, styleOf } from "../dist/understory/gardener.mjs";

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
assert.equal(m.act(n, open, { type: "trunk" }), null, "a thicker trunk needs roots under it");
for (const at of [8, 10]) n = m.act(n, open, { type: "root", at });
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
assert.deepEqual([r.events.sun, r.events.water, r.events.made, r.events.upkeep], [3, 5, 3, 0]);
assert.equal(r.state.sugar, 203);
n = m.act(s, open, { type: "root", at: 19 + 8 });
assert.equal(m.water(n, open), 11);
assert.equal(m.act(s, open, { type: "root", at: 19 + 9 }), null, "rock");
assert.equal(m.water({ ...n, turn: 1 }, { ...open, dry: true }), 5, "dry summers halve water");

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
s = { ...s, sugar: 0, root: s.root.map(() => -1), rootOwner: s.root.map(() => -1) };
r = m.endSeason(s, open);
assert.equal(r.state.sugar, 0);
assert.equal(r.events.starved.length, 1);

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
assert.ok(s.intents.length);
const wanted = s.intents.find((i) => i.type === "branch").to;
assert.equal(m.endSeason(s, beside).state.owner[wanted], 1);
s = { ...s, intents: [{ who: 1, type: "branch", from: cell(11, 1), to: cell(10, 2) }] };
r = m.endSeason(branch(s, 10, 2, beside), beside);
assert.equal(r.events.blocked.length, 1);
assert.equal(r.state.owner[cell(10, 2)], 0);

assert.equal(r.state.their[1].sugar, 6 + 1, "shaded to 1 sun, and not charged for the spot it lost");
// Neighbors pay for everything and never break the player's limits.
for (const level of LEVELS) {
  let t = m.start(level);
  for (let k = 0; k < level.years * 3; k++) {
    for (let who = 1; who <= level.rivals.length; who++) {
      if (!t.standing[who] || m.SPECIES[level.rivals[who - 1].sp].still) continue;
      const { sugar, girth } = t.their[who], plan = t.intents.filter((i) => i.who === who);
      const price = plan.reduce((sum, i) => sum + (i.type === "trunk" ? m.TRUNK_COST[girth] : m.COST[i.type]), 0);
      assert.ok(price <= sugar, "plans are affordable");
      assert.ok(m.height(t, who) <= m.MAX_HEIGHT[girth], "height needs a trunk");
      assert.ok(m.rootCount(t, who) >= m.TRUNK_ROOTS[girth - 1], "a trunk needs roots");
      if (k && k % 3 === 0) assert.ok(Math.abs(m.lean(t, level, who)) <= m.MAX_LEAN[girth], "storms spare nobody");
    }
    t = { ...m.endSeason(t, level).state, status: "play" };
  }
}
// Diagonal branches of different trees may not cross.
s = branch(m.start(beside), 10, 2, beside);
assert.equal(s.parent[cell(10, 2)], cell(9, 1));
s.owner[cell(10, 1)] = 1;
s.parent[cell(10, 1)] = cell(11, 0);
s.intents = [{ who: 1, type: "branch", from: cell(10, 1), to: cell(9, 2) }];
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

// Every forest on offer is well formed, never walls the player in underground
// and is won by replaying the gardener's recorded style (a changed rule or glade
// needs scripts/build-understory-forests.mjs run again).
let seed = 5;
const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
let count = 0;
assert.equal(new Set(LEVELS.map((l) => l.id)).size, 8);
for (const id of [...LEVELS.map((l) => l.id), "wild"]) {
  assert.ok(FORESTS[id].length >= 20, `${id} needs more forests`);
  const layouts = new Set(), spots = new Set();
  for (const [n, turns, style] of FORESTS[id]) {
    const level = playable(id, n), name = `${id} forest ${n}`;
    assert.equal(level.seed, n);
    assert.deepEqual(playable(id, n), level, "a seed always grows the same forest");
    assert.ok(level.soil.length === 3 && level.soil.every((row) => row.length === m.COLS), name);
    assert.ok(level.pars[1] <= level.years * 3, name + " star targets");
    layouts.add(JSON.stringify([level.x, level.rivals.map((r) => r.x), level.soil]));
    spots.add(level.x);
    let idle = m.start(level);
    while (idle.turn < level.years * 3) idle = { ...m.endSeason(idle, level).state, status: "play" };
    assert.ok(m.rootRoom(idle, level) >= 17, `${name} leaves too little soil`);
    const run = playOut(level, m.start(level), styleOf(style));
    assert.ok(run.state.status === "won" && run.turns === turns && turns <= level.pars[0], `${name} is not won as recorded`);
    count++;
  }
  assert.equal(layouts.size, FORESTS[id].length, `${id} forests are all different`);
  assert.ok(spots.size >= 5, `${id} always starts in the same place`);
  assert.notEqual(pickForest(id, FORESTS[id][0][0], () => 0), FORESTS[id][0][0], "never the same forest twice running");
}

// Height and sun alone never win: the trunk has to be old growth.
const easy = { ...open, goal: { height: 1, sun: 1 } };
for (let girth = 1; girth <= m.OLD_GROWTH; girth++)
  assert.equal(m.endSeason({ ...m.start(easy), girth }, easy).state.status, girth === m.OLD_GROWTH ? "won" : "play");
// The player is one of the trees that live there.
assert.equal(playable("pines", FORESTS.pines[0][0]).sp, "pine");
for (const [n] of FORESTS.wild) {
  const wild = playable("wild", n), kin = wild.rivals.map((r) => r.sp);
  assert.ok(wild.sp !== "hazel" && (kin.includes(wild.sp) || (wild.sp === "maple" && kin.every((k) => k === "hazel"))));
}

// Falling debris can hold several separate branches; drawing it must not throw
// (it once left the canvas faded out, hiding every tree).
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

// Forgiving to ordinary play: branching and rooting at random, thickening the
// trunk now and then, wins the first three glades nearly always.
const pick = (list) => list[(random() * list.length) | 0];
for (const { id, name } of LEVELS.slice(0, 3)) {
  let wins = 0;
  for (let game = 0; game < 40; game++) {
    const level = playable(id, pickForest(id, 0, random));
    let t = m.start(level);
    while (t.status === "play") {
      for (let k = 0; k < 30; k++) {
        const roots = [...m.rootTargets(t, level).keys()], spots = [...m.branchTargets(t).keys()];
        const trunk = random() < 0.5 && m.act(t, level, { type: "trunk" });
        const next = trunk || m.act(t, level, random() < 0.3 ? { type: "root", at: pick(roots) } : { type: "branch", at: pick(spots) });
        if (!next) break;
        t = next;
      }
      t = m.endSeason(t, level).state;
    }
    if (t.status === "won") wins++;
  }
  assert.ok(wins >= 32, `${name} is too hard for a beginner: ${wins} of 40`);
}
console.log(`PASS: growth, light, water, hunger, storms, pruning, neighbors, falling trees and stars; all ${count} forests won as recorded.`);
