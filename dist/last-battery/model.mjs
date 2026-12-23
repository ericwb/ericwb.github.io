// Last Battery: rules and simulation. Pure, seeded and stepped at a fixed rate,
// so tests, the attract demo and the preview renderer all share it.
export const W = 1200,
  H = 800,
  // The plain far from the battery, and the hill it sits on: a flat top
  // around the bunker falling away in gentle slopes either side.
  GROUND = 720,
  HILL = 56,
  TOP = GROUND - HILL,
  HILL_FLAT = 150,
  HILL_SLOPE = 270,
  ROOF = TOP - 70,
  PIVOT = { x: 600, y: TOP - 94 },
  WALL = { left: 538, right: 662 },
  BARREL = 58,
  MAX_ANGLE = 1.36,
  TURN = 2.7,
  SHELL_SPEED = 960,
  FLAK_SPEED = 760,
  FLAK_FUSE = 440,
  FLAK_RADIUS = 92,
  FIRE_GAP = 0.11,
  FLAK_GAP = 0.55,
  HEAT_PER_SHOT = 13,
  HEAT_PER_FLAK = 22,
  COOLING = 40,
  RESUME_HEAT = 35,
  BREACH_TIME = 3,
  // Prone soldiers line up from the outer edge of the sandbags, this far apart.
  SLOT = 26,
  GRAVITY = 300;

export const DIFFICULTY = {
  recruit: { speed: 0.82, threshold: 5, armor: 4, open: [0.3, 0.8], drift: 44, bombError: 130, flak: 4, assist: 0.22 },
  regular: { speed: 1, threshold: 4, armor: 3, open: [0.35, 1], drift: 50, bombError: 75, flak: 3, assist: 0.16 },
  veteran: { speed: 1.2, threshold: 4, armor: 2, open: [0.5, 1.35], drift: 58, bombError: 35, flak: 2, assist: 0.1 },
};

export const POINTS = {
  heli: 100,
  plane: 150,
  bomber: 300,
  trooper: 25,
  chute: 40,
  crush: 50,
  bomb: 50,
  collateral: 25,
  friendly: -500,
};

// Aircraft are drawn to one scale: a light helicopter about two thirds the
// length of a four-engine transport, the bomber a little bigger again. Hit
// boxes (half-width w, half-height h) match the drawings at that scale.
export const SPRITE_SCALE = { heli: 0.85, plane: 1.3, supply: 1.3, bomber: 1.35 };
const KINDS = {
  heli: { w: 39, h: 15, hp: 1, base: 92, perWave: 6 },
  plane: { w: 75, h: 18, hp: 1, base: 225, perWave: 8 },
  bomber: { w: 84, h: 20, hp: 2, base: 175, perWave: 6 },
  // Your own side's supply plane: flies the top lane and must not be shot.
  supply: { w: 75, h: 18, hp: 1, base: 165, perWave: 0 },
};

// The furthest a burning plane noses down as it sinks: about 17 degrees.
export const WRECK_PITCH = 0.3;
// How long a coolant crate keeps the barrels from heating.
export const COOLANT_TIME = 30;
// Height of the ground (its y) at x: the hilltop near the bunker, the slopes,
// then the plain.
export function groundAt(x) {
  const d = Math.abs(x - PIVOT.x);
  if (d <= HILL_FLAT) return TOP;
  if (d >= HILL_FLAT + HILL_SLOPE) return GROUND;
  const k = (d - HILL_FLAT) / HILL_SLOPE;
  return TOP + HILL * k * k * (3 - 2 * k);
}

// Barbed wire: how far out on each slope it is strung (beyond where the line
// forms), and how long one soldier must work to cut through it. It stays up
// until he does; kill him and the next man starts over.
export const WIRE_AT = 300,
  WIRE_REACH = 34,
  CUT_TIME = 30;

// The sandbags reach this far out from the bunker walls; soldiers stop here.
export const BAGS = { left: WALL.left - 70, right: WALL.right + 70 };
// The last soldier to reach the line throws a grenade: it is in the air this
// long, and he spends the rest of the breach time winding up.
export const GRENADE_FLIGHT = 1;

export const SUPPLY_Y = 42,
  CREW_REACH = 95;

export const CRATES = {
  repair: "Armor plate restored",
  flak: "Two flak shells loaded",
  cool: "Coolant: no heat for 30 seconds",
  laser: "Laser guidance on until the bunker takes a hit",
  wire: "Barbed wire strung across both slopes",
};


export function rng(seed = 1) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function wavePlan(wave) {
  const helis = Math.min(20, 4 + wave * 2),
    planes = wave >= 2 ? Math.min(8, wave - 1) : 0,
    bombers = wave >= 3 ? Math.min(6, Math.floor((wave - 1) / 2)) : 0;
  return { helis, planes, bombers, gap: Math.max(0.85, 2.6 - wave * 0.16) };
}

// The sky turns on its own clock, in seconds: day (sunrise to sunset), dusk
// (sunset to full dark, the moon rising), night, then dawn, and round again.
// The battle opens in mid-afternoon. The clock's pace is nudged each wave so
// that full dark usually falls as a new wave begins; if it gets there early,
// deep dusk lingers until the next wave starts.
export const SKY = { day: 260, dusk: 60, night: 100, dawn: 40, start: 156 };
export const CYCLE = SKY.day + SKY.dusk + SKY.night + SKY.dawn,
  NIGHTFALL = SKY.day + SKY.dusk;
const LINGER = 4;
const smooth = (k) => k * k * (3 - 2 * k);

// Where the sky stands at a clock reading: how dark it is (0 to 1), and how
// far the sun and moon are along their arcs (0 rising, 1 setting; outside
// that range they are below the horizon).
export function skyAt(clock) {
  const c = ((clock % CYCLE) + CYCLE) % CYCLE,
    dawnAt = NIGHTFALL + SKY.night;
  const dark = c < SKY.day ? 0 : c < NIGHTFALL ? smooth((c - SKY.day) / SKY.dusk) : c < dawnAt ? 1 : 1 - smooth((c - dawnAt) / SKY.dawn);
  // The sun is up from 0 to SKY.day; it is shown a little either side so it
  // can sink behind (and climb from behind) the far range.
  const sun = c > CYCLE - 30 ? (c - CYCLE) / SKY.day : c / SKY.day,
    // The moon rises soon after sunset and sets soon after dawn.
    m = c < SKY.dawn ? c + CYCLE : c,
    moon = (m - (SKY.day + 10)) / (SKY.dusk + SKY.night + SKY.dawn + 20);
  return { clock: c, dark, sun, moon };
}

function expectedWave(g) {
  return g.queue.length * g.gap + 13.5;
}

// At each wave start, steer the sky so full dark lands on a wave start.
function alignSky(g) {
  const c = ((g.sky % CYCLE) + CYCLE) % CYCLE,
    edge = NIGHTFALL - LINGER;
  g.skyRate = 1;
  g.skyGo = false;
  if (c < NIGHTFALL) {
    const left = edge - c,
      e = expectedWave(g);
    if (left <= Math.max(LINGER, e * 0.3)) {
      // Close enough: let night fall over the first few seconds of this wave.
      g.skyGo = true;
      g.skyRate = Math.max(1, (NIGHTFALL - c) / 4);
    } else if (left < e) g.skyRate = Math.max(0.5, left / e);
  }
  g.nightWave = g.skyGo || (c >= NIGHTFALL && c < NIGHTFALL + SKY.night - 5);
}

