import {
  CATALOG,
  WEAPONS,
  SHIELDS,
  COLORS,
  BRAINS,
  TANK_TYPES,
  TALK,
} from "./catalog.mjs?v=talking-tanks";
export const W = 640,
  H = 360,
  TOP = 18;
export const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
export const DEFAULTS = {
  players: 2,
  humans: 1,
  rounds: 10,
  cash: 0,
  brain: "Tosser",
  gravity: 0.2,
  wind: 200,
  changingWind: false,
  walls: "none",
  viscosity: 0,
  suspend: 0,
  traces: false,
  tunneling: true,
  landscape: "random",
  interest: 0.05,
  talk: "all",
};
export const TALK_MODES = ["off", "computers", "all"];
// Chance that a tank comments on each shot; dying tanks always speak.
const TALK_ATTACK_CHANCE = 0.35,
  TALK_SECONDS = 2.6;
export function random(g) {
  let n = g.seed | 0;
  n ^= n << 13;
  n ^= n >>> 17;
  n ^= n << 5;
  g.seed = n >>> 0;
  return g.seed / 4294967296;
}
const between = (g, a, b) => a + (b - a) * random(g);
export function createGame(options = {}) {
  const config = { ...DEFAULTS, ...options };
  for (const [k, a, b] of [
    ["players", 2, 10],
    ["humans", 1, 10],
    ["rounds", 1, 1000],
    ["cash", 0, 1000000],
    ["gravity", 0.05, 10],
    ["wind", 0, 500],
    ["viscosity", 0, 20],
    ["suspend", 0, 100],
  ])
    config[k] = clamp(Number(config[k]) || 0, a, b);
  config.humans = Math.min(config.players, config.humans);
  if (!TALK_MODES.includes(config.talk)) config.talk = DEFAULTS.talk;
  if (!BRAINS.includes(config.brain)) config.brain = "Tosser";
  config.tankTypes = Array.from({ length: 10 }, (_, id) =>
    TANK_TYPES.some((t) => t.id === options.tankTypes?.[id])
      ? options.tankTypes[id]
      : "battle",
  );
  const seed = (options.seed ?? Date.now()) >>> 0 || 173;
  const g = {
    config,
    seed,
    talkSeed: (seed ^ 0x5bd1e995) >>> 0 || 911,
    round: 0,
    time: 0,
    phase: "shop",
    paused: false,
    terrain: new Uint8Array(W * H),
    surface: new Int16Array(W),
    terrainVersion: 0,
    dirty: new Set(),
    tanks: [],
    projectiles: [],
    blasts: [],
    particles: [],
    burrowers: [],
    fires: [],
    traces: [],
    events: [],
    messages: [],
    speech: [],
    shot: 0,
    active: 0,
    shopIndex: 0,
    settleTime: 0,
    quiet: 0,
    wind: 0,
    banked: false,
    order: [],
    turnCount: 0,
  };
  g.tanks = Array.from({ length: config.players }, (_, id) => ({
    id,
    name:
      id < config.humans
        ? config.humans === 1
          ? "You"
          : `Player ${id + 1}`
        : `CPU ${id - config.humans + 1}`,
    human: id < config.humans,
    color: COLORS[id],
    tankType:
      id < config.humans
        ? config.tankTypes[id]
        : TANK_TYPES[id % TANK_TYPES.length].id,
    brain:
      config.brain === "Unknown"
        ? BRAINS[Math.floor(random(g) * 7)]
        : config.brain,
    x: 0,
    y: 0,
    angle: 45,
    power: 200,
    energy: 100,
    alive: true,
    cash: config.cash,
    score: 0,
    wins: 0,
    kills: 0,
    inventory: {},
    weapon: "baby",
    guide: "none",
    target: 0,
    shieldType: "none",
    shield: 0,
    selectedShield: "shield",
    parachutes: true,
    trigger: false,
    charge: 0,
    fuel: 0,
    fallV: 0,
    fallStart: null,
    chute: false,
    shotCount: 0,
    lastHit: null,
    auto: false,
  }));
  for (const t of g.tanks)
    for (const w of Object.keys(CATALOG))
      t.inventory[w] = w === "baby" ? Infinity : 0;
  if (config.cash === 0) beginRound(g);
  else {
    generateTerrain(g);
    buyComputers(g);
  }
  return g;
}
export const current = (g) => g.tanks[g.active];
export const maxPower = (t) => Math.floor(Math.max(0, t.energy) * 10);
export function occupied(g, x, y) {
  return (
    x >= 0 && x < W && y >= 0 && y < H && !!g.terrain[(y | 0) * W + (x | 0)]
  );
}
export function groundAt(g, x, from = TOP) {
  x = clamp(Math.round(x), 0, W - 1);
  for (let y = Math.max(TOP, Math.floor(from)); y < H; y++)
    if (g.terrain[y * W + x]) return y;
  return H - 1;
}
function setCell(g, x, y, value) {
  if (x < 0 || x >= W || y < TOP || y >= H - 2) return;
  const p = y * W + x;
  if (g.terrain[p] !== value) {
    g.terrain[p] = value;
    g.dirty.add(x);
  }
}
function changed(g) {
  g.terrainVersion++;
}
export function circleEarth(g, x, y, r, add = false) {
  for (
    let xx = Math.max(0, Math.floor(x - r));
    xx <= Math.min(W - 1, Math.ceil(x + r));
    xx++
  ) {
    const d = Math.sqrt(Math.max(0, r * r - (xx - x) ** 2));
    for (
      let yy = Math.max(TOP, Math.ceil(y - d));
      yy <= Math.min(H - 3, Math.floor(y + d));
      yy++
    )
      setCell(g, xx, yy, add ? 1 : 0);
  }
  changed(g);
}
export function generateTerrain(g) {
  g.theme =
    g.config.landscape === "random"
      ? ["desert", "alpine", "night", "volcanic"][Math.floor(random(g) * 4)]
      : g.config.landscape;
  g.landSeed = g.seed;
  g.terrain.fill(0);
  const p = between(g, 0, 6),
    p2 = between(g, 0, 6),
    p3 = between(g, 0, 6);
  for (let x = 0; x < W; x++) {
    const h = clamp(
      235 +
        Math.sin(x / 95 + p) * 55 +
        Math.sin(x / 47 + p2) * 27 +
        Math.sin(x / 19 + p3) * 9 +
        Math.sin(x / 7 + p) * 2,
      120,
      310,
    );
    g.surface[x] = Math.round(h);
    for (let y = Math.round(h); y < H; y++) g.terrain[y * W + x] = 1;
  }
  g.dirty.clear();
  changed(g);
}
export function beginRound(g) {
  g.round++;
  g.phase = "aim";
  g.projectiles = [];
  g.blasts = [];
  g.burrowers = [];
  g.fires = [];
  g.traces = [];
  g.particles = [];
  g.speech = [];
  g.roundWinner = null;
  g.shot = 0;
  g.turnCount = 0;
  g.banked = false;
  g.settleChoice = null;
  generateTerrain(g);
  g.wind = Math.round(between(g, -g.config.wind, g.config.wind));
  let ids = g.tanks.map((t) => t.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random(g) * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  ids.forEach((id, i) => {
    const t = g.tanks[id],
      x = Math.round(
        40 + ((W - 80) * (i + 0.2 + random(g) * 0.6)) / ids.length,
      ),
      y = groundAt(g, x);
    // A narrow firing platform keeps the original tiny tanks legible and grounded.
    for (let xx = x - 8; xx <= x + 8; xx++)
      for (let yy = TOP; yy < H; yy++) g.terrain[yy * W + xx] = yy >= y ? 1 : 0;
    Object.assign(t, {
      x,
      y,
      energy: 100,
      alive: true,
      fallV: 0,
      fallStart: null,
      chute: false,
      shield: 0,
      shieldType: "none",
      guide: "none",
      shotCount: 0,
      tossAim: null,
      angle: x < W / 2 ? 45 : 135,
      power: 200,
      fuel: 0,
      lastHit: null,
      recoil: 0,
    });
    if (!(t.inventory[t.weapon] > 0)) t.weapon = "baby";
    t.target = ids[(i + 1) % ids.length];
  });
  changed(g);
  g.order = ids;
  g.active = ids[Math.floor(random(g) * ids.length)];
  g.aiDelay = 1.3;
  g.defenseQueue = g.tanks.filter((t) => t.auto && t.human).map((t) => t.id);
  for (const t of g.tanks.filter((t) => t.auto && !t.human)) autoEquip(g, t);
  if (g.defenseQueue.length) {
    g.phase = "defense";
    g.defender = g.defenseQueue.shift();
  }
  message(g, `Round ${g.round} · ${g.tanks.length} tanks`);
}
export function defenseDone(g) {
  if (g.phase !== "defense") return false;
  if (g.defenseQueue.length) g.defender = g.defenseQueue.shift();
  else g.phase = "aim";
  return true;
}
function event(g, type, data = {}) {
  g.events.push({ type, ...data });
  if (g.events.length > 128) g.events.shift();
}
// Talk draws from its own random stream so chatter never changes the battle.
function talkRandom(g) {
  let n = g.talkSeed | 0;
  n ^= n << 13;
  n ^= n >>> 17;
  n ^= n << 5;
  g.talkSeed = n >>> 0 || 911;
  return g.talkSeed / 4294967296;
}
export function say(g, t, kind) {
  const mode = g.config.talk;
  if (mode === "off" || (mode === "computers" && t.human)) return false;
  if (kind === "attack" && talkRandom(g) >= TALK_ATTACK_CHANCE) return false;
  const lines = TALK[kind];
  if (!lines?.length) return false;
  const text = lines[Math.floor(talkRandom(g) * lines.length)];
  g.speech = g.speech.filter((s) => s.tank !== t.id);
  g.speech.push({
    tank: t.id,
    x: t.x,
    y: t.y,
    text,
    kind,
    until: g.time + TALK_SECONDS,
  });
  event(g, "talk", { tank: t.id, kind });
  return true;
}
function message(g, text) {
  g.messages.push({ text, until: g.time + 3.5 });
  if (g.messages.length > 4) g.messages.shift();
}
export function buy(g, t, id) {
  if (g.phase !== "shop" || (id === "fuel" && t.tankType === "emplacement"))
    return false;
  const item = CATALOG[id];
  if (!item || id === "baby" || (item.permanent && t.auto)) return false;
  const count = Math.min(item.bundle, 99 - t.inventory[id]);
  if (count <= 0) return false;
  const base = item.permanent
    ? item.cost * Math.max(1, g.config.rounds - g.round)
    : item.cost;
  const cost = Math.ceil((base * count) / item.bundle);
  if (t.cash < cost) return false;
  t.cash -= cost;
  t.inventory[id] += count;
  if (item.permanent) t.auto = true;
  event(g, "buy");
  return true;
}
export function sell(g, t, id) {
  if (
    g.phase !== "shop" ||
    !CATALOG[id] ||
    id === "baby" ||
    !t.inventory[id] ||
    CATALOG[id].permanent
  )
    return false;
  const item = CATALOG[id];
  t.inventory[id]--;
  t.cash += Math.floor((item.cost / item.bundle) * 0.5);
  event(g, "buy");
  return true;
}
export function finishShopping(g) {
  if (g.phase !== "shop") return false;
  const next = g.tanks.find((t) => t.human && t.id > g.shopIndex);
  if (next) g.shopIndex = next.id;
  else beginRound(g);
  return true;
}
export function nextRound(g) {
  if (g.phase !== "roundOver") return false;
  g.phase = "shop";
  g.shopIndex = 0;
  buyComputers(g);
  return true;
}
function buyComputers(g) {
  for (const t of g.tanks.filter((t) => !t.human)) {
    for (const id of ["parachute", "battery", "missile", "babyNuke", "shield"])
      if (t.inventory[id] < (id === "missile" ? 5 : 2)) buy(g, t, id);
    const list = [
      "nuke",
      "mirv",
      "heavyRoller",
      "sandhog",
      "napalm",
      "funky",
      "death",
      "heavy",
      "super",
    ];
    for (let i = 0; i < 12; i++) {
      const id = list[Math.floor(random(g) * list.length)];
      if (t.inventory[id] < 6) buy(g, t, id);
    }
  }
}
function canManage(g, t) {
  return (
    t.alive &&
    ((g.phase === "aim" && g.active === t.id) ||
      (g.phase === "defense" && g.defender === t.id))
  );
}
export function battery(g, t = current(g)) {
  if (!canManage(g, t) || !t.inventory.battery || t.energy >= 100) return false;
  t.inventory.battery--;
  t.energy = Math.min(100, t.energy + 10);
  event(g, "battery");
  return true;
}
export function energize(g, t = current(g), id = t.selectedShield) {
  if (!canManage(g, t)) return false;
  if (id === "none") {
    t.shield = 0;
    t.shieldType = "none";
    return true;
  }
  const item = CATALOG[id];
  if (
    !item?.shield ||
    !t.inventory[id] ||
    (t.shieldType === id && t.shield >= item.shield)
  )
    return false;
  t.inventory[id]--;
  t.shieldType = id;
  t.shield = item.shield;
  t.selectedShield = id;
  event(g, "shield");
  return true;
}
export function selectWeapon(g, id) {
  const t = current(g);
  if (
    g.phase !== "aim" ||
    !t.alive ||
    !WEAPONS.some((w) => w.id === id) ||
    !t.inventory[id]
  )
    return false;
  t.weapon = id;
  return true;
}
export function cycleWeapon(g, dir = 1) {
  const t = current(g),
    list = WEAPONS.filter((w) => t.inventory[w.id] > 0);
  return selectWeapon(
    g,
    list[
      (list.findIndex((w) => w.id === t.weapon) + dir + list.length) %
        list.length
    ].id,
  );
}
export function adjust(g, angle = 0, power = 0) {
  if (g.phase !== "aim") return;
  const t = current(g);
  t.angle = clamp(t.angle + angle, 0, 180);
  t.power = clamp(t.power + power, 0, maxPower(t));
}
export function moveTank(g, dir) {
  const t = current(g);
  if (g.phase !== "aim" || !t.alive || !dir || t.tankType === "emplacement")
    return false;
  const x = clamp(t.x + Math.sign(dir) * 2, 12, W - 12),
    y = groundAt(g, x, t.y - 8),
    cost = 1 + Math.max(0, t.y - y) * 0.3;
  if (
    Math.abs(y - t.y) > 12 ||
    g.tanks.some((o) => o !== t && o.alive && Math.abs(o.x - x) < 18) ||
    occupied(g, t.x, t.y - 8)
  )
    return false;
  if (t.fuel < cost) {
    if (!t.inventory.fuel) return false;
    t.inventory.fuel--;
    t.fuel += 10;
  }
  t.fuel -= cost;
  t.x = x;
  t.y = y;
  t.move = (t.move || 0) + 1;
  return true;
}
export function retreat(g) {
  if (g.phase !== "aim") return false;
  const t = current(g);
  t.alive = false;
  t.energy = 0;
  event(g, "retreat", { x: t.x, y: t.y, color: t.color });
  g.phase = "settle";
  g.quiet = 0;
  return true;
}
function autoEquip(g, t) {
  const phase = g.phase,
    active = g.active;
  g.phase = "aim";
  g.active = t.id;
  for (const id of ["super", "heavy", "force", "shield", "mag"])
    if (t.inventory[id]) {
      energize(g, t, id);
      break;
    }
  g.phase = phase;
  g.active = active;
}
function reward(g, owner, points) {
  const t = g.tanks[owner];
  if (!t) return;
  t.score += Math.round(points);
  t.cash = Math.max(0, t.cash + Math.round(points));
}
export function damage(g, t, amount, owner, kind = "blast") {
  if (!t.alive || amount <= 0) return;
  const own = owner === t.id;
  if (t.shield > 0 && !own && kind !== "fall" && kind !== "laser") {
    const absorbed = Math.min(t.shield, amount);
    t.shield -= absorbed;
    amount -= absorbed;
    reward(g, owner, absorbed * 2);
    event(g, "shieldHit", { x: t.x, y: t.y - 8 });
  }
  if (kind === "laser" && t.shieldType === "super" && t.shield > 0) return;
  const dealt = Math.min(t.energy, amount);
  t.energy = Math.max(0, t.energy - amount);
  t.power = Math.min(t.power, maxPower(t));
  if (!own) t.lastHit = owner;
  if (dealt && !own) reward(g, owner, dealt * 30);
  if (t.energy <= 0) {
    t.alive = false;
    t.shield = 0;
    t.chute = false;
    if (own) reward(g, owner, -1500);
    else if (g.tanks[owner]) {
      g.tanks[owner].kills++;
      reward(g, owner, 500);
    }
    event(g, "death", { x: t.x, y: t.y, color: t.color });
    g.blasts.push({
      x: t.x,
      y: t.y - 4,
      r: 20,
      age: 0,
      duration: 0.8,
      color: t.color,
      kind: "death",
    });
    message(g, `${t.name} destroyed`);
    say(g, t, "death");
  }
}
export function explode(
  g,
  x,
  y,
  r,
  owner,
  { kind = "blast", color, damageScale = 1, excludeOwner = false } = {},
) {
  g.blasts.push({
    x,
    y,
    r,
    age: 0,
    duration: kind === "dirt" ? 0.8 : 1.1,
    color,
    kind,
  });
  event(g, kind === "dirt" ? "dirt" : "explosion", { x, y, r });
  if (kind === "dirt") circleEarth(g, x, y, r, true);
  else circleEarth(g, x, y, r, false);
  if (!["dirt", "riot"].includes(kind))
    for (const t of g.tanks) {
      if (!t.alive || (excludeOwner && t.id === owner)) continue;
      const d = Math.hypot(t.x - x, t.y - 5 - y);
      if (d < r + 7)
        damage(
          g,
          t,
          Math.min(110, Math.floor(Math.max(0, 1 - d / r) * 100) * damageScale),
          owner,
        );
    }
  g.terrainOwner = owner;
  g.shake = Math.max(g.shake || 0, Math.min(5, r / 30));
}
function newShell(g, t, weapon = t.weapon) {
  const a = (t.angle * Math.PI) / 180,
    s = t.power * 0.4;
  return {
    x: t.x + Math.cos(a) * 11,
    y: t.y - 7 - Math.sin(a) * 11,
    vx: Math.cos(a) * s,
    vy: -Math.sin(a) * s,
    owner: t.id,
    weapon,
    age: 0,
    trail: [],
    guide: t.guide,
    target: t.target,
    trigger: t.trigger && t.inventory.trigger > 0,
    penetration: 0,
    guided: false,
  };
}
function guideCompatible(w) {
  return !["split", "riotCharge", "dirtCharge", "plasma", "disrupter"].includes(
    w.kind,
  );
}
export function fire(g) {
  if (g.phase !== "aim" || g.paused) return false;
  const t = current(g),
    w = CATALOG[t.weapon];
  if (!t.alive || !w || !t.inventory[t.weapon]) return false;
  t.power = clamp(t.power, 0, maxPower(t));
  if (t.guide === "ballistic" && t.inventory.ballistic && guideCompatible(w)) {
    const target = g.tanks[t.target];
    if (target)
      t.power = solveAim(g, t, target, {
        fixedAngle: t.angle,
        ignoreDrag: true,
      }).power;
  }
  const p = newShell(g, t);
  if (!t.inventory[p.guide] || !guideCompatible(w)) p.guide = "none";
  else t.inventory[p.guide]--;
  t.guide = "none";
  if (t.weapon !== "baby") t.inventory[t.weapon]--;
  if (p.trigger) t.inventory.trigger--;
  t.shotCount++;
  t.recoil = 1;
  g.shot++;
  g.phase = "flight";
  g.quiet = 0;
  g.lastShooter = t.id;
  event(g, "shot", { x: t.x, y: t.y });
  say(g, t, "attack");
  const charge = Math.min(9, t.inventory.battery, Math.max(0, t.charge | 0));
  if (w.kind === "plasma") {
    t.inventory.battery -= charge;
    explode(g, t.x, t.y - 6, 20 + charge * 14, t.id, {
      kind: "plasma",
      excludeOwner: true,
    });
  } else if (w.kind === "laser") {
    t.inventory.battery -= charge;
    laser(g, t, charge);
  } else if (["riotCharge", "dirtCharge"].includes(w.kind)) {
    const a = (t.angle * Math.PI) / 180,
      r = w.kind === "dirtCharge" ? 75 : w.radius;
    for (
      let x = Math.max(0, Math.floor(t.x - r));
      x < Math.min(W, t.x + r);
      x++
    )
      for (
        let y = Math.max(TOP, Math.floor(t.y - 7 - r));
        y < Math.min(H - 2, t.y - 7 + r);
        y++
      ) {
        const dx = x - t.x,
          dy = y - (t.y - 7),
          distance = Math.hypot(dx, dy);
        if (
          distance <= r &&
          (distance < 3 ||
            (dx * Math.cos(a) - dy * Math.sin(a)) / distance > Math.cos(0.5))
        )
          setCell(g, x, y, w.kind === "dirtCharge" ? 1 : 0);
      }
    changed(g);
    g.blasts.push({
      x: t.x,
      y: t.y - 7,
      r,
      kind: "charge",
      angle: a,
      age: 0,
      duration: 0.7,
      color: w.kind === "dirtCharge" ? "#bd9067" : "#d8e3d6",
    });
    g.terrainOwner = t.id;
  } else if (w.kind === "disrupter") {
    g.forceSettle = true;
    for (let x = 0; x < W; x++) g.dirty.add(x);
    g.blasts.push({
      x: W / 2,
      y: H,
      r: W,
      age: 0,
      duration: 0.6,
      kind: "disrupter",
    });
  } else g.projectiles.push(p);
  if (!t.inventory[t.weapon]) t.weapon = "baby";
  return true;
}
function laser(g, t, charge) {
  const a = (t.angle * Math.PI) / 180,
    dx = Math.cos(a),
    dy = -Math.sin(a),
    start = { x: t.x + dx * 12, y: t.y - 7 + dy * 12 };
  let x = start.x,
    y = start.y;
  const hit = new Set();
  for (let d = 0; d < 1300; d += 2) {
    x = start.x + dx * d;
    y = start.y + dy * d;
    if (x < 0 || x >= W || y < 0 || y >= H) break;
    const immune = g.tanks.find(
      (o) =>
        o !== t &&
        o.alive &&
        o.shieldType === "super" &&
        o.shield > 0 &&
        Math.hypot(o.x - x, o.y - 7 - y) < 20,
    );
    if (immune) break;
    for (let ox = -1; ox <= 1; ox++)
      for (let oy = -1; oy <= 1; oy++)
        setCell(g, Math.round(x + ox), Math.round(y + oy), 0);
    for (const o of g.tanks)
      if (
        o !== t &&
        o.alive &&
        !hit.has(o.id) &&
        Math.hypot(o.x - x, o.y - 5 - y) < 9
      ) {
        hit.add(o.id);
        damage(g, o, 15 + charge * 14, t.id, "laser");
      }
  }
  changed(g);
  g.terrainOwner = t.id;
  g.blasts.push({
    x: start.x,
    y: start.y,
    x2: x,
    y2: y,
    age: 0,
    duration: 0.7,
    kind: "laser",
    r: charge,
  });
  event(g, "laser");
}
function saveTrace(g, p) {
  if (g.config.traces || CATALOG[p.weapon].smoke) {
    g.traces.push({ points: p.trail, color: g.tanks[p.owner].color });
    if (g.traces.length > 80) g.traces.shift();
  }
}
function impact(g, p, target = null) {
  const w = CATALOG[p.weapon];
  if (target && ["blast", "leap", "funky"].includes(w.kind))
    damage(g, target, target.energy, p.owner);
  saveTrace(g, p);
  p.dead = true;
  if (w.kind === "split" || w.kind === "tracer") {
    event(g, "fizzle", { x: p.x, y: p.y });
    return;
  }
  if (w.kind === "roller") {
    p.dead = false;
    p.rolling = true;
    p.rollAge = 0;
    p.y = groundAt(g, p.x) - 2;
    return;
  }
  if (w.kind === "dirt")
    explode(g, p.x, p.y, w.radius, p.owner, { kind: "dirt" });
  else if (w.kind === "riot")
    explode(g, p.x, p.y, w.radius, p.owner, { kind: "riot" });
  else if (["digger", "sandhog"].includes(w.kind)) {
    if (target && w.kind === "digger") return;
    for (let i = 0; i < w.count; i++)
      g.burrowers.push({
        x: p.x,
        y: p.y,
        vx: (i - (w.count - 1) / 2) * 25 + (w.count === 1 ? p.vx * 0.3 : 0),
        vy: 25 + random(g) * 20,
        age: 0,
        owner: p.owner,
        kind: w.kind,
        life: w.kind === "sandhog" ? 3.2 : 2.2,
      });
  } else if (w.kind === "napalm") {
    for (let i = 0; i < 28; i++)
      g.fires.push({
        x: p.x,
        y: p.y,
        vx: between(g, -55, 55),
        vy: between(g, -65, -10),
        age: 0,
        life: w.hot ? 4.5 : 3,
        hot: w.hot,
        owner: p.owner,
        ground: false,
      });
    event(g, "napalm");
  } else if (w.kind === "liquidDirt") {
    for (let i = 0; i < 28; i++) {
      const x = clamp(p.x + between(g, -45, 45), 0, W - 1),
        y = groundAt(g, x, p.y - 15);
      circleEarth(g, x, y, between(g, 4, 8), true);
    }
    g.terrainOwner = p.owner;
  } else if (w.kind === "funky") {
    explode(g, p.x, p.y, 35, p.owner);
    for (let i = 0; i < 7; i++)
      g.projectiles.push({
        ...p,
        dead: false,
        weapon: "missile",
        x: p.x,
        y: p.y - 5,
        vx: between(g, -75, 75),
        vy: between(g, -140, -40),
        age: 0,
        penetration: 0,
        trail: [],
        guide: "none",
        funky: true,
        color: ["#f0a5f1", "#8adbf4", "#b9ef9a"][i % 3],
      });
  } else if (w.kind === "leap") {
    const hop = p.hop || 0;
    explode(g, p.x, p.y, 60 - hop * 10, p.owner);
    if (hop < 2)
      g.projectiles.push({
        ...p,
        dead: false,
        x: p.x,
        y: p.y - 4,
        vx: p.vx / 1.5,
        vy: -Math.max(20, Math.abs(p.vy) / 1.5),
        age: 0,
        hop: hop + 1,
        penetration: 0,
        trail: [],
        guide: "none",
      });
  } else
    explode(g, p.x, p.y, w.radius, p.owner, {
      color: p.color,
      damageScale:
        ["baby", "missile", "babyNuke", "nuke"].indexOf(w.id) + 1 || 1,
    });
}
function shieldCollision(g, p) {
  for (const t of g.tanks) {
    if (!t.alive || t.id === p.owner || t.shield <= 0) continue;
    const dx = p.x - t.x,
      dy = p.y - (t.y - 7),
      d = Math.hypot(dx, dy);
    if (["mag", "super"].includes(t.shieldType) && d < 45 && dy < 5)
      p.vy -= 1.8 * (1 - d / 45);
    if (d > 22) continue;
    if (CATALOG[p.weapon].kind === "roller") {
      p.x = t.x + Math.sign(dx || p.vx || 1) * 25;
      p.y = groundAt(g, p.x) - 2;
      p.rolling = true;
      p.rollAge = 0;
      return true;
    }
    if (["force", "super"].includes(t.shieldType)) {
      const nx = dx / (d || 1),
        ny = dy / (d || 1),
        dot = p.vx * nx + p.vy * ny;
      if (dot < 0) {
        p.vx -= 2 * dot * nx;
        p.vy -= 2 * dot * ny;
        p.x = t.x + nx * 24;
        p.y = t.y - 7 + ny * 24;
        t.shield = Math.max(0, t.shield - 7);
        event(g, "shieldHit", { x: t.x, y: t.y - 7 });
      }
      return true;
    }
    t.shield = Math.max(0, t.shield - 10);
    reward(g, p.owner, 20);
    event(g, "shieldHit", { x: p.x, y: p.y });
    p.dead = true;
    saveTrace(g, p);
    return true;
  }
  return false;
}
function wall(g, p) {
  const type = g.config.walls;
  if (type === "wrap") {
    if (p.x < 0) p.x += W;
    if (p.x >= W) p.x -= W;
    return;
  }
  if (["rubber", "padded", "spring", "concrete"].includes(type)) {
    if (p.x < 0 || p.x > W - 1 || p.y < TOP) {
      if (type === "concrete") {
        p.x = clamp(p.x, 0, W - 1);
        p.y = Math.max(TOP, p.y);
        impact(g, p);
        return;
      }
      const bounce = type === "padded" ? 0.65 : type === "spring" ? 1.2 : 1;
      if (p.x < 0 || p.x > W - 1) {
        p.x = clamp(p.x, 1, W - 2);
        p.vx *= -bounce;
      }
      if (p.y < TOP) {
        p.y = TOP + 1;
        p.vy = Math.abs(p.vy) * bounce;
      }
    }
  } else if (p.x < -150 || p.x > W + 150) {
    saveTrace(g, p);
    p.dead = true;
  }
}
function guided(g, p, dt) {
  const target = g.tanks[p.target];
  if (p.guide === "heat") {
    const close = g.tanks
      .filter((t) => t.id !== p.owner && t.alive)
      .sort(
        (a, b) =>
          Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y),
      )[0];
    if (close && Math.hypot(close.x - p.x, close.y - p.y) < 70) {
      const a = Math.atan2(close.y - 5 - p.y, close.x - p.x),
        s = Math.max(90, Math.hypot(p.vx, p.vy));
      p.vx = Math.cos(a) * s;
      p.vy = Math.sin(a) * s;
      p.guided = true;
    }
  } else if (
    target &&
    p.guide === "vertical" &&
    Math.abs(target.x - p.x) < Math.max(3, Math.abs(p.vx) * dt + 1)
  ) {
    p.vx = 0;
    p.vy = Math.max(90, Math.abs(p.vy));
    p.x = target.x;
    p.guided = true;
  } else if (
    target &&
    p.guide === "horizontal" &&
    Math.abs(target.y - 5 - p.y) < Math.max(3, Math.abs(p.vy) * dt + 1) &&
    p.age > 0.1
  ) {
    p.vx = Math.sign(target.x - p.x) * Math.max(90, Math.abs(p.vx));
    p.vy = 0;
    p.y = target.y - 5;
    p.guided = true;
  } else if (target && p.guide === "lazy") {
    const dx = target.x - p.x,
      dy = target.y - 5 - p.y,
      s = 150;
    const a = Math.atan2(dy - (p.age < 0.7 ? 90 : 0), dx);
    p.vx = Math.cos(a) * s;
    p.vy = Math.sin(a) * s;
    p.guided = true;
  }
}
function updateShell(g, p, dt) {
  if (p.dead) return;
  p.age += dt;
  if (p.age > 16 || p.y > H + 30) {
    saveTrace(g, p);
    p.dead = true;
    return;
  }
  if (p.rolling) {
    p.rollAge += dt;
    const y = groundAt(g, p.x),
      left = groundAt(g, p.x - 3),
      right = groundAt(g, p.x + 3);
    const target = g.tanks.find(
      (t) => t.alive && Math.abs(t.x - p.x) < 9 && Math.abs(t.y - p.y) < 15,
    );
    if (
      target ||
      p.rollAge > 4 ||
      (left <= y && right <= y && p.rollAge > 0.15)
    ) {
      p.rolling = false;
      explode(g, p.x, y, CATALOG[p.weapon].radius, p.owner);
      p.dead = true;
      return;
    }
    const dir = left > right ? -1 : right > left ? 1 : Math.sign(p.vx) || 1;
    p.x += dir * 48 * dt;
    p.y = groundAt(g, p.x) - 2;
    if (p.x < 1 || p.x > W - 2) p.dead = true;
    return;
  }
  guided(g, p, dt);
  const gravity = g.config.gravity * 400;
  if (!p.guided) {
    const speed = Math.hypot(p.vx, p.vy);
    if (speed > 400) {
      p.vx *= 400 / speed;
      p.vy *= 400 / speed;
    }
    p.vx += g.wind * 0.2 * dt;
    p.vy += gravity * dt;
    const drag = Math.pow(1 - g.config.viscosity / 10000, 20 * dt);
    p.vx *= drag;
    p.vy *= drag;
  }
  const w = CATALOG[p.weapon];
  if (w.kind === "split" && p.vy >= 0 && !p.split) {
    p.split = true;
    p.dead = true;
    saveTrace(g, p);
    for (let i = 0; i < w.count; i++)
      g.projectiles.push({
        ...p,
        dead: false,
        weapon: "missile",
        warheadRadius: w.radius,
        vx: p.vx + (i - (w.count - 1) / 2) * 23,
        vy: 15,
        age: 0,
        penetration: 0,
        trail: [],
        guide: "none",
      });
    event(g, "split");
    return;
  }
  const steps = Math.max(1, Math.ceil((Math.hypot(p.vx, p.vy) * dt) / 1.5));
  for (let k = 0; k < steps && !p.dead; k++) {
    p.x += (p.vx * dt) / steps;
    p.y += (p.vy * dt) / steps;
    wall(g, p);
    if (p.dead) break;
    if (shieldCollision(g, p)) {
      if (p.dead || p.rolling) break;
    }
    const target = g.tanks.find(
      (t) =>
        t.alive &&
        (t.id !== p.owner || p.age > 0.2) &&
        Math.abs(t.x - p.x) < 7 &&
        p.y > t.y - 10 &&
        p.y < t.y + 2,
    );
    if (target) {
      if (p.warheadRadius) {
        explode(g, p.x, p.y, p.warheadRadius, p.owner);
        p.dead = true;
      } else impact(g, p, target);
      break;
    }
    // The bottom rows are indestructible bedrock: nothing tunnels through it,
    // even when the dirt above has been blasted away.
    if (p.y >= H - 2) {
      p.y = H - 2;
      if (p.warheadRadius) {
        explode(g, p.x, p.y, p.warheadRadius, p.owner);
        p.dead = true;
      } else impact(g, p);
      break;
    }
    if (occupied(g, p.x, p.y)) {
      p.penetration += (Math.hypot(p.vx, p.vy) * dt) / steps;
      const instant =
        !g.config.tunneling ||
        p.trigger ||
        ["roller", "digger", "sandhog", "tracer", "split"].includes(w.kind);
      if (instant || p.penetration > 7) {
        if (p.warheadRadius) {
          explode(g, p.x, p.y, p.warheadRadius, p.owner);
          p.dead = true;
        } else impact(g, p);
        break;
      }
    }
  }
  if (
    p.trail.length === 0 ||
    Math.hypot(p.x - p.trail.at(-1)[0], p.y - p.trail.at(-1)[1]) > 2
  )
    p.trail.push([p.x, p.y]);
  if (p.trail.length > 1500) p.trail.shift();
}
function settleEarth(g) {
  if (!g.dirty.size) return false;
  let moved = false;
  for (const x of g.dirty) {
    let columnMoved = false;
    for (let y = H - 3; y >= TOP; y--) {
      if (!g.terrain[y * W + x] || g.terrain[(y + 1) * W + x]) continue;
      let dest = y + 1;
      while (dest < Math.min(H - 2, y + 5) && !g.terrain[(dest + 1) * W + x])
        dest++;
      g.terrain[y * W + x] = 0;
      g.terrain[dest * W + x] = 1;
      columnMoved = true;
    }
    if (columnMoved) moved = true;
  }
  if (moved) changed(g);
  else g.dirty.clear();
  return moved;
}
function fallTanks(g, dt) {
  let moving = false;
  for (const t of g.tanks) {
    if (!t.alive) continue;
    const ground = groundAt(g, t.x, t.y - 1);
    if (ground > t.y + 1) {
      moving = true;
      if (t.fallStart === null) {
        t.fallStart = t.y;
        if (t.parachutes && t.inventory.parachute > 0 && ground - t.y > 5) {
          t.inventory.parachute--;
          t.chute = true;
          event(g, "chute", { x: t.x, y: t.y });
        }
      }
      t.fallV = t.chute ? 32 : Math.min(220, t.fallV + 170 * dt);
      t.y = Math.min(ground, t.y + t.fallV * dt);
    } else if (t.fallStart !== null) {
      if (!t.chute)
        damage(
          g,
          t,
          Math.max(0, t.y - t.fallStart),
          g.terrainOwner ?? t.id,
          "fall",
        );
      t.fallStart = null;
      t.fallV = 0;
      t.chute = false;
      t.y = ground;
    }
  }
  return moving;
}
function finishShot(g) {
  const living = g.tanks.filter((t) => t.alive);
  if (living.length <= 1) {
    endRound(g, living[0]);
    return;
  }
  const index = g.order.indexOf(g.active);
  for (let j = 1; j <= g.order.length; j++) {
    const id = g.order[(index + j) % g.order.length];
    if (g.tanks[id].alive) {
      g.active = id;
      break;
    }
  }
  if (g.config.changingWind)
    g.wind = Math.round(
      clamp(g.wind + between(g, -35, 35), -g.config.wind, g.config.wind),
    );
  g.phase = "aim";
  g.aiDelay = 1.1;
  g.turnCount++;
  g.forceSettle = false;
  g.settleChoice = null;
}
function endRound(g, winner) {
  g.phase = g.round >= g.config.rounds ? "matchOver" : "roundOver";
  g.roundWinner = winner?.id ?? null;
  if (winner) {
    winner.wins++;
    reward(g, winner.id, 5000);
  }
  if (!g.banked) {
    for (const t of g.tanks) t.cash += Math.floor(t.cash * g.config.interest);
    g.banked = true;
  }
  event(g, "round");
  message(g, winner ? `${winner.name} survives` : "No survivors");
}
export function standings(g) {
  return [...g.tanks].sort(
    (a, b) => b.wins - a.wins || b.score - a.score || b.cash - a.cash,
  );
}
export function massKill(g) {
  if (!["aim", "flight", "settle"].includes(g.phase)) return false;
  for (const t of g.tanks)
    if (t.alive) {
      t.alive = false;
      t.energy = 0;
    }
  g.projectiles = [];
  g.burrowers = [];
  g.fires = [];
  endRound(g, null);
  return true;
}
export function step(g, dt) {
  if (g.paused) return;
  dt = Math.min(dt, 0.05);
  g.time += dt;
  g.shake = Math.max(0, (g.shake || 0) - dt * 5);
  g.messages = g.messages.filter((m) => m.until > g.time);
  g.speech = g.speech.filter((s) => s.until > g.time);
  for (const t of g.tanks) t.recoil = Math.max(0, t.recoil - dt * 4);
  for (const b of g.blasts) b.age += dt;
  g.blasts = g.blasts.filter((b) => b.age < b.duration);
  if (g.phase === "aim") {
    const t = current(g);
    if (!t.human) {
      g.aiDelay -= dt;
      if (g.aiDelay <= 0) computerTurn(g, t);
    }
    return;
  }
  if (!["flight", "settle"].includes(g.phase)) return;
  for (const p of [...g.projectiles]) {
    updateShell(g, p, dt);
    const aim = g.tanks[p.owner]?.tossAim;
    if (aim?.shot === g.shot && !p.warheadRadius && !aim.observed) {
      aim.landing = { x: p.x, y: p.y };
      if (p.dead || p.rolling) aim.observed = true;
    }
  }
  g.projectiles = g.projectiles.filter((p) => !p.dead);
  for (const b of g.burrowers) {
    b.age += dt;
    if (b.kind === "sandhog") {
      const targets = g.tanks.filter((t) => t.alive && t.id !== b.owner);
      const near = targets.sort(
        (a, c) =>
          Math.hypot(a.x - b.x, a.y - b.y) - Math.hypot(c.x - b.x, c.y - b.y),
      )[0];
      if (near) {
        b.vx += Math.sign(near.x - b.x) * 80 * dt;
        b.vx = clamp(b.vx, -70, 70);
        b.vy += (near.y + 10 - b.y) * dt * 2;
        if (Math.hypot(near.x - b.x, near.y - b.y) < 16) {
          explode(g, b.x, b.y, 25, b.owner);
          b.age = b.life;
        }
      }
    } else b.vy += 8 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    // Sandhogs that dig down to bedrock detonate there instead of vanishing.
    if (b.y >= H - 2) {
      b.y = H - 2;
      if (b.kind === "sandhog" && b.age < b.life) b.age = b.life;
    }
    circleEarth(g, b.x, b.y, 5, false);
    if (b.age >= b.life && b.kind === "sandhog")
      explode(g, b.x, b.y, 24, b.owner);
  }
  g.burrowers = g.burrowers.filter(
    (b) => b.age < b.life && b.y < H - 2 && b.x >= 0 && b.x < W,
  );
  for (const f of g.fires) {
    f.age += dt;
    if (!f.ground) {
      f.vy += 95 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (occupied(g, f.x, f.y)) {
        f.ground = true;
        f.y = groundAt(g, f.x) - 1;
      }
    } else {
      const l = groundAt(g, f.x - 2),
        r = groundAt(g, f.x + 2);
      if (Math.abs(l - r) > 1) f.x += Math.sign(r - l) * 16 * dt;
      f.y = groundAt(g, f.x) - 1;
      for (const t of g.tanks)
        if (t.alive && Math.hypot(t.x - f.x, t.y - 3 - f.y) < 13)
          damage(g, t, dt * (f.hot ? 12 : 5), f.owner, "heat");
    }
  }
  g.fires = g.fires.filter(
    (f) => f.age < f.life && f.x >= 0 && f.x < W && f.y < H,
  );
  if (!g.projectiles.length && !g.burrowers.length && !g.fires.length) {
    g.phase = "settle";
    if (g.settleChoice === undefined || g.settleChoice === null)
      g.settleChoice = random(g) * 100 >= g.config.suspend;
    const earth = g.settleChoice || g.forceSettle ? settleEarth(g) : false;
    const tanks = fallTanks(g, dt);
    if (!earth && !tanks && !g.blasts.length) g.quiet += dt;
    else g.quiet = 0;
    if (g.quiet > 0.35) finishShot(g);
  }
}
function simulate(g, t, angle, power, ignoreDrag = false) {
  const a = (angle * Math.PI) / 180,
    p = {
      x: t.x + Math.cos(a) * 11,
      y: t.y - 7 - Math.sin(a) * 11,
      vx: Math.cos(a) * power * 0.4,
      vy: -Math.sin(a) * power * 0.4,
    };
  for (let n = 0; n < 1000; n++) {
    const dt = 0.025;
    p.vx += g.wind * 0.2 * dt;
    p.vy += g.config.gravity * 400 * dt;
    if (!ignoreDrag) {
      const d = Math.pow(1 - g.config.viscosity / 10000, 20 * dt);
      p.vx *= d;
      p.vy *= d;
    }
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    if (g.config.walls === "wrap") p.x = (p.x + W) % W;
    else if (["rubber", "spring", "padded"].includes(g.config.walls)) {
      const b =
        g.config.walls === "padded"
          ? 0.65
          : g.config.walls === "spring"
            ? 1.2
            : 1;
      if (p.x < 0 || p.x >= W) {
        p.x = clamp(p.x, 1, W - 2);
        p.vx *= -b;
      }
      if (p.y < TOP) {
        p.y = TOP;
        p.vy = Math.abs(p.vy) * b;
      }
    }
    if (
      p.x < -150 ||
      p.x > W + 150 ||
      p.y > H ||
      occupied(g, p.x, p.y) ||
      (n > 5 &&
        g.tanks.some(
          (o) =>
            o.alive &&
            o !== t &&
            Math.abs(o.x - p.x) < 6 &&
            Math.abs(o.y - 5 - p.y) < 6,
        ))
    )
      return p;
  }
  return p;
}
export function solveAim(
  g,
  t,
  target,
  { fixedAngle, ignoreDrag = false, low = false } = {},
) {
  let best = { angle: t.angle, power: t.power, error: Infinity };
  const angles =
    fixedAngle !== undefined
      ? [fixedAngle]
      : Array.from({ length: low ? 7 : 29 }, (_, i) =>
          low ? (target.x > t.x ? 5 + i * 5 : 175 - i * 5) : 7 + i * 6,
        );
  for (const angle of angles)
    for (let power = 50; power <= maxPower(t); power += 25) {
      const p = simulate(g, t, angle, power, ignoreDrag),
        err = Math.hypot(p.x - target.x, p.y - (target.y - 5));
      if (err < best.error) best = { angle, power, error: err };
    }
  // Refine power without supplying a free trajectory guide to the human player.
  const center = best.power;
  for (
    let power = Math.max(1, center - 25);
    power <= Math.min(maxPower(t), center + 25);
    power += 2
  ) {
    const p = simulate(g, t, best.angle, power, ignoreDrag),
      err = Math.hypot(p.x - target.x, p.y - target.y + 5);
    if (err < best.error) best = { angle: best.angle, power, error: err };
  }
  return best;
}
function toss(g, t, target) {
  let aim = t.tossAim;
  const dir = Math.sign(target.x - t.x) || 1;
  if (
    !aim ||
    aim.target !== target.id ||
    Math.hypot(t.x - aim.x, t.y - aim.y) > 12 ||
    Math.hypot(target.x - aim.tx, target.y - aim.ty) > 12
  ) {
    const elevation = between(g, 25, 75);
    aim = t.tossAim = {
      target: target.id,
      x: t.x,
      y: t.y,
      tx: target.x,
      ty: target.y,
      angle: dir > 0 ? elevation : 180 - elevation,
      power: between(g, 150, Math.max(150, maxPower(t) * 0.85)),
      increment: 150,
      sign: 0,
    };
  } else if (aim.landing) {
    // Learn only from the previous shell's observed miss. No wind, gravity,
    // hidden simulation or accumulating global shot-count accuracy bonus.
    const miss = (target.x - aim.landing.x) * dir;
    const sign = Math.sign(miss);
    if (aim.sign && aim.sign !== sign)
      aim.increment = Math.max(3, aim.increment * 0.5);
    else aim.increment = Math.max(18, aim.increment * 0.92);
    aim.power +=
      sign * Math.min(aim.increment, Math.max(3, Math.abs(miss) * 0.55));
    const elevation = Math.min(aim.angle, 180 - aim.angle);
    if (
      miss > 30 &&
      (aim.power > maxPower(t) || Math.abs(aim.landing.x - t.x) < 25)
    ) {
      const raised = elevation >= 78 ? 35 : elevation + 8;
      aim.angle = dir > 0 ? raised : 180 - raised;
      aim.increment = 150;
      aim.sign = 0;
    } else aim.sign = sign;
  }
  t.angle = aim.angle;
  t.power = aim.power = clamp(aim.power, 1, maxPower(t));
  aim.landing = null;
  aim.observed = false;
}
export function computerTurn(g, t = current(g)) {
  if (g.phase !== "aim" || !t.alive) return;
  const enemies = g.tanks.filter((o) => o.alive && o !== t);
  if (!enemies.length) {
    finishShot(g);
    return;
  }
  let target = enemies[Math.floor(random(g) * enemies.length)];
  if (t.brain === "Tosser" && t.tossAim)
    target = enemies.find((o) => o.id === t.tossAim.target) || target;
  if (t.brain === "Cyborg")
    target = enemies.sort(
      (a, b) =>
        a.energy -
        a.wins * 20 -
        (a.id === t.lastHit ? 25 : 0) -
        (b.energy - b.wins * 20 - (b.id === t.lastHit ? 25 : 0)),
    )[0];
  while (t.energy < 85 && t.inventory.battery) battery(g, t);
  if (t.shield < 15) autoEquip(g, t);
  if (occupied(g, t.x, t.y - 8) && t.inventory.riotCharge) {
    t.weapon = "riotCharge";
    t.angle = 90;
    fire(g);
    return;
  }
  t.target = target.id;
  if (t.brain === "Moron") {
    t.angle = between(g, 5, 175);
    t.power = between(g, 100, maxPower(t));
  } else if (t.brain === "Tosser") {
    toss(g, t, target);
  } else {
    const plan = solveAim(g, t, target, {
        ignoreDrag: ["Spoiler", "Cyborg"].includes(t.brain),
        low:
          t.brain === "Shooter" ||
          (t.brain === "Poolshark" &&
            !["rubber", "spring", "padded"].includes(g.config.walls)),
      }),
      error =
        t.brain === "Chooser"
          ? 8
          : ["Spoiler", "Cyborg", "Poolshark"].includes(t.brain)
            ? 1
            : 12;
    t.angle = plan.angle;
    t.power = clamp(plan.power + between(g, -error, error), 0, maxPower(t));
  }
  const destructive = [
    "death",
    "nuke",
    "funky",
    "heavyRoller",
    "babyNuke",
    "mirv",
    "sandhog",
    "napalm",
    "missile",
  ];
  const available = destructive.filter(
    (id) =>
      t.inventory[id] > 0 &&
      !(Math.abs(target.x - t.x) < CATALOG[id].radius * 0.7),
  );
  t.weapon = available.length
    ? available[Math.floor(random(g) * Math.min(3, available.length))]
    : "baby";
  fire(g);
  if (t.brain === "Tosser" && t.tossAim) t.tossAim.shot = g.shot;
}
