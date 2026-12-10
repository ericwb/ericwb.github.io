import assert from "node:assert/strict";
import {
  createGame,
  step,
  fire,
  spawnAircraft,
  WRECK_PITCH,
  BARREL_SPREAD,
  destroyAircraft,
  spawnTrooper,
  pressure,
  wavePlan,
  leadAngle,
  autopilot,
  crateFor,
  CREW_REACH,
  SUPPLY_Y,
  muzzle,
  W,
  DIFFICULTY,
  POINTS,
  PIVOT,
  WALL,
  GROUND,
  ROOF,
  MAX_ANGLE,
  BREACH_TIME,
  FLAK_FUSE,
  FLAK_SPEED,
  RESUME_HEAT,
} from "../dist/last-battery/model.mjs";

const DT = 1 / 120;
const run = (g, seconds, input = {}) => {
  for (let t = 0; t < seconds - 1e-9; t += DT) step(g, typeof input === "function" ? input(g) : input, DT);
};
// A quiet sky: nothing spawns unless a test puts it there.
function quiet(difficulty = "regular") {
  const g = createGame({ difficulty, seed: 3 });
  // One aircraft that never launches keeps the wave from ending.
  g.queue = ["heli"];
  g.spawnIn = 1e9;
  g.supplyIn = Infinity;
  g.events = [];
  return g;
}
function landed(g, x) {
  const t = spawnTrooper(g, x, GROUND - 0.2);
  t.state = "chute";
  t.vy = 50;
  step(g, {}, DT);
  return t;
}

// Waves grow: helicopters first, transports from wave 2, bombers from wave 3.
{
  assert.deepEqual([wavePlan(1).planes, wavePlan(1).bombers], [0, 0]);
  assert(wavePlan(2).planes > 0 && wavePlan(2).bombers === 0);
  assert(wavePlan(3).bombers > 0);
  assert(wavePlan(10).helis > wavePlan(1).helis);
  assert(wavePlan(10).gap < wavePlan(1).gap);
  const g = createGame();
  assert.equal(g.wave, 1);
  assert.equal(g.queue[0], "heli");
  assert.equal(g.queue.length, wavePlan(1).helis);
}

// The gun turns within its limits, and an absolute aim is approached at a bounded rate.
{
  const g = quiet();
  run(g, 3, { turn: 1 });
  assert.equal(g.gun.angle, MAX_ANGLE);
  run(g, 3, { turn: -1 });
  assert.equal(g.gun.angle, -MAX_ANGLE);
  step(g, { aim: 0.5 }, DT);
  assert(g.gun.angle < -MAX_ANGLE + 0.1, "aim is rate-limited");
  run(g, 2, { aim: 0.5 });
  assert(Math.abs(g.gun.angle - 0.5) < 1e-9);
}

// Fire rate, heat, overheating and recovery.
{
  const g = quiet();
  assert(fire(g));
  assert(!fire(g), "the breech needs a moment between shells");
  assert.equal(g.shells.length, 1);
  let shots = 1;
  for (let i = 0; i < 2000 && !g.gun.overheated; i++) {
    step(g, { fire: true }, DT);
    shots += g.events.filter((e) => e === "shot").length;
  }
  assert(g.gun.overheated, "sustained fire overheats the barrel");
  assert(shots >= 8 && shots <= 20, `overheated after ${shots} shots`);
  const before = g.stats.shots;
  run(g, 0.5, { fire: true });
  assert.equal(g.stats.shots, before, "an overheated gun cannot fire");
  run(g, 3);
  assert(!g.gun.overheated && g.gun.heat <= RESUME_HEAT);
  assert(fire(g));
}

// A shell aimed with leadAngle meets a crossing helicopter: 100 points and a wreck.
{
  const g = quiet();
  const a = spawnAircraft(g, "heli", { drops: [] });
  a.x = 300;
  a.vx = 120;
  a.y = 166;
  g.gun.angle = leadAngle(g, a.x, a.y, a.vx, 0);
  fire(g);
  run(g, 1);
  assert.equal(g.aircraft.length, 0);
  assert.equal(g.score, POINTS.heli);
  assert.equal(g.stats.aircraft, 1);
  assert(g.wrecks.length || g.effects.some((e) => e.kind === "boom"));
}

