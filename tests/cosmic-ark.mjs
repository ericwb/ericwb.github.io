import assert from "node:assert/strict";
import {
  createGame,
  step,
  planet,
  GROUND,
  rescueRules,
  speciesForPlanet,
  planetForLevel,
  ARK_SCALE,
  arkPose,
  DEFENSE_CENTER_Y,
  PLANET_ARK_Y,
  SHUTTLE_DOCK_Y,
  SURFACE_LASER_MIN_Y,
  SURFACE_LASER_MAX_Y,
} from "../dist/cosmic-ark/model.mjs";
const idle = { x: 0, y: 0, beam: false },
  dt = 1 / 120;
function tick(g, input = idle, seconds = dt) {
  for (let t = 0; t < seconds - 1e-8; t += dt) step(g, input, dt);
}
function rescue(difficulty = "normal") {
  const g = createGame(difficulty);
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 500;
  g.shuttle.inv = 10;
  return g;
}
function capture(g, id) {
  const c = g.creatures.find((c) => c.id === id);
  for (let t = 0; t < 4 && c.state !== "cargo"; t += dt)
    step(
      g,
      {
        x: Math.abs(c.x - g.shuttle.x) > 3 ? Math.sign(c.x - g.shuttle.x) : 0,
        beam: true,
      },
      dt,
    );
  assert.equal(
    c.state,
    "cargo",
    "holding a tracked beam must capture reliably",
  );
}
function fireAtIncoming(g) {
  const m = g.meteors[0];
  assert(m);
  step(g, { x: Math.sign(m.x - 600) }, dt);
  for (let t = 0; t < 1 && g.phase === "planetDefense"; t += dt)
    step(g, idle, dt);
}
{
  const g = createGame();
  tick(g, { x: 1 }, 0.2);
  assert.equal(g.fuel, 39);
  tick(g, { x: 1 }, 0.2);
  assert.equal(g.fuel, 39);
  tick(g);
  tick(g, { y: -1 });
  assert.equal(g.fuel, 38);
  assert(g.shots.some((s) => s.vy < 0));
}
for (const special of [false, true]) {
  const g = createGame();
  g.meteors = [
    { x: 800, y: DEFENSE_CENTER_Y, vx: -100, vy: 0, age: 0, special },
  ];
  tick(g, { x: 1 }, 0.2);
  assert.equal(g.meteors.length, 0);
  assert.equal(g.score, special ? 30 : 10);
  assert.equal(g.fuel, 40);
}
{
  const g = createGame();
  g.meteors = [{ x: 680, y: DEFENSE_CENTER_Y, vx: -100, vy: 0, age: 0 }];
  tick(g);
  assert.equal(g.fuel, 0);
  assert.equal(g.phase, "over");
  assert(g.arkDestroyed);
  assert(g.events.includes("over"));
  assert(g.particles.some((p) => p.shard));
  tick(g, { beam: true }, 2);
  assert.equal(g.fuel, 0);
  assert.equal(g.phase, "over");
}
{
  const g = createGame();
  g.phaseTime = 13;
  tick(g);
  assert.equal(g.phase, "rescue");
  assert.equal(g.creatures.length, 2);
  assert(g.shuttle.docked);
  tick(g, { y: 1 });
  assert(!g.shuttle.docked);
}
// Meteor defense is centered in the playable area beneath the 84-pixel HUD.
{
  const g = createGame();
  const pose = arkPose(g);
  assert.equal(pose.x, 600);
  assert.equal(pose.y - 84, 760 - pose.y);
  g.spawn = 0;
  tick(g);
  for (const m of g.meteors) if (m.vx) assert.equal(m.y, pose.y);
  step(g, { x: 1 }, dt);
  assert.equal(g.shots[0].y, pose.y);
}
// A responsive lock, followed by holding Space, lifts and delivers both natives.
{
  const g = rescue();
  g.fuel = 15;
  capture(g, 0);
  assert.equal(g.fuel, 25);
  g.creatures[1].x = g.shuttle.x;
  capture(g, 1);
  assert.equal(g.shuttle.cargo.length, 2);
  g.shuttle.x = 600;
  g.shuttle.y = SHUTTLE_DOCK_Y;
  tick(g, { y: -1 });
  assert.equal(g.phase, "warp");
  assert.equal(g.score, 1000);
  assert.equal(g.rescued, 2);
  assert.equal(g.fuel, 40);
  tick(g, idle, 3.1);
  assert.equal(g.level, 2);
  assert.equal(g.phase, "defense");
}
// Both axes stay locked while beaming, including after the alien is aboard.
{
  const g = rescue(),
    c = g.creatures[0];
  c.vx = 0;
  c.decision = 999;
  tick(g, { beam: true }, 0.22);
  assert.equal(c.state, "lifting");
  const startX = g.shuttle.x,
    startY = g.shuttle.y;
  tick(g, { x: 1, y: -1, beam: true }, 0.55);
  assert.equal(g.shuttle.x, startX);
  assert.equal(g.shuttle.y, startY);
  assert.equal(c.state, "lifting");
  assert(Math.abs(c.x - g.shuttle.x) < rescueRules(g).width);
  tick(g, { beam: true }, 0.45);
  assert.equal(c.state, "cargo");
  tick(g, { x: 1, y: -1, beam: true }, 0.1);
  assert.equal(g.shuttle.x, startX);
  assert.equal(g.shuttle.y, startY);
  tick(g, { x: 1, y: -1 }, 0.1);
  assert(g.shuttle.x > startX);
  assert(g.shuttle.y < startY);
}
// An empty beam also holds position; release enables movement on the very next step.
{
  const g = rescue();
  g.shuttle.x = 600;
  g.shuttle.y = 350;
  tick(g, { x: 1, y: 1, beam: true }, 0.2);
  assert.equal(g.shuttle.x, 600);
  assert.equal(g.shuttle.y, 350);
  assert.equal(g.shuttle.cargo.length, 0);
  step(g, { x: 1, y: 1 }, dt);
  assert(g.shuttle.x > 600 && g.shuttle.y > 350);
}
// Releasing Space still aborts the pickup and drops the alien naturally.
{
  const g = rescue(),
    c = g.creatures[0];
  g.shuttle.y = 450;
  c.vx = 0;
  c.decision = 999;
  tick(g, { beam: true }, 0.3);
  assert.equal(c.state, "lifting");
  const y = c.y;
  tick(g, idle, 0.1);
  assert.equal(c.state, "falling");
  assert(c.y > y);
  assert.equal(g.shuttle.cargo.length, 0);
}
for (const setup of [
  { x: 365, y: 500 },
  { x: 330, y: 350 },
]) {
  const g = rescue();
  g.shuttle.y = setup.y;
  g.creatures[0].x = setup.x;
  tick(g, { beam: true }, 0.05);
  assert.equal(g.creatures[0].lock, 0);
}
// Emitter motion is synchronized. A visible warning precedes a screen-wide instantaneous hit.
function charge(g) {
  g.laserClock = rescueRules(g).fireInterval - rescueRules(g).flashTime - 0.02;
  g.turretMotion =
    ((500 - SURFACE_LASER_MIN_Y) /
      (SURFACE_LASER_MAX_Y - SURFACE_LASER_MIN_Y)) *
    2.5;
  for (let t = 0; t < 0.1 && !g.laserCharging; t += dt) step(g, idle, dt);
  assert(g.laserCharging);
  assert.equal(g.lasers.length, 0);
  assert.equal(g.turretY, g.turretYRight);
}
for (const x of [120, 600, 1080]) {
  const g = rescue();
  g.shuttle.inv = 0;
  charge(g);
  g.shuttle.x = x;
  g.shuttle.y = g.laserAimY;
  const row = g.laserAimY;
  tick(g, idle, 0.15);
  assert.equal(g.fuel, 40, "flash itself does not damage");
  assert.equal(g.turretY, row, "warning identifies the actual zap row");
  for (let t = 0; t < 0.8 && g.fuel === 40; t += dt) step(g, idle, dt);
  assert.equal(g.fuel, 30, `instant line must hit at x=${x}`);
  assert(g.shuttle.docked);
  assert(g.lasers.length > 0);
  assert.equal(g.lasers[0].y, row);
  tick(g, idle, 0.2);
  assert.equal(g.lasers.length, 0);
}
{
  const g = rescue();
  g.shuttle.inv = 0;
  charge(g);
  g.shuttle.y = g.laserAimY;
  tick(g, { y: -1 }, 0.7);
  assert.equal(g.fuel, 40, "moving after the flash avoids the zap");
  assert(!g.shuttle.docked);
}
{
  const g = rescue();
  g.shuttle.inv = 10;
  capture(g, 0);
  g.shuttle.inv = 0;
  charge(g);
  g.shuttle.y = g.laserAimY;
  for (let t = 0; t < 0.8 && !g.shuttle.docked; t += dt) step(g, idle, dt);
  assert(g.shuttle.docked);
  assert.equal(g.shuttle.cargo.length, 0);
  assert.equal(g.creatures[0].state, "ground");
}
{
  const g = createGame();
  planet(g);
  let min = 999,
    max = 0;
  for (let i = 0; i < 1200; i++) {
    step(g, idle, dt);
    assert.equal(g.turretY, g.turretYRight);
    min = Math.min(min, g.turretY);
    max = Math.max(max, g.turretY);
  }
  assert(min < SURFACE_LASER_MIN_Y + 15 && max > SURFACE_LASER_MAX_Y - 15);
}
// Warning immediately creates the visible incoming asteroid over the same planet.
{
  const g = rescue();
  g.shuttle.x = 700;
  g.shuttle.y = 450;
  g.phaseTime = g.rescueWindow + 0.01;
  tick(g);
  assert(g.events.includes("alarm"));
  assert(g.warning);
  assert.equal(g.phase, "rescue");
  assert.equal(g.meteors.length, 1);
  const m = g.meteors[0],
    natives = g.creatures;
  assert.equal(m.y, PLANET_ARK_Y);
  assert(m.x < 40 || m.x > 1160);
  for (let i = 0; i < 360 && g.phase === "rescue"; i++)
    step(
      g,
      {
        x: Math.abs(g.shuttle.x - 600) > 3 ? Math.sign(600 - g.shuttle.x) : 0,
        y: -1,
      },
      dt,
    );
  assert.equal(g.phase, "planetDefense");
  assert.equal(arkPose(g).y, PLANET_ARK_Y);
  assert.equal(g.meteors[0], m, "docking preserves the approaching asteroid");
  assert.equal(g.creatures, natives, "planet natives are not recreated");
  assert.equal(g.fuel, 40);
  fireAtIncoming(g);
  assert.equal(g.phase, "rescue");
  assert(!g.warning);
  assert.equal(g.score, 10);
  assert.equal(g.level, 1);
  assert.equal(g.creatures, natives);
  assert(g.shuttle.docked);
  tick(g, { y: 1 });
  assert(!g.shuttle.docked);
}
// One planetary meteor impact destroys the Ark even while the shuttle is away.
{
  const g = rescue();
  g.shuttle.x = 600;
  g.creatures.forEach((c) => {
    c.vx = 0;
    c.decision = 999;
  });
  g.phaseTime = g.rescueWindow + 0.01;
  let alarms = 0;
  for (let i = 0; i < 480; i++) {
    step(g, idle, dt);
    alarms += g.events.filter((e) => e === "alarm").length;
  }
  assert(alarms >= 2);
  assert.equal(g.fuel, 0);
  assert.equal(g.phase, "over");
  assert(g.arkDestroyed);
  assert.equal(g.endPhase, "rescue");
  assert.equal(g.shots.length, 0);
}
// The same single-hit rule applies when already docked and defending over the planet.
{
  const g = rescue();
  g.shuttle.docked = true;
  g.phaseTime = g.rescueWindow + 0.01;
  tick(g);
  assert.equal(g.phase, "planetDefense");
  g.meteors[0].x = 700;
  tick(g);
  assert.equal(g.phase, "over");
  assert(g.arkDestroyed);
  assert.equal(g.endPhase, "planetDefense");
}
// A partially delivered passenger remains saved after defending at the planet.
{
  const g = rescue();
  capture(g, 0);
  g.phaseTime = g.rescueWindow + 0.01;
  g.shuttle.x = 600;
  g.shuttle.y = SHUTTLE_DOCK_Y;
  tick(g, { y: -1 });
  assert.equal(g.phase, "planetDefense");
  assert.equal(g.rescued, 1);
  fireAtIncoming(g);
  assert.equal(g.phase, "rescue");
  assert.equal(g.creatures[0].state, "saved");
  assert.notEqual(g.creatures[1].state, "saved");
}
// A full late shuttle finishes the single visible threat, then advances normally.
{
  const g = rescue();
  g.creatures.forEach((c) => (c.state = "cargo"));
  g.shuttle.cargo = [0, 1];
  g.shuttle.x = 600;
  g.shuttle.y = SHUTTLE_DOCK_Y;
  g.phaseTime = g.rescueWindow + 0.01;
  g.fuel = 20;
  tick(g, { y: -1 });
  assert.equal(g.phase, "planetDefense");
  assert(g.pendingDeparture);
  assert.equal(g.fuel, 20);
  assert.equal(g.score, 1000);
  fireAtIncoming(g);
  assert.equal(g.phase, "warp");
  assert.equal(g.pendingDeparture, false);
  assert.equal(g.score, 1010);
}
{
  const species = Array.from({ length: 16 }, (_, i) => speciesForPlanet(i + 1));
  assert.equal(new Set(species.slice(0, 8).map((s) => s.kind)).size, 8);
  assert.equal(new Set(species.map((s) => JSON.stringify(s))).size, 16);
  const g = createGame();
  g.fuel = 1;
  tick(g, { x: 1 });
  assert.equal(g.phase, "over");
  tick(g, idle, 2);
  assert.equal(g.fuel, 0);
}
// World and anatomy diversity are stable for each level and do not change Ark size.
{
  const g = createGame();
  const space = arkPose(g);
  planet(g);
  assert.equal(arkPose(g).scale, space.scale);
  assert.equal(arkPose(g).scale, ARK_SCALE);
  const worlds = Array.from({ length: 16 }, (_, i) => planetForLevel(i + 1));
  const counts = new Set(worlds.map((w) => w.moons.length));
  for (const count of [0, 1, 2, 3]) assert(counts.has(count));
  assert(new Set(worlds.slice(0, 8).map((w) => w.terrain)).size >= 6);
  assert(worlds.some((w) => w.moons.some((m) => m.ringed)));
  assert.deepEqual(planetForLevel(3), planetForLevel(3));
  assert.notDeepEqual(worlds[0], worlds[8]);
  const natives = Array.from({ length: 16 }, (_, i) => speciesForPlanet(i + 1));
  for (const feature of ["legs", "arms", "eyes"]) {
    const values = natives.map((s) => s[feature]);
    assert(values.includes(1), `${feature}: one`);
    assert(values.includes(2), `${feature}: two`);
    assert(
      values.some((v) => v >= 5),
      `${feature}: many`,
    );
  }
}
// Physically fly, capture, dodge flashing emitters, dock, and defend when required.
for (const difficulty of ["easy", "normal", "hard"]) {
  const g = createGame(difficulty, 19);
  let planetaryDefenses = 0,
    prior = g.phase;
  for (let i = 0; i < 120 * 120 && !["warp", "over"].includes(g.phase); i++) {
    let input = idle;
    if (["defense", "planetDefense"].includes(g.phase)) {
      const m = g.meteors[0],
        pose = arkPose(g);
      if (m && g.fireReady && !g.shots.length)
        input =
          Math.abs(m.x - pose.x) > Math.abs(m.y - pose.y)
            ? { x: Math.sign(m.x - pose.x) }
            : { y: Math.sign(m.y - pose.y) };
    } else if (g.phase === "rescue") {
      const s = g.shuttle;
      if (s.docked) input = { y: 1 };
      else {
        const target = g.creatures.find(
          (c) => !["cargo", "saved"].includes(c.state),
        );
        if (target && !g.warning)
          input = {
            x: Math.abs(target.x - s.x) > 6 ? Math.sign(target.x - s.x) : 0,
            y: s.y < 505 ? 1 : 0,
            beam:
              target.state === "lifting" ||
              (Math.abs(target.x - s.x) < rescueRules(g).width * 0.7 &&
                s.y >= 505),
          };
        else
          input = {
            x: Math.abs(s.x - 600) > 6 ? Math.sign(600 - s.x) : 0,
            y: -1,
          };
        if (!g.warning && g.laserCharging && Math.abs(s.y - g.laserAimY) < 45) {
          input.beam = false;
          input.y = s.y >= g.laserAimY && s.y < 540 ? 1 : -1;
        }
      }
    }
    step(g, input, dt);
    if (g.phase === "planetDefense" && prior !== g.phase) planetaryDefenses++;
    prior = g.phase;
  }
  assert.equal(
    g.phase,
    "warp",
    `${difficulty} full-sector run must remain playable`,
  );
  assert.equal(g.rescued, 2);
  assert(g.score >= 1000);
  console.log(
    `${difficulty}: sector completed in ${g.time.toFixed(1)}s, ${planetaryDefenses} planetary defenses, fuel ${g.fuel}`,
  );
}
console.log(
  "Cosmic Ark passed: reliable tractor beam, synchronized flash-then-zap defenses, visible planetary asteroid, cargo persistence, fuel and scoring",
);

