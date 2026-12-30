import assert from "node:assert/strict";
import fs from "node:fs";
import * as M from "../dist/grumpy-worm/model.mjs";
import { search } from "./grumpy-worm-player.mjs";
const dir = "dist/grumpy-worm/";
const read = (f) => JSON.parse(fs.readFileSync(dir + f, "utf8"));
const levels = read("levels.json"), terrains = levels.map((_, i) => read(`terrain-${i}.json`));
const tiles = read("art/tiles.json"), sprites = read("art/sprites.json");
const run = (g, seconds, input = {}) => { for (let i = 0; i < seconds / M.DT; i++) M.step(g, input); };
const at = (g, x) => { g.berries = []; g.acorns = []; const w = g.worm; w.x = x; w.y = M.crawlAt(g.terrain, x) + M.R; w.on = "ground"; w.vx = w.vy = 0; w.nodes.forEach((n, i) => { n.x = n.px = x - i * M.GAP; n.y = n.py = M.crawlAt(g.terrain, n.x) + M.R; }); return g; };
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
  for (const x of l.checkpoints) assert.ok(!M.sealedAt(terrains[i], x), `${l.name}: pile at ${x} is on rock`);
  for (const [x, y, r] of l.stones) assert.ok(y + r < M.soilAt(terrains[i], x) - 15 && !M.waterAt(terrains[i], x), `${l.name}: stone at ${x} shows`);
  for (const [x, a, b] of [...l.ants, ...l.beetles]) assert.ok(a <= x && x <= b, `${l.name}: patrol at ${x}`);
  for (const x of [...l.checkpoints, l.goal]) assert.ok(!M.waterAt(terrains[i], x), `${l.name}: ${x} is in a puddle`);
});
for (const k of Object.keys(sprites)) assert.ok(fs.existsSync(`${dir}art/${k}.webp`), k);

