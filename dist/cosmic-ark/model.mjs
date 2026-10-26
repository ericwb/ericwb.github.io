export const W = 1200,
  H = 760,
  GROUND = 650;
export const ARK_HALF_WIDTH = 150,
  ARK_HALF_HEIGHT = 27;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Species are procedural: each planet changes anatomy, proportions and markings.
export function speciesForPlanet(level) {
  const kinds = [
    "hopper",
    "shellback",
    "tripod",
    "tentacle",
    "beetle",
    "longneck",
    "spikeback",
    "glider",
  ];
  const hue = (150 + (level - 1) * 137.508) % 360;
  return {
    kind: kinds[(level - 1) % kinds.length],
    color: `hsl(${hue} 58% 72%)`,
    accent: `hsl(${(hue + 38) % 360} 65% 44%)`,
    width: 14 + ((level * 3) % 7),
    height: 10 + ((level * 5) % 7),
    eyes: 1 + (level % 3),
    markings: 2 + ((level * 3) % 5),
  };
}
export function rescueRules(g) {
  const base = {
    easy: {
      width: 26,
      reach: 225,
      lock: 0.25,
      hoist: 1.4,
      speed: 60,
      laserSpeed: 480,
      fireInterval: 2.8,
    },
    normal: {
      width: 18,
      reach: 190,
      lock: 0.42,
      hoist: 2.25,
      speed: 85,
      laserSpeed: 620,
      fireInterval: 2.05,
    },
    hard: {
      width: 14,
      reach: 175,
      lock: 0.55,
      hoist: 2.75,
      speed: 105,
      laserSpeed: 780,
      fireInterval: 1.55,
    },
  }[g.difficulty] || {
    width: 18,
    reach: 190,
    lock: 0.42,
    hoist: 2.25,
    speed: 85,
    laserSpeed: 620,
    fireInterval: 2.05,
  };
  return { ...base, speed: Math.min(122, base.speed + (g.level - 1) * 3) };
}
export function createGame(difficulty = "normal", seed = 42) {
  let n = seed;
  const random = () =>
    (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
  return {
    random,
    difficulty,
    time: 0,
    phase: "defense",
    phaseTime: 0,
    level: 1,
    score: 0,
    fuel: 40,
    rescued: 0,
    rockId: 0,
    meteors: [],
    shots: [],
    lasers: [],
    particles: [],
    events: [],
    creatures: [],
    shuttle: { x: 600, y: 185, docked: true, cargo: [], inv: 0 },
    spawn: 1,
    fireReady: true,
    warning: false,
    flash: 0,
    transition: 0,
  };
}
function emit(g, type) {
  g.events.push(type);
}
function burst(g, x, y, color, count = 22) {
  for (let i = 0; i < count; i++) {
    let a = g.random() * Math.PI * 2,
      s = 40 + g.random() * 190;
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.5 + g.random() * 0.6,
      color,
    });
  }
}
export function planet(g) {
  if (!g.creatures.length)
    g.creatures = [0, 1].map((id) => ({
      id,
      x: 330 + id * 540,
      y: GROUND - 17,
      vx: (id ? -1 : 1) * rescueRules(g).speed,
      vy: 0,
      lock: 0,
      decision: 0.5 + g.random(),
      escape: id ? 1 : -1,
      state: "ground",
    }));
  g.phase = "rescue";
  g.phaseTime = 0;
  g.warning = false;
  g.transition = 0;
  g.alarmClock = 0;
  const windows = { easy: [18, 8], normal: [12, 10], hard: [11, 9] }[
    g.difficulty
  ] || [12, 10];
  g.rescueWindow =
    windows[0] + g.random() * windows[1] - Math.min(3, (g.level - 1) * 0.16);
  g.meteors = [];
  g.lasers = [];
  g.shuttle.docked = true;
  g.shuttle.x = 600;
  g.shuttle.y = 185;
  emit(g, "arrival");
}
function damage(g) {
  g.fuel -= 10;
  g.flash = 0.5;
  emit(g, "hit");
  burst(g, 600, g.phase === "defense" ? 360 : 140, "#ff9c5d");
}
function beginDefense(g, spawn = 0.8) {
  g.phase = "defense";
  g.phaseTime = 0;
  g.meteors = [];
  g.spawn = spawn;
  g.shuttle.beam = false;
  for (const c of g.creatures)
    if (!["saved", "cargo"].includes(c.state)) {
      c.state = "ground";
      c.y = GROUND - 17;
      c.vy = 0;
      c.lock = 0;
      c.liftProgress = 0;
    }
}
function dock(g) {
  const s = g.shuttle;
  s.docked = true;
  s.x = 600;
  s.y = 185;
  for (const id of s.cargo) {
    g.creatures.find((c) => c.id === id).state = "saved";
    g.rescued++;
  }
  s.cargo = [];
  if (g.creatures.every((c) => c.state === "saved")) {
    g.score += 1000;
    if (!g.warning) {
      g.fuel = 40;
      g.phase = "warp";
      g.phaseTime = 0;
      emit(g, "complete");
    } else {
      g.pendingDeparture = true;
      beginDefense(g);
      emit(g, "defend");
    }
  } else if (g.warning) {
    beginDefense(g);
  }
}
export function step(g, input, dt) {
  g.events = [];
  if (g.phase === "over") {
    g.time += dt;
    g.phaseTime += dt;
    g.flash = Math.max(0, g.flash - dt);
    for (const p of g.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    g.particles = g.particles.filter((p) => p.life > 0);
    return;
  }
  g.time += dt;
  g.phaseTime += dt;
  g.flash = Math.max(0, g.flash - dt);
  g.shuttle.inv = Math.max(0, g.shuttle.inv - dt);
  for (const p of g.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  const pace = { easy: 0.78, normal: 1, hard: 1.3 }[g.difficulty] || 1;
  if (g.phase === "warp") {
    if (g.phaseTime > 3) {
      g.level++;
      g.creatures = [];
      g.phase = "defense";
      g.phaseTime = 0;
      g.spawn = 1;
      g.meteors = [];
      g.shots = [];
    }
    return;
  }
  if (g.phase === "defense") {
    let dir = input.x
      ? { x: Math.sign(input.x), y: 0 }
      : input.y
        ? { x: 0, y: Math.sign(input.y) }
        : null;
    if (!dir) g.fireReady = true;
    if (dir && g.fireReady) {
      g.fireReady = false;
      g.fuel--;
      g.shots.push({
        x: 600 + dir.x * (ARK_HALF_WIDTH * 1.2 + 12),
        y: 360 + dir.y * (ARK_HALF_HEIGHT * 1.2 + 12),
        vx: dir.x * 1100,
        vy: dir.y * 1100,
        life: 0.65,
      });
      emit(g, "shot");
    }
    g.spawn -= dt;
    if (g.spawn <= 0 && g.phaseTime < 12) {
      const side = Math.floor(g.random() * 4),
        v = (165 + g.level * 15) * pace,
        special = g.random() < 0.18;
      let x = side === 0 ? -40 : side === 1 ? 1240 : 600,
        y = side === 2 ? -40 : side === 3 ? 800 : 360;
      g.meteors.push({
        x,
        y,
        vx: side === 0 ? v : side === 1 ? -v : 0,
        vy: side === 2 ? v : side === 3 ? -v : 0,
        special,
        age: 0,
        side,
        seed: g.rockId++,
      });
      g.spawn = Math.max(0.65, 1.7 - g.level * 0.06) / pace;
    }
    for (const s of g.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
    }
    for (const m of g.meteors) {
      m.age += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      let mx = m.x + (m.vy && m.special ? Math.sin(m.age * 9) * 16 : 0),
        my = m.y + (m.vx && m.special ? Math.sin(m.age * 9) * 16 : 0);
      m.drawX = mx;
      m.drawY = my;
      for (const s of g.shots)
        if (s.life > 0 && Math.hypot(s.x - mx, s.y - my) < 31) {
          m.dead = true;
          s.life = 0;
          g.score += m.special ? 30 : 10;
          g.fuel = Math.min(40, g.fuel + 1);
          burst(g, mx, my, m.special ? "#e8a4ff" : "#ffbf72");
          emit(g, "break");
          break;
        }
      if (
        !m.dead &&
        Math.abs(mx - 600) < ARK_HALF_WIDTH * 1.2 + 16 &&
        Math.abs(my - 360) < ARK_HALF_HEIGHT * 1.2 + 16
      ) {
        m.dead = true;
        damage(g);
      }
    }
    g.shots = g.shots.filter((s) => s.life > 0);
    g.meteors = g.meteors.filter((m) => !m.dead);
    if (g.phaseTime > 12 && !g.meteors.length) {
      if (g.pendingDeparture) {
        g.pendingDeparture = false;
        g.phase = "warp";
        g.phaseTime = 0;
        emit(g, "complete");
      } else planet(g);
    }
  } else if (g.phase === "rescue") {
    const s = g.shuttle;
    if (g.phaseTime > (g.rescueWindow ?? 22) && !g.warning) {
      g.warning = true;
      g.alarmClock = 0;
      g.transition = 0.5;
      emit(g, "alarm");
    }
    if (g.warning) {
      g.alarmClock = (g.alarmClock || 0) + dt;
      if (g.alarmClock > 1.5) {
        g.alarmClock = 0;
        emit(g, "alarm");
      }
      g.transition += dt;
      if (g.transition > 2) {
        g.transition = 0;
        const side = g.random() < 0.5 ? -1 : 1;
        g.meteors.push({
          x: side < 0 ? -40 : 1240,
          y: 140,
          vx: -side * 330,
          seed: g.rockId++,
        });
      }
      for (const m of g.meteors) {
        m.x += m.vx * dt;
        if (Math.abs(m.x - 600) < ARK_HALF_WIDTH * 0.9 + 16) {
          m.dead = true;
          damage(g);
        }
      }
      g.meteors = g.meteors.filter((m) => !m.dead);
    }
    if (s.docked) {
      if (g.warning) {
        beginDefense(g, 1);
      } else if (input.y > 0) {
        s.docked = false;
        s.y = 222;
        emit(g, "launch");
      }
    } else {
      let len = Math.hypot(input.x || 0, input.y || 0) || 1;
      s.x = clamp(s.x + ((input.x || 0) / len) * 270 * dt, 85, 1115);
      s.y = clamp(s.y + ((input.y || 0) / len) * 270 * dt, 180, GROUND - 78);
      if (s.y <= 190 && Math.abs(s.x - 600) < 105 && input.y < 0) dock(g);
    }
    s.beam = !!input.beam && !s.docked && g.phase === "rescue";
    const rules = rescueRules(g);
    for (const c of g.creatures) {
      if (c.state === "saved" || c.state === "cargo") continue;
      c.lock ??= 0;
      c.vy ??= 0;
      c.decision ??= 0.6;
      c.escape ??= c.id ? 1 : -1;
      const held =
        s.beam &&
        Math.abs(c.x - s.x) < rules.width &&
        c.y > s.y + 8 &&
        c.y - s.y < rules.reach;
      c.lock = held ? c.lock + dt : 0;
      if (held && (c.state === "lifting" || c.lock >= rules.lock)) {
        if (c.state !== "lifting") {
          c.liftOrigin = c.y;
          c.liftProgress = 0;
        }
        c.state = "lifting";
        c.vy = 0;
        c.liftProgress = Math.min(1, (c.liftProgress || 0) + dt / rules.hoist);
        c.y = c.liftOrigin + (s.y + 22 - c.liftOrigin) * c.liftProgress;
        c.x +=
          (s.x - c.x) * dt * 2.3 + Math.sin(g.time * 11 + c.id * 2) * 7 * dt;
        if (c.liftProgress >= 1) {
          c.state = "cargo";
          s.cargo.push(c.id);
          g.fuel = Math.min(40, g.fuel + 10);
          emit(g, "capture");
          burst(g, s.x, s.y, "#a5ffe2", 12);
        }
      } else {
        if (c.state === "lifting") {
          c.state = "falling";
          c.liftProgress = 0;
          c.vy = 30;
        }
        c.decision -= dt;
        const near = !s.docked && Math.abs(c.x - s.x) < 140 && c.y - s.y < 270;
        if (c.decision <= 0) {
          c.decision = 0.45 + g.random() * 1.2;
          const direction = near
            ? Math.sign(c.x - s.x) || c.escape
            : g.random() < 0.5
              ? -1
              : 1;
          c.vx = direction * rules.speed * (0.75 + g.random() * 0.55);
          if (near && c.y >= GROUND - 18 && g.random() < 0.55)
            c.vy = -65 - g.random() * 45;
        }
        if (near && !held && c.y >= GROUND - 19)
          c.vx = (Math.sign(c.x - s.x) || c.escape) * rules.speed * 1.18;
        c.x += c.vx * dt;
        if (c.x < 155 || c.x > 1045) {
          c.x = clamp(c.x, 155, 1045);
          c.vx *= -1;
          c.escape = Math.sign(c.vx);
          c.decision = 0.4;
        }
        c.vy += 230 * dt;
        c.y += c.vy * dt;
        if (c.y >= GROUND - 17) {
          c.y = GROUND - 17;
          c.vy = 0;
          c.state = "ground";
        }
      }
    }
    g.turretY = 410 + Math.sin(g.time * 1.05) * 155;
    g.turretYRight = 410 + Math.sin(g.time * 1.23 + 1.8) * 155;
    g.laserClock = (g.laserClock || 0) + dt;
    if (
      g.laserClock > Math.max(0.95, rules.fireInterval - (g.level - 1) * 0.045)
    ) {
      g.laserClock = 0;
      g.lasers.push(
        { x: 65, y: g.turretY, vx: rules.laserSpeed },
        { x: 1135, y: g.turretYRight, vx: -rules.laserSpeed },
      );
      emit(g, "laser");
    }
    for (const l of g.lasers) {
      l.x += l.vx * dt;
      if (
        !s.docked &&
        s.inv <= 0 &&
        Math.abs(l.x - s.x) < 32 &&
        Math.abs(l.y - s.y) < 19
      ) {
        damage(g);
        const id = s.cargo.pop();
        if (id !== undefined) {
          let c = g.creatures.find((c) => c.id === id);
          c.state = "ground";
          c.lock = 0;
          c.liftProgress = 0;
          c.vy = 0;
          c.y = GROUND - 17;
          c.x = 300 + g.random() * 600;
        }
        s.docked = true;
        s.x = 600;
        s.y = 185;
        s.inv = 1.5;
        burst(g, l.x, l.y, "#ff957c");
      }
    }
    g.lasers = g.lasers.filter((l) => l.x > -50 && l.x < 1250);
  }
  if (g.fuel <= 0) {
    g.fuel = 0;
    g.endPhase = g.phase;
    g.phase = "over";
    g.phaseTime = 0;
    emit(g, "over");
    burst(g, 600, 360, "#ffb070", 80);
  }
}