// Bombers take two hits.
{
  const g = quiet();
  const a = spawnAircraft(g, "bomber");
  a.x = PIVOT.x;
  a.vx = 0;
  a.bombAt = null;
  g.gun.angle = 0;
  fire(g);
  run(g, 0.6);
  assert.equal(g.aircraft.length, 1);
  assert.equal(g.aircraft[0].hp, 1);
  fire(g);
  run(g, 0.6);
  assert.equal(g.aircraft.length, 0);
  assert.equal(g.score, POINTS.bomber);
}

// Helicopters drop soldiers where planned; canopies open after a short freefall.
{
  const g = quiet();
  const a = spawnAircraft(g, "heli", { drops: [400] });
  a.x = 300;
  a.vx = 150;
  run(g, 0.8);
  assert.equal(g.troopers.length, 1);
  const t = g.troopers[0];
  assert(Math.abs(t.x - 400) < 30);
  assert.equal(t.state, "freefall");
  run(g, DIFFICULTY.regular.open[1] + 0.05);
  assert.equal(t.state, "chute");
  const vy = t.vy;
  run(g, 1);
  assert(Math.abs(t.vy - DIFFICULTY.regular.drift) < 2 && vy > t.vy, "the canopy slows the descent");
}

// Shooting the body kills the soldier; shooting the canopy drops him to his death.
{
  const g = quiet();
  // Off to one side: a shell from below clips the wide canopy but misses the body.
  const t = spawnTrooper(g, PIVOT.x + 14, 300, 0, { state: "chute", vy: 0, phase: 0 });
  t.vx = 0;
  g.rules = { ...g.rules, drift: 0 };
  g.gun.angle = 0;
  const m = muzzle(g);
  // Canopy hit: the chute is centred 42 px above the soldier.
  t.y = 330;
  fire(g);
  run(g, 0.4);
  assert.equal(t.state, "plummet");
  assert.equal(g.score, POINTS.chute);
  run(g, 3);
  assert.equal(g.troopers.length, 0, "a soldier without a canopy does not survive the landing");
  assert(m.y < PIVOT.y);
  const h = quiet();
  h.rules = { ...h.rules, drift: 0 };
  spawnTrooper(h, PIVOT.x, 330, 0, { state: "chute", vy: 0, phase: 0 });
  h.gun.angle = 0;
  fire(h);
  run(h, 0.4);
  assert.equal(h.troopers.length, 0);
  assert.equal(h.score, POINTS.trooper);
}

// A falling soldier crushes the ones who landed beneath him.
{
  const g = quiet();
  const a = landed(g, 200),
    b = landed(g, 205);
  assert.equal(a.state === "ground" || a.state === "wall", true);
  // Freeze the walkers by placing the falling body right above them.
  const faller = spawnTrooper(g, a.x, GROUND - 1, 0, { state: "plummet", vy: 400 });
  b.x = a.x + 6;
  step(g, {}, DT);
  assert(!g.troopers.includes(faller));
  assert.equal(g.troopers.length, 0);
  assert.equal(g.score, 2 * POINTS.crush);
  assert.equal(g.stats.crushed, 2);
}

// Landed soldiers walk to their side's wall and line up; the line drives the breach.
{
  const g = quiet();
  for (const x of [100, 160, 240, 300]) landed(g, x);
  landed(g, 1000);
  for (let t = 0; t < 30 && !g.breach; t += DT) step(g, {}, DT);
  assert.equal(pressure(g, "left"), 4);
  assert.equal(pressure(g, "right"), 1);
  const line = g.troopers.filter((t) => t.side === "left").map((t) => t.x).sort((p, q) => q - p);
  assert(line[0] < WALL.left && line[0] > WALL.left - 20);
  assert(g.breach && g.breach.side === "left", "four at the wall start a breach");
  assert(g.events.includes("alarm") || g.breach.time < BREACH_TIME);
}

