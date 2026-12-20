export const W = 1200,
  H = 760,
  FINISH = 25000;
// Sectors whose next air wave is a carrier instead of a scout formation.
export const CARRIER_SECTORS = [8, 18, 23];
export const POWERS = ["shield", "rapid", "spread"];
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Long rolling hills grow taller as the course goes on; they change the buggy's speed.
export function hill(x) {
  return Math.sin(x * 0.0011 + 1) * (6 + 18 * Math.min(1, x / 12000));
}
export function terrain(x) {
  return (
    578 +
    Math.sin(x * 0.004) * 10 +
    Math.sin(x * 0.014) * 4 +
    Math.sin(x * 0.037) * 1.7 +
    hill(x)
  );
}
function random(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
// Each crater is one hazard with one or two holes ("parts": [offset, width]).
export function pitParts(o) {
  return o.parts ?? [[0, o.width]];
}
const HAZARDS = [
  // stage 0 (A–E)
  ["rock", "pit", "rock", "pit", "bigrock", "pit"],
  // stage 1 (F–J)
  ["rock", "pit", "mine", "bigrock", "twin", "pit", "boulder"],
  // stage 2 (K–O)
  ["rock", "pit", "mine", "tank", "twin", "boulder", "popmine", "bigrock"],
  // stage 3+ (P–Z)
  ["pit", "twin", "mine", "tank", "boulder", "popmine", "bigrock", "tank", "twin"],
];
function hazard(g, x, kind) {
  const champ = g.difficulty === "champion";
  const o = {
    x,
    kind,
    width: 36 + random(g) * 22,
    height: 24 + random(g) * 23,
    hp: 1,
    dead: false,
    passed: false,
    phase: random(g) * 6,
    nextShot: 2,
  };
  if (kind === "pit") o.width = 94 + random(g) * (champ ? 85 : 55);
  if (kind === "twin") {
    // Two holes with a landing strip between: one long jump at speed, or two hops.
    const a = 56 + random(g) * 12,
      b = 56 + random(g) * 12,
      gap = 76 + random(g) * 16;
    o.kind = "pit";
    o.width = a + gap + b;
    o.parts = [
      [-o.width / 2 + a / 2, a],
      [o.width / 2 - b / 2, b],
    ];
  }
  if (kind === "tank") Object.assign(o, { width: 72, height: 44, hp: 3 });
  if (kind === "bigrock")
    Object.assign(o, {
      width: 60 + random(g) * 12,
      height: 52 + random(g) * 10,
      hp: 2,
    });
  if (kind === "boulder")
    Object.assign(o, { width: 50, height: 46, hp: 2, spin: 0, rolling: false });
  if (kind === "mine" || kind === "popmine")
    Object.assign(o, { width: 36 + random(g) * 10, height: 24 });
  o.maxHp = o.hp;
  o.homeX = x;
  return o;
}
function course(g) {
  g.obstacles = [];
  for (let i = 0; i < 48; i++) {
    const x = 850 + i * 505 + random(g) * 65;
    const stage = Math.min(3, Math.floor(x / 5000) + (g.round > 1 ? 1 : 0));
    const table = HAZARDS[stage];
    const kind =
      i === 0 ? "rock" : i === 1 ? "pit" : table[Math.floor(random(g) * table.length)];
    g.obstacles.push(hazard(g, x, kind));
  }
  g.nextUfo = 4;
  g.airFireIn = 0;
}
export function createGame({ seed = 1982, difficulty = "beginner" } = {}) {
  const g = {
    seed: seed >>> 0,
    difficulty,
    state: "playing",
    time: 0,
    score: 0,
    lives: difficulty === "practice" ? 5 : 3,
    round: 1,
    checkpoint: 0,
    checkpointX: 0,
    sectionTime: 0,
    lastSection: 0,
    checkpointTime: 0,
    player: {
      x: 90,
      y: 0,
      vy: 0,
      speed: 265,
      grounded: true,
      suspension: 0,
      spring: 0,
      wheel: 0,
      invulnerable: 1.5,
      air: 0,
    },
    obstacles: [],
    ufos: [],
    shots: [],
    bombs: [],
    particles: [],
    flashes: [],
    pickups: [],
    wreck: [],
    events: [],
    fireIn: 0,
    heat: 0,
    overheated: false,
    muzzle: 0,
    combo: 0,
    comboTime: 0,
    bestCombo: 0,
    shield: false,
    power: { rapid: 0, spread: 0 },
    carriersDown: [],
    jumpHeld: false,
    deathTime: 0,
    notice: "SECTOR A · PATROL BEGINS",
    noticeTime: 3,
    shake: 0,
    extraAt: 10000,
    id: 0,
  };
  course(g);
  return g;
}
// kind: "spark" glows, "dust" follows a clean ballistic arc (no air on the Moon), "debris" tumbles.
function burst(g, x, y, count = 18, color = "#ffc383", power = 180, kind = "spark") {
  for (let i = 0; i < count; i++) {
    const a = kind === "dust" ? Math.PI + random(g) * Math.PI : random(g) * Math.PI * 2,
      v = power * (0.2 + random(g) * 0.8);
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.35 + random(g) * (kind === "dust" ? 1 : 0.65),
      max: 1,
      size: kind === "dust" ? 1.5 + random(g) * 3 : 2 + random(g) * 5,
      color,
      kind,
    });
  }
}
function flash(g, x, y, r, life = 0.45) {
  g.flashes.push({ x, y, r, life, max: life });
}
function explode(g, x, y, size = 1, color = "#ffc383") {
  flash(g, x, y, 70 * size, 0.35 + size * 0.15);
  burst(g, x, y, Math.round(16 * size), color, 220 * size, "spark");
  burst(g, x, y, Math.round(10 * size), "#9b9690", 150 * size, "debris");
  g.shake = Math.max(g.shake, Math.min(1, 0.25 * size));
}
function award(g, n) {
  g.score += n;
  if (g.score >= g.extraAt) {
    g.lives++;
    g.extraAt += 20000;
    g.events.push("extra");
    g.notice = "EXTRA PATROL CAR";
    g.noticeTime = 2;
  }
}
export function multiplier(g) {
  return Math.min(5, 1 + Math.floor(Math.max(0, g.combo - 1) / 2));
}
// Kills and clean clears chain into a multiplier while they keep coming.
function kill(g, n) {
  g.combo++;
  g.comboTime = 3;
  g.bestCombo = Math.max(g.bestCombo, g.combo);
  const m = multiplier(g);
  award(g, n * m);
  return m;
}
function drop(g, x, y, chance) {
  if (random(g) >= chance) return;
  // Shields are rarer when one is already carried.
  const pool = g.shield ? ["rapid", "spread"] : POWERS;
  g.pickups.push({
    id: ++g.id,
    x,
    y,
    vy: -60,
    kind: pool[Math.floor(random(g) * pool.length)],
    grounded: false,
  });
}
export function craterAt(g, x) {
  return g.obstacles.find(
    (o) =>
      !o.dead &&
      o.kind === "pit" &&
      pitParts(o).some(([dx, w]) => Math.abs(x - o.x - dx) < w / 2 - 7),
  );
}
// A shield takes one hit from anything but the ground falling away beneath you.
export function crash(g, cause, { fatal = false } = {}) {
  if (g.state !== "playing" || g.player.invulnerable > 0) return;
  const p = g.player,
    y = terrain(p.x) - 35 - p.y;
  if (g.shield && !fatal) {
    g.shield = false;
    p.invulnerable = 1.3;
    g.events.push("shield");
    flash(g, p.x, y, 90, 0.4);
    burst(g, p.x, y, 24, "#9fe9ff", 230);
    g.notice = "SHIELD ABSORBED · " + cause;
    g.noticeTime = 1.6;
    g.shake = 0.5;
    return;
  }
  g.lives--;
  g.state = "crashing";
  g.deathTime = 2.1;
  g.events.push("crash");
  g.shake = 1;
  g.notice = cause;
  g.noticeTime = 2;
  g.combo = 0;
  g.comboTime = 0;
  g.power = { rapid: 0, spread: 0 };
  explode(g, p.x, y, 2.2, "#ffb26d");
  g.wreck = Array.from({ length: 10 }, (_, i) => ({
    x: p.x + ((i % 5) - 2) * 16,
    y: y - 15,
    vx: (random(g) - 0.5) * 320,
    vy: -150 - random(g) * 230,
    a: random(g) * 6,
    spin: (random(g) - 0.5) * 12,
    kind: i < 3 ? "wheel" : "panel",
  }));
}
function respawn(g) {
  const p = g.player;
  Object.assign(p, {
    x: g.checkpointX + 90,
    y: 0,
    vy: 0,
    speed: 265,
    grounded: true,
    suspension: 0,
    spring: 0,
    invulnerable: 1.5,
    air: 0,
  });
  g.bombs = [];
  g.ufos = [];
  g.shots = [];
  g.wreck = [];
  g.pickups = [];
  g.heat = 0;
  g.overheated = false;
  g.nextUfo = 3;
  g.airFireIn = 0;
  g.jumpHeld = false;
  // Rebuild the checkpoint's obstacles without allowing a fresh crater at the spawn.
  g.obstacles = g.obstacles.filter((o) => !o.bombCrater);
  for (const o of g.obstacles)
    if ((o.homeX ?? o.x) >= g.checkpointX) {
      o.dead = false;
      o.passed = false;
      o.hp = o.maxHp ?? (o.kind === "tank" ? 3 : 1);
      if (o.homeX !== undefined) o.x = o.homeX;
      if (o.kind === "boulder") o.rolling = false;
      if (o.kind === "popmine") o.raised = 0;
      if (o.origParts) o.parts = o.origParts.map((q) => [...q]);
    }
  g.state = "playing";
  g.notice = `SECTOR ${String.fromCharCode(65 + g.checkpoint)} · BACK ON PATROL`;
  g.noticeTime = 2;
}
function segmentCircle(x0, y0, x1, y1, x, y, r) {
  const dx = x1 - x0,
    dy = y1 - y0,
    t = clamp(((x - x0) * dx + (y - y0) * dy) / (dx * dx + dy * dy || 1), 0, 1);
  return (x0 + dx * t - x) ** 2 + (y0 + dy * t - y) ** 2 < r * r;
}
function spawnUfos(g) {
  const n = g.difficulty === "champion" ? 3 : 2,
    formation = ++g.id,
    flightSpeed = 85 + random(g) * 25,
    divers = g.checkpoint >= 7 || g.round > 1;
  for (let i = 0; i < n; i++) {
    const roll = (i + g.round + g.checkpoint) % 3;
    g.ufos.push({
      id: ++g.id,
      formation,
      offset: 690 + i * 190,
      y: 180 + i * 65,
      baseY: 180 + i * 65,
      phase: random(g) * 6,
      alive: true,
      fireIn: 1.2 + i * 1.1,
      cruise: flightSpeed,
      shots: 0,
      charge: 0,
      kind: roll === 0 ? "crater" : divers && roll === 2 ? "diver" : "scout",
    });
  }
  g.notice = "INCOMING · UFO FORMATION";
  g.noticeTime = 1.8;
  g.events.push("warning");
}
function spawnCarrier(g) {
  const hp = 10 + (g.difficulty === "champion" ? 4 : 0) + (g.round - 1) * 2;
  g.ufos.push({
    id: ++g.id,
    formation: ++g.id,
    kind: "carrier",
    sector: g.checkpoint,
    offset: 1100,
    y: 200,
    baseY: 200,
    phase: 0,
    alive: true,
    hp,
    maxHp: hp,
    stay: 24,
    fireIn: 3,
    volley: 0,
    hit: 0,
  });
  g.notice = "WARNING · CARRIER OVERHEAD";
  g.noticeTime = 2.6;
  g.events.push("boss");
}
function effects(g, dt) {
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    // Lunar dust has nothing to drag on, so it falls in clean arcs; sparks fade fast.
    p.vy += (p.kind === "dust" ? 160 : 180) * dt;
    if (p.kind !== "dust") p.vx *= Math.exp(-dt * 0.8);
    if (p.kind === "dust" && p.y > terrain(p.x)) p.life = 0;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.particles.length > 600) g.particles.splice(0, g.particles.length - 600);
  for (const f of g.flashes) f.life -= dt;
  g.flashes = g.flashes.filter((f) => f.life > 0);
  for (const w of g.wreck) {
    w.x += w.vx * dt;
    w.y += w.vy * dt;
    w.vy += 650 * dt;
    w.a += w.spin * dt;
    if (w.y > terrain(w.x) - 10) {
      w.y = terrain(w.x) - 10;
      w.vy *= -0.35;
      w.vx *= 0.94;
    }
  }
  g.shake = Math.max(0, g.shake - dt * 2);
  g.muzzle = Math.max(0, g.muzzle - dt);
}
function fire(g, p) {
  const rapid = g.power.rapid > 0;
  g.fireIn = rapid ? 0.1 : 0.18;
  g.muzzle = 0.06;
  if (!rapid) {
    g.heat += 0.12;
    if (g.heat >= 1) {
      g.heat = 1;
      g.overheated = true;
      g.events.push("overheat");
      g.notice = "CANNONS OVERHEATED · EASE OFF";
      g.noticeTime = 1.2;
    }
  }
  const y = terrain(p.x) - 26 - p.y,
    top = terrain(p.x) - 104 - p.y;
  g.shots.push(
    { x: p.x + 84, y, vx: 880 + p.speed, vy: 0, life: 0.72 },
    { x: p.x + 4, y: top, vx: p.speed, vy: -840, life: 0.85 },
  );
  if (g.power.spread > 0)
    g.shots.push(
      { x: p.x + 4, y: top, vx: p.speed - 230, vy: -810, life: 0.85 },
      { x: p.x + 4, y: top, vx: p.speed + 230, vy: -810, life: 0.85 },
    );
  g.events.push("shot");
}
function hitObstacle(g, o, s) {
  s.life = 0;
  o.hp--;
  o.hit = 0.12;
  burst(g, s.x, s.y, 6, "#ffdb8c", 110);
  burst(g, s.x, s.y, 4, "#aaa49c", 90, "dust");
  if (o.hp > 0) {
    g.events.push("chip");
    return;
  }
  o.dead = true;
  const base = o.kind === "tank" ? 200 : o.kind === "bigrock" || o.kind === "boulder" ? 150 : 100;
  kill(g, base);
  const y = terrain(o.x) - o.height * 0.5;
  explode(g, o.x, y, o.kind === "tank" ? 1.4 : 0.8, o.kind === "tank" ? "#ffc383" : "#dfb89b");
  burst(g, o.x, y, 14, "#a7a19a", 170, "dust");
  if (o.kind === "tank") drop(g, o.x, y - 20, 0.4);
  g.events.push("rock");
}
function hitUfo(g, u, s) {
  s.life = 0;
  const x = g.player.x + u.offset;
  if (u.kind === "carrier") {
    u.hp--;
    u.hit = 0.12;
    award(g, 50);
    burst(g, s.x, s.y, 10, "#ffe1a8", 160);
    g.events.push("boss-hit");
    if (u.hp > 0) return;
    u.alive = false;
    g.carriersDown.push(u.sector);
    const m = kill(g, 3000);
    explode(g, x, u.y, 4, "#ffd2a0");
    for (let i = -1; i <= 1; i++) explode(g, x + i * 70, u.y + 10, 1.5, "#a6ffce");
    drop(g, x - 60, u.y, 1);
    drop(g, x + 60, u.y, 1);
    g.notice = `CARRIER DOWN · +${(3000 * m).toLocaleString("en-US")}`;
    g.noticeTime = 2.6;
    g.events.push("boss-down");
    return;
  }
  u.alive = false;
  kill(g, u.kind === "crater" || u.kind === "diver" ? 200 : 100);
  explode(g, x, u.y, 1.1, u.kind === "crater" ? "#ffb38a" : u.kind === "diver" ? "#ff8cc0" : "#a6ffce");
  drop(g, x, u.y, u.kind === "crater" ? 0.35 : u.kind === "diver" ? 0.25 : 0.1);
  g.events.push("ufo");
  const peers = g.ufos.filter((v) => v.formation === u.formation && v.kind !== "carrier");
  if (peers.every((v) => !v.alive) && !peers.some((v) => v.formationMissed) && !u.launched) {
    award(g, 500);
    g.notice = "FORMATION CLEARED · +500";
    g.noticeTime = 2;
  }
}
function carrier(g, u, dt, p) {
  const champion = g.difficulty === "champion";
  u.hit = Math.max(0, u.hit - dt);
  u.stay -= dt;
  if (u.stay > 0) {
    // Sweeps back and forth across the buggy; speeding up pulls you under it.
    const target = 240 + Math.sin(g.time * 0.5 + u.phase) * 250;
    u.offset +=
      clamp(target - u.offset, -150 * dt, 150 * dt) + (280 - p.speed) * 0.6 * dt;
  } else u.offset += 280 * dt;
  u.y = u.baseY + Math.sin(g.time * 0.9) * 18;
  if (u.offset > 1500) {
    u.alive = false;
    g.carriersDown.push(u.sector);
    g.notice = "THE CARRIER GOT AWAY";
    g.noticeTime = 1.6;
    return;
  }
  u.fireIn -= dt;
  if (u.stay > 0 && u.fireIn <= 0 && u.offset < 700) {
    u.volley++;
    u.fireIn = champion ? 1.5 : 2.1;
    if (u.volley % 3 === 0) {
      // Launches a diver that swoops straight away.
      g.ufos.push({
        id: ++g.id,
        formation: u.formation,
        launched: true,
        offset: u.offset,
        y: u.y + 30,
        baseY: u.y + 30,
        phase: random(g) * 6,
        alive: true,
        fireIn: 99,
        cruise: 60,
        shots: 0,
        charge: 0,
        kind: "diver",
      });
      g.events.push("dive");
    } else {
      for (const dx of [-55, 55])
        g.bombs.push({
          x: p.x + u.offset + dx,
          y: u.y + 34,
          vx: 30 + random(g) * 40,
          vy: 80 + Math.min(g.round, 5) * 8,
          gravity: 60,
          crater: dx > 0,
        });
      g.events.push("bomb");
    }
  }
}
export function step(g, dt, input = {}) {
  g.events = [];
  if (g.state === "paused" || g.state === "over") return;
  dt = clamp(dt, 0, 0.035);
  g.time += dt;
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  effects(g, dt);
  if (g.state === "crashing") {
    g.deathTime -= dt;
    if (g.deathTime <= 0) {
      if (g.lives <= 0) {
        g.state = "over";
        g.events.push("over");
      } else respawn(g);
    }
    return;
  }
  if (g.state === "complete") {
    g.finishTime -= dt;
    g.player.x += 230 * dt;
    g.player.wheel += dt * 12;
    if (g.finishTime <= 0) {
      g.round++;
      g.difficulty = g.difficulty === "practice" ? "practice" : "champion";
      g.checkpoint = 0;
      g.checkpointX = 0;
      g.player.x = 90;
      g.player.y = 0;
      g.player.vy = 0;
      g.player.grounded = true;
      g.player.invulnerable = 2;
      g.lastSection = 0;
      g.sectionTime = 0;
      g.checkpointTime = g.time;
      g.carriersDown = [];
      g.bombs = [];
      g.ufos = [];
      g.shots = [];
      g.pickups = [];
      course(g);
      g.state = "playing";
      g.notice = `CHAMPION COURSE · CIRCUIT ${g.round}`;
      g.noticeTime = 3;
    }
    return;
  }
  const p = g.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  g.power.rapid = Math.max(0, g.power.rapid - dt);
  g.power.spread = Math.max(0, g.power.spread - dt);
  if (g.comboTime > 0) {
    g.comboTime -= dt;
    if (g.comboTime <= 0) g.combo = 0;
  }
  const direction = clamp(input.x || 0, -1, 1);
  // Downhill runs pull the buggy faster; climbs drag it back.
  const slope = (hill(p.x + 30) - hill(p.x - 30)) / 60,
    target = (direction < 0 ? 175 : direction > 0 ? 410 : 280) + slope * 1400;
  if (p.grounded) p.speed += (target - p.speed) * (1 - Math.exp(-dt * 3));
  else p.speed += (target - p.speed) * (1 - Math.exp(-dt * 0.6));
  p.x += p.speed * dt;
  p.wheel += (p.speed * dt) / 19;
  g.sectionTime += dt;
  const jumped = !!input.jump && !g.jumpHeld;
  g.jumpHeld = !!input.jump;
  if (jumped && p.grounded) {
    p.vy = 485;
    p.grounded = false;
    p.air = 0;
    g.events.push("jump");
    burst(g, p.x - 30, terrain(p.x) - 4, 10, "#a8a29a", 110, "dust");
  }
  if (!p.grounded) {
    // Letting go early cuts the climb: tap for a hop, hold for full height.
    if (!input.jump && p.vy > 260) p.vy = 260;
    p.vy -= 900 * dt;
    p.y += p.vy * dt;
    p.air += dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      p.spring = 85;
      g.events.push("land");
      burst(g, p.x - 40, terrain(p.x) - 3, 8, "#a8a29a", 120, "dust");
      burst(g, p.x + 40, terrain(p.x) - 3, 8, "#a8a29a", 120, "dust");
    }
  }
  p.spring += (-p.suspension * 90 - p.spring * 10) * dt;
  p.suspension += p.spring * dt;
  // Cannon heat: steady bursts stay cool, holding the trigger forever does not.
  g.fireIn -= dt;
  g.heat = Math.max(0, g.heat - (g.overheated ? 0.7 : 0.42) * dt);
  if (g.overheated && g.heat <= 0.3) {
    g.overheated = false;
    g.events.push("cool");
  }
  if (input.fire && g.fireIn <= 0 && !g.overheated) fire(g, p);
  for (const o of g.obstacles) {
    if (o.dead) continue;
    o.hit = Math.max(0, (o.hit ?? 0) - dt);
    if (o.kind === "tank" && Math.abs(o.x - p.x) < 820) {
      o.nextShot -= dt;
      if (o.nextShot <= 0) {
        o.nextShot = 2.3;
        o.fired = g.time;
        g.bombs.push({
          x: o.x - 35,
          y: terrain(o.x) - 30,
          vx: -240,
          vy: 0,
          ground: true,
          crater: false,
        });
        g.events.push("tank");
      }
    }
    if (o.kind === "popmine") {
      // Buried until the buggy is close, then it pops up.
      const near = o.x - p.x < 330 && o.x > p.x - 100;
      if (near && !o.raised) g.events.push("arm");
      o.raised = near || o.raised ? Math.min(1, (o.raised ?? 0) + dt * 4) : 0;
    }
    if (o.kind === "boulder") {
      if (!o.rolling && o.x - p.x < 1000 && o.x > p.x) o.rolling = true;
      if (o.rolling) {
        // Rolls toward the buggy; a crater in its path swallows it and fills.
        const v = 70 + Math.max(0, (terrain(o.x - 20) - terrain(o.x + 20)) * -3);
        o.x -= v * dt;
        o.spin = (o.spin ?? 0) - (v * dt) / 25;
        const pit = g.obstacles.find(
          (q) =>
            q !== o &&
            !q.dead &&
            q.kind === "pit" &&
            pitParts(q).some(([dx, w]) => Math.abs(o.x - q.x - dx) < w / 2 - 8),
        );
        if (pit) {
          o.dead = true;
          const parts = pitParts(pit);
          if (parts.length > 1) {
            pit.origParts ??= parts.map((q) => [...q]);
            pit.parts = parts.filter(([dx, w]) => Math.abs(o.x - pit.x - dx) >= w / 2 - 8);
          } else pit.dead = true;
          pit.filled = true;
          burst(g, o.x, terrain(o.x), 26, "#a8a29a", 190, "dust");
          g.shake = Math.max(g.shake, 0.4);
          g.events.push("fill");
          g.notice = "BOULDER FILLED A CRATER";
          g.noticeTime = 1.4;
          continue;
        }
      }
    }
    if (o.x + o.width / 2 < p.x - 65 && !o.passed) {
      o.passed = true;
      // A clean clear only counts toward a combo when it was a jump.
      const points = o.kind === "pit" ? (o.width > 130 ? 100 : 50) : 50;
      if (p.air > 0 || !p.grounded) kill(g, points);
      else award(g, points);
    }
    if (o.kind === "pit") {
      if (
        p.y < 14 &&
        pitParts(o).some(
          ([dx, w]) => p.x + 24 > o.x + dx - w / 2 + 10 && p.x - 24 < o.x + dx + w / 2 - 10,
        )
      )
        crash(g, "LOST IN A CRATER", { fatal: true });
    } else if (o.kind === "popmine" && !o.raised) continue;
    else if (Math.abs(p.x - o.x) < o.width / 2 + 38 && p.y < o.height - 5) {
      const shielded = g.shield && p.invulnerable <= 0;
      crash(g, o.kind === "mine" || o.kind === "popmine" ? "LAND MINE" : o.kind === "boulder" ? "FLATTENED BY A BOULDER" : "GROUND COLLISION");
      if (shielded && !g.shield) {
        o.dead = true;
        explode(g, o.x, terrain(o.x) - 15, 0.8);
      }
    }
  }
  if (p.grounded) p.air = 0;
  if (g.state !== "playing") return;
  g.nextUfo -= dt;
  g.airFireIn = Math.max(0, (g.airFireIn ?? 0) - dt);
  const hadUfos = g.ufos.some((u) => u.alive);
  if (g.nextUfo <= 0 && !hadUfos) {
    if (CARRIER_SECTORS.includes(g.checkpoint) && !g.carriersDown.includes(g.checkpoint))
      spawnCarrier(g);
    else spawnUfos(g);
    g.nextUfo = 10;
  }
  const champion = g.difficulty === "champion";
  for (const u of g.ufos) {
    if (!u.alive) continue;
    if (u.kind === "carrier") {
      carrier(g, u, dt, p);
      continue;
    }
    // World-space flight: accelerating lets the buggy pass under the formation.
    u.offset += dt * ((u.cruise ?? 100) - p.speed);
    if (u.kind === "diver") {
      // Swoops low as it passes overhead: never jump into a diving ship.
      if (!u.dive && u.offset < (u.launched ? 900 : 420) && u.offset > 0) {
        u.dive = 0.0001;
        g.events.push("dive");
      }
      if (u.dive) u.dive = Math.min(1, u.dive + dt / 2.4);
      const low = terrain(p.x) - 150,
        k = u.dive ? Math.sin(Math.PI * u.dive) : 0;
      u.y = u.baseY + (low - u.baseY) * k + Math.sin(g.time * 3 + u.phase) * 8;
    } else u.y = u.baseY + Math.sin(g.time * 1.5 + u.phase) * 25;
    u.fireIn -= dt;
    const canAttack =
      u.kind !== "diver" &&
      u.offset > 140 &&
      u.offset < 550 &&
      (u.shots ?? 0) < (champion ? 2 : 1);
    if ((u.charge ?? 0) > 0) {
      u.charge -= dt;
      if (!canAttack) u.charge = 0;
      else if (u.charge <= 0) {
        g.bombs.push({
          x: p.x + u.offset,
          y: u.y + 20,
          vx: 25 + random(g) * 25,
          vy: 90 + Math.min(g.round, 5) * 7,
          gravity: 55,
          crater: u.kind === "crater",
        });
        u.shots = (u.shots ?? 0) + 1;
        u.fireIn = champion ? 2.8 : 4;
        g.airFireIn = champion ? 1.2 : 1.8;
        g.events.push("bomb");
      }
    } else if (
      canAttack &&
      u.fireIn <= 0 &&
      g.airFireIn <= 0 &&
      !g.ufos.some((v) => v.charge > 0) &&
      g.bombs.filter((b) => !b.dead && !b.ground).length < (champion ? 3 : 2)
    ) {
      u.charge = champion ? 0.5 : 0.7;
    }
    if (u.offset < -250) {
      u.alive = false;
      for (const peer of g.ufos)
        if (peer.formation === u.formation) peer.formationMissed = true;
    }
    if (
      Math.abs(u.offset) < 65 &&
      Math.abs(u.y - (terrain(p.x) - 40 - p.y)) < 40
    ) {
      const shielded = g.shield && p.invulnerable <= 0;
      crash(g, "COLLISION WITH UFO");
      if (shielded && !g.shield) {
        u.alive = false;
        explode(g, p.x + u.offset, u.y, 1);
      }
    }
  }
  for (const s of g.shots) {
    const sx = s.x,
      sy = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) continue;
    for (const o of g.obstacles) {
      if (o.dead || o.kind === "pit" || o.kind === "mine" || o.kind === "popmine") continue;
      const r = o.kind === "boulder" ? 27 : o.width * 0.52;
      if (segmentCircle(sx, sy, s.x, s.y, o.x, terrain(o.x) - o.height * 0.5, r)) {
        hitObstacle(g, o, s);
        break;
      }
    }
    if (s.life <= 0) continue;
    for (const u of g.ufos) {
      if (!u.alive) continue;
      const ux = p.x + u.offset;
      const hit =
        u.kind === "carrier"
          ? segmentCircle(sx, sy, s.x, s.y, ux - 55, u.y, 42) ||
            segmentCircle(sx, sy, s.x, s.y, ux + 55, u.y, 42) ||
            segmentCircle(sx, sy, s.x, s.y, ux, u.y, 46)
          : segmentCircle(sx, sy, s.x, s.y, ux, u.y, 34);
      if (hit) {
        hitUfo(g, u, s);
        break;
      }
    }
    if (s.life <= 0) continue;
    for (const b of g.bombs)
      if (!b.dead && segmentCircle(sx, sy, s.x, s.y, b.x, b.y, 15)) {
        s.life = 0;
        b.dead = true;
        kill(g, 25);
        burst(g, b.x, b.y, 12, "#ffd599", 140);
        flash(g, b.x, b.y, 30, 0.2);
        g.events.push("intercept");
        break;
      }
  }
  for (const b of g.bombs) {
    if (b.dead) continue;
    const bx = b.x,
      by = b.y;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    if (!b.ground) b.vy += (b.gravity ?? 85) * dt;
    else b.y = terrain(b.x) - 30;
    if (segmentCircle(bx, by, b.x, b.y, p.x, terrain(p.x) - 32 - p.y, 35)) {
      b.dead = true;
      crash(g, "ENEMY FIRE");
    }
    if (!b.ground && b.y >= terrain(b.x) - 5) {
      b.dead = true;
      explode(g, b.x, terrain(b.x) - 5, 0.7, "#e6a47f");
      burst(g, b.x, terrain(b.x) - 5, 16, "#a8a29a", 170, "dust");
      g.events.push("impact");
      if (
        b.crater &&
        !g.obstacles.some((o) => !o.dead && Math.abs(o.x - b.x) < 130)
      ) {
        g.obstacles.push({
          x: b.x,
          kind: "pit",
          width: 90,
          height: 0,
          dead: false,
          passed: false,
          bombCrater: true,
        });
      }
    }
  }
  for (const k of g.pickups) {
    if (!k.grounded) {
      k.vy += 160 * dt;
      k.y += k.vy * dt;
      if (k.y >= terrain(k.x) - 14) {
        k.y = terrain(k.x) - 14;
        k.grounded = true;
        burst(g, k.x, k.y + 10, 6, "#a8a29a", 70, "dust");
      }
    }
    const by = terrain(p.x) - 35 - p.y;
    if (Math.abs(k.x - p.x) < 70 && Math.abs(k.y - by) < 60) {
      k.taken = true;
      g.events.push("power");
      if (k.kind === "shield") g.shield = true;
      else g.power[k.kind] = 9;
      g.heat = 0;
      g.overheated = false;
      award(g, 250);
      g.notice =
        k.kind === "shield"
          ? "SHIELD ONLINE · ABSORBS ONE HIT"
          : k.kind === "rapid"
            ? "RAPID FIRE · NO OVERHEATING"
            : "SPREAD CANNON · TRIPLE SKY SHOT";
      g.noticeTime = 1.8;
      flash(g, k.x, k.y, 50, 0.3);
    }
  }
  g.pickups = g.pickups.filter((k) => !k.taken && k.x > p.x - 400);
  g.shots = g.shots.filter((s) => s.life > 0);
  g.bombs = g.bombs.filter((b) => !b.dead && Math.abs(b.x - p.x) < 1300);
  g.ufos = g.ufos.filter((u) => u.alive);
  if (hadUfos && !g.ufos.length) g.nextUfo = 4 + random(g) * 3;
  if (g.state !== "playing") return;
  const cp = Math.min(25, Math.floor(p.x / 1000));
  if (cp > g.checkpoint) {
    g.checkpoint = cp;
    g.checkpointX = cp * 1000;
    g.checkpointTime = g.time;
    g.notice = `SECTOR ${String.fromCharCode(65 + cp)}`;
    g.noticeTime = 1.6;
    g.events.push("checkpoint");
    if ([4, 9, 14, 19, 25].includes(cp)) {
      const seconds = g.sectionTime;
      const budget = ((cp === 4 ? 4 : cp === 25 ? 6 : 5) * 1000) / 260;
      const bonus = 1000 + Math.max(0, Math.floor(budget - seconds)) * 100;
      award(g, bonus);
      g.notice = `CHECKPOINT ${String.fromCharCode(65 + cp)} · +${bonus} TIME BONUS`;
      g.noticeTime = 3;
      g.sectionTime = 0;
      g.lastSection = cp;
    }
  }
  if (p.x >= FINISH) {
    g.state = "complete";
    g.finishTime = 4;
    award(g, 5000);
    g.notice = "Z · PATROL COMPLETE · +5,000";
    g.noticeTime = 4;
    g.events.push("complete");
  }
}