// Medals, kept across battles by the page. Each has a name, how to earn it,
// and its ribbon colors.
export const MEDALS = [
  { id: "clean-sky", name: "Clean Sky", how: "Hold a wave from wave 3 on with no bomb hitting the gun", ribbon: ["#3a6fb0", "#e8e2cf"] },
  { id: "hold-the-line", name: "Hold the Line", how: "Hold a wave with no soldier reaching the sandbags", ribbon: ["#a33a32", "#e8e2cf"] },
  { id: "cool-head", name: "Cool Head", how: "Hold a wave from wave 3 on without overheating", ribbon: ["#4aa3b8", "#1f3e5a"] },
  { id: "last-plate", name: "Last Plate", how: "Hold a wave with only one armor plate left", ribbon: ["#5a5f66", "#c9a24a"] },
  { id: "marksman", name: "Marksman", how: "Hold a wave with 60% accuracy over at least 20 shots", ribbon: ["#2f6b3a", "#e8e2cf"] },
  { id: "night-owl", name: "Night Owl", how: "Hold a night wave", ribbon: ["#1a1d3d", "#c7c9e8"] },
  { id: "flak-ace", name: "Flak Ace", how: "Bring down a bomber with a flak shell", ribbon: ["#c06a2a", "#2b2b2b"] },
  { id: "domino", name: "Domino", how: "Flatten three soldiers with one falling soldier", ribbon: ["#6b4a8a", "#e8c86a"] },
  { id: "snipped", name: "Snipped", how: "Kill a soldier while he is cutting the wire", ribbon: ["#8a8f86", "#3c4529"] },
  { id: "bomb-disposal", name: "Bomb Disposal", how: "Shoot down five bombs in one battle", ribbon: ["#c9a24a", "#a33a32"] },
  { id: "special-delivery", name: "Special Delivery", how: "Collect three supply crates in one battle", ribbon: ["#6f7556", "#e8e2cf"] },
  { id: "ten-waves", name: "Ten Waves", how: "Hold wave 10", ribbon: ["#a33a32", "#c9a24a"] },
];

// Medals are achievements: once earned they are the player's for good. A
// battle is told which the player already holds (owned) and only awards,
// and announces, the others. Each new one is shown in turn for a few seconds.
export function award(g, id) {
  if (g.medals.includes(id) || g.owned.includes(id)) return;
  g.medals.push(id);
  g.medalQueue.push(id);
  g.events.push("medal");
}

export function createGame({ difficulty = "regular", seed = 1, owned = [] } = {}) {
  const d = DIFFICULTY[difficulty] ? difficulty : "regular";
  const g = {
    difficulty: d,
    rules: DIFFICULTY[d],
    random: rng(seed),
    phase: "playing",
    wave: 0,
    score: 0,
    time: 0,
    clock: 0,
    nextId: 1,
    gun: { angle: 0, heat: 0, overheated: false, wait: 0, flakWait: 0, armor: DIFFICULTY[d].armor, flak: DIFFICULTY[d].flak, recoil: [0, 0], flash: [0, 0], barrel: 0, cool: 0, laser: false, hurt: 0, tracers: false, round: 0 },
    shells: [],
    aircraft: [],
    troopers: [],
    bombs: [],
    crates: [],
    wrecks: [],
    effects: [],
    debris: [],
    queue: [],
    spawnIn: 1.2,
    supplyIn: Infinity,
    breach: null,
    wire: null,
    intermission: 0,
    bonus: 0,
    cause: null,
    overClock: 0,
    events: [],
    notice: "",
    stats: { shots: 0, hits: 0, aircraft: 0, troopers: 0, crushed: 0, landed: 0, bombs: 0, crates: 0 },
    // This wave's record, for the medals.
    tally: null,
    owned: [...owned],
    medals: [],
    medalQueue: [],
    medal: null,
    sky: SKY.start,
    skyRate: 1,
    skyGo: false,
    nightWave: false,
    dark: 0,
    // Extra width shown beyond each side of the battlefield (a wide full
    // screen). Aircraft enter and leave beyond it, so none pop in or out of
    // view. Set by the page; 0 in a normal window.
    pad: 0,
    padTop: 0,
  };
  startWave(g);
  return g;
}

function between(g, a, b) {
  return a + (b - a) * g.random();
}

function say(g, text) {
  g.notice = text;
}

export function startWave(g) {
  g.wave++;
  g.tally = { bombHits: 0, reached: 0, overheated: false, shots: 0, hits: 0 };
  const plan = wavePlan(g.wave),
    queue = [
      ...Array(plan.helis).fill("heli"),
      ...Array(plan.planes).fill("plane"),
      ...Array(plan.bombers).fill("bomber"),
    ];
  // Shuffle, but open each wave with a helicopter so the first threat is readable.
  for (let i = queue.length - 1; i > 0; i--) {
    const j = Math.floor(g.random() * (i + 1));
    [queue[i], queue[j]] = [queue[j], queue[i]];
  }
  const first = queue.indexOf("heli");
  if (first > 0) [queue[0], queue[first]] = [queue[first], queue[0]];
  g.queue = queue;
  g.gap = plan.gap;
  g.spawnIn = 1.4;
  // Most waves, a friendly supply plane flies over partway through.
  g.supplyIn = g.random() < 0.75 ? between(g, 6, 6 + queue.length * plan.gap * 0.6) : Infinity;
  g.phase = "playing";
  alignSky(g);
  g.waveAt = g.time;
  g.events.push("wave");
  // A wave that opens in the dark comes with a nudge to load tracers.
  const tip = g.nightWave && !g.gun.tracers ? " Press T for tracers." : "";
  say(g, `Wave ${g.wave}${g.nightWave ? ", at night" : ""}: ${plan.helis} helicopters${plan.planes ? `, ${plan.planes} transports` : ""}${plan.bombers ? `, ${plan.bombers} bombers` : ""} inbound.${tip}`);
}

