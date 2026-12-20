import assert from "node:assert/strict";
import {
  createGame,
  step,
  terrain,
  FINISH,
  crash,
  craterAt,
  multiplier,
  CARRIER_SECTORS,
} from "../dist/moon-patrol/model.mjs";
const tick = (g, n, input = {}) => {
  for (let i = 0; i < n; i++) step(g, 1 / 120, input);
};
const quiet = () => {
  const g = createGame();
  g.obstacles = [];
  g.nextUfo = 1e6;
  g.player.invulnerable = 0;
  return g;
};
let g = quiet();
tick(g, 120, { x: 1 });
const fast = g.player.speed;
assert(fast > 390);
g = quiet();
tick(g, 120, { x: -1 });
assert(g.player.speed < 185);
for (const speed of [175, 410]) {
  g = quiet();
  g.player.speed = speed;
  const start = g.player.x;
  let apex = 0;
  step(g, 1 / 120, { jump: true, x: speed > 300 ? 1 : -1 });
  while (!g.player.grounded) {
    apex = Math.max(apex, g.player.y);
    step(g, 1 / 120, { jump: true, x: speed > 300 ? 1 : -1 });
  }
  assert(apex > 120 && apex < 140);
  assert(g.player.x - start > speed * 0.95);
  tick(g, 20, { jump: true });
  assert(g.player.grounded, "Holding jump must not auto-hop");
  step(g, 1 / 120, {});
  step(g, 1 / 120, { jump: true });
  assert(!g.player.grounded);
}
g = quiet();
g.obstacles = [
  { kind: "rock", x: 520, width: 45, height: 38, hp: 1, dead: false },
];
tick(g, 120, { fire: true });
assert(g.obstacles[0].dead, "Forward cannon did not destroy rock");
assert(g.score >= 100);
g = quiet();
g.ufos = [
  {
    id: 1,
    formation: 1,
    offset: 40,
    y: 225,
    baseY: 225,
    phase: 0,
    alive: true,
    fireIn: 999,
    kind: "scout",
  },
];
tick(g, 100, { fire: true });
assert(g.score >= 100, "Overhead cannon did not hit UFO");
g = quiet();
g.obstacles = [{ x: 460, kind: "pit", width: 150, dead: false, passed: false }];
g.player.x = 270;
step(g, 1 / 120, { jump: true, x: 1 });
tick(g, 130, { x: 1, jump: true });
assert.equal(
  g.state,
  "playing",
  "A correctly timed jump should clear a crater",
);
assert(g.score >= 100);
g = quiet();
g.obstacles = [{ x: 370, kind: "pit", width: 100, dead: false }];
tick(g, 150);
assert.equal(g.state, "crashing");
assert.equal(g.lives, 2);
tick(g, 260);
assert.equal(g.state, "playing");
assert.equal(g.checkpoint, 0);
assert(g.player.invulnerable > 0);
g = quiet();
g.player.x = 3100;
g.checkpoint = 3;
g.checkpointX = 3000;
crash(g, "test");
tick(g, 260);
assert(g.player.x >= 3090 && g.player.x < 3150);
assert.equal(g.checkpoint, 3);
g = quiet();
g.bombs = [{ x: 700, y: terrain(700) - 1, vx: 0, vy: 130, crater: true }];
step(g, 1 / 120);
assert(g.obstacles.some((o) => o.kind === "pit" && o.bombCrater));
g = quiet();
g.bombs = [{ x: 400, y: terrain(400) - 26, vx: 0, vy: 0, crater: false }];
tick(g, 60, { fire: true });
assert(g.score >= 25, "Player must be able to intercept bombs");
g = quiet();
g.state = "paused";
const snap = JSON.stringify(g);
step(g, 0.02, { jump: true, fire: true, x: 1 });
assert.equal(JSON.stringify(g), snap);
g = quiet();
g.player.x = 3999;
g.player.speed = 400;
step(g, 0.02);
assert.equal(g.checkpoint, 4);
assert(g.score >= 1000);
assert(g.notice.includes("TIME BONUS"));
g = quiet();
g.player.x = FINISH - 1;
step(g, 0.02);
assert.equal(g.state, "complete");
assert(g.score >= 5000);
tick(g, 490);
assert.equal(g.round, 2);
assert.equal(g.difficulty, "champion");
assert.equal(g.state, "playing");
assert(g.player.x < 300);
g = quiet();
g.lives = 1;
crash(g, "test");
tick(g, 260);
assert.equal(g.state, "over");
const a = createGame({ seed: 12 }),
  b = createGame({ seed: 12 });
