import assert from "node:assert/strict";
import {
  createGame,
  step,
  road,
  branch,
  spawnVehicle,
  useWeapon,
  callVan,
  damage,
  sectorAt,
  laneX,
  spawnBoss,
  SECTOR,
  SECTORS,
  MISSION,
  BOSS_AT,
  THEMES,
} from "../dist/spy-hunter/model.mjs";
const tick = (g, n, input = {}) => {
  for (let i = 0; i < n; i++) step(g, 1 / 120, input);
};
function quiet() {
  const g = createGame({ seed: 83 });
  g.spawnIn = 1e9;
  g.heliIn = 1e9;
  g.vanAuto = 1e9;
  g.player.invulnerable = 0;
  return g;
}
let g = quiet(),
  x = g.player.x;
tick(g, 18, { steer: 1 });
assert(g.player.x > x + 25, "Steering must respond promptly");
g = quiet();
tick(g, 180, { throttle: 1 });
assert(g.player.speed > 490);
tick(g, 120, { throttle: -1 });
assert(g.player.speed < 195);
for (const kind of ["switchblade", "enforcer", "bully", "sedan"]) {
  g = quiet();
  g.score = 500;
  const v = spawnVehicle(g, kind, {
    x: g.player.x,
    z: 300,
    rammed: 999,
    vx: 0,
    contact: 999,
  });
  tick(g, 130, { fire: true });
  if (kind === "bully") {
    assert(!v.dead);
    assert.equal(v.hp, 99);
    assert.equal(g.kills, 0);
  } else if (kind === "sedan") {
    assert(v.dead);
    assert.equal(g.civilians, 1);
    assert(g.score < 500 && g.scoreLock > 0);
  } else {
    assert(v.dead);
    assert.equal(g.kills, 1);
  }
}
g = quiet();
const v = spawnVehicle(g, "bully", {
  x: g.player.x,
  z: -65,
  speed: 340,
  rammed: 999,
  contact: 999,
});
assert(useWeapon(g, "oil"));
tick(g, 120, { oil: true });
assert(v.dead);
assert.equal(g.kills, 1);
assert.equal(g.player.oil, 2, "A held special key must consume one charge");
g = quiet();
spawnVehicle(g, "switchblade", {
  x: g.player.x + 52,
  z: -60,
  speed: 340,
  age: 2,
  rammed: 999,
});
step(g, 1 / 120);
assert(
  g.player.blowout > 0 && g.player.health > 80,
  "Extended blades slash a tire instead of blowing the car up",
);
// With a blown tire the car drags sideways; leaving the road wrecks it.
{
  const side = g.player.blowSide,
    x0 = g.player.x;
  tick(g, 60);
  assert(Math.sign(g.player.x - x0) === side, "Blowout pulls toward the cut tire");
  g.player.x = road(g.distance).x + side * 400;
  g.player.invulnerable = 0;
  tick(g, 2);
  assert.equal(g.state, "crashing");
  assert.equal(g.crashKind, "spin");
}
g = quiet();
const smoked = spawnVehicle(g, "enforcer", {
  x: g.player.x,
  z: -100,
  speed: 340,
  rammed: 999,
  contact: 999,
});
assert(useWeapon(g, "smoke"));
tick(g, 10);
assert(smoked.confused > 0 && smoked.speed < 340);
g = quiet();
const ammo = g.player.missiles;
assert.equal(useWeapon(g, "missile"), false);
assert.equal(g.player.missiles, ammo);
g.helicopter = {
  x: g.player.x,
  z: 400,
  age: 0,
  phase: 0,
  fireIn: 999,
  charge: 0,
  dead: false,
};
assert(useWeapon(g, "missile"));
tick(g, 90);
assert(g.helicopter?.dying > 0, "A hit helicopter spirals down before exploding");
tick(g, 240);
assert.equal(g.helicopter, null);
assert(g.score >= 500);
assert.equal(g.player.missiles, ammo - 1);
g = quiet();
g.shots.push({
  x: g.player.x,
  z: 90,
  vx: 0,
  vz: 80,
  life: 2,
  enemy: true,
  kind: "pellet",
});
tick(g, 60);
assert(g.player.health < 100);
g = quiet();
g.bombs.push({ x: road(350).x, z: 350, age: 1.54, fall: 1.55 });
step(g, 0.02);
const crater = g.hazards.find((h) => h.kind === "crater");
assert(crater);
g.distance = crater.z;
g.player.x = crater.x;
step(g, 0.02);
assert(g.player.health < 100);
g = quiet();
assert(callVan(g));
assert.equal(callVan(g), false);
assert.equal(g.van.status, "approach");
// Real movement across the back edge docks; matching x from the side does not.
g = quiet();
g.van = { x: road(200).x + 76, z: 200, speed: 260, status: "approach", age: 0 };
g.player.x = g.van.x;
g.player.speed = 500;
g.player.health = 40;
tick(g, 80, { throttle: 1 });
assert.equal(g.state, "servicing");
tick(g, 340);
assert.equal(g.state, "playing");
assert.equal(g.player.health, 100);
assert.equal(g.player.oil, 6);
assert.equal(g.player.smoke, 5);
assert.equal(g.player.missiles, 4);
assert.equal(g.van.status, "departing");
g = quiet();
g.distance = 200;
g.van = { x: road(200).x + 76, z: 200, speed: 260, status: "approach", age: 0 };
g.player.x = g.van.x;
g.player.speed = 500;
tick(g, 20, { throttle: 1 });
assert.notEqual(
  g.state,
  "servicing",
  "Side entry into the truck must be blocked",
);
// The friendly truck blocks bullets rather than letting them pass through its body.
g = quiet();
g.van = { x: road(260).x + 76, z: 260, speed: 260, status: "approach", age: 0 };
g.player.x = g.van.x;
const shielded = spawnVehicle(g, "enforcer", {
  x: g.player.x,
  z: 550,
  rammed: 999,
  contact: 999,
  speed: 300,
});
tick(g, 60, { fire: true });
assert.equal(shielded.hp, 4, "Gunfire passed through the weapons truck");

