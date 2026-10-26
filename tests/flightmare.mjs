import assert from "node:assert/strict";
import {
  createGame,
  step,
  engage,
  selectTarget,
  leaveCombat,
  fire,
  firingSolution,
  settings,
  distance,
  WAVES,
  crash,
} from "../dist/flightmare/model.mjs";
const tick = (g, input = {}, s = 1 / 120) => {
  for (let t = 0; t < s - 1e-8; t += 1 / 120) step(g, input, 1 / 120);
};
const combat = () => {
  const g = createGame();
  g.phase = "combat";
  g.player = {
    ...g.player,
    x: 300,
    z: 400,
    h: 110,
    heading: 1,
    vx: 155,
    vz: 0,
    vh: -110,
  };
  g.enemies = [
    {
      id: "test",
      kind: "truck",
      x: 530,
      z: 400,
      h: 0,
      target: "factory-0",
      speed: 0,
      alive: true,
    },
    {
      id: "other",
      kind: "bike",
      x: 1700,
      z: 1300,
      h: 0,
      target: "factory-1",
      speed: 0,
      alive: true,
    },
  ];
  g.selected = "test";
  return g;
};
{
  const g = createGame();
  assert.equal(g.wave, 1);
  assert.equal(WAVES.length, 24);
  assert.equal(g.enemies.filter((e) => e.kind === "bike").length, 3);
  assert.equal(g.planes, 3);
  assert.equal(g.factories.filter((f) => f.kind === "factory").length, 2);
  assert.equal(g.player.ammo, 20);
  const p = { ...g.player };
  tick(g, { x: 1, z: 1 }, 1);
  assert.ok(g.player.x > p.x && g.player.z > p.z);
  tick(g, { stop: true });
  const x = g.player.x;
  tick(g, {}, 1);
  assert.equal(g.player.x, x);
}
{
  const g = createGame();
  selectTarget(g, g.enemies[0].id);
  tick(g, {}, 6);
  assert.ok(g.player.x < 1700);
  assert.equal(engage(g), false, "distant contacts cannot engage");
  g.player.x = g.enemies[0].x + 280;
  g.player.z = g.enemies[0].z;
  assert.equal(engage(g), true);
  assert.equal(g.phase, "combat");
  assert.equal(g.player.heading, -1);
  leaveCombat(g);
  assert.equal(g.phase, "map");
}
{
  const g = combat();
  const solution = firingSolution(g, g.enemies[0]);
  assert(solution.ahead && solution.depth && solution.altitude);
  fire(g);
  assert.equal(g.player.ammo, 19);
  tick(g, { alt: -1 }, 0.42);
  assert.equal(
    g.enemies[0].alive,
    false,
    "real dive-fired bullet must strike tires",
  );
  assert.equal(g.score, 250);
}
for (const offset of [
  { h: 50, z: 0 },
  { h: 0, z: 60 },
]) {
  const g = combat();
  g.player.h += offset.h;
  g.player.z += offset.z;
  fire(g);
  tick(g, { alt: -1 }, 0.4);
  assert.equal(
    g.enemies[0].alive,
    true,
    "shots must align in BOTH projections",
  );
}
{
  const g = combat();
  g.player.ammo = 1;
  fire(g);
  fire(g);
  assert.equal(g.player.ammo, 0);
  assert.equal(g.bullets.length, 1);
  tick(g, {}, 0.25);
  fire(g);
  assert.equal(
    g.bullets.filter((b) => !b.enemy).length,
    1,
    "empty guns cannot fire",
  );
}
{
  const g = combat();
  g.player.x = g.blimp.x - 45;
  g.player.z = g.blimp.z;
  g.player.h = g.blimp.h - 63;
  g.player.ammo = 2;
  tick(g, { dock: true });
  assert.equal(g.phase, "docked");
  tick(g, {}, 2.7);
  assert.equal(g.player.ammo, settings(g).ammo);
  assert.equal(g.phase, "combat");
  assert.ok(g.player.x > g.blimp.x);
  assert.equal(g.blimp.kind, "blimp");
}
{
  const g = combat();
  g.player.h = 14;
  tick(g, { alt: -1 }, 0.2);
  assert.equal(g.phase, "crashing");
  tick(g, {}, 3.7);
  assert.equal(g.phase, "map");
  assert.equal(g.planes, 2);
  assert.equal(g.player.ammo, 20);
}
{
  const g = combat();
  g.bullets = [
    { x: 300, z: 400, h: 110, vx: 0, vz: 0, vh: 0, enemy: true, life: 1 },
  ];
  tick(g);
  assert.equal(g.phase, "crashing");
  assert(g.deadReason.includes("shot"));
}
{
  const g = createGame();
  const f = g.factories[1],
    e = g.enemies[0];
  e.x = f.x;
  e.z = f.z;
  e.target = f.id;
  tick(g);
  assert.equal(f.alive, false);
  assert.equal(e.alive, false);
  assert.notEqual(g.phase, "over");
  const a = g.factories[0],
    next = g.enemies[1];
  next.x = a.x;
  next.z = a.z;
  next.target = a.id;
  tick(g);
  assert.equal(g.phase, "over");
  assert(g.deadReason.includes("airfield"));
}
{
  const g = createGame();
  g.enemies.forEach((e) => (e.alive = false));
  tick(g);
  assert.equal(g.phase, "wave");
  assert.equal(g.planes, 5, "each surviving factory makes a reserve aircraft");
  assert.equal(g.factories.length, 4);
  tick(g, {}, 4.1);
  assert.equal(g.wave, 2);
  assert(g.enemies.some((e) => e.kind === "plane"));
  g.enemies.forEach((e) => (e.alive = false));
  tick(g);
  tick(g, {}, 4.1);
  assert.equal(g.wave, 3);
  assert(g.enemies.some((e) => e.kind === "truck"));
  g.enemies.forEach((e) => (e.alive = false));
  tick(g);
  tick(g, {}, 4.1);
  assert.equal(g.wave, 4);
  assert(g.enemies.some((e) => e.kind === "rocket"));
}
{
  const g = createGame();
  for (let i = 1; i <= 24; i++) {
    assert.equal(g.wave, i);
    g.enemies.forEach((e) => (e.alive = false));
    tick(g);
    assert.equal(g.phase, "wave");
    tick(g, {}, 4.1);
  }
  assert.equal(g.phase, "won");
  assert.equal(g.wave, 24);
}
{
  const g = createGame();
  g.planes = 1;
  crash(g, "Test");
  tick(g, {}, 3.6);
  assert.equal(g.phase, "over");
  assert.equal(g.planes, 0);
}
// The heat-seeking rocket warns, tracks in 3D, burns out, and can down a plane.
{
  const g = combat();
  const rocket = {
    id: "rocket",
    kind: "rocket",
    x: 300,
    z: 1400,
    h: 400,
    alive: true,
    age: 0,
  };
  g.enemies.push(rocket);
  tick(g, {}, 1 / 120);
  assert(g.events.includes("alarm"));
  const before = rocket.z;
  tick(g, {}, 1);
  assert(rocket.z < before);
  tick(g, {}, 10.2);
  assert.equal(rocket.alive, false);
  assert.equal(g.phase, "combat");
}
{
  const g = combat();
  g.enemies.push({
    id: "rocket",
    kind: "rocket",
    x: 315,
    z: 400,
    h: 110,
    alive: true,
    age: 0,
  });
  tick(g);
  assert.equal(g.phase, "crashing");
  assert(g.deadReason.includes("rocket"));
}
// Fly and shoot actual moving convoys through the entire first wave. No injected hits.
for (const difficulty of ["easy", "normal", "hard"]) {
  const g = createGame(difficulty, 47);
  let dive = true;
  for (let i = 0; i < 120 * 260 && !["wave", "over"].includes(g.phase); i++) {
    const target = g.enemies.find(
      (e) => e.alive && (e.kind === "bike" || e.kind === "truck"),
    );
    if (g.phase === "map" && target) {
      if (g.selected !== target.id) selectTarget(g, target.id);
      if (distance(g.player, target) < 335) engage(g);
    }
    let input = {};
    if (g.phase === "combat" && target) {
      const p = g.player,
        dx = target.x - p.x,
        dz = target.z - p.z;
      if (g.selected !== target.id) {
        leaveCombat(g);
        selectTarget(g, target.id);
      } else {
        const sol = firingSolution(g, target);
        const heading =
          Math.sign(dx) !== p.heading && Math.abs(dx) > 340
            ? Math.sign(dx)
            : p.heading;
        input = {
          x: heading,
          z: Math.abs(dz) > 5 ? Math.sign(dz) : 0,
          alt: p.h > 30 ? -1 : 0,
          fire: !!(sol?.ahead && sol.depth && sol.altitude),
          slow: Math.abs(dx) < 160,
        };
      }
    }
    step(g, input, 1 / 120);
  }
  assert.equal(
    g.phase,
    "wave",
    `${difficulty} pilot should clear first wave: ${g.phase}, ${g.kills} kills, ${g.player.ammo} ammo, h=${g.player.h}`,
  );
  assert.equal(g.kills, 3);
  assert.ok(g.factories[0].alive);
  console.log(
    `${difficulty}: first wave cleared in ${g.time.toFixed(1)}s, ammo ${g.player.ammo}, aircraft ${g.planes}`,
  );
}
console.log(
  "Flightmare rules passed: 3D shots, tires, docking, factory attacks, reserves, crashes, 24-wave campaign",
);