assert.deepEqual(a.obstacles, b.obstacles);
assert(
  a.obstacles.every((o, i, all) => !i || o.x - all[i - 1].x > 400),
  "Hazards need jump recovery space",
);
// Drive an entire real generated course with physically fired weapons and timed jumps.
g = createGame({ seed: 42 });
g.nextUfo = 1e6;
let jumps = 0;
for (
  let i = 0;
  i < 120 * 150 && g.state !== "complete" && g.state !== "over";
  i++
) {
  const p = g.player,
    next = g.obstacles.find(
      (o) => !o.dead && !o.passed && o.x + o.width / 2 > p.x,
    );
  const takeoff =
    !!next && p.grounded && next.x - p.x < p.speed * 0.5 && next.x > p.x;
  if (takeoff) jumps++;
  // Hold the jump for full height; pulse the trigger so the cannons never overheat.
  step(g, 1 / 120, { x: 1, jump: takeoff ? !g.jumpHeld : !p.grounded, fire: g.heat < 0.8 });
}
assert.equal(g.state, "complete", "Generated course was not traversable");
assert(jumps > 10);
console.log(
  "PASS: speed-dependent jumps, jump release, paired fire, UFOs, rocks, pits, bombs/craters, retries, pause, checkpoints, extra circuits, game over, seeded spacing and full-course driving.",
);

// Unshot formations must pass through, take turns attacking and leave a breather.
for (const difficulty of ["practice", "beginner", "champion"]) {
  const q = createGame({ seed: 96, difficulty });
  q.obstacles = [];
  q.player.invulnerable = 999;
  q.nextUfo = 0;
  const maxShips = difficulty === "champion" ? 3 : 2,
    maxBombs = difficulty === "champion" ? 3 : 2;
  let peak = 0,
    previousShot = -100,
    drops = 0,
    departedAt = null,
    priorAlive = 0,
    waves = 0;
  const observed = new Set(),
    charges = new Map(),
    bombs = new Set(),
    shotCounts = new Map();
  for (let i = 0; i < 120 * 38; i++) {
    step(q, 1 / 120, { x: -1 });
    const alive = q.ufos.filter((u) => u.alive);
    peak = Math.max(peak, alive.length);
    assert(
      new Set(alive.map((u) => u.formation)).size <= 1,
      "Formations must never overlap",
    );
    const sorted = [...alive].sort((a, b) => a.offset - b.offset);
    for (let j = 1; j < sorted.length; j++)
      assert(
        sorted[j].offset - sorted[j - 1].offset >= 189,
        "UFOs bunched up during their pass",
      );
    assert(
      q.bombs.filter((b) => !b.ground).length <= maxBombs,
      "Too many airborne bombs",
    );
    for (const u of alive) {
      if (!observed.has(u.formation)) {
        observed.add(u.formation);
        waves++;
        if (departedAt !== null)
          assert(
            q.time - departedAt >= 3.9,
            "Next formation arrived without a breather",
          );
      }
      if (u.charge > 0 && !charges.has(u.id)) charges.set(u.id, q.time);
      if ((u.shots ?? 0) > (shotCounts.get(u.id) ?? 0)) {
        assert(
          q.time - charges.get(u.id) >=
            (difficulty === "champion" ? 0.48 : 0.68),
          "Bomb released without its warning",
        );
        charges.delete(u.id);
        shotCounts.set(u.id, u.shots);
      }
    }
    if (q.events.includes("bomb")) {
      drops++;
      assert(
        q.time - previousShot >= (difficulty === "champion" ? 1.19 : 1.79),
        "Overlapping UFO volleys",
      );
      previousShot = q.time;
    }
    for (const bomb of q.bombs) {
      if (!bombs.has(bomb)) {
        bombs.add(bomb);
        const vx = bomb.vx;
        assert(
          vx >= 25 && vx <= 50,
          "Bomb should drift forward rather than home toward buggy",
        );
      }
    }
    if (priorAlive && !alive.length) departedAt = q.time;
    priorAlive = alive.length;
  }
  assert(
    peak <= maxShips && waves >= 2 && drops >= 2,
    "Fly-by attacks did not recur",
  );
}
// Changing speed must change how quickly the same flight passes the buggy.
const slowRun = createGame({ seed: 65 }),
  fastRun = createGame({ seed: 65 });
