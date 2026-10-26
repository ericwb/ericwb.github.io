export const W = 1200,
  H = 840,
  MAP_W = 2400,
  MAP_D = 1600;
export const WAVES = [
  "Alpha",
  "Beta",
  "Gamma",
  "Delta",
  "Epsilon",
  "Zeta",
  "Eta",
  "Theta",
  "Iota",
  "Kappa",
  "Lambda",
  "Mu",
  "Nu",
  "Xi",
  "Omicron",
  "Pi",
  "Rho",
  "Sigma",
  "Tau",
  "Upsilon",
  "Phi",
  "Chi",
  "Psi",
  "Omega",
];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function settings(g) {
  return (
    {
      easy: { enemy: 0.72, tolerance: 25, ammo: 30 },
      normal: { enemy: 1, tolerance: 19, ammo: 20 },
      hard: { enemy: 1.25, tolerance: 14, ammo: 12 },
    }[g.difficulty] || { enemy: 1, tolerance: 19, ammo: 20 }
  );
}
export function createGame(difficulty = "normal", seed = 123) {
  let n = seed;
  const g = {
    random: () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296,
    difficulty,
    time: 0,
    phase: "map",
    phaseTime: 0,
    wave: 1,
    planes: 3,
    kills: 0,
    score: 0,
    events: [],
    enemies: [],
    bullets: [],
    particles: [],
    selected: null,
    auto: null,
    cooldown: 0,
    shake: 0,
    notice: "Protect the factories. Intercept the red convoys.",
    noticeTime: 6,
    blimp: { id: "blimp", kind: "blimp", x: 1450, z: 780, h: 270 },
    player: {
      x: 1700,
      z: 850,
      h: 180,
      heading: -1,
      vx: -155,
      vz: 0,
      vh: 0,
      ammo: 20,
      cooldown: 0,
      invincible: 0,
      bank: 0,
    },
    factories: [
      { id: "airfield", kind: "airfield", x: 2110, z: 850, alive: true },
      { id: "factory-0", kind: "factory", x: 1880, z: 320, alive: true },
      { id: "factory-1", kind: "factory", x: 1840, z: 1350, alive: true },
    ],
    reinforcements: 0,
    deadReason: "",
    dockProgress: 0,
  };
  g.player.ammo = settings(g).ammo;
  spawnWave(g);
  return g;
}
export function notice(g, text) {
  g.notice = text;
  g.noticeTime = 4;
}
function event(g, type) {
  g.events.push(type);
}
export function burst(g, x, z, h, color = "#ffbd78", count = 24) {
  for (let i = 0; i < count; i++)
    g.particles.push({
      x,
      z,
      h,
      vx: (g.random() - 0.5) * 170,
      vz: (g.random() - 0.5) * 90,
      vh: (g.random() - 0.25) * 120,
      life: 0.5 + g.random() * 0.8,
      color,
    });
}
export function spawnWave(g) {
  g.enemies = [];
  g.bullets = [];
  g.selected = null;
  g.auto = null;
  const targets = g.factories.filter((f) => f.alive);
  let count = Math.min(9, 3 + Math.floor((g.wave - 1) / 3));
  for (let i = 0; i < count; i++) {
    const f = targets[i % targets.length];
    g.enemies.push({
      id: `w${g.wave}-${i}`,
      kind: g.wave >= 3 && i % 3 === 1 ? "truck" : "bike",
      x: 100 - i * 95,
      z: clamp(f.z + (g.random() - 0.5) * 80, 100, 1500),
      h: 0,
      target: f.id,
      speed: (8 + g.wave * 0.45) * settings(g).enemy,
      alive: true,
      wheel: g.random() * 6,
    });
  }
  if (g.wave >= 2)
    for (let i = 0; i < Math.min(4, 1 + Math.floor(g.wave / 5)); i++)
      g.enemies.push({
        id: `escort-${i}`,
        kind: "plane",
        x: 500 + i * 180,
        z: 500 + i * 240,
        h: 180 + g.random() * 90,
        heading: 1,
        alive: true,
        fire: 4 + i,
        health: 1,
      });
  if (g.wave >= 4)
    g.enemies.push({
      id: "rocket",
      kind: "rocket",
      x: 70,
      z: 1450,
      h: 320,
      alive: true,
      age: 0,
    });
}
export function nearest(g) {
  let list = [g.blimp, ...g.enemies.filter((e) => e.alive)];
  return list.sort((a, b) => distance(a, g.player) - distance(b, g.player))[0];
}
export function engage(g) {
  if (g.phase !== "map") return false;
  const target =
    g.selected === "blimp"
      ? g.blimp
      : g.enemies.find((e) => e.id === g.selected && e.alive) || nearest(g);
  if (!target || distance(target, g.player) > 340) {
    notice(g, "Fly closer to a target or the blimp, then press Space.");
    return false;
  }
  g.phase = "combat";
  g.phaseTime = 0;
  g.camera = null;
  g.auto = null;
  g.selected = target.id;
  g.player.h = target.kind === "blimp" ? 205 : Math.max(80, g.player.h);
  g.player.vh = 0;
  g.player.vz = 0;
  g.player.heading = target.x >= g.player.x ? 1 : -1;
  g.player.vx = g.player.heading * 155;
  notice(
    g,
    target.kind === "blimp"
      ? "Approach the gondola in both views. Hold E to dock."
      : "Line up in BOTH views. Dive to attack bikes and truck tires.",
  );
  event(g, "engage");
  return true;
}
export function selectTarget(g, id) {
  const t =
    id === "blimp" ? g.blimp : g.enemies.find((e) => e.id === id && e.alive);
  if (t) {
    g.selected = id;
    g.auto = id;
    notice(
      g,
      `${t.kind === "blimp" ? "Blimp" : "Intercept"} course set. Space engages when in range.`,
    );
  }
}
export function leaveCombat(g) {
  if (g.phase !== "combat") return;
  g.phase = "map";
  g.phaseTime = 0;
  g.bullets = [];
  g.player.vh = 0;
  g.player.vz = 0;
  notice(g, "Choose your next interception. Keep the airfield safe.");
}
function destroyEnemy(g, e) {
  if (!e.alive) return;
  e.alive = false;
  g.kills++;
  g.score +=
    e.kind === "truck"
      ? 250
      : e.kind === "plane"
        ? 150
        : e.kind === "rocket"
          ? 300
          : 100;
  burst(g, e.x, e.z, e.h + 12);
  event(g, "explosion");
  notice(
    g,
    e.kind === "truck"
      ? "Tires hit. Truck stopped."
      : e.kind === "bike"
        ? "Motorcycle stopped."
        : e.kind === "rocket"
          ? "Rocket destroyed."
          : "Escort down.",
  );
}
export function crash(g, reason) {
  if (!["combat", "map"].includes(g.phase) || g.player.invincible > 0) return;
  g.phase = "crashing";
  g.phaseTime = 0;
  g.deadReason = reason;
  g.auto = null;
  g.shake = 0.65;
  event(g, "crash");
  notice(g, reason);
}
function gameOver(g, reason) {
  g.endPhase = g.phase;
  g.phase = "over";
  g.phaseTime = 0;
  g.deadReason = reason;
  event(g, "over");
}
function endWave(g) {
  g.phase = "wave";
  g.phaseTime = 0;
  g.auto = null;
  g.bullets = [];
  const factories = g.factories.filter(
    (f) => f.alive && f.kind === "factory",
  ).length;
  g.reinforcements = factories;
  g.planes += factories;
  const empty = g.factories.find((f) => !f.alive && f.kind === "factory");
  if (empty) empty.alive = true;
  else if (g.factories.length < 9) {
    let i = g.factories.length - 3;
    g.factories.push({
      id: `new-${i}`,
      kind: "factory",
      alive: true,
      x: 1530 - (i % 3) * 280,
      z: 230 + Math.floor(i / 3) * 1100 + (i % 2) * 80,
    });
  }
  event(g, "wave");
  notice(
    g,
    `${WAVES[g.wave - 1]} wave cleared. ${factories} reserve aircraft built.`,
  );
}
export function fire(g) {
  const p = g.player;
  if (g.phase !== "combat" || p.cooldown > 0) return;
  if (p.ammo <= 0) {
    notice(g, "Out of ammunition. Return to the blimp for resupply.");
    return;
  }
  p.ammo--;
  p.cooldown = 0.2;
  let vx = p.heading * 690,
    vy = p.vh * 3.2,
    vz = p.vz * 3.2;
  const speed = Math.hypot(vx, vy, vz);
  g.bullets.push({
    x: p.x + p.heading * 30,
    z: p.z,
    h: p.h - 3,
    vx: (vx / speed) * 690,
    vz: (vz / speed) * 690,
    vh: (vy / speed) * 690,
    life: 1.6,
    enemy: false,
  });
  event(g, "shot");
}
function hits(b, e, tolerance) {
  const targetH = e.kind === "truck" ? 7 : e.kind === "bike" ? 12 : e.h;
  return (
    Math.abs(b.x - e.x) < (e.kind === "truck" ? 32 : 24) &&
    Math.abs(b.z - e.z) < tolerance &&
    Math.abs(b.h - targetH) <
      (e.kind === "truck" ? 6 : e.kind === "bike" ? 14 : 19)
  );
}
export function step(g, input = {}, dt = 1 / 120) {
  g.events = [];
  if (g.phase === "over" || g.phase === "won") {
    g.time += dt;
    g.phaseTime += dt;
    return;
  }
  g.time += dt;
  g.phaseTime += dt;
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  g.shake = Math.max(0, g.shake - dt);
  const p = g.player,
    cfg = settings(g);
  p.cooldown = Math.max(0, p.cooldown - dt);
  p.invincible = Math.max(0, p.invincible - dt);
  for (const a of g.particles) {
    a.x += a.vx * dt;
    a.z += a.vz * dt;
    a.h += a.vh * dt;
    a.vh -= 90 * dt;
    a.life -= dt;
  }
  g.particles = g.particles.filter((a) => a.life > 0);
  if (g.phase === "wave") {
    if (g.phaseTime > 4) {
      if (g.wave === 24) {
        g.phase = "won";
        g.phaseTime = 0;
        event(g, "victory");
        return;
      }
      g.wave++;
      g.phase = "map";
      g.phaseTime = 0;
      p.x = 1700;
      p.z = 850;
      p.h = 180;
      p.vx = -155;
      p.heading = -1;
      p.ammo = cfg.ammo;
      spawnWave(g);
      notice(g, `${WAVES[g.wave - 1]} wave incoming. Protect the airfield.`);
    }
    return;
  }
  if (g.phase === "crashing") {
    p.h -= Math.max(65, g.phaseTime * 100) * dt;
    p.x += p.vx * dt * 0.6;
    if (p.h < 0) {
      p.h = 0;
      if (!g.impact) {
        g.impact = true;
        burst(g, p.x, p.z, 8, "#ffc279", 55);
        event(g, "explosion");
      }
    }
    if (g.phaseTime > 3.5) {
      g.impact = false;
      g.planes--;
      if (g.planes <= 0) {
        gameOver(g, "No aircraft remain.");
        return;
      }
      p.x = 2110;
      p.z = 850;
      p.h = 180;
      p.heading = -1;
      p.vx = -155;
      p.ammo = cfg.ammo;
      p.invincible = 2;
      g.phase = "map";
      g.phaseTime = 0;
      g.bullets = [];
      notice(g, `${g.planes} aircraft remaining. Make this sortie count.`);
    }
  }
  if (g.phase === "docked") {
    g.dockProgress += dt;
    p.x = g.blimp.x;
    p.z = g.blimp.z;
    p.h = g.blimp.h - 63;
    p.ammo = Math.min(cfg.ammo, Math.floor((g.dockProgress * cfg.ammo) / 2.5));
    if (g.dockProgress >= 2.5) {
      p.ammo = cfg.ammo;
      g.phase = "combat";
      g.phaseTime = 0;
      p.x += 110;
      p.heading = 1;
      p.vx = 155;
      p.invincible = 2;
      notice(g, "Ammunition replenished. Tab returns to the map.");
      event(g, "resupply");
    }
  }
  if (g.phase === "map") {
    let dx = input.x || 0,
      dz = input.z || 0;
    if (dx || dz) g.auto = null;
    if (g.auto) {
      const t =
        g.auto === "blimp"
          ? g.blimp
          : g.enemies.find((e) => e.id === g.auto && e.alive);
      if (t) {
        const d = distance(t, p);
        if (d > 310) {
          dx = (t.x - p.x) / d;
          dz = (t.z - p.z) / d;
        } else {
          dx = 0;
          dz = 0;
          p.vx = 0;
          p.vz = 0;
        }
      } else g.auto = null;
    }
    if (dx || dz) {
      let norm = Math.hypot(dx, dz);
      p.vx = (dx / norm) * 190;
      p.vz = (dz / norm) * 190;
      if (dx) p.heading = Math.sign(dx);
    }
    if (input.stop) {
      p.vx = 0;
      p.vz = 0;
      g.auto = null;
    }
    p.x = clamp(p.x + p.vx * dt, 40, 2360);
    p.z = clamp(p.z + p.vz * dt, 50, 1550);
    if (p.x === 40 || p.x === 2360) p.vx *= -1;
    if (p.z === 50 || p.z === 1550) p.vz *= -1;
    if (input.engage) engage(g);
  } else if (g.phase === "combat") {
    if (input.x) p.heading = Math.sign(input.x);
    let desiredX = p.heading * (input.slow ? 70 : 155);
    p.vx += (desiredX - p.vx) * Math.min(1, dt * 18);
    p.vz += ((input.z || 0) * 145 - p.vz) * Math.min(1, dt * 16);
    p.vh += ((input.alt || 0) * 110 - p.vh) * Math.min(1, dt * 16);
    p.bank += ((input.z || 0) * 0.45 - p.bank) * Math.min(1, dt * 7);
    p.x = clamp(p.x + p.vx * dt, 25, 2375);
    p.z = clamp(p.z + p.vz * dt, 30, 1570);
    p.h = Math.min(430, p.h + p.vh * dt);
    if (p.x <= 25 || p.x >= 2375) {
      p.heading *= -1;
      p.vx = p.heading * 155;
    }
    if (p.h < 13) crash(g, "You flew into the ground.");
    if (input.fire) fire(g);
    if (
      input.dock &&
      distance(p, g.blimp) < 90 &&
      Math.abs(p.h - (g.blimp.h - 63)) < 30
    ) {
      g.phase = "docked";
      g.phaseTime = 0;
      g.dockProgress = 0;
      g.auto = null;
      p.ammo = 0;
      event(g, "dock");
      notice(g, "Docked. Transferring ammunition…");
    }
    if (input.map) leaveCombat(g);
  }
  // Strategic threats continue moving while the pilot is in combat or resupplying.
  for (const e of g.enemies) {
    if (!e.alive) continue;
    if (e.kind === "bike" || e.kind === "truck") {
      const f =
        g.factories.find((f) => f.id === e.target && f.alive) ||
        g.factories
          .filter((f) => f.alive)
          .sort((a, b) => distance(e, a) - distance(e, b))[0];
      if (!f) continue;
      e.target = f.id;
      const d = distance(e, f);
      e.x += ((f.x - e.x) / Math.max(1, d)) * e.speed * dt;
      e.z += ((f.z - e.z) / Math.max(1, d)) * e.speed * dt;
      e.wheel += dt * 8;
      if (d < 25) {
        f.alive = false;
        e.alive = false;
        burst(g, f.x, f.z, 15, "#ffa47c", 45);
        event(g, "factory");
        notice(
          g,
          f.kind === "airfield"
            ? "Airfield destroyed."
            : "Factory lost. Intercept the other convoys!",
        );
        if (f.kind === "airfield") {
          gameOver(g, "The airfield was destroyed.");
          return;
        }
      }
    } else if (e.kind === "plane") {
      e.fire -= dt;
      const active = g.phase === "combat" && distance(e, p) < 950;
      if (active) {
        const target = g.enemies.find(
          (a) => a.alive && (a.kind === "bike" || a.kind === "truck"),
        );
        const chase = Math.abs(e.x - p.x) < 450;
        e.heading = (chase ? p.x : (target?.x ?? p.x)) > e.x ? 1 : -1;
        const evading = Math.abs(e.x - p.x) < 180;
        if (evading) e.heading = -Math.sign(p.x - e.x || 1);
        e.x += e.heading * (92 + g.wave * 2) * cfg.enemy * dt;
        e.z += clamp(p.z - e.z, -42, 42) * dt;
        e.h +=
          clamp(
            p.h + (evading ? 85 : 40 * Math.sin(g.time * 0.6)) - e.h,
            -30,
            30,
          ) * dt;
        if (e.fire <= 0 && distance(e, p) < 650) {
          const dx = p.x - e.x,
            dz = p.z - e.z,
            dh = p.h - e.h,
            l = Math.max(1, Math.hypot(dx, dz, dh));
          g.bullets.push({
            x: e.x,
            z: e.z,
            h: e.h,
            vx: (dx / l) * 310 * cfg.enemy,
            vz: (dz / l) * 310 * cfg.enemy,
            vh: (dh / l) * 310 * cfg.enemy,
            life: 3,
            enemy: true,
          });
          e.fire = 2.8 / cfg.enemy;
          event(g, "enemyShot");
        }
        if (distance(e, p) < 34 && Math.abs(e.h - p.h) < 24)
          crash(g, "Collision with an escort aircraft.");
      } else {
        e.x += Math.sin(g.time * 0.3 + e.z) * 30 * dt;
        e.h = 210 + Math.sin(g.time * 0.7) * 65;
      }
    } else if (e.kind === "rocket") {
      if (g.phase === "combat" && distance(e, p) < 1150) {
        if (e.age === 0) {
          event(g, "alarm");
          notice(g, "Heat-seeking rocket inbound. Keep moving!");
        }
        e.age += dt;
        const dx = p.x - e.x,
          dz = p.z - e.z,
          dh = p.h - e.h,
          l = Math.max(1, Math.hypot(dx, dz, dh));
        e.vx = (dx / Math.max(1, l)) * 195 * cfg.enemy;
        e.vz = (dz / Math.max(1, l)) * 195 * cfg.enemy;
        e.vh = (dh / Math.max(1, l)) * 195 * cfg.enemy;
        e.x += e.vx * dt;
        e.z += e.vz * dt;
        e.h += e.vh * dt;
        if (l < 28) {
          destroyEnemy(g, e);
          crash(g, "The heat-seeking rocket found you.");
        }
        if (e.age > 11) {
          e.alive = false;
          burst(g, e.x, e.z, e.h);
          notice(g, "Rocket burned out.");
        }
      }
    }
  }
  for (const b of g.bullets) {
    b.x += b.vx * dt;
    b.z += b.vz * dt;
    b.h += b.vh * dt;
    b.life -= dt;
    if (b.enemy) {
      if (
        g.phase === "combat" &&
        p.invincible <= 0 &&
        Math.abs(b.x - p.x) < 23 &&
        Math.abs(b.z - p.z) < 18 &&
        Math.abs(b.h - p.h) < 18
      ) {
        b.life = 0;
        crash(g, "Your aircraft was shot down.");
      }
    } else
      for (const e of g.enemies) {
        if (e.alive && hits(b, e, cfg.tolerance)) {
          destroyEnemy(g, e);
          b.life = 0;
          break;
        }
      }
    if (b.h < 0) {
      b.life = 0;
      burst(g, b.x, b.z, 0, "#b59d7a", 5);
    }
  }
  g.bullets = g.bullets.filter((b) => b.life > 0 && b.h >= 0);
  if (["combat", "crashing", "docked"].includes(g.phase)) {
    const goal = { x: p.x + p.heading * 120 - 500, z: p.z - 320 };
    if (!g.camera) g.camera = goal;
    else {
      g.camera.x += (goal.x - g.camera.x) * Math.min(1, dt * 5);
      g.camera.z += (goal.z - g.camera.z) * Math.min(1, dt * 5);
    }
  }
  if (
    ["map", "combat", "docked"].includes(g.phase) &&
    !g.enemies.some((e) => e.alive && (e.kind === "bike" || e.kind === "truck"))
  )
    endWave(g);
}
export function firingSolution(g, target) {
  const p = g.player;
  if (!target || !target.alive) return null;
  const dx = target.x - (p.x + p.heading * 30),
    time = dx / (p.heading * 690);
  if (time <= 0 || time > 1.6)
    return { ahead: false, depth: false, altitude: false };
  const h =
    target.kind === "truck" ? 7 : target.kind === "bike" ? 12 : target.h;
  const predictedH = p.h - 3 + p.vh * 3.2 * time,
    predictedZ = p.z + p.vz * 3.2 * time;
  return {
    ahead: true,
    depth: Math.abs(predictedZ - target.z) < settings(g).tolerance,
    altitude:
      Math.abs(predictedH - h) <
      (target.kind === "truck" ? 6 : target.kind === "bike" ? 14 : 19),
    predictedH,
    predictedZ,
    h,
  };
}
