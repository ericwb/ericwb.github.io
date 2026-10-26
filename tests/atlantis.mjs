import assert from "node:assert/strict";
import {
  createGame,
  step,
  fire,
  award,
  destroyInstallation,
  shieldActive,
  canFire,
  POSTS,
  LANES,
  rules,
} from "../dist/atlantis/model.mjs";
const dt = 1 / 120,
  tick = (g, input = {}, seconds = dt) => {
    for (let t = 0; t < seconds - 1e-8; t += dt) step(g, input, dt);
  };
function enemy(kind, x, y, extra = {}) {
  return {
    id: 1,
    kind,
    x,
    y,
    lane: 2,
    dir: 1,
    speed: 0,
    rx: kind === "bandit" ? 27 : 46,
    ry: kind === "bandit" ? 11 : 17,
    state: "flying",
    alive: true,
    charge: 0,
    rayClock: 0,
    ...extra,
  };
}
function targetGame(kind = "cruiser", post = "center") {
  const g = createGame();
  g.spawnTimer = 999;
  const p = POSTS[post],
    time = 0.18;
  g.enemies = [enemy(kind, p.x + p.vx * time, p.y + p.vy * time)];
  return g;
}
{
  const g = createGame();
  assert.equal(g.city.length, 7);
  assert(shieldActive(g));
  assert.equal(destroyInstallation(g, "palace"), false);
  assert(g.city[2].alive);
  assert(destroyInstallation(g, "acropolis"));
  assert(!shieldActive(g));
  assert(!canFire(g, "center"));
  assert(canFire(g, "left") && canFire(g, "right"));
  assert(destroyInstallation(g, "palace"));
  assert.equal(g.city.filter((b) => b.alive).length, 5);
  assert.equal(destroyInstallation(g, "left"), false);
}
for (const post of ["left", "center", "right"])
  for (const kind of ["cruiser", "bandit"]) {
    const g = targetGame(kind, post);
    assert(fire(g, post));
    tick(g, {}, 0.25);
    assert.equal(g.kills, 1);
    assert.equal(
      g.score,
      (kind === "bandit" ? 1000 : 100) * (post === "center" ? 1 : 2),
    );
    assert.equal(g.hits, 1);
  }
{
  const g = createGame();
  assert(fire(g, "left"));
  assert.equal(fire(g, "left"), false);
  tick(g, {}, 0.2);
  assert.equal(fire(g, "left"), false, "one shot in flight per post");
  assert(
    fire(g, "right"),
    "the opposite battery can fire while a left shot travels",
  );
  tick(g, {}, 0.8);
  assert(fire(g, "left"));
}
{
  const g = targetGame("bandit");
  g.enemies.push(
    enemy("carrier", 250, 235, { id: 2 }),
    enemy("skimmer", 900, 330, { id: 3 }),
  );
  fire(g, "center");
  tick(g, {}, 0.25);
  assert.equal(g.enemies.length, 0);
  assert.equal(g.kills, 3);
  assert.equal(g.score, 1000, "Bandit collateral gives no extra points");
  assert.equal(g.hits, 1);
}
{
  const g = createGame();
  g.spawnTimer = 999;
  g.enemies = [
    enemy("cruiser", 30, LANES[0], { dir: -1, speed: 200, lane: 0 }),
  ];
  tick(g, {}, 0.8);
  assert.equal(g.enemies[0].lane, 1);
  assert.equal(g.enemies[0].dir, 1);
  assert.equal(g.enemies[0].y, LANES[1]);
  assert(g.enemies[0].x < 50, "lower pass enters from the edge");
}
{
  const g = createGame();
  g.spawnTimer = 999;
  g.enemies = [enemy("cruiser", 590, LANES[3], { lane: 3, speed: 200 })];
  tick(g, {}, 0.1);
  assert.equal(g.enemies[0].state, "charging");
  assert(g.city[0].alive);
  tick(g, {}, 0.45);
  assert(g.rays.length > 0);
  assert(
    g.city[0].alive,
    "visible deathray provides a last-chance shot window",
  );
  tick(g, {}, 0.4);
  assert.equal(g.city[0].alive, false);
  assert.equal(g.city.filter((b) => b.alive).length, 6);
}
{
  const g = createGame();
  g.spawnTimer = 999;
  g.enemies = [
    enemy("cruiser", 600, 425, {
      lane: 3,
      state: "firing",
      target: "acropolis",
      rayClock: 0.3,
      hasHit: false,
    }),
  ];
  assert(fire(g, "center"));
  tick(g, {}, 0.15);
  assert.equal(g.kills, 1);
  assert(g.city[0].alive, "shooting a deathray vessel cancels the strike");
}
{
  const g = createGame();
  award(g, 20000);
  assert.equal(g.reserves, 2);
  destroyInstallation(g, "acropolis");
  destroyInstallation(g, "palace");
  destroyInstallation(g, "aqua");
  g.spawned = g.quota;
  g.enemies = [];
  tick(g);
  assert.equal(g.phase, "intermission");
  assert.equal(g.lastBonus, 4 * 500);
  assert.deepEqual(g.lastRepairs, ["acropolis", "aqua"]);
  assert(shieldActive(g));
  assert.equal(g.city.filter((b) => b.alive).length, 6);
  assert.equal(g.score, 22000);
  assert.equal(g.reserves, 0);
  tick(g, {}, 3.7);
  assert.equal(g.wave, 2);
  assert.equal(g.phase, "playing");
}
{
  const g = createGame();
  award(g, 10000);
  g.spawned = g.quota;
  tick(g);
  assert.equal(g.reserves, 1, "unused credits are banked");
  assert.equal(g.lastBonus, 3500);
  assert.equal(g.city.filter((b) => b.alive).length, 7);
}
{
  const g = createGame();
  award(g, 10000);
  for (const b of g.city) destroyInstallation(g, b.id);
  assert.equal(g.phase, "playing", "saved credit prevents immediate loss");
  g.spawned = g.quota;
  g.enemies = [];
  tick(g);
  assert.equal(g.phase, "intermission");
  assert.equal(g.city.filter((b) => b.alive).length, 1);
  assert(shieldActive(g));
}
{
  const g = createGame();
  for (const b of g.city) destroyInstallation(g, b.id);
  assert.equal(g.phase, "evacuating");
  tick(g, {}, 3);
  assert(g.escape.y < 560);
  assert(g.escape.x > 600);
  tick(g, {}, 4);
  assert.equal(g.phase, "over");
}
{
  const g = createGame({ mode: "sentries" });
  assert(!canFire(g, "center"));
  assert(shieldActive(g));
  assert(fire(g, "left"));
  const coop = createGame({ mode: "coop" });
  tick(coop, { left: true, right: true });
  assert.equal(coop.shots.length, 2);
  assert(!canFire(coop, "center"));
  assert.equal(coop.shotsFired, 2);
}
assert(
  rules(createGame({ difficulty: "practice" })).speed <
    rules(createGame()).speed,
);
const early = createGame(),
  late = createGame();
