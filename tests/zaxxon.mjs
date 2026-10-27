import assert from "node:assert/strict";
import {
  createGame,
  step,
  fire,
  openingClear,
  populate,
  crash,
  award,
} from "../dist/zaxxon/model.mjs";
function ticks(g, seconds, input = {}) {
  for (let i = 0; i < Math.ceil(seconds * 120); i++)
    step(g, 1 / 120, typeof input === "function" ? input(g) : input);
}
function quiet() {
  const g = createGame();
  g.objects = [];
  g.player.invulnerable = 0;
  return g;
}
let g = quiet();
ticks(g, 0.5, { x: 1, altitude: 1 });
assert(g.player.x > 220 && g.player.h > 100);
ticks(g, 2, { x: 1, altitude: 1 });
assert.equal(g.player.x, 308);
assert.equal(g.player.h, 140);
g = quiet();
assert(fire(g));
assert(!fire(g));
ticks(g, 0.15);
assert(fire(g));
// Bullets and collision both obey height, rather than screen overlap.
for (const h of [20, 70]) {
  g = createGame();
  g.player.x = 90;
  g.player.h = h;
  g.player.invulnerable = 100;
  g.distance = 100;
  const tank = g.objects.find((o) => o.kind === "fuel");
  g.fuel = 40;
  ticks(g, 0.6, { fire: true });
  assert.equal(tank.alive, h === 70);
  assert.equal(g.score, h === 20 ? 300 : 0);
  if (h === 20) assert(g.fuel > 70);
}
const wall = {
  kind: "wall",
  x: 160,
  z: 50,
  w: 320,
  d: 16,
  h: 0,
  height: 145,
  left: 75,
  right: 235,
  low: 12,
  high: 100,
  alive: true,
};
assert(openingClear(wall, 160, 55));
assert(!openingClear(wall, 80, 55));
assert(!openingClear(wall, 160, 100));
for (const [x, h, safe] of [
  [160, 55, true],
  [30, 55, false],
  [160, 120, false],
  [160, 10, false],
]) {
  g = quiet();
  g.player.x = x;
  g.player.h = h;
  g.objects = [{ ...wall }];
  ticks(g, 0.5);
  assert.equal(g.state, safe ? "playing" : "dying");
}
// A wall stops a laser before it can hit a tank behind it.
g = quiet();
g.player.x = 30;
g.player.h = 20;
g.objects = [
  { ...wall, z: 90 },
  {
    kind: "fuel",
    x: 30,
    z: 130,
    w: 17,
    d: 18,
    h: 0,
    height: 28,
    points: 300,
    alive: true,
  },
];
fire(g);
ticks(g, 0.16);
assert(g.objects[1].alive);
assert.equal(g.score, 0);
g = quiet();
g.player.h = 0;
step(g, 0.01);
assert.equal(g.state, "dying");
assert.equal(g.lives, 2);
assert(!crash(g));
ticks(g, 2);
assert.equal(g.state, "playing");
assert(g.fuel > 99);
assert(g.player.invulnerable > 0);
g = quiet();
g.fuel = 0.001;
step(g, 0.02);
assert.equal(g.state, "dying");
assert.equal(g.notice, "OUT OF FUEL");
g.lives = 0;
ticks(g, 2);
assert.equal(g.state, "over");
g = quiet();
g.state = "paused";
const frozen = JSON.stringify(g);
ticks(g, 1, { fire: true, x: 1 });
assert.equal(JSON.stringify(g), frozen);
g = quiet();
g.player.h = 130;
ticks(g, 6.1);
assert(
  g.hostile.some((s) => s.homing),
  "High flying should attract a homing missile",
);
g = quiet();
g.hostile = [
  { x: 160, z: 110, h: 55, vx: 0, vh: 0, speed: 0, life: 5, homing: true },
];
fire(g);
ticks(g, 0.15);
assert.equal(g.score, 150);
assert.equal(g.hostile.length, 0);
// Boss needs exactly six actual projectile hits at its missile's height.
g = createGame();
g.stage = 3;
g.distance = 280;
populate(g);
g.player.h = 60;
g.player.invulnerable = 100;
let hits = 0;
for (let i = 0; i < 120 * 12 && g.state === "playing"; i++) {
  g.player.x = g.boss.x;
  const before = g.boss.hp;
  step(g, 1 / 120, { fire: true });
  hits += before - g.boss.hp;
}
assert.equal(hits, 6);
assert.equal(g.state, "cleared");
assert.equal(g.score, 1000);
ticks(g, 3.2);
assert.equal(g.round, 2);
assert.equal(g.stage, 0);
g = createGame();
g.stage = 3;
populate(g);
g.player.invulnerable = 100;
g.player.h = 120;
ticks(g, 10.2, { fire: true });
assert(g.boss.launched);
assert.equal(g.boss.hp, 6, "Wrong altitude damaged boss");
g = quiet();
award(g, 10000);
assert.equal(g.lives, 4);
award(g, 20000);
assert.equal(g.lives, 5);
// Fly the three sectors using their actual clearance geometry, keeping hostile fire off only for route validation.
for (const difficulty of ["practice", "normal", "hard"]) {
  g = createGame({ difficulty });
  let n = 0;
  for (; n < 120 * 130 && g.stage < 3; n++) {
    g.player.invulnerable = 1;
    let x = 160,
      h = 70;
    const wall = g.objects
      .filter((o) => o.kind === "wall" && o.z > g.distance - 35)
      .sort((a, b) => a.z - b.z)[0];
    if (wall && wall.z - g.distance < 300) {
      x = (wall.left + wall.right) / 2;
      h = (wall.low + wall.high) / 2;
    }
    const fuel = g.objects.find(
      (o) =>
        o.kind === "fuel" &&
        o.alive &&
        o.z > g.distance + 120 &&
        o.z < g.distance + 500,
    );
    if (fuel && (!wall || wall.z - g.distance > 500)) {
      x = fuel.x;
      h = 20;
    }
    step(g, 1 / 120, {
      x: Math.max(-1, Math.min(1, (x - g.player.x) / 10)),
      altitude: Math.max(-1, Math.min(1, (h - g.player.h) / 10)),
      fire: true,
    });
  }
  assert.equal(g.stage, 3, "Route never reached the boss");
  assert(g.fuel > 0, "Route ran out of fuel");
  console.log(
    `${difficulty}: three sectors traversed, fuel ${Math.round(g.fuel)}%`,
  );
}
console.log(
  "PASS: altitude controls, height-based shots, fuel, walls and occlusion, death/respawn, pause, homing missiles, six-hit boss, stage progression and extra ships",
);