// The signed side road transforms the car and later returns it to the highway.
g = quiet();
const gate = g.gateZ,
  b = branch(g, gate);
g.distance = gate - 2;
g.player.x = b.x;
g.player.speed = 500;
step(g, 0.02, { throttle: 1 });
assert.equal(g.state, "transforming");
assert.equal(g.route, "water");
assert(g.waterUntil - gate > 10000, "The boat route lasts about half a minute");
tick(g, 160);
assert.equal(g.state, "playing");
assert(useWeapon(g, "oil"));
assert(g.hazards.some((h) => h.kind === "flame"));
g.distance = g.waterUntil - 1;
step(g, 0.02);
assert.equal(g.route, "road");
tick(g, 160);
assert.equal(g.state, "playing");
g = quiet();
damage(g, 1000);
assert.equal(g.state, "crashing");
tick(g, 260);
assert.equal(g.state, "playing");
assert.equal(g.lives, 3, "Free replacement period must not consume reserves");
g.grace = 0;
for (let i = 0; i < 3; i++) {
  g.player.invulnerable = 0;
  damage(g, 1000);
  tick(g, 260);
}
assert.equal(g.state, "over");
assert.equal(g.lives, 0);
g = quiet();
g.state = "paused";
const before = JSON.stringify(g);
tick(g, 120, { fire: true, oil: true, steer: 1 });
assert.equal(JSON.stringify(g), before);
// Armored enemies can be defeated by forcing them across the shoulder.
g = quiet();
const bully = spawnVehicle(g, "bully", {
  x: road(0).x + road(0).width / 2 + 20,
  z: 0,
  rammed: 999,
  lastPlayer: true,
  contact: 999,
});
step(g, 0.02);
assert(bully.dead && g.kills === 1);