{ // he has no jump and no tantrum: no key lifts him off the ground
  const g = at(fresh(), 600); g.ents = [];
  for (let i = 0; i < 200; i++) { M.step(g, { jump: true, up: true, right: true }); assert.equal(g.worm.on, "ground"); assert.equal(g.worm.y, M.crawlAt(g.terrain, g.worm.x) + M.R); }
  assert.ok(!("tantrum" in M) && !("JUMP" in M));
}
{ // digging: down, along and up again, hidden while deep, leaving an open tunnel
  const g = at(fresh(), 600); g.ents = [];
  run(g, 0.6, { down: true }); assert.equal(g.worm.on, "soil"); assert.equal(g.worm.burrow, 1);
  const y = g.worm.y; run(g, 1, { right: true }); assert.ok(Math.abs(g.worm.y - y) < 12 && g.worm.x > 740); run(g, 5); assert.equal(g.worm.on, "soil", "he can stay down");
  run(g, 1.5, { up: true }); assert.equal(g.worm.on, "ground"); assert.deepEqual(types(g).filter((t) => ["dig", "surface"].includes(t)), ["dig", "surface"]); assert.ok(g.dug.length > 60);
  const deep = at(fresh(), 600); deep.ents = []; run(deep, 4, { down: true }); assert.equal(deep.worm.y, M.FLOOR);
}
{ // rock: he crawls over it, cannot dig into it and cannot come up through it
  const t = fresh().terrain, [, rx] = levels[0].rocks[0], g = at(fresh(), rx - 150); g.ents = [];
  let top = 0; for (let i = 0; i < 400; i++) { M.step(g, { right: true }); top = Math.max(top, g.worm.y); } assert.ok(g.worm.x > rx + 80); assert.ok(top > M.soilAt(t, rx) + 50);
  const h = at(fresh(), rx); h.ents = []; run(h, 0.3, { down: true }); assert.equal(h.worm.on, "ground"); assert.ok(types(h).includes("blocked"));
}
levels.forEach((l, i) => l.pits.forEach(([a, b]) => { // every puddle stops him on top and lets him through below, just by holding on
  const g = at({ ...fresh(i), stones: [] }, a - 60); g.ents = []; g.level = { ...l, robins: [], moles: [] };
  run(g, 1.5, { right: true }); assert.ok(g.worm.x < a && g.hearts === 3); run(g, 2.2, { right: true, down: true }); for (let k = 0; k < 400 && g.worm.x < b + 20; k++) M.step(g, { right: true });
  assert.ok(g.worm.x > b, `${l.name}: under the puddle at ${a}, got to ${g.worm.x}`); for (let k = 0; k < 1500 && g.worm.on === "soil"; k++) M.step(g, { up: true, right: M.sealedAt(g.terrain, g.worm.x + 30) }); assert.equal(g.worm.on, "ground", `${l.name}: up again after ${b}, at ${g.worm.x},${g.worm.y}`); assert.equal(g.hearts, 3);
}));
{ // stones turn him aside
  const g = { ...fresh(), ents: [] }, [x, y, r] = levels[0].stones[0]; at(g, x - 120); g.worm.on = "soil"; g.worm.y = y; g.level = { ...g.level, moles: [], robins: [] };
  for (let i = 0; i < 300; i++) { M.step(g, { right: true, down: i > 100 }); assert.ok(Math.hypot(g.worm.x - x, g.worm.y - y) >= r + 8); }
}
for (const kind of ["ant", "beetle"]) { // walking into one hurts; coming up beneath one sends it flying
  const put = (g) => { g.ents.length = 1; Object.assign(g.ents[0], { kind, x: 600, a: 590, b: 610, y: M.groundAt(g.terrain, 600) }); return g; };
  const g = put(at(fresh(), 600)); M.step(g); assert.equal(g.hearts, 2);
  const h = put(at(fresh(), 600)); h.worm.on = "soil"; h.worm.y -= 90; h.worm.burrow = 1; run(h, 1, { up: true }); assert.equal(h.ents[0].state, kind === "ant" ? "gone" : "flipped"); assert.equal(h.hearts, 3);
}
{ // the robin: standing still hurts, digging in or a toadstool roof does not
  const peck = (x, input) => { const g = at(fresh(1), x); g.ents = []; g.robin.t = 9; let hit = false; for (let i = 0; i < 1.6 / M.DT; i++) { M.step(g, input(g)); hit ||= g.hearts < 3; } return hit; };
  assert.equal(peck(3400, () => ({})), true);
  assert.equal(peck(3400, (g) => ({ down: g.robin.t > 0.3 && g.worm.burrow < 1 })), false);
  assert.equal(peck(3740, () => ({})), false);
}
{ // the mole: staying at its depth hurts, moving aside or surfacing does not, and it never leaves the soil
  const meet = (input) => { const g = at({ ...fresh(1), stones: [], ents: [] }, 5000); g.worm.on = "soil"; g.worm.y = 200; g.mole.t = 9; let hit = false, met = false;
    for (let i = 0; i < 5 / M.DT; i++) { M.step(g, input(g)); hit ||= g.hearts < 3; if (g.mole.phase === "charge") { met = true; assert.ok(g.mole.y < M.soilAt(g.terrain, g.mole.x) - 55); } } assert.ok(met); return hit; };
  assert.equal(meet(() => ({})), true);
  assert.equal(meet((g) => ({ down: g.mole.phase === "charge" })), false);
  assert.equal(meet(() => ({ up: true })), false);
}
{ // losing every heart, then trying again
  const g = at(fresh(), 600); while (g.status === "play") { Object.assign(g.ents[0], { x: g.worm.x, a: 0, b: 9999, state: "walk", y: g.worm.y - M.R }); M.step(g); }
  assert.equal(g.status, "fainted"); M.revive(g); assert.equal(g.hearts, 3); assert.equal(g.status, "play");
}
{ // crawling never concertinas him, his whole body follows him down, and he comes back out of a rejected burrow
  const g = at(fresh(), 600), span = () => { const n = g.worm.nodes; let min = 99; for (let i = 6; i < n.length; i++) min = Math.min(min, Math.hypot(n[i].x - n[i - 6].x, n[i].y - n[i - 6].y)); return min / M.GAP; };
  g.ents = []; for (let i = 0; i < 700; i++) { M.step(g, { right: true }); assert.ok(span() > 1.2, `folded at ${i}`); assert.ok(g.worm.nodes[19].x < g.worm.x - 20, `tail in front at ${i}`); }
  const d = at(fresh(), 1000); d.ents = []; run(d, 0.8, { down: true }); run(d, 1.6, { right: true });
  assert.ok(d.worm.nodes.every((n) => n.y < M.crawlAt(d.terrain, n.x) - 10), "all of him is underground");
  const h = at(fresh(), levels[0].goal - 40); run(h, 0.5, { right: true }); assert.equal(h.status, "home"); run(h, 2.3); assert.ok(h.worm.nodes.every((n) => n.y < M.groundAt(h.terrain, n.x) + 10), "all of him is down the hole");
  run(h, 2); assert.ok(h.worm.y > M.groundAt(h.terrain, h.worm.x) + 60);
}
{ // the body stays joined up, finite and inside its own tunnel through a rough ride
  const g = fresh(2), dice = { dice: 4 }, r = () => M.roll(dice); let m = {};
  for (let i = 0; i < 9000; i++) {
    if (g.status === "fainted") M.revive(g);
    if (i % 40 === 0) m = { right: r() < 0.7, left: r() < 0.2, down: r() < 0.45, up: r() < 0.35 };
    M.step(g, m);
    const n = g.worm.nodes; g.events.length = 0;
    for (let k = 1; k < n.length; k++) { const d = Math.hypot(n[k].x - n[k - 1].x, n[k].y - n[k - 1].y); assert.ok(d < M.GAP * 3.2, `body tore: ${d} at step ${i}, point ${k}, ${JSON.stringify(m)}`); }
  }
}

// ---------- a patient player looks for a way through, using only the real controls ----------
const only = process.argv[2];
levels.forEach((l, i) => {
  if (only !== undefined && Number(only) !== i) return;
  const g = { ...fresh(i), headOnly: true, berries: [], acorns: [] };
  const won = search(g, (c) => c.worm.x + c.hearts * 260 - c.time * 20, (c) => c.status === "home", { width: 90, layers: 700 });
  assert.ok(won, `${l.name} can be finished`);
  assert.equal(won.hearts, 3, `${l.name} can be finished unhurt`);
  const all = fresh(i);
  for (const item of [...all.berries, ...all.acorns]) {
    // Start on the nearest open ground before it; the run above already shows he can get there.
    let x0 = item.x - 60; while (M.sealedAt(terrains[i], x0) || M.sealedAt(terrains[i], x0 - 20)) x0 -= 20;
    const s = at({ ...fresh(i), headOnly: true, ents: [] }, x0); s.level = { ...l, robins: [], moles: [] };
    const near = (c) => Math.hypot(c.worm.x - item.x, c.worm.y - item.y);
    assert.ok(search(s, (c) => -Math.abs(c.worm.x - item.x) - 0.5 * Math.abs(c.worm.y - item.y) + c.hearts * 50, (c) => near(c) < 34, { width: 160, layers: 70 }), `${l.name}: item at ${item.x},${Math.round(item.y)} can be reached`);
  }
  console.log(`${l.name}: finished unhurt in ${won.time.toFixed(1)}s, all ${all.berries.length} berries and ${all.acorns.length} acorns reachable`);
});
console.log("Grumpy Worm rules ok");
