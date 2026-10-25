export const W = 1200,
  H = 760,
  GROUND = 650;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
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
      vx: (id ? -1 : 1) * 42,
      state: "ground",
    }));
  g.phase = "rescue";
  g.phaseTime = 0;
  g.warning = false;
  g.transition = 0;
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
    if (!g.warning) g.fuel = 40;
    g.phase = "warp";
    g.phaseTime = 0;
    emit(g, "complete");
  } else if (g.warning) {
    g.phase = "defense";
    g.phaseTime = 0;
    g.meteors = [];
    g.spawn = 0.8;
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
        x: 600,
        y: 360,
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
      if (!m.dead && Math.abs(mx - 600) < 82 && Math.abs(my - 360) < 47) {
        m.dead = true;
        damage(g);
      }
    }
    g.shots = g.shots.filter((s) => s.life > 0);
    g.meteors = g.meteors.filter((m) => !m.dead);
    if (g.phaseTime > 12 && !g.meteors.length) planet(g);
  } else if (g.phase === "rescue") {
    const s = g.shuttle;
    if (g.phaseTime > 22 && !g.warning) {
      g.warning = true;
      emit(g, "alarm");
    }
    if (g.warning) {
      g.transition += dt;
      if (g.transition > 2) {
        g.transition = 0;
        const side = g.random() < 0.5 ? -1 : 1;
        g.meteors.push({ x: side < 0 ? -40 : 1240, y: 140, vx: -side * 330 });
      }
      for (const m of g.meteors) {
        m.x += m.vx * dt;
        if (Math.abs(m.x - 600) < 90) {
          m.dead = true;
          damage(g);
        }
      }
      g.meteors = g.meteors.filter((m) => !m.dead);
    }
    if (s.docked) {
      if (g.warning) {
        g.phase = "defense";
        g.phaseTime = 0;
        g.meteors = [];
        g.spawn = 1;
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
    for (const c of g.creatures) {
      if (c.state === "saved" || c.state === "cargo") continue;
      const held =
        s.beam && Math.abs(c.x - s.x) < 35 && c.y > s.y && c.y - s.y < 280;
      if (held) {
        c.state = "lifting";
        c.y -= 135 * dt;
        c.x += (s.x - c.x) * dt * 5;
        if (c.y < s.y + 25) {
          c.state = "cargo";
          s.cargo.push(c.id);
          g.fuel = Math.min(40, g.fuel + 10);
          emit(g, "capture");
          burst(g, s.x, s.y, "#a5ffe2", 12);
        }
      } else {
        c.state = "ground";
        c.y = Math.min(GROUND - 17, c.y + 170 * dt);
        c.x += c.vx * dt;
        if (c.x < 155 || c.x > 1045) c.vx *= -1;
      }
    }
    g.turretY = 390 + Math.sin(g.time * 0.75) * 115;
    g.laserClock = (g.laserClock || 0) + dt;
    if (g.laserClock > Math.max(1.3, 3.5 - g.level * 0.15) / pace) {
      g.laserClock = 0;
      g.lasers.push(
        { x: 65, y: g.turretY, vx: 340 * pace },
        { x: 1135, y: 780 - g.turretY, vx: -340 * pace },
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