// ---- Missions: six themed sectors, road features, a boss, upgrades and combos.
assert.equal(MISSION, SECTOR * SECTORS);
assert.deepEqual(
  THEMES.map((t) => t.id),
  ["forest", "river", "desert", "city", "snow", "coast"],
);
assert.equal(sectorAt(MISSION + 5).mission, 2);
// Road features change the real geometry.
const riverBase = SECTOR;
const deck = road(riverBase + 11500);
assert(deck.walls && deck.bridge === 1 && deck.width < 450, "River bridge deck");
const works = road(2 * SECTOR + 4000);
assert(works.narrow === 1 && works.width < 420, "Desert road works narrow the road");
const divided = road(3 * SECTOR + 4000);
assert(divided.median > 60 && divided.width > 800, "City median");
const bore = road(3 * SECTOR + 10000);
assert(bore.tunnel === 1 && bore.walls, "City tunnel");
assert(road(4 * SECTOR + 3500).ice === 1, "Glacier ice");
for (const z of [riverBase + 11500, 2 * SECTOR + 4000, 3 * SECTOR + 4000, 3 * SECTOR + 10000]) {
  const r = road(z);
  for (const lane of [-1.5, -0.5, 0.5, 1.5]) {
    const x = laneX(r, lane);
    assert(Math.abs(x - r.x) < r.width / 2 - 25, "Lanes stay on narrowed roads");
    if (r.median) assert(Math.abs(x - r.x) > r.median + 20, "Lanes avoid the median");
  }
}
// Bridge rails and tunnel walls hold the car instead of letting it leave the deck.
g = quiet();
g.distance = riverBase + 11500;
g.sector = 1;
g.player.x = road(g.distance).x + 300;
step(g, 1 / 120, { steer: 1 });
assert(Math.abs(g.player.x - road(g.distance).x) <= road(g.distance).width / 2 - 24);
assert(g.player.health < 100 && g.events.includes("scrape"));
// The median is off-road.
g = quiet();
g.distance = 3 * SECTOR + 4000;
g.sector = 3;
g.player.x = road(g.distance).x;
tick(g, 30);
assert(g.player.health < 100, "Driving on the median damages the car");
// Ice reduces grip: the same steering moves the car less.
const slide = (z) => {
  const t = quiet();
  t.distance = z;
  t.sector = Math.floor(z / SECTOR);
  t.player.x = road(z).x;
  const x0 = t.player.x;
  tick(t, 12, { steer: 1 });
  return t.player.x - x0;
};
assert(slide(4 * SECTOR + 3500) < slide(4 * SECTOR + 500) * 0.6, "Ice must reduce grip");
// Entering a sector raises its banner.
g = quiet();
g.distance = 2 * SECTOR - 5;
g.sector = 1;
step(g, 1 / 60);
assert.equal(g.sector, 2);
assert.equal(g.banner.title, "RED MESA");
assert(g.events.includes("sector"));
// The boss appears in the last sector, is armored against bullets and pays a bonus.
g = quiet();
g.distance = 5 * SECTOR + BOSS_AT + 10;
g.sector = 5;
step(g, 1 / 120);
assert(g.boss, "Command rig joins in the coast sector");
assert.equal(g.van, null);
assert.equal(callVan(g), false, "No weapons truck during the boss fight");
const boss = g.boss;
boss.fireIn = 999;
boss.mineIn = 999;
boss.lungeIn = 999;
const hp = boss.hp;
let volleys = 0;
for (let i = 0; i < 240; i++) {
  g.player.x = boss.x;
  step(g, 1 / 120, { fire: true });
  if (g.events.includes("shot")) volleys++;
}
assert(boss.hp < hp, "Bullets damage the rig");
assert(hp - boss.hp < volleys * 2 * 0.5, "Bullets only chip the armored rig");
g.player.missiles = 4;
const before2 = boss.hp;
assert(useWeapon(g, "missile"), "Missiles lock onto the rig");
tick(g, 120);
assert(boss.hp <= before2 - 6, "Missiles hurt the rig");
const scoreBefore = g.score;
boss.hp = 0.2;
for (let i = 0; i < 240 && g.boss; i++) {
  g.player.x = boss.x;
  step(g, 1 / 120, { fire: true });
}
assert.equal(g.boss, null);
assert(g.result && g.result.bonus >= 4000);
assert(g.score >= scoreBefore + 4000);
assert.equal(g.bossDone, 1);
// It escapes if the sector runs out.
g = quiet();
g.distance = 5 * SECTOR + BOSS_AT + 10;
g.sector = 5;
step(g, 1 / 120);
g.distance = 6 * SECTOR - 200;
g.boss.z = g.distance + 300;
step(g, 1 / 120);
assert(g.boss.escaping && g.bossDone === 1);
// Mine layers seed mines; mines explode under the player and can be shot.
g = quiet();
const layer = spawnVehicle(g, "layer", { x: g.player.x + 120, z: 420, fireIn: 0.01 });
tick(g, 10);
const mine = g.hazards.find((h) => h.kind === "mine");
assert(mine && layer.enemy, "Mine layer drops a mine");
g.player.x = mine.x;
g.distance = mine.z - 20;
const health = g.player.health;
step(g, 1 / 120);
assert(g.player.health < health, "Driving over a mine hurts");
g = quiet();
g.hazards.push({ kind: "mine", x: g.player.x, z: 250, age: 0, life: 10, id: 999 });
tick(g, 30, { fire: true });
assert(!g.hazards.some((h) => h.kind === "mine"), "Mines can be shot");
// Riders come from behind and wreck when they sideswipe.
g = quiet();
const rider = spawnVehicle(g, "rider", { x: g.player.x + 60 });
assert(rider.z < g.distance && rider.enemy);
tick(g, 240);
assert(rider.dead || rider.z > g.distance - 300);
// The weapons truck upgrades the guns; a crash costs a level.
g = quiet();
g.van = { x: road(200).x + 76, z: 200, speed: 260, status: "approach", age: 0 };
g.player.x = g.van.x;
g.player.speed = 500;
tick(g, 80, { throttle: 1 });
tick(g, 340);
assert.equal(g.player.gun, 2);
g.fireIn = 0;
g.shots = [];
tick(g, 1, { fire: true });
assert.equal(g.shots.length, 2);
g.player.gun = 3;
g.fireIn = 0;
g.shots = [];
tick(g, 1, { fire: true });
assert.equal(g.shots.length, 4, "Level-3 guns add a spread pair");
g.player.invulnerable = 0;
damage(g, 1000);
assert.equal(g.player.gun, 2);
// Chained kills multiply the score.
g = quiet();
for (let i = 0; i < 3; i++)
  spawnVehicle(g, "switchblade", { x: g.player.x, z: 200 + i * 120, rammed: 999, contact: 999, speed: g.player.speed, hp: 1 });
