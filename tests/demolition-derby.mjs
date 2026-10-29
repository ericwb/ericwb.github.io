import assert from "node:assert/strict";
import {
  createGame,
  step,
  contact,
  hurt,
  aiInput,
  ARENA,
  TRACK,
  EVENTS,
  figurePoint,
  figureNearest,
  updateRVs,
  collideRVs,
  player,
  boardTrailer,
  trackPoint,
  trackAngle,
  updateLap,
  raceInput,
  trySnag,
  resolveSnags,
  updateDebris,
  selectVehicle,
  beginRound,
  vehicleTuning,
  loseWheel,
} from "../dist/demolition-derby/model.mjs";
function ticks(g, n, input = {}) {
  for (let i = 0; i < n; i++)
    step(g, 1 / 120, typeof input === "function" ? input(g) : input);
}
function solo() {
  const g = createGame();
  g.state = "playing";
  g.cars = g.cars.slice(0, 2);
  g.cars.forEach((c) => (c.vehicle = "sedan"));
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
  front.cars[0].health < side.cars[0].health,
  "Head-on damage should exceed side damage",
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
ticks(g, 180);
assert(g.cars.includes(wreck), "Wreck disappeared before the round ended");
const winningScore = g.score;
ticks(g, 150);
assert.equal(g.state, "countdown");
assert.equal(g.round, 2);
assert.equal(g.score, winningScore);
assert.equal(g.cars[0].health, 100);
assert.equal(g.cars[0].boost, 100);
assert.equal(g.cars.length, 7);
assert(g.cars.every((c) => c.alive));
assert.equal(g.skids.length, 0);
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

// Regression: sitting out the fight must draw deliberate pressure.
g = createGame({ seed: 43 });
g.state = "playing";
g.playerQuiet = 10;
g.dt = 1 / 120;
Object.assign(g.cars[0], { x: 180, y: 220 });
for (const c of g.cars.slice(1)) aiInput(g, c);
assert(
  g.cars.filter((c) => c.id !== 0 && c.target === 0).length >= 2,
  "Unengaged player needs active pursuers",
);
// A wreck between the rival and its target must cause a route around it.
g = solo();
g.dt = 1 / 120;
Object.assign(g.cars[0], { x: 700, y: 400 });
Object.assign(g.cars[1], { x: 350, y: 400, a: 0, target: 0, think: 999 });
g.cars.push({ ...g.cars[1], id: 2, x: 430, y: 400, alive: false });
assert(
  Math.abs(aiInput(g, g.cars[1]).steer) > 0.5,
  "AI drove straight into an intervening wreck",
);
for (const seed of [11, 43, 91]) {
  g = createGame({ seed });
  Object.assign(g.cars[0], { x: 180, y: 220, a: 0 });
  let waypoint = 1,
    lastHit = 0,
    previousHits = 0;
  const path = [
    [180, 220],
    [1020, 220],
    [1020, 610],
    [180, 610],
  ];
  for (let i = 0; i < 120 * 60 && g.state !== "finishing"; i++) {
    const p = g.cars[0],
      q = path[waypoint];
    if (Math.hypot(q[0] - p.x, q[1] - p.y) < 100) waypoint = (waypoint + 1) % 4;
    const error = Math.atan2(
      Math.sin(Math.atan2(q[1] - p.y, q[0] - p.x) - p.a),
      Math.cos(Math.atan2(q[1] - p.y, q[0] - p.x) - p.a),
    );
    step(g, 1 / 120, {
      throttle: 1,
      steer: Math.max(-1, Math.min(1, error * 1.8)),
      brake: Math.abs(error) > 1.2 && Math.hypot(p.vx, p.vy) > 145,
      boost: Math.abs(error) < 0.1,
    });
    if (g.hits > previousHits) {
      previousHits = g.hits;
      lastHit = g.elapsed;
    }
  }
  assert(g.hits >= 5, "Perimeter driver was ignored");
  assert(g.cars[0].health < 60, "Running laps avoided meaningful pressure");
  assert(g.elapsed - lastHit < 15, "Rivals abandoned their pursuit");
  console.log(
    `Perimeter evasion seed ${seed}: ${g.hits} impacts, ${Math.round(g.cars[0].health)}% body`,
  );
}
console.log(
  "PASS: anti-pileup routing, idle-player pursuit and sustained interception of a boosting perimeter driver",
);

const rear = solo();
hurt(rear, rear.cars[0], 30, { x: -1, y: 0 });
assert(
  rear.cars[0].health > front.cars[0].health + 20,
  "Rear-end ramming should protect the engine compared with head-on hits",
);
g = solo();
ticks(g, 50, { throttle: 1, boost: true, brake: true });
assert(
  g.effects.some((e) => e.kind === "dust"),
  "Wheels should throw dust",
);
assert(
  g.effects.some((e) => e.kind === "dirt"),
  "Slides and boost should throw dirt",
);
assert(
  g.skids.some((s) => s.fromX !== undefined),
  "Tracks should join between wheel positions",
);
assert(g.effects.length <= 650);
console.log(
  "PASS: front/rear impact damage, dust plumes, dirt particles and continuous tracks",
);

for (let round = 1; round <= 8; round++) {
  const fleet = createGame({ round, difficulty: "brutal" });
  assert.equal(fleet.eventName, EVENTS[round - 1].name);
  assert(
    fleet.cars.every((c) => EVENTS[round - 1].roster.includes(c.vehicle)),
    "Wrong vehicle class in event " + round,
  );
}
assert.deepEqual(
  createGame({ round: 1 }).cars.map((c) => [c.vehicle, c.color]),
  createGame({ round: 2 }).cars.map((c) => [c.vehicle, c.color]),
  "Oval must retain the full-size fleet",
);
const sedan = { x: 500, y: 400, a: 0, vehicle: "sedan" },
  truck = { ...sedan, vehicle: "boxtruck" },
  other = { x: 567, y: 400, a: 0 };
assert.equal(contact(sedan, other), null);
assert(contact(truck, other));
g = createGame();
g.state = "playing";
g.cars[0].alive = false;
g.cars[0].health = 0;
step(g, 0.01);
ticks(g, 330);
assert.equal(g.state, "over", "A loss should still end the run");
console.log(
  "PASS: class-specific rosters, repaired cars, cumulative score and defeat handling",
);

g = createGame({ round: 2 });
assert.equal(g.mode, "race");
g.state = "playing";
g.cars = g.cars.slice(0, 1);
step(g, 1 / 120);
assert.equal(
  g.state,
  "playing",
  "The last survivor must still finish five laps in a race",
);
const racer = g.cars[0];
racer.raceProgress = 0;
racer.raceAngle = Math.PI / 2;
for (let i = 1; i <= 101; i++) {
  const a = Math.PI / 2 + (i * Math.PI * 2) / 20;
  Object.assign(racer, trackPoint(a));
  updateLap(racer);
  if (i < 20) assert.equal(racer.laps, 0);
}
assert.equal(racer.laps, 5);
const progress = racer.raceProgress;
for (let i = 1; i <= 20; i++) {
  const a = Math.PI / 2 + ((101 - i) * Math.PI * 2) / 20;
  Object.assign(racer, trackPoint(a));
  updateLap(racer);
}
assert(racer.raceProgress < progress - 6, "Reverse driving increased progress");
g = createGame({ round: 2 });
g.state = "playing";
Object.assign(g.cars[0], { x: 600, y: 416, vx: 0, vy: 0 });
step(g, 1 / 120);
assert(
  Math.hypot(
    (g.cars[0].x - 600) / TRACK.innerX,
    (g.cars[0].y - 416) / TRACK.innerY,
  ) >= 1,
  "Infield allowed a shortcut",
);
for (const difficulty of ["rookie", "normal", "brutal"]) {
  g = createGame({ difficulty, round: 2 });
  for (let i = 0; i < 120 * 120 && g.state !== "finishing"; i++)
    step(g, 1 / 120, raceInput(g, g.cars[0]));
  assert.equal(g.state, "finishing");
  assert(g.winner !== null);
  assert(
    g.cars[g.winner].alive && g.cars[g.winner].laps >= 5,
    "Winner did not finish five laps while running",
  );
  console.log(
    `${difficulty} race: winner #${g.winner}, ${Math.round(g.elapsed)}s, ${Math.round(g.cars[g.winner].health)}% body`,
  );
}
g = createGame({ round: 2 });
g.state = "finishing";
g.winner = 0;
g.qualified = true;
g.placement = 1;
g.score = 4000;
ticks(g, 330);
assert.equal(g.round, 3);
assert.equal(g.mode, "derby");
assert.equal(g.state, "countdown");
assert.equal(g.score, 4000);
console.log(
  "PASS: five-lap survival race, reverse-lap protection, solid infield, full races at every level and alternating-round progression",
);

const straightA = trackPoint(0.1),
  straightB = trackPoint(0.5);
assert(
  Math.abs(straightA.y - straightB.y) < 1e-9 &&
    Math.abs(straightA.x - straightB.x) > 100,
  "Bottom straightaway is curved",
);
const L = 4 * TRACK.halfStraight + 2 * Math.PI * TRACK.lineY,
  topPhase =
    ((TRACK.halfStraight + Math.PI * TRACK.lineY + 100) / L) * Math.PI * 2;
const topA = trackPoint(topPhase),
  topB = trackPoint(topPhase + (200 / L) * Math.PI * 2);
assert(
  Math.abs(topA.y - topB.y) < 1e-9 && Math.abs(topA.x - topB.x) > 190,
  "Top straightaway is curved",
);
for (const phase of [0.1, 0.8, 1.5, 2.7, 3.5, 4.6, 5.8]) {
  const p = trackPoint(phase);
  assert(
    Math.abs(trackAngle(p) - phase) < 1e-8,
    "Track projection lost lap position",
  );
}
console.log(
  "PASS: two straightaways, stadium geometry and continuous lap coordinates",
);

// A complete tour stops at event eight, preserving score between events.
g = createGame();
let total = 0;
for (let round = 1; round <= 8; round++) {
  assert.equal(g.round, round);
  assert.equal(g.mode, EVENTS[round - 1].mode);
  g.state = "finishing";
  g.winner = 0;
  g.qualified = true;
  g.placement = 1;
  g.finishAge = 2.6;
  g.score += 100;
  total += 100;
  step(g, 0.02);
  if (round < 8) {
    assert.equal(g.state, "countdown");
    assert.equal(g.score, total);
  } else {
    assert.equal(g.state, "complete");
    assert.equal(g.round, 8);
    assert.equal(g.score, total + 5000);
    g.events = [];
    const frozen = JSON.stringify(g);
    ticks(g, 50);
    assert.equal(JSON.stringify(g), frozen);
  }
}
g = createGame({ round: 6 });
assert.equal(g.mode, "figure8");
assert(
  g.towing &&
    g.cars.every(
      (c) => ["pickup", "longpickup"].includes(c.vehicle) && c.rv.attached,
    ),
);
// Figure-eight progress follows the selected branch through a level crossing.
g = createGame({ round: 4 });
const f = g.cars[0];
f.raceAngle = 0;
f.raceProgress = 0;
for (let i = 1; i <= 601; i++) {
  Object.assign(f, figurePoint((i * Math.PI * 2) / 120));
  updateLap(f, g);
  if (i < 120) assert.equal(f.laps, 0);
}
assert.equal(f.laps, 5, "Five complete figure eights were not counted");
for (const round of [4, 6, 8]) {
  g = createGame({ round });
  for (let i = 0; i < 120 * 150 && g.state !== "finishing"; i++)
    step(g, 1 / 120, aiInput(g, player(g)));
  assert.equal(g.state, "finishing", "Special event never resolved: " + round);
  if (round === 6 && g.winner === null) {
    assert(
      !player(g).rv.attached || !player(g).alive,
      "Fragile camper failure must explain a DNF",
    );
    continue;
  }
  assert(
    g.winner !== null,
    "Special event ended before anyone reached its objective",
  );
  if (round === 4 || round === 6) {
    assert(g.cars[g.winner].laps >= 5);
    if (round === 6) assert(g.cars[g.winner].rv.attached);
  } else assert(g.cars[g.winner].finished && g.finishOrder.includes(g.winner));
  console.log(
    `Event ${round}: objective completed in ${Math.round(g.elapsed)}s`,
  );
}
// Parking requires boarding the moving bed and settling, not merely touching it.
g = createGame({ round: 8 });
g.state = "playing";
Object.assign(g.cars[0], {
  onTrailer: true,
  deckU: 0,
  deckV: 0,
  deckSpeed: 0,
  parked: 0,
});
ticks(g, 140, { brake: true });
assert.equal(g.winner, 0);
assert.equal(g.state, "finishing");
ticks(g, 330);
assert.equal(g.state, "complete");
assert.equal(g.round, 8);
g = createGame({ round: 8 });
g.state = "playing";
Object.assign(g.cars[0], {
  onTrailer: true,
  deckU: 0,
  deckV: 50,
  deckSpeed: 0,
  parked: 0,
});
step(g, 0.01);
assert(!g.cars[0].onTrailer);
assert.equal(g.cars[0].parked, 0);
assert.equal(g.state, "playing");
console.log(
  "PASS: complete eight-event tour, hard end after finale, RV towing and collision constraints, figure-eight circuits, moving trailer boarding/parking and falling off",
);

function boardingCase(oldU, oldV, u, v, a = 0) {
  const q = createGame({ round: 8 });
  q.rig.bed = { x: 600, y: 416, a: 0, length: 67, width: 29 };
  q.rig.previousBed = { ...q.rig.bed };
  const c = q.cars[0];
  Object.assign(c, {
    x: 600 + u,
    y: 416 + v,
    a,
    vx: 120 * Math.cos(a),
    vy: 120 * Math.sin(a),
    previousPose: { x: 600 + oldU, y: 416 + oldV, a },
  });
  boardTrailer(q, 1 / 30);
  return { q, c };
}
assert(
  boardingCase(-97, 0, -93, 0).c.onTrailer,
  "Aligned rear approach could not board",
);
for (const [ou, ov, u, v, a] of [
  [-70, 28, -64, 12, 0],
  [85, 0, 80, 0, Math.PI],
  [-97, 40, -93, 0, 0],
  [0, 45, 0, 20, -Math.PI / 2],
]) {
  const { q, c } = boardingCase(ou, ov, u, v, a);
  assert(!c.onTrailer, "Car boarded from a side/front corner");
  assert.equal(
    contact(c, { x: 600, y: 416, a: 0, collider: { length: 67, width: 29 } }),
    null,
    "Solid trailer edge allowed overlap",
  );
}
assert(
  TRACK.outerY - TRACK.innerY >= 190 && TRACK.figureHalfWidth * 2 >= 190,
  "Requested tracks were not widened",
);
console.log(
  "PASS: wider round 2/4/8 tracks, swept rear-ramp boarding, solid side/front edges and diagonal-entry rejection",
);

g = createGame({ round: 6 });
g.state = "playing";
g.cars = g.cars.slice(0, 2);
const tow = g.cars[0],
  otherTruck = g.cars[1];
Object.assign(tow, { x: 580, y: 400, a: 0 });
Object.assign(tow.rv, { x: 498, y: 400, a: 0, vx: 0, vy: 0 });
Object.assign(otherTruck, { x: 450, y: 400, a: 0, vx: 220, vy: 0 });
const camperHealth = tow.rv.health;
collideRVs(g, 1 / 120);
assert(
  tow.rv.health < camperHealth - 30,
  "A crossing vehicle failed to damage the camper",
);
const hitchForward = { x: Math.cos(tow.a), y: Math.sin(tow.a) },
  hitch = { x: tow.x - hitchForward.x * 46, y: tow.y - hitchForward.y * 46 };
assert(
  Math.abs(
    Math.hypot(hitch.x - tow.rv.x, hitch.y - tow.rv.y) - tow.rv.collider.length,
  ) < 0.01,
  "Tow bar detached after impact",
);
g = createGame({ round: 6 });
g.state = "playing";
g.cars[0].rv.attached = false;
step(g, 0.01);
assert.equal(g.state, "finishing");
assert.notEqual(g.winner, 0, "A truck without its camper won the race");
g = createGame({ round: 6 });
g.state = "finishing";
g.winner = 0;
g.qualified = true;
g.placement = 1;
ticks(g, 330);
assert.equal(g.round, 7);
assert.equal(g.mode, "derby");
assert(g.cars.every((c) => c.vehicle.startsWith("minivan")));
console.log(
  "PASS: round-six truck fleet, articulated RVs, camper impacts, tow-bar retention, lost-camper defeat and round-seven progression",
);

g = createGame({ round: 8 });
const leadPhase =
    (g.rig.phase - trackAngle(g.cars[0]) + Math.PI * 2) % (Math.PI * 2),
  leadDistance =
    (leadPhase / (Math.PI * 2)) *
    (4 * TRACK.halfStraight + 2 * Math.PI * TRACK.lineY);
assert(
  leadDistance > 900,
  "Round-eight trailer needs a substantial head start",
);
assert.equal(
  g.rig.speed,
  140,
  "Round-eight truck should maintain its faster towing speed",
);
console.log(
  `PASS: round-eight trailer starts ${Math.round(leadDistance)} track units ahead`,
);

// Podium progression and persistent damage mechanics.
for (const [survivors, qualified] of [
  [2, true],
  [3, false],
]) {
  const g = createGame();
  g.state = "playing";
  g.cars = g.cars.slice(0, survivors + 1);
  g.cars[0].alive = false;
  step(g, 0.01);
  assert.equal(g.placement, survivors + 1);
  assert.equal(g.qualified, qualified);
}
{
  const g = solo(),
    [a, b] = g.cars;
  a.x = 500;
  a.y = 400;
  a.a = 0;
  b.x = 560;
  b.y = 400;
  b.a = Math.PI;
  assert(trySnag(g, a, b, { x: 1, y: 0 }));
  resolveSnags(g, 0.1);
  assert.equal(g.snags.length, 1);
  a.vx = -100;
  b.vx = 100;
  resolveSnags(g, 0.1);
  assert.equal(g.snags.length, 0);
  assert(g.debris.some((d) => d.kind === "bumper"));
  assert(!a.bumpers[0] || !b.bumpers[0]);
  loseWheel(g, a, 0);
  assert(a.wheels[0] < 0);
  assert(g.debris.some((d) => d.kind === "wheel"));
  a.vx = 100;
  a.vy = 0;
  const angle = a.a;
  ticks(g, 15, { throttle: 1 });
  assert.notEqual(a.a, angle, "Missing wheel should pull steering");
}
for (const place of [2, 3]) {
  const g = createGame({ round: 2 });
  g.state = "playing";
  g.finishOrder = Array.from({ length: place - 1 }, (_, i) => i + 1);
  for (const id of g.finishOrder) {
    g.cars[id].finished = true;
    g.cars[id].retired = true;
  }
  g.cars[0].laps = 5;
  g.cars[0].raceProgress = 5 * Math.PI * 2 + 0.1;
  step(g, 0.001);
  assert.equal(g.placement, place);
  assert(g.qualified);
}
console.log(
  "PASS: podium advancement, breakable bumper snags, detached debris and missing-wheel handling",
);

for (const place of [1, 2, 3]) {
  const g = createGame();
  g.state = "finishing";
  g.qualified = true;
  g.placement = place;
  ticks(g, 330);
  assert.equal(g.round, 2);
  assert.equal(player(g).gridPosition, place);
  assert.equal(new Set(g.cars.map((c) => c.gridPosition)).size, g.cars.length);
  const ahead = g.cars.filter((c) => c.raceProgress > player(g).raceProgress);
  assert.equal(ahead.length, place - 1);
}
{
  const g = solo(),
    c = player(g);
  c.x = 400;
  c.y = 400;
  c.a = 0;
  c.vx = 180;
  c.vy = 0;
  const wheel = { kind: "wheel", x: 433, y: 400, vx: 0, vy: 0, a: 0, spin: 0 };
  g.debris.push(wheel);
  updateDebris(g, 1 / 120);
  assert(wheel.vx > 100);
  assert(c.vx < 180);
  const x = wheel.x;
  updateDebris(g, 0.1);
  assert(wheel.x > x);
  wheel.x = c.x;
  wheel.y = c.y;
  updateDebris(g, 0);
  assert(
    Math.hypot(wheel.x - c.x, wheel.y - c.y) > 20,
    "Wheel must be pushed out of car interior",
  );
}
assert.equal(TRACK.outerY - TRACK.innerY, 235);
assert.equal(TRACK.figureHalfWidth * 2, 220);
console.log(
  "PASS: prior placing sets next grid, wider tracks and loose tire collision impulses",
);

{
  const arena = solo();
  arena.cars[0].vx = 200;
  ticks(arena, 48, { throttle: -1 });
  assert(
    arena.cars[0].vx < -40,
    "Arena reverse should engage promptly from forward motion",
  );
  const race = createGame({ round: 2 });
  race.state = "playing";
  const p = player(race);
  p.x = 400;
  p.y = TRACK.y + TRACK.lineY;
  p.a = 0;
  p.vx = 200;
  p.vy = 0;
  race.cars = race.cars.slice(0, 1);
  ticks(race, 48, { throttle: -1 });
  assert(
    p.vx > arena.cars[0].vx + 40,
    "Race braking should retain its existing response",
  );
}
console.log("PASS: faster arena braking and reverse engagement");

for (let round = 1; round <= 8; round++) {
  const g = createGame({ round, selectionEnabled: true, startPlace: 3 });
  assert.equal(g.state, "selecting");
  const before = JSON.stringify(g);
  ticks(g, 30);
  assert.equal(JSON.stringify(g), before, "Garage must freeze world");
  assert(!selectVehicle(g, "schoolbus"));
  assert(!beginRound(g, "invalid"));
  for (const vehicle of EVENTS[round - 1].roster) {
    assert(selectVehicle(g, vehicle));
    assert.equal(player(g).vehicle, vehicle);
    if (g.towing) {
      const r = player(g).rv;
      assert(
        Math.hypot(r.x - player(g).x, r.y - player(g).y) >
          r.collider.length + 30,
      );
    }
  }
  assert(beginRound(g, EVENTS[round - 1].roster[0]));
  assert.equal(g.state, "countdown");
  assert(!selectVehicle(g, EVENTS[round - 1].roster[1]));
  if (round < 8) {
    g.state = "finishing";
    g.qualified = true;
    g.placement = 2;
    ticks(g, 330);
    assert.equal(g.state, "selecting");
    assert.equal(player(g).health, 100);
    if (g.mode !== "derby") assert.equal(player(g).gridPosition, 2);
  }
}
{
  const light = solo(),
    heavy = solo();
  light.cars[0].vehicle = "coupe";
  heavy.cars[0].vehicle = "woodwagon";
  ticks(light, 90, { throttle: 1 });
  ticks(heavy, 90, { throttle: 1 });
  assert(
    light.cars[0].vx > heavy.cars[0].vx + 20,
    "Speed and mass must affect acceleration",
  );
  hurt(light, light.cars[0], 20, { x: 1, y: 0 });
  hurt(heavy, heavy.cars[0], 20, { x: 1, y: 0 });
  assert(
    light.cars[0].health < heavy.cars[0].health,
    "Durability must affect damage",
  );
  assert(
    vehicleTuning(light.cars[0]).handling >
      vehicleTuning(heavy.cars[0]).handling,
  );
}
console.log(
  "PASS: all eight garage rosters, frozen selection, legal choices, camper repositioning, next-round selection and distinct driving stats",
);

{
  const g = solo(),
    p = player(g);
  p.x = ARENA.left + 31;
  p.y = 400;
  p.a = Math.PI;
  p.vx = -220;
  p.vy = 0;
  step(g, 0.04);
  assert(p.vx > 0, "Tire wall should rebound a car");
  assert(
    g.tireWall.some((t) => Math.hypot(t.vx, t.vy) > 1),
    "Impact should move tire stacks",
  );
  assert(
    !g.tireWall.some((t) => t.x > 1000 && Math.hypot(t.vx, t.vy) > 1),
    "Opposite wall should stay still",
  );
  ticks(g, 40);
  assert(
    g.tireWall.some((t) => Math.hypot(t.dx, t.dy) > 1),
    "Nearby tires should shuffle visibly",
  );
}
console.log("PASS: tire wall rebound and localized stack movement");

for (const round of [2, 4, 6, 8]) {
  const g = createGame({ round });
  assert(
    g.tireWall.length > 100,
    "Race circuit needs continuous tire boundaries",
  );
  if (g.mode === "figure8")
    assert(
      g.tireWall.every((t) => Math.hypot(t.x - 600, t.y - 416) > 125),
      "Figure-eight crossing must stay clear of tire walls",
    );
}
console.log("PASS: oval and figure-eight tire boundaries with open crossing");
