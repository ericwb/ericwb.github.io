export const W = 1200,
  H = 760,
  GROUND = 650;
export const ARK_HALF_WIDTH = 150,
  ARK_HALF_HEIGHT = 27,
  ARK_SCALE = 1.2;
export const DEFENSE_CENTER_Y = (H + 84) / 2;
export const PLANET_ARK_Y = H / 2,
  SHUTTLE_DOCK_Y = PLANET_ARK_Y + 45;
export const SURFACE_LASER_MIN_Y =
    PLANET_ARK_Y + ARK_HALF_HEIGHT * ARK_SCALE + 15,
  SURFACE_LASER_MAX_Y = GROUND - 65;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const WORLD_TYPES = [
  {
    name: "Amber Dunes",
    terrain: "dunes",
    feature: "rocks",
    skyTop: "#0c1023",
    skyBottom: "#5a3444",
    far: "#6c536b",
    mid: "#a06569",
    near: "#684953",
    ground: "#3b303a",
    edge: "#e1a77f",
    moonCount: 2,
  },
  {
    name: "Verdant Ocean",
    terrain: "hills",
    feature: "ferns",
    skyTop: "#041d29",
    skyBottom: "#25625b",
    far: "#346f71",
    mid: "#4b8d79",
    near: "#275e58",
    ground: "#163f3d",
    edge: "#97d3a0",
    moonCount: 0,
  },
  {
    name: "Glacial Reach",
    terrain: "spires",
    feature: "crystals",
    skyTop: "#07162d",
    skyBottom: "#375f83",
    far: "#365c8b",
    mid: "#739dc0",
    near: "#436d95",
    ground: "#254968",
    edge: "#b5f1e9",
    moonCount: 1,
  },
  {
    name: "Amethyst Peaks",
    terrain: "peaks",
    feature: "crystals",
    skyTop: "#190f31",
    skyBottom: "#604264",
    far: "#604784",
    mid: "#9c739e",
    near: "#52466e",
    ground: "#302c4a",
    edge: "#d4b2e5",
    moonCount: 3,
  },
  {
    name: "Obsidian Rifts",
    terrain: "volcanic",
    feature: "lava",
    skyTop: "#160e1c",
    skyBottom: "#5f2d32",
    far: "#40374b",
    mid: "#65505b",
    near: "#352e41",
    ground: "#232331",
    edge: "#ef9d68",
    moonCount: 1,
  },
  {
    name: "Emerald Canopy",
    terrain: "mesas",
    feature: "forest",
    skyTop: "#061f21",
    skyBottom: "#316753",
    far: "#245a50",
    mid: "#397459",
    near: "#204c3d",
    ground: "#15392e",
    edge: "#98c883",
    moonCount: 0,
  },
  {
    name: "Luminous Sea",
    terrain: "hills",
    feature: "fungi",
    skyTop: "#04151f",
    skyBottom: "#234a5d",
    far: "#28516b",
    mid: "#39757d",
    near: "#244959",
    ground: "#14323f",
    edge: "#83deca",
    moonCount: 2,
  },
  {
    name: "Golden Ridges",
    terrain: "ridges",
    feature: "arches",
    skyTop: "#161b27",
    skyBottom: "#70705c",
    far: "#6c6e77",
    mid: "#9b987b",
    near: "#5c6b66",
    ground: "#344c49",
    edge: "#e0cf91",
    moonCount: 1,
  },
];
function worldNoise(n) {
  let v = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b);
  v = Math.imul(v ^ (v >>> 13), 0xc2b2ae35);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