tick(g, 90, { fire: true });
assert.equal(g.kills, 3);
assert(g.combo >= 3 && g.score >= 100 + 200 + 300, "Combo multiplier");
assert(g.popups.length > 0);
// Civilian hauler counts as a civilian.
g = quiet();
const truckCiv = spawnVehicle(g, "hauler", { x: g.player.x, z: 300, rammed: 999, contact: 999 });
assert(!truckCiv.enemy && truckCiv.hp === 6);

// ---- Solid traffic: vehicles never overlap each other or the player.
{
  const t = quiet();
  t.time = 20;
  const x = laneX(road(600), 0.5);
  const slow = spawnVehicle(t, "hauler", { x, z: 600, lane: 0.5, speed: 150 });
  const fast = spawnVehicle(t, "sedan", { x, z: 380, lane: 0.5, speed: 320 });
  let worst = 0;
  for (let i = 0; i < 600; i++) {
    step(t, 1 / 120);
    for (const [a, b] of [[slow, fast]]) {
      const ox = (a.width + b.width) / 2 - Math.abs(a.x - b.x),
        oz = (a.length + b.length) / 2 - Math.abs(a.z - b.z);
      if (ox > 0 && oz > 0) worst = Math.max(worst, Math.min(ox, oz));
    }
  }
  assert(worst < 4, "Cars must not drive through each other");
  // Ram the semi from behind: the interceptor stays behind its tail.
  const u = quiet();
  u.time = 20;
  const semi = spawnVehicle(u, "hauler", { x: u.player.x, z: 260, speed: 200, lane: 0.5 });
  let inside = 0;
  for (let i = 0; i < 360; i++) {
    step(u, 1 / 120, { throttle: 1 });
    const oz = semi.length / 2 + 42 - Math.abs(semi.z - u.distance),
      ox = semi.width / 2 + 20 - Math.abs(semi.x - u.player.x);
    if (ox > 3 && oz > 3) inside++;
  }
  assert.equal(inside, 0, "The player can't drive into or over the semi");
}
// ---- Variety: later missions reorder sectors, change layouts and weather.
{
  const { sectorOrder, sectorFeatures, weatherAt, gateFor, encountersFor } = await import("../dist/spy-hunter/model.mjs");
  assert.deepEqual(sectorOrder(1), [0, 1, 2, 3, 4, 5]);
  const orders = new Set([2, 3, 4, 5].map((m) => sectorOrder(m).join()));
  assert(orders.size > 1 && [2, 3, 4].every((m) => sectorOrder(m)[5] === 5));
  const layouts = new Set([1, 2, 3].map((m) => JSON.stringify(sectorFeatures((m - 1) * MISSION + sectorOrder(m).indexOf(2) * SECTOR + 10))));
  assert.equal(layouts.size, 3, "Desert layout changes between missions");
  const skies = new Set();
  for (let m = 2; m < 8; m++) for (let k = 0; k < 6; k++) skies.add(weatherAt((m - 1) * MISSION + k * SECTOR + 10));
  assert(skies.size >= 5, "Missions bring varied weather");
  for (const m of [1, 2, 3]) assert.equal(sectorAt(gateFor(m)).theme, 1, "The boathouse is always in the river sector");
  const kinds = new Set();
  for (let a = 1; a < 40; a++) encountersFor(a).forEach((e) => kinds.add(e.type));
  assert.equal(kinds.size, 4);
}
// ---- Roadblocks: hitting a barrier hurts; threading the gap pays.
{
  const { encounter } = await import("../dist/spy-hunter/model.mjs");
  const t = quiet();
  encounter(t, "roadblock");
  const blocks = t.hazards.filter((h) => h.kind === "block");
  assert.equal(blocks.length, 3);
  for (let i = 0; i < 600; i++) {
    t.player.x = blocks[0].gapX;
    step(t, 1 / 120);
  }
  assert.equal(t.player.health, 100);
  assert(t.popups.some((p) => p.text.includes("CLEAN")) || t.score >= 300);
  const u = quiet();
  encounter(u, "roadblock");
  const b0 = u.hazards.find((h) => h.kind === "block");
  for (let i = 0; i < 600; i++) {
    u.player.x = b0.x;
    step(u, 1 / 120);
  }
  assert(u.player.health < 100, "Crashing into a barrier hurts");
}
// ---- The water route records where it starts so the launch and dock can be drawn.
{
  const { waterAt } = await import("../dist/spy-hunter/model.mjs");
  const t = quiet();
  const gz = t.gateZ;
  t.distance = gz - 2;
  t.player.x = branch(t, gz).x;
  step(t, 0.02);
  assert(t.waterFrom === gz && waterAt(t, gz + 10) && !waterAt(t, gz - 10));
}

