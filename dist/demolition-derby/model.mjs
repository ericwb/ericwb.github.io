export const W = 1200,
  H = 800,
  ARENA = { left: 88, right: 1112, top: 142, bottom: 690 };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const TRACK = {
  x: 600,
  y: 416,
  outerX: 500,
  outerY: 250,
  innerX: 350,
  innerY: 100,
  lineX: 425,
  halfStraight: 250,
  lineY: 175,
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
export const dimensions = (c) => VEHICLES[c.vehicle] ?? VEHICLES.sedan;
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
export function createGame({
  difficulty = "normal",
  seed = 42,
  round = 1,
} = {}) {
  if (!configs[difficulty]) difficulty = "normal";
  const rng = random(seed),
    g = {
      difficulty,
      round,
      mode: round % 2 === 0 ? "race" : "derby",
      rng,
      fxRng: random(seed ^ 0x5eeda11),
      state: "countdown",
      countdown: 3,
      time: 0,
      elapsed: 0,
      cars: [],
      effects: [],
      skids: [],
      events: [],
      contacts: {},
      winner: null,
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
  const rivals = Math.min(9, configs[difficulty].rivals + round - 1),
    roster = [
      "pickup",
      "schoolbus",
      "coupe",
      "van",
      "boxtruck",
      "wagon",
      "hatchback",
      "muscle",
      "suv",
    ];
  for (let i = 0; i <= rivals; i++) {
    const a = Math.PI / 2 + (i * Math.PI * 2) / (rivals + 1);
    g.cars.push({
      id: i,
      vehicle: i === 0 ? "sedan" : roster[(i + round - 2) % roster.length],
      x: 600 + Math.cos(a) * 365,
      y: 413 + Math.sin(a) * 205,
      a: a + Math.PI,
      vx: 0,
      vy: 0,
      health: 100,
      boost: 100,
      color:
        i !== 0 && roster[(i + round - 2) % roster.length] === "schoolbus"
          ? "#d7ac4c"
          : palette[i],
      alive: true,
      deadAge: 0,
      steer: 0,
      brake: false,
      boosting: false,
      damageFlash: 0,
      dents: [0, 0, 0, 0],
      target: null,
      think: 0,
      reverse: 0,
      stuck: 0,
      lastAttacker: null,
      trail: 0,
    });
  }
  if (g.mode === "race")
    for (const c of g.cars) {
      const angle = Math.PI / 2 - 0.12 - Math.floor(c.id / 2) * 0.24,
        lane = c.id % 2 ? 32 : -32;
      Object.assign(c, trackPoint(-0.12 - Math.floor(c.id / 2) * 0.24, lane));
      c.raceAngle = trackAngle(c);
      c.raceProgress = -0.12 - Math.floor(c.id / 2) * 0.24;
      c.laps = 0;
    }
  return g;
}
function nextRound(g) {
  const carry = {
    score: g.score,
    hits: g.hits,
    kos: g.kos,
    time: g.time,
    elapsed: g.elapsed,
  };
  const next = createGame({
    difficulty: g.difficulty,
    seed: Math.floor(g.rng() * 0xffffffff),
    round: g.round + 1,
  });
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
    damage = amount * a.factor;
  c.health = Math.max(0, c.health - damage);
  c.dents[a.part] = Math.min(1, c.dents[a.part] + damage / 55);
  c.damageFlash = 0.16;
  if (attacker !== null) c.lastAttacker = attacker;
  if (!c.health) {
    c.alive = false;
    c.deadAge = 0;
    emit(g, "wreck", { id: c.id, x: c.x, y: c.y });
    if (c.lastAttacker === 0 && c.id !== 0) {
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
  const angle = trackAngle(c),
    speed = Math.hypot(c.vx, c.vy),
    lead = 0.25 + speed * 0.00065,
    lane = ((c.id % 3) - 1) * 21;
  const { x: tx, y: ty } = trackPoint(angle + lead, lane);
  let heading = Math.atan2(ty - c.y, tx - c.x);
  for (const other of g.cars) {
    if (other === c) continue;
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
  c.vx -= nx * sign * impact * 1.2;
  c.vy -= ny * sign * impact * 1.2;
  if (impact > 70 && c.alive) {
    hurt(g, c, (impact - 55) * 0.025, { x: nx * sign, y: ny * sign });
    emit(g, "impact", { power: impact / 300 });
  }
}
export function updateLap(c) {
  const angle = trackAngle(c);
  c.raceProgress += wrap(angle - c.raceAngle);
  c.raceAngle = angle;
  c.laps = Math.max(0, Math.floor(c.raceProgress / (Math.PI * 2)));
}
export function aiInput(g, c) {
  const cfg = configs[g.difficulty],
    dt = g.dt ?? 0;
  if (!c.alive) return {};
  if (g.mode === "race") return raceInput(g, c);
  c.breakAway = Math.max(0, (c.breakAway ?? 0) - dt);
  c.think -= dt;
  const player = g.cars[0],
    quiet = g.playerQuiet ?? 0;
  // Assign pursuers when the player stays out of the fight, without redirecting every rival.
  const hunters = g.cars
    .filter((o) => o.alive && o.id !== 0)
    .sort(
      (a, b) =>
        Math.hypot(a.x - player.x, a.y - player.y) -
        Math.hypot(b.x - player.x, b.y - player.y),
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
    c.id !== 0 && player.alive && quiet > 4 && hunters.includes(c);
  if (
    c.think <= 0 ||
    !g.cars[c.target]?.alive ||
    (pursuePlayer && c.target !== 0)
  ) {
    const candidates = g.cars.filter((o) => o.alive && o !== c);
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
        (pursuePlayer && o.id === 0 ? 1600 : 0) +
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
  const body = dimensions(c);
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
      accel = throttle < 0 && forward > 20 ? -420 : throttle * 255;
    c.vx += f.x * (accel + (c.boosting ? 285 : 0)) * dt;
    c.vy += f.y * (accel + (c.boosting ? 285 : 0)) * dt;
    c.boost = clamp(c.boost + (c.boosting ? -37 : 12) * dt, 0, 100);
    c.a +=
      c.steer *
      2.35 *
      clamp(Math.abs(forward) / 85, 0, 1) *
      (forward < 0 ? -1 : 1) *
      (c.brake ? 1.4 : 1) *
      dt;
  }
  const grip = c.alive ? (c.brake ? 1.1 : 6.5) : 2.3,
    friction = (c.alive ? 0.52 : 2.3) + (c.brake ? 1.7 : 0);
  c.vx -= -f.y * side * Math.min(1, grip * dt);
  c.vy -= f.x * side * Math.min(1, grip * dt);
  c.vx *= Math.exp(-friction * dt);
  c.vy *= Math.exp(-friction * dt);
  const limit = c.boosting ? 330 : forward < 0 ? 120 : 235,
    speed = Math.hypot(c.vx, c.vy);
  if (speed > limit) {
    c.vx *= limit / speed;
    c.vy *= limit / speed;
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
      axle: body.length * 0.65,
      track: body.width * 0.94,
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
  if (g.mode === "race") {
    trackWalls(g, c);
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
      c.vx -= n.x * impact * 1.35;
      c.vy -= n.y * impact * 1.35;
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
  if (g.state === "paused" || g.state === "over") return;
  g.dt = dt;
  g.time += dt;
  g.shake *= Math.exp(-dt * 12);
  for (const e of g.effects) {
    e.life -= dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.vx *= Math.exp(-dt * 2);
    e.vy *= Math.exp(-dt * 2);
    if (e.kind === "dirt") {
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
    for (const c of g.cars) drive(g, c, dt, {});
    if (g.finishAge > 2.6) {
      if (g.winner === 0) nextRound(g);
      else {
        g.state = "over";
        emit(g, "over");
      }
    }
    return;
  }
  g.elapsed += dt;
  g.playerQuiet = (g.playerQuiet ?? 0) + dt;
  for (const c of g.cars)
    drive(g, c, dt, c.alive ? (c.id === 0 ? input : aiInput(g, c)) : {});
  for (let i = 0; i < g.cars.length; i++)
    for (let j = i + 1; j < g.cars.length; j++) {
      const a = g.cars[i],
        b = g.cars[j],
        n = contact(a, b);
      if (!n) continue;
      const ma = a.alive ? 1 : 0.3,
        mb = b.alive ? 1 : 0.3,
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
        const damage = (closing - 30) * 0.06 * configs[g.difficulty].damage;
        const attackerA = a.alive ? a.id : null,
          attackerB = b.alive ? b.id : null;
        hurt(g, a, damage, n, attackerB);
        hurt(g, b, damage, { x: -n.x, y: -n.y }, attackerA);
        if (i === 0 || j === 0) {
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
  const alive = g.cars.filter((c) => c.alive);
  if (g.mode === "race") for (const c of alive) updateLap(c);
  const finisher =
    g.mode === "race"
      ? alive
          .filter((c) => c.laps >= TRACK.laps)
          .sort((a, b) => b.raceProgress - a.raceProgress)[0]
      : null;
  if (
    (g.mode === "race" ? !!finisher : alive.length <= 1) ||
    !g.cars[0].alive
  ) {
    g.winner =
      g.mode === "race"
        ? (finisher?.id ?? null)
        : alive.length === 1
          ? alive[0].id
          : null;
    g.state = "finishing";
    g.finishAge = 0;
    if (g.winner === 0) g.score += 1500 + Math.round(g.cars[0].health * 10);
    emit(g, g.winner === 0 ? "win" : "out");
  }
}
