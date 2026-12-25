import assert from "node:assert/strict";
import fs from "node:fs";
import * as M from "../dist/grumpy-worm/model.mjs";
import { search } from "./grumpy-worm-player.mjs";
const dir = "dist/grumpy-worm/";
const read = (f) => JSON.parse(fs.readFileSync(dir + f, "utf8"));
const levels = read("levels.json"), terrains = levels.map((_, i) => read(`terrain-${i}.json`));
const tiles = read("art/tiles.json"), sprites = read("art/sprites.json");
const run = (g, seconds, input = {}) => { for (let i = 0; i < seconds / M.DT; i++) M.step(g, input); };
const at = (g, x) => { g.berries = []; g.acorns = []; const w = g.worm; w.x = w.safeX = x; w.y = M.groundAt(g.terrain, x) + M.R; w.on = "ground"; w.vx = w.vy = 0; w.nodes.forEach((n, i) => { n.x = n.px = x - i * M.GAP; n.y = n.py = M.groundAt(g.terrain, n.x) + M.R; }); return g; };
const fresh = (i = 0) => M.newGame(levels[i], terrains[i]);
const types = (g) => g.events.splice(0).map((e) => e.type);

// Every picture the game asks for exists, and collision matches the levels.
levels.forEach((l, i) => {
  assert.equal(terrains[i].h.length, Math.floor(l.length / terrains[i].step) + 1);
  assert.equal(terrains[i].hard.length, terrains[i].h.length);
  assert.equal(terrains[i].plats.length, l.shrooms.length + l.logs.length, `${l.name}: stale terrain, rerun scenery.py`);
  assert.equal(terrains[i].water.length, l.pits.length);
  for (const k of ["main", "front"]) for (let t = 0; t < Math.ceil(l.length / 1024); t++) {
    assert.ok(fs.statSync(`${dir}art/${k}-${i}-${t}.webp`).size > 5000);
    assert.equal(tiles[i][k][t].length, 2);
  }
  for (const [x, a, b] of [...l.ants, ...l.beetles]) assert.ok(a <= x && x <= b, `${l.name}: patrol at ${x}`);
  for (const x of [...l.checkpoints, l.goal]) assert.ok(!M.waterAt(terrains[i], x), `${l.name}: ${x} is in a puddle`);
});
for (const k of Object.keys(sprites)) assert.ok(fs.existsSync(`${dir}art/${k}.webp`), k);