// ---- Bumps knock cars and bikes into a skid instead of blowing them up.
for (const kind of ["sedan", "bike", "switchblade", "rider"]) {
  const t = quiet();
  t.time = 20;
  const v = spawnVehicle(t, kind, { x: t.player.x + 30, z: 40, speed: 340, lane: 0.5, age: 0.5 });
  let skidded = false;
  for (let i = 0; i < 90; i++) {
    step(t, 1 / 120, { steer: 0.4 });
    if (v.skid > 0) skidded = true;
  }
  assert(skidded, `${kind} skids when bumped`);
  assert(!v.dead || Math.abs(v.x - road(v.z).x) > road(v.z).width / 2, `${kind} only wrecks by leaving the road`);
}
// ---- Docking: the car drives up the ramp into the trailer, then rolls back out.
{
  const t = quiet();
  t.van = { x: road(200).x + 76, z: 200, speed: 260, status: "approach", age: 0 };
  t.player.x = t.van.x;
  t.player.speed = 500;
  let entered = false,
    jumps = 0,
    last = t.distance;
  for (let i = 0; i < 500; i++) {
    step(t, 1 / 120, { throttle: 1 });
    if (t.state === "servicing" && t.van && t.distance > t.van.z - 70) entered = true;
    if (Math.abs(t.distance - last) > 40) jumps++;
    last = t.distance;
  }
  assert(entered, "The car ends up inside the trailer while rearming");
  assert.equal(jumps, 0, "Docking moves smoothly, no teleports");
  assert.equal(t.state, "playing");
}