// A breach is cancelled when the line is broken, and lost when the clock runs out.
{
  const g = quiet();
  for (const x of [WALL.left - 8, WALL.left - 21, WALL.left - 34, WALL.left - 47]) landed(g, x);
  run(g, 1);
  assert(g.breach);
  g.troopers[0].dead = true;
  run(g, 0.1);
  assert.equal(g.breach, null, "breach stopped");
  const h = quiet();
  for (const x of [WALL.right + 8, WALL.right + 21, WALL.right + 34, WALL.right + 47]) landed(h, x);
  run(h, BREACH_TIME + 1);
  assert.equal(h.phase, "over");
  assert.equal(h.cause, "overrun");
  const r = quiet("recruit");
  for (const x of [WALL.left - 8, WALL.left - 21, WALL.left - 34, WALL.left - 47]) landed(r, x);
  run(r, 2);
  assert.equal(r.breach, null, "Recruit needs five at the wall");
}

// Soldiers who land on the gun pit hop down beside the wall.
{
  const g = quiet();
  const t = spawnTrooper(g, PIVOT.x - 10, ROOF - 0.2, 0, { state: "chute", vy: 50 });
  step(g, {}, DT);
  assert(t.x < WALL.left && t.state !== "chute");
}

// Bombers aim at the gun; direct hits cost armor and too many destroy the battery.
{
  const g = quiet();
  g.bombs.push({ x: PIVOT.x, y: ROOF - 5, vx: 0, vy: 100 });
  const w = landed(g, WALL.left - 8);
  run(g, 0.2);
  assert.equal(g.gun.armor, DIFFICULTY.regular.armor - 1);
  assert(!g.troopers.includes(w), "the blast clears soldiers at the wall");
  for (let i = 0; i < 2; i++) {
    g.bombs.push({ x: PIVOT.x, y: ROOF - 5, vx: 0, vy: 100 });
    run(g, 0.2);
  }
  assert.equal(g.phase, "over");
  assert.equal(g.cause, "destroyed");
  const b = quiet();
  const a = spawnAircraft(b, "bomber");
  b.rules = { ...b.rules, bombError: 0 };
  run(b, 12);
  assert(b.gun.armor < DIFFICULTY.regular.armor || b.stats.aircraft, "an unopposed bomber hits the gun");
  void a;
}

// Shooting a bomb in the air scores and spares the gun.
{
  const g = quiet();
  g.bombs.push({ x: PIVOT.x, y: 300, vx: 0, vy: 0 });
  g.gun.angle = 0;
  fire(g);
  run(g, 0.4);
  assert.equal(g.bombs.length, 0);
  assert.equal(g.score, POINTS.bomb);
  assert.equal(g.gun.armor, DIFFICULTY.regular.armor);
}

// Flak bursts after its fuse and clears everything airborne in range.
{
  const g = quiet();
  const flakBefore = g.gun.flak;
  g.gun.angle = 0;
  const y = PIVOT.y - 58 - FLAK_FUSE;
  spawnTrooper(g, PIVOT.x + 40, y, 0, { state: "chute", vy: 0 });
  spawnTrooper(g, PIVOT.x - 50, y + 20, 0, { state: "chute", vy: 0 });
  g.rules = { ...g.rules, drift: 0 };
  assert(fire(g, true));
  assert.equal(g.gun.flak, flakBefore - 1);
  run(g, FLAK_FUSE / FLAK_SPEED + 0.05);
  assert.equal(g.troopers.length, 0);
  assert(g.events.includes("flakBurst") || g.effects.some((e) => e.kind === "flak"));
  g.gun.flak = 0;
  g.gun.flakWait = 0;
  assert(!fire(g, true), "no flak left");
}

// Crates: armor, flak and coolant.
{
  const g = quiet();
  g.gun.armor = 1;
  g.gun.heat = 90;
  for (const [kind, x] of [["repair", PIVOT.x], ["flak", PIVOT.x], ["cool", PIVOT.x]]) {
    g.crates.push({ id: 99, kind, x, y: 320, vy: 0, sway: 0 });
    g.gun.angle = 0;
    g.gun.wait = 0;
    g.gun.overheated = false;
    fire(g);
    run(g, 0.5);
  }
  assert.equal(g.gun.armor, 2);
  assert.equal(g.gun.flak, DIFFICULTY.regular.flak + 2);
  assert(g.gun.cool > 0);
  const heat = g.gun.heat;
  fire(g);
  assert.equal(g.gun.heat, heat, "coolant: shots add no heat");
}

