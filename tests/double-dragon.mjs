import assert from "node:assert/strict";
import {
  createGame,
  spawnEnemy,
  step,
  hurt,
  pickup,
  MISSIONS,
} from "../dist/double-dragon/model.mjs";
function advance(g, seconds, input = {}) {
  for (let t = 0; t < seconds; t += 1 / 120) step(g, 1 / 120, [input, {}]);
}
function scene() {
  const g = createGame({ seed: 12 });
  g.items = [];
  g.players[0].invuln = 0;
  g.enemyAttackIn = 999;
  return g;
}
function enemy(g, dx = 85, dy = 0, kind = "punk") {
  const p = g.players[0];
  return spawnEnemy(g, kind, p.x + dx, p.y + dy, { attackIn: 999, speed: 0 });
}
{
  const g = scene(),
    p = g.players[0],
    e = enemy(g);
  advance(g, 0.25, { punch: true });
  assert.equal(e.health, 42);
  assert.equal(g.score, 24);
  advance(g, 0.18);
  advance(g, 0.25, { punch: true });
  assert.equal(e.health, 30);
  advance(g, 0.18);
  advance(g, 0.3, { punch: true });
  assert.equal(e.health, 6);
  assert(e.down > 0, "Third punch must be an uppercut knockdown");
}
for (const [dx, dy] of [
  [-85, 0],
  [200, 0],
  [85, 70],
]) {
  const g = scene(),
    e = enemy(g, dx, dy);
  advance(g, 0.3, { punch: true });
  assert.equal(e.health, 54, "Attack must respect facing, reach and depth");
}
{
  const g = scene(),
    e = enemy(g, -85);
  advance(g, 0.3, { x: -1, punch: true });
  assert.equal(
    e.health,
    42,
    "Turning and attacking together must face the new direction",
  );
}
{
  const g = scene(),
    e = enemy(g, -70);
  advance(g, 0.3, { punch: true, jump: true });
  assert.equal(e.health, 34, "Backward elbow should hit behind");
  assert.equal(g.players[0].h, 0);
}
{
  const g = scene(),
    e = enemy(g, 120);
  advance(g, 0.3, { kick: true, jump: true, x: 1 });
  assert.equal(e.health, 29);
  assert(e.down > 0);
  assert(g.players[0].h > 70, "Flying kick must be airborne");
}
{
  const g = scene(),
    p = g.players[0],
    e = enemy(g, 50);
  hurt(g, e, 12, 1, 0, p.id);
  g.hitStop = 0;
  advance(g, 0.1, { punch: true });
  assert.equal(p.grab, e.id, "Staggered enemy can be grabbed");
  advance(g, 0.3);
  advance(g, 0.25, { punch: true });
  assert.equal(e.health, 28);
  assert.equal(p.grab, e.id, "A knee should retain the grab");
  advance(g, 0.3);
  const other = spawnEnemy(g, "punk", p.x + 160, p.y, {
    speed: 0,
    attackIn: 999,
  });
  advance(g, 0.6, { kick: true });
  assert.equal(p.grab, null);
  assert(e.down > 0);
  assert(other.health < 54, "Thrown body should hit another enemy");
}
{
  const g = scene(),
    p = g.players[0];
  g.items.push({ id: 888, kind: "bat", x: p.x, y: p.y, h: 0, uses: 3 });
  assert(pickup(g, p));
  const e = enemy(g, 160);
  advance(g, 0.35, { punch: true });
  assert.equal(e.health, 24);
  advance(g, 0.4);
  assert.equal(p.weapon.uses, 2);
}
{
  const g = scene(),
    p = g.players[0];
  g.items.push({ id: 888, kind: "knife", x: p.x, y: p.y, h: 0, uses: 1 });
  pickup(g, p);
  const e = enemy(g, 230);
  advance(g, 0.4, { punch: true });
  assert.equal(e.health, 22);
  assert.equal(p.weapon, null);
}
{
  const g = scene(),
    p = g.players[0];
  g.items.push({
    id: 888,
    kind: "barrel",
    health: 45,
    x: p.x,
    y: p.y,
    h: 0,
    vh: 0,
    vx: 0,
  });
  pickup(g, p);
  assert.equal(p.carry, 888);
  const e = enemy(g, 190);
  advance(g, 0.6, { punch: true });
  assert.equal(p.carry, null);
  assert(e.health < 54);
  p.health = 50;
  g.items.push({ id: 889, kind: "food", x: p.x, y: p.y, h: 0 });
  advance(g, 0.05);
  assert.equal(p.health, 80);
}
{
  const g = scene(),
    p = g.players[0];
  hurt(g, p, 200, 1, 220, null, true);
  assert.equal(p.lives, 2);
  advance(g, 3);
  assert.equal(p.health, 100);
  assert(p.invuln > 0);
  g.missionTime = 0.01;
  advance(g, 0.1);
  assert.equal(p.lives, 1, "Time limit should cost a life");
  advance(g, 3);
  hurt(g, p, 200, 1, 220, null, true);
  advance(g, 3);
  assert.equal(g.state, "over");
}
{
  const g = scene(),
    p = g.players[0],
    e = enemy(g, 60);
  e.attackIn = 0;
  g.enemyAttackIn = 0;
  advance(g, 0.06);
  assert(e.action, "Enemy should wind up before a hit");
  assert.equal(p.health, 100);
  advance(g, 0.4);
  assert(p.health < 100);
}
{
  const g = scene(),
    p = g.players[0],
    e = enemy(g, 400, 0, "willy");
  e.attackIn = 0;
  g.enemyAttackIn = 0;
  advance(g, 0.4);
  assert.equal(p.health, 100);
  assert.equal(g.projectiles.length, 0, "Gun must telegraph");
  advance(g, 0.8);
  assert(p.health < 100, "Gun should fire after warning");
}
{
  const g = scene(),
    p = g.players[0];
  g.projectiles.push({
    id: 999,
    kind: "bullet",
    owner: 99,
    x: p.x - 200,
    y: p.y,
    h: 112,
    vx: 620,
    life: 1,
  });
  advance(g, 0.3, { jump: true });
  assert.equal(p.health, 100, "Jump should dodge a bullet");
}
{
  const g = scene(),
    p = g.players[0];
  p.x = 470;
  advance(g, 0.02);
  assert(g.activeWave);
  assert.equal(g.enemies.length, 2);
  p.x = 2000;
  advance(g, 0.02);
  assert(p.x <= 1140, "Encounter must prevent skipping enemies");
  for (const e of g.enemies) hurt(g, e, 999, 1, 0, p.id, true);
  g.hitStop = 0;
  advance(g, 0.02);
  assert.equal(g.wave, 1);
  assert(!g.activeWave);
}
{
  const g = scene();
  for (let stage = 0; stage < 4; stage++) {
    g.wave = 3;
    g.players[0].x = MISSIONS[stage].length - 240;
    g.camera = MISSIONS[stage].length - 1200;
    advance(g, 0.02);
    assert.equal(g.state, stage === 3 ? "rescue" : "stageclear");
    advance(g, stage === 3 ? 5.7 : 3.2);
    assert.equal(g.state, stage === 3 ? "won" : "playing");
    if (stage < 3) assert.equal(g.mission, stage + 1);
  }
  assert(g.rescued);
  assert(g.score > 4000);
}
{
  const g = createGame({ mode: "coop", classic: true });
  g.mission = 3;
  g.wave = 3;
  g.camera = 1800;
  g.players.forEach((p, i) => {
    p.x = 2760 + i * 30;
    p.invuln = 0;
  });
  advance(g, 0.02);
  advance(g, 5.7);
  assert(g.duel);
  assert.equal(g.state, "playing");
  hurt(g, g.players[1], 999, 1, 0, 0, true);
  advance(g, 0.1);
  assert.equal(g.state, "won");
  assert.equal(g.winner, 0);
}
{
  const g = scene();
  g.state = "paused";
  advance(g, 1, { x: 1, punch: true });
  assert.equal(g.time, 0);
  assert.equal(g.players[0].x, 320);
}
// Drive and fight the complete campaign without teleporting, altering health, or skipping waves.