// ---- The supply truck is solid: it never drives through traffic, even while
// the player is inside it and the world keeps moving.
{
  const { VAN_REAR, VAN_FRONT, VAN_HALF } = await import("../dist/spy-hunter/model.mjs");
  const t = quiet();
  t.time = 20;
  t.van = { x: laneX(road(200), 0.5), z: 200, speed: 260, status: "approach", age: 0 };
  t.player.x = t.van.x;
  t.player.speed = 500;
  // slow traffic directly ahead of the cab in the truck's lane, and one alongside
  const ahead = spawnVehicle(t, "sedan", { x: t.van.x, z: 200 + VAN_FRONT + 120, lane: 0.5, speed: 170 });
  const later = spawnVehicle(t, "hauler", { x: t.van.x, z: 200 + VAN_FRONT + 520, lane: 0.5, speed: 150 });
  let worst = 0,
    serviced = false;
  for (let i = 0; i < 900; i++) {
    step(t, 1 / 120, { throttle: 1 });
    if (t.state === "servicing") serviced = true;
    const v = t.van;
    if (!v) break;
    const mid = v.z + (VAN_FRONT - VAN_REAR) / 2,
      half = (VAN_FRONT + VAN_REAR) / 2;
    for (const u of [ahead, later])
      if (!u.dead) {
        const ox = u.width / 2 + VAN_HALF - Math.abs(u.x - v.x),
          oz = u.length / 2 + half - Math.abs(u.z - mid);
        if (ox > 0 && oz > 0) worst = Math.max(worst, Math.min(ox, oz));
      }
  }
  assert(serviced, "The player docked");
  assert(worst < 4, `The supply truck drove into traffic (overlap ${worst.toFixed(1)})`);
}

// ---- The player can't drive through the truck when it's slowed by traffic,
// approaching from behind off-centre, alongside, or as it departs.
{
  const { VAN_REAR, VAN_FRONT, VAN_HALF } = await import("../dist/spy-hunter/model.mjs");
  for (const [label, dx, status] of [
    ["behind, off-centre", 30, "approach"],
    ["alongside", 50, "approach"],
    ["behind a departing truck", 0, "departing"],
  ]) {
    const t = quiet();
    t.time = 20;
    t.van = { x: laneX(road(300), 0.5), z: 300, speed: 140, status, age: 0 };
    spawnVehicle(t, "hauler", { x: t.van.x, z: 300 + VAN_FRONT + 90, lane: 0.5, speed: 120 });
    t.player.x = t.van.x + dx;
    let worst = 0;
    for (let i = 0; i < 480; i++) {
      step(t, 1 / 120, { throttle: 1, steer: label === "alongside" ? -0.6 : 0 });
      if (t.state !== "playing" || !t.van) break;
      const v = t.van,
        mid = v.z + (VAN_FRONT - VAN_REAR) / 2,
        ox = 20 + VAN_HALF - Math.abs(t.player.x - v.x),
        oz = 42 + (VAN_FRONT + VAN_REAR) / 2 - Math.abs(t.distance - mid);
      if (ox > 0 && oz > 0) worst = Math.max(worst, Math.min(ox, oz));
    }
    assert(worst < 4, `Player drove into the truck (${label}, overlap ${worst.toFixed(1)})`);
  }
}

// ---- The truck doesn't hang around: it leaves after its pickup window and
// can't be paced, and overtaking it makes it pull off.
{
  const { VAN_WINDOW } = await import("../dist/spy-hunter/model.mjs");
  // keep pace a few lengths behind it without boarding
  const t = quiet();
  t.time = 20;
  callVan(t);
  t.player.x = laneX(road(t.distance), -0.5);
  let left = null;
  for (let i = 0; i < 120 * 25 && t.van; i++) {
    const gap = t.van.z - t.distance,
      lx = laneX(road(t.distance), -0.5);
    step(t, 1 / 120, { throttle: gap > 260 ? 1 : gap < 200 ? -1 : 0, steer: Math.max(-1, Math.min(1, (lx - t.player.x) / 30)) });
    if (left === null && t.van?.status === "departing") left = t.time - 20;
  }
  assert(left !== null && left <= VAN_WINDOW + 6, "The truck leaves soon after its window runs out");
  assert.equal(t.van, null, "Even flat out, the player can't keep up with a departing truck");
  // overtake it in another lane
  const u = quiet();
  u.time = 20;
  callVan(u);
  u.player.x = laneX(road(u.distance), -1.5);
  let retired = false;
  for (let i = 0; i < 120 * 12 && u.van; i++) {
    const lx = laneX(road(u.distance), -1.5);
    step(u, 1 / 120, { throttle: 1, steer: Math.max(-1, Math.min(1, (lx - u.player.x) / 30)) });
    if (u.van?.status === "retiring") retired = true;
  }
  assert(retired, "Passing the truck makes it pull off");
  assert.equal(u.van, null, "A passed truck drops away instead of tagging along");
}

