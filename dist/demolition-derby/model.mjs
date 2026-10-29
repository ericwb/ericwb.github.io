export const W = 1200,
  H = 800,
  ARENA = { left: 88, right: 1112, top: 142, bottom: 690 };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const TRACK = {
  x: 600,
  y: 416,
  outerX: 515,
  outerY: 265,
  innerX: 280,
  innerY: 30,
  lineX: 405,
  halfStraight: 250,
  lineY: 155,
  figureHalfWidth: 110,
  laps: 5,
};
export function trackPoint(phase, lane = 0) {
  const r = TRACK.lineY + lane,
    h = TRACK.halfStraight,
    L = 4 * h + 2 * Math.PI * r;
  let s = ((((phase / (2 * Math.PI)) % 1) + 1) % 1) * L;
  if (s < h) return { x: TRACK.x - s, y: TRACK.y + r, a: Math.PI };
  s -= h;
  if (s < Math.PI * r) {
    const a = Math.PI / 2 + s / r;
    return {
      x: TRACK.x - h + Math.cos(a) * r,
      y: TRACK.y + Math.sin(a) * r,
      a: a + Math.PI / 2,
    };
  }
  s -= Math.PI * r;
  if (s < 2 * h) return { x: TRACK.x - h + s, y: TRACK.y - r, a: 0 };
  s -= 2 * h;
  if (s < Math.PI * r) {
    const a = -Math.PI / 2 + s / r;
    return {
      x: TRACK.x + h + Math.cos(a) * r,
      y: TRACK.y + Math.sin(a) * r,
      a: a + Math.PI / 2,
    };
  }
  s -= Math.PI * r;
  return { x: TRACK.x + h - s, y: TRACK.y + r, a: Math.PI };
}
export function trackAngle(c) {
  const h = TRACK.halfStraight,
    r = TRACK.lineY,
    L = 4 * h + 2 * Math.PI * r,
    left = TRACK.x - h,
    right = TRACK.x + h;
  let s;
  if (c.x < left) {
    const a =
      (Math.atan2(c.y - TRACK.y, c.x - left) - Math.PI / 2 + Math.PI * 2) %
      (Math.PI * 2);
    s = h + a * r;
  } else if (c.x > right)
    s =
      h +
      Math.PI * r +
      2 * h +
      (Math.atan2(c.y - TRACK.y, c.x - right) + Math.PI / 2) * r;
  else if (c.y < TRACK.y) s = h + Math.PI * r + c.x - left;
  else s = c.x <= TRACK.x ? TRACK.x - c.x : L - (c.x - TRACK.x);
  return (s / L) * Math.PI * 2;
}
export const EVENTS = [
  {
    name: "FULL-SIZE AMERICAN DERBY",
    mode: "derby",
    roster: ["fullsedan", "fullwagon", "boxsedan", "woodwagon"],
  },
  {
    name: "FULL-SIZE OVAL · FIVE LAPS",
    mode: "race",
    roster: ["fullsedan", "fullwagon", "boxsedan", "woodwagon"],
  },
  {
    name: "COMPACT / MID-SIZE DERBY",
    mode: "derby",
    roster: ["coupe", "hatchback", "midsize"],
  },
  {
    name: "FIGURE EIGHT · FIVE LAPS",
    mode: "figure8",
    roster: ["coupe", "hatchback", "midsize"],
  },
  {
    name: "TRUCK & SUV DERBY",
    mode: "derby",
    roster: ["pickup", "suv", "longpickup", "shortsuv"],
  },
  {
    name: "TRUCK & RV FIGURE EIGHT · FIVE LAPS",
    mode: "figure8",
    towing: true,
    roster: ["pickup", "longpickup"],
  },
  { name: "MINIVAN DERBY", mode: "derby", roster: ["minivan", "minivanlong"] },
  {
    name: "KING OF THE HILL · TRAILER RACE",
    mode: "trailer",
    roster: ["coupe", "hatchback", "midsize"],
  },
];
export const player = (g) => g.cars[g.playerId ?? 0];
export const isRace = (g) => ["race", "figure8", "trailer"].includes(g.mode);
export function figurePoint(a, lane = 0) {
  // Two circular end loops joined by tangent straights through the crossing.
  const radius = 160,
    offset = 255,
    alpha = Math.acos(radius / offset),
    run = Math.sqrt(offset * offset - radius * radius),
    arc = radius * (Math.PI * 2 - 2 * alpha),
    total = 4 * run + 2 * arc,
    start = 3 * run + arc + radius * (Math.PI - alpha),
    tx = offset - (radius * radius) / offset,
    ty = radius * Math.sin(alpha);
  let s = ((((a / (Math.PI * 2)) * total + start) % total) + total) % total,
    x,
    y,
    heading;
  if (s < run) {
    const t = s / run;
    x = 600 - tx * t;
    y = 416 - ty * t;
    heading = Math.atan2(-ty, -tx);
  } else if ((s -= run) < arc) {
    const angle = -alpha - s / radius;
    x = 600 - offset + Math.cos(angle) * radius;
    y = 416 + Math.sin(angle) * radius;
    heading = angle - Math.PI / 2;
  } else if ((s -= arc) < 2 * run) {
    const t = s / (2 * run);
    x = 600 - tx + 2 * tx * t;
    y = 416 + ty - 2 * ty * t;
    heading = Math.atan2(-ty, tx);
  } else if ((s -= 2 * run) < arc) {
    const angle = -Math.PI + alpha + s / radius;
    x = 600 + offset + Math.cos(angle) * radius;
    y = 416 + Math.sin(angle) * radius;
    heading = angle + Math.PI / 2;
  } else {
    s -= arc;
    const t = s / run;
    x = 600 + tx * (1 - t);
    y = 416 + ty * (1 - t);
    heading = Math.atan2(-ty, -tx);
  }
  return {
    x: x - Math.sin(heading) * lane,
    y: y + Math.cos(heading) * lane,
    a: heading,
  };
}
const FIGURE = Array.from({ length: 240 }, (_, i) => ({
  ...figurePoint((i * Math.PI * 2) / 240),
  phase: (i * Math.PI * 2) / 240,
}));
export function figureNearest(c, ref = c.raceAngle ?? 0) {
  let best = null,
    score = Infinity;
  for (let i = 0; i < FIGURE.length; i++) {
    const a = FIGURE[i],
      b = FIGURE[(i + 1) % FIGURE.length],
      dx = b.x - a.x,
      dy = b.y - a.y,
      t = clamp(
        ((c.x - a.x) * dx + (c.y - a.y) * dy) / (dx * dx + dy * dy),
        0,
        1,
      ),
      x = a.x + dx * t,
      y = a.y + dy * t,
      phase = ((i + t) * Math.PI * 2) / 240,
      d = Math.hypot(x - c.x, y - c.y),
      cost = d + Math.abs(wrap(phase - ref)) * 2;
    if (Math.abs(wrap(phase - ref)) > 1.1) continue;
    if (cost < score) {
      score = cost;
      best = { x, y, phase, d, a: Math.atan2(dy, dx) };
    }
  }
  return best;
}
export const VEHICLES = {
  sedan: { length: 30, width: 16, label: "Sedan" },
  pickup: { length: 34, width: 18, label: "Pickup" },
  van: { length: 35, width: 18, label: "Panel van" },
  wagon: { length: 33, width: 16, label: "Station wagon" },
  coupe: { length: 28, width: 15, label: "Coupe" },
  boxtruck: { length: 39, width: 20, label: "Box truck" },
  hatchback: { length: 26, width: 16, label: "Hatchback" },
  muscle: { length: 32, width: 17, label: "Muscle car" },
  suv: { length: 32, width: 18, label: "SUV" },
  schoolbus: { length: 47, width: 20, label: "School bus" },
};
Object.assign(VEHICLES, {
  fullsedan: { length: 36, width: 18, label: "70s Full-size Sedan" },
  boxsedan: { length: 35, width: 18, label: "80s Full-size Sedan" },
  fullwagon: { length: 39, width: 18, label: "Full-size Wagon" },
  woodwagon: { length: 39, width: 19, label: "Wood-panel Wagon" },
  midsize: { length: 29, width: 16, label: "Mid-size Sedan" },
  longpickup: { length: 38, width: 19, label: "Long-bed Pickup" },
  shortsuv: { length: 30, width: 19, label: "Short-wheelbase SUV" },
  minivan: { length: 33, width: 18, label: "Minivan" },
  minivanlong: { length: 36, width: 18, label: "Extended Minivan" },
});
// Relative tuning: 1 is the standard sedan. Shared by the garage and physics.
export const VEHICLE_TUNING = {
  fullsedan: { durability: 1, speed: 1, handling: 1, weight: 1 },
  boxsedan: { durability: 1.07, speed: 0.97, handling: 1.03, weight: 1.05 },
  fullwagon: { durability: 1.13, speed: 0.94, handling: 0.92, weight: 1.17 },
  woodwagon: { durability: 1.18, speed: 0.91, handling: 0.88, weight: 1.23 },
  coupe: { durability: 0.87, speed: 1.12, handling: 1.08, weight: 0.84 },
  hatchback: { durability: 0.91, speed: 1.03, handling: 1.17, weight: 0.85 },
  midsize: { durability: 1.08, speed: 0.98, handling: 0.97, weight: 1.04 },
  pickup: { durability: 1.1, speed: 1.02, handling: 0.97, weight: 1.15 },
  longpickup: { durability: 1.22, speed: 0.94, handling: 0.88, weight: 1.3 },
  suv: { durability: 1.16, speed: 0.98, handling: 0.94, weight: 1.23 },
  shortsuv: { durability: 1.06, speed: 1.04, handling: 1.1, weight: 1.1 },
  minivan: { durability: 1.02, speed: 1.03, handling: 1.08, weight: 1.04 },
  minivanlong: { durability: 1.17, speed: 0.94, handling: 0.91, weight: 1.18 },
};
const STANDARD_TUNING = { durability: 1, speed: 1, handling: 1, weight: 1 };
export const vehicleTuning = (c) =>
  VEHICLE_TUNING[c.vehicle] ?? STANDARD_TUNING;