for (const level of [2, 7]) {
  const g = createGame();
  g.level = level;
  planet(g);
  const water = planetForLevel(level).water;
  const swimmers = g.creatures.filter((c) => c.aquatic);
  assert.equal(swimmers.length, 2);
  const fish = swimmers[0],
    x = fish.x;
  tick(g, idle, 0.3);
  assert.notEqual(fish.x, x);
  assert(fish.y > water.surface && fish.y < water.bottom);
  g.shuttle.docked = false;
  g.shuttle.x = fish.x;
  g.shuttle.y = 500;
  g.shuttle.inv = 10;
  tick(g, { beam: true }, 0.45);
  assert.equal(fish.state, "lifting");
  const height = fish.y;
  tick(g, idle, 0.01);
  assert(
    Math.abs(fish.y - height) < 4,
    "Interrupted lift must return naturally without snapping",
  );
  tick(g, idle, 1.6);
  assert(fish.y > water.surface, "Released creature should return to water");
  g.shuttle.x = fish.x;
  tick(g, { beam: true }, 1.5);
  assert.equal(fish.state, "cargo");
  assert(g.shuttle.cargo.includes(fish.id));
}
console.log(
  "PASS: matching aquatic pairs, swimming, underwater beam capture and interrupted-lift recovery",
);

for (let level = 1; level <= 16; level++) {
  const g = createGame();
  g.level = level;
  planet(g);
  assert.equal(
    g.creatures[0].aquatic,
    g.creatures[1].aquatic,
    "Planet must not mix aquatic and land species",
  );
  assert.equal(g.creatures[0].aquatic, !!planetForLevel(level).water);
}

{
  const worlds = Array.from({ length: 8 }, (_, i) => planetForLevel(i + 1));
  for (const kind of ["ocean", "ice", "lava", "forest", "desert"])
    assert(worlds.some((w) => w.environment === kind));
  for (let level = 1; level <= 16; level++) {
    const world = planetForLevel(level);
    assert.equal(speciesForPlanet(level).habitat, world.environment);
    if (world.water) {
      assert.equal(world.water.left, 0);
      assert.equal(
        world.water.right,
        1200,
        "Ocean must fill the surface width",
      );
    }
  }
}
console.log(
  "PASS: full-width ocean worlds and environment-adapted ice, lava, forest and desert species",
);