export function spawnAircraft(g, kind, extra = {}) {
  const k = KINDS[kind],
    dir = g.random() < 0.5 ? 1 : -1,
    speed = (k.base + g.wave * k.perWave) * g.rules.speed * between(g, 0.9, 1.12),
    y = kind === "heli" ? [112, 166, 220][Math.floor(g.random() * 3)] : kind === "plane" ? between(g, 78, 104) : kind === "supply" ? SUPPLY_Y : 66,
    a = {
      id: g.nextId++,
      kind,
      x: dir > 0 ? -90 - (g.pad ?? 0) : W + 90 + (g.pad ?? 0),
      y,
      vx: dir * speed,
      hp: k.hp,
      w: k.w,
      h: k.h,
      drops: [],
      crates: [],
      friendly: kind === "supply",
      bombAt: null,
      hit: 0,
      ...extra,
    };
  if (kind === "heli") {
    const r = g.random(),
      count = g.wave === 1 ? (r < 0.25 ? 0 : r < 0.85 ? 1 : 2) : r < 0.15 ? 0 : r < 0.6 ? 1 : r < 0.92 ? 2 : 3;
    for (let i = 0; i < count; i++) a.drops.push(between(g, 70, W - 70));
  }
  if (kind === "supply") {
    // The drop is aimed at the bunker so that a crate left alone lands where
    // the crew can fetch it.
    const count = g.wave >= 4 && g.random() < 0.4 ? 2 : 1,
      start = PIVOT.x - dir * (count - 1) * 30 + between(g, -25, 25);
    for (let i = 0; i < count; i++) a.crates.push({ x: start + i * dir * 60, kind: crateFor(g) });
    a.crates.sort((p, q) => (p.x - q.x) * dir);
  }
  if (kind === "plane") {
    const start = between(g, 140, W - 140),
      stick = 2 + Math.floor(g.random() * (g.wave > 4 ? 3 : 2));
    for (let i = 0; i < stick; i++) a.drops.push(start + i * dir * 34);
  }
  if (kind === "bomber") {
    // Release so the bomb lands on the gun, give or take the crew's error.
    const fall = Math.sqrt((2 * (ROOF - y - 10)) / GRAVITY);
    a.bombAt = PIVOT.x - a.vx * fall + between(g, -1, 1) * g.rules.bombError;
  }
  if (extra.drops) a.drops = extra.drops;
  a.drops.sort((p, q) => (p - q) * dir);
  g.aircraft.push(a);
  return a;
}

// Supplies favor what the battery is short of.
export function crateFor(g) {
  const gun = g.gun,
    r = g.random();
  if (gun.armor < g.rules.armor && r < 0.6) return "repair";
  if (gun.flak <= 1 && r < 0.8) return "flak";
  // Laser guidance is the rare prize.
  if (g.random() < 0.18) return "laser";
  return ["repair", "flak", "cool", "wire"][Math.floor(g.random() * 4)];
}

export function spawnTrooper(g, x, y, vx = 0, extra = {}) {
  const t = {
    id: g.nextId++,
    x,
    y,
    vx,
    vy: 30,
    state: "freefall",
    openIn: between(g, ...g.rules.open),
    phase: g.random() * 6,
    walk: 0,
    ...extra,
  };
  g.troopers.push(t);
  return t;
}

// The twin barrels sit this far either side of the gun's centre line.
export const BARREL_SPREAD = 6;

// The tip of one barrel (0 left, 1 right; the one due to fire by default).
export function muzzle(g, barrel = g.gun.barrel) {
  const a = g.gun.angle,
    off = barrel ? BARREL_SPREAD : -BARREL_SPREAD;
  return { x: PIVOT.x + Math.cos(a) * off + Math.sin(a) * BARREL, y: PIVOT.y + Math.sin(a) * off - Math.cos(a) * BARREL };
}

// Fire control: with the laser on a target at the moment of firing, the shell
// leaves on a course that leads it, corrected by no more than the difficulty
// allows. Without a lit target there is no correction.
export function laserLead(g, speed = SHELL_SPEED) {
  if (!g.gun.laser) return 0;
  const hit = laserBeam(g).hit;
  if (!hit) return 0;
  const lead = leadAngle(g, hit.x, hit.y, hit.vx ?? 0, hit.vy ?? 0, speed) - g.gun.angle,
    most = g.rules.assist;
  return Math.max(-most, Math.min(most, lead));
}

// Tracers: with them switched on, every third cannon round is a tracer. It
// burns bright all the way and lights its path, but carries no charge: it
// stops against an aircraft, bomb or crate in a shower of sparks without
// harming it. It can still kill a soldier or cut his parachute. Ordinary
// shells glow only as they leave the barrel.
export const TRACER_EVERY = 3;
export function setTracers(g, on = !g.gun.tracers) {
  g.gun.tracers = on;
  g.gun.round = 0;
  g.events.push("tracerSwitch");
  say(g, on ? "Tracers on: every third round lights its path, but cannot harm aircraft." : "Tracers off.");
}

export function fire(g, flak = false) {
  const gun = g.gun;
  if (g.phase === "over" || gun.overheated) return false;
  if (flak ? gun.flakWait > 0 || gun.flak <= 0 : gun.wait > 0) return false;
  const m = muzzle(g),
    speed = flak ? FLAK_SPEED : SHELL_SPEED,
    course = gun.angle + laserLead(g, speed);
  // Shells always fly dead straight once fired.
  const tracer = !flak && gun.tracers && ++gun.round % TRACER_EVERY === 0;
  g.shells.push({ x: m.x, y: m.y, vx: Math.sin(course) * speed, vy: -Math.cos(course) * speed, flak, tracer, age: 0, travel: 0, guided: course !== gun.angle });
  if (flak) {
    gun.flak--;
    gun.flakWait = FLAK_GAP;
  } else {
    // Tracers are not counted toward accuracy: they cannot hit.
    if (!tracer) {
      g.stats.shots++;
      g.tally.shots++;
    }
    gun.wait = FIRE_GAP;
  }
  // The barrels take turns: this one recoils and flashes, the other fires next.
  gun.recoil[gun.barrel] = 1;
  gun.flash[gun.barrel] = 1;
  gun.barrel = 1 - gun.barrel;
  if (gun.cool > 0) gun.coolRunning = true;
  else gun.heat += flak ? HEAT_PER_FLAK : HEAT_PER_SHOT;
  if (gun.heat >= 100) {
    gun.heat = 100;
    gun.overheated = true;
    g.tally.overheated = true;
    g.events.push("overheat");
    say(g, "Barrel overheated. Let it cool.");
  }
  g.events.push(flak ? "flak" : "shot");
  return true;
}

function effect(g, kind, x, y, r = 30, life = 0.6) {
  g.effects.push({ kind, x, y, r, t: 0, life });
}

function burst(g, x, y, n, colors, speed = 160) {
  for (let i = 0; i < n; i++) {
    const a = g.random() * Math.PI * 2,
      s = speed * (0.3 + g.random());
    g.debris.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, life: 0.6 + g.random() * 0.8, t: 0, color: colors[i % colors.length], size: 2 + g.random() * 3 });
  }
}

function airborne(t) {
  return t.state === "freefall" || t.state === "chute" || t.state === "plummet";
}

export function killTrooper(g, t, points = 0, cause = "trooper") {
  if (t.dead) return;
  t.dead = true;
  g.score += points;
  g.stats.troopers++;
  if (cause === "crush" || cause === "collateral") g.stats.crushed++;
  if (t.state === "cutting") award(g, "snipped");
  burst(g, t.x, t.y - 6, 6, ["#5b6b3f", "#3c4529", "#b0423a"], 90);
}

function blast(g, x, y, radius, { air = true, ground = true, points = POINTS.collateral, source = "blast" } = {}) {
  let killed = 0;
  for (const t of g.troopers) {
    if (t.dead) continue;
    const onGround = !airborne(t);
    if ((onGround && !ground) || (!onGround && !air)) continue;
    if (Math.hypot(t.x - x, t.y - 8 - y) <= radius) {
      killTrooper(g, t, onGround ? points : POINTS.trooper, onGround ? "collateral" : "trooper");
      killed++;
    }
  }
  if (air) {
    for (const a of g.aircraft) if (!a.dead && Math.hypot(a.x - x, a.y - y) <= radius + a.w * 0.4) destroyAircraft(g, a, source);
    for (const b of g.bombs) if (!b.dead && Math.hypot(b.x - x, b.y - y) <= radius) shootBomb(g, b);
    for (const c of g.crates) if (!c.dead && Math.hypot(c.x - x, c.y - y) <= radius) destroyCrate(g, c);
  }
  if (killed && source !== "flak") g.events.push("crush");
  return killed;
}

