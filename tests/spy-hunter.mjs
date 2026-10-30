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
  g.player.health <= 42,
  "Extended blades must reach the player alongside the hostile car",
);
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
tick(g, 180);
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
assert.equal(g.waterUntil, gate + 4400);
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
  "PASS: responsive driving, firearms, bulletproof cars, civilian penalties, oil/smoke/missiles, enemy fire, bomb craters, rear-only truck boarding and rearm, boat route/return, free cars, reserves, pause and seeded survival.",
);
