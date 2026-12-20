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
// Base points per kill, before the side-cannon double and the accuracy chain.
export const POINTS = {
  cruiser: 100,
  carrier: 100,
  skimmer: 100,
  layer: 150,
  lancer: 200,
  gunship: 300,
  bandit: 1000,
  mother: 3000,
};
const PULSE_GAIN = { gunship: 0.12, bandit: 0.25, mother: 0.5 };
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
// The city's force field is a dome over the city: a quadratic arch from x 100 to 1100.
export function fieldY(x) {
  const t = (x - 100) / 1000;
  return t < 0 || t > 1 ? null : 550 - 220 * t * (1 - t);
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
    charges: [],
    splashes: [],
    ripples: [],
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
    muzzle: { left: 0, center: 0, right: 0 },
    globalCooldown: 0,
    field: 100,
    fieldDown: false,
    chain: 0,
    bestChain: 0,
    pulse: 0,
    pulseFx: 0,
    motherSpawned: false,
    storm: false,
    lightning: 0,
    lightningIn: 5,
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
// The field protects the other six sites while the Acropolis stands and the field holds charge.
export function shieldActive(g) {
  return g.city[0].alive && !g.fieldDown;
}
export function canFire(g, post) {
  return (
    post in POSTS &&
    (post !== "center" || (g.mode === "solo" && g.city[0].alive))
  );
}
export function multiplier(g) {
  return g.chain >= 10 ? 4 : g.chain >= 6 ? 3 : g.chain >= 3 ? 2 : 1;
}
// kind: "spark" glows, "debris" falls and splashes into the sea, "bubble" rises underwater.
function burst(g, x, y, color = "#ffc58c", count = 24, kind = "spark") {
  for (let i = 0; i < count; i++) {
    const a = g.random() * Math.PI * 2,
      s = (kind === "debris" ? 60 : 35) + g.random() * 160;
    g.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - (kind === "debris" ? 80 : 0),
      life: 0.5 + g.random() * (kind === "debris" ? 1.6 : 0.9),
      color,
      size: 1.5 + g.random() * (kind === "debris" ? 3.5 : 2.5),
      kind,
    });
  }
}
function explode(g, x, y, color, size = 1) {
  burst(g, x, y, color, Math.round(24 * size));
  burst(g, x, y, "#5a5f68", Math.round(8 * size), "debris");
  g.ripples.push({ x, y, life: 0.45, max: 0.45, r: 50 * size, flash: true });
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
  g.muzzle[post] = 0.08;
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
  g.charges = [];
  g.shockwave = 0.7;
  g.shake = 0.7;
  emit(g, "collapse");
  notice(g, "Atlantis is lost. One vessel can still escape.");
  for (const b of g.city) burst(g, b.x, b.y - b.h * 0.4, "#ffc18f", 15);
}
export function destroyInstallation(g, id) {
  const b = g.city.find((b) => b.id === id);
  if (!b || !b.alive || g.phase !== "playing") return false;
  // The command field protects all six districts until the Acropolis falls or the field fails.
  if (shieldActive(g) && b.id !== "acropolis") return false;
  b.alive = false;
  b.flash = 1;
  g.shake = 0.35;
  burst(g, b.x, b.y - b.h * 0.5, "#f4c6a0", 38);
  burst(g, b.x, b.y - b.h * 0.3, "#cfe9f2", 26, "bubble");
  emit(g, b.id === "acropolis" ? "shieldBreak" : "cityHit");
  if (b.id === "acropolis") {
    g.field = 0;
    g.pulse = Math.min(g.pulse, 0.99);
  }
  notice(
    g,
    b.id === "acropolis"
      ? "Acropolis lost. The city is exposed."
      : `${b.name} destroyed.`,
  );
  if (!g.city.some((b) => b.alive) && g.reserves === 0) loseCity(g);
  return true;
}
// Impacts on the dome drain its charge; at zero it fails until it recharges.
export function hitField(g, x, y, amount) {
  if (!shieldActive(g)) return false;
  g.field = Math.max(0, g.field - amount);
  g.ripples.push({ x, y, life: 0.9, max: 0.9, r: 120 });
  g.shake = Math.max(g.shake, 0.2);
  emit(g, "fieldHit");
  if (g.field <= 0) {
    g.fieldDown = true;
    emit(g, "fieldDown");
    notice(g, "The field has collapsed. The city is exposed while it recharges.");
  }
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
  g.charges = [];
  g.field = 100;
  g.fieldDown = false;
  emit(g, "wave");
  notice(
    g,
    `Wave ${g.wave} repelled. ${g.lastBonus.toLocaleString()} survival bonus.`,
  );
}
function kindFor(g) {
  if (g.spawned % 9 === 7) return "bandit";
  let kind = ["cruiser", "carrier", "skimmer"][g.spawned % 3];
  if (g.wave >= 2 && g.spawned % 4 === 2) kind = "layer";
  if (g.wave >= 2 && g.spawned % 5 === 4) kind = "gunship";
  if (g.wave >= 3 && g.spawned % 6 === 5) kind = "lancer";
  return kind;
}
const SIZE = {
  bandit: [27, 11],
  lancer: [30, 10],
  gunship: [52, 19],
  layer: [46, 17],
  mother: [112, 30],
};
function spawn(g) {
  const r = rules(g),
    kind = kindFor(g),
    bandit = kind === "bandit",
    dir = (g.spawned + g.wave) % 2 === 0 ? 1 : -1,
    lane = bandit ? 2 : 0,
    [rx, ry] = SIZE[kind] ?? [46, 17];
  g.enemies.push({
    id: g.attackId++,
    kind,
    x: dir > 0 ? -90 : W + 90,
    y: LANES[lane],
    lane,
    dir,
    speed: bandit
      ? Math.min(850, r.speed * 1.85)
      : kind === "gunship"
        ? r.speed * 0.8
        : kind === "lancer"
          ? r.speed * 1.15
          : r.speed,
    rx,
    ry,
    hp: kind === "gunship" ? 2 : 1,
    hit: 0,
    drops: 0,
    dropIn: 0,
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
function spawnMother(g) {
  g.motherSpawned = true;
  const dir = g.wave % 2 ? 1 : -1,
    hp = 10 + g.wave;
  g.enemies.push({
    id: g.attackId++,
    kind: "mother",
    x: dir > 0 ? -150 : W + 150,
    y: LANES[0] - 4,
    lane: 0,
    dir,
    speed: 52,
    rx: SIZE.mother[0],
    ry: SIZE.mother[1],
    hp,
    maxHp: hp,
    hit: 0,
    launchIn: 4,
    state: "flying",
    alive: true,
    charge: 0,
    target: null,
    rayClock: 0,
  });
  emit(g, "mother");
  notice(g, "A mothership is crossing. It launches lancers at the city.");
}
function kill(g, e, post) {
  if (!e.alive) return;
  e.alive = false;
  g.kills++;
  const bandit = e.kind === "bandit",
    m = multiplier(g);
  award(g, (POINTS[e.kind] ?? 100) * (post === "center" ? 1 : 2) * m);
  g.pulse = Math.min(1, g.pulse + (PULSE_GAIN[e.kind] ?? 0.07));
  explode(
    g,
    e.x,
    e.y,
    bandit ? "#ffcfa6" : e.kind === "mother" ? "#ffd9a8" : "#b0f4e6",
    bandit ? 2 : e.kind === "mother" ? 4 : e.kind === "gunship" ? 1.4 : 1,
  );
  emit(g, bandit ? "banditDown" : e.kind === "mother" ? "motherDown" : "enemyDown");
  if (e.kind === "mother") {
    g.shockwave = 0.65;
    g.shake = 0.6;
    if (g.city[0].alive) {
      g.field = 100;
      g.fieldDown = false;
    }
    notice(g, `Mothership destroyed! Field restored. +${(3000 * m * (post === "center" ? 1 : 2)).toLocaleString("en-US")}`);
  }
  if (bandit) {
    g.shockwave = 0.65;
    for (const other of g.enemies) {
      if (
        other.alive &&
        other.kind !== "mother" &&
        other.x + other.rx >= 0 &&
        other.x - other.rx <= W
      ) {
        other.alive = false;
        g.kills++;
        burst(g, other.x, other.y, "#a2e8ed", 16);
      }
    }
    notice(g, "Bandit destroyed. The sky is clear!");
  }
}
// Every shot that connects extends the chain; armour hits count too.
function hitEnemy(g, e, post) {
  g.hits++;
  g.chain++;
  g.bestChain = Math.max(g.bestChain, g.chain);
  if (e.hp > 1) {
    e.hp--;
    e.hit = 0.15;
    award(g, 50);
    burst(g, e.x, e.y, "#ffe6b0", 10);
    emit(g, e.kind === "mother" ? "motherHit" : "armor");
    return;
  }
  kill(g, e, post);
}
// The Acropolis's Trident pulse: clears the two lowest lanes, divers and falling charges.
export function firePulse(g) {
  if (g.phase !== "playing" || g.pulse < 1 || !g.city[0].alive) return false;
  g.pulse = 0;
  g.pulseFx = 1;
  g.shake = 0.4;
  emit(g, "pulse");
  let cleared = 0;
  for (const e of g.enemies) {
    if (!e.alive || e.kind === "mother") continue;
    if (e.y >= LANES[2] - 10 || e.state === "diving") {
      e.alive = false;
      g.kills++;
      cleared++;
      award(g, POINTS[e.kind] ?? 100);
      explode(g, e.x, e.y, "#b6fff0", 0.8);
    }
  }
  for (const c of g.charges)
    if (c.y < SEA_Y) {
      c.dead = true;
      burst(g, c.x, c.y, "#ffe0b0", 10);
    }
  notice(g, cleared ? `Trident pulse! ${cleared} ship${cleared === 1 ? "" : "s"} destroyed.` : "Trident pulse fired.");
  return true;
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
function beginDive(g, e, from) {
  const b = targetFor(g, e);
  if (!b) return false;
  e.target = b.id;
  e.state = "diving";
  e.vy = 110;
  if (from) Object.assign(e, { x: from.x, y: from.y + 30 });
  emit(g, "dive");
  return true;
}
function crossed(before, after, x) {
  return (before - x) * (after - x) <= 0;
}
function updateDiver(g, e, dt) {
  const b = g.city.find((b) => b.id === e.target && b.alive) ?? targetFor(g, e);
  const tx = b ? b.x : e.x;
  e.vy = Math.min(560, e.vy + 650 * dt) * (e.y > SEA_Y ? 0.985 : 1);
  e.y += e.vy * dt;
  e.x += (tx - e.x) * Math.min(1, dt * 2.5);
  const dome = fieldY(e.x);
  if (shieldActive(g) && dome !== null && e.y >= dome) {
    e.alive = false;
    hitField(g, e.x, dome, 40);
    explode(g, e.x, dome, "#ffc8a0", 1);
    return;
  }
  if (e.y >= SEA_Y && !e.splashed) {
    e.splashed = true;
    g.splashes.push({ x: e.x, life: 0.7, max: 0.7, size: 1.4 });
  }
  if (!b || e.y >= b.y - b.h * 0.5) {
    e.alive = false;
    if (b) destroyInstallation(g, b.id);
    explode(g, e.x, e.y, "#ffc8a0", 1);
    burst(g, e.x, e.y, "#cfe9f2", 14, "bubble");
  }
}
function updateEnemy(g, e, dt) {
  if (!e.alive) return;
  e.hit = Math.max(0, (e.hit ?? 0) - dt);
  if (e.state === "diving") return updateDiver(g, e, dt);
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
  if (e.kind === "mother") {
    // Crosses once along the top lane, launching lancers at the city.
    e.launchIn -= dt;
    if (e.launchIn <= 0 && e.x > 80 && e.x < W - 80) {
      e.launchIn = g.difficulty === "hard" ? 2.6 : 3.4;
      const lancer = {
        id: g.attackId++,
        kind: "lancer",
        x: e.x,
        y: e.y + 30,
        lane: 1,
        dir: e.dir,
        speed: 0,
        rx: SIZE.lancer[0],
        ry: SIZE.lancer[1],
        hp: 1,
        hit: 0,
        state: "flying",
        alive: true,
        launched: true,
      };
      if (beginDive(g, lancer)) g.enemies.push(lancer);
    }
    if ((e.dir > 0 && e.x > W + 170) || (e.dir < 0 && e.x < -170)) e.alive = false;
    return;
  }
  if (e.state === "flying" && e.lane >= 1) {
    if (e.kind === "lancer") {
      const b = targetFor(g, e);
      if (b && crossed(before, e.x, b.x)) {
        beginDive(g, e);
        return;
      }
    }
    if (e.kind === "layer") {
      // Drops a depth charge over each installation it passes, a few per run.
      e.dropIn = Math.max(0, e.dropIn - dt);
      const over = g.city.find((b) => b.alive && crossed(before, e.x, b.x));
      if (over && e.dropIn <= 0 && e.drops < (g.difficulty === "hard" ? 3 : 2)) {
        e.drops++;
        e.dropIn = 0.9;
        g.charges.push({ x: e.x, y: e.y + 14, vy: 150, target: over.id, sway: g.random() * 6 });
        emit(g, "drop");
      }
    }
  }
  if (e.lane === 3 && e.state === "flying" && e.kind !== "lancer") {
    const b = targetFor(g, e);
    if (b && (crossed(before, e.x, b.x) || Math.abs(e.x - b.x) < 9))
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
function updateCharges(g, dt) {
  for (const c of g.charges) {
    if (c.dead) continue;
    const air = c.y < SEA_Y;
    c.y += c.vy * dt;
    if (air && c.y >= SEA_Y) {
      // Slows sharply on entering the water, then sinks with a gentle sway.
      c.vy = 55;
      g.splashes.push({ x: c.x, life: 0.6, max: 0.6, size: 1 });
      emit(g, "splash");
    }
    if (!air) c.x += Math.sin(g.time * 2.5 + c.sway) * 12 * dt;
    const dome = fieldY(c.x);
    if (air && shieldActive(g) && dome !== null && c.y >= dome) {
      c.dead = true;
      hitField(g, c.x, dome, 30);
      explode(g, c.x, dome, "#ffd8a6", 0.8);
      continue;
    }
    const b = g.city.find((b) => b.id === c.target);
    if (c.y >= (b ? b.y - b.h * 0.55 : H - 40)) {
      c.dead = true;
      if (b?.alive) destroyInstallation(g, b.id);
      burst(g, c.x, c.y, "#ffd8a6", 18);
      burst(g, c.x, c.y, "#cfe9f2", 18, "bubble");
      g.shake = Math.max(g.shake, 0.25);
      emit(g, "depthBlast");
    }
  }
  g.charges = g.charges.filter((c) => !c.dead);
}
export function step(g, input = {}, dt = 1 / 120) {
  g.events = [];
  g.time += dt;
  g.phaseTime += dt;
  g.shake = Math.max(0, g.shake - dt);
  g.shockwave = Math.max(0, g.shockwave - dt);
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  g.pulseFx = Math.max(0, g.pulseFx - dt * 1.4);
  g.lightning = Math.max(0, g.lightning - dt);
  for (const post in g.muzzle) g.muzzle[post] = Math.max(0, g.muzzle[post] - dt);
  for (const p of g.particles) {
    const above = p.y < SEA_Y;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (p.kind === "bubble") {
      p.vy = Math.max(-70, p.vy - 90 * dt);
      p.vx *= Math.exp(-dt * 2);
      if (p.y < SEA_Y) p.life = 0;
    } else if (p.kind === "debris") {
      p.vy += (p.y > SEA_Y ? 20 : 260) * dt;
      if (p.y > SEA_Y) {
        p.vx *= Math.exp(-dt * 3);
        p.vy = Math.min(p.vy, 40);
      }
      if (above && p.y >= SEA_Y) g.splashes.push({ x: p.x, life: 0.4, max: 0.4, size: 0.5 });
    } else p.vy += p.y > SEA_Y ? -30 * dt : 35 * dt;
    p.life -= dt;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.particles.length > 700) g.particles.splice(0, g.particles.length - 700);
  for (const s of g.splashes) s.life -= dt;
  g.splashes = g.splashes.filter((s) => s.life > 0);
  for (const r of g.ripples) r.life -= dt;
  g.ripples = g.ripples.filter((r) => r.life > 0);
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
      e.x += e.dir * (e.speed || 300) * dt;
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
      g.motherSpawned = false;
      g.storm = g.wave % 4 === 0;
      g.lightningIn = 2 + g.random() * 3;
      notice(
        g,
        g.wave % 3 === 0
          ? `Wave ${g.wave}. A mothership is on its way.`
          : g.storm
            ? `Wave ${g.wave}. A storm rolls in over the sea.`
            : `Wave ${g.wave}. Watch for the Bandit bomber.`,
      );
    }
    return;
  }
  for (const post of Object.keys(g.cooldowns))
    g.cooldowns[post] = Math.max(0, g.cooldowns[post] - dt);
  g.globalCooldown = Math.max(0, g.globalCooldown - dt);
  // The field recharges while the Acropolis stands; a collapsed field must reach half charge.
  if (g.city[0].alive) {
    g.field = Math.min(100, g.field + (g.fieldDown ? 10 : 4) * dt);
    if (g.fieldDown && g.field >= 50) {
      g.fieldDown = false;
      emit(g, "fieldUp");
      notice(g, "The field is back online.");
    }
  }
  if (g.storm) {
    g.lightningIn -= dt;
    if (g.lightningIn <= 0) {
      g.lightning = 0.35;
      g.lightningX = 100 + g.random() * 1000;
      g.lightningIn = 4 + g.random() * 6;
      emit(g, "thunder");
    }
  }
  if (g.mode === "coop") {
    if (input.left) fire(g, "left");
    if (input.right) fire(g, "right");
  } else if (input.fire) fire(g, input.post || "center");
  if (input.pulse) firePulse(g);
  if (g.wave % 3 === 0 && !g.motherSpawned && g.spawned >= Math.floor(g.quota / 2))
    spawnMother(g);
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
        s.hit = true;
        hitEnemy(g, e, s.post);
        break;
      }
    // Falling depth charges can be shot before they reach the water.
    if (s.life > 0)
      for (const c of g.charges)
        if (!c.dead && c.y < SEA_Y && Math.abs(c.x - s.x) < 12 && Math.abs(c.y - s.y) < 14) {
          c.dead = true;
          s.life = 0;
          s.hit = true;
          g.hits++;
          g.chain++;
          award(g, 50 * multiplier(g));
          burst(g, c.x, c.y, "#ffe0b0", 14);
          emit(g, "enemyDown");
          break;
        }
    if (s.y < 72 || s.x < -20 || s.x > W + 20) s.life = 0;
    // A shot that never connects breaks the accuracy chain.
    if (s.life <= 0 && !s.hit && g.chain > 0) {
      g.chain = 0;
      emit(g, "chainLost");
    }
  }
  g.shots = g.shots.filter((s) => s.life > 0);
  for (const e of g.enemies) {
    updateEnemy(g, e, dt);
    if (g.phase !== "playing") return;
  }
  g.enemies = g.enemies.filter((e) => e.alive);
  updateCharges(g, dt);
  if (g.phase !== "playing") return;
  if (
    g.spawned >= g.quota &&
    !g.enemies.length &&
    !g.charges.length &&
    (g.wave % 3 !== 0 || g.motherSpawned)
  )
    finishWave(g);
}
