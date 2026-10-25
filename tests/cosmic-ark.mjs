import assert from "node:assert/strict";
import { createGame, step, planet, GROUND } from "../dist/cosmic-ark/model.mjs";
const idle = { x: 0, y: 0, beam: false };
const tick = (g, input = idle, seconds = 1 / 120) => {
  for (let t = 0; t < seconds - 1e-8; t += 1 / 120) step(g, input, 1 / 120);
};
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
  tick(g, { beam: true }, 0.3);
  assert.equal(g.creatures[0].state, "lifting");
  let lifted = g.creatures[0].y;
  tick(g, idle, 0.2);
  assert.ok(g.creatures[0].y > lifted, "released creatures fall");
  g.creatures[0].x = 330;
  tick(g, { beam: true }, 1.2);
  assert.deepEqual(g.shuttle.cargo, [0]);
  assert.equal(g.fuel, 25);
  assert.equal(g.creatures[0].state, "cargo");
  g.creatures[1].x = 330;
  tick(g, { beam: true }, 1.2);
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
  tick(g, { beam: true }, 1.2);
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
  tick(g, { beam: true }, 1.2);
  g.lasers = [{ x: 330, y: 500, vx: 1 }];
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
        if (target) {
          input = {
            x: Math.abs(target.x - s.x) > 12 ? Math.sign(target.x - s.x) : 0,
            y: s.y < 505 ? 1 : 0,
            beam: true,
          };
        } else
          input = {
            x: Math.abs(s.x - 600) > 12 ? Math.sign(600 - s.x) : 0,
            y: -1,
          };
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
