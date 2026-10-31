export const W = 1200,
  H = 800,
  YMIN = 520,
  YMAX = 710;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const MISSIONS = [
  {
    name: "City Streets",
    length: 3200,
    boss: "ABOBO",
    gates: [700, 1550, 2550],
    waves: [
      ["punk", "punk"],
      ["punk", "linda", "punk"],
      ["brute", "punk", "linda"],
    ],
  },
  {
    name: "Industrial District",
    length: 3400,
    boss: "JEFF",
    gates: [700, 1650, 2750],
    waves: [
      ["bat", "punk"],
      ["linda", "knife", "punk"],
      ["jeff", "punk", "linda"],
    ],
  },
  {
    name: "Forest Approach",
    length: 3600,
    boss: "ABOBO",
    gates: [800, 1800, 2950],
    waves: [
      ["punk", "knife"],
      ["brute", "punk", "linda"],
      ["brute", "brute", "punk"],
    ],
  },
  {
    name: "Enemy Hideout",
    length: 3000,
    boss: "WILLY",
    gates: [650, 1450, 2400],
    waves: [
      ["bat", "linda"],
      ["knife", "brute", "punk"],
      ["willy", "punk", "linda"],
    ],
  },
];
const levels = {
  easy: { damage: 0.65, speed: 0.84, attack: 1.25, lives: 4, time: 240 },
  normal: { damage: 1, speed: 1, attack: 1, lives: 3, time: 210 },
  hard: { damage: 1.2, speed: 1.1, attack: 0.8, lives: 3, time: 180 },
};
const stats = {
  punk: { hp: 54, speed: 102, score: 100 },
  linda: { hp: 46, speed: 108, score: 150 },
  brute: { hp: 170, speed: 73, score: 650 },
  jeff: { hp: 170, speed: 132, score: 900 },
  willy: { hp: 250, speed: 90, score: 2000 },
};
const moves = {
  punch: {
    duration: 0.34,
    from: 0.09,
    to: 0.2,
    reach: 100,
    damage: 12,
    knock: 55,
  },
  uppercut: {
    duration: 0.46,
    from: 0.13,
    to: 0.29,
    reach: 106,
    damage: 24,
    knock: 200,
  },
  kick: {
    duration: 0.55,
    from: 0.16,
    to: 0.34,
    reach: 128,
    damage: 18,
    knock: 110,
  },
  jumpkick: {
    duration: 0.62,
    from: 0.05,
    to: 0.49,
    reach: 130,
    damage: 25,
    knock: 220,
  },
  elbow: {
    duration: 0.52,
    from: 0.13,
    to: 0.34,
    reach: 91,
    damage: 20,
    knock: 155,
  },
  bat: {
    duration: 0.58,
    from: 0.18,
    to: 0.38,
    reach: 175,
    damage: 30,
    knock: 235,
  },
  whip: {
    duration: 0.65,
    from: 0.2,
    to: 0.43,
    reach: 184,
    damage: 22,
    knock: 135,
  },
  knee: {
    duration: 0.38,
    from: 0.09,
    to: 0.24,
    reach: 60,
    damage: 14,
    knock: 0,
  },
};
function rand(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
function message(g, text, seconds = 2.5) {
  g.notice = text;
  g.noticeTime = seconds;
}
function fighter(id, kind, x, y, extra = {}) {
  return {
    id,
    kind,
    x,
    y,
    h: 0,
    vh: 0,
    vx: 0,
    vy: 0,
    dir: 1,
    health: 100,
    maxHealth: 100,
    lives: 3,
    score: 0,
    speed: 170,
    age: 0,
    walk: 0,
    action: null,
    cool: 0,
    stun: 0,
    invuln: 0,
    down: 0,
    dead: false,
    eliminated: false,
    respawn: 0,
    combo: 0,
    comboTime: 0,
    weapon: null,
    carry: null,
    grab: null,
    grabbedBy: null,
    held: {},
    ...extra,
  };
}
export function createGame({
  seed = 1987,
  mode = "solo",
  difficulty = "normal",
  classic = false,
} = {}) {
  const config = levels[difficulty] ?? levels.normal,
    g = {
      seed: seed >>> 0,
      mode,
      difficulty,
      classic,
      config,
      state: "playing",
      time: 0,
      mission: 0,
      score: 0,
      camera: 0,
      events: [],
      players: [],
      enemies: [],
      items: [],
      projectiles: [],
      particles: [],
      texts: [],
      hazards: [],
      wave: 0,
      activeWave: false,
      enemyAttackIn: 1,
      notice: "MISSION 1 · CITY STREETS",
      noticeTime: 3,
      missionTime: config.time,
      id: 10,
      shake: 0,
      hitStop: 0,
      stateTime: 0,
      duel: false,
      winner: null,
      rescued: false,
    };
  for (let i = 0; i < (mode === "coop" ? 2 : 1); i++)
    g.players.push(
      fighter(i, i ? "jimmy" : "billy", 320 + i * 105, 635 + i * 28, {
        lives: config.lives,
        invuln: 2,
      }),
    );
  prepareStage(g);
  return g;
}
function prepareStage(g) {
  g.enemies = [];
  g.items = [];
  g.projectiles = [];
  g.hazards = [];
  g.wave = 0;
  g.activeWave = false;
  g.camera = 0;
  g.missionTime = g.config.time;
  g.enemyAttackIn = 1.2;
  const items = [
    [600, 675, "crate"],
    [1200, 650, "barrel"],
    [1800, 680, "crate"],
    [2350, 660, g.mission === 2 ? "rock" : "barrel"],
  ];
  for (const [x, y, kind] of items)
    g.items.push({
      id: ++g.id,
      kind,
      x,
      y,
      h: 0,
      vh: 0,
      vx: 0,
      health: kind === "crate" ? 28 : 45,
      uses: 0,
      dead: false,
    });
  if (g.mission === 1) g.hazards.push({ x: 1980, y: 675, w: 150, d: 68 });
  if (g.mission === 2) g.hazards.push({ x: 1550, y: 555, w: 145, d: 70 });
  for (const [i, p] of g.players.entries()) {
    if (p.eliminated) continue;
    Object.assign(p, {
      x: 320 + i * 105,
      y: 635 + i * 28,
      h: 0,
      vh: 0,
      vx: 0,
      vy: 0,
      dir: 1,
      health: Math.min(100, Math.max(75, p.health + 25)),
      action: null,
      down: 0,
      respawn: 0,
      grab: null,
      grabbedBy: null,
      weapon: null,
      carry: null,
      invuln: 2,
    });
  }
}
export function spawnEnemy(g, type, x, y, extra = {}) {
  let kind = type === "bat" || type === "knife" ? "punk" : type;
  const s = stats[kind] ?? stats.punk,
    e = fighter(++g.id, kind, x, y, {
      health: s.hp,
      maxHealth: s.hp,
      speed: s.speed * g.config.speed,
      dir: -1,
      scoreValue: s.score,
      think: 0.4 + rand(g) * 0.4,
      attackIn: 0.7 + rand(g) * 0.5,
      boss: kind === "brute" || kind === "jeff" || kind === "willy",
      ...extra,
    });
  if (type === "bat" || type === "knife")
    e.weapon = { kind: type, uses: type === "knife" ? 1 : 5 };
  if (type === "linda") e.weapon = { kind: "whip", uses: 7 };
  g.enemies.push(e);
  return e;
}
function spawnWave(g) {
  const m = MISSIONS[g.mission],
    types = m.waves[g.wave];
  g.activeWave = true;
  types.forEach((type, i) => {
    const side = i % 3 === 2 ? -1 : 1,
      x =
        side > 0
          ? Math.min(m.length - 55, g.camera + W + 55 + i * 40)
          : Math.max(70, g.camera - 85);
    spawnEnemy(g, type, x, 565 + (i % 3) * 57, {
      dir: side > 0 ? -1 : 1,
      boss: (g.wave === 2 && i === 0) || type === "brute" || type === "willy",
    });
  });
  message(
    g,
    g.wave === 2 ? `${m.boss} · SHOWDOWN` : "BLACK WARRIORS · CLEAR THE STREET",
    2.5,
  );
  g.events.push("wave");
}
function burst(g, x, y, h = 90, color = "#f4d9a0", count = 12) {
  for (let i = 0; i < count; i++) {
    const a = rand(g) * Math.PI * 2,
      v = 80 + rand(g) * 150;
    g.particles.push({
      x,
      y,
      h,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v * 0.25,
      vh: 70 + rand(g) * 150,
      life: 0.25 + rand(g) * 0.35,
      color,
      r: 2 + rand(g) * 4,
    });
  }
}
function floating(g, text, x, y, color = "#f5dca4") {
  g.texts.push({ text, x, y, h: 120, life: 1, color });
}
function points(g, owner, n) {
  g.score += n;
  const p = g.players.find((p) => p.id === owner);
  if (p) p.score += n;
}
function drop(g, a) {
  if (a.weapon) {
    g.items.push({
      id: ++g.id,
      kind: a.weapon.kind,
      uses: a.weapon.uses,
      x: a.x,
      y: a.y + 7,
      h: 48,
      vh: 140,
      vx: -a.dir * 75,
      dead: false,
    });
    a.weapon = null;
  }
  if (a.carry !== null) {
    const it = g.items.find((i) => i.id === a.carry);
    if (it) {
      it.carriedBy = null;
      it.h = 100;
      it.vh = 90;
      it.vx = -a.dir * 70;
    }
    a.carry = null;
  }
}
function releaseGrab(g, a) {
  if (a.grab !== null) {
    const target =
      g.enemies.find((e) => e.id === a.grab) ||
      g.players.find((p) => p.id === a.grab);
    if (target) {
      target.grabbedBy = null;
      target.stun = 0.55;
    }
    a.grab = null;
  }
}
export function hurt(
  g,
  target,
  amount,
  dir,
  knock = 80,
  owner = null,
  forced = false,
) {
  if (
    target.dead ||
    target.eliminated ||
    target.health <= 0 ||
    (!forced && target.invuln > 0)
  )
    return false;
  const isPlayer = g.players.includes(target);
  target.health = Math.max(
    0,
    target.health - amount * (isPlayer ? g.config.damage : 1),
  );
  target.stun = Math.max(
    target.stun,
    isPlayer || target.boss ? 0.26 : amount >= 18 ? 0.72 : 0.6,
  );
  target.vx = dir * knock;
  target.invuln = isPlayer ? 0.65 : 0.17;
  target.comboTime = 0;
  target.action = null;
  releaseGrab(g, target);
  if (target.grabbedBy !== null) {
    const grabber = [...g.players, ...g.enemies].find(
      (a) => a.id === target.grabbedBy,
    );
    if (grabber) grabber.grab = null;
    target.grabbedBy = null;
  }
  g.shake = Math.max(g.shake, Math.min(0.7, amount / 40));
  g.hitStop = 0.035;
  burst(
    g,
    target.x,
    target.y,
    105,
    amount >= 24 ? "#ffd98b" : "#f4ddbb",
    amount >= 24 ? 18 : 10,
  );
  g.events.push(amount >= 24 ? "heavyHit" : "hit");
  if (!isPlayer) {
    g.focusEnemy = target.id;
    points(g, owner, Math.round(amount) * 2);
  }
  if (knock >= 180 || target.health <= 0) {
    target.down = target.health <= 0 ? 2 : 0.9;
    target.stun = target.down;
    target.h = Math.max(target.h, 15);
    target.vh = 180;
    drop(g, target);
    g.events.push("knockdown");
  } else if (target.weapon && amount >= 18) drop(g, target);
  if (target.health <= 0) {
    if (isPlayer) {
      target.lives--;
      target.respawn = 2.6;
      g.events.push("lifeLost");
    } else {
      target.dead = true;
      target.deathAge = 0;
      points(g, owner, target.scoreValue);
      floating(g, "+" + target.scoreValue, target.x, target.y);
    }
  }
  return true;
}
function startMove(g, a, kind) {
  const spec = moves[kind];
  if (!spec) return;
  a.action = { kind, age: 0, ...spec, hits: [] };
  a.cool = spec.duration + 0.07;
  a.attackDir = kind === "elbow" ? -a.dir : a.dir;
  g.events.push(kind === "jumpkick" ? "jumpKick" : "swing");
}
export function pickup(g, p) {
  if (p.weapon || p.carry !== null || p.h > 8) return false;
  const item = g.items.find(
    (i) =>
      !i.dead &&
      i.carriedBy == null &&
      i.h < 12 &&
      Math.abs(i.x - p.x) < 58 &&
      Math.abs(i.y - p.y) < 34 &&
      i.kind !== "food",
  );
  if (!item) return false;
  if (["barrel", "crate", "rock"].includes(item.kind)) {
    p.carry = item.id;
    item.carriedBy = p.id;
  } else {
    p.weapon = { kind: item.kind, uses: item.uses || 5 };
    item.dead = true;
  }
  g.events.push("pickup");
  return true;
}
function throwObject(g, p) {
  const it = g.items.find((i) => i.id === p.carry);
  if (!it) return;
  p.carry = null;
  it.carriedBy = null;
  it.h = Math.max(40, it.h);
  it.vh = 170;
  it.vx = p.dir * 390;
  it.thrown = true;
  it.owner = p.id;
  it.hits = [];
  p.cool = 0.5;
  p.action = { kind: "throw", age: 0, duration: 0.48, hits: [] };
  g.events.push("throw");
}
function throwKnife(g, a) {
  g.projectiles.push({
    id: ++g.id,
    kind: "knife",
    owner: a.id,
    x: a.x + a.dir * 70,
    y: a.y,
    h: a.h + 115,
    vx: a.dir * 650,
    life: 1.35,
  });
  a.weapon = null;
  a.cool = 0.55;
  a.action = { kind: "throw", age: 0, duration: 0.48, hits: [] };
  g.events.push("throw");
}
function grab(g, p) {
  if (p.h > 8) return false;
  const target = g.enemies.find(
    (e) =>
      !e.dead &&
      !e.down &&
      e.stun > 0.1 &&
      e.grabbedBy === null &&
      e.kind !== "brute" &&
      e.kind !== "jeff" &&
      e.kind !== "willy" &&
      Math.abs(e.x - p.x) < 65 &&
      Math.abs(e.y - p.y) < 34,
  );
  if (!target) return false;
  p.grab = target.id;
  target.grabbedBy = p.id;
  target.action = null;
  p.grabAge = 0;
  p.cool = 0.26;
  g.events.push("grab");
  return true;
}
function throwEnemy(g, p, target) {
  p.grab = null;
  target.grabbedBy = null;
  target.thrownBy = p.id;
  target.throwHits = [];
  hurt(g, target, 26, p.dir, 300, p.id, true);
  target.h = 70;
  target.vh = 300;
  target.vx = p.dir * 390;
  target.down = 1.4;
  target.stun = 1.4;
  p.cool = 0.6;
  p.action = { kind: "throw", age: 0, duration: 0.5, hits: [] };
  g.events.push("throw");
}
function playerInput(g, p, a, dt) {
  if (p.eliminated || p.health <= 0) return;
  const punch = !!a.punch,
    kick = !!a.kick,
    jump = !!a.jump,
    newPunch = punch && !p.held.punch,
    newKick = kick && !p.held.kick,
    newJump = jump && !p.held.jump;
  p.held = { punch, kick, jump };
  if (p.down > 0 || p.stun > 0 || p.grabbedBy !== null) return;
  if (a.x && !p.action && p.grab === null) p.dir = Math.sign(a.x);
  if (p.grab !== null) {
    const target = g.enemies.find((e) => e.id === p.grab);
    p.grabAge += dt;
    if (!target || target.dead || p.grabAge > 2.8) {
      releaseGrab(g, p);
      return;
    }
    target.x = p.x + p.dir * 44;
    target.y = p.y + 3;
    target.stun = 0.3;
    if (p.cool <= 0 && newKick) {
      if (a.x) p.dir = Math.sign(a.x);
      throwEnemy(g, p, target);
    } else if (p.cool <= 0 && newPunch) startMove(g, p, "knee");
    return;
  }
  if (p.cool <= 0) {
    if (newPunch && pickup(g, p)) return;
    if (p.carry !== null && newPunch) {
      throwObject(g, p);
      return;
    }
    if (newPunch && grab(g, p)) return;
    if (jump && punch && p.h < 4 && (newPunch || newJump)) {
      startMove(g, p, "elbow");
      return;
    }
    if (newJump && p.h <= 0) {
      p.vh = 490;
      g.events.push("jump");
    }
    if (punch) {
      if (p.weapon?.kind === "knife") throwKnife(g, p);
      else if (p.weapon) startMove(g, p, p.weapon.kind);
      else {
        p.combo = p.comboTime > 0 ? (p.combo + 1) % 3 : 0;
        p.comboTime = 1;
        startMove(g, p, p.combo === 2 ? "uppercut" : "punch");
      }
    } else if (kick && p.carry === null)
      startMove(g, p, p.h > 0 || p.vh > 0 ? "jumpkick" : "kick");
  } else if (newJump && p.h <= 0 && !p.action) {
    p.vh = 490;
    g.events.push("jump");
  }
  const x = clamp(a.x || 0, -1, 1),
    y = clamp(a.y || 0, -1, 1),
    len = Math.max(1, Math.hypot(x, y)),
    factor = p.action && p.h < 1 ? 0.22 : 1,
    speed = p.h > 0 || p.vh > 0 ? 225 : p.carry !== null ? 118 : 175;
  if (x && !p.action) p.dir = Math.sign(x);
  p.x += (x / len) * speed * factor * dt;
  p.y = clamp(p.y + (y / len) * 125 * factor * dt, YMIN, YMAX);
  p.walk +=
    (Math.hypot((x / len) * speed * factor, (y / len) * 125 * factor) * dt) /
    175;
  p.moving = Math.abs(x) + Math.abs(y) > 0.05;
}
function enemyInput(g, e, dt, index) {
  if (
    e.dead ||
    e.health <= 0 ||
    e.down > 0 ||
    e.stun > 0 ||
    e.grabbedBy !== null ||
    e.action
  )
    return;
  const living = g.players.filter((p) => !p.eliminated && p.health > 0);
  if (!living.length) return;
  const target = living.sort(
      (a, b) =>
        Math.abs(a.x - e.x) +
        Math.abs(a.y - e.y) * 2 -
        Math.abs(b.x - e.x) -
        Math.abs(b.y - e.y) * 2,
    )[0],
    dx = target.x - e.x,
    dy = target.y - e.y;
  e.dir = dx >= 0 ? 1 : -1;
  e.attackIn -= dt;
  const reach = e.weapon?.kind === "whip" ? 155 : e.kind === "brute" ? 92 : 82;
  if (
    e.kind === "willy" &&
    Math.abs(dx) > 170 &&
    Math.abs(dx) < 650 &&
    Math.abs(dy) < 30 &&
    e.attackIn <= 0 &&
    g.enemyAttackIn <= 0
  ) {
    e.action = {
      kind: "gun",
      age: 0,
      duration: 1.05,
      from: 0.58,
      to: 0.8,
      reach: 650,
      damage: 24,
      hits: [],
    };
    e.attackDir = e.dir;
    e.attackIn = 2.3 * g.config.attack;
    g.enemyAttackIn = 0.85;
    g.events.push("gunReady");
    return;
  }
  if (
    (e.kind === "jeff" || e.kind === "brute") &&
    Math.abs(dx) > 150 &&
    Math.abs(dx) < 245 &&
    Math.abs(dy) < 28 &&
    e.attackIn <= 0 &&
    g.enemyAttackIn <= 0
  ) {
    e.vh = 450;
    startMove(g, e, "jumpkick");
    e.vx = e.dir * 135;
    e.attackIn = 2.4;
    g.enemyAttackIn = 0.7;
    return;
  }
  if (
    Math.abs(dx) < reach &&
    Math.abs(dy) < 32 &&
    e.attackIn <= 0 &&
    g.enemyAttackIn <= 0
  ) {
    if (e.weapon?.kind === "knife") {
      throwKnife(g, e);
    } else
      startMove(
        g,
        e,
        e.weapon?.kind ??
          (e.kind === "brute"
            ? "uppercut"
            : index % 3 === 0
              ? "kick"
              : "punch"),
      );
    e.attackIn = (0.85 + rand(g) * 0.6) * g.config.attack;
    g.enemyAttackIn = 0.5 * g.config.attack;
    return;
  }
  const flank = index % 2 ? 1 : -1,
    tx = target.x + flank * (reach - 10),
    ty = clamp(target.y + ((index % 3) - 1) * 22, YMIN, YMAX);
  let mx = clamp((tx - e.x) / 50, -1, 1),
    my = clamp((ty - e.y) / 28, -1, 1);
  for (const other of g.enemies) {
    if (other === e || other.dead) continue;
    if (Math.abs(other.x - e.x) < 65 && Math.abs(other.y - e.y) < 30) {
      mx += Math.sign(e.x - other.x || e.id - other.id) * 0.65;
      my += Math.sign(e.y - other.y || (index % 2) - 0.5) * 0.4;
    }
  }
  for (const pit of g.hazards)
    if (
      Math.abs(e.x - pit.x) < pit.w / 2 + 85 &&
      Math.abs(e.y - pit.y) < pit.d / 2 + 30
    )
      my = e.y < pit.y ? -1 : 1;
  const len = Math.max(1, Math.hypot(mx, my));
  e.x += (mx / len) * e.speed * dt;
  e.y = clamp(e.y + (my / len) * e.speed * 0.62 * dt, YMIN, YMAX);
  e.moving = Math.abs(mx) + Math.abs(my) > 0.1;
  e.walk += dt;
}
function updateAttack(g, a, dt) {
  const move = a.action;
  if (!move) return;
  move.age += dt;
  if (move.kind === "gun" && move.age >= move.from && !move.fired) {
    move.fired = true;
    for (let i = 0; i < 3; i++)
      g.projectiles.push({
        id: ++g.id,
        kind: "bullet",
        owner: a.id,
        x: a.x + a.dir * 95,
        y: a.y,
        h: 112,
        vx: a.dir * (620 + i * 25),
        life: 1.35,
        delay: i * 0.1,
      });
    g.events.push("gun");
  }
  if (moves[move.kind] && move.age >= move.from && move.age <= move.to) {
    const isPlayer = g.players.includes(a),
      targets = isPlayer
        ? [...g.enemies, ...(g.classic ? g.players.filter((p) => p !== a) : [])]
        : g.players,
      dir = a.attackDir ?? a.dir;
    for (const target of targets) {
      if (
        target === a ||
        target.dead ||
        target.eliminated ||
        target.health <= 0 ||
        target.down > 0 ||
        move.hits.includes(target.id)
      )
        continue;
      const dx = (target.x - a.x) * dir,
        dy = Math.abs(target.y - a.y),
        air = move.kind === "jumpkick";
      if (
        dx < -18 ||
        dx > move.reach + 17 ||
        dy > 34 ||
        (!air && (target.h > 65 || a.h > 45))
      )
        continue;
      move.hits.push(target.id);
      const wasGrabbed = a.grab === target.id;
      const heavy = move.kind === "uppercut" || move.kind === "jumpkick";
      hurt(g, target, move.damage, dir, move.knock, isPlayer ? a.id : null);
      if (heavy) target.down = Math.max(target.down, 0.75);
      if (move.kind === "knee" && wasGrabbed && !target.dead) {
        target.grabbedBy = a.id;
        target.stun = 0.3;
        a.grab = target.id;
      }
    }
    if (isPlayer)
      for (const item of g.items) {
        if (
          item.dead ||
          item.carriedBy != null ||
          !["crate", "barrel", "rock"].includes(item.kind) ||
          move.hits.includes("i" + item.id)
        )
          continue;
        const dx = (item.x - a.x) * dir;
        if (dx < 0 || dx > move.reach || Math.abs(item.y - a.y) > 38) continue;
        move.hits.push("i" + item.id);
        item.health -= move.damage;
        burst(g, item.x, item.y, 28, "#d9b581", 10);
        g.events.push("break");
        if (item.health <= 0) {
          item.dead = true;
          g.items.push({
            id: ++g.id,
            kind: item.kind === "crate" ? "food" : "bat",
            x: item.x,
            y: item.y,
            h: 0,
            vh: 0,
            vx: 0,
            uses: 5,
          });
          points(g, a.id, 100);
        }
      }
  }
  if (move.age >= move.duration) {
    if (["bat", "whip"].includes(move.kind) && a.weapon) {
      a.weapon.uses--;
      if (a.weapon.uses <= 0) a.weapon = null;
    }
    a.action = null;
  }
}
function updateActor(g, a, dt) {
  a.age += dt;
  a.gaitBlend = Math.max(
    0,
    Math.min(1, (a.gaitBlend || 0) + (a.moving ? 1 : -1) * dt * 8),
  );
  if (a.falling > 0) a.falling = Math.max(0, a.falling - dt);
  a.cool = Math.max(0, a.cool - dt);
  a.stun = Math.max(0, a.stun - dt);
  a.invuln = Math.max(0, a.invuln - dt);
  a.down = Math.max(0, a.down - dt);
  a.comboTime = Math.max(0, a.comboTime - dt);
  a.x += a.vx * dt;
  a.vx *= Math.exp(-dt * (a.h > 0 ? 1.8 : 8));
  if (a.h > 0 || a.vh > 0) {
    a.vh -= 1000 * dt;
    a.h += a.vh * dt;
    if (a.h <= 0) {
      a.h = 0;
      a.vh = 0;
      if (a.down > 0) g.events.push("land");
    }
  }
  a.x = clamp(a.x, g.camera - 120, MISSIONS[g.mission].length + 110);
  if (a.dead) a.deathAge += dt;
  if (g.players.includes(a) && a.health <= 0) {
    a.respawn -= dt;
    if (a.respawn <= 0) {
      if (a.lives <= 0) a.eliminated = true;
      else {
        Object.assign(a, {
          health: 100,
          x: clamp(
            g.camera + 170 + a.id * 110,
            80,
            MISSIONS[g.mission].length - 150,
          ),
          y: 640 + a.id * 30,
          h: 0,
          vh: 0,
          down: 0,
          stun: 0,
          invuln: 3,
          vx: 0,
          dir: 1,
          respawn: 0,
          falling: 0,
          fallPit: null,
        });
        message(g, `${a.id ? "JIMMY" : "BILLY"} · BACK IN THE FIGHT`, 2);
      }
    }
  }
  if (a.thrownBy !== undefined && a.h > 10) {
    for (const e of g.enemies) {
      if (e === a || e.dead || a.throwHits.includes(e.id)) continue;
      if (Math.abs(e.x - a.x) < 65 && Math.abs(e.y - a.y) < 30) {
        a.throwHits.push(e.id);
        hurt(g, e, 24, Math.sign(a.vx) || 1, 190, a.thrownBy);
      }
    }
  } else if (a.h <= 0) a.thrownBy = undefined;
}
function updateItems(g, dt) {
  for (const item of g.items) {
    if (item.dead) continue;
    if (item.carriedBy != null) {
      const p = g.players.find((p) => p.id === item.carriedBy);
      if (p) {
        item.x = p.x + p.dir * 50;
        item.y = p.y;
        item.h = 65;
      }
      continue;
    }
    if (item.h > 0 || item.vh > 0) {
      item.x += (item.vx || 0) * dt;
      item.vh -= 900 * dt;
      item.h += item.vh * dt;
      if (item.thrown) {
        for (const e of g.enemies) {
          if (e.dead || item.hits.includes(e.id)) continue;
          if (
            Math.abs(item.x - e.x) < 55 &&
            Math.abs(item.y - e.y) < 37 &&
            item.h < 160
          ) {
            item.hits.push(e.id);
            hurt(g, e, 34, Math.sign(item.vx), 220, item.owner);
          }
        }
      }
      if (item.h <= 0) {
        item.h = 0;
        item.vh = 0;
        if (item.thrown) {
          item.dead = true;
          burst(g, item.x, item.y, 22, "#c4ab84", 20);
          g.events.push("break");
          if (item.kind === "crate")
            g.items.push({
              id: ++g.id,
              kind: "food",
              x: item.x,
              y: item.y,
              h: 0,
              vh: 0,
              vx: 0,
            });
        } else item.vx = 0;
      }
    }
    if (item.kind === "food" && item.h === 0)
      for (const p of g.players) {
        if (
          p.health > 0 &&
          Math.abs(p.x - item.x) < 32 &&
          Math.abs(p.y - item.y) < 28
        ) {
          item.dead = true;
          p.health = Math.min(100, p.health + 30);
          points(g, p.id, 100);
          floating(g, "+30", p.x, p.y, "#b4edaa");
          g.events.push("food");
          break;
        }
      }
  }
  g.items = g.items.filter((i) => !i.dead && i.x > g.camera - 200);
}
function updateProjectiles(g, dt) {
  for (const s of g.projectiles) {
    if (s.delay > 0) {
      s.delay -= dt;
      continue;
    }
    const oldX = s.x;
    s.x += s.vx * dt;
    s.life -= dt;
    const playerShot = g.players.some((p) => p.id === s.owner),
      targets = playerShot
        ? [
            ...g.enemies,
            ...(g.classic ? g.players.filter((p) => p.id !== s.owner) : []),
          ]
        : g.players;
    for (const a of targets) {
      if (
        a.dead ||
        a.eliminated ||
        a.health <= 0 ||
        a.h > 70 ||
        Math.abs(a.y - s.y) > 28
      )
        continue;
      if (a.x >= Math.min(oldX, s.x) - 22 && a.x <= Math.max(oldX, s.x) + 22) {
        hurt(
          g,
          a,
          s.kind === "knife" ? 32 : 24,
          Math.sign(s.vx),
          170,
          playerShot ? s.owner : null,
        );
        s.life = 0;
        break;
      }
    }
    if (s.life <= 0 && s.kind === "knife" && s.x > g.camera)
      g.items.push({
        id: ++g.id,
        kind: "knife",
        uses: 1,
        x: s.x,
        y: s.y,
        h: 0,
        vh: 0,
        vx: 0,
      });
  }
  g.projectiles = g.projectiles.filter(
    (s) => s.life > 0 && s.x > g.camera - 150 && s.x < g.camera + W + 250,
  );
}
function updateEffects(g, dt) {
  g.shake = Math.max(0, g.shake - dt * 2);
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  for (const e of g.particles) {
    e.life -= dt;
    e.x += e.vx * dt;
    e.y += e.vy * dt;
    e.vh -= 700 * dt;
    e.h = Math.max(0, e.h + e.vh * dt);
  }
  g.particles = g.particles.filter((e) => e.life > 0);
  for (const t of g.texts) {
    t.life -= dt;
    t.h += 30 * dt;
  }
  g.texts = g.texts.filter((t) => t.life > 0);
}
function camera(g) {
  const live = g.players.filter((p) => !p.eliminated && p.health > 0);
  if (!live.length) return;
  const min = Math.min(...live.map((p) => p.x)),
    max = Math.max(...live.map((p) => p.x)),
    target =
      live.length > 1 ? Math.min((min + max) / 2 - 380, min - 260) : max - 320;
  g.camera = clamp(
    Math.max(g.camera, target),
    0,
    MISSIONS[g.mission].length - W,
  );
}
export function step(g, dt, inputs = [{}, {}]) {
  g.events = [];
  if (["paused", "over", "won"].includes(g.state)) return;
  dt = clamp(dt, 0, 0.035);
  g.time += dt;
  updateEffects(g, dt);
  if (g.hitStop > 0) {
    g.hitStop = Math.max(0, g.hitStop - dt);
    return;
  }
  if (g.state === "stageclear") {
    g.stateTime += dt;
    for (const p of g.players)
      if (!p.eliminated) {
        p.x += 120 * dt;
        p.walk += dt;
        p.moving = true;
        p.dir = 1;
      }
    camera(g);
    if (g.stateTime > 3) {
      g.mission++;
      prepareStage(g);
      g.state = "playing";
      g.stateTime = 0;
      message(
        g,
        `MISSION ${g.mission + 1} · ${MISSIONS[g.mission].name.toUpperCase()}`,
        3,
      );
    }
    return;
  }
  if (g.state === "defeat") {
    g.stateTime += dt;
    for (const a of [...g.players, ...g.enemies]) updateActor(g, a, dt);
    if (g.stateTime > 2.4) g.state = "over";
    return;
  }
  if (g.state === "rescue") {
    g.stateTime += dt;
    for (const [i, p] of g.players.entries()) {
      if (p.eliminated) continue;
      const target = MISSIONS[3].length - 500 + i * 105;
      p.x += (target - p.x) * Math.min(1, dt * 1.4);
      p.dir = 1;
      p.moving = Math.abs(target - p.x) > 8;
      p.walk += dt;
    }
    if (g.stateTime > 5.5) {
      g.rescued = true;
      if (
        g.classic &&
        g.mode === "coop" &&
        g.players.every((p) => !p.eliminated)
      ) {
        g.duel = true;
        g.state = "playing";
        g.players.forEach((p, i) =>
          Object.assign(p, {
            health: 100,
            lives: 1,
            invuln: 2,
            x: MISSIONS[3].length - 650 + i * 240,
            y: 635,
            dir: i ? -1 : 1,
          }),
        );
        message(g, "MARIAN IS SAFE · FINAL BROTHERLY SHOWDOWN", 4);
      } else g.state = "won";
    }
    return;
  }
  g.missionTime -= dt;
  g.enemyAttackIn = Math.max(0, g.enemyAttackIn - dt);
  for (const a of [...g.players, ...g.enemies]) updateActor(g, a, dt);
  if (g.missionTime <= 0 && !g.duel) {
    g.missionTime = 90;
    for (const p of g.players)
      if (!p.eliminated && p.health > 0)
        hurt(g, p, 1000, -p.dir, 220, null, true);
    message(g, "TIME UP · ANOTHER CHANCE", 3);
  }
  for (const [i, p] of g.players.entries())
    playerInput(g, p, inputs[i] ?? {}, dt);
  if (!g.duel)
    for (const [i, e] of g.enemies.entries()) enemyInput(g, e, dt, i);
  for (const a of [...g.players, ...g.enemies]) updateAttack(g, a, dt);
  for (const p of g.players) {
    if (p.health <= 0) continue;
    p.x = clamp(
      p.x,
      g.camera + 45,
      Math.min(
        g.camera + W - 65,
        g.activeWave
          ? MISSIONS[g.mission].gates[g.wave] + 440
          : MISSIONS[g.mission].length - 120,
      ),
    );
  }
  for (const a of [...g.players, ...g.enemies])
    if (!a.dead && !a.eliminated && a.health > 0 && a.h < 30)
      for (const pit of g.hazards)
        if (
          Math.abs(a.x - pit.x) < pit.w / 2 - 8 &&
          Math.abs(a.y - pit.y) < pit.d / 2 - 6
        ) {
          hurt(g, a, 1000, a.dir, 80, null, true);
          a.falling = 1;
          a.fallPit = { ...pit };
          a.h = 0;
          a.vh = 0;
          a.vx = 0;
          g.events.push("fall");
        }
  updateItems(g, dt);
  updateProjectiles(g, dt);
  camera(g);
  const alive = g.players.filter(
    (p) => !p.eliminated && !(p.health <= 0 && p.lives <= 0),
  );
  if (g.duel && alive.length === 1) {
    g.winner = alive[0].id;
    g.state = "won";
    return;
  }
  if (!alive.length) {
    g.state = "defeat";
    g.stateTime = 0;
    return;
  }
  if (g.duel) return;
  if (g.activeWave && g.enemies.every((e) => e.dead)) {
    g.activeWave = false;
    g.wave++;
    points(g, alive[0].id, 300);
    message(g, "AREA CLEAR · GO →", 2);
    g.events.push("clear");
  }
  if (
    !g.activeWave &&
    g.wave < 3 &&
    Math.max(...alive.map((p) => p.x)) > MISSIONS[g.mission].gates[g.wave] - 240
  )
    spawnWave(g);
  if (
    g.wave >= 3 &&
    Math.max(...alive.map((p) => p.x)) > MISSIONS[g.mission].length - 250
  ) {
    points(g, alive[0].id, 1000 + Math.max(0, Math.floor(g.missionTime)) * 5);
    g.state = g.mission === 3 ? "rescue" : "stageclear";
    g.stateTime = 0;
    for (const p of g.players) {
      releaseGrab(g, p);
      p.action = null;
      p.weapon = null;
      p.carry = null;
    }
    message(
      g,
      g.mission === 3 ? "THE BLACK WARRIORS ARE DEFEATED" : "MISSION COMPLETE",
      3,
    );
    g.events.push("mission");
  }
  g.enemies = g.enemies.filter((e) => !e.dead || e.deathAge < 2.4);
}