export function destroyAircraft(g, a, by = "shell") {
  if (a.dead) return;
  a.dead = true;
  if (a.kind === "bomber" && by === "flak") award(g, "flak-ace");
  if (a.friendly) {
    g.score = Math.max(0, g.score + POINTS.friendly);
    g.events.push("friendlyFire");
    say(g, `Friendly fire! You shot down the supply plane (${POINTS.friendly}).`);
  } else {
    g.score += POINTS[a.kind];
    g.stats.aircraft++;
  }
  g.events.push("aircraftDown");
  effect(g, "boom", a.x, a.y, a.kind === "heli" ? 46 : 56, 0.7);
  burst(g, a.x, a.y, 16, ["#ffcf6b", "#f17a32", "#3b3b36", "#6f7556"], 220);
  if (a.kind === "plane" || a.kind === "supply" || a.kind === "bomber") {
    // A fixed-wing aircraft keeps its momentum and dives in burning, nose
    // down along its path. It never tumbles end over end.
    g.wrecks.push({ kind: a.kind, airframe: true, broken: false, t: 0, breakAt: between(g, 0.45, 0.85), x: a.x, y: a.y, vx: a.vx, vy: 0, rot: 0, dir: Math.sign(a.vx) });
  } else {
    // A helicopter stays upright. Most lose the tail rotor and spin about the
    // mast; the rest only lose power and sink with the rotor windmilling.
    const r = g.random(),
      spins = r < 0.7;
    g.wrecks.push({ kind: a.kind, x: a.x, y: a.y, vx: a.vx * 0.8, vy: 0, rot: 0, t: 0, turn: 0, spin: 0, spinTo: spins ? 4 + r * 3 : 0, sink: spins ? 185 : 135, dir: Math.sign(a.vx) });
  }
}

export function shootBomb(g, b) {
  if (b.dead) return;
  b.dead = true;
  g.score += POINTS.bomb;
  g.stats.bombs++;
  if (g.stats.bombs >= 5) award(g, "bomb-disposal");
  g.events.push("bombDown");
  // The bomb goes off in mid-air: a fireball, burning fragments and smoke.
  effect(g, "boom", b.x, b.y, 54, 0.8);
  burst(g, b.x, b.y, 16, ["#ffcf6b", "#f17a32", "#3a352d", "#26292a"], 240);
  g.effects.push({ kind: "smoke", x: b.x, y: b.y - 4, r: 22, t: 0, life: 1.6 });
}

// A crate hit in the air blows apart, and its supplies are lost.
export function destroyCrate(g, c) {
  if (c.dead) return;
  c.dead = true;
  g.events.push("crateLost");
  effect(g, "boom", c.x, c.y, 30, 0.5);
  burst(g, c.x, c.y, 14, ["#a9773e", "#6a4a26", "#ffcf6b", "#7fae6a"], 190);
  say(g, "You hit the supply crate! Its supplies are lost.");
}

export function collectCrate(g, c) {
  if (c.dead) return;
  c.dead = true;
  const gun = g.gun;
  g.stats.crates++;
  if (g.stats.crates >= 3) award(g, "special-delivery");
  if (c.kind === "repair") gun.armor = Math.min(g.rules.armor, gun.armor + 1);
  if (c.kind === "flak") gun.flak = Math.min(6, gun.flak + 2);
  if (c.kind === "cool") {
    // The coolant's thirty seconds start with the first shot fired on it.
    gun.cool = COOLANT_TIME;
    gun.coolRunning = false;
    gun.heat = 0;
    gun.overheated = false;
  }
  if (c.kind === "wire") {
    // Fresh wire on both slopes, uncut.
    const fresh = () => ({ up: true, cut: 0, cutter: null, at: g.time });
    g.wire = { left: fresh(), right: fresh() };
  }
  if (c.kind === "laser") {
    // Already on: the spare is wasted, but the crate still counts as collected.
    if (!gun.laser) g.events.push("laserOn");
    gun.laser = true;
  }
  g.events.push("powerup");
  // The crate thumps down where it landed and its parachute collapses beside
  // it, before the crew haul it in.
  const onRoof = Math.abs(c.x - PIVOT.x) < WALL.right - PIVOT.x;
  // On the roof the canopy falls inward, so it never hangs over the edge.
  const dir = onRoof ? (c.x < PIVOT.x ? 1 : -1) : Math.sin(c.sway * 1.4) < 0 ? -1 : 1;
  g.effects.push({ kind: "landing", x: c.x, y: onRoof ? ROOF : groundAt(c.x), crate: c.kind, dir, t: 0, life: 1.9 });
  say(g, CRATES[c.kind] + ".");
}

// A tracer striking something hard: it breaks up in a shower of sparks.
function spark(g, s) {
  g.effects.push({ kind: "spark", x: s.x, y: s.y, r: 10, t: 0, life: 0.3, a: Math.atan2(-s.vy, -s.vx) });
  g.events.push("clang");
}

function explodeFlak(g, s) {
  s.dead = true;
  g.events.push("flakBurst");
  effect(g, "flak", s.x, s.y, FLAK_RADIUS, 2.6);
  burst(g, s.x, s.y, 10, ["#2b2b2b", "#ffd27a", "#58534a"], 200);
  blast(g, s.x, s.y, FLAK_RADIUS, { ground: false, source: "flak" });
}

// Shell-versus-target tests along the segment travelled this step, so fast
// shells cannot skip over a thin parachute line.
function segmentHits(x0, y0, x1, y1, cx, cy, rx, ry = rx) {
  const dx = (x1 - x0) / rx,
    dy = (y1 - y0) / ry,
    fx = (x0 - cx) / rx,
    fy = (y0 - cy) / ry,
    a = dx * dx + dy * dy,
    t = a ? Math.max(0, Math.min(1, -(fx * dx + fy * dy) / a)) : 0,
    px = fx + dx * t,
    py = fy + dy * t;
  return px * px + py * py <= 1;
}

// Distance along a ray (unit direction dx, dy) to where it enters an ellipse,
// or Infinity if it misses.
function rayEllipse(ox, oy, dx, dy, cx, cy, rx, ry = rx) {
  const px = (ox - cx) / rx,
    py = (oy - cy) / ry,
    qx = dx / rx,
    qy = dy / ry,
    a = qx * qx + qy * qy,
    b = 2 * (px * qx + py * qy),
    c = px * px + py * py - 1;
  if (c <= 0) return 0;
  const disc = b * b - 4 * a * c;
  if (disc < 0) return Infinity;
  const t = (-b - Math.sqrt(disc)) / (2 * a);
  return t >= 0 ? t : Infinity;
}

// The laser beam runs from an emitter at the base of the barrels, up between
// them, until it meets the first solid thing in the sky, using the same shapes
// shells hit.
export const LASER_REACH = 1500,
  LASER_BASE = 14;