export function planetForLevel(level) {
  const world = WORLD_TYPES[(level - 1) % WORLD_TYPES.length],
    cycle = Math.floor((level - 1) / WORLD_TYPES.length),
    count = (world.moonCount + cycle) % 4;
  const colors = ["#d6cbbc", "#91b9dc", "#e4ac8b", "#b6a6d1", "#bad5b8"];
  const moons = Array.from({ length: count }, (_, i) => {
    const seed = level * 37 + i * 53,
      slot = (level + i) % 3;
    return {
      x: [190, 1005, 800][slot] + (worldNoise(seed) - 0.5) * 65,
      y: 155 + i * 12 + (worldNoise(seed + 1) - 0.5) * 24,
      radius: 32 + worldNoise(seed + 2) * 31,
      color: colors[(level + i) % colors.length],
      phase: 0.12 + worldNoise(seed + 3) * 0.88,
      direction: worldNoise(seed + 4) > 0.5 ? 1 : -1,
      ringed: (level + i * 3) % 7 === 3,
      seed,
    };
  });
  return {
    ...world,
    environment: [
      "desert",
      "ocean",
      "ice",
      "crystal",
      "lava",
      "forest",
      "ocean",
      "ridges",
    ][(level - 1) % 8],
    water:
      (level - 1) % 8 === 1
        ? { left: 0, right: W, surface: 640, bottom: H }
        : (level - 1) % 8 === 6
          ? { left: 0, right: W, surface: 635, bottom: H }
          : null,
    moons,
    seed: level * 197,
    atmosphere: 0.04 + worldNoise(level) * 0.09,
  };
}
// Anatomy varies independently: one, two or many eyes, arms and legs.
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
  const index = (level - 1) % 8,
    cycle = Math.floor((level - 1) / 8),
    hue = (150 + (level - 1) * 137.508) % 360;
  const legs = [2, 4, 3, 8, 6, 1, 5, 0][(index + cycle * 3) % 8],
    arms = [2, 1, 4, 6, 0, 3, 2, 8][(index + cycle * 5) % 8],
    eyes = [2, 3, 1, 5, 4, 2, 6, 1][(index + cycle * 7) % 8];
  return {
    habitat: planetForLevel(level).environment,
    kind: kinds[index],
    color:
      [
        "#d8ba83",
        "#78d4c5",
        "#d6f0f4",
        null,
        "#494443",
        "#8ac475",
        "#99c8ee",
        null,
      ][index] ?? `hsl(${hue} 58% 72%)`,
    accent:
      [
        "#917041",
        "#277a8a",
        "#7ab7cf",
        null,
        "#ff893b",
        "#427c42",
        "#7062b8",
        null,
      ][index] ?? `hsl(${(hue + 38) % 360} 65% 44%)`,
    width: 14 + ((level * 3) % 7) + (eyes > 3 ? 3 : 0),
    height: 10 + ((level * 5) % 7) + (eyes > 3 ? 2 : 0),
    eyes,
    arms,
    legs,
    eyeStalks: (index + cycle) % 3 === 2,
    markings: 2 + ((level * 3) % 5),
  };
}
export function rescueRules(g) {
  const rules = {
    easy: {
      width: 35,
      reach: 280,
      lock: 0.06,
      hoist: 0.8,
      speed: 52,
      fireInterval: 2.8,
      flashTime: 0.7,
    },
    normal: {
      width: 30,
      reach: 260,
      lock: 0.1,
      hoist: 1.05,
      speed: 62,
      fireInterval: 2.15,
      flashTime: 0.55,
    },
    hard: {
      width: 25,
      reach: 240,
      lock: 0.14,
      hoist: 1.25,
      speed: 76,
      fireInterval: 1.7,
      flashTime: 0.42,
    },
  };
  const base = rules[g.difficulty] || rules.normal;
  return { ...base, speed: Math.min(105, base.speed + (g.level - 1) * 2) };
}
export function arkPose(g) {
  return ["rescue", "planetDefense"].includes(
    g.phase === "over" ? g.endPhase : g.phase,
  )
    ? { x: 600, y: PLANET_ARK_Y, scale: ARK_SCALE }
    : { x: 600, y: DEFENSE_CENTER_Y, scale: ARK_SCALE };
}
function armRescueTimer(g) {
  const windows = { easy: [18, 8], normal: [12, 10], hard: [11, 9] }[
    g.difficulty
  ] || [12, 10];
  g.rescueWindow =
    windows[0] + g.random() * windows[1] - Math.min(3, (g.level - 1) * 0.16);
}
function spawnPlanetMeteor(g) {
  const side = g.random() < 0.5 ? 0 : 1,
    speed =
      ({ easy: 125, normal: 155, hard: 190 }[g.difficulty] || 155) +
      Math.min(25, (g.level - 1) * 2);
  g.meteors.push({
    x: side === 0 ? -28 : 1228,
    y: PLANET_ARK_Y,
    vx: side === 0 ? speed : -speed,
    vy: 0,
    age: 0,
    side,
    seed: g.rockId++,
  });
}
function finishPlanetAlert(g) {
  if (g.fuel <= 0) return;
  g.warning = false;
  g.alarmClock = 0;
  g.meteors = [];
  g.shots = [];
  g.phaseTime = 0;
  g.laserCharging = false;
  g.laserClock = 0;
  if (g.pendingDeparture) {
    g.pendingDeparture = false;
    g.phase = "warp";
    emit(g, "complete");
  } else {
    g.phase = "rescue";
    armRescueTimer(g);
    emit(g, "allClear");
  }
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
    arkDestroyed: false,
    meteors: [],
    shots: [],
    lasers: [],
    particles: [],
    events: [],
    creatures: [],
    shuttle: { x: 600, y: SHUTTLE_DOCK_Y, docked: true, cargo: [], inv: 0 },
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
      aquatic: !!planetForLevel(g.level).water,
      y: planetForLevel(g.level).water
        ? planetForLevel(g.level).water.surface + 48 + id * 12
        : GROUND - 17,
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
  armRescueTimer(g);
  g.rescueInterrupted = false;
  g.meteors = [];
  g.shots = [];
  g.lasers = [];
  g.laserClock = 0;
  g.turretMotion = 0;
  g.laserCharging = false;
  g.turretY = SURFACE_LASER_MIN_Y;
  g.turretYRight = SURFACE_LASER_MIN_Y;
  g.shuttle.docked = true;
  g.shuttle.x = 600;
  g.shuttle.y = SHUTTLE_DOCK_Y;
  emit(g, "arrival");
}
function damage(g) {
  g.fuel -= 10;
  g.flash = 0.5;
  emit(g, "hit");
  const pose = arkPose(g);
  burst(g, pose.x, pose.y, "#ff9c5d");
}
function destroyArk(g) {
  const pose = arkPose(g);
  g.arkDestroyed = true;
  g.lasers = [];
  g.laserCharging = false;
  g.fuel = 0;
  g.endPhase = g.phase;
  g.phase = "over";
  g.phaseTime = 0;
  g.warning = false;
  g.shuttle.beam = false;
  g.shots = [];
  g.meteors = [];
  g.flash = 0.8;
  emit(g, "arkHit");
  emit(g, "over");
  burst(g, pose.x, pose.y, "#ffd19b", 100);
  for (let i = 0; i < 22; i++)
    g.particles.push({
      x: pose.x + (g.random() - 0.5) * ARK_HALF_WIDTH * pose.scale * 1.6,
      y: pose.y + (g.random() - 0.5) * 30 * pose.scale,
      vx: (g.random() - 0.5) * 290,
      vy: (g.random() - 0.5) * 210,
      life: 1.2 + g.random() * 0.7,
      color: i % 4 ? "#ec7782" : "#fff0d7",
      shard: true,
      width: 4 + g.random() * 13,
      height: 2 + g.random() * 3,
      spin: (g.random() - 0.5) * 10,
    });
}
function beginPlanetDefense(g) {
  g.phase = "planetDefense";
  g.phaseTime = 0;
  g.shuttle.beam = false;
  if (!g.meteors.length) spawnPlanetMeteor(g);
}
function dock(g) {
  const s = g.shuttle;
  s.docked = true;
  s.x = 600;
  s.y = SHUTTLE_DOCK_Y;
  for (const id of s.cargo) {
    g.creatures.find((c) => c.id === id).state = "saved";
    g.rescued++;
  }
  s.cargo = [];
  if (g.creatures.every((c) => c.state === "saved")) {
    g.score += 1000;
    if (!g.warning) {
      if (!g.rescueInterrupted) g.fuel = 40;
      g.phase = "warp";
      g.phaseTime = 0;
      emit(g, "complete");
    } else {
      g.pendingDeparture = true;
      beginPlanetDefense(g);
      emit(g, "defend");
    }
  } else if (g.warning) {
    beginPlanetDefense(g);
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
  if (g.phase === "defense" || g.phase === "planetDefense") {
    const onPlanet = g.phase === "planetDefense",
      pose = arkPose(g);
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
        x: pose.x + dir.x * (ARK_HALF_WIDTH * pose.scale + 12),
        y: pose.y + dir.y * (ARK_HALF_HEIGHT * pose.scale + 12),
        vx: dir.x * 1100,
        vy: dir.y * 1100,
        life: 0.65,
      });
      emit(g, "shot");
    }
    g.spawn -= dt;
    if (!onPlanet && g.spawn <= 0 && g.phaseTime < 12) {
      const side = Math.floor(g.random() * 4),
        v = (165 + g.level * 15) * pace,
        special = g.random() < 0.18;
      let x = side === 0 ? -40 : side === 1 ? 1240 : 600,
        y = side === 2 ? -40 : side === 3 ? 800 : DEFENSE_CENTER_Y;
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
      m.age = (m.age || 0) + dt;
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
        Math.abs(mx - pose.x) < ARK_HALF_WIDTH * pose.scale + 20 &&
        Math.abs(my - pose.y) < ARK_HALF_HEIGHT * pose.scale + 20
      ) {
        destroyArk(g);
        return;
      }
    }
    g.shots = g.shots.filter((s) => s.life > 0);
    g.meteors = g.meteors.filter((m) => !m.dead);
    if (onPlanet) {
      stepCreatures(g, dt);
      stepSurfaceDefense(g, dt);
      if (!g.meteors.length) finishPlanetAlert(g);
    } else if (g.phaseTime > 12 && !g.meteors.length) planet(g);
  } else if (g.phase === "rescue") {
    const s = g.shuttle;
    if (g.phaseTime > (g.rescueWindow ?? 22) && !g.warning) {
      g.warning = true;
      g.alarmClock = 0;
      g.rescueInterrupted = true;
      spawnPlanetMeteor(g);
      emit(g, "alarm");
    }
    if (g.warning) {
      g.alarmClock = (g.alarmClock || 0) + dt;
      if (g.alarmClock > 1.5) {
        g.alarmClock = 0;
        emit(g, "alarm");
      }
      for (const m of g.meteors) {
        m.age = (m.age || 0) + dt;
        m.x += m.vx * dt;
        if (Math.abs(m.x - 600) < ARK_HALF_WIDTH * ARK_SCALE + 16) {
          destroyArk(g);
          return;
        }
      }
      g.meteors = g.meteors.filter((m) => !m.dead);
      if (!g.meteors.length) finishPlanetAlert(g);
    }
    if (s.docked) {
      if (g.warning) {
        beginPlanetDefense(g);
      } else if (input.y > 0 && !input.beam) {
        s.docked = false;
        s.y = SHUTTLE_DOCK_Y + 37;
        emit(g, "launch");
      }
    } else if (!input.beam) {
      let len = Math.hypot(input.x || 0, input.y || 0) || 1;
      s.x = clamp(s.x + ((input.x || 0) / len) * 270 * dt, 85, 1115);
      s.y = clamp(
        s.y + ((input.y || 0) / len) * 270 * dt,
        SHUTTLE_DOCK_Y - 5,
        GROUND - 78,
      );
      if (s.y <= SHUTTLE_DOCK_Y + 5 && Math.abs(s.x - 600) < 105 && input.y < 0)
        dock(g);
    }
    s.beam = !!input.beam && !s.docked && g.phase === "rescue";
    stepCreatures(g, dt);
    if (g.phase === "rescue") stepSurfaceDefense(g, dt);
  }
  if (g.fuel <= 0) {
    g.fuel = 0;
    g.endPhase = g.phase;
    g.phase = "over";
    g.phaseTime = 0;
    emit(g, "over");
    const pose = arkPose(g);
    burst(g, pose.x, pose.y, "#ffb070", 80);
  }
}

