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
  fieldY,
  SEA_Y,
  hitField,
  firePulse,
  multiplier,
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

// The field drains under fire, fails at zero (exposing the city) and recharges.
{
  const g = createGame();
  g.spawnTimer = 999;
  assert(hitField(g, 600, fieldY(600), 60));
  assert(shieldActive(g) && g.field === 40);
  hitField(g, 600, fieldY(600), 60);
  assert(g.fieldDown && !shieldActive(g), "An empty field must fail");
  assert(destroyInstallation(g, "palace"), "A failed field exposes the city");
  tick(g, {}, 5.2);
  assert(!g.fieldDown && shieldActive(g), "The field recharges to half and comes back");
  assert.equal(destroyInstallation(g, "aqua"), false);
}
// Depth charges: the field absorbs them in the air; without it they sink onto the city.
{
  const g = createGame();
  g.spawnTimer = 999;
  g.charges = [{ x: 350, y: 300, vy: 150, target: "palace", sway: 0 }];
  tick(g, {}, 2);
  assert(g.city[2].alive && g.field < 100 && !g.charges.length, "The field should absorb a charge");
  const h = createGame();
  h.spawnTimer = 999;
  destroyInstallation(h, "acropolis");
  h.charges = [{ x: 350, y: 300, vy: 150, target: "palace", sway: 0 }];
  tick(h, {}, 1.9);
  assert(h.charges.length && h.charges[0].y > SEA_Y && h.charges[0].vy < 100, "Charges slow on entering the water");
  tick(h, {}, 3);
  assert(!h.city[2].alive, "A sinking charge destroys an exposed installation");
  // Charges can be shot while they are still in the air.
  const k = createGame();
  k.spawnTimer = 999;
  k.charges = [{ x: 600, y: 330, vy: 0, target: "acropolis", sway: 0 }];
  fire(k, "center");
  tick(k, {}, 0.3);
  assert(!k.charges.length && k.score === 50);
}
// Mine-layers drop charges as they pass over the city.
{
  const g = createGame();
  g.wave = 2;
  g.spawnTimer = 999;
  g.enemies = [enemy("layer", 100, LANES[1], { lane: 1, speed: 200, hp: 1, drops: 0, dropIn: 0 })];
  let drops = 0;
  for (let i = 0; i < 120 * 5; i++) {
    step(g, {}, dt);
    drops += g.events.filter((e) => e === "drop").length;
  }
  assert(drops === 2, `Normal mine-layers drop two charges per run, saw ${drops}`);
}
// Gunships take two hits; the first chips the armour.
{
  const g = targetGame("gunship");
  g.enemies[0].hp = 2;
  fire(g, "center");
  tick(g, {}, 0.25);
  assert.equal(g.kills, 0);
  assert.equal(g.enemies[0].hp, 1);
  g.enemies[0].y = POSTS.center.y + POSTS.center.vy * 0.18;
  tick(g, {}, 0.3);
  fire(g, "center");
  tick(g, {}, 0.25);
  assert.equal(g.kills, 1);
  assert.equal(g.score, 50 + 300, "Gunship pays 50 per chip and 300 to destroy");
}
// Lancers dive at the city: the field takes the blow, and they can be shot mid-dive.
{
  const g = createGame();
  g.spawnTimer = 999;
  g.enemies = [enemy("lancer", 560, LANES[1], { lane: 1, speed: 300, hp: 1 })];
  tick(g, {}, 3);
  assert(!g.enemies.length && g.field < 70 && g.city[0].alive, "A lancer drains the field");
  const h = createGame();
  h.spawnTimer = 999;
  h.enemies = [enemy("lancer", 600, 250, { lane: 1, state: "diving", vy: 110, target: "acropolis", hp: 1 })];
  fire(h, "center");
  tick(h, {}, 0.4);
  assert.equal(h.kills, 1, "A diving lancer can be shot down");
}
// Accuracy chain: hits in a row raise the multiplier; a miss resets it.
{
  const g = createGame();
  g.spawnTimer = 999;
  g.chain = 5;
  assert.equal(multiplier(g), 2);
  g.chain = 6;
  assert.equal(multiplier(g), 3);
  const p = POSTS.center;
  g.enemies = [enemy("cruiser", p.x, p.y + p.vy * 0.18)];
  fire(g, "center");
  tick(g, {}, 0.25);
  assert.equal(g.score, 300, "Chained kill scores triple");
  assert.equal(g.chain, 7);
  fire(g, "center");
  tick(g, {}, 1.2);
  assert.equal(g.chain, 0, "A miss breaks the chain");
}
// The Trident pulse needs a full meter and the Acropolis, and clears the low lanes.
{
  const g = createGame();
  g.spawnTimer = 999;
  g.enemies = [
    enemy("cruiser", 300, LANES[3], { id: 1, lane: 3 }),
    enemy("skimmer", 800, LANES[2], { id: 2, lane: 2 }),
    enemy("carrier", 500, LANES[0], { id: 3, lane: 0 }),
  ];
  assert.equal(firePulse(g), false, "An empty meter cannot pulse");
  g.pulse = 1;
  step(g, { pulse: true }, dt);
  assert.equal(g.pulse, 0);
  assert.deepEqual(g.enemies.map((e) => e.id), [3], "Pulse clears lanes 3 and 4 only");
  assert.equal(g.kills, 2);
  g.pulse = 1;
  destroyInstallation(g, "acropolis");
  assert(g.pulse < 1 && !firePulse(g), "No pulse without the Acropolis");
}
// Every third wave a mothership crosses, launches lancers, and must be dealt with to end the wave.
{
  const g = createGame({ seed: 9 });
  g.wave = 3;
  g.quota = 2;
  g.spawned = 1;
  g.spawnTimer = 999;
  step(g, {}, dt);
  const m = g.enemies.find((e) => e.kind === "mother");
  assert(m && m.hp >= 13, "Mothership should appear mid-wave");
  let launched = 0;
  for (let i = 0; i < 120 * 12; i++) {
    step(g, {}, dt);
    launched += g.events.filter((e) => e === "dive").length;
  }
  assert(launched >= 2, "Mothership should launch lancers");
  assert.equal(g.phase, "playing", "The wave waits for the mothership");
  g.enemies = [m];
  g.charges = [];
  m.hp = 1;
  m.x = 600;
  m.y = POSTS.center.y + POSTS.center.vy * 0.3;
  m.speed = 0;
  g.field = 20;
  const before = g.score;
  fire(g, "center");
  tick(g, {}, 0.4);
  assert(!m.alive && g.score - before >= 3000, "Mothership is worth 3,000");
  assert.equal(g.field, 100, "Downing the mothership restores the field");
}
// A capable gunner, using the pulse when it is ready, survives the first four waves.
for (const difficulty of ["practice", "normal"]) {
  const g = createGame({ difficulty, seed: 31 });
  for (let i = 0; i < 120 * 400 && g.wave <= 4 && g.phase !== "evacuating" && g.phase !== "over"; i++) {
    const post = g.phase === "playing" ? chooseShot(g) : null,
      low = g.enemies.filter((e) => e.y >= LANES[2] - 10 || e.state === "diving").length;
    step(g, { post, fire: !!post, pulse: g.pulse >= 1 && low >= 2 }, dt);
  }
  assert(g.wave > 4, `${difficulty}: the first four waves must be survivable (reached wave ${g.wave}, phase ${g.phase})`);
  console.log(
    `${difficulty}: four waves held with ${g.city.filter((b) => b.alive).length}/7 sites, ${g.score} points, best chain ${g.bestChain}`,
  );
}
console.log(
  "Atlantis additions passed: field charge and collapse, depth charges, mine-layers, gunship armour, lancer dives, accuracy chain, Trident pulse and the mothership",
);
