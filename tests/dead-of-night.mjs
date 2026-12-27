import assert from "node:assert/strict";
import * as M from "../dist/dead-of-night/model.mjs";
import { MISSIONS, ENDLESS, PROPS, buildLevel, blockGrid, flood, along, progress } from "../dist/dead-of-night/levels.mjs";
const run = (g, s, input = {}) => { const seen = []; for (let i = 0; i < s * 60; i++) { M.step(g, [typeof input === "function" ? input(g, i) : input]); seen.push(...g.events); g.events = []; } return seen; };
// An empty stretch of road to try things on.
const range = (o) => { const g = M.newGame({ mission: "vigil", seed: 3, ...o }); g.lull = 1e9; g.L.props.forEach((p) => (p.gone = true)); g.dirty = true; M.step(g, []); g.events = []; g.players.forEach((p) => (p.safe = 0)); return g; };

// Streets: seeded, and walkable from end to end.
for (const m of [...MISSIONS, ENDLESS]) {
  const L = buildLevel(m); assert.deepEqual(buildLevel(m).props, L.props, "the same street every time");
  const f = flood(L, blockGrid(L, L.props.filter((p) => p.kind !== "gate")), [L.start], new Uint16Array(L.w * L.h)); assert.ok(f[Math.floor(L.end.y) * L.w + Math.floor(L.end.x)] < 65535, `${m.id} is blocked`);
  for (let s = 0; s <= L.length; s += 7) { const p = along(L, s); assert.ok(Math.abs(progress(L, p.x, p.y) - s) < 0.01); }
  assert.ok(m.beats.every((b, i) => !i || b.s > m.beats[i - 1].s), "beats run in order");
}
// Shooting: a tap fires one round, a held trigger charges one that pierces.
{
  const g = range(), p = g.players[0], hit = (n) => { g.dead = []; for (let i = 0; i < n; i++) M.spawn(g, "walker", p.x + 4 + i, p.y, { stun: 99, hp: 30 }); };
  hit(5); run(g, 0.05, { fire: true, aim: 0 }); run(g, 0.05, { aim: 0 }); assert.equal(p.kit.guns.rifle.clip, 11); assert.ok(g.dead.length >= 4);
  hit(5); run(g, 0.05, { aim: 0 }); run(g, 1.2, { fire: true, aim: 0 }); run(g, 0.1, { aim: 0 }); assert.equal(g.dead.length, 0, "a charged shot goes through the line");
  p.kit.guns.rifle.clip = 0; run(g, 1.5, { aim: 0 }); assert.equal(p.kit.guns.rifle.clip, 12, "reloads itself");
}
// Harm, the multiplier, and being unhittable in a rush.
{
  const g = range(), p = g.players[0]; g.mult = 10; M.spawn(g, "walker", p.x + 0.8, p.y); run(g, 1); assert.ok(p.hp < 100 && g.mult < 10);
  const h = range(), q = h.players[0]; M.spawn(h, "walker", q.x + 0.9, q.y, { act: "swipe", at: 0.1 }); run(h, 0.2, { dash: true, aim: 0, mx: 1 }); assert.equal(q.hp, 100);
}
// Flares beat flesh, and cars go up with whoever they drew.
{
  const g = range(), p = g.players[0]; p.kit.items.flare = 1; p.kit.item = "flare"; const z = M.spawn(g, "walker", p.x + 9, p.y - 1); run(g, 0.1, { throw: true, aim: 0, reach: 11 }); run(g, 4); assert.ok(Math.hypot(z.x - p.x, z.y - p.y) > 5, "it stops at the flare");
  const h = range(), car = { id: h.L.props.length, kind: "car", x: h.players[0].x + 12, y: h.players[0].y, a: 0, hx: PROPS.car.hx, hy: PROPS.car.hy, h: 1.4, hp: 150, seed: 0, alarm: true }; h.L.props.push(car); h.dirty = true; run(h, 0.05);
  for (let i = 0; i < 6; i++) M.spawn(h, "walker", car.x - 3 + i, car.y + 2, { stun: 9 }); h.players[0].kit.guns.rifle.clip = 99; const ev = run(h, 9, (g, i) => ({ fire: i % 14 < 5, aim: 0 })); assert.ok(ev.some((e) => e.type === "alarm")); assert.ok(ev.some((e) => e.type === "boom" && e.kind === "car")); assert.ok(h.dead.length <= 1);
}
// Shopping never spends what is not there.
{
  const p = { kit: M.newKit(900), hp: 100 }; assert.ok(!M.buy(p, "gun", "shotgun")); assert.ok(M.buy(p, "gun", "smg")); assert.equal(p.kit.cash, 0); assert.ok(!M.buy(p, "item", "flare"));
  p.kit.cash = 1e6; for (let i = 0; i < 9; i++) for (const o of M.offers(p)) M.buy(p, o.group, o.id); assert.ok(Object.values(p.kit.guns).every((k) => k.lvl === 3) && p.kit.items.mine === 6 && M.maxHp(p) === 175);
  const c = M.copyKit(JSON.parse(JSON.stringify(p.kit))); assert.equal(c.guns.rifle.reserve, Infinity, "the rifle stays bottomless through a save");
}
// Co-op: down is not out while a partner can reach you.
{
  const g = range({ players: 2 }), [a, b] = g.players; b.hp = 0; b.down = 18; b.x = a.x + 1; b.y = a.y; run(g, 2.5); assert.equal(b.down, 0); assert.ok(b.hp > 0);
}
// No shove, however hard, puts anyone through a shut gate.
{
  const g = M.newGame({ mission: "wharf", from: 3 }), gate = g.L.props[g.L.beats[6].gate], p = g.players[0]; g.dead = []; for (const vx of [15, 40, 90]) { p.x = gate.x - 1; p.y = gate.y + 1; p.vx = vx; run(g, 0.4, { mx: 1 }); assert.ok(p.x < gate.x, `through the gate at ${vx} m/s`); }
}
// Every mission can be finished, alone and in pairs, starting again from the last safehouse when it goes wrong.
const out = [];
for (const [m, players, difficulty, seed] of [...MISSIONS.flatMap((m) => [[m, 1, "normal", 1], [m, 2, "normal", 2], [m, 1, "hard", 3]])]) {
  const kits = Array.from({ length: players }, () => { const p = { kit: M.newKit(M.STIPEND[m.id]), hp: 100 }; M.botShop(p); return p.kit; }); let save = { from: -1, kits }, tries = 0, n = 0, g = M.newGame({ mission: m.id, players, difficulty, seed, kits });
  for (; n < 60 * 60 * 25 && g.state !== "won"; n++) {
    if (g.safe) { g.players.forEach(M.botShop); save = { from: g.safe.beat, kits: g.players.map((p) => M.copyKit(p.kit)) }; M.leaveSafe(g); }
    M.step(g, g.players.map((p) => M.bot(g, p))); g.events = []; if (n % 60 === 0) for (const o of [...g.players, ...g.dead]) assert.ok(Number.isFinite(o.x + o.y + o.hp));
    if (g.state === "lost") { tries++; g = M.newGame({ mission: m.id, players, difficulty, seed: seed + tries * 10, ...save }); }
  }
  assert.equal(g.state, "won", `${m.id} ${difficulty} x${players} was not finished (${tries} tries)`); out.push(`${m.id} ${difficulty} x${players}: ${(n / 60) | 0}s, ${tries} retries`);
}
{ const g = M.newGame({ mission: "vigil", seed: 2, kits: [M.newKit(1500)] }); for (let i = 0; i < 60 * 240 && g.wave < 4 && g.state === "play"; i++) { if (g.safe) { M.botShop(g.players[0]); M.leaveSafe(g); } M.step(g, [M.bot(g, g.players[0])]); g.events = []; } assert.ok(g.wave >= 4, "waves keep coming"); }
console.log("PASS: streets, weapons, harm, lures, cars, shop, co-op, gates, waves and full missions.\n  " + out.join("\n  "));
