export const W = 1200,
  H = 760,
  FINISH = 25000;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function terrain(x) {
  return (
    578 +
    Math.sin(x * 0.004) * 10 +
    Math.sin(x * 0.014) * 4 +
    Math.sin(x * 0.037) * 1.7
  );
}
function random(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
function course(g) {
  g.obstacles = [];
  for (let i = 0; i < 48; i++) {
    const x = 850 + i * 505 + random(g) * 65;
    const stage = Math.floor(x / 5000);
    let kind =
      i === 0
        ? "rock"
        : i === 1
          ? "pit"
          : [
              "rock",
              "pit",
              "rock",
              "pit",
              stage > 1 ? "mine" : "rock",
              stage > 2 ? "tank" : "pit",
            ][Math.floor(random(g) * 6)];
    const width =
      kind === "pit"
        ? 94 + random(g) * (g.difficulty === "champion" ? 85 : 55)
        : kind === "tank"
          ? 72
          : 36 + random(g) * 22;
    g.obstacles.push({
      x,
      kind,
      width,
      height: kind === "tank" ? 44 : 24 + random(g) * 23,
      hp: kind === "tank" ? 3 : 1,
      dead: false,
      passed: false,
      phase: random(g) * 6,
      nextShot: 2,
    });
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
    },
    obstacles: [],
    ufos: [],
    shots: [],
    bombs: [],
    particles: [],
    wreck: [],
    events: [],
    fireIn: 0,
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
function burst(g, x, y, count = 18, color = "#ffc383", power = 180) {
  for (let i = 0; i < count; i++) {
    const a = random(g) * Math.PI * 2,
      v = power * (0.2 + random(g) * 0.8);
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * v,
      vy: Math.sin(a) * v,
      life: 0.35 + random(g) * 0.65,
      max: 1,
      size: 2 + random(g) * 5,
      color,
    });
  }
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
export function craterAt(g, x) {
  return g.obstacles.find(
    (o) => !o.dead && o.kind === "pit" && Math.abs(x - o.x) < o.width / 2 - 7,
  );
}
export function crash(g, cause) {
  if (g.state !== "playing" || g.player.invulnerable > 0) return;
  g.lives--;
  g.state = "crashing";
  g.deathTime = 2.1;
  g.events.push("crash");
  g.shake = 1;
  g.notice = cause;
  g.noticeTime = 2;
  const p = g.player,
    y = terrain(p.x) - 35 - p.y;
  burst(g, p.x, y, 55, "#ffb26d", 300);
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
  });
  g.bombs = [];
  g.ufos = [];
  g.shots = [];
  g.wreck = [];
  g.nextUfo = 3;
  g.airFireIn = 0;
  g.jumpHeld = false;
  // Rebuild the checkpoint's obstacles without allowing a fresh crater at the spawn.
  g.obstacles = g.obstacles.filter((o) => !o.bombCrater);
  for (const o of g.obstacles)
    if (o.x >= g.checkpointX) {
      o.dead = false;
      o.passed = false;
      o.hp = o.kind === "tank" ? 3 : 1;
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
    flightSpeed = 85 + random(g) * 25;
  for (let i = 0; i < n; i++)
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
      kind: (i + g.round) % 3 === 0 ? "crater" : "scout",
    });
  g.notice = "INCOMING · UFO FORMATION";
  g.noticeTime = 1.8;
  g.events.push("warning");
}
function effects(g, dt) {
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 180 * dt;
    p.vx *= Math.exp(-dt * 0.8);
  }
  g.particles = g.particles.filter((p) => p.life > 0);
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
      g.bombs = [];
      g.ufos = [];
      g.shots = [];
      course(g);
      g.state = "playing";
      g.notice = `CHAMPION COURSE · CIRCUIT ${g.round}`;
      g.noticeTime = 3;
    }
    return;
  }
  const p = g.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  const direction = clamp(input.x || 0, -1, 1),
    target = direction < 0 ? 175 : direction > 0 ? 410 : 280;
  p.speed += (target - p.speed) * (1 - Math.exp(-dt * 3));
  p.x += p.speed * dt;
  p.wheel += (p.speed * dt) / 19;
  g.sectionTime += dt;
  const jumped = !!input.jump && !g.jumpHeld;
  g.jumpHeld = !!input.jump;
  if (jumped && p.grounded) {
    p.vy = 485;
    p.grounded = false;
    g.events.push("jump");
    burst(g, p.x, terrain(p.x) - 8, 8, "#a59bb5", 75);
  }
  if (!p.grounded) {
    p.vy -= 900 * dt;
    p.y += p.vy * dt;
    if (p.y <= 0) {
      p.y = 0;
      p.vy = 0;
      p.grounded = true;
      p.spring = 85;
      g.events.push("land");
      burst(g, p.x, terrain(p.x) - 7, 10, "#a59bb5", 95);
    }
  }
  p.spring += (-p.suspension * 90 - p.spring * 10) * dt;
  p.suspension += p.spring * dt;
  g.fireIn -= dt;
  if (input.fire && g.fireIn <= 0) {
    g.fireIn = 0.18;
    const y = terrain(p.x) - 26 - p.y;
    g.shots.push(
      { x: p.x + 84, y, vx: 880 + p.speed, vy: 0, life: 0.72 },
      {
        x: p.x + 4,
        y: terrain(p.x) - 104 - p.y,
        vx: p.speed,
        vy: -840,
        life: 0.85,
      },
    );
    g.events.push("shot");
  }
  for (const o of g.obstacles) {
    if (o.dead) continue;
    if (o.kind === "tank" && Math.abs(o.x - p.x) < 820) {
      o.nextShot -= dt;
      if (o.nextShot <= 0) {
        o.nextShot = 2.3;
        g.bombs.push({
          x: o.x - 35,
          y: terrain(o.x) - 30,
          vx: -240,
          vy: 0,
          ground: true,
          crater: false,
        });
      }
    }
    if (o.x + o.width / 2 < p.x - 65 && !o.passed) {
      o.passed = true;
      award(g, o.kind === "pit" ? (o.width > 130 ? 100 : 50) : 50);
    }
    if (o.kind === "pit") {
      if (
        p.y < 14 &&
        p.x + 24 > o.x - o.width / 2 + 10 &&
        p.x - 24 < o.x + o.width / 2 - 10
      )
        crash(g, "LOST IN A CRATER");
    } else if (Math.abs(p.x - o.x) < o.width / 2 + 38 && p.y < o.height - 5)
      crash(g, o.kind === "mine" ? "LAND MINE" : "GROUND COLLISION");
  }
  if (g.state !== "playing") return;
  g.nextUfo -= dt;
  g.airFireIn = Math.max(0, (g.airFireIn ?? 0) - dt);
  const hadUfos = g.ufos.some((u) => u.alive);
  if (g.nextUfo <= 0 && !hadUfos) {
    spawnUfos(g);
    g.nextUfo = 10;
  }
  for (const u of g.ufos) {
    if (!u.alive) continue;
    // World-space flight: accelerating lets the buggy pass under the formation.
    u.offset += dt * ((u.cruise ?? 100) - p.speed);
    u.y = u.baseY + Math.sin(g.time * 1.5 + u.phase) * 25;
    u.fireIn -= dt;
    const champion = g.difficulty === "champion";
    const canAttack =
      u.offset > 140 && u.offset < 550 && (u.shots ?? 0) < (champion ? 2 : 1);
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
    )
      crash(g, "COLLISION WITH UFO");
  }
  for (const s of g.shots) {
    const sx = s.x,
      sy = s.y;
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    if (s.life <= 0) continue;
    for (const o of g.obstacles) {
      if (o.dead || o.kind === "pit" || o.kind === "mine") continue;
      if (
        segmentCircle(
          sx,
          sy,
          s.x,
          s.y,
          o.x,
          terrain(o.x) - o.height * 0.5,
          o.width * 0.52,
        )
      ) {
        s.life = 0;
        o.hp--;
        burst(g, s.x, s.y, 6, "#ffdb8c", 110);
        if (o.hp <= 0) {
          o.dead = true;
          award(g, o.kind === "tank" ? 200 : 100);
          burst(g, o.x, terrain(o.x) - 22, 20, "#dfb89b", 190);
          g.events.push("rock");
        }
        break;
      }
    }
    if (s.life <= 0) continue;
    for (const u of g.ufos) {
      if (!u.alive) continue;
      if (segmentCircle(sx, sy, s.x, s.y, p.x + u.offset, u.y, 34)) {
        s.life = 0;
        u.alive = false;
        award(g, u.kind === "crater" ? 200 : 100);
        burst(g, p.x + u.offset, u.y, 30, "#a6ffce", 230);
        g.events.push("ufo");
        const peers = g.ufos.filter((v) => v.formation === u.formation);
        if (
          peers.every((v) => !v.alive) &&
          !peers.some((v) => v.formationMissed)
        ) {
          award(g, 500);
          g.notice = "FORMATION CLEARED · +500";
          g.noticeTime = 2;
        }
        break;
      }
    }
    if (s.life <= 0) continue;
    for (const b of g.bombs)
      if (!b.dead && segmentCircle(sx, sy, s.x, s.y, b.x, b.y, 15)) {
        s.life = 0;
        b.dead = true;
        award(g, 25);
        burst(g, b.x, b.y, 12, "#ffd599", 140);
        g.events.push("rock");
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
    if (segmentCircle(bx, by, b.x, b.y, p.x, terrain(p.x) - 32 - p.y, 35)) {
      b.dead = true;
      crash(g, "ENEMY FIRE");
    }
    if (b.y >= terrain(b.x) - 5) {
      b.dead = true;
      burst(g, b.x, terrain(b.x) - 5, 22, "#e6a47f", 165);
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