late.wave = 5;
assert(rules(late).speed > rules(early).speed);
// Time real fixed-angle shots against moving formations through an entire wave.
function chooseShot(g) {
  let best = null,
    bestTime = 999;
  for (const post of ["left", "center", "right"]) {
    if (!canFire(g, post) || g.shots.some((s) => s.post === post)) continue;
    const p = POSTS[post];
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const t = (e.y - p.y) / p.vy;
      if (t <= 0 || t > 0.9) continue;
      const ex =
          e.x +
          (e.state === "flying" || e.state === "departing"
            ? e.dir * e.speed * t
            : 0),
        sx = p.x + p.vx * t;
      if (Math.abs(ex - sx) < e.rx * 0.75) {
        const priority =
          t + (e.lane === 3 ? -0.8 : e.kind === "bandit" ? -0.6 : 0);
        if (priority < bestTime) {
          bestTime = priority;
          best = post;
        }
      }
    }
  }
  return best;
}
for (const difficulty of ["practice", "normal", "hard"]) {
  const g = createGame({ difficulty, seed: 24 });
  for (let i = 0; i < 120 * 65 && g.phase === "playing"; i++) {
    const post = chooseShot(g);
    step(g, { post, fire: !!post }, dt);
  }
  assert.equal(
    g.phase,
    "intermission",
    `${difficulty} first wave must be playable`,
  );
  assert(g.city.some((b) => b.alive));
  assert(g.score > 0);
  assert(g.kills > 0);
  console.log(
    `${difficulty}: wave cleared in ${g.time.toFixed(1)}s, ${g.city.filter((b) => b.alive).length}/7 city sites, ${g.score} points, ${g.shotsFired} shots`,
  );
}
console.log(
  "Atlantis rules passed: fixed batteries, shield priority, four-lane descent, deathray interruption, Bandit blast/scoring, rebuilding, co-op and evacuation",
);
