export const W = 1200,
  H = 800,
  SEA_Y = 560,
  LANES = [140, 235, 330, 425];
export const POSTS = {
  left: { x: 48, y: 538, vx: 590, vy: -665 },
  center: { x: 600, y: 490, vx: 0, vy: -900 },
  right: { x: 1152, y: 538, vx: -590, vy: -665 },
};
const CITY = [
  ["acropolis", "Acropolis", "command", 600, 565, 105, 82],
  ["aqua", "Aqua Plain", "district", 165, 726, 115, 38],
  ["palace", "Domed Palace", "dome", 350, 660, 135, 60],
  ["tidal", "Tidal Generator", "generator", 480, 605, 46, 55],
  ["bazaar", "Bridged Bazaar", "bridge", 820, 703, 170, 52],
  ["thermal", "Thermal Generator", "generator", 1065, 619, 46, 62],
  ["crystal", "Crystal Generator", "generator", 675, 753, 52, 48],
];
export function rules(g) {
  const base = {
    practice: { speed: 145, growth: 7, spawn: 1.25, charge: 0.6 },
    normal: { speed: 185, growth: 14, spawn: 1.05, charge: 0.42 },
    hard: { speed: 225, growth: 20, spawn: 0.85, charge: 0.3 },
  }[g.difficulty] || { speed: 185, growth: 14, spawn: 1.05, charge: 0.42 };
  return {
    ...base,
    speed: Math.min(560, base.speed + (g.wave - 1) * base.growth),
  };
}
export function createGame({
  mode = "solo",
  difficulty = "normal",
  seed = 42,
} = {}) {
  let n = seed;
  const g = {
    random: () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296,
    mode,
    difficulty,
    time: 0,
    phase: "playing",
    phaseTime: 0,
    wave: 1,
    score: 0,
    reserves: 0,
    kills: 0,
    shotsFired: 0,
    hits: 0,
    spawned: 0,
    quota: 10,
    spawnTimer: 1,
    banditWarning: 0,
    enemies: [],
    shots: [],
    particles: [],
    rays: [],
    events: [],
    city: CITY.map(([id, name, kind, x, y, w, h]) => ({
      id,
      name,
      kind,
      x,
      y,
      w,
      h,
      alive: true,
      flash: 0,
      rebuild: 0,
    })),
    selected: mode === "solo" ? "center" : "left",
    cooldowns: { left: 0, center: 0, right: 0 },
    globalCooldown: 0,
    shockwave: 0,
    shake: 0,
    notice: "Protect the Acropolis. Its field shields the city.",
    noticeTime: 5,
    lastBonus: 0,
    lastRepairs: [],
    escape: { x: 600, y: 570 },
    attackId: 0,
  };
  return g;
}
function emit(g, event) {
  g.events.push(event);
}
export function notice(g, message) {
  g.notice = message;
  g.noticeTime = 3.5;
}
export function shieldActive(g) {
  return g.city[0].alive;
}
export function canFire(g, post) {
  return (
    post in POSTS &&
    (post !== "center" || (g.mode === "solo" && g.city[0].alive))
  );
}
function burst(g, x, y, color = "#ffc58c", count = 24) {
  for (let i = 0; i < count; i++) {
    const a = g.random() * Math.PI * 2,
      s = 35 + g.random() * 160;
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life: 0.5 + g.random() * 0.9,
      color,
      size: 1.5 + g.random() * 2.5,
    });
  }
}
export function award(g, points) {
  const before = Math.floor(g.score / 10000);
  g.score += points;
  const earned = Math.floor(g.score / 10000) - before;
  if (earned) {
    g.reserves += earned;
    emit(g, "credit");
    notice(
      g,
      `${earned} reconstruction credit${earned > 1 ? "s" : ""} earned.`,
    );
  }
}
export function fire(g, post) {
  if (
    g.phase !== "playing" ||
    !canFire(g, post) ||
    g.cooldowns[post] > 0 ||
    g.shots.some((s) => s.post === post && s.life > 0) ||
    (g.mode !== "coop" && g.globalCooldown > 0)
  )
    return false;
  const p = POSTS[post];
  g.shots.push({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, post, life: 1.05 });
  g.cooldowns[post] = 0.18;
  g.globalCooldown = 0.1;
  g.shotsFired++;
  g.selected = post;
  emit(g, "shot");
  return true;
}
function loseCity(g) {
  if (g.phase !== "playing") return;
  g.phase = "evacuating";
  g.phaseTime = 0;
  g.shots = [];
  g.rays = [];
  g.shockwave = 0.7;
  g.shake = 0.7;
  emit(g, "collapse");
  notice(g, "Atlantis is lost. One vessel can still escape.");
  for (const b of g.city) burst(g, b.x, b.y - b.h * 0.4, "#ffc18f", 15);
}
export function destroyInstallation(g, id) {
  const b = g.city.find((b) => b.id === id);
  if (!b || !b.alive || g.phase !== "playing") return false;
  // The command field protects all six districts until the Acropolis falls.
  if (shieldActive(g) && b.id !== "acropolis") return false;
  b.alive = false;
  b.flash = 1;
  g.shake = 0.35;
  burst(g, b.x, b.y - b.h * 0.5, "#f4c6a0", 38);
  emit(g, b.id === "acropolis" ? "shieldBreak" : "cityHit");
  notice(
    g,
    b.id === "acropolis"
      ? "Acropolis lost. The city is exposed."
      : `${b.name} destroyed.`,
  );
  if (!g.city.some((b) => b.alive) && g.reserves === 0) loseCity(g);
  return true;
}
function finishWave(g) {
  if (g.phase !== "playing") return;
  g.lastBonus = g.city.filter((b) => b.alive).length * 500;
  award(g, g.lastBonus);
  g.lastRepairs = [];
  while (g.reserves > 0) {
    const b = g.city.find((b) => !b.alive);
    if (!b) break;
    b.alive = true;
    b.rebuild = 1;
    g.reserves--;
    g.lastRepairs.push(b.id);
  }
  if (!g.city.some((b) => b.alive)) {
    loseCity(g);
    return;
  }
  g.phase = "intermission";
  g.phaseTime = 0;
  g.enemies = [];
  g.shots = [];
  g.rays = [];
  emit(g, "wave");
  notice(
    g,
    `Wave ${g.wave} repelled. ${g.lastBonus.toLocaleString()} survival bonus.`,
  );
}
function spawn(g) {
  const r = rules(g),
    bandit = g.spawned % 9 === 7 && g.wave >= 1,
    dir = (g.spawned + g.wave) % 2 === 0 ? 1 : -1,
    lane = bandit ? 2 : 0;
  g.enemies.push({
    id: g.attackId++,
    kind: bandit ? "bandit" : ["cruiser", "carrier", "skimmer"][g.spawned % 3],
    x: dir > 0 ? -90 : W + 90,
    y: LANES[lane],
    lane,
    dir,
    speed: bandit ? Math.min(850, r.speed * 1.85) : r.speed,
    rx: bandit ? 27 : 46,
    ry: bandit ? 11 : 17,
    state: "flying",
    alive: true,
    charge: 0,
    target: null,
    rayClock: 0,
    variant: g.spawned % 3,
  });
  g.spawned++;
  g.banditWarning = 0;
  g.spawnTimer = r.spawn * (0.8 + g.random() * 0.35);
}
function kill(g, e, post) {
  if (!e.alive) return;
  e.alive = false;
  g.kills++;
  g.hits++;
  const bandit = e.kind === "bandit";
  award(g, (bandit ? 1000 : 100) * (post === "center" ? 1 : 2));
  burst(g, e.x, e.y, bandit ? "#ffcfa6" : "#b0f4e6", bandit ? 48 : 24);
  emit(g, bandit ? "banditDown" : "enemyDown");
  if (bandit) {
    g.shockwave = 0.65;
    for (const other of g.enemies) {
      if (other.alive && other.x + other.rx >= 0 && other.x - other.rx <= W) {
        other.alive = false;
        g.kills++;
        burst(g, other.x, other.y, "#a2e8ed", 16);
      }
    }
    notice(g, "Bandit destroyed. The sky is clear!");
  }
}
function targetFor(g, e) {
  if (shieldActive(g)) return g.city[0];
  const alive = g.city.filter((b) => b.alive);
  if (!alive.length) return null;
  return alive.reduce((a, b) =>
    Math.abs(a.x - e.x) < Math.abs(b.x - e.x) ? a : b,
  );
}
function beginAttack(g, e) {
  const b = targetFor(g, e);
  if (!b) return false;
  e.target = b.id;
  e.x = b.x;
  e.state = "charging";
  e.charge =
    e.kind === "bandit"
      ? Math.max(0.19, rules(g).charge * 0.6)
      : rules(g).charge;
  emit(g, "charging");
  return true;
}
function updateEnemy(g, e, dt) {
  if (!e.alive) return;
  if (e.state === "charging") {
    e.charge -= dt;
    if (e.charge <= 0) {
      e.state = "firing";
      e.rayClock = e.kind === "bandit" ? 0.24 : 0.32;
      e.hasHit = false;
      emit(g, "deathray");
    }
    return;
  }
  if (e.state === "firing") {
    e.rayClock -= dt;
    const b = g.city.find((b) => b.id === e.target);
    if (b) {
      g.rays.push({
        x: e.x,
        y: e.y + 12,
        toX: b.x,
        toY: b.y - b.h * 0.5,
        life: 0.035,
      });
      if (!e.hasHit && e.rayClock <= 0.04) {
        e.hasHit = true;
        destroyInstallation(g, b.id);
      }
    }
    if (e.rayClock <= 0) e.state = "departing";
    return;
  }
  const before = e.x;
  e.x += e.dir * e.speed * dt;
  if (e.lane === 3 && e.state === "flying") {
    const b = targetFor(g, e);
    if (b && ((before - b.x) * (e.x - b.x) <= 0 || Math.abs(e.x - b.x) < 9))
      beginAttack(g, e);
  }
  if ((e.dir > 0 && e.x > W + 110) || (e.dir < 0 && e.x < -110)) {
    if (e.state === "departing" || e.lane === 3) {
      e.alive = false;
      return;
    }
    e.lane++;
    e.dir *= -1;
    e.y = LANES[e.lane];
    e.x = e.dir > 0 ? -90 : W + 90;
  }
}
export function step(g, input = {}, dt = 1 / 120) {
  g.events = [];
  g.time += dt;
  g.phaseTime += dt;
  g.shake = Math.max(0, g.shake - dt);
  g.shockwave = Math.max(0, g.shockwave - dt);
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  for (const p of g.particles) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += p.y > SEA_Y ? -30 * dt : 35 * dt;
    p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  for (const b of g.city) {
    b.flash = Math.max(0, b.flash - dt);
    b.rebuild = Math.max(0, b.rebuild - dt * 0.45);
  }
  g.rays = g.rays
    .map((r) => ({ ...r, life: r.life - dt }))
    .filter((r) => r.life > 0);
  if (g.phase === "over") return;
  if (g.phase === "evacuating") {
    for (const e of g.enemies) {
      e.state = "departing";
      e.x += e.dir * e.speed * dt;
    }
    g.enemies = g.enemies.filter((e) => e.x > -150 && e.x < W + 150);
    if (g.phaseTime > 1.6) {
      const t = g.phaseTime - 1.6;
      g.escape.x = 600 + Math.pow(t, 1.6) * 27;
      g.escape.y = 560 - Math.pow(t, 1.5) * 65;
      if (!g.escapeStarted) {
        g.escapeStarted = true;
        emit(g, "escape");
      }
    }
    if (g.phaseTime > 6.8) {
      g.phase = "over";
      g.phaseTime = 0;
      emit(g, "over");
    }
    return;
  }
  if (g.phase === "intermission") {
    if (g.phaseTime > 3.6) {
      g.wave++;
      g.phase = "playing";
      g.phaseTime = 0;
      g.quota = Math.min(30, 10 + (g.wave - 1) * 2);
      g.spawned = 0;
      g.spawnTimer = 0.85;
      g.banditWarning = 0;
      notice(g, `Wave ${g.wave}. Watch for the Bandit bomber.`);
    }
    return;
  }
  for (const post of Object.keys(g.cooldowns))
    g.cooldowns[post] = Math.max(0, g.cooldowns[post] - dt);
  g.globalCooldown = Math.max(0, g.globalCooldown - dt);
  if (g.mode === "coop") {
    if (input.left) fire(g, "left");
    if (input.right) fire(g, "right");
  } else if (input.fire) fire(g, input.post || "center");
  if (g.spawned < g.quota) {
    g.spawnTimer -= dt;
    const isBandit = g.spawned % 9 === 7;
    if (isBandit && g.spawnTimer < 0.8 && g.banditWarning === 0) {
      g.banditWarning = 0.8;
      emit(g, "banditWarning");
    }
    if (g.spawnTimer <= 0) spawn(g);
  }
  for (const s of g.shots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.life -= dt;
    for (const e of g.enemies)
      if (
        e.alive &&
        s.life > 0 &&
        Math.abs(e.x - s.x) < e.rx + 4 &&
        Math.abs(e.y - s.y) < e.ry + 4
      ) {
        s.life = 0;
        kill(g, e, s.post);
        break;
      }
    if (s.y < 72 || s.x < -20 || s.x > W + 20) s.life = 0;
  }
  g.shots = g.shots.filter((s) => s.life > 0);
  for (const e of g.enemies) {
    updateEnemy(g, e, dt);
    if (g.phase !== "playing") return;
  }
  g.enemies = g.enemies.filter((e) => e.alive);
  if (g.spawned >= g.quota && !g.enemies.length) finishWave(g);
}
