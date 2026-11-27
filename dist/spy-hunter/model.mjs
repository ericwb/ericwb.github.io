export const W = 1200,
  H = 800,
  PY = 594;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const smooth = (u) => u * u * (3 - 2 * u);

// A mission is six themed sectors of highway, ending in an armored command rig.
export const SECTOR = 14000,
  SECTORS = 6,
  MISSION = SECTOR * SECTORS,
  BOSS_AT = 3000, // local distance into the last sector where the boss joins
  WATER_LEN = 11500; // the boat route, about half a minute of water
export const THEMES = [
  { id: "forest", name: "PINE RIDGE" },
  { id: "river", name: "RIVER CROSSING" },
  { id: "desert", name: "RED MESA" },
  { id: "city", name: "HARBOR CITY" },
  { id: "snow", name: "GLACIER PASS" },
  { id: "coast", name: "COAST HIGHWAY" },
];
const RAMP = 450;
// Road layouts by local sector distance. Mission 1 uses the first layout of each
// theme; later missions shuffle the sector order and rotate through the others.
// Bridges and tunnels have walls; narrow sections are works, rock or snowbanks;
// medians and forks divide the carriageways.
export const FEATURE_SETS = {
  forest: [
    [{ type: "narrow", from: 8200, to: 10400, style: "works" }],
    [
      { type: "fork", from: 2500, to: 6500 },
      { type: "narrow", from: 9500, to: 11800, style: "works" },
    ],
    [
      { type: "bridge", from: 3800, to: 5400 },
      { type: "fork", from: 8000, to: 12200 },
    ],
  ],
  river: [
    [{ type: "bridge", from: 10400, to: 12700 }],
    [
      { type: "narrow", from: 1200, to: 3400, style: "works" },
      { type: "bridge", from: 10200, to: 11400 },
      { type: "bridge", from: 12400, to: 13300 },
    ],
    [
      { type: "fork", from: 600, to: 3700 },
      { type: "bridge", from: 10300, to: 13000 },
    ],
  ],
  desert: [
    [
      { type: "narrow", from: 2600, to: 5600, style: "works" },
      { type: "narrow", from: 9000, to: 11400, style: "mesa" },
    ],
    [
      { type: "narrow", from: 1500, to: 4000, style: "mesa" },
      { type: "fork", from: 5600, to: 9000 },
      { type: "narrow", from: 10400, to: 12600, style: "works" },
    ],
    [
      { type: "narrow", from: 3500, to: 7000, style: "works" },
      { type: "narrow", from: 9000, to: 12800, style: "mesa" },
    ],
  ],
  city: [
    [
      { type: "median", from: 1200, to: 6600 },
      { type: "tunnel", from: 8200, to: 11800 },
    ],
    [
      { type: "tunnel", from: 1400, to: 4600 },
      { type: "median", from: 6000, to: 12400 },
    ],
    [
      { type: "median", from: 800, to: 4200 },
      { type: "tunnel", from: 5200, to: 8000 },
      { type: "fork", from: 9200, to: 12800 },
    ],
  ],
  snow: [
    [
      { type: "ice", from: 2200, to: 4800 },
      { type: "narrow", from: 6200, to: 8300, style: "banks" },
      { type: "ice", from: 9600, to: 12300 },
    ],
    [
      { type: "narrow", from: 1500, to: 3600, style: "banks" },
      { type: "tunnel", from: 5000, to: 7600 },
      { type: "ice", from: 9000, to: 12600 },
    ],
    [
      { type: "ice", from: 1200, to: 3600 },
      { type: "fork", from: 5000, to: 8500 },
      { type: "narrow", from: 10000, to: 12200, style: "banks" },
    ],
  ],
  coast: [
    [{ type: "bridge", from: 700, to: 2300 }],
    [{ type: "fork", from: 400, to: 2500 }],
    [{ type: "narrow", from: 500, to: 2400, style: "works" }],
  ],
};
function seeded(seed) {
  let x = seed >>> 0 || 1;
  return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const orders = new Map();
export function sectorOrder(mission) {
  if (mission <= 1) return [0, 1, 2, 3, 4, 5];
  if (!orders.has(mission)) {
    const r = seeded(mission * 7919 + 17),
      a = [0, 1, 2, 3, 4];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    orders.set(mission, [...a, 5]); // the coast and its command rig always close a mission
  }
  return orders.get(mission);
}
export function sectorAt(z) {
  const zz = Math.max(0, z),
    s = Math.floor(zz / SECTOR),
    mission = Math.floor(zz / MISSION) + 1;
  return {
    absolute: s,
    index: s % SECTORS,
    local: zz - s * SECTOR,
    mission,
    theme: sectorOrder(mission)[s % SECTORS],
  };
}
export function themeAt(z) {
  return THEMES[sectorAt(z).theme];
}
export function sectorFeatures(z) {
  const s = sectorAt(z),
    sets = FEATURE_SETS[THEMES[s.theme].id];
  return sets[(s.mission - 1) % sets.length];
}
export function gateFor(mission) {
  return (mission - 1) * MISSION + sectorOrder(mission).indexOf(1) * SECTOR + 5200;
}
// Weather: mission 1 is fixed; later missions draw from each theme's options.
const WEATHER = {
  forest: ["rain", "fog", "dusk", "clear"],
  river: ["rain", "clear", "fog", "dusk"],
  desert: ["dust", "clear", "dusk", "night"],
  city: ["night", "rain-night", "night"],
  snow: ["snow", "fog", "snow-night"],
  coast: ["sunset", "rain", "night"],
};
export function weatherAt(z) {
  const s = sectorAt(z),
    id = THEMES[s.theme].id;
  if (s.mission <= 1)
    return { city: "night", snow: "snow", coast: "sunset" }[id] ?? "clear";
  const list = WEATHER[id];
  return list[Math.floor(seeded(s.mission * 131 + s.theme * 7)() * list.length)];
}
export function featureAt(z) {
  const { local } = sectorAt(z);
  for (const f of sectorFeatures(z)) {
    if (local <= f.from - RAMP || local >= f.to + RAMP) continue;
    const k = smooth(
      clamp(Math.min(local - (f.from - RAMP), f.to + RAMP - local) / RAMP, 0, 1),
    );
    return { ...f, k, inside: local >= f.from && local <= f.to };
  }
  return null;
}
export function road(z, water = false) {
  const x = 600 + Math.sin(z * 0.0009) * 84 + Math.sin(z * 0.0021) * 38;
  if (water) return { x, width: 530, median: 0 };
  const base = 628 + Math.sin(z * 0.0005) * 28,
    f = featureAt(z);
  const r = { x, width: base, median: 0 };
  if (!f) return r;
  const to = (target) => base + (target - base) * f.k;
  if (f.type === "bridge") {
    r.width = to(410);
    r.walls = f.inside;
    r.bridge = f.k;
  } else if (f.type === "narrow") {
    r.width = to(390);
    r.narrow = f.k;
    r.style = f.style;
  } else if (f.type === "median") {
    r.width = to(850);
    r.median = 66 * f.k;
  } else if (f.type === "tunnel") {
    r.width = to(560);
    r.walls = f.inside;
    r.tunnel = f.k;
  } else if (f.type === "fork") {
    r.width = to(940);
    r.median = 200 * f.k;
    r.fork = f.k;
  } else if (f.type === "ice") r.ice = f.k;
  return r;
}
// Lane centre, kept inside narrowed roads and outside the city median.
export function laneX(r, lane) {
  const lim = r.width / 2 - 32;
  let off = clamp((lane * r.width) / 4, -lim, lim);
  if (r.median) {
    const m = r.median + 32;
    if (Math.abs(off) < m) off = Math.sign(off || 1) * m;
  }
  return r.x + off;
}
function rand(g) {
  g.seed = (Math.imul(g.seed, 1664525) + 1013904223) >>> 0;
  return g.seed / 4294967296;
}
const config = {
  practice: { density: 3.1, damage: 0.65, attack: 1.4, boss: 0.7 },
  normal: { density: 2.45, damage: 1, attack: 1, boss: 1 },
  hard: { density: 1.9, damage: 1.2, attack: 0.8, boss: 1.3 },
};
export const CIVILIANS = ["sedan", "wagon", "bike", "hauler"];
const SIZE = {
  bike: [20, 55],
  rider: [22, 58],
  bully: [47, 86],
  enforcer: [40, 108],
  wagon: [40, 91],
  hauler: [50, 168],
  layer: [50, 124],
};
const HP = { bully: 99, enforcer: 4, layer: 7, hauler: 6, rider: 1 };
const POINTS = { bully: 200, enforcer: 250, layer: 350, rider: 150 };
// Spawn table per sector theme: civilians share, then hostile weights.
const MIX = {
  forest: [0.45, { switchblade: 3, enforcer: 2, bully: 2, rider: 2 }],
  river: [0.45, { switchblade: 3, enforcer: 2, bully: 2, rider: 1 }],
  desert: [0.35, { switchblade: 2, enforcer: 2, bully: 1, rider: 2, layer: 3 }],
  city: [0.55, { switchblade: 2, enforcer: 3, rider: 3, bully: 1 }],
  snow: [0.38, { switchblade: 2, enforcer: 2, bully: 4, layer: 2 }],
  coast: [0.45, { switchblade: 3, enforcer: 2, bully: 2, rider: 2, layer: 1 }],
};
export function branchAt(gz, z) {
  if (z < gz - 700 || z > gz + 100) return null;
  const u = clamp((z - (gz - 700)) / 700, 0, 1),
    from = road(gz - 700),
    to = road(gz),
    a = from.x + from.width / 2 - 55,
    b = to.x + to.width / 2 + 105;
  return { x: a + (b - a) * (u * u * (3 - 2 * u)), width: 178 };
}
export function branch(g, z) {
  return g.route === "water" ? null : branchAt(g.gateZ, z);
}
// The boat route occupies [waterFrom, waterUntil) once taken.
export function waterAt(g, z) {
  return g.waterFrom != null && z >= g.waterFrom && z < g.waterUntil;
}
export function onRoute(g, x, z) {
  const r = road(z, g.route === "water"),
    b = branch(g, z),
    off = Math.abs(x - r.x);
  return (
    (off < r.width / 2 - 13 && (!r.median || off > r.median + 6)) ||
    (!!b && Math.abs(x - b.x) < b.width / 2 - 12)
  );
}
export function createGame({ seed = 1983, difficulty = "normal" } = {}) {
  const r = road(0);
  return {
    seed: seed >>> 0,
    difficulty,
    config: config[difficulty] ?? config.normal,
    state: "playing",
    resumeState: "playing",
    time: 0,
    distance: 0,
    score: 0,
    scoreFloat: 0,
    scoreLock: 0,
    grace: 90,
    lives: 3,
    extraAt: 10000,
    route: "road",
    waterUntil: 0,
    gateZ: gateFor(1),
    waterFrom: null,
    encounters: {},
    level: 1,
    mission: 1,
    sector: 0,
    heat: 1,
    player: {
      x: r.x + 78,
      vx: 0,
      a: 0,
      speed: 320,
      health: 100,
      invulnerable: 2,
      hitFlash: 0,
      stun: 0,
      oil: 3,
      smoke: 3,
      missiles: 2,
      gun: 1,
      braking: false,
      slide: 0,
      blowout: 0,
      blowSide: 0,
      spin: 0,
    },
    vehicles: [],
    shots: [],
    hazards: [],
    bombs: [],
    particles: [],
    decals: [],
    popups: [],
    skids: [],
    helicopter: null,
    boss: null,
    bossDone: 0,
    van: null,
    spawnIn: 2.6,
    heliIn: 18,
    vanAuto: 11,
    callIn: 0,
    fireIn: 0,
    specialIn: 0,
    combo: 0,
    comboTime: 0,
    held: {},
    events: [],
    notice: "INTERCEPTOR ONLINE · BLUE VEHICLES ARE HOSTILE",
    noticeTime: 4,
    banner: {
      title: THEMES[0].name,
      sub: "MISSION 1 · SECTOR 1 OF 6",
      time: 4,
    },
    result: null,
    shake: 0,
    flash: 0,
    kills: 0,
    civilians: 0,
    missionKills: 0,
    missionCivilians: 0,
    id: 0,
  };
}
function notice(g, text, time = 2.5) {
  g.notice = text;
  g.noticeTime = time;
}
function popup(g, x, z, text, color = "#ffe4a6") {
  g.popups.push({ x, z, text, color, life: 1.3 });
}
function award(g, points) {
  if (g.scoreLock > 0) return 0;
  g.score += points;
  if (g.score >= g.extraAt) {
    g.lives++;
    g.extraAt += 20000;
    notice(g, "EXTRA INTERCEPTOR IN RESERVE");
    g.events.push("extra");
  }
  return points;
}
function burst(g, x, z, color = "#ffd19a", count = 20, power = 170, kind) {
  for (let i = 0; i < count; i++) {
    const a = rand(g) * Math.PI * 2,
      v = power * (0.2 + rand(g) * 0.8);
    g.particles.push({
      kind: kind ?? "chip",
      x,
      z,
      vx: Math.cos(a) * v,
      vz: Math.sin(a) * v,
      life: 0.4 + rand(g) * 0.7,
      max: 1.1,
      size: 2 + rand(g) * 5,
      spin: rand(g) * 6,
      color,
    });
  }
}
// A layered explosion: flash, fireballs, lingering smoke, sparks, debris and a scorch.
export function explode(g, x, z, scale = 1, debris = "#3c4a52") {
  g.flash = Math.max(g.flash, 0.18 * scale);
  for (let i = 0; i < 7 * scale; i++) {
    const a = rand(g) * Math.PI * 2,
      v = 40 + rand(g) * 90 * scale,
      life = 0.45 + rand(g) * 0.45;
    g.particles.push({
      kind: "fire",
      x: x + Math.cos(a) * 10 * scale,
      z: z + Math.sin(a) * 10 * scale,
      vx: Math.cos(a) * v,
      vz: Math.sin(a) * v,
      life,
      max: life,
      size: (16 + rand(g) * 18) * Math.sqrt(scale),
    });
  }
  for (let i = 0; i < 7 * scale; i++) {
    const a = rand(g) * Math.PI * 2,
      v = 20 + rand(g) * 50,
      life = 1.3 + rand(g) * 1.4;
    g.particles.push({
      kind: "smoke",
      x,
      z,
      vx: Math.cos(a) * v,
      vz: Math.sin(a) * v,
      life,
      max: life,
      size: (14 + rand(g) * 16) * Math.sqrt(scale),
    });
  }
  burst(g, x, z, "#fff2c4", 10 * scale, 380, "spark");
  burst(g, x, z, debris, 9 * scale, 260, "chip");
  if (g.route === "road")
    g.decals.push({ x, z, r: 30 * Math.sqrt(scale), seed: ++g.id });
  else burst(g, x, z, "#d9f2ec", 14 * scale, 220, "splash");
}
function kill(g, points, x, z) {
  g.comboTime > 0 ? g.combo++ : (g.combo = 1);
  g.comboTime = 3;
  const mult = Math.min(4, g.combo),
    got = award(g, points * mult);
  if (got)
    popup(
      g,
      x,
      z,
      mult > 1 ? `+${got} ×${mult}` : `+${got}`,
      mult > 1 ? "#ffc07a" : "#ffe4a6",
    );
  g.kills++;
  g.missionKills++;
}
export function wreckVehicle(g, v, byPlayer = true) {
  if (v.dead) return;
  v.dead = true;
  explode(
    g,
    v.x,
    v.z,
    v.kind === "hauler" || v.kind === "layer" ? 1.5 : v.kind === "bike" || v.kind === "rider" ? 0.6 : 1,
    v.enemy ? "#2c4568" : "#6b5d4c",
  );
  g.events.push("explosion");
  if (!byPlayer) return;
  if (v.enemy) kill(g, POINTS[v.kind] ?? 100, v.x, v.z);
  else {
    g.civilians++;
    g.missionCivilians++;
    g.score = Math.max(0, g.score - 150);
    g.scoreLock = 5;
    g.combo = 0;
    g.comboTime = 0;
    popup(g, v.x, v.z, "-150 CIVILIAN", "#ff9a7a");
    notice(g, "CIVILIAN HIT · SCORING SUSPENDED 5s", 5);
    g.events.push("civilian");
  }
}
export function damage(g, amount) {
  const p = g.player;
  if (g.state !== "playing" || p.invulnerable > 0) return;
  p.health = Math.max(0, p.health - amount * g.config.damage);
  p.hitFlash = 0.35;
  p.invulnerable = 0.42;
  g.shake = Math.max(g.shake, 0.45);
  g.events.push("hit");
  if (p.health <= 0) {
    g.state = "crashing";
    g.crashTime = 2.1;
    g.shake = 1;
    // A shredded tire spins the car off the road before it burns; anything
    // else is an immediate blast.
    g.crashKind = p.blowout > 0 ? "spin" : "blast";
    g.crashBoom = g.crashKind === "blast";
    p.vx = g.crashKind === "spin" ? p.blowSide * 300 : (Math.random() - 0.5) * 120;
    p.spin = g.crashKind === "spin" ? p.blowSide * 9 : (Math.random() - 0.5) * 5;
    p.blowout = 0;
    if (g.crashBoom) explode(g, p.x, g.distance, 2.2, "#d8dcd0");
    g.events.push("crash");
    p.gun = Math.max(1, p.gun - 1);
    g.combo = 0;
    if (g.grace <= 0) g.lives--;
    notice(
      g,
      g.grace > 0
        ? "INTERCEPTOR LOST · FREE REPLACEMENT"
        : g.lives > 0
          ? "INTERCEPTOR LOST · DEPLOYING RESERVE"
          : "SIGNAL LOST · NO RESERVES",
      3,
    );
  }
}
function wipeout(g, message) {
  const p = g.player;
  p.invulnerable = 0;
  damage(g, 1e6);
  notice(g, message, 3);
}
export function callVan(g) {
  if (
    g.state !== "playing" ||
    g.route === "water" ||
    g.van ||
    g.callIn > 0 ||
    g.boss
  )
    return false;
  let z = g.distance + 540;
  for (const tryZ of [PY + 160, PY + 320, PY + 480, PY + 640]) {
    z = g.distance + tryZ;
    const x = laneX(road(z), 0.5);
    if (!g.vehicles.some((u) => !u.dead && Math.abs(u.x - x) < u.width / 2 + VAN_HALF + 10 && u.z + u.length / 2 > z - VAN_REAR - 30 && u.z - u.length / 2 < z + VAN_FRONT + 30))
      break;
  }
  g.van = { x: laneX(road(z), 0.5), z, speed: 260, status: "approach", age: 0, wait: 0 };
  g.callIn = 32;
  notice(g, "WEAPONS TRUCK AHEAD · ALIGN WITH ITS REAR RAMP", 4);
  g.events.push("truck");
  return true;
}
function airTarget(g) {
  if (g.helicopter && !g.helicopter.dead && !g.helicopter.dying)
    return g.helicopter;
  if (g.boss && !g.boss.escaping) return g.boss;
  return null;
}
export function useWeapon(g, weapon) {
  const p = g.player;
  if (g.state !== "playing" || g.specialIn > 0) return false;
  if (weapon === "missile") {
    const target = airTarget(g);
    if (p.missiles <= 0 || !target) {
      notice(
        g,
        !target ? "NO TARGET · SAVE YOUR MISSILES" : "MISSILE RACK EMPTY",
        1.4,
      );
      return false;
    }
    p.missiles--;
    g.shots.push({
      kind: "missile",
      x: p.x,
      z: g.distance + 55,
      vx: 0,
      vz: 700,
      life: 3,
    });
    g.events.push("missile");
  } else {
    if (p[weapon] <= 0) {
      notice(g, "EMPTY · CALL THE WEAPONS TRUCK", 1.5);
      return false;
    }
    p[weapon]--;
    const kind =
      weapon === "oil" ? (g.route === "water" ? "flame" : "oil") : "smoke";
    g.hazards.push({
      kind,
      x: p.x,
      z: g.distance - 65,
      age: 0,
      life: kind === "smoke" ? 6.5 : kind === "flame" ? 1.2 : 8,
      id: ++g.id,
      // the smoke screen pours out of the exhaust for a moment, fanning wide
      ...(kind === "smoke" ? { cells: [], emit: 1.6, puffIn: 0 } : {}),
    });
    g.events.push(kind);
  }
  g.specialIn = 0.35;
  return true;
}
export function spawnVehicle(g, kind, options = {}) {
  const water = g.route === "water",
    enemy = !CIVILIANS.includes(kind),
    behind = options.behind ?? (kind === "rider" || (enemy && kind !== "layer" && rand(g) < 0.35)),
    z = options.z ?? g.distance + (behind ? -280 : 700),
    lane = options.lane ?? [-1.5, -0.5, 0.5, 1.5][Math.floor(rand(g) * 4)],
    r = road(z, water),
    [width, length] = SIZE[kind] ?? [40, 82];
  const v = {
    id: ++g.id,
    kind,
    enemy,
    x: options.x ?? laneX(r, lane),
    z,
    lane,
    speed: enemy
      ? kind === "rider"
        ? g.player.speed + 160
        : kind === "layer"
          ? g.player.speed - 40
          : 350
      : kind === "bike"
        ? 260
        : kind === "hauler"
          ? 205
          : 220 + rand(g) * 55,
    vx: 0,
    width,
    length,
    hp: HP[kind] ?? 2,
    age: 0,
    a: 0,
    fireIn: 2 + rand(g) * 2,
    charge: 0,
    confused: 0,
    rammed: 0,
    contact: 0,
    phase: rand(g) * 6,
    paint: Math.floor(rand(g) * 6),
    dead: false,
    oncoming: false,
  };
  // Divided roads carry oncoming traffic on the left; undivided roads are one-way.
  if (r.median > 30 && v.x < r.x && !options.x) {
    if (enemy) {
      v.lane = Math.abs(lane);
      v.x = laneX(r, v.lane);
    } else if (!water) {
      v.oncoming = true;
      v.speed = -(150 + rand(g) * 60);
    }
  }
  Object.assign(v, options);
  g.vehicles.push(v);
  if (v.enemy && v.z < g.distance && g.noticeTime < 1)
    notice(
      g,
      kind === "rider"
        ? "RIDER CLOSING FROM BEHIND · DROP OIL"
        : "HOSTILE CLOSING FROM BEHIND · Z OIL / X SMOKE",
      3,
    );
  return v;
}
function pick(g, weights) {
  let total = 0;
  for (const k in weights) total += weights[k];
  let roll = rand(g) * total;
  for (const k in weights) if ((roll -= weights[k]) < 0) return k;
  return Object.keys(weights)[0];
}
function traffic(g) {
  if (g.vehicles.filter((v) => !v.dead).length >= 11) return;
  const water = g.route === "water",
    theme = themeAt(g.distance + 700).id,
    [share, hostile] = MIX[theme];
  let kind;
  if (water) {
    // the waterway gets busier with torpedo boats the further you go
    const into = g.waterFrom != null ? (g.distance - g.waterFrom) / WATER_LEN : 0;
    kind = rand(g) < 0.5 - into * 0.2 ? "barrel" : "torpedo";
  }
  else if (g.time < 7 || g.boss || rand(g) < share) {
    const roll = rand(g);
    kind = roll < 0.12 ? "hauler" : ["sedan", "wagon", "bike"][Math.floor(rand(g) * 3)];
  } else {
    kind = pick(g, hostile);
    if (kind === "layer" && g.vehicles.some((v) => v.kind === "layer" && !v.dead))
      kind = "switchblade";
  }
  let lane = [-1.5, -0.5, 0.5, 1.5][Math.floor(rand(g) * 4)];
  const z = g.distance + 690;
  for (let i = 0; i < 4; i++) {
    const x = laneX(road(z, water), lane);
    if (
      !g.vehicles.some((v) => Math.abs(v.z - z) < 190 && Math.abs(v.x - x) < 80)
    )
      break;
    lane = [-1.5, -0.5, 0.5, 1.5][i];
  }
  spawnVehicle(g, kind, { lane });
}
function transform(g, water) {
  g.state = "transforming";
  g.transform = {
    age: 0,
    fromX: g.player.x,
    toX: water ? road(g.distance + 300, true).x + 70 : laneX(road(g.distance + 330), 0.5),
    water,
  };
  g.route = water ? "water" : "road";
  g.vehicles = [];
  g.bombs = [];
  g.shots = [];
  g.hazards = [];
  g.van = null;
  g.helicopter = null;
  g.player.invulnerable = 3;
  g.player.blowout = 0;
  burst(g, g.player.x, g.distance + 30, "#e4f6f2", 26, 220, "splash");
  notice(
    g,
    water
      ? "BOATHOUSE · INTERCEPTOR → SPEEDBOAT"
      : "DOCKSIDE · SPEEDBOAT → INTERCEPTOR",
    3,
  );
  g.events.push("transform");
}
function hitSegment(s, x0, z0, x, z, rx, rz) {
  const dx = s.x - x0,
    dz = s.z - z0;
  let lo = 0,
    hi = 1;
  for (const [at, d, target, r] of [
    [x0, dx, x, rx],
    [z0, dz, z, rz],
  ]) {
    if (Math.abs(d) < 0.00001) {
      if (Math.abs(at - target) > r) return false;
    } else {
      const a = (target - r - at) / d,
        b = (target + r - at) / d;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
      if (lo > hi) return false;
    }
  }
  return true;
}
function updateEffects(g, dt) {
  for (const p of g.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.z += p.vz * dt;
    const drag = p.kind === "smoke" ? 1.4 : p.kind === "fire" ? 3 : 2;
    p.vx *= Math.exp(-dt * drag);
    p.vz *= Math.exp(-dt * drag);
    if (p.kind === "smoke") p.size += dt * 16;
    if (p.spin) p.spin += dt * 8;
  }
  g.particles = g.particles.filter((p) => p.life > 0);
  if (g.particles.length > 900) g.particles.splice(0, g.particles.length - 900);
  for (const p of g.popups) {
    p.life -= dt;
    p.z += 90 * dt;
  }
  g.popups = g.popups.filter((p) => p.life > 0);
  g.decals = g.decals.filter((d) => g.distance - d.z < 900);
  g.skids = g.skids.filter((s) => g.distance - s.z < 900);
  if (g.skids.length > 400) g.skids.splice(0, g.skids.length - 400);
  g.shake = Math.max(0, g.shake - dt * 2);
  g.flash = Math.max(0, g.flash - dt * 1.6);
}
// The supply truck's footprint: trailer rear edge to tractor bumper.
export const VAN_WINDOW = 9; // seconds the truck waits for you before leaving
export const VAN_REAR = 82,
  VAN_FRONT = 137,
  VAN_HALF = 38;
// The truck is solid: it brakes behind slower traffic and shoves cars aside.
function vanSolid(g) {
  const v = g.van;
  if (!v) return;
  const mid = v.z + (VAN_FRONT - VAN_REAR) / 2,
    half = (VAN_FRONT + VAN_REAR) / 2;
  for (const u of g.vehicles) {
    if (u.dead) continue;
    const [uxh, uzh] = ext(u),
      ox = uxh + VAN_HALF - Math.abs(u.x - v.x),
      oz = uzh + half - Math.abs(u.z - mid);
    if (ox <= 0 || oz <= 0) continue;
    if (oz < ox) {
      if (u.z > mid) {
        // something in front of the cab: the truck backs off and slows
        v.z -= oz;
        v.speed = Math.min(v.speed, Math.max(120, u.speed));
      } else {
        u.z -= oz;
        if (u.speed > v.speed) u.speed = v.speed;
      }
    } else {
      const d = Math.sign(u.x - v.x || u.id % 2 || -1);
      u.x += d * ox;
      u.vx = d * 60;
      u.rammed = Math.max(u.rammed, 0.25);
    }
  }
}
// The player's car can't pass through the truck: only the rear ramp lets it in
// (handled by the docking check before this runs).
function playerVsVan(g) {
  const v = g.van,
    p = g.player;
  if (!v || g.state !== "playing") return;
  const mid = v.z + (VAN_FRONT - VAN_REAR) / 2,
    half = (VAN_FRONT + VAN_REAR) / 2,
    dx = p.x - v.x,
    ox = 20 + VAN_HALF - Math.abs(dx),
    oz = 42 + half - Math.abs(g.distance - mid);
  if (ox <= 0 || oz <= 0) return;
  if (oz < ox) {
    if (g.distance < mid) {
      // nose into the back or the closed tail: stop behind it
      g.distance -= oz;
      p.speed = Math.min(p.speed, v.speed);
    } else {
      // the truck runs into the back of the player: it backs off
      v.z -= oz;
      v.speed = Math.min(v.speed, p.speed);
    }
  } else {
    p.x += Math.sign(dx || 1) * ox;
    p.vx = Math.sign(dx || 1) * Math.max(60, Math.abs(p.vx) * 0.4);
    p.speed = Math.min(p.speed, Math.max(v.speed, p.speed - 30));
  }
  if (p.invulnerable <= 0) {
    damage(g, 4);
    g.events.push("ram");
  }
}
// While the player is inside the truck, the rest of the traffic keeps driving.
function trafficDuringService(g, dt) {
  for (const v of g.vehicles) {
    if (v.dead) continue;
    const r = road(v.z);
    follow(g, v, r, dt);
    v.vx *= Math.exp(-dt * 3);
    v.x += v.vx * dt + (laneX(r, v.lane) - v.x) * Math.min(1, dt * 1.5);
    v.z += v.speed * dt;
  }
  separate(g, dt);
  vanSolid(g);
  g.vehicles = g.vehicles.filter((v) => !v.dead && v.z - g.distance > -350 && v.z - g.distance < 1200);
}
function updateVan(g, dt, oldZ) {
  const v = g.van;
  if (!v) return;
  const oldVanZ = v.z;
  v.age += dt;
  if (v.status === "approach" && g.state === "playing") {
    if (g.distance > v.z + 20) {
      // overtaken: it pulls off and drops away rather than tagging along
      v.status = "retiring";
      notice(g, "YOU PASSED THE WEAPONS TRUCK · IT'S PULLING OFF", 2.5);
    } else if ((v.wait ?? v.age) > VAN_WINDOW) {
      v.status = "departing";
      notice(g, "WEAPONS TRUCK LEAVING · CALL AGAIN LATER", 2.5);
      g.events.push("truck");
    }
  }
  const lead = (lane) => {
    const x = laneX(road(v.z), lane);
    let gap = 1e9,
      speed = 0;
    for (const u of g.vehicles) {
      if (u.dead || u.speed < 0 || Math.abs(u.x - x) > u.width / 2 + VAN_HALF + 6) continue;
      const d = u.z - u.length / 2 - (v.z + VAN_FRONT);
      if (d > -20 && d < gap) {
        gap = d;
        speed = u.speed;
      }
    }
    return { gap, speed };
  };
  v.lane ??= 0.5;
  if (v.status === "departing" && lead(v.lane).gap < 320) {
    // leaving in a hurry: swing into a clear lane rather than queueing
    for (const lane of [v.lane + 1, v.lane - 1, v.lane + 2, v.lane - 2])
      if (lane >= -1.5 && lane <= 1.5 && lead(lane).gap > 420) {
        v.lane = lane;
        break;
      }
  }
  // the pickup countdown only runs while the truck's tail is on screen; until
  // then it eases off so it drops into view rather than staying out of sight
  const onScreen = v.z - VAN_REAR - g.distance < PY - 30;
  if (v.status === "approach" && onScreen && v.wait != null) v.wait += dt;
  const cruise =
      v.status === "departing"
        ? 620
        : v.status === "retiring"
          ? 130
          : onScreen || v.wait == null
            ? 260
            : Math.min(260, g.player.speed - 80),
    ahead = lead(v.lane);
  let target = cruise;
  if (ahead.gap < 160) target = Math.min(target, Math.max(110, ahead.speed - (ahead.gap < 50 ? 40 : 0)));
  v.speed += (target - v.speed) * Math.min(1, dt * (target < v.speed ? 6 : v.status === "departing" ? 2.5 : 1.5));
  v.z += v.speed * dt;
  v.x += (laneX(road(v.z), v.lane) - v.x) * Math.min(1, dt * (v.status === "departing" ? 2 : 3));
  if (v.status === "departing" || v.status === "retiring") {
    playerVsVan(g);
    if (v.z - g.distance > 1000 || g.distance - v.z > 400) g.van = null;
    return;
  }
  if (g.state === "servicing") {
    // Drive up the ramp into the trailer, rearm inside, then roll back out.
    const e = 2.6 - g.serviceTime,
      inside = v.z - 24,
      ease = (u) => u * u * (3 - 2 * u);
    g.player.x = v.x;
    g.distance =
      e < 0.55
        ? g.serviceFrom + (inside - g.serviceFrom) * ease(clamp(e / 0.55, 0, 1))
        : g.serviceTime < 0.6
          ? inside + (v.z - 155 - inside) * ease(clamp((0.6 - g.serviceTime) / 0.6, 0, 1))
          : inside;
    g.serviceTime -= dt;
    if (g.serviceTime <= 0) {
      const p = g.player;
      p.x = v.x;
      g.distance = v.z - 155;
      p.speed = 270;
      p.health = 100;
      p.oil = 6;
      p.smoke = 5;
      p.missiles = 4;
      const upgraded = p.gun < 3;
      p.gun = Math.min(3, p.gun + 1);
      p.invulnerable = 2;
      g.state = "playing";
      v.status = "departing";
      award(g, 250);
      notice(
        g,
        upgraded
          ? `REARMED · GUNS UPGRADED TO LEVEL ${p.gun}`
          : "REARMED · OIL 6 · SMOKE 5 · MISSILES 4",
        3,
      );
      g.events.push("rearmed");
    }
    return;
  }
  const rear = v.z - VAN_REAR,
    oldRear = oldVanZ - VAN_REAR,
    front = g.distance + 42,
    oldFront = oldZ + 42;
  if (
    Math.abs(g.player.x - v.x) < 24 &&
    oldFront <= oldRear + 2 &&
    front >= rear &&
    g.player.speed > v.speed + 5
  ) {
    g.state = "servicing";
    g.serviceTime = 2.6;
    g.serviceFrom = v.z - 121;
    g.shots = [];
    g.bombs = [];
    notice(g, "WEAPONS TRUCK · REARMING", 3);
    g.events.push("dock");
    return;
  }
  playerVsVan(g);
  if (g.distance - v.z > 350) g.van = null;
}
export function spawnBoss(g) {
  const z = g.distance + 900,
    hp = Math.round(46 * g.config.boss * (1 + (g.mission - 1) * 0.35));
  g.boss = {
    x: road(z).x,
    z,
    speed: g.player.speed - 60,
    hp,
    maxHp: hp,
    age: 0,
    fireIn: 3.5,
    mineIn: 5,
    lungeIn: 9,
    lunge: 0,
    hit: 0,
    turret: 0,
    contact: 0,
    width: 74,
    length: 200,
    escaping: false,
    mission: g.mission,
  };
  g.van = null;
  notice(g, "COMMAND RIG AHEAD · SHOOT THE TURRET · C MISSILES HIT HARD", 4.5);
  g.events.push("boss");
}
function hurtBoss(g, amount, x, z) {
  const b = g.boss;
  if (!b || b.escaping) return;
  b.hp -= amount;
  b.hit = 0.12;
  burst(g, x, z, "#ffe2a0", 5, 140, "spark");
  if (b.hp > 0) return;
  for (let i = 0; i < 5; i++)
    explode(g, b.x + (i - 2) * 16, b.z + (i % 2 ? 60 : -50) - i * 12, 1.6, "#26323e");
  explode(g, b.x, b.z, 3, "#26323e");
  g.shake = 1.2;
  g.flash = 0.6;
  const clean = g.missionCivilians === 0,
    bonus = 4000 * b.mission + (clean ? 2000 : 0);
  g.score += bonus;
  g.kills++;
  g.missionKills++;
  while (g.score >= g.extraAt) {
    g.lives++;
    g.extraAt += 20000;
  }
  popup(g, b.x, b.z, `+${bonus}`, "#ffd27a");
  g.result = {
    mission: b.mission,
    bonus,
    clean,
    kills: g.missionKills,
    civilians: g.missionCivilians,
    time: 6,
  };
  g.bossDone = b.mission;
  g.boss = null;
  g.events.push("bossDown");
  notice(g, `MISSION ${b.mission} COMPLETE · COMMAND RIG DESTROYED`, 5);
}
function updateBoss(g, dt) {
  const b = g.boss,
    p = g.player;
  if (!b) return;
  b.age += dt;
  b.hit = Math.max(0, b.hit - dt);
  b.contact = Math.max(0, b.contact - dt);
  const delta = b.z - g.distance;
  if (b.escaping) {
    b.speed += (760 - b.speed) * dt;
    b.z += b.speed * dt;
    if (delta > 1400) g.boss = null;
    return;
  }
  const attack = g.config.attack / g.heat,
    angry = b.hp < b.maxHp / 2;
  b.lungeIn -= dt;
  if (b.lungeIn <= 0 && b.lunge <= 0 && delta > 200) {
    b.lunge = 2.2;
    b.lungeIn = 9 * attack;
    notice(g, "RIG BRAKING · GET CLEAR", 1.6);
    g.events.push("warning");
  }
  b.lunge = Math.max(0, b.lunge - dt);
  const gap = b.lunge > 0 ? 140 : 340 + Math.sin(b.age * 0.6) * 60;
  b.speed += (p.speed + (delta - gap) * -1.3 - b.speed) * Math.min(1, dt * 2);
  b.speed = clamp(b.speed, 150, 640);
  b.z += b.speed * dt;
  const r = road(b.z),
    lim = r.width / 2 - b.width / 2 - 14,
    tx = clamp(
      b.lunge > 0 ? p.x : r.x + Math.sin(b.age * 0.42) * lim * 0.85,
      r.x - lim,
      r.x + lim,
    );
  b.x += clamp((tx - b.x) * 1.6, -170, 170) * dt;
  b.turret = Math.atan2(p.x - b.x, b.z - b.length * 0.3 - g.distance);
  b.fireIn -= dt;
  if (b.fireIn <= 0 && delta > 120) {
    const tz = b.z - b.length * 0.3,
      dx = p.x - b.x,
      dz = g.distance - tz,
      len = Math.hypot(dx, dz) || 1,
      n = angry ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const s = (i - (n - 1) / 2) * 0.12;
      g.shots.push({
        kind: "pellet",
        x: b.x,
        z: tz,
        vx: (dx / len) * 300 + s * 300,
        vz: b.speed + (dz / len) * 300,
        life: 1.6,
        enemy: true,
      });
    }
    b.fireIn = (angry ? 1.5 : 2.3) * attack;
    g.events.push("enemyShot");
  }
  b.mineIn -= dt;
  if (b.mineIn <= 0) {
    for (const side of angry ? [-1, 1] : [Math.sign(Math.sin(b.age)) || 1])
      g.hazards.push({
        kind: "mine",
        x: b.x + side * 22,
        z: b.z - b.length / 2 - 12,
        age: 0,
        life: 14,
        id: ++g.id,
      });
    b.mineIn = (angry ? 2.4 : 3.4) * attack;
    g.events.push("mine");
  }
  if (
    b.contact <= 0 &&
    Math.abs(p.x - b.x) < b.width / 2 + 20 &&
    Math.abs(delta) < b.length / 2 + 42
  ) {
    b.contact = 0.6;
    damage(g, 26);
    g.distance = Math.min(g.distance, b.z - b.length / 2 - 46);
    p.speed = Math.min(p.speed, b.speed - 80);
    p.x += Math.sign(p.x - b.x || 1) * 12;
    burst(g, p.x, g.distance + 40, "#fff1c0", 12, 220, "spark");
    g.events.push("ram");
  }
  for (const v of g.vehicles)
    if (
      !v.dead &&
      Math.abs(v.x - b.x) < (b.width + v.width) / 2 &&
      Math.abs(v.z - b.z) < (b.length + v.length) / 2
    )
      wreckVehicle(g, v, false);
  const { local, mission } = sectorAt(g.distance);
  if (mission !== b.mission || local > SECTOR - 250) {
    b.escaping = true;
    g.bossDone = b.mission;
    notice(g, "COMMAND RIG ESCAPED · NO MISSION BONUS", 4);
  }
}
// Scripted set pieces, two per sector (one in the very first).
const ENCOUNTERS = ["convoy", "roadblock", "rush", "airstrike"];
export function encountersFor(absolute) {
  const r = seeded(absolute * 977 + 13),
    out = [];
  if (absolute === 0) return [{ at: 6200, type: "convoy" }];
  for (let i = 0; i < 2; i++)
    out.push({ at: 1800 + i * 5600 + r() * 3200, type: ENCOUNTERS[Math.floor(r() * 4)] });
  return out;
}
export function encounter(g, type) {
  const p = g.player,
    z = g.distance + 950,
    r = road(z);
  if (type === "roadblock" && (featureAt(z) || featureAt(z - 300) || featureAt(z + 300)))
    type = "convoy";
  if (type === "roadblock") {
    const lanes = [-1.5, -0.5, 0.5, 1.5],
      gap = lanes[Math.floor(rand(g) * 4)];
    g.vehicles = g.vehicles.filter((v) => v.z < z - 450 || v.z > z + 250);
    for (const lane of lanes)
      if (lane !== gap)
        g.hazards.push({
          kind: "block",
          x: laneX(r, lane),
          z,
          gapX: laneX(r, gap),
          age: 0,
          life: 40,
          id: ++g.id,
        });
    notice(g, "ROADBLOCK AHEAD · FIND THE GAP", 3.5);
    g.events.push("warning");
  } else if (type === "convoy") {
    const kinds = g.mission > 1 ? ["switchblade", "enforcer", "bully", "switchblade"] : ["switchblade", "enforcer", "switchblade"];
    kinds.forEach((kind, i) =>
      spawnVehicle(g, kind, {
        lane: [-0.5, 0.5, 1.5, -1.5][i],
        z: g.distance - 300 - i * 130,
        speed: p.speed + 90,
      }),
    );
    notice(g, "HOSTILE CONVOY CLOSING FROM BEHIND · Z OIL / X SMOKE", 3.5);
    g.events.push("warning");
  } else if (type === "rush") {
    for (let i = 0; i < 5; i++)
      spawnVehicle(g, i === 2 ? "hauler" : ["sedan", "wagon", "bike"][i % 3], {
        lane: [-1.5, -0.5, 0.5, 1.5, -0.5][i],
        z: g.distance + 620 + i * 170,
      });
    notice(g, "HEAVY TRAFFIC AHEAD · HOLD YOUR FIRE", 3);
  } else if (!g.helicopter && !road(g.distance).tunnel) {
    g.helicopter = {
      x: road(g.distance + PY + 240).x,
      z: g.distance + PY + 240, // above the top edge; it flies in
      age: 0,
      phase: rand(g) * 6,
      fireIn: 1.2,
      charge: 0,
      dead: false,
    };
    g.heliIn = 30;
    notice(g, "AIR STRIKE INBOUND · C / MISSILE", 3);
    g.events.push("warning");
  }
}
// Don't drive into the vehicle (or player) ahead: slow to its speed, and let
// civilians change into a free lane.
const MASS = { hauler: 0.88, bully: 0.75, layer: 0.8, enforcer: 0.6, bike: 0.12, rider: 0.18 };
// Half-extents of a body's box after rotating it by its heading, so a car or
// bike spinning sideways occupies the width it is drawn at.
export function extents(w, l, a = 0) {
  const c = Math.abs(Math.cos(a)),
    s = Math.abs(Math.sin(a));
  return [c * (w / 2) + s * (l / 2), s * (w / 2) + c * (l / 2)];
}
const ext = (v) => extents(v.width, v.length, v.a || 0);
export const playerExt = (p) => extents(40, 84, p.a || 0);
function follow(g, v, r, dt) {
  const dir = v.speed >= 0 ? 1 : -1,
    p = g.player;
  let gap = 1e9,
    leadSpeed = 0;
  const consider = (x, z, w, l, speed) => {
    const dz = (z - v.z) * dir;
    if (dz <= 0 || Math.abs(x - v.x) > (w + v.width) / 2 + 10) return;
    const gp = dz - (l + v.length) / 2;
    if (gp < gap) {
      gap = gp;
      leadSpeed = speed;
    }
  };
  for (const u of g.vehicles)
    if (u !== v && !u.dead && (u.speed >= 0 ? 1 : -1) === dir)
      consider(u.x, u.z, u.width, u.length, u.speed);
  if (!v.enemy && g.state === "playing")
    consider(p.x, g.distance, 40, 84, p.speed);
  if (g.van) consider(g.van.x, g.van.z + (VAN_FRONT - VAN_REAR) / 2, VAN_HALF * 2, VAN_FRONT + VAN_REAR, g.van.speed);
  if (gap > 170) return;
  if (!v.enemy && !v.oncoming && v.age - (v.laneAt ?? -9) > 1.6) {
    for (const lane of [v.lane + 1, v.lane - 1]) {
      if (lane < -1.5 || lane > 1.5) continue;
      const x = laneX(r, lane);
      if (r.median && Math.sign(x - r.x) !== Math.sign(v.x - r.x)) continue;
      const busy =
        g.vehicles.some((u) => u !== v && !u.dead && Math.abs(u.z - v.z) < 230 && Math.abs(u.x - x) < 55) ||
        (Math.abs(g.distance - v.z) < 200 && Math.abs(p.x - x) < 55);
      if (!busy) {
        v.lane = lane;
        v.laneAt = v.age;
        break;
      }
    }
  }
  const target = leadSpeed - dir * (gap < 40 ? 70 : 15);
  if ((v.speed - target) * dir > 0)
    v.speed += (target - v.speed) * Math.min(1, dt * (gap < 70 ? 9 : 3.5));
}
function skid(v, side, impact) {
  const light = v.kind === "bike" || v.kind === "rider",
    heavy = v.kind === "hauler" || v.kind === "layer";
  if (heavy && impact < 160) return;
  v.skid = Math.max(v.skid || 0, 0.8 + Math.min(0.9, impact / 380));
  v.skidSpin = side * (1.6 + impact / 160) * (light ? 1.8 : heavy ? 0.4 : 1);
  v.vx = side * (light ? 300 : heavy ? 90 : 210);
  v.rammed = Math.max(v.rammed, v.skid);
  v.charge = 0;
}
// Solid bodies: separate overlapping vehicles along their shallowest axis.
function separate(g, dt) {
  const list = g.vehicles.filter((v) => !v.dead);
  for (let i = 0; i < list.length; i++)
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i],
        b = list[j];
      if (a.dead || b.dead) continue;
      const [axh, azh] = ext(a),
        [bxh, bzh] = ext(b),
        ox = axh + bxh - Math.abs(a.x - b.x),
        oz = azh + bzh - Math.abs(a.z - b.z);
      if (ox <= 0 || oz <= 0) continue;
      // A car spun out by oil or rammed by the player smashes hostiles it hits.
      let smashed = false;
      for (const [m, n] of [
        [a, b],
        [b, a],
      ])
        if (m.spinning && n.enemy && n.kind !== "bully" && !n.dead) {
          wreckVehicle(g, n, true);
          smashed = true;
        } else if (m.skid > 0 && !n.dead && !(n.skid > 0)) {
          n.lastPlayer = n.lastPlayer || m.lastPlayer;
          if (n.kind !== "bully") skid(n, Math.sign(n.x - m.x || 1), Math.abs(m.speed - n.speed) + 80);
        }
      if (smashed) continue;
      const headOn = a.speed * b.speed < 0 && Math.abs(a.speed - b.speed) > 460;
      if (headOn && oz < ox) {
        wreckVehicle(g, a, !!a.lastPlayer);
        wreckVehicle(g, b, !!b.lastPlayer);
        continue;
      }
      const ma = MASS[a.kind] ?? 0.5,
        mb = MASS[b.kind] ?? 0.5,
        share = mb / (ma + mb); // how much of the push a takes
      if (oz < ox) {
        const front = a.z > b.z ? a : b,
          back = front === a ? b : a,
          sa = front === a ? 1 - share : share;
        front.z += oz * sa;
        back.z -= oz * (1 - sa);
        if (front.speed >= 0 && back.speed > front.speed) back.speed = front.speed;
      } else {
        const d = Math.sign(a.x - b.x || a.id - b.id);
        a.x += d * ox * share;
        b.x -= d * ox * (1 - share);
        a.vx = d * Math.abs(a.vx) * 0.5;
        b.vx = -d * Math.abs(b.vx) * 0.5;
      }
    }
  // The player is solid too: no driving through or on top of traffic, including
  // cars spinning on oil or skidding from a bump.
  const p = g.player;
  if (g.state === "crashing" && g.crashTime > 0.15) {
    // the burning wreck is an obstacle traffic has to bounce off
    const [pxh, pzh] = playerExt(p);
    for (const v of list) {
      if (v.dead) continue;
      const [vxh, vzh] = ext(v),
        dx = v.x - p.x,
        dz = v.z - g.distance,
        ox = vxh + pxh - Math.abs(dx),
        oz = vzh + pzh - Math.abs(dz);
      if (ox <= 0 || oz <= 0) continue;
      if (oz < ox) {
        v.z += Math.sign(dz || 1) * oz;
        if (dz < 0 && v.speed > p.speed) v.speed = p.speed;
      } else v.x += Math.sign(dx || 1) * ox;
      if (v.kind !== "bully" && !(v.skid > 0) && !v.spinning) skid(v, Math.sign(dx || 1), 160);
    }
    return;
  }
  if (g.state !== "playing") return;
  for (const v of list) {
    if (v.dead) continue;
    const [vxh, vzh] = ext(v),
      [pxh, pzh] = playerExt(p),
      dx = v.x - p.x,
      dz = v.z - g.distance,
      ox = vxh + pxh - Math.abs(dx),
      oz = vzh + pzh - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    const share = MASS[v.kind] ?? 0.45; // fraction of the push the player takes
    if (oz < ox) {
      if (dz > 0) {
        g.distance -= oz * share;
        v.z += oz * (1 - share);
        p.speed = Math.min(p.speed, Math.max(v.speed, 120));
      } else {
        v.z -= oz * (1 - share);
        g.distance += oz * share;
        if (v.speed > p.speed) v.speed = p.speed;
      }
    } else {
      const d = Math.sign(dx || 1);
      p.x -= d * ox * share;
      v.x += d * ox * (1 - share);
      p.vx = -d * Math.max(40, Math.abs(p.vx) * 0.4);
      if (v.spinning || v.skid > 0) v.vx = d * Math.max(Math.abs(v.vx), 120);
    }
    // a spinning or skidding car that clips you still costs a little armor
    if ((v.spinning || v.skid > 0) && v.contact <= 0) {
      v.contact = 0.6;
      burst(g, (v.x + p.x) / 2, (v.z + g.distance) / 2, "#fff0c0", 6, 180, "spark");
      damage(g, v.kind === "bike" || v.kind === "rider" ? 4 : 8);
      g.events.push("ram");
    }
  }
}
function progress(g) {
  const s = sectorAt(g.distance);
  if (s.absolute !== g.sector) {
    g.sector = s.absolute;
    const first = s.index === 0;
    g.banner = {
      title: THEMES[s.theme].name,
      sub: `MISSION ${s.mission} · SECTOR ${s.index + 1} OF ${SECTORS}`,
      time: 3.8,
    };
    g.events.push("sector");
    if (first && s.mission !== g.mission) {
      g.mission = s.mission;
      g.missionKills = 0;
      g.missionCivilians = 0;
      notice(g, `MISSION ${s.mission} · HEAT RISING`, 4);
    }
  }
  g.mission = s.mission;
  g.level = s.mission;
  if (g.route === "road" && !g.boss && s.index < SECTORS - 1)
    encountersFor(s.absolute).forEach((e, i) => {
      const key = s.absolute * 4 + i;
      if (s.local < e.at || g.encounters[key]) return;
      g.encounters[key] = 1;
      encounter(g, e.type);
    });
  g.heat = 1 + (s.mission - 1) * 0.25;
  if (
    !g.boss &&
    g.route === "road" &&
    s.index === SECTORS - 1 &&
    s.local > BOSS_AT &&
    s.local < SECTOR - 2500 &&
    g.bossDone < s.mission
  )
    spawnBoss(g);
}
export function step(g, dt, input = {}) {
  g.events = [];
  if (g.state === "paused" || g.state === "over") return;
  dt = clamp(dt, 0, 0.035);
  g.time += dt;
  g.grace = Math.max(0, g.grace - dt);
  updateEffects(g, dt);
  g.noticeTime = Math.max(0, g.noticeTime - dt);
  if (g.banner) g.banner.time -= dt;
  if (g.result) {
    g.result.time -= dt;
    if (g.result.time <= 0) g.result = null;
  }
  g.scoreLock = Math.max(0, g.scoreLock - dt);
  g.comboTime = Math.max(0, g.comboTime - dt);
  if (g.comboTime <= 0) g.combo = 0;
  g.callIn = Math.max(0, g.callIn - dt);
  g.fireIn -= dt;
  g.specialIn = Math.max(0, g.specialIn - dt);
  const p = g.player;
  p.invulnerable = Math.max(0, p.invulnerable - dt);
  p.hitFlash = Math.max(0, p.hitFlash - dt);
  p.stun = Math.max(0, p.stun - dt);
  if (g.state === "crashing") {
    p.speed *= Math.exp(-dt * 1.5);
    g.distance += p.speed * dt;
    g.crashTime -= dt;
    p.x = clamp(p.x + p.vx * dt, 20, W - 20);
    p.vx *= Math.exp(-dt * 1.3);
    p.a += p.spin * dt;
    p.spin *= Math.exp(-dt * 1.2);
    if (!g.crashBoom && g.crashTime < 1.25) {
      g.crashBoom = true;
      explode(g, p.x, g.distance, 2, "#d8dcd0");
      g.events.push("explosion");
    }
    if (Math.random() < dt * 14)
      g.particles.push({
        kind: "smoke",
        x: p.x + (Math.random() - 0.5) * 30,
        z: g.distance,
        vx: 0,
        vz: -20,
        life: 1.6,
        max: 1.6,
        size: 18,
      });
    if (g.crashTime <= 0) {
      if (g.grace <= 0 && g.lives <= 0) {
        g.state = "over";
        g.events.push("over");
      } else {
        p.x = laneX(road(g.distance, g.route === "water"), 0.5);
        p.vx = 0;
        p.a = 0;
        p.spin = 0;
        p.blowout = 0;
        p.shove = 0;
        p.speed = 240;
        p.health = 100;
        p.invulnerable = 3;
        p.stun = 0;
        g.vehicles = [];
        g.bombs = [];
        g.helicopter = null;
        g.van = null;
        g.hazards = [];
        g.shots = [];
        g.spawnIn = 3;
        g.heliIn = 14;
        if (g.boss) {
          g.boss.z = g.distance + 700;
          g.boss.lunge = 0;
          g.boss.fireIn = 3;
        }
        g.state = "playing";
      }
    }
    return;
  }
  if (g.state === "transforming") {
    g.distance += 260 * dt;
    g.transform.age += dt;
    const t = clamp(g.transform.age / 1.25, 0, 1);
    p.x =
      g.transform.fromX +
      (g.transform.toX - g.transform.fromX) * (t * t * (3 - 2 * t));
    if (t >= 1) {
      g.state = "playing";
      g.spawnIn = 2.8;
      g.heliIn = 12;
    }
    return;
  }
  const oldZ = g.distance;
  if (g.state === "servicing") {
    updateVan(g, dt, oldZ);
    trafficDuringService(g, dt);
    return;
  }
  const water = g.route === "water",
    here = road(g.distance, water);
  const throttle = clamp(input.throttle || 0, -1, 1),
    target = throttle > 0 ? 505 : throttle < 0 ? 185 : 340;
  p.braking = throttle < 0;
  p.speed +=
    (target - p.speed) * (1 - Math.exp(-dt * (throttle < 0 ? 5.5 : 2.5)));
  const steer = clamp(input.steer || 0, -1, 1),
    wet = !water && weatherAt(g.distance).includes("rain") ? 0.3 : 0,
    grip = (here.ice ? 12 - 9.6 * here.ice : 12) * (1 - wet);
  let want = p.stun > 0 ? 0 : steer * 370;
  if (p.shove > 0) {
    // slammed sideways by an armored car: little steering until it bleeds off
    p.shove = Math.max(0, p.shove - dt);
    want = want * 0.3 + p.shoveVx;
    p.shoveVx *= Math.exp(-dt * 2.5);
  }
  if (p.blowout > 0) {
    // A slashed tire drags the car toward its side and makes it wobble.
    p.blowout = Math.max(0, p.blowout - dt);
    want = want * 0.62 + p.blowSide * 215 + Math.sin(g.time * 21) * 100;
    p.speed += (240 - p.speed) * dt * 1.6;
    if (Math.floor(g.time * 40) !== Math.floor((g.time - dt) * 40))
      burst(g, p.x + p.blowSide * 20, g.distance - 24, "#fff1c0", 2, 140, "spark");
    if (p.blowout === 0) notice(g, "RUN-FLAT TIRE RESEALED", 1.5);
  }
  p.vx += (want - p.vx) * (1 - Math.exp(-dt * (p.shove > 0 ? 14 : p.blowout > 0 ? 7 : grip)));
  p.slide = here.ice || wet ? Math.abs(steer * 370 - p.vx) / 370 : 0;
  p.x = clamp(p.x + p.vx * dt, 35, W - 35);
  p.a =
    clamp(p.vx / 850, -0.35, 0.35) +
    (p.blowout > 0 ? Math.sin(g.time * 17) * 0.13 + p.blowSide * 0.2 : 0);
  g.distance += p.speed * dt;
  progress(g);
  const now = road(g.distance, water);
  if (now.walls) {
    const lim = now.width / 2 - 25,
      off = p.x - now.x;
    if (Math.abs(off) > lim) {
      p.x = now.x + Math.sign(off) * lim;
      p.vx = -Math.sign(off) * 140;
      if (p.blowout > 0) {
        p.blowout = 0;
        p.invulnerable = 0;
        damage(g, 30);
      }
      p.speed = Math.max(200, p.speed - 120 * dt * 6);
      damage(g, 7);
      if (Math.floor(g.time * 30) !== Math.floor((g.time - dt) * 30))
        burst(g, p.x + Math.sign(off) * 20, g.distance, "#fff3c4", 3, 160, "spark");
      g.events.push("scrape");
    }
  } else if (!onRoute(g, p.x, g.distance)) {
    if (p.blowout > 0 && p.invulnerable <= 0) {
      wipeout(g, "SPUN OFF THE ROAD · TIRE SHREDDED");
      return;
    }
    p.speed += (165 - p.speed) * dt * 4;
    damage(g, 19);
    if (Math.floor(g.time * 20) !== Math.floor((g.time - dt) * 20))
      burst(g, p.x, g.distance - 30, "#c8b99d", 2, 70);
  }
  if (
    water &&
    Math.abs(steer) > 0.5 &&
    p.speed > 300 &&
    Math.floor(g.time * 30) !== Math.floor((g.time - dt) * 30)
  ) {
    // a hard turn throws spray off the outside of the hull, not tire marks
    const side = -Math.sign(steer);
    for (let k = 0; k < 2; k++)
      g.particles.push({
        kind: "foam",
        x: p.x + side * 18,
        z: g.distance - 10 - k * 14,
        vx: side * (90 + Math.random() * 60),
        vz: p.speed * 0.2,
        life: 0.9,
        max: 0.9,
        size: 6 + Math.random() * 4,
        spin: 0,
      });
  }
  if (
    !water &&
    ((Math.abs(steer) > 0.5 && p.speed > 360) || p.slide > 0.35 || p.blowout > 0) &&
    Math.floor(g.time * 20) !== Math.floor((g.time - dt) * 20)
  ) {
    g.skids.push(
      { x: p.x - 18, z: g.distance - 34, a: p.a },
      { x: p.x + 18, z: g.distance - 34, a: p.a },
    );
  }
  if (input.fire && g.fireIn <= 0) {
    g.fireIn = p.gun >= 2 ? 0.095 : 0.13;
    const guns = [
      [-12, 0],
      [12, 0],
    ];
    if (p.gun >= 3)
      guns.push(
        [-20, -230],
        [20, 230],
      );
    for (const [x, side] of guns)
      g.shots.push({
        kind: "gun",
        x: p.x + x,
        z: g.distance + 48,
        vx: p.vx * 0.12 + side,
        vz: p.speed + 1050,
        life: side ? 0.6 : 0.95,
        enemy: false,
      });
    g.events.push("shot");
  }
  for (const weapon of ["oil", "smoke", "missile"]) {
    if (input[weapon] && !g.held[weapon]) useWeapon(g, weapon);
    g.held[weapon] = !!input[weapon];
  }
  if (input.call && !g.held.call) callVan(g);
  g.held.call = !!input.call;
  if (g.route === "road" && !g.boss) {
    g.vanAuto -= dt;
    if (g.vanAuto <= 0 && !g.van && g.callIn <= 0) {
      callVan(g);
      g.vanAuto = 38;
    }
  }
  updateVan(g, dt, oldZ);
  if (g.state !== "playing") return;
  if (g.route === "road") {
    if (g.distance > g.gateZ + 450) g.gateZ = gateFor(sectorAt(g.gateZ).mission + 1);
    if (
      g.distance > g.gateZ - 1050 &&
      g.distance < g.gateZ - 700 &&
      g.noticeTime <= 0
    )
      notice(g, "RIGHT BRANCH AHEAD · BOATHOUSE → WATER ROUTE", 3);
    if (oldZ < g.gateZ && g.distance >= g.gateZ) {
      const b = branch(g, g.gateZ);
      if (b && Math.abs(p.x - b.x) < 75) {
        g.waterUntil = g.gateZ + WATER_LEN;
        g.waterFrom = g.gateZ;
        g.gateZ = gateFor(sectorAt(g.gateZ).mission + 1);
        transform(g, true);
        return;
      }
    }
  } else if (g.distance >= g.waterUntil - 120) {
    transform(g, false);
    return;
  } else if (g.waterUntil - g.distance < 1100 && g.noticeTime <= 0)
    notice(g, "DOCK AHEAD · RIDE UP THE RAMP TO THE HIGHWAY", 2.5);
  if (p.speed > 210 && onRoute(g, p.x, g.distance) && g.scoreLock <= 0) {
    g.scoreFloat += dt * (12 + p.speed * 0.025) * g.heat;
    while (g.scoreFloat >= 1) {
      award(g, 1);
      g.scoreFloat--;
    }
  }
  // Foam wakes left on the water by every hull.
  if (g.route === "water") {
    const hulls = [{ x: p.x, z: g.distance, s: p.speed, a: p.a, me: true }];
    for (const v of g.vehicles) if (!v.dead) hulls.push({ x: v.x, z: v.z, s: v.speed, a: v.a });
    for (const h of hulls) {
      if (Math.random() > dt * (h.me ? 70 : 35)) continue;
      const side = Math.random() < 0.5 ? -1 : 1,
        edge = Math.random() < 0.6;
      g.particles.push({
        kind: "foam",
        x: h.x + (edge ? side * 15 : (Math.random() - 0.5) * 10) - Math.sin(h.a) * 40,
        z: h.z - 46,
        vx: edge ? side * (55 + Math.random() * 35) : (Math.random() - 0.5) * 20,
        vz: h.s * 0.12,
        life: edge ? 1.5 : 1.1,
        max: edge ? 1.5 : 1.1,
        size: edge ? 5 + Math.random() * 3 : 8 + Math.random() * 5,
        spin: 0,
      });
    }
  }
  g.spawnIn -= dt;
  if (g.spawnIn <= 0) {
    traffic(g);
    g.spawnIn =
      (Math.max(g.route === "water" ? 1 : 1.25, (g.route === "water" ? 0.8 : 1) * g.config.density - 0.05 * (g.sector % SECTORS)) /
        Math.sqrt(g.heat)) *
        (g.boss ? 1.7 : 1) +
      rand(g) * 1.15;
  }
  g.heliIn -= dt;
  if (g.heliIn <= 0 && !g.helicopter && !g.boss && !now.tunnel) {
    g.helicopter = {
      x: road(g.distance + PY + 240).x,
      z: g.distance + PY + 240, // above the top edge; it flies in
      age: 0,
      phase: rand(g) * 6,
      fireIn: 2.2,
      charge: 0,
      dead: false,
    };
    g.heliIn = 24 + rand(g) * 8;
    notice(g, "AIR CONTACT · C / MISSILE TO INTERCEPT", 3);
    g.events.push("warning");
  }
  updateBoss(g, dt);
  for (const v of g.vehicles) {
    if (v.dead) continue;
    v.age += dt;
    v.hit = Math.max(0, (v.hit || 0) - dt);
    v.contact = Math.max(0, v.contact - dt);
    v.confused = Math.max(0, v.confused - dt);
    v.rammed = Math.max(0, v.rammed - dt);
    if (v.spinning) {
      v.spinAge += dt;
      v.x += v.vx * dt;
      v.z += v.speed * dt;
      v.a += dt * 7;
      v.speed *= Math.exp(-dt * 1.2);
      if (v.spinAge > 0.85) wreckVehicle(g, v, true);
      continue;
    }
    const delta = v.z - g.distance,
      r = road(v.z, water);
    let tx = laneX(r, v.lane);
    if (v.kind === "rider" && !v.confused) {
      // Riders sprint up from behind, then shadow the player and try to sideswipe.
      v.speed += (p.speed + (delta < 30 ? 150 : delta > 120 ? -90 : 0) - v.speed) * dt * 2;
      if (delta > -260 && v.age < 14) tx = p.x + Math.sign(v.x - p.x || 1) * 34;
      else if (v.age >= 14) v.speed += (560 - v.speed) * dt;
    } else if (v.kind === "layer" && !v.confused) {
      // Mine layers stay ahead and seed the road with mines.
      v.speed += (p.speed + (delta < 380 ? 60 : delta > 520 ? -90 : 0) - v.speed) * dt * 1.2;
      tx = laneX(r, v.lane) + (p.x - laneX(r, v.lane)) * 0.35;
      v.fireIn -= dt;
      if (v.fireIn <= 0 && delta > 150 && delta < 700) {
        g.hazards.push({
          kind: "mine",
          x: v.x,
          z: v.z - v.length / 2 - 10,
          age: 0,
          life: 12,
          id: ++g.id,
        });
        v.fireIn = (2.6 * g.config.attack) / g.heat;
        g.events.push("mine");
      }
      if (v.age > 22) v.speed += (600 - v.speed) * dt;
    } else if (v.kind === "bully" && !v.confused && v.age < 20 && !(v.skid > 0) && (v.slams ?? 0) < ({ practice: 2, normal: 3, hard: 4 }[g.difficulty] ?? 3)) {
      // Armored car: pull alongside, lean away, then slam into the player's side.
      const ram = (v.ram ??= { phase: "stalk", t: 0 }),
        side = Math.sign(v.x - p.x || v.id % 2 || -1);
      ram.t += dt;
      v.speed += (p.speed + clamp(-delta * 2.2, -150, 150) - v.speed) * Math.min(1, dt * 2.5);
      if (ram.phase === "stalk") {
        tx = p.x + side * 80;
        if (Math.abs(delta) < 55 && Math.abs(v.x - tx) < 28 && ram.t > 0.4) {
          ram.phase = "windup";
          ram.t = 0;
          g.events.push("warning");
        }
      } else if (ram.phase === "windup") {
        tx = p.x + side * 100;
        // longer tell on easier settings (attack: practice 1.4, normal 1, hard 0.8)
        if (ram.t > 0.42 * g.config.attack ** 1.5) {
          ram.phase = "slam";
          ram.t = 0;
        }
      } else if (ram.phase === "slam") {
        v.vx = -side * 360;
        v.rammed = 0.05; // keep steering out of the way during the lunge
        tx = v.x;
        if (ram.t > 0.5) {
          ram.phase = "recover";
          ram.t = 0;
        }
      } else {
        tx = p.x + side * 120;
        if (ram.t > (1.6 * g.config.attack ** 1.5) / g.heat) {
          ram.phase = "stalk";
          ram.t = 0;
        }
      }
    } else if (v.kind === "bully" && !v.confused) {
      // done ramming (or out of time): it accelerates away and leaves
      v.speed += (540 - v.speed) * dt * 1.2;
    } else if (v.enemy && v.age < 13 && !v.confused) {
      v.speed +=
        (p.speed + (delta < -70 ? 75 : delta > 170 ? -55 : 0) - v.speed) *
        dt *
        1.4;
      if (Math.abs(delta) < 190 && v.kind === "switchblade")
        tx =
          p.x +
          Math.sign(v.x - p.x || 1) * (v.kind === "switchblade" ? 52 : 18);
    } else if (v.enemy) v.speed += (480 - v.speed) * dt;
    if (
      g.van &&
      v.z - g.van.z < VAN_FRONT + 200 &&
      g.van.z - v.z < VAN_REAR + 260 &&
      Math.abs(v.x - g.van.x) < 95
    ) {
      tx = laneX(r, v.x < g.van.x ? -0.5 : 1.5);
    }
    // Keep everyone on the narrowed deck and out of the median.
    const lim = r.width / 2 - v.width / 2 - 6;
    tx = clamp(tx, r.x - lim, r.x + lim);
    if (r.median && Math.abs(tx - r.x) < r.median + v.width / 2 + 6)
      tx = r.x + Math.sign(tx - r.x || 1) * (r.median + v.width / 2 + 6);
    // Roadblocks: steer for the gap.
    for (const b of g.hazards)
      if (b.kind === "block" && b.z - v.z > 0 && b.z - v.z < 450) tx = b.gapX;
    tx = clamp(tx, r.x - lim, r.x + lim);
    follow(g, v, r, dt);
    if (v.confused) v.speed += (110 - v.speed) * dt * 2;
    if (!v.rammed) {
      const desired = clamp((tx - v.x) * 2, -145, 145);
      v.vx += (desired - v.vx) * Math.min(1, dt * 5);
    }
    v.x += v.vx * dt;
    v.z += v.speed * dt;
    if (v.skid > 0) {
      v.skid -= dt;
      v.yaw = (v.yaw || 0) + v.skidSpin * dt;
      v.skidSpin *= Math.exp(-dt * 2.2);
      v.vx *= Math.exp(-dt * 1.6);
      v.speed += ((v.speed >= 0 ? p.speed - 70 : v.speed) - v.speed) * dt * 1.5;
      if (!water && Math.floor(g.time * 20) !== Math.floor((g.time - dt) * 20))
        g.skids.push({ x: v.x, z: v.z - v.length / 3, a: v.yaw });
    } else if (v.yaw) {
      v.yaw *= Math.exp(-dt * 4);
      if (Math.abs(v.yaw) < 0.01) v.yaw = 0;
    }
    v.a = clamp(v.vx / 650, -0.3, 0.3) + (v.yaw || 0);
    const off = Math.abs(v.x - r.x);
    if (off > r.width / 2 + 12 || (r.median > 20 && off < r.median - 14)) {
      wreckVehicle(g, v, v.lastPlayer ?? false);
      continue;
    }
    if (r.walls && off > r.width / 2 - v.width / 2 - 2 && v.rammed > 0) {
      // Rammed into a bridge rail or tunnel wall: hostiles are wrecked.
      if (v.enemy && v.kind !== "bully") v.hp = 0;
      if (v.enemy || v.lastPlayer) {
        wreckVehicle(g, v, v.lastPlayer ?? false);
        continue;
      }
    }
    v.fireIn -= v.kind === "layer" ? 0 : dt;
    if (v.enemy && !v.confused && Math.abs(delta) < 650) {
      if (
        v.kind === "enforcer" &&
        Math.abs(delta) < 155 &&
        Math.abs(v.x - p.x) > 50
      ) {
        if (v.fireIn <= 0 && v.charge <= 0) v.charge = 0.55;
      }
      if (v.kind === "torpedo" && delta > 130 && delta < 650 && v.fireIn <= 0) {
        g.shots.push({
          kind: "torpedo",
          x: v.x,
          z: v.z - 45,
          vx: clamp((p.x - v.x) * 0.4, -90, 90),
          vz: p.speed - 170,
          life: 4,
          enemy: true,
        });
        v.fireIn = 3 * g.config.attack;
        g.events.push("enemyShot");
      }
      if (v.kind === "barrel" && delta > 130 && delta < 650 && v.fireIn <= 0) {
        g.hazards.push({
          kind: "barrel",
          x: v.x,
          z: v.z - 60,
          age: 0,
          life: 10,
          id: ++g.id,
        });
        v.fireIn = 3.4 * g.config.attack;
      }
    }
    if (v.charge > 0) {
      v.charge -= dt;
      if (v.charge <= 0) {
        const dx = p.x - v.x,
          dz = g.distance - v.z,
          len = Math.hypot(dx, dz) || 1;
        for (const spread of [-0.14, 0, 0.14])
          g.shots.push({
            kind: "pellet",
            x: v.x,
            z: v.z,
            vx: (dx / len) * 280 + spread * 160,
            vz: v.speed + (dz / len) * 280,
            life: 1.2,
            enemy: true,
          });
        v.fireIn = (3.2 * g.config.attack) / g.heat;
        g.events.push("enemyShot");
      }
    }
    v.blades = v.kind === "switchblade" && Math.abs(delta) < 140 && v.age > 1;
    const [vxh, vzh] = ext(v),
      [pxh, pzh] = playerExt(p);
    if (
      Math.abs(v.x - p.x) < vxh + pxh + 1 + (v.blades ? 17 : 0) &&
      Math.abs(delta) < vzh + pzh - 2 &&
      v.contact <= 0
    ) {
      v.contact = 0.85;
      const side = Math.sign(v.x - p.x || p.vx || 1),
        impact = Math.abs(v.speed - p.speed);
      v.lastPlayer = true;
      const slam = v.kind === "bully" && v.ram?.phase === "slam";
      if (slam) {
        // the heavy car barely flinches; the interceptor gets shoved hard
        v.vx = -side * 40;
        v.rammed = 0.25;
        v.ram.phase = "recover";
        v.ram.t = 0;
        v.slams = (v.slams ?? 0) + 1;
        if (p.invulnerable <= 0 && g.state === "playing") {
          const force = 1 / g.config.attack ** 0.8;
          p.shove = 0.5;
          p.shoveVx = -side * 400 * force;
          p.vx = -side * 340 * force;
          g.shake = Math.max(g.shake, 0.6);
          if (g.noticeTime <= 0.5) notice(g, "ARMORED CAR RAMMING · STEER BACK OR BRAKE", 2);
        }
      } else {
        v.x += side * 18;
        v.vx = side * (v.kind === "bully" ? 90 : 230);
        v.rammed = v.kind === "bully" ? 0.4 : 1.05;
      }
      p.x -= side * (slam ? 14 : 8);
      p.speed = Math.max(175, p.speed - (slam ? 30 : 55));
      const exposed = p.invulnerable <= 0;
      damage(
        g,
        slam
          ? 6 // the danger is the shove, not the dent
          : v.blades
          ? 10
          : v.kind === "rider"
            ? 16
            : v.kind === "hauler"
              ? 22
              : 12 + Math.min(16, impact * 0.07),
      );
      burst(g, (v.x + p.x) / 2, (v.z + g.distance) / 2, "#fff0c0", 8, 200, "spark");
      if (v.blades && exposed && g.state === "playing" && g.route === "road") {
        p.blowout = 1.7;
        p.blowSide = side;
        burst(g, p.x + side * 20, g.distance - 22, "#141a1e", 16, 170, "chip");
        notice(g, "TIRE SLASHED · FIGHT THE WHEEL", 2);
        g.events.push("blowout");
      }
      // A bump knocks the other driver into a skid; only leaving the road
      // (or a rail) wrecks them.
      if (v.kind !== "bully") skid(v, side, impact);
      g.events.push("ram");
    }
  }
  separate(g, dt);
  vanSolid(g);
  playerVsVan(g); // last word: nothing later in the frame may leave the car inside the truck
  const h = g.helicopter;
  if (h && h.dying) {
    h.dying -= dt;
    h.spin += dt * (5 + (1.6 - h.dying) * 7);
    h.z += (p.speed - 90) * dt;
    h.x += Math.sin(h.spin * 0.5) * 70 * dt;
    if (Math.random() < dt * 40)
      g.particles.push({ kind: "smoke", x: h.x, z: h.z, vx: 0, vz: -30, life: 1.4, max: 1.4, size: 12 });
    if (h.dying <= 0) {
      explode(g, h.x, h.z, 2.2, "#5d6b52");
      g.shake = Math.max(g.shake, 0.7);
      g.events.push("explosion");
      if (Math.hypot(p.x - h.x, g.distance - h.z) < 80) damage(g, 45);
      for (const v of g.vehicles)
        if (!v.dead && Math.hypot(v.x - h.x, v.z - h.z) < 90) wreckVehicle(g, v, true);
      if (g.route === "road")
        g.hazards.push({ kind: "crater", x: h.x, z: h.z, age: 0, life: 16, id: ++g.id });
      g.helicopter = null;
    }
  } else if (h && !h.dead) {
    h.age += dt;
    if (h.age < 11) {
      // ease down from off-screen into the hover pattern
      const hz = g.distance + 330 + Math.sin(h.age * 0.7) * 70,
        hx = road(h.z).x + Math.sin(h.age * 1.1 + h.phase) * 180,
        k = Math.min(1, dt * (h.age < 3 ? 1.6 : 6));
      h.z += (hz - h.z) * k + p.speed * dt * (h.age < 3 ? 1 : 0) * (1 - k);
      h.x += (hx - h.x) * k;
      h.fireIn -= dt;
      if (h.fireIn <= 0 && h.charge <= 0 && !now.tunnel) {
        h.charge = 0.85;
        h.targetX = p.x;
        h.targetZ = g.distance + p.speed * 2.35;
      }
      if (h.charge > 0) {
        h.charge -= dt;
        if (h.charge <= 0) {
          g.bombs.push({ x: h.targetX, z: h.targetZ, age: 0, fall: 1.55 });
          h.fireIn = (3.8 * g.config.attack) / g.heat;
          g.events.push("bomb");
        }
      }
    } else {
      h.z += 680 * dt;
      if (h.z - g.distance > 1000) g.helicopter = null;
    }
  }
  for (const s of g.shots) {
    const x0 = s.x,
      z0 = s.z;
    s.life -= dt;
    if (s.kind === "missile") {
      const t = airTarget(g);
      if (t) {
        const dx = t.x - s.x,
          dz = t.z - s.z,
          len = Math.hypot(dx, dz) || 1;
        s.vx = (dx / len) * 850;
        s.vz = p.speed + (dz / len) * 850;
      }
      if (Math.random() < 0.6)
        g.particles.push({
          kind: "smoke",
          x: s.x,
          z: s.z - 20,
          vx: 0,
          vz: 0,
          life: 0.7,
          max: 0.7,
          size: 6,
        });
    }
    s.x += s.vx * dt;
    s.z += s.vz * dt;
    if (s.life <= 0) continue;
    if (
      s.kind !== "missile" &&
      g.van &&
      hitSegment(s, x0, z0, g.van.x, g.van.z + (VAN_FRONT - VAN_REAR) / 2, VAN_HALF, (VAN_FRONT + VAN_REAR) / 2)
    ) {
      s.life = 0;
      burst(g, s.x, s.z, "#e5d5ad", 3, 55);
      continue;
    }
    if (s.enemy) {
      if (hitSegment(s, x0, z0, p.x, g.distance, 23, 43)) {
        s.life = 0;
        damage(g, s.kind === "torpedo" ? 36 : 22);
      }
      continue;
    }
    const b = g.boss;
    if (
      b &&
      !b.escaping &&
      hitSegment(s, x0, z0, b.x, b.z, b.width / 2, b.length / 2)
    ) {
      s.life = 0;
      // Armored: bullets chip the plating, missiles do real damage.
      hurtBoss(g, s.kind === "missile" ? 6 : 0.25, s.x, s.z);
      if (s.kind === "missile") {
        explode(g, s.x, s.z, 0.8, "#26323e");
        g.events.push("explosion");
      }
      continue;
    }
    if (s.kind === "missile") {
      const h = g.helicopter;
      if (h && !h.dead && !h.dying && hitSegment(s, x0, z0, h.x, h.z, 55, 55)) {
        h.dying = 1.6;
        h.spin = 0;
        s.life = 0;
        kill(g, 500, h.x, h.z);
        explode(g, h.x, h.z, 0.8, "#5d6b52");
        g.events.push("explosion");
      }
      continue;
    }
    for (const v of g.vehicles) {
      if (v.dead || v.spinning) continue;
      const [hx, hz] = ext(v);
      if (hitSegment(s, x0, z0, v.x, v.z, hx + 3, hz + 3)) {
        s.life = 0;
        burst(g, s.x, s.z, "#f4daa0", 3, 65, "spark");
        if (v.kind !== "bully") {
          v.hp--;
          v.hit = 0.1;
          if (v.hp <= 0) wreckVehicle(g, v, true);
        } else if (g.noticeTime <= 0)
          notice(g, "ARMORED CAR · RAM IT OFF THE ROAD", 2);
        break;
      }
    }
    if (s.life > 0)
      for (const hazard of g.hazards)
        if (
          (hazard.kind === "barrel" || hazard.kind === "mine") &&
          hazard.life > 0 &&
          Math.abs(s.x - hazard.x) < 21 &&
          Math.abs(s.z - hazard.z) < 28
        ) {
          s.life = 0;
          hazard.life = 0;
          explode(g, hazard.x, hazard.z, 0.7);
          const got = award(g, 25);
          if (got) popup(g, hazard.x, hazard.z, "+25");
          g.events.push("explosion");
          break;
        }
  }
  for (const b of g.bombs) {
    b.age += dt;
    if (b.age >= b.fall) {
      explode(g, b.x, b.z, 1.4);
      g.shake = Math.max(g.shake, 0.5);
      g.events.push("explosion");
      if (Math.hypot(p.x - b.x, g.distance - b.z) < 78) damage(g, 72);
      for (const v of g.vehicles)
        if (!v.dead && Math.hypot(v.x - b.x, v.z - b.z) < 85)
          wreckVehicle(g, v, false);
      if (g.route === "road")
        g.hazards.push({
          kind: "crater",
          x: b.x,
          z: b.z,
          age: 0,
          life: 16,
          id: ++g.id,
        });
      b.dead = true;
    }
  }
  for (const hazard of g.hazards) {
    hazard.age += dt;
    hazard.life -= dt;
    if (hazard.life <= 0) continue;
    if (hazard.kind === "block") {
      if (Math.abs(hazard.x - p.x) < 54 && Math.abs(hazard.z - g.distance) < 62 && g.state === "playing") {
        g.distance = hazard.z - 63;
        p.speed = 110;
        hazard.hit = true;
        burst(g, p.x, g.distance + 40, "#fff0c0", 16, 260, "spark");
        damage(g, 55);
        g.shake = 0.8;
      }
      if (!hazard.done && g.distance > hazard.z + 70) {
        hazard.done = true;
        const row = g.hazards.filter((h) => h.kind === "block" && h.z === hazard.z);
        if (!row.some((h) => h.hit)) {
          row.forEach((h) => (h.done = true));
          const got = award(g, 300);
          if (got) popup(g, p.x, g.distance + 60, "+300 CLEAN THROUGH", "#9ee08a");
        }
      }
      for (const v of g.vehicles)
        if (!v.dead && Math.abs(v.x - hazard.x) < v.width / 2 + 34 && Math.abs(v.z - hazard.z) < v.length / 2 + 20)
          wreckVehicle(g, v, !!v.lastPlayer);
      continue;
    }
    if (hazard.kind === "crater" || hazard.kind === "barrel" || hazard.kind === "mine") {
      const reach = hazard.kind === "crater" ? 39 : hazard.kind === "mine" ? 28 : 31;
      if (
        Math.abs(hazard.x - p.x) < reach &&
        Math.abs(hazard.z - g.distance) < 43
      ) {
        if (hazard.kind === "mine") {
          if (p.invulnerable > 0) continue;
          hazard.life = 0;
          explode(g, hazard.x, hazard.z, 1);
          g.events.push("explosion");
          damage(g, 44);
        } else damage(g, hazard.kind === "barrel" ? 58 : 45);
      }
      if (hazard.kind === "mine")
        for (const v of g.vehicles)
          if (
            !v.dead &&
            v.kind !== "layer" &&
            Math.abs(v.x - hazard.x) < v.width / 2 + 8 &&
            Math.abs(v.z - hazard.z) < v.length / 2 + 8
          ) {
            hazard.life = 0;
            wreckVehicle(g, v, false);
            break;
          }
      continue;
    }
    if (hazard.kind === "smoke" && hazard.cells) {
      if (hazard.emit > 0 && g.state === "playing") {
        hazard.emit -= dt;
        hazard.puffIn -= dt;
        while (hazard.puffIn <= 0) {
          hazard.puffIn += 0.045;
          const fan = (rand(g) - 0.5) * 2;
          hazard.cells.push({
            x: p.x + fan * 10,
            z: g.distance - 52,
            vx: fan * 240 + p.vx * 0.3,
            // dragged along in the car's slipstream, then left hanging behind
            vz: p.speed * (0.55 + rand(g) * 0.25),
            r: 20 + rand(g) * 10,
            grow: 55 + rand(g) * 35,
            spin: rand(g) * 6,
            seed: Math.floor(rand(g) * 6),
          });
          hazard.x = p.x;
        }
      }
      if (hazard.cells.length) hazard.z = Math.max(...hazard.cells.map((cell) => cell.z));
      for (const cell of hazard.cells) {
        cell.x += cell.vx * dt;
        cell.z += cell.vz * dt;
        cell.vx *= Math.exp(-dt * 1.4);
        cell.vz *= Math.exp(-dt * 0.75);
        cell.r = Math.min(115, cell.r + cell.grow * dt);
        cell.grow *= Math.exp(-dt * 0.35);
        cell.spin += dt * 0.4;
      }
      for (const v of g.vehicles)
        if (
          !v.dead &&
          !v.spinning &&
          hazard.cells.some(
            (cell) => Math.abs(v.x - cell.x) < v.width / 2 + cell.r * 0.8 && Math.abs(v.z - cell.z) < v.length / 2 + cell.r * 0.8,
          )
        ) {
          v.confused = 3;
          v.charge = 0;
        }
      continue;
    }
    for (const v of g.vehicles) {
      if (
        v.dead ||
        v.spinning ||
        Math.abs(v.x - hazard.x) > 58 ||
        Math.abs(v.z - hazard.z) > (hazard.kind === "smoke" ? 130 : 70)
      )
        continue;
      if (hazard.kind === "smoke") {
        v.confused = 3;
        v.charge = 0;
      } else {
        v.spinning = true;
        v.spinAge = 0;
        v.vx = (rand(g) - 0.5) * 180;
        v.lastPlayer = true;
      }
    }
  }
  g.shots = g.shots.filter(
    (s) => s.life > 0 && Math.abs(s.z - g.distance) < 1500,
  );
  g.vehicles = g.vehicles.filter(
    (v) => !v.dead && v.z - g.distance > -350 && v.z - g.distance < 1200,
  );
  g.hazards = g.hazards.filter((h) => h.life > 0 && h.z - g.distance > -350);
  g.bombs = g.bombs.filter((b) => !b.dead);
}