{ // jumping: a hold goes higher than a tap, and he lands again
  const peak = (hold) => { const g = at(fresh(), 600); let top = 0; g.ents = []; for (let i = 0; i < 150; i++) { M.step(g, { jump: i < hold }); top = Math.max(top, g.worm.y); } assert.equal(g.worm.on, "ground"); return top - M.groundAt(g.terrain, 600) - M.R; };
  assert.ok(peak(60) > 175 && peak(60) < 200); assert.ok(peak(3) < 90);
}
{ // burrowing hides him, runs out, and pops ants into the air
  const g = at(fresh(), 600); g.ents = [];
  run(g, 0.4, { down: true }); assert.equal(g.worm.burrow, 1); assert.deepEqual(types(g), ["dig"]);
  run(g, M.BURROW_TIME, { down: true }); assert.ok(types(g).includes("stuffy"));
  const h = at(fresh(), 600); Object.assign(h.ents[0], { x: 600, y: M.groundAt(h.terrain, 600), a: 590, b: 610 }); h.ents.length = 1;
  h.worm.burrow = 1; h.worm.under = 0.5; run(h, 0.05); assert.equal(h.ents[0].state, "gone"); assert.equal(h.hearts, 3);
}
{ // he cannot dig through rock
  const g = fresh(), x = [...g.terrain.hard].indexOf("1") * g.terrain.step + 40; at(g, x); g.ents = [];
  run(g, 0.3, { down: true }); assert.equal(g.worm.burrow, 0);
}
{ // ants hurt from the side and pop from above; beetles only bounce him
  const g = at(fresh(), 600); g.ents.length = 1; Object.assign(g.ents[0], { x: 610, a: 600, b: 620 }); M.step(g); assert.equal(g.hearts, 2); assert.equal(g.grump, 25);
  for (const [kind, state] of [["ant", "gone"], ["beetle", "walk"]]) {
    const h = at(fresh(), 600); h.ents.length = 1; Object.assign(h.ents[0], { kind, x: 600, a: 595, b: 605 }); h.worm.y += 120; h.worm.on = null; h.worm.vy = -100;
    for (let i = 0; i < 60 && h.worm.vy < 0; i++) M.step(h); assert.equal(h.ents[0].state, state); assert.equal(h.hearts, 3); assert.ok(h.worm.vy > 400);
  }
}
{ // a tantrum needs a full bar, flips beetles and sees off the robin for good
  const g = at(fresh(1), 3400); g.ents.length = 0; g.ents.push({ kind: "beetle", x: 3600, y: 0, a: 3590, b: 3610, dir: 1, state: "walk", t: 0, walked: 0, vx: 0, vy: 0 });
  assert.equal(M.tantrum(g), false); M.annoy(g, 200); assert.equal(g.grump, 100);
  g.robin.phase = "stuck"; g.robin.x = 3400; assert.equal(M.tantrum(g), true); assert.equal(g.grump, 0);
  assert.equal(g.ents[0].state, "flipped"); assert.equal(g.robin.phase, "leave"); run(g, 6); assert.equal(g.robin.phase, "away"); assert.equal(g.hearts, 3);
}
{ // the robin: standing still hurts, burrowing or a toadstool roof does not
  const peck = (x, input) => { const g = at(fresh(1), x); g.ents = []; g.robin.t = 9; let hit = false; for (let i = 0; i < 1.6 / M.DT; i++) { M.step(g, input(g)); hit ||= g.hearts < 3; } return hit; };
  assert.equal(peck(3400, () => ({})), true);
  assert.equal(peck(3400, (g) => ({ down: g.robin.phase === "strike" || g.robin.t > 0.8 })), false);
  assert.equal(peck(5340, () => ({})), false);
}
{ // puddles cost a heart and put him back on dry land; three and he is flattened
  const g = at(fresh(), 2270); g.ents = []; let i = 0;
  while (g.hearts === 3 && i++ < 600) M.step(g, { right: true });
  assert.equal(g.hearts, 2); assert.ok(g.worm.x < 2330 && !M.waterAt(g.terrain, g.worm.x));
  while (g.status === "play" && i++ < 6000) M.step(g, { right: true });
  assert.equal(g.status, "fainted"); M.revive(g); assert.equal(g.hearts, 3); assert.equal(g.status, "play");
}
{ // running and landing never concertina him, and he comes back out of a rejected burrow
  const g = at(fresh(), 600), span = () => { const n = g.worm.nodes; let min = 99; for (let i = 6; i < n.length; i++) min = Math.min(min, Math.hypot(n[i].x - n[i - 6].x, n[i].y - n[i - 6].y)); return min / M.GAP; };
  g.ents = []; let least = 99;
  for (let i = 0; i < 700; i++) { M.step(g, { right: true, jump: i % 150 < 40 }); least = Math.min(least, span()); assert.ok(g.worm.nodes[19].x < g.worm.x - 20, `tail in front at ${i}`); }
  assert.ok(least > 1.2, `folded to ${least}`);
  const h = at(fresh(), levels[0].goal - 40); run(h, 0.5, { right: true }); assert.equal(h.status, "home"); run(h, 2.3); assert.ok(h.worm.nodes.every((n) => n.y < M.groundAt(h.terrain, n.x) + 10), "all of him is down the hole");
  run(h, 2); assert.ok(h.worm.y > M.groundAt(h.terrain, h.worm.x) + 60);
}
{ // the body stays joined up and finite through a rough ride
  const g = fresh(2), dice = { dice: 4 }, r = () => M.roll(dice);
  for (let i = 0; i < 9000; i++) {
    if (g.status === "fainted") M.revive(g);
    M.step(g, { right: r() < 0.9, jump: Math.floor(i / 30) % 3 === 0, down: Math.floor(i / 200) % 9 === 0 });
    const n = g.worm.nodes; g.events.length = 0;
    for (let k = 1; k < n.length; k++) { const d = Math.hypot(n[k].x - n[k - 1].x, n[k].y - n[k - 1].y); assert.ok(d < M.GAP * 3.2, `body tore: ${d} at step ${i}`); }
  }
}

// ---------- a patient player looks for a way through, using only the real controls ----------
const only = process.argv[2];
levels.forEach((l, i) => {
  if (only !== undefined && Number(only) !== i) return;
  const g = { ...fresh(i), headOnly: true, berries: [], acorns: [] };
  const won = search(g, (c) => c.worm.x + c.hearts * 260 - c.time * 20, (c) => c.status === "home");
  assert.ok(won, `${l.name} can be finished`);
  assert.equal(won.hearts, 3, `${l.name} can be finished unhurt`);
  const all = fresh(i);
  for (const item of [...all.berries, ...all.acorns]) {
    const from = [...l.checkpoints, M.START].filter((x) => x < item.x - 60).sort((a, b) => b - a)[0];
    let x0 = Math.max(from ?? M.START, item.x - 420); while (M.waterAt(terrains[i], x0) || M.waterAt(terrains[i], x0 + 30)) x0 -= 20;
    const s = at({ ...fresh(i), headOnly: true, ents: [] }, x0); s.level = { ...l, robins: [] };
    const near = (c) => Math.hypot(c.worm.x - item.x, c.worm.y - item.y);
    assert.ok(search(s, (c) => -near(c) + c.hearts * 50, (c) => near(c) < 34, { width: 60, layers: 45 }), `${l.name}: item at ${item.x},${Math.round(item.y)} can be reached`);
  }
  console.log(`${l.name}: finished unhurt in ${won.time.toFixed(1)}s, all ${all.berries.length} berries and ${all.acorns.length} acorns reachable`);
});
console.log("Grumpy Worm rules ok");