// A cleared wave pays its bonus and the next one begins after a short pause.
{
  const g = createGame({ seed: 5 });
  g.queue = [];
  step(g, {}, DT);
  assert.equal(g.phase, "intermission");
  assert.equal(g.score, 250 + 100 * DIFFICULTY.regular.armor);
  run(g, 4);
  assert.equal(g.phase, "playing");
  assert.equal(g.wave, 2);
}

// Supplies come from a friendly plane, never from the enemy.
{
  for (let seed = 1; seed < 40; seed++) {
    const g = createGame({ seed });
    for (let i = 0; i < 6; i++) {
      const a = spawnAircraft(g, ["heli", "plane", "bomber"][i % 3]);
      assert.equal(a.crates.length, 0, "enemy aircraft carry no supplies");
      assert(!a.friendly);
    }
  }
  let flights = 0;
  for (let seed = 1; seed <= 40; seed++) if (createGame({ seed }).supplyIn < Infinity) flights++;
  assert(flights > 20 && flights < 40, `most waves get a supply flight (${flights}/40)`);
  const g = quiet();
  g.supplyIn = 0.001;
  step(g, {}, DT);
  const plane = g.aircraft.find((a) => a.kind === "supply");
  assert(plane && plane.friendly && plane.y === SUPPLY_Y && plane.crates.length >= 1);
  assert(g.events.includes("supplyInbound"));
  let dropped = false;
  for (let t = 0; t < 14 && !dropped; t += DT) {
    step(g, {}, DT);
    dropped = g.events.includes("crateDrop");
  }
  assert(dropped, "the supply plane drops its crate over the battlefield");
  assert(g.crates.length >= 1 && g.crates[0].x > 250 && g.crates[0].x < W - 250);
  // The demo gunner never targets the friendly plane.
  const d = quiet();
  const s = spawnAircraft(d, "supply");
  s.x = PIVOT.x;
  s.vx = 0;
  s.crates = [];
  run(d, 3, (g) => autopilot(g));
  assert.equal(d.stats.shots, 0);
}

// Shooting the supply plane is friendly fire: a penalty and no crate.
{
  const g = quiet();
  g.score = 800;
  const a = spawnAircraft(g, "supply");
  a.x = PIVOT.x;
  a.vx = 0;
  a.crates = [];
  g.gun.angle = 0;
  fire(g);
  run(g, 1);
  assert.equal(g.aircraft.length, 0);
  assert.equal(g.score, 800 + POINTS.friendly);
  assert.equal(g.stats.aircraft, 0, "friendly kills don't count");
  assert.equal(g.crates.length, 0);
  const poor = quiet();
  poor.score = 100;
  const b = spawnAircraft(poor, "supply");
  b.x = PIVOT.x;
  b.vx = 0;
  b.crates = [];
  poor.gun.angle = 0;
  fire(poor);
  run(poor, 1);
  assert.equal(poor.score, 0, "the score never goes negative");
}

// The crew collect crates that land near the bunker; the rest are lost.
{
  const g = quiet();
  g.gun.flak = 0;
  g.crates.push({ id: 1, kind: "flak", x: PIVOT.x + CREW_REACH - 10, y: GROUND - 12, vy: 0, sway: 0 });
  g.crates.push({ id: 2, kind: "repair", x: 150, y: GROUND - 12, vy: 0, sway: 0 });
  run(g, 0.5);
  assert.equal(g.crates.length, 0);
  assert.equal(g.gun.flak, 2, "the near crate was collected");
  assert.equal(g.gun.armor, DIFFICULTY.regular.armor);
  g.crates.push({ id: 3, kind: "flak", x: PIVOT.x + 10, y: ROOF - 12, vy: 0, sway: 0 });
  run(g, 0.5);
  assert.equal(g.gun.flak, 4, "a crate landing on the roof is collected");
  // Supplies favor what the battery lacks.
  const h = quiet();
  h.gun.armor = 1;
  let repairs = 0;
  for (let i = 0; i < 200; i++) if (crateFor(h) === "repair") repairs++;
  assert(repairs > 120, `damaged batteries mostly get armor (${repairs}/200)`);
}