export function laserBeam(g) {
  const a = g.gun.angle,
    dx = Math.sin(a),
    dy = -Math.cos(a),
    x = PIVOT.x + dx * LASER_BASE,
    y = PIVOT.y + dy * LASER_BASE;
  let length = LASER_REACH,
    hit = null;
  const test = (thing, cx, cy, rx, ry) => {
    const t = rayEllipse(x, y, dx, dy, cx, cy, rx, ry);
    if (t < length) {
      length = t;
      hit = thing;
    }
  };
  for (const p of g.aircraft) if (!p.dead) test(p, p.x, p.y, p.w, p.h);
  for (const b of g.bombs) if (!b.dead) test(b, b.x, b.y, 10, 10);
  for (const c of g.crates)
    if (!c.dead) {
      test(c, c.x, c.y, 15, 15);
      test(c, c.x, c.y - 30, 18, 12);
    }
  for (const t of g.troopers) {
    if (t.dead || !airborne(t)) continue;
    test(t, t.x, t.y - 1, 8, 14);
    if (t.state === "chute") test(t, t.x, t.y - 42, 23, 14);
  }
  return { x, y, dx, dy, length, hit, endX: x + dx * length, endY: y + dy * length };
}

function stepShells(g, dt) {
  for (const s of g.shells) {
    const x0 = s.x,
      y0 = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.travel += Math.hypot(s.vx, s.vy) * dt;
    s.age += dt;
    if (s.flak && s.travel >= FLAK_FUSE) {
      explodeFlak(g, s);
      continue;
    }
    let hit = null;
    for (const a of g.aircraft)
      if (!a.dead && segmentHits(x0, y0, s.x, s.y, a.x, a.y, a.w, a.h)) {
        hit = s.tracer
          ? () => spark(g, s)
          : () => {
              a.hp--;
              a.hit = 0.15;
              if (a.hp <= 0) destroyAircraft(g, a);
              else g.events.push("clang");
            };
        break;
      }
    if (!hit)
      for (const b of g.bombs)
        if (!b.dead && segmentHits(x0, y0, s.x, s.y, b.x, b.y, 10)) {
          hit = s.tracer ? () => spark(g, s) : () => shootBomb(g, b);
          break;
        }
    if (!hit)
      for (const c of g.crates)
        if (!c.dead && (segmentHits(x0, y0, s.x, s.y, c.x, c.y, 15) || segmentHits(x0, y0, s.x, s.y, c.x, c.y - 30, 18, 12))) {
          hit = s.tracer ? () => spark(g, s) : () => destroyCrate(g, c);
          break;
        }
    if (!hit)
      for (const t of g.troopers) {
        if (t.dead || !airborne(t)) continue;
        if (segmentHits(x0, y0, s.x, s.y, t.x, t.y - 1, 8, 14)) {
          hit = () => {
            killTrooper(g, t, POINTS.trooper);
            g.events.push("trooperDown");
          };
          break;
        }
        if (t.state === "chute" && segmentHits(x0, y0, s.x, s.y, t.x, t.y - 42, 23, 14)) {
          hit = () => {
            t.state = "plummet";
            t.vy = Math.max(t.vy, 40);
            g.score += POINTS.chute;
            g.events.push("chuteCut");
            effect(g, "shred", t.x, t.y - 42, 22, 0.5);
          };
          break;
        }
      }
    if (hit) {
      if (s.flak) explodeFlak(g, s);
      else {
        s.dead = true;
        // Tracer hits are not counted, as tracer shots are not.
        if (!s.tracer) {
          g.stats.hits++;
          g.tally.hits++;
        }
        hit();
      }
    } else if (s.x < -30 - g.pad || s.x > W + 30 + g.pad || s.y < -30 - g.padTop) s.dead = true;
  }
}

function stepAircraft(g, dt) {
  for (const a of g.aircraft) {
    if (a.dead) continue;
    const before = a.x;
    a.x += a.vx * dt;
    a.hit = Math.max(0, a.hit - dt);
    const dir = Math.sign(a.vx),
      passed = (x) => (x - before) * dir >= 0 && (x - a.x) * dir <= 0;
    while (a.drops.length && passed(a.drops[0])) {
      a.drops.shift();
      if (a.x > 20 && a.x < W - 20) {
        spawnTrooper(g, a.x, a.y + a.h, a.vx * 0.22);
        g.events.push("jump");
      }
    }
    while (a.crates.length && passed(a.crates[0].x)) {
      const c = a.crates.shift();
      g.crates.push({ id: g.nextId++, kind: c.kind, x: a.x, y: a.y + a.h, vy: 40, sway: g.random() * 6 });
      g.events.push("crateDrop");
      say(g, "Supply drop! Hold your fire and let the crate land by the bunker.");
    }
    if (a.bombAt !== null && passed(a.bombAt)) {
      a.bombAt = null;
      // The doors stay open a moment behind it.
      a.bayShuts = g.time + 0.8;
      g.bombs.push({ x: a.x, y: a.y + a.h, vx: a.vx, vy: 0 });
      g.events.push("bombAway");
    }
    if (a.x < -140 - g.pad || a.x > W + 140 + g.pad) a.gone = true;
  }
}

function landTrooper(g, t) {
  const roof = Math.abs(t.x - PIVOT.x) < WALL.right - PIVOT.x;
  if (t.state === "chute" && roof) {
    // A soldier who comes down on the bunker roof is past the sandbags: the
    // crew shoot him there.
    t.y = ROOF;
    killTrooper(g, t, POINTS.trooper, "crew");
    g.events.push("crewShot");
    say(g, "The crew shot a soldier who landed on the roof.");
    return;
  }
  if (t.state === "chute") {
    t.state = "ground";
    t.y = groundAt(t.x);
    t.vx = 0;
    g.stats.landed++;
    g.events.push("land");
    return;
  }
  // Without a canopy the fall is fatal and takes out anyone underneath.
  t.y = roof ? ROOF : groundAt(t.x);
  killTrooper(g, t, 0, "fall");
  g.events.push("splat");
  let crushed = 0;
  if (!roof)
    for (const o of g.troopers)
      if (!o.dead && !airborne(o) && Math.abs(o.x - t.x) < 18) {
        killTrooper(g, o, POINTS.crush, "crush");
        crushed++;
      }
  if (crushed >= 3) award(g, "domino");
  if (crushed) {
    g.events.push("crush");
    say(g, crushed > 1 ? `${crushed} soldiers flattened.` : "A falling soldier flattened one below.");
  }
}

