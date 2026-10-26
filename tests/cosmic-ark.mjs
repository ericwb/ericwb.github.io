import assert from "node:assert/strict";
import {
  createGame,
  step,
  planet,
  GROUND,
  rescueRules,
  speciesForPlanet,
} from "../dist/cosmic-ark/model.mjs";
const idle = { x: 0, y: 0, beam: false };
const tick = (g, input = idle, seconds = 1 / 120) => {
  for (let t = 0; t < seconds - 1e-8; t += 1 / 120) step(g, input, 1 / 120);
};
function trackCapture(g, id, maxSeconds = 7) {
  g.shuttle.inv = 10;
  const target = g.creatures.find((c) => c.id === id);
  for (let t = 0; t < maxSeconds && target.state !== "cargo"; t += 1 / 120) {
    const dx = target.x - g.shuttle.x;
    step(
      g,
      { x: Math.abs(dx) > 3 ? Math.sign(dx) : 0, y: 0, beam: true },
      1 / 120,
    );
  }
  assert.equal(
    target.state,
    "cargo",
    "tracking the moving creature must eventually capture it",
  );
}

{
  const g = createGame();
  step(g, { x: 1 }, 0.01);
  assert.equal(g.fuel, 39);
  assert.equal(g.shots.length, 1);
  tick(g, { x: 1 }, 0.2);
  assert.equal(g.fuel, 39, "holding direction must not autofire");
  step(g, idle, 0.01);
  step(g, { y: -1 }, 0.01);
  assert.equal(g.fuel, 38);
  assert.ok(g.shots.some((s) => s.vy < 0));
}
for (const special of [false, true]) {
  const g = createGame();
  g.meteors = [{ x: 800, y: 360, vx: -100, vy: 0, age: 0, special }];
  tick(g, { x: 1 }, 0.2);
  assert.equal(g.meteors.length, 0);
  assert.equal(g.score, special ? 30 : 10);
  assert.equal(g.fuel, 40);
}
{
  const g = createGame();
  g.meteors = [{ x: 680, y: 360, vx: -100, vy: 0, age: 0 }];
  tick(g, idle, 0.1);
  assert.equal(g.fuel, 30);
}
{
  const g = createGame();
  g.phaseTime = 13;
  tick(g);
  assert.equal(g.phase, "rescue");
  assert.equal(g.creatures.length, 2);
  assert.equal(g.shuttle.docked, true);
  tick(g, { y: 1 }, 0.1);
  assert.equal(g.shuttle.docked, false);
}
{
  const g = createGame();
  planet(g);
  g.fuel = 15;
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 500;
  g.creatures[0].x = 330;
  g.creatures[0].vx = 0;
  g.creatures[0].decision = 999;
  tick(g, { beam: true }, rescueRules(g).lock + 0.1);
  assert.equal(g.creatures[0].state, "lifting");
  let lifted = g.creatures[0].y;
  tick(g, idle, 0.2);
  assert.ok(g.creatures[0].y > lifted, "released creatures fall");
  g.creatures[0].x = 330;
  trackCapture(g, 0);
  assert.deepEqual(g.shuttle.cargo, [0]);
  assert.equal(g.fuel, 25);
  assert.equal(g.creatures[0].state, "cargo");
  g.creatures[1].x = g.shuttle.x;
  trackCapture(g, 1);
  assert.equal(g.shuttle.cargo.length, 2);
  g.shuttle.x = 600;
  g.shuttle.y = 185;
  tick(g, { y: -1 });
  assert.equal(g.phase, "warp");
  assert.equal(g.score, 1000);
  assert.equal(g.rescued, 2);
  assert.equal(g.fuel, 40);
  tick(g, idle, 3.1);
  assert.equal(g.level, 2);
  assert.equal(g.phase, "defense");
  assert.equal(g.creatures.length, 0);
}
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 500;
  g.creatures[0].x = 330;
  trackCapture(g, 0);
  g.phaseTime = 22;
  tick(g);
  assert.equal(g.warning, true);
  g.shuttle.x = 600;
  g.shuttle.y = 185;
  tick(g, { y: -1 });
  assert.equal(g.phase, "defense");
  assert.equal(g.rescued, 1);
  g.phaseTime = 13;
  g.meteors = [];
  tick(g);
  assert.equal(g.phase, "rescue");
  assert.equal(
    g.creatures.filter((c) => c.state === "saved").length,
    1,
    "same planet persists",
  );
}
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 500;
  g.creatures[0].x = 330;
  trackCapture(g, 0);
  g.shuttle.inv = 0;
  g.lasers = [{ x: g.shuttle.x, y: g.shuttle.y, vx: 1 }];
  tick(g);
  assert.equal(g.shuttle.docked, true);
  assert.equal(g.shuttle.cargo.length, 0);
  assert.equal(g.creatures[0].state, "ground");
  assert.equal(g.fuel, 30);
}
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.phaseTime = 23;
  tick(g, { x: 1 }, 6);
  assert.ok(g.fuel < 40, "ignoring alarm causes meteor impacts");
  assert.equal(g.shots.length, 0, "cannot shoot with shuttle deployed");
}
{
  const g = createGame();
  g.fuel = 1;
  tick(g, { x: 1 });
  assert.equal(g.phase, "over");
  tick(g, idle, 2);
  assert.equal(g.fuel, 0);
  assert.ok(g.phaseTime > 1.9);
}
// Rescue now requires precision, a lock period, and sustained pursuit.
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 500;
  const c = g.creatures[0];
  c.x = 330;
  c.vx = 0;
  c.decision = 999;
  tick(g, { beam: true }, 0.1);
  assert.equal(
    c.state,
    "ground",
    "beam contact must establish a lock before lifting",
  );
  tick(g, { beam: true }, 0.9);
  assert.equal(c.state, "lifting");
  assert.equal(
    g.shuttle.cargo.length,
    0,
    "lifting takes longer than a quick tap",
  );
  tick(g, { beam: true }, 2);
  assert.equal(c.state, "cargo");
}
for (const setup of [
  { x: 330, y: 375 },
  { x: 358, y: 500 },
]) {
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = setup.y;
  g.creatures[0].x = setup.x;
  tick(g, { beam: true }, 0.15);
  assert.equal(
    g.creatures[0].lock,
    0,
    "outside the narrower/shorter beam cannot lock",
  );
  assert.equal(g.shuttle.cargo.length, 0);
}
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 500;
  const c = g.creatures[0];
  c.x = 330;
  c.vx = 0;
  c.decision = 999;
  tick(g, { beam: true }, 0.7);
  assert.equal(c.state, "lifting");
  tick(g, { x: 1, beam: true }, 0.2);
  assert.equal(c.lock, 0);
  assert.equal(
    c.state,
    "falling",
    "moving the beam off a lifting creature drops it",
  );
}
{
  const g = createGame();
  planet(g);
  const c = g.creatures[0];
  assert(Math.abs(c.vx) > 42, "natives run faster than before");
  const speeds = new Set();
  for (let i = 0; i < 8; i++) {
    tick(g, idle, 0.8);
    speeds.add(c.vx.toFixed(1));
    assert(c.x >= 155 && c.x <= 1045);
  }
  assert(
    speeds.size > 2,
    "natives vary their movement instead of pacing at fixed speed",
  );
  const genomes = Array.from({ length: 16 }, (_, i) => speciesForPlanet(i + 1));
  assert.equal(new Set(genomes.slice(0, 8).map((s) => s.kind)).size, 8);
  assert.equal(new Set(genomes.map((s) => JSON.stringify(s))).size, 16);
  assert.notEqual(genomes[0].color, genomes[8].color);
  assert(
    rescueRules(createGame("hard")).width <
      rescueRules(createGame("normal")).width,
  );
  assert(
    rescueRules(createGame("normal")).width <
      rescueRules(createGame("easy")).width,
  );
}
// Fast surface guns sweep down into the pickup zone, not just the upper sky.
{
  const g = createGame();
  planet(g);
  tick(g, idle, 2.1);
  assert(g.lasers.length >= 2);
  assert(g.lasers.every((l) => Math.abs(l.vx) >= 620));
  let maxY = 0,
    minY = 999;
  for (let i = 0; i < 720; i++) {
    step(g, idle, 1 / 120);
    maxY = Math.max(maxY, g.turretY, g.turretYRight);
    minY = Math.min(minY, g.turretY, g.turretYRight);
  }
  assert(maxY > 550 && minY < 280);
}
// Flying right down to an alien cannot skip the required lift time.
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 330;
  g.shuttle.y = 572;
  g.shuttle.inv = 10;
  const c = g.creatures[0];
  c.vx = 0;
  c.decision = 999;
  tick(g, { beam: true }, 1.2);
  assert.equal(c.state, "lifting");
  assert.equal(g.shuttle.cargo.length, 0);
  tick(g, { beam: true }, 1.6);
  assert.equal(c.state, "cargo");
}
// The warning repeats audibly, and ignoring it really costs Ark energy.
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 300;
  g.shuttle.y = 520;
  g.shuttle.inv = 10;
  g.phaseTime = g.rescueWindow + 0.01;
  let alarms = 0;
  for (let i = 0; i < 480; i++) {
    step(g, { beam: true }, 1 / 120);
    alarms += g.events.filter((e) => e === "alarm").length;
  }
  assert(alarms >= 3);
  assert(g.fuel < 40);
  assert.equal(g.shots.length, 0);
}
// Aborting a pickup and docking in time avoids the hit and resumes meteor defense.
{
  const g = createGame();
  planet(g);
  g.shuttle.docked = false;
  g.shuttle.x = 700;
  g.shuttle.y = 450;
  const c = g.creatures[0];
  c.x = 700;
  c.y = 510;
  c.state = "lifting";
  c.liftOrigin = 633;
  c.liftProgress = 0.5;
  g.phaseTime = g.rescueWindow + 0.01;
  step(g, { beam: true }, 1 / 120);
  assert(g.events.includes("alarm"));
  tick(g, idle, 0.1);
  assert.notEqual(c.state, "lifting");
  for (let i = 0; i < 360 && g.phase === "rescue"; i++) {
    step(
      g,
      {
        x: Math.abs(g.shuttle.x - 600) > 3 ? Math.sign(600 - g.shuttle.x) : 0,
        y: -1,
      },
      1 / 120,
    );
  }
  assert.equal(g.phase, "defense");
  assert.equal(g.fuel, 40);
  assert.equal(g.shuttle.docked, true);
  assert.equal(c.state, "ground");
}
// Delivering the last passenger after the alarm cannot skip the asteroid defense.
{
  const g = createGame();
  planet(g);
  g.creatures.forEach((c) => (c.state = "cargo"));
  g.shuttle.cargo = [0, 1];
  g.shuttle.docked = false;
  g.shuttle.x = 600;
  g.shuttle.y = 185;
  g.warning = true;
  g.fuel = 20;
  tick(g, { y: -1 });
  assert.equal(g.phase, "defense");
  assert.equal(g.pendingDeparture, true);
  assert.equal(g.fuel, 20);
  assert.equal(g.score, 1000);
  g.phaseTime = 13;
  g.meteors = [];
  tick(g);
  assert.equal(g.phase, "warp");
  assert.equal(g.pendingDeparture, false);
  assert.equal(g.score, 1000);
}
// Play an entire first sector and rescue with actual movement, beam and docking.
for (const difficulty of ["easy", "normal", "hard"]) {
  const g = createGame(difficulty, 19);
  let launchAt = 0;
  for (
    let i = 0;
    i < 120 * 90 && g.phase !== "warp" && g.phase !== "over";
    i++
  ) {
    let input = idle;
    if (g.phase === "defense") {
      const m = g.meteors[0];
      if (m && g.fireReady && !g.shots.length)
        input =
          Math.abs(m.x - 600) > Math.abs(m.y - 360)
            ? { x: Math.sign(m.x - 600), y: 0 }
            : { x: 0, y: Math.sign(m.y - 360) };
    } else if (g.phase === "rescue") {
      const s = g.shuttle;
      if (s.docked) input = { y: 1 };
      else {
        const target = g.creatures.find(
          (c) => !["cargo", "saved"].includes(c.state),
        );
        if (target && !g.warning) {
          input = {
            x: Math.abs(target.x - s.x) > 3 ? Math.sign(target.x - s.x) : 0,
            y: s.y < 530 ? 1 : 0,
            beam: true,
          };
        } else
          input = {
            x: Math.abs(s.x - 600) > 12 ? Math.sign(600 - s.x) : 0,
            y: -1,
          };
      }
      if (!s.docked && !g.warning) {
        const threat = g.lasers.find(
          (l) =>
            Math.sign(s.x - l.x) === Math.sign(l.vx) &&
            Math.abs(l.x - s.x) < 155 &&
            Math.abs(l.y - s.y) < 32,
        );
        if (threat) input.y = -1;
      }
    }
    step(g, input, 1 / 120);
  }
  assert.equal(
    g.phase,
    "warp",
    `${difficulty} playable sector should complete`,
  );
  assert.equal(g.rescued, 2);
  assert.ok(g.score >= 1000);
  console.log(
    `${difficulty}: first sector rescued in ${g.time.toFixed(1)}s, score ${g.score}, fuel ${g.fuel}`,
  );
}
console.log("Cosmic Ark mechanics passed");