for (const difficulty of ["easy", "normal", "hard"]) {
  const g = createGame({ seed: 99, difficulty });
  let frames = 0;
  while (g.time < 600 && g.state !== "over" && g.state !== "won") {
    const p = g.players[0],
      e = g.enemies
        .filter((e) => !e.dead)
        .sort(
          (a, b) =>
            Math.hypot(a.x - p.x, (a.y - p.y) * 2) -
            Math.hypot(b.x - p.x, (b.y - p.y) * 2),
        )[0];
    let a = { x: 1, y: p.y < 635 ? 1 : 0 };
    if (e) {
      const dx = e.x - p.x,
        dy = e.y - p.y;
      a = {
        x: Math.abs(dx) > 130 ? Math.sign(dx) : 0,
        y: Math.abs(dy) > 12 ? Math.sign(dy) : 0,
        kick: Math.abs(dx) < 160 && Math.abs(dy) < 30,
        jump: p.h <= 0 && p.cool <= 0,
      };
      if (dx * p.dir < 0) a.x = Math.sign(dx);
    }
    for (const pit of g.hazards)
      if (
        Math.abs(p.x - pit.x) < pit.w / 2 + 110 &&
        Math.abs(p.y - pit.y) < pit.d / 2 + 50
      )
        a.y = p.y < pit.y ? -1 : 1;
    step(g, 1 / 120, [a]);
    frames++;
  }
  assert.equal(
    g.state,
    "won",
    difficulty + " campaign must be completable with physical movement/attacks",
  );
  assert(g.rescued);
  assert(g.players[0].lives > 0);
}

console.log(
  "PASS: Double Dragon directional/depth combat, combos, elbow, flying kick, grabs/knees/throws, weapons, food, lives, timer, AI telegraphs, gun dodge, encounter gates, four missions, rescue, classic duel, pause and physically played full campaigns at all three difficulties.",
);

for (const carrying of [false, true]) {
  const g = createGame(),
    p = g.players[0],
    x = p.x;
  g.items = [];
  if (carrying) {
    g.items.push({ id: 999, kind: "crate", x: p.x, y: p.y, h: 0 });
    pickup(g, p);
  }
  advance(g, 0.15, { x: 1 });
  assert(
    Math.abs(p.walk - (p.x - x) / 175) < 0.0001,
    "Stride phase must follow distance, including slower carrying",
  );
}
