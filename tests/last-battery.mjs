import assert from "node:assert/strict";
import {
  createGame,
  setTracers,
  TRACER_EVERY,
  startWave,
  skyAt,
  SKY,
  CYCLE,
  NIGHTFALL,
  award,
  MEDALS,
  MEDAL_SHOW,
  killTrooper,
  shootBomb,
  step,
  fire,
  spawnAircraft,
  SPRITE_SCALE,
  WRECK_PITCH,
  BARREL_SPREAD,
  LASER_REACH,
  laserBeam,
  collectCrate,
  destroyAircraft,
  spawnTrooper,
  pressure,
  wavePlan,
  leadAngle,
  autopilot,
  crateFor,
  CREW_REACH,
  COOLANT_TIME,
  WIRE_AT,
  CUT_TIME,
  SUPPLY_Y,
  muzzle,
  W,
  DIFFICULTY,
  POINTS,
  PIVOT,
  WALL,
  GROUND,
  ROOF,
  groundAt,
  MAX_ANGLE,
  BREACH_TIME,
  BAGS,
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

// Landed soldiers walk to the sandbags, no further, go prone and fire at the
// bunker; a full line sends its last arrival up with a grenade.
{
  const g = quiet();
  for (const x of [100, 160, 240, 300]) landed(g, x);
  landed(g, 1000);
  let rifles = 0;
  for (let t = 0; t < 30 && !g.breach; t += DT) {
    step(g, {}, DT);
    rifles += g.events.filter((e) => e === "rifle").length;
  }
  assert.equal(pressure(g, "left"), 4);
  assert.equal(pressure(g, "right"), 1);
  const left = g.troopers.filter((t) => t.side === "left").map((t) => t.x);
  assert(left.every((x) => x <= BAGS.left - 10), `nobody goes past the sandbags (${Math.max(...left).toFixed(0)} vs ${BAGS.left})`);
  assert(Math.max(...left) > BAGS.left - 20, "the front soldier lies right at the sandbags");
  const right = g.troopers.find((t) => t.side === "right");
  assert(right.x >= BAGS.right + 10, "on the right too");
  assert(rifles > 0, "soldiers at the sandbags fire at the bunker");
  assert(g.effects.some((e) => e.kind === "tracer") || rifles > 2);
  assert(g.breach && g.breach.side === "left", "four at the sandbags start the grenade attack");
  const thrower = g.troopers.find((t) => t.id === g.breach.thrower);
  assert(thrower.throwing && thrower.slot === 3, "the last to arrive is the one who throws");
  assert(g.events.includes("alarm") || g.breach.time < BREACH_TIME);
}

// The attack stops if the thrower or his line is hit before he throws; once
// the grenade is in the air, the bunker is lost.
{
  const line = (g, side) => {
    const sign = side === "left" ? -1 : 1;
    for (let i = 0; i < 4; i++) landed(g, BAGS[side] + sign * (12 + i * 26));
  };
  const g = quiet();
  line(g, "left");
  run(g, 1);
  assert(g.breach && !g.breach.grenade);
  g.troopers.find((t) => t.id === g.breach.thrower).dead = true;
  run(g, 0.1);
  assert.equal(g.breach, null, "killing the thrower stops the attack");
  assert.notEqual(g.phase, "over");

  const f = quiet();
  line(f, "left");
  run(f, 1);
  f.troopers.find((t) => t.slot === 0).dead = true;
  run(f, 0.1);
  assert.equal(f.breach, null, "breaking the line stops it too");

  const h = quiet();
  line(h, "right");
  let thrown = false;
  for (let t = 0; t < BREACH_TIME + 1 && h.phase !== "over"; t += DT) {
    step(h, {}, DT);
    if (h.breach?.grenade && !thrown) {
      thrown = true;
      // Too late: killing the whole line now does not stop the grenade.
      for (const t of h.troopers) t.dead = true;
    }
  }
  assert(thrown, "the grenade is thrown");
  assert.equal(h.phase, "over");
  assert.equal(h.cause, "overrun");
  assert(h.events.includes("grenadeBlast") || h.notice.includes("grenade"));

  const r = quiet("recruit");
  line(r, "left");
  run(r, 2);
  assert.equal(r.breach, null, "Recruit needs five at the sandbags");
}

// A soldier who lands on the bunker roof is shot by the crew.
{
  const g = quiet();
  const t = spawnTrooper(g, PIVOT.x - 10, ROOF - 0.2, 0, { state: "chute", vy: 50 });
  const before = g.score;
  step(g, {}, DT);
  assert(t.dead, "the crew shoot him");
  assert.equal(g.score, before + POINTS.trooper);
  assert(!g.troopers.some((o) => !o.dead && Math.abs(o.x - PIVOT.x) < BAGS.right - PIVOT.x - 10), "nobody stands inside the sandbags");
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

// Crates: armor, flak and coolant, delivered by landing by the bunker.
{
  const g = quiet();
  g.gun.armor = 1;
  g.gun.heat = 90;
  for (const kind of ["repair", "flak", "cool"]) {
    const c = { id: 99, kind, x: PIVOT.x + 20, y: 560, vy: 0, sway: 0 };
    g.crates.push(c);
    for (let i = 0; i < 600 && !c.dead; i++) step(g, {}, DT);
    assert(c.dead, `the ${kind} crate lands`);
  }
  assert.equal(g.gun.armor, 2);
  assert.equal(g.gun.flak, DIFFICULTY.regular.flak + 2);
  assert(g.gun.cool > 0);
  const heat = g.gun.heat;
  fire(g);
  assert.equal(g.gun.heat, heat, "coolant: shots add no heat");
  // Coolant lasts thirty seconds, counted from the first shot fired on it.
  const cooled = quiet();
  collectCrate(cooled, { kind: "cool", x: PIVOT.x, y: ROOF });
  assert.equal(cooled.gun.cool, COOLANT_TIME);
  assert(COOLANT_TIME >= 30);
  run(cooled, 10);
  assert.equal(cooled.gun.cool, COOLANT_TIME, "the clock waits for the first shot");
  cooled.gun.wait = 0;
  fire(cooled);
  run(cooled, 29);
  assert(cooled.gun.cool > 0, "still cooled 29 seconds after the first shot");
  cooled.gun.heat = 50;
  cooled.gun.wait = 0;
  fire(cooled);
  assert.equal(cooled.gun.heat, 50, "a shot at 29 seconds adds no heat");
  run(cooled, 1.5);
  assert.equal(cooled.gun.cool, 0, "it wears off thirty seconds after the first shot");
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
  assert(g.crates.length >= 1 && Math.abs(g.crates[0].x - PIVOT.x) < CREW_REACH - 20, "the drop is aimed at the bunker");
  // Left alone, every crate from a supply run lands within the crew's reach.
  const carried = g.crates.length + plane.crates.length;
  let collected = 0;
  for (let t = 0; t < 30 && (g.crates.length || plane.crates.length); t += DT) {
    step(g, {}, DT);
    collected += g.events.filter((e) => e === "powerup").length;
  }
  assert.equal(collected, carried, `every crate is collected when nobody shoots (${collected} of ${carried})`);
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

// Shooting a crate, or catching it in a flak burst, blows it apart: no perk.
{
  const g = quiet();
  const flakBefore = g.gun.flak;
  const c = { id: 7, kind: "flak", x: PIVOT.x, y: 320, vy: 0, sway: 0 };
  g.crates.push(c);
  g.gun.angle = 0;
  fire(g);
  run(g, 0.5);
  assert(c.dead, "the shot crate is destroyed");
  assert.equal(g.gun.flak, flakBefore, "a shot crate gives nothing");
  assert(g.events.includes("crateLost") || g.notice.includes("supplies are lost"));
  const laser = { id: 8, kind: "laser", x: PIVOT.x, y: 320, vy: 0, sway: 0 };
  g.crates.push(laser);
  g.gun.wait = 0;
  g.gun.flakWait = 0;
  g.gun.flak = 3;
  fire(g, true);
  run(g, 1);
  assert(laser.dead && !g.gun.laser, "a flak burst destroys a crate too, with no perk");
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
// A wreck that flies into the bunker's side burns at the foot of the wall, on
// the ground, not up on the roof; one that comes down on top burns up there.
for (const [y, roof] of [[ROOF + 40, false], [ROOF - 60, true]]) {
  const g = quiet();
  const a = spawnAircraft(g, "plane", { drops: [] });
  Object.assign(a, { x: roof ? PIVOT.x - 40 : PIVOT.x - 130, y, vx: roof ? 60 : 260 });
  destroyAircraft(g, a);
  const w = g.wrecks[0];
  for (let t = 0; t < 4 && !w.dead; t += DT) step(g, {}, DT);
  const fire = g.effects.find((e) => e.kind === "burn");
  assert.equal(fire.roof, roof, `burning on the ${roof ? "roof" : "ground"}`);
  assert.equal(fire.y, roof ? ROOF : groundAt(fire.x));
  if (!roof) assert(Math.abs(fire.x - PIVOT.x) >= 66, "clear of the wall");
}

// Downed helicopters stay upright: most spin about the mast, the rest sink
// level, and all of them come down slowly.
{
  let spun = 0,
    sank = 0;
  for (let seed = 1; seed <= 24; seed++) {
    const h = quiet();
    h.random = createGame({ seed }).random;
    const heli = spawnAircraft(h, "heli", { drops: [] });
    heli.x = 500;
    heli.y = 166;
    heli.vx = seed % 2 ? 90 : -90;
    destroyAircraft(h, heli);
    const w = h.wrecks[0];
    let t = 0;
    for (; t < 9 && !w.dead; t += DT) {
      step(h, {}, DT);
      assert(Math.abs(w.rot) < 0.2, `the helicopter never tumbles (${w.rot.toFixed(2)})`);
      assert(w.vy < 200, "it settles instead of dropping");
    }
    assert(w.dead && t > 2.5 && t < 5.5, `the helicopter takes a few seconds to come down (${t.toFixed(1)})`);
    assert(h.effects.some((e) => e.kind === "burn"), "its wreckage burns where it lands");
    if (w.spinTo) {
      spun++;
      assert(w.turn > 2 * Math.PI, `it spins right round (${w.turn.toFixed(1)})`);
    } else {
      sank++;
      assert.equal(w.turn, 0, "one that only lost power keeps its heading");
    }
  }
  assert(spun > sank && sank > 0, `most spin, some sink level (${spun}/${sank})`);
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

// Laser guidance: a rare crate; while it lasts, flying shells ride the beam.
{
  const g = quiet();
  let lasers = 0;
  for (let i = 0; i < 400; i++) if (crateFor(g) === "laser") lasers++;
  assert(lasers > 20 && lasers < 120, `laser crates are rare but do turn up (${lasers} of 400)`);
  g.gun.flak = 3;
  collectCrate(g, { kind: "laser", x: PIVOT.x, y: ROOF });
  assert.equal(g.gun.laser, true, "the crate switches the laser on");
  assert(g.events.includes("laserOn"));

  // Shells never change direction in flight, laser or not.
  const straight = (shell, steps = 40) => {
    const heading = Math.atan2(shell.vy, shell.vx);
    for (let i = 0; i < steps && !shell.dead; i++) {
      g.gun.angle += 0.01;
      step(g, {}, DT);
      assert.equal(Math.atan2(shell.vy, shell.vx), heading, "a shell keeps its course while the gun turns");
    }
  };
  // With the beam on empty sky there is no correction at all.
  g.gun.angle = 0;
  g.gun.barrel = 0;
  fire(g);
  const loose = g.shells.at(-1);
  assert(!loose.guided && loose.vx === 0, "with nothing lit, shells leave along the barrel");
  straight(loose);
  g.shells = [];

  // With the beam on a moving helicopter, the shell leaves leading it,
  // corrected by no more than the difficulty allows, then flies straight.
  const target = spawnAircraft(g, "heli", { drops: [] });
  target.x = PIVOT.x + Math.sin(0.3) * 420;
  target.y = PIVOT.y - Math.cos(0.3) * 420;
  target.vx = 120;
  g.gun.angle = 0.3;
  g.gun.wait = 0;
  assert.equal(laserBeam(g).hit, target, "the beam rests on the helicopter");
  fire(g);
  const shell = g.shells.at(-1),
    course = Math.atan2(shell.vx, -shell.vy);
  assert(shell.guided, "the lit target corrects the shot");
  assert(course > 0.3 && course <= 0.3 + g.rules.assist + 1e-9, `it leads the helicopter by a capped amount (${(course - 0.3).toFixed(3)} rad)`);
  assert(Math.abs(course - leadAngle(g, target.x, target.y, target.vx, 0)) < 0.02 || course - 0.3 === g.rules.assist, "the correction is the lead");
  straight(shell);
  target.dead = true;
  g.aircraft = [];
  g.shells = [];

  // Without the laser the same shot flies straight.
  const h = quiet();
  h.gun.angle = 0;
  fire(h);
  const plain = h.shells.at(-1);
  h.gun.angle = 0.35;
  for (let i = 0; i < 30; i++) step(h, {}, DT);
  assert(!plain.guided && plain.vx === 0, "without the laser shells fly straight");

  // It has no timer: it stays on until a bomb hits the bunker.
  run(g, 60);
  assert.equal(g.gun.laser, true, "the laser stays on with no hit");
  g.events = [];
  const bomb = { x: PIVOT.x, y: ROOF - 2, vx: 0, vy: 50 };
  g.bombs.push(bomb);
  for (let i = 0; i < 60 && !bomb.dead; i++) step(g, {}, DT);
  assert(bomb.dead, "the bomb lands on the bunker");
  assert.equal(g.gun.laser, false, "a hit on the bunker knocks the laser out");
  assert(g.events.includes("laserOff"));
  assert(/laser is knocked out/.test(g.notice?.text ?? g.notice ?? ""), "the notice says so");
  assert(["recruit", "regular", "veteran"].every((d, i, all) => i === 0 || DIFFICULTY[d].assist < DIFFICULTY[all[i - 1]].assist), "the correction is smaller on harder settings");
}

// The laser beam stops at the first solid thing in its path.
{
  const g = quiet();
  g.gun.angle = 0;
  let beam = laserBeam(g);
  assert.equal(beam.hit, null, "an empty sky lets the beam run to the edge");
  assert.equal(beam.length, LASER_REACH);
  const far = spawnAircraft(g, "heli", { drops: [] });
  far.x = PIVOT.x;
  far.y = 150;
  far.vx = 0;
  beam = laserBeam(g);
  assert.equal(beam.hit, far, "the beam stops at a helicopter");
  assert(Math.abs(beam.endY - (150 + far.h)) < 0.5, `it stops at the helicopter's underside (${beam.endY.toFixed(1)})`);
  const soldier = spawnTrooper(g, PIVOT.x, 400, 0, { state: "chute", vy: 0, phase: 0 });
  beam = laserBeam(g);
  assert.equal(beam.hit, soldier, "a paratrooper below the helicopter blocks the beam first");
  assert(beam.endY > 380 && beam.endY < 420, "it stops at the soldier, not his canopy above");
  soldier.x = PIVOT.x + 20;
  beam = laserBeam(g);
  assert.equal(beam.hit, soldier, "the wide canopy blocks the beam too");
  assert(beam.endY < 372, "it stops at the canopy");
  g.gun.angle = 0.8;
  assert.equal(laserBeam(g).hit, null, "aimed away, the beam passes them by");
}

// Barbed wire stays up until a soldier cuts through it, which takes him
// CUT_TIME; others wait behind him; kill him and the next starts over.
{
  const g = quiet();
  let wires = 0;
  for (let i = 0; i < 400; i++) if (crateFor(g) === "wire") wires++;
  assert(wires > 30, `wire crates turn up in the supply mix (${wires} of 400)`);
  collectCrate(g, { kind: "wire", x: PIVOT.x, y: ROOF });
  assert(g.wire.left.up && g.wire.right.up, "the crate strings wire on both slopes");
  run(g, 90);
  assert(g.wire.left.up && g.wire.right.up, "with nobody cutting, the wire stays up");

  const first = landed(g, PIVOT.x - WIRE_AT - 60),
    second = landed(g, PIVOT.x - WIRE_AT - 140),
    inside = landed(g, PIVOT.x - WIRE_AT + 60);
  let snips = 0,
    startedAt = null,
    t = 0;
  for (; t < 60 && g.wire.left.up; t += DT) {
    step(g, {}, DT);
    snips += g.events.filter((e) => e === "snip").length;
    if (first.state === "cutting" && startedAt === null) startedAt = t;
    for (const s of [first, second]) assert(s.x < PIVOT.x - WIRE_AT, "nobody passes standing wire");
    if (startedAt !== null) assert.equal(second.state === "cutting", false, "only one man cuts at a time");
  }
  assert(startedAt !== null, "the first soldier kneels at the wire to cut it");
  assert(Math.abs(t - startedAt - CUT_TIME) < 0.1, `cutting takes ${CUT_TIME} s (${(t - startedAt).toFixed(2)} s)`);
  assert.equal(second.state, "waiting", "the next man waits behind him");
  assert(snips > 20, "cutting makes snips");
  assert(!g.wire.left.up && g.wire.right.up, "only the left wire is cut");
  assert.notEqual(inside.state, "cutting", "a soldier inside the wire is not held up");
  run(g, 15);
  assert(first.x > PIVOT.x - WIRE_AT && second.x > PIVOT.x - WIRE_AT, "once it is cut, they all go through");

  // Kill the cutter and the next man starts from nothing.
  const h = quiet();
  collectCrate(h, { kind: "wire", x: PIVOT.x, y: ROOF });
  const a = landed(h, PIVOT.x + WIRE_AT + 60),
    b = landed(h, PIVOT.x + WIRE_AT + 140);
  run(h, 3);
  run(h, 20);
  assert(a.state === "cutting" && h.wire.right.cut > 15);
  a.dead = true;
  run(h, 1);
  assert.equal(b.state, "cutting", "the next man moves up and takes over");
  assert(h.wire.right.cut < 1, `and starts over (${h.wire.right.cut.toFixed(2)} s done)`);
  run(h, CUT_TIME - 2);
  assert(h.wire.right.up, "he needs the full time");
  run(h, 3);
  assert(!h.wire.right.up, "then the wire is cut");

  // A new crate restrings both sides.
  collectCrate(h, { kind: "wire", x: PIVOT.x, y: ROOF });
  assert(h.wire.right.up && h.wire.right.cut === 0, "a new wire crate puts up fresh wire");
}

// The sky turns: sunset, dusk, night, dawn and round again, steered so that
// full dark falls as a wave begins.
{
  const at = (c) => skyAt(c);
  assert.equal(at(SKY.start).dark, 0, "the battle opens in daylight");
  assert(at(SKY.start).sun > 0.5 && at(SKY.start).sun < 1, "with the sun past noon, going down");
  assert(at(SKY.day + SKY.dusk / 2).dark > 0.3 && at(SKY.day + SKY.dusk / 2).dark < 0.7, "dusk darkens gradually");
  assert.equal(at(NIGHTFALL + 10).dark, 1, "then night");
  assert(at(NIGHTFALL + 10).moon > 0 && at(NIGHTFALL + 10).moon < 1, "with the moon up");
  assert(at(NIGHTFALL + 10).sun < 0 || at(NIGHTFALL + 10).sun > 1, "and the sun down");
  assert.equal(at(CYCLE + 30).dark, 0, "the sun comes up again");
  assert.deepEqual(at(SKY.start + CYCLE), at(SKY.start + 2 * CYCLE), "and the cycle repeats");

  // In real battles, full dark lands at (or within a few seconds of) the
  // start of a wave, that wave is announced as a night wave, and day returns.
  for (const seed of [1, 2, 3, 4, 5]) {
    const g = createGame({ seed });
    let starts = [0],
      wave = 1,
      nightfalls = [],
      wasDark = false,
      nightWaves = [],
      dawn = false;
    while (g.phase !== "over" && g.time < 800) {
      step(g, autopilot(g, 1), DT);
      if (g.wave !== wave) {
        wave = g.wave;
        starts.push(g.time);
        if (g.nightWave) nightWaves.push(wave);
        if (g.nightWave) assert.match(g.notice, /at night.*Press T for tracers/, "a night wave recommends tracers");
        else assert.doesNotMatch(g.notice, /tracers/);
      }
      if (g.dark === 1 && !wasDark) nightfalls.push(g.time);
      if (nightfalls.length && g.dark === 0) dawn = true;
      wasDark = g.dark === 1;
    }
    assert(nightfalls.length >= 1, `seed ${seed}: night falls`);
    for (const t of nightfalls) {
      const lag = Math.min(...starts.filter((s) => s <= t + 1e-6).map((s) => t - s));
      assert(lag <= 6, `seed ${seed}: full dark ${lag.toFixed(1)} s after a wave began`);
    }
    assert(nightWaves.length >= 1 && nightWaves[0] >= 4 && nightWaves[0] <= 7, `seed ${seed}: first night wave is wave ${nightWaves[0]}`);
    if (g.time > nightfalls[0] + SKY.night + SKY.dawn + 5) assert(dawn, `seed ${seed}: day comes back`);
  }
}

// With tracers already on, a night wave does not suggest them.
{
  const g = quiet();
  setTracers(g, true);
  g.sky = NIGHTFALL + 10;
  startWave(g);
  assert(g.nightWave && /at night/.test(g.notice) && !/Press T/.test(g.notice), "no tracer tip when they are on");
}

// Medals: each is awarded once a battle and shown in turn.
{
  const g = quiet();
  award(g, "domino");
  award(g, "domino");
  award(g, "snipped");
  assert.deepEqual(g.medals, ["domino", "snipped"], "a medal is awarded once");
  assert.equal(g.events.filter((e) => e === "medal").length, 2);
  step(g, {}, DT);
  assert.equal(g.medal.id, "domino", "the first is shown");
  run(g, MEDAL_SHOW + 0.05);
  assert.equal(g.medal.id, "snipped", "then the next");
  run(g, MEDAL_SHOW + 0.05);
  assert.equal(g.medal, null);
  assert.equal(new Set(MEDALS.map((m) => m.id)).size, MEDALS.length, "medal ids are unique");
  // Medals already earned in earlier battles are kept, never awarded again.
  const veteran = createGame({ seed: 3, owned: ["domino"] });
  award(veteran, "domino");
  award(veteran, "snipped");
  assert.deepEqual(veteran.medals, ["snipped"], "an owned medal is not awarded again");
}
// Medals earned in the action.
{
  const has = (g, id) => g.medals.includes(id);
  // Flak Ace: only for a bomber brought down by flak.
  const g = quiet();
  const shelled = spawnAircraft(g, "bomber");
  destroyAircraft(g, shelled);
  assert(!has(g, "flak-ace"), "a bomber shot down by cannon earns nothing special");
  g.gun.angle = 0;
  const m = muzzle(g);
  const b = spawnAircraft(g, "bomber");
  Object.assign(b, { x: m.x, y: m.y - FLAK_FUSE, vx: 0 });
  fire(g, true);
  run(g, 1.5);
  assert(b.dead && has(g, "flak-ace"), "a bomber downed by flak earns Flak Ace");
  // Domino: three flattened by one falling soldier.
  const d = quiet();
  for (const dx of [-5, 0, 5]) landed(d, 110 + dx);
  const faller = spawnTrooper(d, 110, GROUND - 10);
  faller.state = "plummet";
  faller.vy = 200;
  run(d, 0.3);
  assert(has(d, "domino"), "three crushed at once earns Domino");
  const d2 = quiet();
  for (const dx of [-5, 5]) landed(d2, 110 + dx);
  const f2 = spawnTrooper(d2, 110, GROUND - 10);
  f2.state = "plummet";
  f2.vy = 200;
  run(d2, 0.3);
  assert(!has(d2, "domino"), "two is not enough");
  // Snipped: a soldier killed at the wire.
  const w = quiet();
  collectCrate(w, { kind: "wire", x: PIVOT.x, y: ROOF });
  const cutter = landed(w, PIVOT.x - WIRE_AT - 60);
  run(w, 4);
  assert.equal(cutter.state, "cutting");
  killTrooper(w, cutter, POINTS.trooper);
  assert(has(w, "snipped"), "killing the cutter earns Snipped");
  // Bomb Disposal: five bombs in a battle.
  const bd = quiet();
  for (let i = 0; i < 4; i++) shootBomb(bd, { x: 300, y: 300 });
  assert(!has(bd, "bomb-disposal"));
  shootBomb(bd, { x: 300, y: 300 });
  assert(has(bd, "bomb-disposal"), "the fifth bomb earns Bomb Disposal");
  // Special Delivery: three crates collected.
  const sd = quiet();
  collectCrate(sd, { kind: "flak", x: PIVOT.x, y: ROOF });
  collectCrate(sd, { kind: "repair", x: PIVOT.x, y: ROOF });
  assert(!has(sd, "special-delivery"));
  collectCrate(sd, { kind: "cool", x: PIVOT.x, y: ROOF });
  assert(has(sd, "special-delivery"), "the third crate earns Special Delivery");
}
// Medals earned by how a wave is held.
{
  const hold = (wave, setup = () => {}) => {
    const g = quiet();
    g.wave = wave - 1;
    startWave(g);
    g.supplyIn = Infinity;
    g.queue = [];
    setup(g);
    for (let t = 0; t < 10 && g.phase !== "intermission"; t += DT) step(g, {}, DT);
    assert.equal(g.phase, "intermission");
    return g.medals;
  };
  assert.deepEqual(hold(1), ["hold-the-line"], "wave 1 held cleanly: only Hold the Line");
  assert.deepEqual(hold(3).sort(), ["clean-sky", "cool-head", "hold-the-line"], "wave 3 held cleanly");
  const rough = hold(4, (g) => {
    g.nightWave = true;
    Object.assign(g.tally, { bombHits: 1, reached: 2, overheated: true, shots: 20, hits: 12 });
    g.gun.armor = 1;
  });
  assert.deepEqual(rough.sort(), ["last-plate", "marksman", "night-owl"], "a rough night wave, held on one plate with sharp shooting");
  const sloppy = hold(5, (g) => Object.assign(g.tally, { bombHits: 1, reached: 1, overheated: true, shots: 20, hits: 11 }));
  assert.deepEqual(sloppy, [], "55% accuracy is not Marksman");
  assert(hold(10).includes("ten-waves"), "holding wave 10 earns Ten Waves");
}

// Tracers: with them on, every third round is a tracer that lights its path
// but does no damage, passes through targets and is not counted as a shot.
{
  const g = quiet();
  g.gun.angle = 0;
  const shoot = () => {
    g.gun.wait = 0;
    g.gun.heat = 0;
    fire(g);
    return g.shells.at(-1);
  };
  assert(![1, 2, 3, 4].map(shoot).some((s) => s.tracer), "no tracers until they are switched on");
  setTracers(g, true);
  assert(g.events.includes("tracerSwitch"));
  const rounds = [1, 2, 3, 4, 5, 6].map(shoot);
  assert.deepEqual(rounds.map((s) => s.tracer), [false, false, true, false, false, true], `every ${TRACER_EVERY}rd round is a tracer`);
  assert.equal(g.stats.shots, 8, "tracers are not counted toward accuracy");
  assert(g.gun.heat > 0, "they still heat the barrels");
  setTracers(g, false);
  assert(!shoot().tracer && !shoot().tracer && !shoot().tracer, "and switched off, none");

  // A tracer stops against an aircraft in sparks, without harming it.
  const h = quiet();
  h.gun.angle = 0;
  setTracers(h, true);
  const m = muzzle(h);
  const heli = spawnAircraft(h, "heli");
  Object.assign(heli, { x: m.x, y: m.y - 200, vx: 0 });
  const hp = heli.hp;
  const tracerAt = (g) => {
    g.gun.round = TRACER_EVERY - 1;
    g.gun.wait = 0;
    fire(g);
    const t = g.shells.at(-1);
    assert(t.tracer);
    return t;
  };
  const t = tracerAt(h);
  for (let k = 0; k < 120 && !t.dead; k++) step(h, {}, DT);
  assert(t.dead && t.y > m.y - 260, "the tracer stops at the helicopter");
  assert(h.effects.some((e) => e.kind === "spark"), "it breaks up in sparks");
  run(h, 1);
  assert(!heli.dead && heli.hp === hp, "which is unharmed");
  assert.equal(h.stats.hits, 0, "a tracer hit is not counted");
  // An ordinary round from the same spot brings it down.
  h.gun.round = 0;
  h.gun.wait = 0;
  fire(h);
  run(h, 1);
  assert(heli.dead, "a real round does");

  // But a tracer still cuts a parachute and kills a soldier.
  const p = quiet();
  p.gun.angle = 0;
  setTracers(p, true);
  const pm = muzzle(p);
  // Off to one side, so the tracer meets the wide canopy but not his body.
  const chuted = spawnTrooper(p, pm.x + 15, pm.y - 160);
  chuted.state = "chute";
  chuted.vy = 0;
  tracerAt(p);
  run(p, 0.4);
  assert.equal(chuted.state, "plummet", "a tracer cuts a parachute");
  const q = quiet();
  q.gun.angle = 0;
  setTracers(q, true);
  const qm = muzzle(q);
  const falling = spawnTrooper(q, qm.x, qm.y - 160);
  falling.state = "plummet";
  falling.vy = 0;
  tracerAt(q);
  run(q, 0.4);
  assert(falling.dead, "and kills a soldier");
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

// Sprites: every sheet is there, with the frames art.mjs cuts from it.
{
  const { loadSprites } = await import("../dist/last-battery/art.mjs"),
    { readFile } = await import("node:fs/promises"),
    sizes = { heli: [540, 248 * 8], "heli-spin": [360 * 8, 166 * 9], "heli-rotor": [360, 60 * 12], bed: [192 * 8, 128 * 5], torch: [64 * 16, 128 * 2], plane: [540, 248 * 8], supply: [540, 248 * 8], bomber: [540, 248 * 3], bomb: [128 * 16, 128 * 8], loads: [160, 144 * 5], chutes: [280, 160 * 9], soldier: [192 * 8, 176 * 6] },
    seen = [];
  await loadSprites(async (url) => {
    const png = await readFile(url),
      name = url.pathname.match(/([\w-]+)\.(png|webp)$/)[1],
      // A PNG holds its size in its first chunk, a WebP with transparency in its VP8X header.
      size = png.toString("latin1", 12, 16) === "VP8X" ? [png.readUIntLE(24, 3) + 1, png.readUIntLE(27, 3) + 1] : [png.readUInt32BE(16), png.readUInt32BE(20)];
    assert.deepEqual(size, sizes[name], `${name} sprite sheet`);
    seen.push(name);
    return { width: size[0], height: size[1] };
  });
  assert.deepEqual(seen.sort(), Object.keys(sizes).sort());
  for (const kind of Object.keys(SPRITE_SCALE)) assert(seen.includes(kind), `${kind} has a sprite sheet`);
}

console.log("Last Battery rules: all checks passed.");
