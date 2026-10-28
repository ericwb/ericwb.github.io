export const W = 1200,
  H = 800,
  ARENA = { left: 88, right: 1112, top: 142, bottom: 690 };
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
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
export function createGame({ difficulty = "normal", seed = 42 } = {}) {
  if (!configs[difficulty]) difficulty = "normal";
  const rng = random(seed),
    g = {
      difficulty,
      rng,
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
  ];
  for (let i = 0; i <= configs[difficulty].rivals; i++) {
    const a =
      Math.PI / 2 + (i * Math.PI * 2) / (configs[difficulty].rivals + 1);
    g.cars.push({
      id: i,
      x: 600 + Math.cos(a) * 365,
      y: 413 + Math.sin(a) * 205,
      a: a + Math.PI,
      vx: 0,
      vy: 0,
      health: 100,
      boost: 100,
      color: palette[i],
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
  return g;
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
  const aa = axes(a),
    bb = axes(b),
    dx = b.x - a.x,
    dy = b.y - a.y;
  let depth = Infinity,
    normal = null;
  for (const n of [aa.forward, aa.side, bb.forward, bb.side]) {
    const ra =
        30 * Math.abs(n.x * aa.forward.x + n.y * aa.forward.y) +
        16 * Math.abs(n.x * aa.side.x + n.y * aa.side.y),
      rb =
        30 * Math.abs(n.x * bb.forward.x + n.y * bb.forward.y) +
        16 * Math.abs(n.x * bb.side.x + n.y * bb.side.y),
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
    factor: dot > 0.6 ? 0.55 : dot < -0.6 ? 0.85 : 1.25,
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
export function aiInput(g, c) {
  const cfg = configs[g.difficulty];
  if (!c.alive) return {};
  c.think -= g.dt ?? 0;
  if (c.think <= 0 || !g.cars[c.target]?.alive) {
    const options = g.cars.filter((o) => o.alive && o !== c);
    options.sort(
      (a, b) =>
        Math.hypot(a.x - c.x, a.y - c.y) -
        (100 - a.health) * 1.2 -
        (Math.hypot(b.x - c.x, b.y - c.y) - (100 - b.health) * 1.2),
    );
    c.target =
      options[
        Math.min(
          options.length - 1,
          Math.floor(g.rng() * Math.min(2, options.length)),
        )
      ]?.id;
    c.think = 0.4 + g.rng() * 0.65;
  }
  const target = g.cars[c.target];
  if (!target) return {};
  const speed = Math.hypot(c.vx, c.vy);
  c.stuck =
    speed < 28 ? c.stuck + (g.dt ?? 0) : Math.max(0, c.stuck - (g.dt ?? 0) * 2);
  if (c.stuck > 1.2 && c.reverse <= 0) {
    c.reverse = 0.8 + g.rng() * 0.6;
    c.stuck = 0;
  }
  c.reverse = Math.max(0, c.reverse - (g.dt ?? 0));
  const lead = 0.22 * cfg.skill,
    tx = target.x + target.vx * lead,
    ty = target.y + target.vy * lead,
    heading = Math.atan2(ty - c.y, tx - c.x),
    error = wrap(heading - c.a),
    distance = Math.hypot(tx - c.x, ty - c.y);
  let steer = clamp(error * 1.7, -1, 1);
  if (c.reverse > 0) return { throttle: -1, steer: -steer, brake: false };
  // Commit to a run, recover when boxed in, and avoid boosting into the barrier.
  const nearWall = c.x < 155 || c.x > 1045 || c.y < 200 || c.y > 630;
  return {
    throttle: Math.abs(error) > 1.9 ? 0.35 : cfg.skill,
    steer,
    brake: Math.abs(error) > 1.5 && speed > 140,
    boost:
      Math.abs(error) < 0.2 &&
      distance > 150 &&
      distance < 400 &&
      !nearWall &&
      c.boost > 35,
  };
}
function drive(g, c, dt, a) {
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
  if (
    c.alive &&
    c.trail > 0.05 &&
    speed > 65 &&
    (c.brake || Math.abs(side) > 25)
  ) {
    c.trail = 0;
    g.skids.push({ x: c.x, y: c.y, a: c.a, age: 0 });
  }
  const fx = Math.abs(Math.cos(c.a)) * 30 + Math.abs(Math.sin(c.a)) * 16,
    fy = Math.abs(Math.sin(c.a)) * 30 + Math.abs(Math.cos(c.a)) * 16;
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
  }
  g.effects = g.effects.filter((e) => e.life > 0);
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
      g.state = "over";
      emit(g, "over");
    }
    return;
  }
  g.elapsed += dt;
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
  if (alive.length <= 1 || !g.cars[0].alive) {
    g.winner = alive.length === 1 ? alive[0].id : null;
    g.state = "finishing";
    g.finishAge = 0;
    if (g.winner === 0) g.score += 1500 + Math.round(g.cars[0].health * 10);
    emit(g, g.winner === 0 ? "win" : "out");
  }
}