// ---- Boats don't leave tire marks: a hard swerve on water throws spray instead.
{
  const t = quiet();
  t.route = "water";
  t.waterFrom = 0;
  t.waterUntil = 99999;
  t.player.speed = 480;
  t.player.x = road(0, true).x;
  for (let i = 0; i < 120; i++) step(t, 1 / 120, { throttle: 1, steer: i < 60 ? 1 : -1 });
  assert.equal(t.skids.length, 0, "No skid marks on the water");
  assert(t.particles.some((q) => q.kind === "foam"), "Swerving throws spray");
}

// ---- The helicopter and the supply truck arrive from above the screen.
{
  const t = quiet();
  t.time = 20;
  callVan(t);
  assert(t.van.z - 82 - t.distance > 594, "The truck spawns above the top edge");
  let seen = false;
  for (let i = 0; i < 120 * 6 && t.van; i++) {
    step(t, 1 / 120);
    if (t.van && t.van.z - t.distance < 594) seen = true;
  }
  assert(seen, "The truck drives into view");
  const u = quiet();
  u.heliIn = 0.001;
  step(u, 1 / 120);
  const h = u.helicopter;
  assert(h && h.z - u.distance > 594 + 60, "The helicopter spawns above the top edge");
  let last = h.z - u.distance,
    jump = 0;
  for (let i = 0; i < 120 * 3; i++) {
    step(u, 1 / 120);
    const d = u.helicopter.z - u.distance;
    jump = Math.max(jump, Math.abs(d - last));
    last = d;
  }
  assert(last < 594 - 100 && jump < 20, "It flies smoothly down into its hover");
}

// ---- Every body has a hitbox that turns with it: spinning and skidding
// vehicles can't pass through the player, and the player's wreck is solid.
{
  const { extents, playerExt } = await import("../dist/spy-hunter/model.mjs");
  const overlap = (t, v) => {
    const [vx, vz] = extents(v.width, v.length, v.a || 0),
      [px, pz] = playerExt(t.player),
      ox = vx + px - Math.abs(v.x - t.player.x),
      oz = vz + pz - Math.abs(v.z - t.distance);
    return ox > 0 && oz > 0 ? Math.min(ox, oz) : 0;
  };
  for (const [label, setup] of [
    ["oil-spun bike", (t, v) => Object.assign(v, { spinning: true, spinAge: 0, vx: -160, lastPlayer: true })],
    ["skidding bike", (t, v) => Object.assign(v, { skid: 1.4, skidSpin: -6, vx: -260, rammed: 1.4 })],
    ["oil-spun sedan", (t, v) => Object.assign(v, { spinning: true, spinAge: 0, vx: -140, lastPlayer: true })],
  ]) {
    const t = quiet();
    t.time = 20;
    const kind = label.includes("bike") ? "bike" : "sedan";
    const v = spawnVehicle(t, kind, { x: t.player.x + 60, z: 30, speed: t.player.speed, lane: 0.5 });
    setup(t, v);
    let worst = 0;
    for (let i = 0; i < 100 && !v.dead; i++) {
      step(t, 1 / 120, { steer: 0.3 });
      worst = Math.max(worst, overlap(t, v));
    }
    assert(worst < 4, `${label} passed through the player (overlap ${worst.toFixed(1)})`);
  }
  // traffic bounces off the burning wreck instead of driving through it
  const t = quiet();
  t.time = 20;
  t.player.invulnerable = 0;
  t.grace = 0;
  t.lives = 3;
  const car = spawnVehicle(t, "sedan", { x: t.player.x, z: -160, speed: 420, lane: 0.5 });
  damage(t, 1e6);
  let worst = 0;
  for (let i = 0; i < 200 && t.state === "crashing"; i++) {
    step(t, 1 / 120);
    if (t.crashTime > 0.15 && !car.dead) worst = Math.max(worst, overlap(t, car));
  }
  assert(worst < 4, `Traffic drove through the wreck (overlap ${worst.toFixed(1)})`);
}