function stepTroopers(g, dt) {
  for (const t of g.troopers) {
    if (t.dead) continue;
    t.phase += dt;
    if (t.state === "freefall") {
      t.vy = Math.min(320, t.vy + 420 * dt);
      t.vx *= Math.exp(-1.5 * dt);
      t.openIn -= dt;
      if (t.openIn <= 0) {
        t.state = "chute";
        g.events.push("chuteOpen");
      }
    } else if (t.state === "chute") {
      t.vy += (g.rules.drift - t.vy) * Math.min(1, 3.2 * dt);
      t.vx = Math.sin(t.phase * 1.3) * 14;
    } else if (t.state === "plummet") {
      t.vy = Math.min(420, t.vy + 520 * dt);
      t.vx *= Math.exp(-dt);
    }
    if (airborne(t)) {
      t.x = Math.max(12, Math.min(W - 12, t.x + t.vx * dt));
      t.y += t.vy * dt;
      const floor = Math.abs(t.x - PIVOT.x) < WALL.right - PIVOT.x ? ROOF : groundAt(t.x);
      if (t.y >= floor) landTrooper(g, t);
    }
  }
  // Landed soldiers walk to the sandbags, no further, and line up outward
  // from them. There they go prone and fire at the bunker.
  for (const side of ["left", "right"]) {
    const sign = side === "left" ? -1 : 1,
      edge = BAGS[side],
      line = g.troopers
        .filter((t) => !t.dead && !airborne(t) && (t.x < PIVOT.x) === (side === "left"))
        .sort((p, q) => Math.abs(p.x - edge) - Math.abs(q.x - edge));
    const wire = g.wire?.[side],
      wireX = PIVOT.x + sign * WIRE_AT,
      // Soldiers still beyond standing wire, nearest the wire first.
      outside = wire?.up ? line.filter((t) => (t.x - wireX) * sign > 0.5) : [];
    line.forEach((t, i) => {
      const target = edge + sign * (12 + i * SLOT),
        gap = target - t.x,
        step = 26 * dt;
      t.side = side;
      t.slot = i;
      t.flash = Math.max(0, (t.flash ?? 0) - dt);
      // Soldiers walk up and down the slopes.
      t.y = groundAt(t.x);
      t.threw = Math.max(0, (t.threw ?? 0) - dt);
      // Barbed wire: soldiers from beyond it queue at the wire. The first
      // kneels and cuts; the rest wait behind him.
      const q = outside.indexOf(t);
      if (q >= 0) {
        // The cutter kneels at the outer edge of the coil; the rest wait
        // behind him, further down the slope.
        const hold = wireX + sign * (WIRE_REACH + 4 + q * 16),
          to = hold - t.x;
        if (Math.abs(to) > step) {
          t.x += Math.sign(to) * step;
          t.walk += dt;
          t.state = "ground";
          return;
        }
        t.x = hold;
        if (q > 0) {
          t.state = "waiting";
          return;
        }
        t.state = "cutting";
        if (wire.cutter !== t.id) {
          // A new man at the wire starts the job from the beginning.
          wire.cutter = t.id;
          wire.cut = 0;
          t.snipIn = 0.3;
        }
        wire.cut += dt;
        t.cut = wire.cut;
        t.snipIn -= dt;
        if (t.snipIn <= 0) {
          t.snipIn = between(g, 0.5, 0.9);
          g.events.push("snip");
        }
        if (wire.cut >= CUT_TIME) {
          wire.up = false;
          g.events.push("wireCut");
          say(g, `The ${side} wire has been cut.`);
        }
        return;
      }
      if (Math.abs(gap) <= step) {
        t.x = target;
        if (t.state !== "wall") {
          if (!t.reached) g.tally.reached++;
          t.reached = true;
          t.state = "wall";
          t.fireIn = between(g, 0.4, 1.4);
        }
      } else {
        t.x += Math.sign(gap) * step;
        t.walk += dt;
        t.state = Math.abs(gap) > 3 ? "ground" : "wall";
      }
      if (t.state === "wall" && !t.throwing) proneFire(g, t, dt);
    });
  }
}

// A prone soldier fires at the bunker now and then: a flash, a tracer and a
// puff of dust where the round strikes the sandbags or concrete.
function proneFire(g, t, dt) {
  t.fireIn = (t.fireIn ?? 1) - dt;
  if (t.fireIn > 0) return;
  t.fireIn = between(g, 0.9, 2.2);
  t.flash = 0.07;
  const toward = t.side === "left" ? 1 : -1,
    x0 = t.x + toward * 15,
    y0 = groundAt(t.x) - 5,
    x1 = (t.side === "left" ? WALL.left : WALL.right) - toward * between(g, 0, 60),
    y1 = TOP - between(g, 14, 60);
  g.effects.push({ kind: "tracer", x: x0, y: y0, x1, y1, t: 0, life: 0.1 });
  g.effects.push({ kind: "dust", x: x1, y: y1, r: 5, t: 0, life: 0.45 });
  g.events.push("rifle");
}

export function pressure(g, side) {
  let n = 0;
  const line = g.troopers.filter((t) => !t.dead && t.state === "wall" && t.side === side).sort((p, q) => p.slot - q.slot);
  for (const t of line) if (t.slot === n) n++;
  return n;
}

// When a line at the sandbags is full, its last arrival gets up, pulls the pin
// and winds up; thin the line or kill him in that time and the attack stops.
// Once the grenade is thrown it lands on the bunker and destroys it.
function stepBreach(g, dt) {
  const need = g.rules.threshold,
    left = pressure(g, "left"),
    right = pressure(g, "right");
  const b = g.breach;
  if (b) {
    const thrower = g.troopers.find((t) => t.id === b.thrower);
    if (!b.grenade) {
      if (!thrower || thrower.dead || (b.side === "left" ? left : right) < need) {
        if (thrower) thrower.throwing = false;
        g.breach = null;
        g.events.push("breachStopped");
        say(g, "Attack stopped. The sandbags hold.");
        return;
      }
      b.time -= dt;
      if (b.time <= GRENADE_FLIGHT) {
        // The throw: a lob that lands on the bunker roof by the gun.
        const sign = b.side === "left" ? -1 : 1,
          x0 = thrower.x - sign * 6,
          y0 = groundAt(thrower.x) - 30,
          x1 = PIVOT.x + sign * 22,
          y1 = ROOF - 3,
          T = GRENADE_FLIGHT;
        b.grenade = { x: x0, y: y0, vx: (x1 - x0) / T, vy: (y1 - y0 - 0.5 * GRAVITY * T * T) / T, spin: 0 };
        thrower.throwing = false;
        thrower.threw = 0.5;
        g.events.push("grenadeThrow");
      }
      return;
    }
    const n = b.grenade;
    n.vy += GRAVITY * dt;
    n.x += n.vx * dt;
    n.y += n.vy * dt;
    n.spin += dt * 14;
    b.time -= dt;
    if (b.time <= 0) {
      effect(g, "boom", n.x, n.y, 70, 0.9);
      burst(g, n.x, n.y, 18, ["#ffcf6b", "#f17a32", "#3a352d", "#7a7c70"], 260);
      g.events.push("grenadeBlast");
      gameOver(g, "overrun");
    }
    return;
  }
  const side = left >= need ? "left" : right >= need ? "right" : null;
  if (side) {
    // The thrower is the soldier who completed the line.
    const thrower = g.troopers.find((t) => !t.dead && t.state === "wall" && t.side === side && t.slot === need - 1);
    if (!thrower) return;
    thrower.throwing = true;
    g.breach = { side, time: BREACH_TIME, thrower: thrower.id, grenade: null };
    g.events.push("alarm");
  }
}