function stepCreatures(g, dt) {
  const rules = rescueRules(g),
    s = g.shuttle;
  for (const c of g.creatures) {
    if (c.state === "saved" || c.state === "cargo") continue;
    c.lock ??= 0;
    c.vy ??= 0;
    c.decision ??= 0.6;
    c.escape ??= c.id ? 1 : -1;
    const held =
      s.beam &&
      (c.state === "lifting" ||
        (Math.abs(c.x - s.x) < rules.width &&
          c.y > s.y + 8 &&
          c.y - s.y < rules.reach));
    c.lock = held ? c.lock + dt : 0;
    if (held && (c.state === "lifting" || c.lock >= rules.lock)) {
      if (c.state !== "lifting") {
        c.liftGap = c.y - s.y;
        c.beamOffset = c.x - s.x;
        c.liftProgress = 0;
      }
      c.state = "lifting";
      c.vy = 0;
      c.liftProgress = Math.min(1, (c.liftProgress || 0) + dt / rules.hoist);
      c.y = Math.min(
        c.aquatic ? H : GROUND - 17,
        s.y + c.liftGap * (1 - c.liftProgress) + 22 * c.liftProgress,
      );
      c.x = s.x + c.beamOffset * (1 - c.liftProgress);
      if (c.liftProgress >= 1) {
        c.state = "cargo";
        s.cargo.push(c.id);
        g.fuel = Math.min(40, g.fuel + 10);
        emit(g, "capture");
        burst(g, s.x, s.y, "#a5ffe2", 12);
      }
    } else {
      if (c.aquatic) {
        const water = planetForLevel(g.level).water;
        c.state = c.y < water.surface + 20 ? "falling" : "swimming";
        c.liftProgress = 0;
        c.x += c.vx * dt;
        if (c.x < 155 || c.x > 1045) {
          c.x = clamp(c.x, 155, 1045);
          c.vx *= -1;
        }
        if (c.y < water.surface + 20) {
          c.vy += 230 * dt;
          c.y += c.vy * dt;
          continue;
        }
        const depth =
          water.surface +
          50 +
          c.id * 13 +
          Math.sin(g.time * 1.7 + c.id * 3) * 13;
        c.vy += (depth - c.y) * 7 * dt;
        c.vy *= Math.exp(-dt * 4);
        c.y = clamp(c.y + c.vy * dt, water.surface + 22, water.bottom - 25);
        continue;
      }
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
      if (!held) c.x += c.vx * dt;
      const shore = planetForLevel(g.level).water;
      const rightEdge = shore ? shore.left - 30 : 1045;
      if (c.x < 155 || c.x > rightEdge) {
        c.x = clamp(c.x, 155, rightEdge);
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
}

function stepSurfaceDefense(g, dt) {
  const s = g.shuttle,
    rules = rescueRules(g),
    interval = Math.max(1.1, rules.fireInterval - (g.level - 1) * 0.035);
  g.lasers = g.lasers
    .map((l) => ({ ...l, life: l.life - dt }))
    .filter((l) => l.life > 0);
  g.laserClock = (g.laserClock || 0) + dt;
  if (!g.laserCharging) {
    g.turretMotion = (g.turretMotion || 0) + dt;
    const cycle = (g.turretMotion / 5) % 1;
    g.turretY =
      SURFACE_LASER_MIN_Y +
      (SURFACE_LASER_MAX_Y - SURFACE_LASER_MIN_Y) *
        (cycle < 0.5 ? cycle * 2 : 2 - cycle * 2);
    if (g.laserClock >= interval - rules.flashTime) {
      g.laserCharging = true;
      g.laserAimY = g.turretY;
      emit(g, "laserWarning");
    }
  }
  if (g.laserCharging) g.turretY = g.laserAimY;
  g.turretYRight = g.turretY;
  if (g.laserClock >= interval) {
    const y = g.laserAimY ?? g.turretY;
    g.lasers = [{ y, life: 0.14 }];
    g.laserClock = 0;
    g.laserCharging = false;
    emit(g, "laser");
    if (
      g.phase === "rescue" &&
      !s.docked &&
      s.inv <= 0 &&
      Math.abs(s.y - y) < 20
    ) {
      damage(g);
      const id = s.cargo.pop();
      if (id !== undefined) {
        const c = g.creatures.find((c) => c.id === id);
        c.state = "ground";
        c.lock = 0;
        c.liftProgress = 0;
        c.vy = 0;
        const water = planetForLevel(g.level).water;
        c.y = c.aquatic ? water.surface + 55 : GROUND - 17;
        c.x = c.aquatic
          ? 155 + g.random() * 890
          : water
            ? 200 + g.random() * (water.left - 260)
            : 300 + g.random() * 600;
        if (c.aquatic) c.state = "swimming";
      }
      burst(g, s.x, s.y, "#ff957c");
      s.docked = true;
      s.beam = false;
      s.x = 600;
      s.y = SHUTTLE_DOCK_Y;
      s.inv = 1.5;
    }
  }
}