// ---- The armored car pulls alongside, winds up and slams the player toward
// the edge; a passive driver ends up off the road.
{
  const t = quiet();
  t.time = 20;
  t.player.x = laneX(road(0), 0.5);
  const bully = spawnVehicle(t, "bully", { lane: -0.5, z: -150, speed: 380 });
  const phases = new Set();
  let shoved = false,
    offRoad = false;
  for (let i = 0; i < 120 * 10; i++) {
    step(t, 1 / 120);
    if (bully.ram) phases.add(bully.ram.phase);
    if (t.player.shove > 0) shoved = true;
    const r = road(t.distance);
    if (Math.abs(t.player.x - r.x) > r.width / 2 - 13) offRoad = true;
    if (offRoad) break;
  }
  assert(["stalk", "windup", "slam"].every((ph) => phases.has(ph)), "Armored car stalks, winds up and slams");
  assert(shoved, "The slam shoves the interceptor sideways");
  assert(offRoad, "A passive driver gets bumped off the road");
  assert(!bully.dead, "Being shoved doesn't hurt the armored car");
}
for (const difficulty of ["practice", "normal", "hard"]) {
  g = createGame({ seed: 1983, difficulty });
  for (let i = 0; i < 120 * 70; i++) {
    const p = g.player,
      r = road(g.distance);
    const lanes = [-1.5, -0.5, 0.5, 1.5].map((l) => r.x + (l * r.width) / 4);
    const choose = lanes
      .map((tx) => ({
        x: tx,
        cost:
          Math.abs(tx - p.x) * 0.2 +
          g.vehicles
            .filter((v) => !v.dead && Math.abs(v.z - g.distance) < 280)
            .reduce((n, v) => n + Math.max(0, 90 - Math.abs(v.x - tx)) * 3, 0),
      }))
      .sort((a, b) => a.cost - b.cost)[0];
    const target = g.vehicles.find(
      (v) =>
        v.enemy &&
        v.z > g.distance &&
        v.z - g.distance < 650 &&
        Math.abs(v.x - p.x) < 40,
    );
    const friendly = g.vehicles.some(
      (v) =>
        !v.enemy &&
        v.z > g.distance &&
        v.z - g.distance < 600 &&
        Math.abs(v.x - p.x) < 45,
    );
    step(g, 1 / 120, {
      steer: Math.max(-1, Math.min(1, (choose.x - p.x) / 45)),
      fire: !!target && !friendly,
      missile: !!g.helicopter && i % 120 === 0,
    });
    assert(Number.isFinite(g.distance) && Number.isFinite(p.x));
    assert(g.vehicles.length <= 10);
    assert(g.particles.length < 2000);
    assert.notEqual(
      g.state,
      "over",
      "First 90 seconds must allow free replacements",
    );
  }
  assert(g.distance > 10000);
  assert(g.score > 500);
  console.log(
    `${difficulty}: ${(g.distance / 1000).toFixed(1)} km, ${g.score} points, ${g.kills} hostiles`,
  );
}
console.log(
  "PASS: solid traffic and semi trucks, tire blowouts and spin-outs, falling helicopters, mission variety (order, layouts, weather, encounters), roadblocks, water launch; six themed sectors with bridges, works, median, tunnel and ice; rails, median and grip; sector banners; armored command rig with missiles, bonus and escape; mine layers and mines; riders; gun upgrades; combos; responsive driving, firearms, bulletproof cars, civilian penalties, oil/smoke/missiles, enemy fire, bomb craters, rear-only truck boarding and rearm, boat route/return, free cars, reserves, pause and seeded survival.",
);

// ---- Every vehicle, hazard and set piece renders without throwing.
{
  const { render } = await import("../dist/spy-hunter/art.mjs");
  const ctx = new Proxy(
    { createLinearGradient: () => ({ addColorStop() {} }), createRadialGradient: () => ({ addColorStop() {} }) },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  const t = quiet();
  for (const kind of ["sedan", "wagon", "bike", "hauler", "switchblade", "enforcer", "bully", "rider", "layer"])
    spawnVehicle(t, kind, { z: 200 + Math.random() * 400 });
  const { encounter } = await import("../dist/spy-hunter/model.mjs");
  encounter(t, "roadblock");
  encounter(t, "airstrike");
  t.hazards.push({ kind: "mine", x: 600, z: 300, age: 0, life: 5, id: 1 });
  t.player.blowout = 1;
  t.player.blowSide = 1;
  render(ctx, t, 0);
  t.route = "water";
  t.waterFrom = 0;
  t.waterUntil = 3000;
  spawnVehicle(t, "torpedo", { z: 300 });
  render(ctx, t, 0);
  t.route = "road";
  t.distance = 5 * SECTOR + BOSS_AT + 10;
  t.sector = 5;
  spawnBoss(t);
  t.state = "crashing";
  t.crashTime = 1;
  render(ctx, t, 0);
  console.log("PASS: every vehicle, hazard, boat, boss and crash renders.");
}