function stepFalling(g, dt) {
  for (const b of g.bombs) {
    if (b.dead) continue;
    b.vy += GRAVITY * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    const onRoof = Math.abs(b.x - PIVOT.x) < 70;
    if (b.y >= (onRoof ? ROOF : groundAt(b.x))) {
      b.dead = true;
      effect(g, "boom", b.x, b.y - 6, 62, 0.75);
      burst(g, b.x, b.y, 14, ["#6d5a3d", "#ffcf6b", "#3a352d"], 200);
      if (onRoof) {
        g.tally.bombHits++;
        g.gun.armor--;
        g.gun.hurt = 1;
        g.events.push("gunHit");
        // The hit knocks out the laser emitter.
        const laserLost = g.gun.laser;
        if (laserLost) {
          g.gun.laser = false;
          g.events.push("laserOff");
        }
        blast(g, PIVOT.x, TOP, 86, { air: false });
        if (g.gun.armor <= 0) gameOver(g, "destroyed");
        else say(g, `Direct hit! ${g.gun.armor} armor plate${g.gun.armor === 1 ? "" : "s"} left${laserLost ? ", and the laser is knocked out" : ""}.`);
      } else {
        g.events.push("bombGround");
        blast(g, b.x, groundAt(b.x), 58, { air: false });
      }
    }
  }
  for (const c of g.crates) {
    if (c.dead) continue;
    c.sway += dt;
    c.y += 46 * dt;
    c.x += Math.sin(c.sway * 1.4) * 10 * dt;
    const roof = Math.abs(c.x - PIVOT.x) < WALL.right - PIVOT.x;
    if (c.y >= (roof ? ROOF : groundAt(c.x)) - 10) {
      // The crew fetch anything that lands close to the bunker.
      if (Math.abs(c.x - PIVOT.x) <= CREW_REACH) collectCrate(g, c);
      else {
        c.dead = true;
        effect(g, "puff", c.x, groundAt(c.x) - 6, 18, 0.5);
      }
    }
  }
  for (const w of g.wrecks) {
    if (w.dead) continue;
    if (w.airframe) {
      w.t += dt;
      // It carries all its momentum: only light drag on its airspeed. The
      // damaged wing still gives some lift, so instead of dropping like a
      // stone it sinks ever faster along a long curve, nose easing down.
      w.vx *= Math.exp(-0.04 * dt);
      w.vy = Math.min(w.vy + 110 * dt, 320);
      w.rot += (w.dir * WRECK_PITCH - w.rot) * Math.min(1, dt * 0.9);
      if (w.kind === "plane" && !w.broken && w.t >= w.breakAt) {
        // The enemy transport's fuel tank goes: a burst of debris and a second fire.
        w.broken = true;
        g.events.push("breakup");
        effect(g, "boom", w.x, w.y, 28, 0.5);
        burst(g, w.x, w.y, 14, ["#5f6956", "#3f473a", "#ffcf6b", "#2a2a27"], 180);
      }
      if (g.random() < dt * 45) g.effects.push({ kind: "fire", x: w.x + (g.random() - 0.5) * 16, y: w.y + (g.random() - 0.5) * 10, r: 5 + g.random() * 5, t: 0, life: 0.35 });
      if (g.random() < dt * 30) g.effects.push({ kind: "smoke", x: w.x, y: w.y, r: 9 + g.random() * 7, t: 0, life: 1.4 });
    } else {
      // The rotor still holds some air, so it settles at a steady rate, the
      // spin winding up as it goes and rocking it a little from side to side.
      w.t += dt;
      w.vy += (w.sink - w.vy) * Math.min(1, dt * 0.9);
      w.vx *= Math.exp(-(w.spinTo ? 0.7 : 0.25) * dt);
      w.spin += (w.spinTo - w.spin) * Math.min(1, dt * 1.6);
      w.turn += w.spin * dt;
      w.rot = w.spinTo ? 0.1 * Math.min(1, w.t) * Math.sin(w.turn) : -w.dir * 0.07 * Math.min(1, w.t * 1.5) + 0.03 * Math.sin(w.t * 3.1);
      if (g.random() < dt * 26) g.effects.push({ kind: "smoke", x: w.x, y: w.y - 10, r: 6 + g.random() * 6, t: 0, life: 1.3 });
    }
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    let onRoof = Math.abs(w.x - PIVOT.x) < 66;
    if (onRoof && w.y > ROOF + 10) {
      // It flew into the bunker's side: it bursts there and drops to the foot
      // of the wall.
      onRoof = false;
      w.x = PIVOT.x + (w.x < PIVOT.x ? -72 : 72);
      w.wall = true;
    }
    const floor = groundAt(w.x);
    if (w.wall || w.y >= (onRoof ? ROOF - 4 : floor - 6) || w.x < -80 - g.pad || w.x > W + 80 + g.pad) {
      w.dead = true;
      if (w.x > -40 && w.x < W + 40) {
        effect(g, "boom", w.x, Math.min(w.y, floor - 8), w.airframe ? 72 : 48, w.airframe ? 0.95 : 0.7);
        g.events.push("crash");
        if (w.airframe) {
          burst(g, w.x, Math.min(w.y, floor - 8), 20, ["#ffcf6b", "#f17a32", "#3f473a", "#2a2a27"], 260);
          // Wreckage keeps burning where it hits.
          g.effects.push({ kind: "burn", x: w.x, y: onRoof ? ROOF : floor, roof: onRoof, r: 34, t: 0, life: 4.2 });
        } else {
          burst(g, w.x, Math.min(w.y, floor - 8), 12, ["#ffcf6b", "#f17a32", "#4c5634", "#2a2a27"], 210);
          g.effects.push({ kind: "burn", x: w.x, y: onRoof ? ROOF : floor, roof: onRoof, r: 24, t: 0, life: 3.4 });
        }
        if (!onRoof) {
          const n = blast(g, w.x, floor, w.airframe ? 56 : 44, { air: false, points: POINTS.crush });
          if (n) say(g, `The wreck took ${n} soldier${n > 1 ? "s" : ""} with it.`);
        }
      }
    }
  }
}

function stepEffects(g, dt) {
  for (const e of g.effects) e.t += dt;
  for (const p of g.debris) {
    p.t += dt;
    p.vy += 380 * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.y > groundAt(p.x)) {
      p.y = groundAt(p.x);
      p.vy *= -0.25;
      p.vx *= 0.6;
    }
  }
  g.effects = g.effects.filter((e) => e.t < e.life);
  g.debris = g.debris.filter((p) => p.t < p.life);
}

function gameOver(g, cause) {
  if (g.phase === "over") return;
  g.phase = "over";
  g.cause = cause;
  g.breach = null;
  g.overClock = 0;
  g.gun.flash = [0, 0];
  g.events.push("over");
  effect(g, "boom", PIVOT.x, PIVOT.y, 110, 1.4);
  burst(g, PIVOT.x, PIVOT.y, 40, ["#ffcf6b", "#f17a32", "#4a4d42", "#7a7c70"], 300);
  say(g, cause === "overrun" ? "The bunker was destroyed." : "The battery took one bomb too many.");
}

function skyClear(g) {
  return (
    !g.queue.length &&
    !g.aircraft.length &&
    !g.bombs.length &&
    !g.crates.length &&
    !g.wrecks.length &&
    !g.troopers.some((t) => !t.dead && airborne(t))
  );
}

