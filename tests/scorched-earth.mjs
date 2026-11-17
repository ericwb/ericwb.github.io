import assert from "node:assert/strict";
import {
  createGame,
  beginRound,
  step,
  fire,
  current,
  adjust,
  maxPower,
  cycleWeapon,
  buy,
  sell,
  finishShopping,
  nextRound,
  damage,
  explode,
  circleEarth,
  groundAt,
  occupied,
  battery,
  energize,
  moveTank,
  computerTurn,
  solveAim,
  standings,
  retreat,
  defenseDone,
  W,
  H,
} from "../dist/scorched-earth/model.mjs";
import {
  WEAPONS,
  EQUIPMENT,
  CATALOG,
} from "../dist/scorched-earth/catalog.mjs";
function flat(options = {}) {
  const g = createGame({
    seed: 712,
    players: 2,
    humans: 2,
    rounds: 2,
    wind: 0,
    tunneling: false,
    ...options,
  });
  g.terrain.fill(0);
  g.surface.fill(280);
  for (let y = 280; y < H; y++) g.terrain.fill(1, y * W, (y + 1) * W);
  g.terrainVersion++;
  g.tanks.forEach((t, i) =>
    Object.assign(t, {
      x: 130 + i * 350,
      y: 280,
      energy: 100,
      alive: true,
      angle: i ? 135 : 45,
      power: 500,
    }),
  );
  g.active = 0;
  g.phase = "aim";
  g.order = [0, 1];
  g.dirty.clear();
  return g;
}
function until(g, predicate, limit = 12000) {
  let n = 0;
  while (!predicate(g) && n++ < limit) step(g, 1 / 120);
  assert(
    predicate(g),
    `Timed out: ${g.phase} / ${g.projectiles.length} shells, ${g.burrowers.length} burrowers, ${g.fires.length} fires, ${g.dirty.size} dirty columns`,
  );
  return n;
}
assert.equal(WEAPONS.length, 33);
assert.equal(EQUIPMENT.length, 15);
assert.deepEqual(
  [
    CATALOG.nuke.cost,
    CATALOG.nuke.bundle,
    CATALOG.mirv.count,
    CATALOG.death.count,
  ],
  [12000, 1, 5, 9],
);
{
  const g = createGame({ seed: 1 });
  assert.equal(g.tanks.length, 2);
  assert.equal(g.config.rounds, 10);
  assert.equal(g.config.cash, 0);
  assert.equal(g.phase, "aim");
  assert.equal(g.tanks[0].inventory.baby, Infinity);
  const many = createGame({ seed: 1, players: 10, humans: 10 });
  assert.equal(many.tanks.length, 10);
  assert(many.tanks.every((t) => t.human));
  assert(
    many.tanks.every((t) => t.x > 0 && t.x < W && occupied(many, t.x, t.y)),
  );
  assert.deepEqual(
    many.terrain,
    createGame({ seed: 1, players: 10, humans: 10 }).terrain,
  );
}
{
  const g = flat(),
    t = current(g);
  adjust(g, 999, 9999);
  assert.equal(t.angle, 180);
  assert.equal(t.power, 1000);
  damage(g, t, 35, 1);
  assert.equal(maxPower(t), 650);
  assert.equal(t.power, 650);
  t.inventory.battery = 2;
  assert(battery(g));
  assert.equal(t.energy, 75);
  assert.equal(t.inventory.battery, 1);
  t.inventory.missile = 1;
  cycleWeapon(g);
  assert.equal(t.weapon, "missile");
  assert(fire(g));
  assert.equal(t.inventory.missile, 0);
  assert.equal(t.weapon, "baby");
  assert(!fire(g));
  const x = g.projectiles[0].x;
  g.paused = true;
  step(g, 0.05);
  assert.equal(g.projectiles[0].x, x);
  g.paused = false;
  until(g, (z) => z.phase === "aim" || z.phase.endsWith("Over"));
  assert(g.projectiles.length === 0);
}
{
  const g = createGame({ seed: 4, cash: 50000, players: 3, humans: 2 });
  assert.equal(g.phase, "shop");
  const t = g.tanks[0];
  assert(buy(g, t, "babyNuke"));
  assert.equal(t.cash, 40000);
  assert.equal(t.inventory.babyNuke, 3);
  assert(sell(g, t, "babyNuke"));
  assert.equal(t.inventory.babyNuke, 2);
  assert.equal(t.cash, 41666);
  assert(!buy(g, t, "baby"));
  const stock = t.inventory.babyNuke;
  finishShopping(g);
  assert.equal(g.shopIndex, 1);
  finishShopping(g);
  assert.equal(g.round, 1);
  assert.equal(t.inventory.babyNuke, stock);
  assert(!buy(g, t, "nuke"));
}
{
  const g = flat(),
    old = groundAt(g, 320);
  explode(g, 320, 280, 50, 0);
  assert(!occupied(g, 320, 280));
  assert(groundAt(g, 320) > old);
  assert.equal(g.tanks[1].energy, 100);
  g.phase = "settle";
  until(g, (z) => z.phase === "aim");
  assert(groundAt(g, 320) > old);
  circleEarth(g, 320, 210, 35, true);
  assert(occupied(g, 320, 210));
  g.phase = "settle";
  g.quiet = 0;
  until(g, (z) => z.phase === "aim");
  assert(!occupied(g, 320, 210), "Floating dirt must settle by default");
  const suspended = flat({ suspend: 100 });
  circleEarth(suspended, 320, 150, 20, true);
  suspended.phase = "settle";
  until(suspended, (z) => z.phase === "aim");
  assert(occupied(suspended, 320, 150));
  suspended.active = 0;
  current(suspended).inventory.disrupter = 1;
  current(suspended).weapon = "disrupter";
  fire(suspended);
  until(suspended, (z) => z.phase === "aim");
  assert(!occupied(suspended, 320, 150), "Disrupter must drop suspended earth");
}
{
  for (const chute of [false, true]) {
    const g = flat(),
      t = g.tanks[1];
    t.inventory.parachute = chute ? 2 : 0;
    circleEarth(g, t.x, t.y + 15, 48);
    g.terrainOwner = 0;
    g.phase = "settle";
    until(g, (z) => z.phase === "aim" || z.phase.endsWith("Over"));
    assert(t.y > 300);
    if (chute) {
      assert.equal(t.energy, 100);
      assert.equal(t.inventory.parachute, 1);
    } else assert(t.energy < 100);
  }
}
{
  const g = flat();
  g.active = 1;
  const target = current(g);
  target.inventory.shield = 1;
  assert(energize(g, target, "shield"));
  damage(g, target, 70, 0);
  assert.equal(target.energy, 100);
  assert.equal(target.shield, 30);
  damage(g, target, 20, 1);
  assert.equal(target.energy, 80, "Your own shot bypasses your own shield");
  damage(g, target, 50, 0);
  assert.equal(target.energy, 60);
  target.inventory.super = 1;
  energize(g, target, "super");
  damage(g, target, 100, 0, "laser");
  assert.equal(target.energy, 60, "Super Mag must be immune to lasers");
}
{
  const g = flat(),
    t = current(g);
  t.inventory.fuel = 1;
  assert(moveTank(g, 1));
  assert.equal(t.x, 132);
  assert.equal(t.inventory.fuel, 0);
  assert(t.fuel < 10);
  for (let i = 0; i < 9; i++) moveTank(g, 1);
  assert(!moveTank(g, 1));
}
{
  for (const [weapon, count] of [
    ["mirv", 5],
    ["death", 9],
  ]) {
    const g = flat(),
      t = current(g);
    t.weapon = weapon;
    t.inventory[weapon] = 1;
    t.angle = 80;
    t.power = 350;
    fire(g);
    until(g, (z) => z.projectiles.length === count);
    assert(g.projectiles.every((p) => p.vy >= 0));
    assert(
      g.projectiles.every((p) => p.warheadRadius === CATALOG[weapon].radius),
    );
  }
  const g = flat(),
    t = current(g);
  t.weapon = "mirv";
  t.inventory.mirv = 1;
  t.angle = 30;
  t.power = 250;
  for (let x = 145; x < 180; x++)
    for (let y = 120; y < 280; y++) g.terrain[y * W + x] = 1;
  fire(g);
  until(g, (z) => !z.projectiles.length);
  assert(
    !g.events.some((e) => e.type === "explosion"),
    "MIRV must fizzle on an impact before apogee",
  );
}
{
  const g = flat(),
    t = current(g);
  t.weapon = "tracer";
  t.inventory.tracer = 1;
  const earth = g.terrain.slice();
  fire(g);
  until(g, (z) => z.phase === "aim");
  assert.deepEqual(g.terrain, earth);
  assert(g.tanks.every((t) => t.energy === 100));
  assert.equal(g.traces.length, 0);
  g.active = 0;
  t.weapon = "smoke";
  t.inventory.smoke = 1;
  fire(g);
  until(g, (z) => z.phase === "aim");
  assert(g.traces.length > 0);
  assert.equal(g.active, 1, "Tracers still cost a turn");
}
{
  const g = flat(),
    t = current(g);
  circleEarth(g, t.x, t.y - 12, 25, true);
  assert(occupied(g, t.x, t.y - 8));
  t.weapon = "riotCharge";
  t.inventory.riotCharge = 1;
  t.angle = 90;
  fire(g);
  assert(!occupied(g, t.x, t.y - 12));
  assert.equal(t.energy, 100);
}
{
  const g = flat(),
    t = current(g);
  t.angle = 0;
  t.weapon = "laser";
  t.inventory.laser = 1;
  t.inventory.battery = 5;
  t.charge = 5;
  fire(g);
  assert.equal(t.inventory.battery, 0);
  assert(g.tanks[1].energy < 100);
  assert(g.blasts.some((b) => b.kind === "laser"));
  const p = flat(),
    a = current(p);
  a.weapon = "plasma";
  a.inventory.plasma = 1;
  a.inventory.battery = 9;
  a.charge = 9;
  p.tanks[1].x = a.x + 25;
  fire(p);
  assert.equal(a.energy, 100);
  assert(p.tanks[1].energy < 100);
}
{
  for (const w of WEAPONS) {
    const g = flat({ cash: 0 }),
      t = current(g);
    t.inventory[w.id] = 2;
    t.weapon = w.id;
    t.power = 150;
    t.angle = 55;
    t.inventory.battery = 9;
    t.charge = 2;
    assert(fire(g), w.name);
    until(g, (z) => z.phase === "aim" || z.phase.endsWith("Over"));
    assert(
      g.tanks.every((o) => Number.isFinite(o.energy) && Number.isFinite(o.y)),
      w.name,
    );
    assert(g.projectiles.length === 0, w.name);
  }
}
{
  const g = flat(),
    t = current(g);
  t.inventory.vertical = 1;
  t.guide = "vertical";
  t.weapon = "mirv";
  t.inventory.mirv = 1;
  fire(g);
  assert.equal(
    t.inventory.vertical,
    1,
    "Incompatible guidance is not consumed",
  );
  const h = flat(),
    u = current(h);
  u.inventory.vertical = 1;
  u.guide = "vertical";
  u.target = 1;
  u.power = 650;
  fire(h);
  assert.equal(u.inventory.vertical, 0);
  assert.equal(u.guide, "none");
}
{
  for (const walls of [
    "none",
    "concrete",
    "padded",
    "rubber",
    "spring",
    "wrap",
  ]) {
    const g = flat({ walls }),
      t = current(g);
    t.x = 620;
    t.angle = 5;
    t.power = 900;
    fire(g);
    for (let n = 0; n < 20; n++) step(g, 1 / 120);
    const p = g.projectiles[0];
    if (walls === "wrap") assert(p.x < 100);
    if (["rubber", "spring", "padded"].includes(walls)) assert(p.vx < 0);
    until(g, (z) => z.phase === "aim" || z.phase.endsWith("Over"));
  }
}
{
  const g = flat({ rounds: 2 }),
    winner = g.tanks[0];
  g.active = 1;
  retreat(g);
  until(g, (z) => z.phase === "roundOver");
  assert.equal(winner.wins, 1);
  assert(winner.cash >= 5250);
  winner.inventory.nuke = 2;
  const oldcash = winner.cash;
  assert(nextRound(g));
  assert.equal(g.phase, "shop");
  finishShopping(g);
  finishShopping(g);
  assert.equal(g.round, 2);
  assert.equal(winner.inventory.nuke, 2);
  assert.equal(winner.cash, oldcash);
  assert(g.tanks.every((t) => t.energy === 100 && t.alive));
  g.active = 1;
  retreat(g);
  until(g, (z) => z.phase === "matchOver");
  assert.equal(standings(g)[0].id, 0);
}
{
  const g = flat(),
    t = g.tanks[0];
  t.auto = true;
  t.inventory.shield = 1;
  beginRound(g);
  assert.equal(g.phase, "defense");
  assert(energize(g, t, "shield"));
  assert(defenseDone(g));
  assert.equal(g.phase, "aim");
  assert.equal(t.shield, 100);
}
// Chassis choice survives round resets; only fixed emplacements lose fuel mobility.
{
  const g = createGame({
    players: 4,
    humans: 3,
    cash: 50000,
    tankTypes: ["classic", "emplacement", "invalid"],
  });
  assert.deepEqual(
    g.tanks.map((t) => t.tankType),
    ["classic", "emplacement", "battle", "emplacement"],
  );
  assert(buy(g, g.tanks[0], "fuel"));
  const cash = g.tanks[1].cash;
  assert(!buy(g, g.tanks[1], "fuel"));
  assert.equal(g.tanks[1].cash, cash);
  beginRound(g);
  assert.equal(g.tanks[0].tankType, "classic");
  assert.equal(g.tanks[1].tankType, "emplacement");
  g.active = 1;
  g.phase = "aim";
  g.tanks[1].inventory.fuel = 2;
  const x = g.tanks[1].x;
  assert(!moveTank(g, 1));
  assert.equal(g.tanks[1].x, x);
  assert.equal(g.tanks[1].inventory.fuel, 2);
  assert(g.tanks.every((t) => t.energy === 100 && maxPower(t) === 1000));
}
// Tosser learns from actual misses, not the wind-aware aiming solver.
{
  const first = (wind, shots = 0) => {
    const g = flat({ brain: "Tosser" });
    g.active = 0;
    g.wind = wind;
    const t = g.tanks[0];
    t.shotCount = shots;
    computerTurn(g, t);
    return { g, t };
  };
  const a = first(-200),
    b = first(200),
    veteran = first(-200, 50);
  assert.equal(a.t.angle, b.t.angle);
  assert.equal(
    a.t.power,
    b.t.power,
    "Tosser's opening guess cannot compensate for unseen wind",
  );
  assert.equal(
    a.t.power,
    veteran.t.power,
    "Past shots against other targets cannot grant perfect aim",
  );
  const g = a.g,
    t = a.t;
  until(g, (z) => z.phase !== "flight" && z.phase !== "settle");
  assert(t.tossAim.landing, "Tosser records the actual shell endpoint");
  assert(t.tossAim.observed, "A resolved shell produces an observation");
  const target = g.tanks[1],
    dir = Math.sign(target.x - t.x);
  // Controlled observations isolate the response to short/long shots.
  t.alive = true;
  target.alive = true;
  g.phase = "aim";
  g.active = 0;
  Object.assign(t.tossAim, {
    x: t.x,
    y: t.y,
    tx: target.x,
    ty: target.y,
    power: 450,
    increment: 150,
    sign: 0,
    landing: { x: target.x - dir * 100, y: target.y },
  });
  computerTurn(g, t);
  assert(t.power > 450, "A short shot increases power");
  const previous = t.power,
    increment = t.tossAim.increment;
  g.phase = "aim";
  g.active = 0;
  t.tossAim.landing = { x: target.x + dir * 100, y: target.y };
  computerTurn(g, t);
  assert(t.power < previous, "An overshoot decreases power");
  assert(
    t.tossAim.increment < increment,
    "Bracketing a target narrows the correction",
  );
  beginRound(g);
  assert.equal(t.tossAim, null, "A fresh landscape resets learned aim");
}
// Play actual ballistic matches, including the between-round economy, with no
// artificial damage or forced victories. The human test driver uses the same aim solver.
for (const options of [
  { players: 2, cash: 0 },
  { players: 4, cash: 50000 },
  { players: 6, cash: 20000, walls: "rubber" },
]) {
  const g = createGame({ seed: 991, rounds: 3, ...options });
  let ticks = 0;
  while (g.phase !== "matchOver" && ticks++ < 100000) {
    if (g.phase === "shop") {
      const t = g.tanks[g.shopIndex];
      if (t.cash > 1875) buy(g, t, "missile");
      finishShopping(g);
    } else if (g.phase === "roundOver") nextRound(g);
    else if (g.phase === "defense") defenseDone(g);
    else if (g.phase === "aim" && current(g).human) computerTurn(g);
    step(g, 1 / 60);
  }
  assert.equal(g.phase, "matchOver", JSON.stringify(options));
  assert.equal(g.round, 3);
  assert.equal(
    g.tanks.reduce((n, t) => n + t.wins, 0),
    3,
  );
  assert(g.tanks.every((t) => t.cash >= 0));
}
// Bedrock: with the dirt blasted away down to the floor, shells must still
// detonate at the bottom instead of tunneling through and vanishing.
for (const tunneling of [true, false]) {
  const g = createGame({ seed: 5, players: 2, humans: 2, wind: 0, tunneling });
  beginRound(g);
  const t = current(g),
    cx = Math.min(W - 20, t.x + 40);
  for (let x = cx - 6; x <= cx + 6; x++)
    for (let y = 0; y < H - 2; y++) g.terrain[y * W + x] = 0;
  t.weapon = "baby";
  fire(g);
  const p = g.projectiles[0];
  Object.assign(p, { x: cx, y: 40, vx: 0, vy: 300 });
  let exploded = false;
  for (let i = 0; i < 600 && g.phase === "flight"; i++) {
    step(g, 1 / 60);
    exploded ||= g.events.some((e) => e.type === "explosion");
  }
  assert(exploded, `shell explodes on bedrock (tunneling ${tunneling})`);
  assert(p.y <= H - 2, "shell never passes below the floor");
}
{
  const g = createGame({ seed: 6, players: 2, humans: 2, wind: 0 });
  beginRound(g);
  g.phase = "flight";
  const hogX = Math.round(W / 2);
  g.burrowers.push({ x: hogX, y: H - 6, vx: 0, vy: 400, age: 0, owner: 0, kind: "sandhog", life: 3.2 });
  g.events.length = 0;
  step(g, 1 / 30);
  assert.equal(g.burrowers.length, 0);
  assert(
    g.events.some((e) => e.type === "explosion"),
    "sandhog detonates when it reaches bedrock",
  );
}
// Talking tanks: deaths always speak, modes are respected, bubbles expire,
// and chatter draws from its own random stream so battles stay identical.
{
  const g = createGame({ seed: 77, players: 3, humans: 1, talk: "all" });
  beginRound(g);
  damage(g, g.tanks[1], 999, 0);
  assert.equal(g.speech.length, 1);
  assert.equal(g.speech[0].tank, 1);
  assert.equal(g.speech[0].kind, "death");
  assert(g.events.some((e) => e.type === "talk" && e.kind === "death"));
  for (let i = 0; i < 200; i++) step(g, 1 / 60);
  assert.equal(g.speech.length, 0, "speech bubbles expire");

  const quiet = createGame({ seed: 77, players: 3, humans: 1, talk: "off" });
  beginRound(quiet);
  damage(quiet, quiet.tanks[1], 999, 0);
  assert.equal(quiet.speech.length, 0);

  const cpuOnly = createGame({ seed: 77, players: 3, humans: 1, talk: "computers" });
  beginRound(cpuOnly);
  damage(cpuOnly, cpuOnly.tanks[0], 999, 1);
  damage(cpuOnly, cpuOnly.tanks[2], 999, 1);
  assert.deepEqual(cpuOnly.speech.map((s) => s.tank), [2]);

  assert.equal(createGame({ talk: "shout" }).config.talk, "all");

  const play = (talk) => {
    const b = createGame({ seed: 4242, players: 4, humans: 0, rounds: 1, talk });
    beginRound(b);
    let talked = 0;
    for (let i = 0; i < 6000 && b.phase !== "roundOver"; i++) {
      if (b.phase === "defense") defenseDone(b);
      step(b, 1 / 60);
      talked += b.events.splice(0).filter((e) => e.type === "talk").length;
    }
    return { seed: b.seed, energy: b.tanks.map((t) => t.energy), talked };
  };
  const loud = play("all"),
    silent = play("off");
  assert(loud.talked > 0, "CPU tanks chatter during a battle");
  assert.equal(silent.talked, 0);
  assert.equal(loud.seed, silent.seed, "talk never consumes battle randomness");
  assert.deepEqual(loud.energy, silent.energy);
}
console.log(
  "PASS: original catalog/prices, inventory economy, energy/power, all 33 weapon resolutions, destructible/added/suspended terrain, falls/parachutes, shield rules, batteries/fuel/guidance, MIRV apex split/fizzle, harmless tracers, lasers/plasma, walls, hotseat turns, auto defense, round progression, talking tanks and physically simulated full matches.",
);