export function selectVehicle(g, vehicle) {
  if (g.state !== "selecting" || !EVENTS[g.round - 1].roster.includes(vehicle))
    return false;
  const c = player(g);
  c.vehicle = vehicle;
  if (c.rv) {
    const f = axes(c).forward;
    c.rv.x = c.x - f.x * (dimensions(c).length + 12 + c.rv.collider.length);
    c.rv.y = c.y - f.y * (dimensions(c).length + 12 + c.rv.collider.length);
    c.rv.a = c.a;
  }
  return true;
}
export function beginRound(g, vehicle) {
  if (!selectVehicle(g, vehicle)) return false;
  g.state = "countdown";
  g.countdown = 3;
  return true;
}
export const dimensions = (c) =>
  c.collider ?? VEHICLES[c.vehicle] ?? VEHICLES.sedan;
const configs = {
  rookie: { rivals: 4, skill: 0.65, damage: 0.8 },
  normal: { rivals: 6, skill: 0.85, damage: 1 },
  brutal: { rivals: 8, skill: 1, damage: 1.15 },
};
export function random(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function createTireWall(mode) {
  const wall = [];
  let index = 0;
  const add = (x, y, a) =>
    wall.push({
      x,
      y,
      a,
      index: index++,
      dx: 0,
      dy: 0,
      vx: 0,
      vy: 0,
      turn: 0,
      spin: 0,
      restX: 0,
      restY: 0,
    });
  if (mode === "race" || mode === "trailer") {
    for (const radius of [TRACK.outerY + 9, TRACK.innerY - 9]) {
      const count = Math.ceil(
        (4 * TRACK.halfStraight + 2 * Math.PI * radius) / 16.4,
      );
      for (let i = 0; i < count; i++) {
        const p = trackPoint((i * Math.PI * 2) / count, radius - TRACK.lineY);
        add(p.x + Math.sin(index * 2.1), p.y + Math.sin(index * 4.7), p.a);
      }
    }
    return wall;
  }
  if (mode === "figure8") {
    // Keep only the boundary of the combined road strips: the crossing remains open.
    const road = Array.from({ length: 800 }, (_, i) =>
      figurePoint((i * Math.PI * 2) / 800),
    );
    for (const side of [-1, 1])
      for (let i = 0; i < 1600; i++) {
        const p = figurePoint(
          (i * Math.PI * 2) / 1600,
          side * (TRACK.figureHalfWidth + 9),
        );
        if (
          road.some(
            (q) =>
              (p.x - q.x) ** 2 + (p.y - q.y) ** 2 <
              (TRACK.figureHalfWidth + 4) ** 2,
          )
        )
          continue;
        if (wall.some((q) => (p.x - q.x) ** 2 + (p.y - q.y) ** 2 < 16 ** 2))
          continue;
        add(p.x + Math.sin(index * 2.1), p.y + Math.sin(index * 4.7), p.a);
      }
    return wall;
  }
  for (const y of [ARENA.top - 12, ARENA.bottom + 14])
    for (let x = ARENA.left - 11; x <= ARENA.right + 12; x += 16.4)
      add(x + Math.sin(index * 2.1) * 1.4, y + Math.sin(index * 4.7) * 2.2, 0);
  for (const x of [ARENA.left - 13, ARENA.right + 13])
    for (let y = ARENA.top + 6; y < ARENA.bottom; y += 16.1)
      add(
        x + Math.sin(index * 4.9) * 2,
        y + Math.sin(index * 3.1) * 2,
        Math.PI / 2,
      );
  return wall;
}
function hitTireWall(g, x, y, n, impact) {
  for (const t of g.tireWall ?? []) {
    const d = Math.hypot(t.x - x, t.y - y);
    if (d > 65) continue;
    const force = Math.pow(1 - d / 65, 2) * Math.min(220, impact),
      twist = Math.sin(t.index * 4.1);
    t.vx += n.x * force * 0.65 - n.y * force * 0.18 * twist;
    t.vy += n.y * force * 0.65 + n.x * force * 0.18 * twist;
    t.spin += force * 0.012 * twist;
    t.restX = clamp(t.restX + n.x * force * 0.012, -4, 4);
    t.restY = clamp(t.restY + n.y * force * 0.012, -4, 4);
  }
  g.wallMoving = true;
}
function updateTireWall(g, dt) {
  if (!g.wallMoving) return;
  g.wallMoving = false;
  for (const t of g.tireWall ?? []) {
    const ax = -55 * (t.dx - t.restX) - 9 * t.vx,
      ay = -55 * (t.dy - t.restY) - 9 * t.vy;
    t.vx += ax * dt;
    t.vy += ay * dt;
    t.dx = clamp(t.dx + t.vx * dt, -12, 12);
    t.dy = clamp(t.dy + t.vy * dt, -12, 12);
    t.turn += t.spin * dt;
    t.spin *= Math.exp(-dt * 7);
    if (
      Math.hypot(t.vx, t.vy) > 0.15 ||
      Math.hypot(t.dx - t.restX, t.dy - t.restY) > 0.05 ||
      Math.abs(t.spin) > 0.02
    )
      g.wallMoving = true;
    else {
      t.dx = t.restX;
      t.dy = t.restY;
      t.vx = t.vy = t.spin = 0;
    }
  }
  g.wallRevision++;
}
export function createGame({
  difficulty = "normal",
  seed = 42,
  round = 1,
  startPlace = 1,
  selectionEnabled = false,
} = {}) {
  if (!configs[difficulty]) difficulty = "normal";
  round = clamp(Math.floor(round), 1, 8);
  const event = EVENTS[round - 1];
  const rng = random(seed),
    g = {
      difficulty,
      round,
      mode: event.mode,
      eventName: event.name,
      towing: !!event.towing,
      playerId: 0,
      startPlace: clamp(Math.floor(startPlace), 1, 9),
      rig: null,
      rng,
      fxRng: random(seed ^ 0x5eeda11),
      state: selectionEnabled ? "selecting" : "countdown",
      selectionEnabled,
      countdown: 3,
      time: 0,
      elapsed: 0,
      cars: [],
      effects: [],
      skids: [],
      events: [],
      contacts: {},
      tireWall: createTireWall(event.mode),
      wallMoving: false,
      wallRevision: 0,
      winner: null,
      placement: null,
      qualified: false,
      finishOrder: [],
      results: [],
      debris: [],
      snags: [],
      finishAge: 0,
      hits: 0,
      kos: 0,
      score: 0,
      shake: 0,
      playerQuiet: 0,
    };
  const palette = [
    "#d6bb70",
    "#7daab3",
    "#b5726c",
    "#8fa679",
    "#9b8cbe",
    "#bf956d",
    "#8aaca0",
    "#b08da3",
    "#9ba2a7",
    "#b78c61",
  ];
  const rivals =
      event.mode === "team"
        ? difficulty === "rookie"
          ? 3
          : difficulty === "normal"
            ? 5
            : 7
        : configs[difficulty].rivals,
    roster = event.roster;
  for (let i = 0; i <= rivals; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / (rivals + 1);
    g.cars.push({
      id: i,
      vehicle: roster[i % roster.length],
      team: event.mode === "team" ? Math.floor(i / 2) : i,
      x: 600 + Math.cos(a) * 365,
      y: 413 + Math.sin(a) * 205,
      a: a + Math.PI,
      vx: 0,
      vy: 0,
      health: 100,
      boost: 100,
      color: event.mode === "team" ? palette[Math.floor(i / 2)] : palette[i],
      alive: true,
      deadAge: 0,
      steer: 0,
      brake: false,
      boosting: false,
      damageFlash: 0,
      dents: [0, 0, 0, 0],
      wheels: [100, 100, 100, 100],
      bumpers: [true, true],
      bumperWear: [0, 0],
      target: null,
      think: 0,
      reverse: 0,
      stuck: 0,
      lastAttacker: null,
      trail: 0,
    });
  }
  if (isRace(g))
    for (const c of g.cars) {
      const position = Math.min(g.startPlace, g.cars.length) - 1,
        slot = c.id === 0 ? position : c.id <= position ? c.id - 1 : c.id;
      c.gridPosition = slot + 1;
      const phase =
          -0.14 -
          Math.floor(slot / 2) * (g.towing ? 0.5 : 0.32) -
          (slot % 2) * 0.035,
        lane = slot % 2 ? 34 : -34;
      Object.assign(
        c,
        g.mode === "figure8"
          ? figurePoint(phase, lane)
          : trackPoint(phase, lane),
      );
      c.raceAngle =
        g.mode === "figure8" ? figureNearest(c, phase).phase : trackAngle(c);
      c.raceProgress = phase;
      c.laps = 0;
    }
  if (g.towing)
    for (const c of g.cars) {
      const f = axes(c).forward,
        length = 36 + (c.id % 2) * 5,
        width = 18 + (c.id % 2);
      c.rv = {
        owner: c.id,
        x: c.x - f.x * (dimensions(c).length + 12 + length),
        y: c.y - f.y * (dimensions(c).length + 12 + length),
        a: c.a,
        vx: 0,
        vy: 0,
        health: 100,
        attached: true,
        collider: { length, width },
        color: c.color,
        raceAngle: c.raceAngle,
      };
    }
  if (g.mode === "team")
    for (const c of g.cars) {
      const t = Math.floor(c.id / 2),
        count = g.cars.length / 2,
        a = Math.PI / 2 + (t * Math.PI * 2) / count;
      c.x = 600 + Math.cos(a) * 330 + Math.sin(a) * (c.id % 2 ? 40 : -40);
      c.y = 416 + Math.sin(a) * 180 - Math.cos(a) * (c.id % 2 ? 40 : -40);
      c.a = a + Math.PI;
    }
  if (g.mode === "trailer") {
    g.rig = {
      // Start roughly half a lap ahead of the leading grid row.
      phase: 3.0,
      speed: 140,
      truck: {
        ...g.cars[0],
        vehicle: "longpickup",
        id: 99,
        color: "#c98f5b",
        isRig: true,
        wheels: [100, 100, 100, 100],
        bumpers: [true, true],
        bumperWear: [0, 0],
        dents: [0, 0, 0, 0],
        x: 0,
        y: 0,
        a: 0,
      },
      bed: { x: 0, y: 0, a: 0, length: 67, width: 29 },
    };
    moveRig(g, 0, true);
  }
  return g;
}
function nextRound(g) {
  g.results.push({ round: g.round, placement: g.placement ?? 1 });
  if (g.round >= 8) {
    g.state = "complete";
    g.score += [0, 5000, 3000, 2000][g.placement ?? 1] ?? 2000;
    emit(g, "champion");
    return;
  }
  const carry = {
    score: g.score,
    hits: g.hits,
    kos: g.kos,
    time: g.time,
    elapsed: g.elapsed,
    results: g.results,
  };
  const next = createGame({
    difficulty: g.difficulty,
    seed: Math.floor(g.rng() * 0xffffffff),
    round: g.round + 1,
    startPlace: g.placement ?? 1,
    selectionEnabled: g.selectionEnabled,
  });
  if (
    next.state === "selecting" &&
    EVENTS[next.round - 1].roster.includes(player(g).vehicle)
  )
    selectVehicle(next, player(g).vehicle);
  Object.assign(g, next, carry);
  emit(g, "round");
}
const emit = (g, type, data = {}) => g.events.push({ type, ...data });
export function axes(c) {
  return {
    forward: { x: Math.cos(c.a), y: Math.sin(c.a) },
    side: { x: -Math.sin(c.a), y: Math.cos(c.a) },
  };
}
// Oriented rectangles, rather than a circular hitbox, keep glancing impacts believable.
export function contact(a, b) {
  const da = dimensions(a),
    db = dimensions(b);
  const aa = axes(a),
    bb = axes(b),
    dx = b.x - a.x,
    dy = b.y - a.y;
  let depth = Infinity,
    normal = null;
  for (const n of [aa.forward, aa.side, bb.forward, bb.side]) {
    const ra =
        da.length * Math.abs(n.x * aa.forward.x + n.y * aa.forward.y) +
        da.width * Math.abs(n.x * aa.side.x + n.y * aa.side.y),
      rb =
        db.length * Math.abs(n.x * bb.forward.x + n.y * bb.forward.y) +
        db.width * Math.abs(n.x * bb.side.x + n.y * bb.side.y),
      d = dx * n.x + dy * n.y,
      overlap = ra + rb - Math.abs(d);
    if (overlap <= 0) return null;
    if (overlap < depth) {
      depth = overlap;
      const sign = d >= 0 ? 1 : -1;
      normal = { x: n.x * sign, y: n.y * sign };
    }
  }
  return { ...normal, depth };
}
function armor(c, n) {
  const f = axes(c).forward,
    dot = f.x * n.x + f.y * n.y;
  return {
    factor: dot > 0.6 ? 1.3 : dot < -0.6 ? 0.5 : 1,
    part: dot > 0.6 ? 0 : dot < -0.6 ? 2 : f.x * n.y - f.y * n.x > 0 ? 1 : 3,
  };
}
export function hurt(g, c, amount, n, attacker = null) {
  if (!c.alive || amount <= 0) return;
  const a = armor(c, n),
    damage =
      ((amount * a.factor) / vehicleTuning(c).durability) *
      ((a.part === 0 && c.bumpers?.[0] === false) ||
      (a.part === 2 && c.bumpers?.[1] === false)
        ? 1.25
        : 1);
  c.health = Math.max(0, c.health - damage);
  c.dents[a.part] = Math.min(1, c.dents[a.part] + damage / 55);
  c.damageFlash = 0.16;
  c.wheels ??= [100, 100, 100, 100];
  c.bumpers ??= [true, true];
  c.bumperWear ??= [0, 0];
  if (a.part === 0 || a.part === 2)
    c.bumperWear[a.part === 0 ? 0 : 1] = Math.min(
      1,
      c.bumperWear[a.part === 0 ? 0 : 1] + damage / 50,
    );
  const f = axes(c),
    other = g.cars[attacker],
    lx = other
      ? (other.x - c.x) * f.forward.x + (other.y - c.y) * f.forward.y
      : a.part === 2
        ? -1
        : 1,
    ly = n.x * f.side.x + n.y * f.side.y,
    front = a.part === 0 || (a.part !== 2 && lx >= 0);
  const index = (front ? 0 : 2) + (ly > 0 ? 1 : 0);
  if (c.wheels[index] > 0) {
    c.wheels[index] -= damage * 1.85;
    if (c.wheels[index] <= 0) loseWheel(g, c, index, n);
  }
  if (damage > 12 && a.part === 0)
    for (let i = 0; i < 4; i++)
      g.effects.push({
        kind: "glass",
        x: c.x + f.forward.x * 10,
        y: c.y + f.forward.y * 10,
        vx: (g.fxRng() - 0.5) * 110,
        vy: (g.fxRng() - 0.5) * 110,
        life: 0.4 + g.fxRng() * 0.4,
        color: "#b1ceca",
      });

  if (attacker !== null) c.lastAttacker = attacker;
  if (!c.health) {
    c.alive = false;
    c.deadAge = 0;
    emit(g, "wreck", { id: c.id, x: c.x, y: c.y });
    if (g.cars[c.lastAttacker]?.team === 0 && c.team !== 0) {
      g.kos++;
      g.score += 500;
    }
    for (let i = 0; i < 18; i++)
      g.effects.push({
        x: c.x,
        y: c.y,
        vx: (g.rng() - 0.5) * 170,
        vy: (g.rng() - 0.5) * 170,
        life: 0.5 + g.rng(),
        kind: i % 3 ? "debris" : "smoke",
        color: c.color,
      });
  }
}
function escapeRun(g, c) {
  let best = null,
    bestScore = -Infinity;
  for (const turn of [-1.1, 1.1, -1.8, 1.8, Math.PI]) {
    const heading = c.a + turn,
      x = clamp(c.x + Math.cos(heading) * 190, 155, 1045),
      y = clamp(c.y + Math.sin(heading) * 190, 205, 625);
    const clearance = Math.min(
      ...g.cars.filter((o) => o !== c).map((o) => Math.hypot(o.x - x, o.y - y)),
    );
    const score =
      clearance - Math.abs(turn) * 18 + Math.hypot(x - c.x, y - c.y) * 0.25;
    if (score > bestScore) {
      bestScore = score;
      best = { x, y };
    }
  }
  c.escapeGoal = best;
  c.breakAway = 1.5;
  c.reverse = Math.hypot(c.vx, c.vy) < 65 ? 0.55 : 0;
}
export function raceInput(g, c) {
  if (g.mode === "trailer") return trailerInput(g, c);
  return circuitInput(g, c);
}
function circuitInput(g, c) {
  const angle = g.mode === "figure8" ? figureNearest(c).phase : trackAngle(c),
    speed = Math.hypot(c.vx, c.vy),
    lead = 0.25 + speed * 0.00065,
    lane = ((c.id % 3) - 1) * 21;
  const { x: tx, y: ty } =
    g.mode === "figure8"
      ? figurePoint(angle + lead, lane)
      : trackPoint(angle + lead, lane);
  let heading = Math.atan2(ty - c.y, tx - c.x);
  const obstacles = g.towing
    ? [...g.cars, ...g.cars.filter((o) => o !== c).map((o) => o.rv)]
    : g.cars;
  for (const other of obstacles) {
    if (other === c || other.retired) continue;
    const dx = other.x - c.x,
      dy = other.y - c.y,
      ahead = dx * Math.cos(c.a) + dy * Math.sin(c.a),
      side = -dx * Math.sin(c.a) + dy * Math.cos(c.a);
    if (ahead > 25 && ahead < 100 && Math.abs(side) < 45) {
      heading += (side > 0 ? -1 : 1) * 0.28;
      break;
    }
  }
  const error = wrap(heading - c.a);
  c.stuck = speed < 28 ? c.stuck + (g.dt ?? 0) : 0;
  if (c.stuck > 1) {
    c.reverse = 0.65;
    c.stuck = 0;
  }
  c.reverse = Math.max(0, c.reverse - (g.dt ?? 0));
  if (c.reverse > 0) return { throttle: -1, steer: -clamp(error * 2, -1, 1) };
  return {
    throttle: configs[g.difficulty].skill,
    steer: clamp(error * 2, -1, 1),
    brake: Math.abs(error) > 0.65 && speed > 165,
    boost:
      Math.abs(error) < 0.08 &&
      Math.abs(c.x - TRACK.x) < TRACK.halfStraight - 90 &&
      c.boost > 45,
  };
}
function trackWalls(g, c) {
  const shape = dimensions(c),
    qx = clamp(c.x, TRACK.x - TRACK.halfStraight, TRACK.x + TRACK.halfStraight),
    dx = c.x - qx,
    dy = c.y - TRACK.y,
    d = Math.hypot(dx, dy);
  const nx = d > 0.001 ? dx / d : 0,
    ny = d > 0.001 ? dy / d : 1,
    f = axes(c),
    extent =
      shape.length * Math.abs(nx * f.forward.x + ny * f.forward.y) +
      shape.width * Math.abs(nx * f.side.x + ny * f.side.y);
  const inner = d < TRACK.innerY + extent,
    outer = d > TRACK.outerY - extent;
  if (!inner && !outer) return;
  const radius = inner ? TRACK.innerY + extent : TRACK.outerY - extent;
  c.x = qx + nx * radius;
  c.y = TRACK.y + ny * radius;
  const sign = inner ? -1 : 1,
    impact = Math.max(0, (c.vx * nx + c.vy * ny) * sign);
  c.vx -= nx * sign * impact * 1.6;
  c.vy -= ny * sign * impact * 1.6;
  if (impact > 35)
    hitTireWall(
      g,
      qx + nx * (inner ? TRACK.innerY : TRACK.outerY),
      TRACK.y + ny * (inner ? TRACK.innerY : TRACK.outerY),
      { x: nx * sign, y: ny * sign },
      impact,
    );
  if (impact > 70 && c.alive) {
    hurt(g, c, (impact - 55) * 0.025, { x: nx * sign, y: ny * sign });
    emit(g, "impact", { power: impact / 300 });
  }
}
export function updateLap(c, g) {
  const angle = g?.mode === "figure8" ? figureNearest(c).phase : trackAngle(c);
  c.raceProgress += wrap(angle - c.raceAngle);
  c.raceAngle = angle;
  c.laps = Math.max(0, Math.floor(c.raceProgress / (Math.PI * 2)));
}
export function aiInput(g, c) {
  const cfg = configs[g.difficulty],
    dt = g.dt ?? 0;
  if (!c.alive || (g.towing && !c.rv?.attached)) return {};
  if (isRace(g)) return raceInput(g, c);
  if (g.mode === "team" && c.id % 2 === 1 && g.cars[c.id - 1].alive)
    return followPartner(g, c, g.cars[c.id - 1]);
  c.breakAway = Math.max(0, (c.breakAway ?? 0) - dt);
  c.think -= dt;
  const human = player(g),
    quiet = g.playerQuiet ?? 0;
  // Assign pursuers when the player stays out of the fight, without redirecting every rival.
  const hunters = g.cars
    .filter((o) => o.alive && o.team !== human.team)
    .sort(
      (a, b) =>
        Math.hypot(a.x - human.x, a.y - human.y) -
        Math.hypot(b.x - human.x, b.y - human.y),
    )
    .slice(
      0,
      quiet > 8
        ? g.difficulty === "rookie"
          ? 1
          : g.difficulty === "brutal"
            ? 3
            : 2
        : 1,
    );
  const pursuePlayer =
    c.id !== (g.playerId ?? 0) &&
    human.alive &&
    quiet > 4 &&
    hunters.includes(c);
  if (
    c.think <= 0 ||
    !g.cars[c.target]?.alive ||
    (pursuePlayer && c.target !== human.id)
  ) {
    const candidates = g.cars.filter(
      (o) => o.alive && o !== c && (g.mode !== "team" || o.team !== c.team),
    );
    let best = null,
      bestScore = Infinity;
    for (const o of candidates) {
      const dx = o.x - c.x,
        dy = o.y - c.y,
        distance = Math.hypot(dx, dy),
        angle = Math.abs(wrap(Math.atan2(dy, dx) - c.a));
      const assigned = g.cars.filter(
        (r) => r.alive && r !== c && r.target === o.id,
      ).length;
      const crowd = g.cars.filter(
        (r) => r !== c && r !== o && Math.hypot(r.x - o.x, r.y - o.y) < 110,
      ).length;
      const score =
        distance +
        angle * 90 +
        assigned * 190 +
        crowd * 120 -
        (100 - o.health) * 0.5 -
        (o.id === c.target ? 75 : 0) -
        (pursuePlayer && o.id === human.id ? 1600 : 0) +
        g.rng() * 25;
      if (score < bestScore) {
        best = o;
        bestScore = score;
      }
    }
    c.target = best?.id ?? null;
    c.think = 0.65 + g.rng() * 0.45;
  }
  const target = g.cars[c.target];
  if (!target?.alive) return {};
  const speed = Math.hypot(c.vx, c.vy),
    distance = Math.hypot(target.x - c.x, target.y - c.y);
  c.stuck = speed < 35 ? c.stuck + dt : Math.max(0, c.stuck - dt * 2);
  if (c.stuck > 0.75 && c.breakAway <= 0) {
    escapeRun(g, c);
    c.stuck = 0;
  }
  const targetSpeed = Math.hypot(target.vx, target.vy),
    chasing =
      targetSpeed > 130 &&
      (target.x - c.x) * target.vx + (target.y - c.y) * target.vy > 0;
  const lead =
    (chasing ? 2.1 : clamp(distance / (190 + targetSpeed), 0.2, 1.25)) *
    cfg.skill;
  let tx = clamp(target.x + target.vx * lead, 125, 1075),
    ty = clamp(target.y + target.vy * lead, 180, 650);
  if (chasing && distance > 80) {
    tx = tx * 0.82 + 600 * 0.18;
    ty = ty * 0.82 + 415 * 0.18;
  }
  if (c.breakAway > 0 && c.escapeGoal) {
    tx = c.escapeGoal.x;
    ty = c.escapeGoal.y;
  }
  let heading = Math.atan2(ty - c.y, tx - c.x);
  // Steer around intervening wrecks and cars instead of pushing through a pileup.
  const fx = Math.cos(heading),
    fy = Math.sin(heading);
  for (const o of g.cars) {
    if (o === c || (o === target && c.breakAway <= 0)) continue;
    const dx = o.x - c.x,
      dy = o.y - c.y,
      ahead = dx * fx + dy * fy,
      lateral = dx * -fy + dy * fx;
    if (ahead > 15 && ahead < 135 && Math.abs(lateral) < 57) {
      const side = lateral > 0 ? -1 : lateral < 0 ? 1 : c.id % 2 ? 1 : -1;
      tx = o.x - fy * side * 95;
      ty = o.y + fx * side * 95;
      heading = Math.atan2(ty - c.y, tx - c.x);
      break;
    }
  }
  // A forward lookahead bends the route away from barriers before impact.
  const look = 80 + speed * 0.35,
    lx = c.x + Math.cos(c.a) * look,
    ly = c.y + Math.sin(c.a) * look;
  const edgeX = lx < 135 ? 180 : lx > 1065 ? 1020 : null,
    edgeY = ly < 190 ? 230 : ly > 640 ? 600 : null;
  if (edgeX !== null || edgeY !== null) {
    tx = edgeX ?? clamp(tx, 180, 1020);
    ty = edgeY ?? clamp(ty, 230, 600);
    heading = Math.atan2(ty - c.y, tx - c.x);
  }
  const error = wrap(heading - c.a);
  let steer = clamp(error * 1.8, -1, 1);
  c.reverse = Math.max(0, c.reverse - dt);
  if (c.reverse > 0) return { throttle: -1, steer: -steer, brake: false };
  if (Math.abs(error) > 2.5 && distance < 110 && speed < 55) {
    c.reverse = 0.5;
    return { throttle: -1, steer: -steer };
  }
  const nearWall = c.x < 175 || c.x > 1025 || c.y < 225 || c.y > 605;
  return {
    throttle: Math.abs(error) > 1.7 ? 0.5 : cfg.skill,
    steer,
    brake: Math.abs(error) > 1.1 && speed > 150,
    boost:
      c.breakAway <= 0 &&
      Math.abs(error) < 0.18 &&
      distance > 140 &&
      distance < 700 &&
      !nearWall &&
      c.boost > 25,
  };
}
function drive(g, c, dt, a) {
  const tuning = vehicleTuning(c),
    body = dimensions(c),
    lost = (c.wheels ?? []).filter((v) => v <= 0).length,
    frontLost = (c.wheels ?? []).slice(0, 2).filter((v) => v <= 0).length;
  c.damageFlash = Math.max(0, c.damageFlash - dt);
  c.deadAge += c.alive ? 0 : dt;
  const f = axes(c).forward,
    forward = c.vx * f.x + c.vy * f.y,
    side = -c.vx * f.y + c.vy * f.x;
  c.steer = clamp(a.steer || 0, -1, 1);
  c.brake = !!a.brake && c.alive;
  c.boosting = !!a.boost && c.alive && c.boost > 0 && (a.throttle || 0) > 0;
  if (c.alive) {
    const throttle = clamp(a.throttle || 0, -1, 1),
      accel =
        throttle < 0 && forward > 20
          ? isRace(g)
            ? -420
            : -850
          : throttle *
            (throttle < 0 && !isRace(g) ? 400 : 255) *
            (1 - lost * 0.13);
    c.vx +=
      ((f.x * (accel + (c.boosting ? 285 : 0)) * tuning.speed) /
        Math.pow(tuning.weight, 0.35)) *
      dt;
    c.vy +=
      ((f.y * (accel + (c.boosting ? 285 : 0)) * tuning.speed) /
        Math.pow(tuning.weight, 0.35)) *
      dt;
    c.boost = clamp(c.boost + (c.boosting ? -37 : 12) * dt, 0, 100);
    c.a +=
      c.steer *
      2.35 *
      tuning.handling *
      (1 - frontLost * 0.25 - (lost - frontLost) * 0.08) *
      clamp(Math.abs(forward) / 85, 0, 1) *
      (forward < 0 ? -1 : 1) *
      (c.brake ? 1.4 : 1) *
      dt;
  }
  const pull =
    (c.wheels?.[0] <= 0 ? -1 : 0) +
    (c.wheels?.[1] <= 0 ? 1 : 0) +
    (c.wheels?.[2] <= 0 ? -0.45 : 0) +
    (c.wheels?.[3] <= 0 ? 0.45 : 0);
  c.a += pull * 0.27 * clamp(Math.abs(forward) / 80, 0, 1) * dt;
  const grip = c.alive ? (c.brake ? 1.1 : 6.5) * (1 - lost * 0.17) : 2.3,
    friction = (c.alive ? 0.52 + lost * 0.2 : 2.3) + (c.brake ? 1.7 : 0);
  c.vx -= -f.y * side * Math.min(1, grip * dt);
  c.vy -= f.x * side * Math.min(1, grip * dt);
  c.vx *= Math.exp(-friction * dt);
  c.vy *= Math.exp(-friction * dt);
  const limit = c.boosting
      ? g.towing
        ? 265
        : 330
      : forward < 0
        ? g.towing
          ? 90
          : 120
        : g.towing
          ? 205
          : 235,
    speed = Math.hypot(c.vx, c.vy);
  const damagedLimit = limit * tuning.speed * (1 - lost * 0.12);
  if (speed > damagedLimit) {
    c.vx *= damagedLimit / speed;
    c.vy *= damagedLimit / speed;
  }
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.trail += dt;
  if (c.alive && speed > 50 && c.trail > 0.05) {
    c.trail = 0;
    const sliding = c.brake || Math.abs(side) > 25;
    const old = c.trackPoint;
    g.skids.push({
      x: c.x,
      y: c.y,
      a: c.a,
      age: 0,
      strength: sliding ? 0.35 : 0.12,
      axle: body.length * (19 / 30),
      track: body.width * (14.8 / 16),
      width: body.width * (6 / 16),
      fromX: old?.x,
      fromY: old?.y,
      fromA: old?.a,
    });
    c.trackPoint = { x: c.x, y: c.y, a: c.a };
    const rng = g.fxRng;
    for (const wheel of [-1, 1]) {
      const x =
          c.x - f.x * body.length * 0.65 - f.y * wheel * body.width * 0.94,
        y = c.y - f.y * body.length * 0.65 + f.x * wheel * body.width * 0.94,
        direction = forward < 0 ? -1 : 1;
      const life = 0.45 + rng() * 0.4;
      g.effects.push({
        kind: "dust",
        x,
        y,
        vx: -c.vx * 0.12 + (rng() - 0.5) * 28,
        vy: -c.vy * 0.12 + (rng() - 0.5) * 28,
        life,
        duration: life,
        r: sliding ? 9 : 5,
      });
      if (g.round === 5 && c.alive && speed > 55) {
        const m = 0.45 + rng() * 0.5;
        g.effects.push({
          kind: "mud",
          owner: c.id,
          rng: rng(),
          x: x - f.x * 5,
          y: y - f.y * 5,
          vx: -c.vx * m + (rng() - 0.5) * 65,
          vy: -c.vy * m + (rng() - 0.5) * 65,
          z: 2 + rng() * 8,
          vz: 55 + rng() * 80,
          life: 0.65 + rng() * 0.6,
          r: 2 + rng() * 3,
        });
      }
      if (sliding || c.boosting)
        g.effects.push({
          kind: "dirt",
          x,
          y,
          vx: -f.x * direction * (35 + rng() * 65) + (rng() - 0.5) * 80,
          vy: -f.y * direction * (35 + rng() * 65) + (rng() - 0.5) * 80,
          z: 2,
          vz: 30 + rng() * 40,
          life: 0.5 + rng() * 0.3,
        });
    }
  } else if (speed < 30) c.trackPoint = null;
  if (isRace(g)) {
    if (c.onTrailer) return;
    if (g.mode === "figure8") figureWalls(g, c);
    else trackWalls(g, c);
    return;
  }
  const shape = dimensions(c);
  const fx =
      Math.abs(Math.cos(c.a)) * shape.length +
      Math.abs(Math.sin(c.a)) * shape.width,
    fy =
      Math.abs(Math.sin(c.a)) * shape.length +
      Math.abs(Math.cos(c.a)) * shape.width;
  for (const [axis, min, max, nx, ny] of [
    ["x", ARENA.left + fx, ARENA.right - fx, 1, 0],
    ["y", ARENA.top + fy, ARENA.bottom - fy, 0, 1],
  ]) {
    if (c[axis] < min || c[axis] > max) {
      const sign = c[axis] < min ? -1 : 1,
        n = { x: nx * sign, y: ny * sign },
        impact = Math.max(0, c.vx * n.x + c.vy * n.y);
      c[axis] = clamp(c[axis], min, max);
      c.vx -= n.x * impact * 1.6;
      c.vy -= n.y * impact * 1.6;
      if (impact > 35)
        hitTireWall(
          g,
          nx ? (sign < 0 ? ARENA.left : ARENA.right) : c.x,
          ny ? (sign < 0 ? ARENA.top : ARENA.bottom) : c.y,
          n,
          impact,
        );
      if (impact > 60 && c.alive) {
        hurt(g, c, (impact - 45) * 0.035, n);
        g.shake = Math.max(g.shake, impact * 0.015);
        emit(g, "impact", { power: impact / 300 });
      }
    }
  }
}
export function step(g, dt, input = {}) {
  dt = clamp(dt, 0, 0.04);
  g.events = [];
  if (
    g.state === "selecting" ||
    g.state === "paused" ||
    g.state === "over" ||
    g.state === "complete"
  )
    return;
  g.dt = dt;
  g.time += dt;
  updateDebris(g, dt);
  updateTireWall(g, dt);
  for (const c of g.cars)
    if (c.finished) {
      c.finishAge = (c.finishAge ?? 0) + dt;
      if (c.finishAge > 0.85) {
        c.retired = true;
        c.onTrailer = false;
      }
    }

  g.shake *= Math.exp(-dt * 12);
  for (const e of g.effects) {
    e.life -= dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.vx *= Math.exp(-dt * 2);
    e.vy *= Math.exp(-dt * 2);
    if (e.kind === "mud") {
      e.vz -= 230 * dt;
      e.z = Math.max(0, e.z + e.vz * dt);
      if (e.z === 0) {
        e.vz = 0;
        e.vx *= 0.55;
        e.vy *= 0.55;
      }
      for (const target of g.cars) {
        if (!target.alive || target.id === e.owner) continue;
        const dx = target.x - e.x,
          dy = target.y - e.y;
        if (dx * dx + dy * dy < Math.pow(dimensions(target).length * 0.72, 2)) {
          target.mudSpots ??= [];
          const f = axes(target);
          target.mudSpots.push({
            x:
              ((dx * f.forward.x + dy * f.forward.y) /
                dimensions(target).length) *
              30,
            y:
              ((dx * f.side.x + dy * f.side.y) / dimensions(target).width) * 15,
            r: 2 + e.rng * 3,
          });
          target.mudSpots = target.mudSpots.slice(-18);
          e.life = 0;
          break;
        }
      }
    } else if (e.kind === "dirt") {
      e.vz -= 180 * dt;
      e.z = Math.max(0, e.z + e.vz * dt);
      if (e.z === 0 && e.vz < 0) e.vz *= -0.2;
    }
  }
  g.effects = g.effects.filter((e) => e.life > 0).slice(-650);
  for (const s of g.skids) s.age += dt;
  g.skids = g.skids.filter((s) => s.age < 45).slice(-1400);
  for (const k of Object.keys(g.contacts)) {
    g.contacts[k] -= dt;
    if (g.contacts[k] <= 0) delete g.contacts[k];
  }
  if (g.state === "countdown") {
    const before = Math.ceil(g.countdown);
    g.countdown -= dt;
    if (Math.ceil(g.countdown) !== before) emit(g, "beep");
    if (g.countdown <= 0) {
      g.state = "playing";
      emit(g, "go");
    }
    return;
  }
  if (g.state === "finishing") {
    g.finishAge += dt;
    if (g.rig) moveRig(g, dt);
    for (const c of g.cars) {
      if (c.onTrailer && g.rig) driveDeck(g, c, dt, { brake: true });
      else drive(g, c, dt, {});
    }
    if (g.towing) updateRVs(g, dt);
    if (g.mode === "team") chains(g, dt);
    if (g.finishAge > 2.6) {
      if (g.qualified) nextRound(g);
      else {
        g.state = "over";
        emit(g, "over");
      }
    }
    return;
  }
  g.elapsed += dt;
  g.playerQuiet = (g.playerQuiet ?? 0) + dt;
  if (g.mode === "trailer") {
    g.rig.previousBed = { ...g.rig.bed };
    for (const c of g.cars) c.previousPose = { x: c.x, y: c.y, a: c.a };
    moveRig(g, dt);
  }
  if (g.mode === "team" && !player(g).alive) {
    const ally = g.cars.find((c) => c.team === 0 && c.alive);
    if (ally) g.playerId = ally.id;
  }
  for (const c of g.cars) {
    if (c.retired || c.finished) continue;
    const a = c.alive
      ? c.id === (g.playerId ?? 0)
        ? input
        : aiInput(g, c)
      : {};
    if (c.onTrailer && g.mode === "trailer") driveDeck(g, c, dt, a);
    else drive(g, c, dt, a);
  }
  if (g.towing) updateRVs(g, dt);
  if (g.mode === "team") chains(g, dt);
  if (g.mode === "trailer") {
    boardTrailer(g, dt);
    for (const c of g.cars) {
      if (c.onTrailer) continue;
      const n = contact(c, g.rig.truck);
      if (n) {
        c.x -= n.x * (n.depth + 0.1);
        c.y -= n.y * (n.depth + 0.1);
        const closing = Math.max(
          0,
          (c.vx - Math.cos(g.rig.truck.a) * g.rig.speed) * n.x +
            (c.vy - Math.sin(g.rig.truck.a) * g.rig.speed) * n.y,
        );
        c.vx -= n.x * closing * 1.3;
        c.vy -= n.y * closing * 1.3;
        if (closing > 60) hurt(g, c, (closing - 40) * 0.045, n);
      }
    }
  }
  for (let i = 0; i < g.cars.length; i++)
    for (let j = i + 1; j < g.cars.length; j++) {
      const a = g.cars[i],
        b = g.cars[j],
        n = contact(a, b);
      if (!n || a.retired || b.retired) continue;
      const ma = (a.alive ? 1 : 0.3) / vehicleTuning(a).weight,
        mb = (b.alive ? 1 : 0.3) / vehicleTuning(b).weight,
        sum = ma + mb,
        overlap = n.depth + 0.1;
      a.x -= (n.x * overlap * ma) / sum;
      a.y -= (n.y * overlap * ma) / sum;
      b.x += (n.x * overlap * mb) / sum;
      b.y += (n.y * overlap * mb) / sum;
      const closing = (a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y;
      if (closing <= 0) continue;
      const impulse = (closing * 1.35) / sum;
      a.vx -= impulse * n.x * ma;
      a.vy -= impulse * n.y * ma;
      b.vx += impulse * n.x * mb;
      b.vy += impulse * n.y * mb;
      const key = i + "-" + j;
      if (closing > 45 && !g.contacts[key]) {
        g.contacts[key] = 0.35;
        if (a.alive && b.alive && (i === 0 || j === 0)) g.playerQuiet = 0;
        for (const car of [a, b])
          if (car.id !== 0 && car.alive && (car.breakAway ?? 0) <= 0)
            escapeRun(g, car);
        if (closing > 110 && g.rng() < 0.18) trySnag(g, a, b, n);
        const damage = (closing - 30) * 0.06 * configs[g.difficulty].damage;
        const attackerA = a.alive ? a.id : null,
          attackerB = b.alive ? b.id : null;
        hurt(g, a, damage, n, attackerB);
        hurt(g, b, damage, { x: -n.x, y: -n.y }, attackerA);
        if (
          (a.team === 0 || b.team === 0) &&
          (g.mode !== "team" || a.team !== b.team)
        ) {
          g.hits++;
          g.score += Math.round(closing * 0.5);
        }
        g.shake = Math.max(g.shake, closing * 0.025);
        emit(g, "impact", { power: closing / 330 });
        for (let d = 0; d < 8; d++) {
          const life = 0.5 + g.fxRng() * 0.6;
          g.effects.push({
            kind: "dust",
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            vx: (g.fxRng() - 0.5) * 90,
            vy: (g.fxRng() - 0.5) * 90,
            life,
            duration: life,
            r: 10,
          });
        }
        for (let k = 0; k < 8; k++)
          g.effects.push({
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            vx: (g.rng() - 0.5) * 200,
            vy: (g.rng() - 0.5) * 200,
            life: 0.2 + g.rng() * 0.35,
            kind: "spark",
          });
      }
    }
  if (g.rig) {
    const b = g.rig.bed,
      f = { x: Math.cos(b.a), y: Math.sin(b.a) };
    for (const c of g.cars)
      if (c.onTrailer) {
        const dx = c.x - b.x,
          dy = c.y - b.y;
        c.deckU = dx * f.x + dy * f.y;
        c.deckV = -dx * f.y + dy * f.x;
        if (Math.abs(c.deckV) > b.width - dimensions(c).width - 2) c.parked = 0;
        if (Math.abs(c.deckV) > b.width + 5) {
          c.onTrailer = false;
          c.parked = 0;
        }
      }
  }
  resolveSnags(g, dt);
  if (g.towing) collideRVs(g, dt);
  const alive = g.cars.filter((c) => c.alive && !c.retired),
    p = player(g);
  if (isRace(g) && g.mode !== "trailer")
    for (const c of alive) if (!c.finished) updateLap(c, g);
  if (isRace(g)) {
    const finishers = alive
      .filter(
        (c) =>
          !c.finished &&
          (g.mode === "trailer"
            ? (c.parked ?? 0) >= 1
            : c.laps >= 5 && (!g.towing || c.rv.attached)),
      )
      .sort((a, b) =>
        g.mode === "trailer"
          ? (b.parked ?? 0) - (a.parked ?? 0)
          : b.raceProgress - a.raceProgress,
      );
    for (const c of finishers) {
      c.finished = true;
      c.finishAge = 0;
      c.place = g.finishOrder.length + 1;
      g.finishOrder.push(c.id);
      emit(g, "placed", { id: c.id, place: c.place });
    }
  }
  let ended = false,
    place = null;
  if (isRace(g)) {
    if (p.finished) {
      place = p.place;
      ended = true;
    } else if (
      !p.alive ||
      (g.towing && !p.rv.attached) ||
      g.finishOrder.length >= 3
    )
      ended = true;
  } else if (!p.alive) {
    place = alive.length + 1;
    ended = true;
  } else if (alive.length <= 1) {
    place = 1;
    ended = true;
  }
  if (ended) {
    g.placement = place;
    g.qualified = place !== null && place <= 3;
    g.winner = isRace(g)
      ? (g.finishOrder[0] ?? null)
      : alive.length === 1
        ? alive[0].id
        : null;
    g.state = "finishing";
    g.finishAge = 0;
    if (g.qualified)
      g.score += [0, 1500, 900, 500][place] + Math.round(p.health * 10);
    emit(g, g.qualified ? "win" : "out");
  }
}

function figureWalls(g, c) {
  const p = figureNearest(c),
    dx = c.x - p.x,
    dy = c.y - p.y,
    d = Math.hypot(dx, dy),
    n = d > 0.01 ? { x: dx / d, y: dy / d } : { x: 0, y: 1 },
    f = axes(c),
    shape = dimensions(c),
    extent =
      shape.length * Math.abs(n.x * f.forward.x + n.y * f.forward.y) +
      shape.width * Math.abs(n.x * f.side.x + n.y * f.side.y),
    limit = TRACK.figureHalfWidth - extent;
  if (d > limit) {
    c.x = p.x + n.x * limit;
    c.y = p.y + n.y * limit;
    const impact = Math.max(0, c.vx * n.x + c.vy * n.y);
    c.vx -= n.x * impact * 1.6;
    c.vy -= n.y * impact * 1.6;
    if (impact > 35)
      hitTireWall(
        g,
        p.x + n.x * TRACK.figureHalfWidth,
        p.y + n.y * TRACK.figureHalfWidth,
        n,
        impact,
      );
    if (impact > 75) hurt(g, c, (impact - 60) * 0.025, n);
  }
}
function followPartner(g, c, leader) {
  const f = axes(leader),
    tx = clamp(leader.x - f.forward.x * 65 + f.side.x * 65, 145, 1055),
    ty = clamp(leader.y - f.forward.y * 65 + f.side.y * 65, 195, 635),
    error = wrap(Math.atan2(ty - c.y, tx - c.x) - c.a),
    d = Math.hypot(tx - c.x, ty - c.y);
  return {
    throttle: d < 30 ? 0.1 : Math.abs(error) > 2 && d < 100 ? -0.7 : 0.9,
    steer: clamp(error * 1.8, -1, 1),
    brake: d < 20,
    boost: d > 140 && Math.abs(error) < 0.15,
  };
}
export function chains(g, dt) {
  for (let k = 0; k < 3; k++)
    for (let i = 0; i < g.cars.length; i += 2) {
      const a = g.cars[i],
        b = g.cars[i + 1];
      if (!b) continue;
      const da = dimensions(a),
        db = dimensions(b),
        ax = a.x - Math.cos(a.a) * da.length,
        ay = a.y - Math.sin(a.a) * da.length,
        bx = b.x - Math.cos(b.a) * db.length,
        by = b.y - Math.sin(b.a) * db.length,
        dx = bx - ax,
        dy = by - ay,
        d = Math.hypot(dx, dy);
      if (d <= 92) continue;
      const nx = dx / d,
        ny = dy / d,
        ma = a.alive ? 1 : 0.3,
        mb = b.alive ? 1 : 0.3,
        sum = ma + mb,
        correction = (d - 92) * 0.7;
      a.x += (nx * correction * ma) / sum;
      a.y += (ny * correction * ma) / sum;
      b.x -= (nx * correction * mb) / sum;
      b.y -= (ny * correction * mb) / sum;
      const separating = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (separating > 0) {
        a.vx += (nx * separating * ma) / sum;
        a.vy += (ny * separating * ma) / sum;
        b.vx -= (nx * separating * mb) / sum;
        b.vy -= (ny * separating * mb) / sum;
      }
    }
}
function moveRig(g, dt, initial = false) {
  const r = g.rig;
  r.phase +=
    (r.speed / (4 * TRACK.halfStraight + 2 * Math.PI * TRACK.lineY)) *
    Math.PI *
    2 *
    dt;
  Object.assign(r.truck, trackPoint(r.phase));
  const hitch = {
    x: r.truck.x - Math.cos(r.truck.a) * 50,
    y: r.truck.y - Math.sin(r.truck.a) * 50,
  };
  if (initial) r.bed.a = r.truck.a;
  else r.bed.a += wrap(r.truck.a - r.bed.a) * Math.min(1, dt * 2);
  r.bed.x = hitch.x - Math.cos(r.bed.a) * r.bed.length;
  r.bed.y = hitch.y - Math.sin(r.bed.a) * r.bed.length;
}
function trailerInput(g, c) {
  if (c.onTrailer)
    return {
      throttle: c.deckU < -5 ? 0.65 : 0,
      brake: c.deckU >= -5,
      steer: clamp(-(c.deckV ?? 0) * 0.06, -1, 1),
    };
  const b = g.rig.bed,
    f = { x: Math.cos(b.a), y: Math.sin(b.a) },
    dx = c.x - b.x,
    dy = c.y - b.y,
    u = dx * f.x + dy * f.y,
    v = -dx * f.y + dy * f.x,
    distance = Math.hypot(dx, dy),
    phaseGap = (trackAngle(b) - trackAngle(c) + Math.PI * 2) % (Math.PI * 2),
    headingError = wrap(b.a - c.a);
  // Stay on the circuit until the rear ramp is genuinely ahead and within reach.
  const local =
    distance < 270 &&
    phaseGap < 0.9 &&
    u < -b.length + 10 &&
    u > -b.length - 250 &&
    Math.abs(v) < 85 &&
    Math.abs(headingError) < 0.75;
  c.trailerApproach = local ? "align" : "chase";
  if (!local) return circuitInput(g, c);
  const margin = Math.max(5, b.width - dimensions(c).width - 3),
    aligned = Math.abs(v) < margin && Math.abs(headingError) < 0.18,
    targetHeading =
      b.a + Math.atan2(-v, Math.max(65, Math.min(150, -u - b.length))),
    error = wrap(targetHeading - c.a),
    speed = Math.hypot(c.vx, c.vy),
    desired = aligned ? g.rig.speed + 48 : g.rig.speed + 18;
  return {
    throttle: speed < desired ? 1 : 0.2,
    steer: clamp(error * 2.2, -1, 1),
    brake: speed > desired + 35 || (Math.abs(error) > 0.6 && speed > 135),
    boost: false,
  };
}
export function boardTrailer(g, dt) {
  const b = g.rig.bed,
    old = g.rig.previousBed ?? b,
    f = { x: Math.cos(b.a), y: Math.sin(b.a) },
    of = { x: Math.cos(old.a), y: Math.sin(old.a) };
  for (const c of g.cars) {
    if (!c.alive || c.onTrailer || c.retired) continue;
    const shape = dimensions(c),
      prev = c.previousPose ?? c,
      dx = c.x - b.x,
      dy = c.y - b.y,
      odx = prev.x - old.x,
      ody = prev.y - old.y,
      u = dx * f.x + dy * f.y,
      v = -dx * f.y + dy * f.x,
      ou = odx * of.x + ody * of.y,
      ov = -odx * of.y + ody * of.x,
      angle = wrap(c.a - b.a),
      oldAngle = wrap(prev.a - old.a),
      sideExtent =
        shape.width * Math.abs(Math.cos(angle)) +
        shape.length * Math.abs(Math.sin(angle)),
      oldSide =
        shape.width * Math.abs(Math.cos(oldAngle)) +
        shape.length * Math.abs(Math.sin(oldAngle)),
      nose = u + Math.cos(angle) * shape.length,
      oldNose = ou + Math.cos(oldAngle) * shape.length,
      relative = (u - ou) / Math.max(0.001, dt);
    // Only a swept crossing of the open rear edge can put a road car on the deck.
    if (
      oldNose <= -old.length + 0.5 &&
      nose >= -b.length - 0.5 &&
      nose < -b.length + 18 &&
      Math.abs(v) + sideExtent <= b.width - 1 &&
      Math.abs(ov) + oldSide <= old.width - 1 &&
      relative > 2 &&
      Math.abs(angle) < 0.3
    ) {
      c.onTrailer = true;
      c.deckU = u;
      c.deckV = v;
      c.deckSpeed = clamp(relative, 2, 90);
      c.parked = 0;
      emit(g, "beep");
      continue;
    }
    const n = contact(c, {
      x: b.x,
      y: b.y,
      a: b.a,
      collider: { length: b.length, width: b.width },
    });
    if (!n) continue;
    c.x -= n.x * (n.depth + 0.2);
    c.y -= n.y * (n.depth + 0.2);
    const bvx = (b.x - old.x) / Math.max(0.001, dt),
      bvy = (b.y - old.y) / Math.max(0.001, dt),
      impact = Math.max(0, (c.vx - bvx) * n.x + (c.vy - bvy) * n.y);
    c.vx -= n.x * impact * 1.2;
    c.vy -= n.y * impact * 1.2;
    const key = "trailer-" + c.id;
    if (impact > 60 && !g.contacts[key]) {
      g.contacts[key] = 0.35;
      hurt(g, c, (impact - 45) * 0.035, n);
      emit(g, "impact", { power: impact / 300 });
    }
  }
}
function driveDeck(g, c, dt, a) {
  c.boosting = false;
  c.brake = !!a.brake;
  c.steer = clamp(a.steer ?? 0, -1, 1);
  const b = g.rig.bed;
  c.deckSpeed =
    (c.deckSpeed + (a.throttle ?? 0) * 150 * dt) *
    Math.exp(-dt * (a.brake ? 8 : 2));
  c.deckSpeed = clamp(c.deckSpeed, -60, 90);
  c.deckU += c.deckSpeed * dt;
  c.deckV += clamp(a.steer ?? 0, -1, 1) * 24 * dt;
  c.a = b.a;
  c.x = b.x + Math.cos(b.a) * c.deckU - Math.sin(b.a) * c.deckV;
  c.y = b.y + Math.sin(b.a) * c.deckU + Math.cos(b.a) * c.deckV;
  c.vx = Math.cos(b.a) * (g.rig.speed + c.deckSpeed);
  c.vy = Math.sin(b.a) * (g.rig.speed + c.deckSpeed);
  const shape = dimensions(c);
  if (
    Math.abs(c.deckV) > b.width + 5 ||
    c.deckU < -b.length - shape.length ||
    c.deckU > b.length - shape.length
  ) {
    c.onTrailer = false;
    c.parked = 0;
    return;
  }
  c.parked =
    Math.abs(c.deckU) < b.length - shape.length - 4 &&
    Math.abs(c.deckV) < b.width - shape.width - 2 &&
    Math.abs(c.deckSpeed) < 12
      ? (c.parked ?? 0) + dt
      : 0;
}
function camperDamage(g, rv, amount) {
  if (!rv.attached) return;
  rv.health = Math.max(0, rv.health - amount * 4);
  if (rv.health === 0) {
    rv.attached = false;
    emit(g, "wreck", { id: rv.owner, x: rv.x, y: rv.y });
  }
}
export function updateRVs(g, dt) {
  for (const c of g.cars) {
    const r = c.rv;
    if (!r) continue;
    if (!r.attached) {
      r.vx *= Math.exp(-dt * 3);
      r.vy *= Math.exp(-dt * 3);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      continue;
    }
    const oldX = r.x,
      oldY = r.y,
      f = axes(c).forward,
      hx = c.x - f.x * (dimensions(c).length + 12),
      hy = c.y - f.y * (dimensions(c).length + 12),
      ax = r.x - Math.cos(r.a) * 12,
      ay = r.y - Math.sin(r.a) * 12;
    r.a = c.a + clamp(wrap(Math.atan2(hy - ay, hx - ax) - c.a), -1.3, 1.3);
    r.x = hx - Math.cos(r.a) * r.collider.length;
    r.y = hy - Math.sin(r.a) * r.collider.length;
    r.vx = (r.x - oldX) / Math.max(dt, 0.001);
    r.vy = (r.y - oldY) / Math.max(dt, 0.001);
    r.raceAngle = c.raceAngle;
    const p = figureNearest(r, c.raceAngle),
      dx = r.x - p.x,
      dy = r.y - p.y,
      d = Math.hypot(dx, dy);
    if (d > 1) {
      const n = { x: dx / d, y: dy / d },
        f = axes(r),
        extent =
          r.collider.length * Math.abs(n.x * f.forward.x + n.y * f.forward.y) +
          r.collider.width * Math.abs(n.x * f.side.x + n.y * f.side.y),
        limit = TRACK.figureHalfWidth - extent;
      if (d > limit) {
        r.x = p.x + n.x * limit;
        r.y = p.y + n.y * limit;
        const impact = Math.max(0, r.vx * n.x + r.vy * n.y);
        if (impact > 90) camperDamage(g, r, (impact - 75) * dt * 0.15);
      }
    }
  }
}
export function collideRVs(g, dt) {
  const rigs = g.cars.filter((c) => c.rv && !c.retired);
  for (const owner of rigs) {
    const r = owner.rv;
    for (const c of g.cars) {
      if (c === owner || c.retired) continue;
      const n = contact(c, r);
      if (!n) continue;
      c.x -= n.x * (n.depth + 0.1) * 0.55;
      c.y -= n.y * (n.depth + 0.1) * 0.55;
      r.x += n.x * (n.depth + 0.1) * 0.45;
      r.y += n.y * (n.depth + 0.1) * 0.45;
      const closing = (c.vx - r.vx) * n.x + (c.vy - r.vy) * n.y;
      if (closing <= 0) continue;
      const impulse = closing * 0.65;
      c.vx -= n.x * impulse;
      c.vy -= n.y * impulse;
      if (r.attached) {
        owner.vx += n.x * impulse * 0.25;
        owner.vy += n.y * impulse * 0.25;
      }
      r.vx += n.x * impulse * 0.5;
      r.vy += n.y * impulse * 0.5;
      const key = "rv-" + owner.id + "-" + c.id;
      if (closing > 45 && !g.contacts[key]) {
        g.contacts[key] = 0.4;
        camperDamage(g, r, (closing - 35) * 0.055);
        hurt(g, c, (closing - 35) * 0.025, n, owner.id);
        emit(g, "impact", { power: closing / 330 });
      }
    }
  }
  for (let i = 0; i < rigs.length; i++)
    for (let j = i + 1; j < rigs.length; j++) {
      const a = rigs[i].rv,
        b = rigs[j].rv,
        n = contact(a, b);
      if (!n) continue;
      a.x -= n.x * n.depth * 0.5;
      a.y -= n.y * n.depth * 0.5;
      b.x += n.x * n.depth * 0.5;
      b.y += n.y * n.depth * 0.5;
      const closing = (a.vx - b.vx) * n.x + (a.vy - b.vy) * n.y,
        key = "rv-rv-" + i + "-" + j;
      if (closing > 50 && !g.contacts[key]) {
        g.contacts[key] = 0.4;
        camperDamage(g, a, (closing - 40) * 0.04);
        camperDamage(g, b, (closing - 40) * 0.04);
        emit(g, "impact", { power: closing / 330 });
      }
    }
  // The rigid tow bar stays attached after collision resolution; rotation remains free.
  for (const c of rigs) {
    const r = c.rv;
    if (!r.attached) continue;
    const f = axes(c).forward,
      hx = c.x - f.x * (dimensions(c).length + 12),
      hy = c.y - f.y * (dimensions(c).length + 12);
    r.a = c.a + clamp(wrap(Math.atan2(hy - r.y, hx - r.x) - c.a), -1.3, 1.3);
    r.x = hx - Math.cos(r.a) * r.collider.length;
    r.y = hy - Math.sin(r.a) * r.collider.length;
  }
}
export function loseWheel(g, c, index, n = { x: 0, y: 0 }) {
  if (c.wheels[index] === -999) return;
  c.wheels[index] = -999;
  const f = axes(c),
    side = index % 2 ? 1 : -1,
    x = index < 2 ? dimensions(c).length * 0.6 : -dimensions(c).length * 0.63;
  g.debris.push({
    kind: "wheel",
    x: c.x + f.forward.x * x + f.side.x * side * dimensions(c).width,
    y: c.y + f.forward.y * x + f.side.y * side * dimensions(c).width,
    vx: c.vx * 0.4 + n.x * 75 + f.side.x * side * 45,
    vy: c.vy * 0.4 + n.y * 75 + f.side.y * side * 45,
    a: c.a,
    spin: side * 9,
  });
  emit(g, "wheel", { id: c.id });
}
export function trySnag(g, a, b, n) {
  if (
    g.snags.some(
      (s) => s.a === a.id || s.b === a.id || s.a === b.id || s.b === b.id,
    )
  )
    return false;
  const aa = armor(a, n),
    bb = armor(b, { x: -n.x, y: -n.y }),
    pa = aa.part === 0 ? 0 : aa.part === 2 ? 1 : null,
    pb = bb.part === 0 ? 0 : bb.part === 2 ? 1 : null;
  if (pa === null || pb === null || !a.bumpers?.[pa] || !b.bumpers?.[pb])
    return false;
  g.snags.push({
    a: a.id,
    b: b.id,
    pa,
    pb,
    age: 0,
    rest: Math.hypot(b.x - a.x, b.y - a.y),
  });
  return true;
}
export function resolveSnags(g, dt) {
  g.snags = g.snags.filter((s) => {
    const a = g.cars[s.a],
      b = g.cars[s.b];
    if (!a || !b || a.retired || b.retired) return false;
    s.age += dt;
    const dx = b.x - a.x,
      dy = b.y - a.y,
      d = Math.hypot(dx, dy) || 1,
      nx = dx / d,
      ny = dy / d,
      stretch = Math.max(0, d - s.rest),
      speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny,
      tension = Math.max(0, speed) + stretch * 12;
    if (tension > 110 || (s.age > 1.8 && tension > 25) || s.age > 3) {
      const tearA = (a.bumperWear?.[s.pa] ?? 0) >= (b.bumperWear?.[s.pb] ?? 0),
        c = tearA ? a : b,
        part = tearA ? s.pa : s.pb;
      c.bumpers[part] = false;
      g.debris.push({
        kind: "bumper",
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        vx: (a.vx + b.vx) * 0.25,
        vy: (a.vy + b.vy) * 0.25,
        a: c.a + Math.PI / 2,
        spin: 4,
      });
      emit(g, "rip", { id: c.id });
      return false;
    }
    if (stretch > 0) {
      const correction = Math.min(4, stretch) * 0.45;
      a.x += nx * correction;
      a.y += ny * correction;
      b.x -= nx * correction;
      b.y -= ny * correction;
      if (speed > 0) {
        a.vx += nx * speed * 0.35;
        a.vy += ny * speed * 0.35;
        b.vx -= nx * speed * 0.35;
        b.vy -= ny * speed * 0.35;
      }
    }
    return true;
  });
}

// Loose tires retain mass: cars kick them away and receive a small jolt.
export function updateDebris(g, dt) {
  for (const d of g.debris) {
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.a += d.spin * dt;
    if (d.kind === "wheel")
      for (const c of g.cars) {
        if (c.retired) continue;
        const f = axes(c),
          shape = dimensions(c),
          dx = d.x - c.x,
          dy = d.y - c.y,
          u = dx * f.forward.x + dy * f.forward.y,
          v = dx * f.side.x + dy * f.side.y;
        let qx = clamp(u, -shape.length, shape.length),
          qy = clamp(v, -shape.width, shape.width);
        let nx = u - qx,
          ny = v - qy,
          dist = Math.hypot(nx, ny);
        if (dist >= 8) continue;
        if (dist < 0.001) {
          if (shape.length - Math.abs(u) < shape.width - Math.abs(v)) {
            nx = u >= 0 ? 1 : -1;
            qx = nx * shape.length;
            ny = 0;
          } else {
            nx = 0;
            ny = v >= 0 ? 1 : -1;
            qy = ny * shape.width;
          }
          dist = 0;
        } else {
          nx /= dist;
          ny /= dist;
        }
        const wx = nx * f.forward.x + ny * f.side.x,
          wy = nx * f.forward.y + ny * f.side.y;
        d.x = c.x + qx * f.forward.x + qy * f.side.x + wx * 8.2;
        d.y = c.y + qx * f.forward.y + qy * f.side.y + wy * 8.2;
        const closing = (c.vx - d.vx) * wx + (c.vy - d.vy) * wy;
        if (closing > 0) {
          const impulse = closing * 1.25;
          d.vx += wx * impulse;
          d.vy += wy * impulse;
          c.vx -= wx * impulse * 0.045;
          c.vy -= wy * impulse * 0.045;
          d.spin += (c.vx * wy - c.vy * wx) * 0.05;
          if (closing > 50)
            emit(g, "impact", { power: Math.min(0.3, closing / 800) });
        }
      }
    if (d.kind === "wheel") {
      for (const [axis, lo, hi] of [
        ["x", 40, W - 40],
        ["y", 100, H - 65],
      ]) {
        if (d[axis] < lo || d[axis] > hi) {
          d[axis] = clamp(d[axis], lo, hi);
          d[axis === "x" ? "vx" : "vy"] *= -0.45;
        }
      }
    }
    const drag = d.kind === "wheel" ? 0.65 : 1.8;
    d.vx *= Math.exp(-dt * drag);
    d.vy *= Math.exp(-dt * drag);
    d.spin *= Math.exp(-dt * 1.5);
  }
  g.debris = g.debris.slice(-64);
}