// Downed planes keep flying their heading on fire, sinking fast with the nose
// easing down only slightly, and never flip end over end.
for (const kind of ["plane", "supply", "bomber"]) {
  const g = quiet();
  const a = spawnAircraft(g, kind, { drops: [] });
  a.x = 100;
  a.y = 90;
  a.vx = 260;
  a.crates = [];
  destroyAircraft(g, a);
  const w = g.wrecks[0];
  assert(w.airframe, `${kind} falls as an airframe`);
  assert(w.vx === a.vx, `the ${kind} wreck keeps its full speed when hit`);
  const start = w.vx;
  let flames = 0;
  for (let t = 0; t < 5 && !w.dead; t += DT) {
    step(g, {}, DT);
    assert(w.rot >= 0 && w.rot <= WRECK_PITCH + 1e-9, `the ${kind} noses down only slightly (${w.rot.toFixed(2)})`);
    if (w.t < 0.25) assert(w.rot < 0.08, `the ${kind} keeps flying level just after the hit (${w.rot.toFixed(2)})`);
    if (g.effects.some((e) => e.kind === "fire")) flames++;
    if (Math.abs(w.t - 1) < DT / 2) {
      assert(w.vx > start * 0.95, `the ${kind} still has its momentum a second later (${w.vx.toFixed(0)})`);
      assert(w.y - 90 < 70, `the ${kind} sinks, not drops like a brick (${(w.y - 90).toFixed(0)} px in 1 s)`);
    }
  }
  assert(w.dead, `the ${kind} hits the ground`);
  assert(w.x > 800, `momentum carries the ${kind} forward (${w.x.toFixed(0)})`);
  assert(flames > 120, `the ${kind} burns on the way down`);
  assert(g.effects.some((e) => e.kind === "burn"), `the ${kind} wreckage burns where it lands`);
  if (kind === "plane") assert(w.broken, "the transport's tank goes up on the way down");
}
{
  const h = quiet();
  const heli = spawnAircraft(h, "heli", { drops: [] });
  destroyAircraft(h, heli);
  assert(!h.wrecks[0].airframe, "helicopters still fall the old way");
}

// The twin barrels fire in turn, each shell leaving its own barrel's mouth.
{
  const g = quiet();
  g.gun.angle = 0.5;
  const left = muzzle(g, 0),
    right = muzzle(g, 1);
  assert(Math.abs(Math.hypot(right.x - left.x, right.y - left.y) - 2 * BARREL_SPREAD) < 1e-9, "the barrels sit side by side");
  const starts = [];
  for (let i = 0; i < 4; i++) {
    const expected = muzzle(g);
    assert(fire(g), "the gun fires");
    const shell = g.shells.at(-1);
    assert.deepEqual([shell.x, shell.y], [expected.x, expected.y], "the shell starts at the barrel's tip");
    starts.push(g.gun.flash[0] === 1 ? "left" : "right");
    g.gun.wait = 0;
    step(g, {}, 0.02);
  }
  assert.deepEqual(starts, ["left", "right", "left", "right"], "the barrels alternate");
  const tips = g.shells.map((s) => Math.round(s.x));
  assert.notEqual(tips[0], tips[1], "consecutive shells come from different barrels");
}

// Determinism, and full games: an idle gun falls early; the demo gunner holds for a while.
{
  const a = createGame({ seed: 42 }),
    b = createGame({ seed: 42 });
  run(a, 30, autopilot);
  run(b, 30, autopilot);
  assert.equal(a.score, b.score);
  assert.equal(a.troopers.length, b.troopers.length);
  for (const difficulty of Object.keys(DIFFICULTY)) {
    const idle = createGame({ difficulty, seed: 9 });
    let t = 0;
    while (idle.phase !== "over" && t < 400) {
      step(idle, {}, DT);
      t += DT;
    }
    assert.equal(idle.phase, "over", `${difficulty}: an unmanned gun falls`);
    assert(idle.wave <= 3);
    const demo = createGame({ difficulty, seed: 9 });
    run(demo, 120, autopilot);
    assert(demo.wave >= 3, `${difficulty}: the demo gunner reaches wave 3`);
    for (const t of demo.troopers) assert(Number.isFinite(t.x) && Number.isFinite(t.y));
    assert(demo.score > 0);
  }
}

console.log("Last Battery rules: all checks passed.");