for (const q of [slowRun, fastRun]) {
  q.obstacles = [];
  q.player.invulnerable = 999;
  q.nextUfo = 0;
}
step(slowRun, 1 / 120, { x: -1 });
step(fastRun, 1 / 120, { x: 1 });
const initial = slowRun.ufos[0].formation;
tick(slowRun, 120 * 4, { x: -1 });
tick(fastRun, 120 * 4, { x: 1 });
assert(
  slowRun.ufos.some((u) => u.formation === initial),
  "Slow buggy should see a longer pass",
);
assert(
  !fastRun.ufos.some((u) => u.formation === initial),
  "Acceleration should let the buggy escape the pass",
);
console.log(
  "PASS: spaced fly-bys, no stacked formations, bomb caps, staggered attacks, breathing room and speed-based evasion at all courses.",
);

// Tapping jump makes a short hop; holding it reaches full height.
{
  const peak = (hold) => {
    const q = quiet();
    let apex = 0,
      frames = 0;
    step(q, 1 / 120, { jump: true });
    while (!q.player.grounded) {
      step(q, 1 / 120, { jump: frames++ < hold });
      apex = Math.max(apex, q.player.y);
    }
    return apex;
  };
  const hop = peak(0),
    full = peak(1000);
  assert(hop > 30 && hop < 60, `Short hop should be low, got ${hop}`);
  assert(full > 120, "Held jump should reach full height");
}
// Holding the trigger overheats the cannons; letting go cools them.
{
  const q = quiet();
  let overheatedAt = null;
  for (let i = 0; i < 120 * 8 && overheatedAt === null; i++) {
    step(q, 1 / 120, { fire: true });
    if (q.overheated) overheatedAt = q.time;
  }
  assert(overheatedAt > 2.5 && overheatedAt < 6, "Cannons should overheat after a few seconds of fire");
  const shots = q.shots.length;
  tick(q, 30, { fire: true });
  assert(q.shots.length <= shots, "Overheated cannons must not fire");
  tick(q, 120 * 1.5);
  assert(!q.overheated, "Cannons should cool down");
  // Rapid fire never overheats.
  const r = quiet();
  r.power.rapid = 9;
  tick(r, 120 * 6, { fire: true });
  assert(!r.overheated);
}
// Chained kills raise the multiplier; it lapses after a quiet spell.
{
  const q = quiet();
  q.obstacles = [500, 1100, 1700, 2300, 2900].map((x) => ({
    kind: "rock", x, width: 40, height: 30, hp: 1, maxHp: 1, dead: false,
  }));
  for (let i = 0; i < 120 * 12 && q.obstacles.some((o) => !o.dead); i++)
    step(q, 1 / 120, { fire: q.heat < 0.7, x: 1 });
  assert(q.obstacles.every((o) => o.dead));
  assert(q.bestCombo >= 5 && multiplier(q) >= 3, "Kills in a row should build a combo");
  assert(q.score > 500, "Combo kills should score above their base value");
  tick(q, 120 * 4);
  assert.equal(q.combo, 0);
}
// Power-ups: a shield absorbs a hit but never a crater; pickups are collected by driving over them.
{
  const q = quiet();
  q.pickups = [{ id: 1, x: 300, y: terrain(300) - 14, vy: 0, kind: "shield", grounded: true }];
  tick(q, 120);
  assert(q.shield && !q.pickups.length, "Driving over a shield should collect it");
  crash(q, "ENEMY FIRE");
  assert.equal(q.state, "playing");
  assert(!q.shield && q.lives === 3 && q.player.invulnerable > 1);
  const r = quiet();
  r.shield = true;
  crash(r, "LOST IN A CRATER", { fatal: true });
  assert.equal(r.state, "crashing", "Shields cannot save you from a crater");
  const s = quiet();
  s.power.spread = 9;
  step(s, 1 / 120, { fire: true });
  assert.equal(s.shots.length, 4, "Spread adds two angled sky shots");
}
// Twin craters can be cleared with two hops by landing on the strip between them.
{
  const q = createGame({ seed: 3 });
  const twin = q.obstacles.find((o) => o.parts);
  assert(twin, "Later sectors should contain twin craters");
  const [[a, wa], [b, wb]] = twin.parts;
  const strip = twin.x + (a + wa / 2 + b - wb / 2) / 2;
  assert(!craterAt(q, strip), "The strip between twin craters must be solid");
  assert(craterAt(q, twin.x + a) && craterAt(q, twin.x + b));
}
// Rolling boulders roll at the buggy and fill craters they fall into.
{
  const q = quiet();
  q.obstacles = [
    { kind: "pit", x: 900, width: 100, dead: false, passed: false },
    { kind: "boulder", x: 1100, homeX: 1100, width: 50, height: 46, hp: 2, maxHp: 2, dead: false, passed: false },
  ];
  q.player.x = 150;
  q.player.speed = 175;
  tick(q, 120 * 3.5, { x: -1, jump: false });
  assert(q.obstacles[1].dead && q.obstacles[0].dead && q.obstacles[0].filled, "Boulder should fill the crater");
  assert.equal(q.state, "playing");
  const r = quiet();
  r.obstacles = [{ kind: "boulder", x: 600, homeX: 600, width: 50, height: 46, hp: 2, maxHp: 2, dead: false, passed: false }];
  tick(r, 120 * 2, { fire: true });
  assert(r.obstacles[0].dead, "Boulders take two hits");
}
// Pop-up mines stay buried until the buggy is near and cannot be shot.
{
  const q = quiet();
  q.obstacles = [{ kind: "popmine", x: 900, width: 40, height: 24, hp: 1, dead: false, passed: false }];
  tick(q, 60, { fire: true });
  assert(!q.obstacles[0].raised && !q.obstacles[0].dead);
  tick(q, 120 * 3, { fire: true });
  assert(q.obstacles[0].raised > 0 && !q.obstacles[0].dead);
  assert.equal(q.state, "crashing", "An unjumped pop-up mine should destroy the buggy");
}
// Divers swoop low over the buggy but never drop bombs.
{
  const q = quiet();
  q.player.invulnerable = 999;
  q.ufos = [{ id: 1, formation: 1, offset: 500, y: 200, baseY: 200, phase: 0, alive: true, fireIn: 0, cruise: 100, shots: 0, charge: 0, kind: "diver" }];
  let lowest = 0;
  for (let i = 0; i < 120 * 4 && q.ufos.length; i++) {
    step(q, 1 / 120, {});
    lowest = Math.max(lowest, q.ufos[0]?.y ?? 0);
    assert(!q.bombs.length);
  }
  assert(lowest > terrain(q.player.x) - 190, "Diver should swoop near the ground");
}
// A carrier holds station in its sector, launches attacks, takes many hits and pays out.
{
  const q = createGame({ seed: 5 });
  q.obstacles = [];
  q.player.invulnerable = 999;
  q.player.x = CARRIER_SECTORS[0] * 1000 + 100;
  q.checkpoint = CARRIER_SECTORS[0];
  q.checkpointX = q.checkpoint * 1000;
  q.nextUfo = 0;
  step(q, 1 / 120, {});
  const boss = q.ufos.find((u) => u.kind === "carrier");
  assert(boss && boss.hp >= 10, "Carrier should appear in its sector");
  let attacks = 0;
  for (let i = 0; i < 120 * 10; i++) {
    step(q, 1 / 120, { x: i % 400 < 200 ? 1 : -1 });
    if (q.events.includes("bomb") || q.events.includes("dive")) attacks++;
  }
  assert(boss.alive && boss.offset > -150 && boss.offset < 650, "Carrier should hold station");
  assert(attacks >= 3, "Carrier should keep attacking");
  const before = q.score;
  for (let i = 0; i < 120 * 30 && boss.alive; i++) {
    q.heat = 0;
    step(q, 1 / 120, { fire: true });
  }
  assert(!boss.alive && q.carriersDown.includes(CARRIER_SECTORS[0]));
  assert(q.score - before >= 3000, "Downing a carrier is worth at least 3,000");
  assert(q.pickups.length >= 2, "Carriers drop power-ups");
  q.nextUfo = 0;
  q.ufos = [];
  step(q, 1 / 120, {});
  assert(!q.ufos.some((u) => u.kind === "carrier"), "A downed carrier does not return");
}
console.log(
  "PASS: short hops, cannon heat, combos, shield/rapid/spread power-ups, twin craters, boulders filling craters, pop-up mines, divers and carriers.",
);
