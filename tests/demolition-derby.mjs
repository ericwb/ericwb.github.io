import assert from "node:assert/strict";
import {
  createGame,
  step,
  contact,
  hurt,
  aiInput,
  ARENA,
} from "../dist/demolition-derby/model.mjs";
function ticks(g, n, input = {}) {
  for (let i = 0; i < n; i++)
    step(g, 1 / 120, typeof input === "function" ? input(g) : input);
}
function solo() {
  const g = createGame();
  g.state = "playing";
  g.cars = g.cars.slice(0, 2);
  Object.assign(g.cars[0], { x: 350, y: 400, a: 0 });
  Object.assign(g.cars[1], { x: 1000, y: 200, a: Math.PI });
  return g;
}
let g = createGame();
assert.equal(g.cars.length, 7);
ticks(g, 360);
assert(g.state === "playing" || g.countdown < 0.01);
ticks(g, 1);
assert.equal(g.state, "playing");
g = solo();
const p = g.cars[0];
ticks(g, 60, { throttle: 1 });
assert(p.x > 370 && p.vx > 90, "Acceleration failed");
const speed = p.vx;
ticks(g, 25, { throttle: -1 });
assert(p.vx < speed - 50, "Brake did not slow forward motion");
ticks(g, 90, { throttle: -1 });
assert(p.vx < 0, "Holding brake should reverse");
g = solo();
ticks(g, 60, { throttle: 1 });
const angle = g.cars[0].a;
ticks(g, 25, { throttle: 1, steer: 1 });
assert(g.cars[0].a > angle + 0.2, "Steering failed");
const grip = solo(),
  slide = solo();
for (const q of [grip, slide]) {
  q.cars[0].vx = 160;
  q.cars[0].vy = 90;
}
ticks(grip, 12);
ticks(slide, 12, { brake: true });
assert(
  Math.abs(slide.cars[0].vy) > Math.abs(grip.cars[0].vy) * 1.3,
  "Handbrake should release lateral grip",
);
g = solo();
ticks(g, 120, { throttle: 1, boost: true });
assert(g.cars[0].boost < 70);
const boost = g.cars[0].boost;
ticks(g, 60);
assert(g.cars[0].boost > boost, "Boost failed to recharge");
const a = { x: 500, y: 400, a: 0 },
  b = { x: 570, y: 400, a: 0 };
assert.equal(contact(a, b), null);
b.x = 550;
assert(contact(a, b));
b.a = Math.PI / 2;
b.x = 547;
assert.equal(
  contact(a, b),
  null,
  "Oriented body should not use circular overlap",
);
const front = solo(),
  side = solo();
hurt(front, front.cars[0], 30, { x: 1, y: 0 });
hurt(side, side.cars[0], 30, { x: 0, y: 1 });
assert(
  side.cars[0].health < front.cars[0].health - 15,
  "Side armor should be weaker",
);
g = solo();
Object.assign(g.cars[0], { x: 450, y: 400, a: 0, vx: 220 });
Object.assign(g.cars[1], {
  x: 492,
  y: 400,
  a: Math.PI / 2,
  health: 10,
  think: 999,
  target: 0,
});
step(g, 1 / 120);
assert(!g.cars[1].alive, "High speed impact failed to wreck victim");
assert.equal(g.kos, 1);
assert(g.score >= 2000, "Winning and knockout bonuses missing");
assert.equal(g.state, "finishing");
assert.equal(g.winner, 0);
const wreck = g.cars[1];
ticks(g, 330);
assert.equal(g.state, "over");
assert(g.cars.includes(wreck), "Wreck disappeared");
g = solo();
Object.assign(g.cars[0], { x: ARENA.left + 31, y: 400, a: Math.PI, vx: -230 });
step(g, 0.04);
assert(g.cars[0].x >= ARENA.left + 30);
assert(g.cars[0].health < 100);
assert(g.cars[0].vx > 0, "Barrier impact should bounce");
g = solo();
g.state = "paused";
const frozen = JSON.stringify(g);
ticks(g, 200, { throttle: 1 });
assert.equal(JSON.stringify(g), frozen);
for (const difficulty of ["rookie", "normal", "brutal"]) {
  g = createGame({ difficulty, seed: 43 });
  for (
    let i = 0;
    i < 120 * 240 && !["finishing", "over"].includes(g.state);
    i++
  )
    step(g, 1 / 120, aiInput(g, g.cars[0]));
  assert.equal(g.state, "finishing", difficulty + " match never resolved");
  assert(g.elapsed > 5, "Match ended before meaningful driving");
  assert(g.cars.some((c) => !c.alive));
  assert(
    g.cars.every(
      (c) => Number.isFinite(c.x) && Number.isFinite(c.vx) && c.health >= 0,
    ),
  );
  console.log(
    `${difficulty}: ${Math.round(g.elapsed)}s, ${g.hits} player hits, ${g.cars.filter((c) => c.alive).length} running`,
  );
}
console.log(
  "PASS: countdown, throttle/brake/reverse, steering, drift grip, boost, oriented collisions, directional damage, knockout attribution, wreck persistence, barriers, pause and full AI matches",
);