export function step(g, input = {}, dt = 1 / 120) {
  g.events = [];
  g.time += dt;
  if (g.phase === "over") {
    g.overClock += dt;
    stepFalling(g, dt);
    stepEffects(g, dt);
    return g;
  }
  g.clock += dt;
  const gun = g.gun;
  // Aim: an absolute angle (mouse, touch) or a turn rate (keys, stick).
  let turn = Math.max(-1, Math.min(1, input.turn || 0));
  if (Number.isFinite(input.aim)) {
    const want = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, input.aim)),
      diff = want - gun.angle,
      most = TURN * 1.5 * dt;
    gun.angle += Math.max(-most, Math.min(most, diff));
  } else gun.angle += turn * TURN * dt;
  gun.angle = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, gun.angle));
  gun.wait = Math.max(0, gun.wait - dt);
  gun.flakWait = Math.max(0, gun.flakWait - dt);
  if (gun.coolRunning) gun.cool = Math.max(0, gun.cool - dt);
  for (const i of [0, 1]) {
    gun.recoil[i] = Math.max(0, gun.recoil[i] - dt * 9);
    gun.flash[i] = Math.max(0, gun.flash[i] - dt * 14);
  }
  gun.hurt = Math.max(0, gun.hurt - dt * 1.5);
  gun.heat = Math.max(0, gun.heat - COOLING * dt * (gun.overheated ? 0.8 : 1));
  if (gun.overheated && gun.heat <= RESUME_HEAT) {
    gun.overheated = false;
    g.events.push("cooled");
    say(g, "Barrel cool. Fire at will.");
  }
  if (input.flak) fire(g, true);
  else if (input.fire) fire(g);

  if (g.phase === "playing") {
    g.spawnIn -= dt;
    if (g.queue.length && g.spawnIn <= 0) {
      spawnAircraft(g, g.queue.shift());
      g.spawnIn = g.gap * between(g, 0.7, 1.25);
    }
    g.supplyIn -= dt;
    if (g.supplyIn <= 0) {
      g.supplyIn = Infinity;
      spawnAircraft(g, "supply");
      g.events.push("supplyInbound");
      say(g, "Friendly supply plane overhead. Hold your fire.");
    }
  }
  stepShells(g, dt);
  stepAircraft(g, dt);
  stepTroopers(g, dt);
  stepFalling(g, dt);
  stepEffects(g, dt);
  stepSky(g, dt);
  if (g.phase !== "over") stepBreach(g, dt);

  g.shells = g.shells.filter((s) => !s.dead);
  g.aircraft = g.aircraft.filter((a) => !a.dead && !a.gone);
  g.troopers = g.troopers.filter((t) => !t.dead);
  g.bombs = g.bombs.filter((b) => !b.dead);
  g.crates = g.crates.filter((c) => !c.dead);
  g.wrecks = g.wrecks.filter((w) => !w.dead);
  if (g.phase === "over") return g;

  if (g.phase === "playing" && skyClear(g)) {
    g.phase = "intermission";
    g.intermission = 3.5;
    g.bonus = 250 * g.wave + 100 * gun.armor;
    g.score += g.bonus;
    g.events.push("waveClear");
    waveMedals(g);
    say(g, `Wave ${g.wave} held. Bonus ${g.bonus.toLocaleString("en-US")}.`);
  } else if (g.phase === "intermission") {
    g.intermission -= dt;
    if (g.intermission <= 0) startWave(g);
  }
  return g;
}

// Medals earned by how a wave was held.
function waveMedals(g) {
  const t = g.tally;
  if (g.wave >= 3 && t.bombHits === 0) award(g, "clean-sky");
  if (t.reached === 0) award(g, "hold-the-line");
  if (g.wave >= 3 && !t.overheated) award(g, "cool-head");
  if (g.gun.armor === 1) award(g, "last-plate");
  if (t.shots >= 20 && t.hits / t.shots >= 0.6) award(g, "marksman");
  if (g.nightWave) award(g, "night-owl");
  if (g.wave >= 10) award(g, "ten-waves");
}

// The sky clock runs on, held at deep dusk if night would otherwise fall in
// the middle of a wave; medals take turns on screen.
function stepSky(g, dt) {
  const c = ((g.sky % CYCLE) + CYCLE) % CYCLE;
  if (g.skyGo && c >= NIGHTFALL) {
    g.skyGo = false;
    g.skyRate = 1;
  }
  const hold = !g.skyGo && g.phase !== "over" && c >= NIGHTFALL - LINGER && c < NIGHTFALL;
  if (!hold) g.sky += g.skyRate * dt;
  g.dark = skyAt(g.sky).dark;
  if (g.medal) {
    g.medal.t += dt;
    if (g.medal.t >= MEDAL_SHOW) g.medal = null;
  }
  if (!g.medal && g.medalQueue.length) g.medal = { id: g.medalQueue.shift(), t: 0 };
}

export const MEDAL_SHOW = 3.4;

// Where to aim to meet a target moving at a constant velocity.
export function leadAngle(g, x, y, vx = 0, vy = 0, speed = SHELL_SPEED) {
  let t = 0;
  for (let i = 0; i < 4; i++) {
    const px = x + vx * t,
      py = y + vy * t;
    t = Math.max(0, Math.hypot(px - PIVOT.x, py - PIVOT.y) - BARREL) / speed;
  }
  return Math.atan2(x + vx * t - PIVOT.x, PIVOT.y - (y + vy * t));
}

// A gunner for the attract demo and the preview: shoot chutes over crowded
// ground, otherwise whatever threatens the gun most. Below full skill it lets
// aircraft drop their soldiers first, aims loosely and pauses between bursts.
export function autopilot(g, skill = 1) {
  const gun = g.gun;
  let best = null,
    score = -Infinity;
  const consider = (x, y, vx, vy, value) => {
    if (y > PIVOT.y - 90 || x < 0 || x > W) return;
    const angle = leadAngle(g, x, y, vx, vy);
    if (Math.abs(angle) > MAX_ANGLE) return;
    const v = value - Math.abs(angle - gun.angle) * 40;
    if (v > score) {
      score = v;
      best = angle;
    }
  };
  for (const b of g.bombs) consider(b.x, b.y, b.vx, b.vy + 60, 400);
  for (const t of g.troopers) {
    if (t.state === "chute") {
      const below = g.troopers.some((o) => !airborne(o) && Math.abs(o.x - t.x) < 18);
      consider(t.x, t.y - 42, t.vx, t.vy, below ? 260 : 120 + t.y / 6);
    } else if (t.state === "freefall") consider(t.x, t.y, t.vx, t.vy + 40, 90);
  }
  for (const a of g.aircraft) {
    if (a.friendly) continue;
    if (skill < 1 && a.drops.length && a.kind !== "bomber") continue;
    const value = a.kind === "bomber" ? 300 : a.drops.length ? 180 + a.drops.length * 20 : 60;
    consider(a.x, a.y, a.vx, 0, value);
  }
  if (best === null) return { aim: Math.sin(g.time * 0.6) * 0.5, fire: false };
  const aim = best + Math.sin(g.time * 2.3) * 0.05 * (1 - skill),
    close = Math.abs(aim - gun.angle) < 0.035,
    resting = skill < 1 && g.time % 2 > 2 * skill,
    // Hold fire while a supply crate is in the line of fire.
    crateInWay = g.crates.some((c) => !c.dead && Math.abs(Math.atan2(c.x - PIVOT.x, PIVOT.y - c.y) - gun.angle) < 0.09);
  return { aim, fire: close && !resting && !crateInWay && gun.heat < 82 };
}
