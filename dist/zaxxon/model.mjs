export const W = 1200,
  H = 800,
  WIDTH = 320,
  MAX_ALT = 140;
export const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const configs = {
  practice: { speed: 78, drain: 0.6, fire: 4.3, lives: 5 },
  normal: { speed: 96, drain: 0.85, fire: 3.4, lives: 3 },
  hard: { speed: 116, drain: 1, fire: 2.7, lives: 3 },
};
export const STAGES = ["FORTRESS ONE", "DEEP SPACE", "FORTRESS TWO", "ZAXXON"];
export function random(seed = 44) {
  let s = seed >>> 0;
  return () => {
    s += 0x6d2b79f5;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const emit = (g, type, data = {}) => g.events.push({ type, ...data });
export function createGame({ difficulty = "normal", seed = 44 } = {}) {
  const g = {
    difficulty: configs[difficulty] ? difficulty : "normal",
    rng: random(seed),
    state: "playing",
    time: 0,
    score: 0,
    lives: (configs[difficulty] ?? configs.normal).lives,
    extraAt: 10000,
    round: 1,
    stage: 0,
    distance: 0,
    length: 2800,
    stageAge: 0,
    fuel: 100,
    player: { x: 160, h: 55, bank: 0, invulnerable: 2 },
    objects: [],
    shots: [],
    hostile: [],
    effects: [],
    events: [],
    cool: 0,
    deathAge: 0,
    highAge: 0,
    spaceKills: 0,
    boss: null,
    notice: "FORTRESS ONE",
    noticeAge: 3,
    aim: false,
  };
  populate(g);
  return g;
}
function object(g, kind, x, z, h = 0) {
  const dims = {
    fuel: [17, 18, 28, 300],
    gun: [15, 16, 22, 200],
    radar: [14, 16, 55, 1000],
    parked: [20, 22, 16, 100],
    missile: [12, 16, 38, 150],
    fighter: [12, 18, 10, 100],
  };
  const [w, d, height, points] = dims[kind];
  return {
    kind,
    x,
    z,
    h,
    w,
    d,
    height,
    points,
    hp: 1,
    cool: 1.5 + g.rng() * 2,
    alive: true,
    phase: g.rng() * 6.28,
  };
}
export function populate(g) {
  g.objects = [];
  g.shots = [];
  g.hostile = [];
  g.effects = [];
  g.stageAge = 0;
  g.highAge = 0;
  g.boss = null;
  g.spaceKills = 0;
  if (g.stage === 3) {
    g.length = 800;
    g.boss = {
      x: 160,
      z: 650,
      h: 60,
      hp: 6,
      age: 0,
      launched: false,
      dead: false,
    };
    return;
  }
  g.length = g.stage === 1 ? 2200 : 2800;
  if (g.stage === 1) {
    for (let i = 0; i < 20; i++)
      g.objects.push(
        object(
          g,
          "fighter",
          40 + g.rng() * 240,
          420 + i * 87,
          25 + g.rng() * 100,
        ),
      );
    return;
  }
  const offset = g.stage === 2 ? 24 : 0;
  for (const [kind, x, z] of [
    ["fuel", 90, 360],
    ["gun", 245, 500],
    ["radar", 55, 670],
    ["parked", 230, 820],
    ["fuel", 230, 1220],
    ["gun", 70, 1330],
    ["missile", 240, 1510],
    ["radar", 270, 1840],
    ["gun", 105, 2000],
    ["fuel", 65, 2170],
    ["parked", 240, 2330],
    ["fuel", 235, 2580],
  ])
    g.objects.push(object(g, kind, clamp(x + offset, 30, 290), z));
  const walls = [
    { z: 1000, left: 75, right: 235, low: 12, high: 100 },
    { z: 1730, left: 110, right: 270, low: 35, high: 123 },
    { z: 2450, left: 35, right: 195, low: 18, high: 91 },
  ];
  for (const wall of walls)
    g.objects.push({
      kind: "wall",
      ...wall,
      w: 320,
      d: 16,
      height: 145,
      x: 160,
      h: 0,
      alive: true,
    });
  if (g.stage === 2)
    g.objects.push({
      kind: "barrier",
      x: 160,
      z: 2070,
      w: 320,
      d: 10,
      h: 0,
      height: 42,
      alive: true,
    });
}
export function award(g, points) {
  g.score += points;
  while (g.score >= g.extraAt) {
    g.lives++;
    g.extraAt += 20000;
    emit(g, "extra");
  }
}
export function destroy(g, o) {
  if (!o.alive) return;
  o.alive = false;
  award(g, o.points ?? 0);
  if (o.kind === "fuel") {
    g.fuel = Math.min(100, g.fuel + 34);
    emit(g, "fuel");
  }
  if (o.kind === "fighter") g.spaceKills++;
  g.effects.push({
    x: o.x,
    z: o.z,
    h: o.h + o.height / 2,
    age: 0,
    large: o.kind === "fuel",
  });
  emit(g, "boom");
}
export function crash(g, cause = "COLLISION") {
  if (g.state !== "playing" || g.player.invulnerable > 0) return false;
  g.state = "dying";
  g.deathAge = 0;
  g.lives--;
  g.shots = [];
  g.effects.push({
    x: g.player.x,
    z: g.distance,
    h: g.player.h,
    age: 0,
    large: true,
  });
  g.notice = cause;
  g.noticeAge = 3;
  emit(g, "crash");
  return true;
}
export function fire(g) {
  if (g.state !== "playing" || g.cool > 0) return false;
  g.cool = 0.14;
  g.shots.push({ x: g.player.x, z: g.distance + 22, h: g.player.h, life: 1.5 });
  emit(g, "shot");
  return true;
}
export function openingClear(w, x, h) {
  return x > w.left + 10 && x < w.right - 10 && h > w.low + 7 && h < w.high - 7;
}
function nextStage(g) {
  if (g.stage === 1 && g.spaceKills >= 20) {
    award(g, 1000);
    emit(g, "bonus");
  }
  g.stage++;
  if (g.stage > 3) {
    g.stage = 0;
    g.round++;
    g.fuel = Math.min(100, g.fuel + 25);
  }
  g.distance = 0;
  populate(g);
  g.player.invulnerable = 2;
  g.notice = STAGES[g.stage];
  g.noticeAge = 3;
  emit(g, "stage");
}
function targetHit(o, s) {
  return (
    Math.abs(o.x - s.x) < o.w + 3 && s.h > o.h - 5 && s.h < o.h + o.height + 5
  );
}
export function step(g, dt, input = {}) {
  dt = clamp(dt, 0, 0.05);
  g.events = [];
  if (g.state === "paused" || g.state === "over") return;
  g.time += dt;
  g.noticeAge = Math.max(0, g.noticeAge - dt);
  for (const e of g.effects) e.age += dt;
  g.effects = g.effects.filter((e) => e.age < 1.1);
  if (g.state === "dying") {
    g.deathAge += dt;
    if (g.deathAge > 1.8) {
      if (g.lives <= 0) {
        g.state = "over";
        emit(g, "over");
      } else {
        const checkpoint =
          Math.floor(Math.max(0, g.distance - 240) / 650) * 650;
        g.distance = checkpoint;
        g.fuel = 100;
        g.player = { x: 160, h: 55, bank: 0, invulnerable: 3 };
        g.state = "playing";
        populate(g);
        g.notice = "SHIP READY";
        g.noticeAge = 2;
      }
    }
    return;
  }
  if (g.state === "cleared") {
    g.stageAge += dt;
    if (g.stageAge > 3) {
      nextStage(g);
      g.state = "playing";
    }
    return;
  }
  const cfg = configs[g.difficulty],
    p = g.player;
  g.stageAge += dt;
  g.cool = Math.max(0, g.cool - dt);
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.x = clamp(p.x + clamp(input.x || 0, -1, 1) * 130 * dt, 12, 308);
  p.h = clamp(p.h + clamp(input.altitude || 0, -1, 1) * 100 * dt, 0, MAX_ALT);
  p.bank += (clamp(input.x || 0, -1, 1) * 0.3 - p.bank) * Math.min(1, dt * 10);
  const old = g.distance;
  g.distance += cfg.speed * (1 + Math.min(5, g.round - 1) * 0.08) * dt;
  if (g.stage === 3) g.distance = Math.min(g.distance, 280);
  g.fuel = Math.max(0, g.fuel - cfg.drain * dt);
  if (g.fuel < 20 && Math.floor(g.time * 2) !== Math.floor((g.time - dt) * 2))
    emit(g, "low");
  if (!g.fuel) crash(g, "OUT OF FUEL");
  if (p.h < 7) crash(g, g.stage === 1 ? "LOST IN SPACE" : "DECK COLLISION");
  if (input.fire) fire(g);
  for (const s of g.shots) {
    const previous = s.z;
    s.z += 900 * dt;
    s.life -= dt;
    for (const o of g.objects) {
      if (!o.alive || o.z < previous - o.d || o.z > s.z + o.d) continue;
      if (o.kind === "wall") {
        if (!openingClear(o, s.x, s.h)) {
          s.life = 0;
          emit(g, "spark");
          break;
        }
        continue;
      }
      if (o.kind === "barrier") {
        if (s.h < o.height) {
          s.life = 0;
          break;
        }
        continue;
      }
      if (targetHit(o, s)) {
        destroy(g, o);
        s.life = 0;
        break;
      }
    }
    if (s.life > 0)
      for (const m of g.hostile) {
        if (
          m.homing &&
          m.life > 0 &&
          m.z >= previous - 16 &&
          m.z <= s.z + 16 &&
          Math.abs(m.x - s.x) < 13 &&
          Math.abs(m.h - s.h) < 12
        ) {
          m.life = 0;
          s.life = 0;
          award(g, 150);
          g.effects.push({ x: m.x, z: m.z, h: m.h, age: 0 });
          emit(g, "boom");
          break;
        }
      }
    const b = g.boss;
    if (
      s.life > 0 &&
      b &&
      !b.dead &&
      b.z >= previous - 20 &&
      b.z <= s.z + 20 &&
      Math.abs(s.x - b.x) < 17 &&
      Math.abs(s.h - b.h) < 14
    ) {
      b.hp--;
      s.life = 0;
      emit(g, "hit");
      g.effects.push({ x: b.x, z: b.z, h: b.h, age: 0 });
      if (b.hp <= 0) {
        b.dead = true;
        award(g, b.launched ? 200 : 1000);
        g.hostile = [];
        g.state = "cleared";
        g.stageAge = 0;
        g.notice = "ZAXXON DESTROYED";
        g.noticeAge = 3;
        g.effects.push({ x: b.x, z: b.z, h: 60, age: 0, large: true });
        emit(g, "victory");
      }
    }
  }
  g.shots = g.shots.filter((s) => s.life > 0);
  for (const o of g.objects) {
    if (!o.alive) continue;
    const dz = o.z - g.distance;
    if (o.kind === "fighter") {
      o.x = clamp(o.x + Math.sin(g.time * 1.6 + o.phase) * 26 * dt, 22, 298);
      o.z -= 40 * dt;
    }
    if (dz > 80 && dz < 750 && ["gun", "missile", "fighter"].includes(o.kind)) {
      o.cool -= dt;
      if (o.cool <= 0) {
        o.cool = cfg.fire / (1 + (g.round - 1) * 0.08);
        const dx = p.x - o.x,
          dh = p.h - (o.h + o.height);
        g.hostile.push({
          x: o.x,
          z: o.z,
          h: o.h + o.height,
          vx: dx * 0.35,
          vh: dh * 0.35,
          speed: 180,
          life: 5,
          homing: false,
        });
        emit(g, "enemy");
      }
    }
    if (dz < -55) continue;
    if (Math.abs(dz) < o.d + 12) {
      if (o.kind === "wall") {
        if (!openingClear(o, p.x, p.h)) crash(g, "WALL COLLISION");
      } else if (o.kind === "barrier") {
        if (p.h < o.height + 8) crash(g, "ENERGY BARRIER");
      } else if (
        Math.abs(o.x - p.x) < o.w + 9 &&
        p.h > o.h - 8 &&
        p.h < o.h + o.height + 8
      )
        crash(g, "COLLISION");
    }
  }
  if (g.stage !== 1 && g.stage !== 3) {
    g.highAge = p.h > 115 ? g.highAge + dt : Math.max(0, g.highAge - dt);
    if (g.highAge > 6) {
      g.highAge = 0;
      g.hostile.push({
        x: p.x + 80,
        z: g.distance + 700,
        h: 125,
        vx: 0,
        vh: 0,
        speed: 210,
        life: 8,
        homing: true,
      });
      emit(g, "warning");
    }
  }
  const b = g.boss;
  if (b && !b.dead) {
    b.age += dt;
    if (!b.launched) b.x = 160 + Math.sin(b.age * 0.8) * 95;
    if (b.age > 10 && !b.launched) {
      b.launched = true;
      emit(g, "warning");
    }
    if (b.launched) {
      b.z -= 100 * dt;
      b.x += clamp(p.x - b.x, -1, 1) * 70 * dt;
      b.h += clamp(p.h - b.h, -1, 1) * 35 * dt;
      if (b.z - g.distance < 15) crash(g, "ZAXXON MISSILE");
    }
  }
  for (const s of g.hostile) {
    if (s.life <= 0) continue;
    s.life -= dt;
    if (s.homing) {
      s.vx = clamp(p.x - s.x, -85, 85);
      s.vh = clamp(p.h - s.h, -45, 45);
    }
    s.x += s.vx * dt;
    s.h += s.vh * dt;
    s.z -= s.speed * dt;
    if (
      Math.abs(s.z - g.distance) < 22 &&
      Math.abs(s.x - p.x) < 14 &&
      Math.abs(s.h - p.h) < 12
    ) {
      s.life = 0;
      crash(g, "ENEMY FIRE");
    }
  }
  g.hostile = g.hostile.filter((s) => s.life > 0 && s.z > g.distance - 60);
  g.aim =
    g.objects.some(
      (o) =>
        o.alive &&
        o.points > 0 &&
        o.z > g.distance + 40 &&
        o.z < g.distance + 600 &&
        targetHit(o, { x: p.x, h: p.h }),
    ) ||
    !!(b && !b.dead && Math.abs(b.x - p.x) < 17 && Math.abs(b.h - p.h) < 14);
  if (g.state === "playing" && g.distance >= g.length && old < g.length)
    nextStage(g);
}
