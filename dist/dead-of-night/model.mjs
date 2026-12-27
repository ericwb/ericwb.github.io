// Dead of Night: all the rules, with no drawing, sound or browser in them.
// step(g, inputs, dt) advances one fixed tick; what happened is left in g.events.
import { PROPS, HALF, ENDLESS, findMission, along, progress, openTile, buildLevel, blockGrid, flood, rng } from "./levels.mjs?v=launch";

export const DT = 1 / 60;
export const VIEW = { x: 19, y: 11.5 }; // anything beyond this from the camera centre is off screen
const MAX_DEAD = 190;

// dmg per pellet, rate in shots per second, reload in seconds, level = what each upgrade adds
export const WEAPONS = {
  rifle: { name: "Rifle", price: 0, clip: 12, reserve: Infinity, rate: 5, dmg: 17, spread: 0.018, range: 30, reload: 1.1, pierce: 1, charge: 0.75, up: [600, 1400, 2800], blurb: "Never runs dry. Hold fire to charge a shot that goes through a crowd." },
  smg: { name: "SMG", price: 900, clip: 45, reserve: 270, rate: 14, dmg: 10, spread: 0.075, range: 24, reload: 1.5, pierce: 1, auto: true, up: [900, 1900, 3400], blurb: "Fast and loose. Good for runners." },
  shotgun: { name: "Shotgun", price: 1400, clip: 8, reserve: 48, rate: 1.7, dmg: 15, pellets: 9, spread: 0.2, range: 13, reload: 1.9, pierce: 2, auto: true, push: 9, up: [1100, 2200, 3900], blurb: "Clears an arm's length, and whoever is in it." },
  flamer: { name: "Burner", price: 2600, clip: 90, reserve: 270, rate: 18, dmg: 3.4, spread: 0.16, range: 8.5, reload: 2.2, auto: true, flame: true, up: [1500, 2900, 4800], blurb: "Sets the front row alight and lets it spread." },
  arc: { name: "Arc gun", price: 3400, clip: 10, reserve: 50, rate: 2.2, dmg: 34, spread: 0, range: 15, reload: 1.8, auto: true, chain: 5, up: [1700, 3200, 5200], blurb: "Jumps from body to body and holds them still." },
  launcher: { name: "Launcher", price: 4600, clip: 4, reserve: 20, rate: 1.3, dmg: 130, spread: 0.02, range: 22, reload: 2.4, auto: true, shell: true, blast: 4.2, up: [2000, 3800, 6000], blurb: "For the ones that do not stop." },
};
export const ITEMS = {
  grenade: { name: "Grenade", price: 180, max: 6, blurb: "Three seconds, then a hole in the crowd." },
  flare: { name: "Flare", price: 120, max: 6, blurb: "They walk to it. You walk away." },
  molotov: { name: "Molotov", price: 200, max: 6, blurb: "A burning puddle nobody has the sense to avoid." },
  mine: { name: "Mine", price: 220, max: 6, blurb: "Leave it where you were standing." },
};
export const GEAR = {
  vest: { name: "Vest", up: [800, 1800, 3400], blurb: "+25 health each" },
  boots: { name: "Boots", up: [700, 1500, 2800], blurb: "Faster on foot, quicker rushes" },
  gloves: { name: "Gloves", up: [600, 1300, 2500], blurb: "Harder melee, faster reloads" },
};
export const DEAD = {
  walker: { hp: 34, speed: 1.75, r: 0.36, dmg: 9, reach: 0.95, wind: 0.42, pts: 50, cash: 9, mass: 1 },
  runner: { hp: 26, speed: 5.1, r: 0.34, dmg: 7, reach: 0.95, wind: 0.26, pts: 90, cash: 13, mass: 0.8 },
  bloater: { hp: 95, speed: 1.55, r: 0.56, dmg: 0, reach: 1.7, wind: 0.75, pts: 200, cash: 30, mass: 2.2, burst: 4.2 },
  screamer: { hp: 85, speed: 3.3, r: 0.36, dmg: 6, reach: 0.95, wind: 0.4, pts: 350, cash: 55, mass: 1 },
  leaper: { hp: 60, speed: 4.2, r: 0.36, dmg: 14, reach: 1.0, wind: 0.32, pts: 250, cash: 35, mass: 0.9 },
  slicer: { hp: 210, speed: 3.7, r: 0.42, dmg: 24, reach: 1.7, wind: 0.36, pts: 400, cash: 70, mass: 1.6 },
  armoured: { hp: 130, speed: 2.0, r: 0.42, dmg: 13, reach: 1.0, wind: 0.42, pts: 220, cash: 35, mass: 1.8, armour: 0.4 },
  brute: { hp: 1500, speed: 2.7, r: 0.95, dmg: 36, reach: 2.2, wind: 0.6, pts: 2500, cash: 400, mass: 14 },
};
export const LEVELS = {
  easy: { name: "Uneasy", hp: 0.8, dmg: 0.55, count: 1 },
  normal: { name: "Grim", hp: 1, dmg: 0.75, count: 1.25 },
  hard: { name: "Hopeless", hp: 1.25, dmg: 1.2, count: 1.7 },
};
const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const turn = (a, b, by) => { let d = ((b - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; if (d < -Math.PI) d += Math.PI * 2; return a + clamp(d, -by, by); };

// Starting past the first mission comes with something to spend.
export const STIPEND = { wharf: 0, market: 1500, agnes: 4000, crossing: 7500, vigil: 1500 };
export function newKit(cash = 0) {
  return { cash, guns: { rifle: { lvl: 0, clip: 12, reserve: Infinity } }, items: { grenade: 2, flare: 1, molotov: 0, mine: 0 }, gear: { vest: 0, boots: 0, gloves: 0 }, gun: "rifle", item: "grenade" };
}
export const copyKit = (k) => ({ cash: k.cash, gun: k.gun, item: k.item, items: { ...k.items }, gear: { ...k.gear }, guns: Object.fromEntries(Object.entries(k.guns).map(([n, w]) => [n, { ...w, reserve: n === "rifle" ? Infinity : w.reserve }])) });
export const maxHp = (p) => 100 + p.kit.gear.vest * 25;
export const clipSize = (id, lvl) => Math.round(WEAPONS[id].clip * (1 + lvl * 0.25));
export const maxReserve = (id, lvl) => Math.round(WEAPONS[id].reserve * (1 + lvl * 0.25));
export const power = (id, lvl) => WEAPONS[id].dmg * (1 + lvl * 0.35);

export function newGame({ mission = "wharf", players = 1, difficulty = "normal", kits, from = -1, score = 0, seed = 1, stats } = {}) {
  const def = findMission(mission), L = buildLevel(def);
  const g = {
    L, def, difficulty, tune: LEVELS[difficulty], rng: rng(seed * 7919 + def.seed), t: 0, tick: 0, state: "play",
    players: [], dead: [], shells: [], fires: [], lures: [], pickups: [], events: [], score, mult: 1, orbs: 0,
    stats: { kills: 0, shots: 0, hits: 0, hurt: 0, cash: 0, time: 0, ...stats }, beat: 0, siege: null, zone: [0, L.length], safe: null, passed: from,
    flow: new Uint16Array(L.w * L.h), goal: new Uint16Array(L.w * L.h), block: null, dirty: true, nextId: 1, wave: 0, lull: 0, cam: { x: 0, y: 0 }, downAt: 0,
  };
  const spot = from >= 0 ? along(L, L.beats[from].s + 14) : along(L, 1);
  for (let i = 0; i < players; i++) {
    const kit = kits?.[i] ? copyKit(kits[i]) : newKit();
    g.players.push({ i, x: spot.x - spot.dy * (i * 1.6 - (players - 1) * 0.8), y: spot.y + spot.dx * (i * 1.6 - (players - 1) * 0.8), vx: 0, vy: 0, a: spot.a, move: 0, r: 0.36, hp: 0, kit, cool: 0, reload: 0, charge: 0, held: false, melee: 0, meleeCool: 0, dash: 0, dashCool: 0, dashA: 0, hurt: 0, safe: 1.5, down: 0, revive: 0, use: 0, throwCool: 0, kick: 0, step: 0 });
    g.players[i].hp = maxHp(g.players[i]);
  }
  if (def.endless) { const p = along(L, 32); g.players.forEach((q, i) => { q.x = p.x + i * 1.6; q.y = p.y; }); g.lull = 4; g.zone = [0, L.length]; }
  // Restarting at a safehouse: everything before it is over, and its doors stand as they were left.
  for (let i = 0; i <= from; i++) {
    const b = L.beats[i]; b.done = true;
    if (b.gate !== undefined) L.props[b.gate].open = 1;
    if (b.safe) { L.props[b.gateIn].open = i === from ? 0 : 1; L.props[b.gateOut].open = 1; }
  }
  g.beat = from + 1;
  setZone(g);
  rebuild(g);
  if (!def.endless) populate(g, spot);
  g.cam.x = g.players[0].x; g.cam.y = g.players[0].y;
  return g;
}
function setZone(g) {
  let lo = 0, hi = g.L.length;
  g.L.beats.forEach((b) => {
    if (b.safe) { if (g.L.props[b.gateIn].open < 1 && b.done) lo = Math.max(lo, b.s); if (g.L.props[b.gateOut].open < 1 && !b.done) hi = Math.min(hi, b.s + 11); }
    if (b.gate !== undefined && g.L.props[b.gate].open < 1) hi = Math.min(hi, b.s);
  });
  g.zone = [lo, hi];
}
function rebuild(g) {
  g.block = blockGrid(g.L); g.dirty = false;
  g.big = g.L.props.filter((p) => !p.gone);
  // Props are looked up by 8 m cell.
  g.pw = Math.ceil(g.L.w / 8); g.cells = Array.from({ length: g.pw * Math.ceil(g.L.h / 8) }, () => []);
  for (const p of g.big) {
    const R = Math.hypot(p.hx, p.hy) + 1.2;
    for (let y = Math.floor((p.y - R) / 8); y <= Math.floor((p.y + R) / 8); y++) for (let x = Math.floor((p.x - R) / 8); x <= Math.floor((p.x + R) / 8); x++) g.cells[y * g.pw + x]?.push(p);
  }
  g.flowAt = 0;
}
const NONE = [];
const near = (g, x, y) => g.cells[Math.floor(y / 8) * g.pw + Math.floor(x / 8)] || NONE;
const free = (g, x, y) => x > 0 && y > 0 && x < g.L.w && y < g.L.h && !g.block[Math.floor(y) * g.L.w + Math.floor(x)];

// Sleepers scattered down the road, waiting for a noise.
function populate(g, spot) {
  const from = progress(g.L, spot.x, spot.y) + 14;
  for (let s = from; s < g.L.length - 4; s += 1) {
    if (g.rng() > g.def.idle * g.tune.count) continue;
    if (g.L.beats.some((b) => b.safe && s > b.s - 3 && s < b.s + 15)) continue;
    const p = along(g.L, s), o = g.rng.range(-7, 7), x = p.x - p.dy * o, y = p.y + p.dx * o;
    if (free(g, x, y)) Object.assign(spawn(g, g.rng() < 0.93 ? "walker" : "runner", x, y), { awake: false, home: s });
  }
  for (const k of g.L.yards) for (let i = 0; i < 5 * g.tune.count; i++) {
    const x = k.x + g.rng() * k.w, y = k.y + g.rng() * k.h;
    if (free(g, x, y) && Math.hypot(x - spot.x, y - spot.y) > 14) Object.assign(spawn(g, "walker", x, y), { awake: false, home: progress(g.L, x, y) });
  }
}
export function spawn(g, kind, x, y, extra) {
  const d = DEAD[kind], v = g.rng();
  const z = { id: g.nextId++, kind, x, y, vx: 0, vy: 0, kx: 0, ky: 0, a: g.rng() * 6.28, r: d.r, hp: d.hp * g.tune.hp * (kind === "walker" ? 0.8 + v * 0.5 : 1), speed: d.speed * (0.8 + g.rng() * 0.45), awake: true, act: "", at: 0, cool: 0, stun: 0, burn: 0, seed: v, phase: g.rng() * 6, think: g.rng() * 0.3, dx: 0, dy: 0, ...extra };
  z.max = z.hp; g.dead.push(z); return z;
}
// Bring in a pack out of sight, or through a doorway when the street offers nowhere to hide.
function pack(g, n, from) {
  const L = g.L, lead = Math.max(...alive(g).map((p) => progress(L, p.x, p.y)), 0), list = [];
  const grow = 1 + (g.players.length - 1) * 0.5;
  for (const [kind, k] of Object.entries(n)) for (let i = 0; i < Math.max(1, Math.round(k * (DEAD[kind].hp > 500 ? 1 : g.tune.count * grow))); i++) list.push(kind);
  for (const kind of list) {
    if (g.dead.length >= MAX_DEAD) break;
    let best = null, top = -1e9;
    for (let k = 0; k < 26; k++) {
      const dir = from === "ahead" ? 1 : from === "behind" ? -1 : g.rng() < 0.5 ? 1 : -1;
      const s = g.def.endless ? g.rng() * L.length : lead + dir * g.rng.range(6, 34);
      if (s < g.zone[0] + 1 || s > g.zone[1] - 1.5) continue;
      const p = along(L, s), side = g.rng() < 0.5 ? -1 : 1;
      let o = side * (HALF - 0.7), wall = 0;
      const deep = g.def.endless || g.rng() < 0.3;
      if (deep) { let e = HALF; while (e < 40 && openTile(L, p.x - p.dy * side * e, p.y + p.dx * side * e)) e += 1; o = side * (e - 0.8); }
      const x = p.x - p.dy * o, y = p.y + p.dx * o;
      if (!free(g, x, y)) continue;
      if (!openTile(L, x - p.dy * side * 1.6, y + p.dx * side * 1.6)) wall = 1;
      const hidden = Math.abs(x - g.cam.x) > VIEW.x || Math.abs(y - g.cam.y) > VIEW.y;
      const d = Math.min(...alive(g).map((q) => Math.hypot(q.x - x, q.y - y)));
      if (d < 6.5 || (!hidden && !wall)) continue;
      const v = (hidden ? 30 : 0) - Math.abs(d - 20) + g.rng() * 14;
      if (v > top) { top = v; best = { x, y, wall: wall && !hidden, wx: -p.dy * side, wy: p.dx * side }; }
    }
    if (!best) { g.owed = (g.owed || []).concat(kind); continue; }
    const z = spawn(g, kind, best.x + g.rng.range(-0.3, 0.3), best.y + g.rng.range(-0.3, 0.3));
    if (best.wall) { z.x = best.x + best.wx * 1.7; z.y = best.y + best.wy * 1.7; z.rise = 0.9 + g.rng() * 0.8; z.rx = -best.wx * 2.4; z.ry = -best.wy * 2.4; z.rise0 = z.rise; }
  }
}
export const alive = (g) => g.players.filter((p) => !p.down);
const say = (g, type, data) => g.events.push({ type, ...data });

// ---- geometry -------------------------------------------------------------------------------
function pushOut(g, o, slide) {
  // Buildings
  const L = g.L, r = o.r;
  for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!openTile(L, o.x + i * r, o.y + j * r)) {
    if (i) o.x = i > 0 ? Math.floor((o.x + r) / 4) * 4 - r - 1e-3 : Math.ceil((o.x - r) / 4) * 4 + r + 1e-3;
    else o.y = j > 0 ? Math.floor((o.y + r) / 4) * 4 - r - 1e-3 : Math.ceil((o.y - r) / 4) * 4 + r + 1e-3;
  }
  let hit = null;
  for (const p of near(g, o.x, o.y)) {
    if (p.gone || p.open >= 1 || p === slide) continue;
    const dx = o.x - p.x, dy = o.y - p.y, R = p.hx + p.hy + r;
    if (dx > R || dx < -R || dy > R || dy < -R) continue;
    const c = Math.cos(p.a), s = Math.sin(p.a), u = dx * c + dy * s, v = -dx * s + dy * c;
    const qx = clamp(u, -p.hx, p.hx), qy = clamp(v, -p.hy, p.hy), ex = u - qx, ey = v - qy, d2 = ex * ex + ey * ey;
    if (d2 >= r * r) continue;
    let nx, ny, push;
    if (d2 > 1e-9) { const d = Math.sqrt(d2); nx = ex / d; ny = ey / d; push = r - d; }
    else if (p.hx - Math.abs(u) < p.hy - Math.abs(v)) { nx = Math.sign(u) || 1; ny = 0; push = p.hx - Math.abs(u) + r; }
    else { nx = 0; ny = Math.sign(v) || 1; push = p.hy - Math.abs(v) + r; }
    o.x += (nx * c - ny * s) * push; o.y += (nx * s + ny * c) * push; hit = p;
  }
  return hit;
}
// Distance along a ray to the first building or tall prop, and which prop it was.
export function castRay(g, x, y, dx, dy, range, over = false) {
  let best = range, prop = null, wall = false;
  let tx = Math.floor(x / 4), ty = Math.floor(y / 4);
  const ix = Math.sign(dx), iy = Math.sign(dy), ax = ix ? 4 / Math.abs(dx) : 1e9, ay = iy ? 4 / Math.abs(dy) : 1e9;
  let nx = ix ? ((ix > 0 ? (tx + 1) * 4 - x : x - tx * 4) / Math.abs(dx)) : 1e9, ny = iy ? ((iy > 0 ? (ty + 1) * 4 - y : y - ty * 4) / Math.abs(dy)) : 1e9, d = 0;
  while (d < best) {
    if (!openTile(g.L, tx * 4 + 2, ty * 4 + 2)) { best = d; wall = true; break; }
    if (nx < ny) { d = nx; nx += ax; tx += ix; } else { d = ny; ny += ay; ty += iy; }
  }
  for (const p of g.big) {
    if (p.gone || p.open >= 1 || (PROPS[p.kind].low && !over) || PROPS[p.kind].thin) continue;
    const ex = p.x - x, ey = p.y - y, R = p.hx + p.hy;
    const f = ex * dx + ey * dy; if (f < -R || f > best + R || Math.abs(ex * dy - ey * dx) > R) continue;
    const c = Math.cos(p.a), s = Math.sin(p.a), ox = -(ex * c + ey * s), oy = -(-ex * s + ey * c), ux = dx * c + dy * s, uy = -dx * s + dy * c;
    let t0 = 0, t1 = best;
    if (Math.abs(ux) < 1e-9) { if (Math.abs(ox) > p.hx) continue; } else { const a = (-p.hx - ox) / ux, b = (p.hx - ox) / ux; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (Math.abs(uy) < 1e-9) { if (Math.abs(oy) > p.hy) continue; } else { const a = (-p.hy - oy) / uy, b = (p.hy - oy) / uy; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b)); }
    if (t0 < t1 && t0 > 0) { best = t0; prop = p; wall = false; }
  }
  return { d: best, prop, wall };
}
export const sees = (g, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy); return d < 0.6 || castRay(g, a.x, a.y, dx / d, dy / d, d).d >= d - 0.05; };

// ---- harm -----------------------------------------------------------------------------------
// Sleepers past a shut gate stay asleep until it opens.
const inReach = (g, z) => z.home === undefined || (z.home < g.zone[1] && z.home > g.zone[0]);
export function noise(g, x, y, r) { for (const z of g.dead) if (!z.awake && inReach(g, z) && Math.hypot(z.x - x, z.y - y) < r) { z.awake = true; z.cool = Math.max(z.cool, g.rng() * 0.5); } }
function hurtDead(g, z, dmg, o = {}) {
  if (z.gone || z.rise > 0.6) return;
  if (z.kind === "armoured" && !o.blast && !o.fire && !o.crit && !o.heavy) dmg *= DEAD.armoured.armour;
  z.hp -= dmg; z.awake = true;
  const m = DEAD[z.kind].mass;
  z.kx += ((o.dx || 0) * (o.push ?? 1.6)) / m; z.ky += ((o.dy || 0) * (o.push ?? 1.6)) / m;
  if (dmg > 12 && m < 2) z.flinch = 0.16;
  if (!o.fire) say(g, "hit", { x: z.x, y: z.y, dx: o.dx || 0, dy: o.dy || 0, dmg, kind: z.kind, crit: o.crit, armour: z.kind === "armoured" && !o.crit && !o.blast });
  if (z.hp <= 0) kill(g, z, o);
}
function kill(g, z, o) {
  z.gone = true; g.stats.kills++;
  const d = DEAD[z.kind], pts = Math.round(d.pts * (o.crit ? 1.5 : 1)) * g.mult;
  g.score += pts;
  const gib = o.blast || (o.heavy && z.hp < -20) || z.hp < -z.max * 0.9;
  say(g, "die", { z, x: z.x, y: z.y, dx: o.dx || 0, dy: o.dy || 0, gib, crit: o.crit, fire: z.burn > 0 || o.fire, pts, push: o.push || 1.6 });
  const n = d.cash * g.rng.range(0.7, 1.3);
  drop(g, "cash", z.x, z.y, Math.round(n));
  if (g.rng() < 0.13 || d.pts >= 200) drop(g, "orb", z.x, z.y, 1);
  const low = g.players.some((p) => p.hp < maxHp(p) * 0.5);
  if (g.rng() < (low ? 0.045 : 0.012) || z.kind === "brute") drop(g, "health", z.x, z.y, 35);
  if (g.rng() < 0.05 || z.kind === "brute") drop(g, "ammo", z.x, z.y, 1);
  if (z.kind === "bloater") g.shells.push({ kind: "burst", x: z.x, y: z.y, t: 0.12, r: d.burst, dmg: 60, owner: -1 });
}
function drop(g, kind, x, y, n) {
  if (g.pickups.length > 160) g.pickups.shift();
  const a = g.rng() * 6.28, v = g.rng.range(0.6, 2.4);
  g.pickups.push({ id: g.nextId++, kind, x, y, n, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, r: 0.2 });
}
function hurtPlayer(g, p, dmg, o = {}) {
  if (p.down || p.safe > 0 || p.dash > 0 || g.state !== "play") return;
  dmg *= g.tune.dmg; p.hp -= dmg; p.hurt = 1; g.stats.hurt += dmg;
  if (dmg > 2) { g.mult = Math.max(1, Math.floor(g.mult * 0.8)); g.orbs = 0; }
  say(g, "ouch", { x: p.x, y: p.y, i: p.i, dmg, dx: o.dx || 0, dy: o.dy || 0 });
  if (p.hp > 0) return;
  p.hp = 0; p.down = 18; p.revive = 0; p.charge = 0; p.reload = 0;
  say(g, "down", { x: p.x, y: p.y, i: p.i });
  if (!alive(g).length) { g.state = "lost"; say(g, "lost", {}); }
}
export function explode(g, x, y, r, dmg, o = {}) {
  say(g, "boom", { x, y, r, kind: o.kind || "blast" });
  noise(g, x, y, 34);
  for (const z of g.dead) {
    const dx = z.x - x, dy = z.y - y, d = Math.hypot(dx, dy); if (d > r + z.r) continue;
    const k = 1 - 0.65 * (d / (r + z.r));
    hurtDead(g, z, dmg * k * (z.kind === "bloater" ? 2 : 1), { dx: dx / (d || 1), dy: dy / (d || 1), push: 13 * k, blast: true });
    if (!z.gone && o.fire) z.burn = Math.max(z.burn, 3);
  }
  for (const p of g.players) {
    const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d > r) continue;
    hurtPlayer(g, p, dmg * 0.3 * (1 - 0.7 * (d / r)), { dx: dx / (d || 1), dy: dy / (d || 1) });
    p.vx += (dx / (d || 1)) * 7; p.vy += (dy / (d || 1)) * 7;
  }
  for (const q of near(g, x, y).concat(NONE)) if (q.hp > 0 && Math.hypot(q.x - x, q.y - y) < r + q.hx * 0.5) hurtProp(g, q, dmg * 0.8);
}
function hurtProp(g, p, dmg) {
  const d = PROPS[p.kind]; if (!d.hp || p.hp <= 0 || p.gone) return;
  p.hp -= dmg;
  if (p.alarm) { p.alarm = false; p.ringing = 9; g.lures.push({ x: p.x, y: p.y, t: 9, r: 30, prop: p.id }); say(g, "alarm", { x: p.x, y: p.y }); noise(g, p.x, p.y, 34); }
  if (p.hp <= 0) p.fuse = p.kind === "drum" ? 0.08 : 0.15;
  else if (d.blast > 5 && p.hp < d.hp * 0.45 && !p.burning) { p.burning = 4.5; say(g, "ignite", { x: p.x, y: p.y }); }
}
function hurtFire(g, x, y, r, t, dmg) { g.fires.push({ x, y, r, t, t0: t, dmg }); }

// ---- weapons --------------------------------------------------------------------------------
function shoot(g, p, heavy) {
  const id = p.kit.gun, w = WEAPONS[id], k = p.kit.guns[id];
  const dmg = power(id, k.lvl) * (heavy ? 5.5 : 1), cx = Math.cos(p.a), cy = Math.sin(p.a);
  const mx = p.x + cx * 0.75, my = p.y + cy * 0.75;
  k.clip -= heavy ? Math.min(3, k.clip) : 1; p.cool = 1 / w.rate; p.kick = heavy ? 1.6 : 1; g.stats.shots++;
  noise(g, p.x, p.y, w.flame ? 12 : 24);
  if (w.shell) {
    // A launcher arcs to where the player is pointing, up to its range.
    const reach = clamp(p.reach || 12, 3, w.range), T = 0.28 + reach / 32;
    g.shells.push({ kind: "shell", x: mx, y: my, z: 1.2, vx: (cx * reach) / T, vy: (cy * reach) / T, vz: 7 * T - 1.2 / T, g: 14, t: T, r: w.blast * (1 + k.lvl * 0.12), dmg, owner: p.i });
    say(g, "shot", { gun: id, x: mx, y: my, a: p.a, i: p.i }); return;
  }
  if (w.flame) {
    const reach = castRay(g, p.x, p.y, cx, cy, w.range * (1 + k.lvl * 0.1)).d;
    say(g, "flame", { x: mx, y: my, a: p.a, reach, i: p.i });
    for (const z of g.dead) {
      const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy); if (d > reach + z.r) continue;
      if ((dx * cx + dy * cy) / (d || 1) > 1 - 0.09 - 0.25 / (1 + d)) { hurtDead(g, z, dmg, { dx: cx, dy: cy, push: 0.25, fire: true }); z.burn = 3.2; g.stats.hits += 0.05; }
    }
    if (g.rng() < 0.05) hurtFire(g, p.x + cx * reach * 0.8, p.y + cy * reach * 0.8, 0.9, 2, 14);
    return;
  }
  if (w.chain) {
    const pts = [[mx, my]], hit = new Set(); let x = p.x, y = p.y, ax = cx, ay = cy, range = w.range, cone = 0.86;
    for (let i = 0; i < w.chain + k.lvl; i++) {
      let best = null, bd = range;
      for (const z of g.dead) { if (hit.has(z) || z.rise > 0.6) continue; const dx = z.x - x, dy = z.y - y, d = Math.hypot(dx, dy); if (d < bd && (dx * ax + dy * ay) / (d || 1) > cone && sees(g, { x, y }, z)) { bd = d; best = z; } }
      if (!best) break;
      hit.add(best); pts.push([best.x, best.y]); x = best.x; y = best.y; range = 5; cone = -1; best.stun = 1.6;
      hurtDead(g, best, dmg * 0.88 ** i, { dx: ax, dy: ay, push: 1 }); g.stats.hits += i ? 0 : 1;
    }
    if (pts.length === 1) { const d = castRay(g, mx, my, cx, cy, 7).d; pts.push([mx + cx * d, my + cy * d]); }
    say(g, "arc", { pts, i: p.i }); return;
  }
  say(g, "shot", { gun: id, x: mx, y: my, a: p.a, heavy, i: p.i });
  let landed = false;
  for (let n = 0; n < (w.pellets || 1); n++) {
    const a = p.a + (g.rng() + g.rng() - 1) * w.spread * (heavy ? 0 : 1), dx = Math.cos(a), dy = Math.sin(a);
    const ray = castRay(g, p.x, p.y, dx, dy, w.range), line = [];
    for (const z of g.dead) {
      if (z.rise > 0.6) continue;
      const ex = z.x - p.x, ey = z.y - p.y, f = ex * dx + ey * dy; if (f < 0 || f > ray.d + 0.2) continue;
      const off = Math.abs(ex * dy - ey * dx); if (off < z.r + (heavy ? 0.16 : 0.07)) line.push([f, off, z]);
    }
    line.sort((q, r) => q[0] - r[0]);
    let left = heavy ? 12 : w.pierce, end = ray.d, power = dmg;
    for (const [f, off, z] of line) {
      const crit = !w.pellets && off < 0.085 && g.rng() < 0.6;
      hurtDead(g, z, power * (crit ? 2 : 1), { dx, dy, push: w.push ? w.push * (1 - f / (w.range + 2)) : heavy ? 6 : 1.7, crit, heavy });
      landed = true; power *= heavy ? 0.92 : 0.6; if (--left <= 0 || z.kind === "brute") { end = f; break; }
    }
    if (left > 0 && ray.prop) hurtProp(g, ray.prop, power);
    say(g, "trace", { x: mx, y: my, x1: p.x + dx * end, y1: p.y + dy * end, heavy, thin: !!w.pellets, stop: left > 0 && end < w.range - 0.1, steel: ray.prop && PROPS[ray.prop.kind].steel });
  }
  if (landed) g.stats.hits++;
}
function reload(g, p) {
  const k = p.kit.guns[p.kit.gun], w = WEAPONS[p.kit.gun];
  if (p.reload > 0 || k.clip >= clipSize(p.kit.gun, k.lvl) || k.reserve <= 0) return;
  p.reload = p.reload0 = w.reload * (1 - p.kit.gear.gloves * 0.12); p.charge = 0; say(g, "reload", { gun: p.kit.gun, i: p.i, t: p.reload });
}
function throwItem(g, p) {
  const id = p.kit.item; if (!(p.kit.items[id] > 0) || p.throwCool > 0) { if (!(p.kit.items[id] > 0) && p.throwCool <= 0) { say(g, "empty", { i: p.i }); p.throwCool = 0.4; } return; }
  p.kit.items[id]--; p.throwCool = 0.55; p.toss = 0.35;
  if (id === "mine") { g.shells.push({ kind: "mine", x: p.x, y: p.y, z: 0, t: 1, r: 3.8, dmg: 170, owner: p.i }); say(g, "place", { x: p.x, y: p.y }); return; }
  const reach = clamp(p.reach || 9, 2, 13), T = 0.45 + reach / 24;
  g.shells.push({ kind: id, x: p.x, y: p.y, z: 1.5, vx: (Math.cos(p.a) * reach) / T, vy: (Math.sin(p.a) * reach) / T, vz: 7 * T - 1.5 / T, g: 14, t: id === "grenade" ? 1.9 : id === "flare" ? 9 : T, r: 4.6, dmg: 150, owner: p.i, spin: g.rng() * 9 });
  say(g, "throw", { x: p.x, y: p.y, item: id });
}
function melee(g, p) {
  p.melee = 0.28; p.meleeCool = 0.55; say(g, "swing", { x: p.x, y: p.y, a: p.a, i: p.i });
  const cx = Math.cos(p.a), cy = Math.sin(p.a), dmg = 26 * (1 + p.kit.gear.gloves * 0.45);
  for (const z of g.dead) { const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy); if (d < 1.75 + z.r && (dx * cx + dy * cy) / (d || 1) > 0.25) { hurtDead(g, z, dmg, { dx: cx, dy: cy, push: 9, crit: true }); z.stun = Math.max(z.stun, z.kind === "brute" ? 0 : 0.5); } }
}

// ---- the living ------------------------------------------------------------------------------
function movePlayer(g, p, q, dt) {
  for (const k of ["cool", "meleeCool", "dashCool", "throwCool", "safe", "melee", "toss"]) p[k] = Math.max(0, (p[k] || 0) - dt);
  p.hurt = Math.max(0, p.hurt - dt * 2); p.kick = Math.max(0, p.kick - dt * 9);
  if (p.down) {
    p.vx = p.vy = 0; p.move = 0; p.down -= dt;
    const pal = alive(g).find((o) => Math.hypot(o.x - p.x, o.y - p.y) < 1.7);
    p.revive = pal ? p.revive + dt / 2.2 : Math.max(0, p.revive - dt);
    if (p.revive >= 1) { p.down = 0; p.hp = maxHp(p) * 0.5; p.safe = 2; say(g, "up", { x: p.x, y: p.y, i: p.i }); }
    else if (p.down <= 0) p.down = 0.01; // bled out: waits for the next safehouse or for help
    return;
  }
  let mx = q.mx || 0, my = q.my || 0; const m = Math.hypot(mx, my); if (m > 1) { mx /= m; my /= m; }
  if (q.aim !== undefined && q.aim !== null) { p.a = q.aim; p.reach = q.reach; }
  else if (m > 0.2) { p.a = turn(p.a, Math.atan2(my, mx), dt * 12); p.reach = 9; }
  const k = p.kit.guns[p.kit.gun], w = WEAPONS[p.kit.gun];
  if (q.dash && p.dashCool <= 0 && p.dash <= 0) {
    p.dash = 0.24; p.dashCool = 1.7 - p.kit.gear.boots * 0.25; p.dashA = m > 0.2 ? Math.atan2(my, mx) : p.a; p.dashHit = new Set(); say(g, "dash", { x: p.x, y: p.y, i: p.i });
  }
  let speed = (4.5 + p.kit.gear.boots * 0.35) * (q.fire && w.auto ? 0.72 : p.charge > 0.2 ? 0.7 : p.reload > 0 ? 0.85 : 1);
  if (p.dash > 0) {
    p.dash -= dt; p.vx = Math.cos(p.dashA) * 14; p.vy = Math.sin(p.dashA) * 14;
    for (const z of g.dead) if (!p.dashHit.has(z) && Math.hypot(z.x - p.x, z.y - p.y) < z.r + 0.85) {
      p.dashHit.add(z); const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy) || 1; z.stun = Math.max(z.stun, z.kind === "brute" ? 0 : 0.7); hurtDead(g, z, 8, { dx: dx / d, dy: dy / d, push: 10 });
    }
  } else { const e = Math.min(1, dt * 13); p.vx += (mx * speed - p.vx) * e; p.vy += (my * speed - p.vy) * e; }
  const ox = p.x, oy = p.y;
  p.x += p.vx * dt; p.y += p.vy * dt;
  // Bodies in the way: living push past walkers slowly.
  for (const z of g.dead) if (p.dash <= 0 && !(z.rise > 0)) { const dx = p.x - z.x, dy = p.y - z.y, R = z.r + p.r * 0.8, d2 = dx * dx + dy * dy; if (d2 < R * R && d2 > 1e-6) { const d = Math.sqrt(d2), f = R - d, share = DEAD[z.kind].mass > 4 ? 1 : 0.55; p.x += (dx / d) * f * share; p.y += (dy / d) * f * share; z.x -= (dx / d) * f * (1 - share); z.y -= (dy / d) * f * (1 - share); } }
  pushOut(g, p); pushOut(g, p);
  // However hard the shove, nobody goes through a wall or a shut gate.
  const far = Math.hypot(p.x - ox, p.y - oy);
  if (far > 0.05 && castRay(g, ox, oy, (p.x - ox) / far, (p.y - oy) / far, far, true).d < far - 1e-6) { p.x = ox; p.y = oy; p.vx *= 0.3; p.vy *= 0.3; }
  if (g.players.length > 1) for (const o of g.players) if (o !== p) { p.x = clamp(p.x, o.x - 25, o.x + 25); p.y = clamp(p.y, o.y - 14, o.y + 14); }
  p.move = Math.hypot(p.vx, p.vy);
  p.step += p.move * dt; if (p.step > 1.5) { p.step = 0; say(g, "step", { x: p.x, y: p.y }); }

  if (q.weapon) { const own = Object.keys(WEAPONS).filter((n) => p.kit.guns[n]); const i = own.indexOf(p.kit.gun); const next = typeof q.weapon === "string" ? q.weapon : own[(i + q.weapon + own.length) % own.length]; if (p.kit.guns[next] && next !== p.kit.gun) { p.kit.gun = next; p.reload = p.charge = 0; p.cool = 0.15; say(g, "swap", { i: p.i }); } }
  if (q.item) { const own = Object.keys(ITEMS), i = own.indexOf(p.kit.item); if (typeof q.item === "string") p.kit.item = q.item; else for (let n = 1; n <= own.length; n++) { const id = own[(i + q.item * n + own.length * 4) % own.length]; if (p.kit.items[id] > 0) { p.kit.item = id; break; } } }
  if (p.reload > 0) {
    p.reload -= dt;
    if (p.reload <= 0) { const id = p.kit.gun, kk = p.kit.guns[id], want = Math.min(clipSize(id, kk.lvl) - kk.clip, kk.reserve); kk.clip += want; kk.reserve -= want; p.reload = 0; say(g, "loaded", { i: p.i }); }
  }
  if (q.reload) reload(g, p);
  if (q.melee && p.meleeCool <= 0) { melee(g, p); p.charge = 0; }
  if (q.throw && !p.threw) throwItem(g, p); p.threw = !!q.throw;
  if (p.melee <= 0 && p.reload <= 0) {
    const kk = p.kit.guns[p.kit.gun], ww = WEAPONS[p.kit.gun];
    if (ww.charge) {
      // Tap: shoot at once. Keep holding: the next shot is a charged one.
      if (q.fire && !p.held && p.cool <= 0 && kk.clip > 0) { shoot(g, p, false); p.charge = 0; }
      else if (q.fire && kk.clip > 0) { const c = p.charge; p.charge = Math.min(1, p.charge + dt / ww.charge); if (c < 1 && p.charge >= 1) say(g, "charged", { i: p.i }); }
      else if (!q.fire && p.held) { if (p.charge >= 1 && kk.clip > 0) shoot(g, p, true); p.charge = 0; }
    } else if (q.fire && p.cool <= 0 && kk.clip > 0) shoot(g, p, false);
    if (kk.clip <= 0 && (q.fire || ww.charge)) { if (kk.reserve > 0) reload(g, p); else if (!p.held) { say(g, "empty", { i: p.i }); p.kit.gun = "rifle"; } }
  }
  p.held = !!q.fire;
  use(g, p, q, dt);
}
// Whatever is close enough to search or switch on.
export function reachable(g, p) {
  let best = null, bd = 1e9;
  for (const q of near(g, p.x, p.y)) {
    const winch = q.kind === "winch" && g.L.beats.some((b) => b.winch === q.id && !b.on), loot = !winch && (PROPS[q.kind].loot || q.loot) && !q.empty && !(PROPS[q.kind].hp && q.hp <= 0);
    if (!winch && !loot) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y) - Math.max(q.hx, q.hy); if (d < 1.6 && d < bd) { bd = d; best = { prop: q, winch }; }
  }
  return best;
}
function use(g, p, q, dt) {
  const it = q.use ? reachable(g, p) : null;
  if (!it) { p.use = 0; return; }
  p.use += dt / (it.winch ? 0.7 : 0.35); if (p.use < 1) return;
  p.use = 0;
  if (it.winch) { startSiege(g, g.L.beats.find((b) => b.winch === it.prop.id)); return; }
  const o = it.prop; o.empty = true; say(g, "open", { x: o.x, y: o.y, id: o.id });
  const n = o.rich ? 9 : 3; for (let i = 0; i < n; i++) drop(g, "cash", o.x, o.y, Math.round(g.rng.range(18, 42)));
  if (o.rich || g.rng() < 0.4) drop(g, "health", o.x, o.y, 35);
  if (o.rich || g.rng() < 0.5) drop(g, "ammo", o.x, o.y, 1);
  if (o.rich || g.rng() < 0.35) drop(g, g.rng.pick(Object.keys(ITEMS)), o.x, o.y, 1);
  for (let i = 0; i < (o.rich ? 3 : 0); i++) drop(g, "orb", o.x, o.y, 1);
  if (o.alarm && g.rng() < 0.6) hurtProp(g, o, 0.01);
}
function startSiege(g, b) {
  b.on = true; g.siege = { b, t: 0, wave: 0 }; say(g, "winch", { x: g.L.props[b.winch].x, y: g.L.props[b.winch].y, evac: b.evac, hold: b.hold }); noise(g, g.L.props[b.winch].x, g.L.props[b.winch].y, 60);
}
function pickup(g, k, p) {
  const kit = p.kit;
  if (k.kind === "cash") { g.players.forEach((q) => (q.kit.cash += k.n)); g.stats.cash += k.n; }
  else if (k.kind === "orb") { if (++g.orbs >= 1) { g.mult = Math.min(99, g.mult + 1); g.orbs = 0; } }
  else if (k.kind === "health") { if (p.hp >= maxHp(p)) return false; p.hp = Math.min(maxHp(p), p.hp + k.n); }
  else if (k.kind === "ammo") { const own = Object.keys(kit.guns).filter((n) => n !== "rifle" && kit.guns[n].reserve < maxReserve(n, kit.guns[n].lvl)); if (!own.length) { g.players.forEach((q) => (q.kit.cash += 25)); } for (const n of own) kit.guns[n].reserve = Math.min(maxReserve(n, kit.guns[n].lvl), kit.guns[n].reserve + Math.ceil(WEAPONS[n].clip * 0.9)); }
  else { if (kit.items[k.kind] >= ITEMS[k.kind].max) return false; kit.items[k.kind]++; }
  say(g, "take", { kind: k.kind, n: k.n, x: k.x, y: k.y, i: p.i }); return true;
}

// ---- the dead --------------------------------------------------------------------------------
function think(g, z, dt) {
  const d = DEAD[z.kind];
  z.cool -= dt; z.stun -= dt; z.flinch = (z.flinch || 0) - dt;
  if (z.rise > 0) { z.rise -= dt; const k = dt / z.rise0; z.x += z.rx * k; z.y += z.ry * k; z.a = Math.atan2(z.ry, z.rx); z.move = 1.5; return; }
  if (z.burn > 0) { z.burn -= dt; hurtDead(g, z, 13 * dt * (z.kind === "brute" ? 2.2 : 1), { fire: true }); if (z.gone) return; if (g.rng() < dt * 1.3) for (const o of g.dead) if (!o.burn && !o.gone && Math.hypot(o.x - z.x, o.y - z.y) < 1.1) { o.burn = 2.4; break; } }
  let want = 0, wx = 0, wy = 0, target = null, bd = 1e9;
  for (const p of g.players) { if (p.down) continue; const e = Math.hypot(p.x - z.x, p.y - z.y); if (e < bd) { bd = e; target = p; } }
  if (!z.awake) {
    if (target && bd < 11 && inReach(g, z) && g.tick % 10 === z.id % 10 && (bd < 4 || (sees(g, z, target)))) { z.awake = true; say(g, "groan", { x: z.x, y: z.y, kind: z.kind }); }
    z.think -= dt; if (z.think < 0) { z.think = g.rng.range(1, 4); const a = g.rng() * 6.28, w = g.rng() < 0.5 ? 1 : 0; z.dx = Math.cos(a) * w; z.dy = Math.sin(a) * w; }
    wx = z.dx; wy = z.dy; want = 0.45;
  } else if (z.stun > 0) want = 0;
  else {
    // Noise and light win over flesh, for everything but the biggest.
    let lure = null; if (z.kind !== "brute" && z.kind !== "slicer" && z.kind !== "bloater") for (const l of g.lures) { const e = Math.hypot(l.x - z.x, l.y - z.y); if (e < l.r && (!lure || e < lure.e) && !(bd < 1.6)) lure = { l, e }; }
    const aim = lure ? lure.l : target;
    if (!aim) { want = 0.3; wx = Math.cos(z.a); wy = Math.sin(z.a); }
    else {
      const dx = aim.x - z.x, dy = aim.y - z.y, e = Math.hypot(dx, dy) || 1;
      z.think -= dt;
      if (z.think <= 0) {
        z.think = 0.18 + g.rng() * 0.15;
        z.direct = e < 14 && sees(g, z, aim) && clearWalk(g, z, dx / e, dy / e, Math.min(e, 5));
        if (!z.direct && !lure) { const f = downhill(g, z.x, z.y); if (f) { z.dx = f[0]; z.dy = f[1]; } else { z.dx = dx / e; z.dy = dy / e; } }
      }
      if (z.direct || lure) { wx = dx / e; wy = dy / e; } else { wx = z.dx; wy = z.dy; }
      want = z.speed;
      if (lure && e < 1.8) want = 0;
      if (!lure && target) attack(g, z, d, target, bd, dx / e, dy / e, dt);
      if (z.act) want = z.act === "leap" ? 0 : z.act === "charge" ? 0 : z.kind === "slicer" ? 0.8 : 0.15;
    }
  }
  if (z.side > 0) { z.side -= dt; wx = z.sx; wy = z.sy; }
  if (z.flinch > 0) want *= 0.25;
  const e = Math.min(1, dt * (z.kind === "brute" ? 4 : 7));
  z.vx += (wx * want - z.vx) * e; z.vy += (wy * want - z.vy) * e;
  if (z.act === "leap" && z.at < 0.55) { z.vx = z.lx; z.vy = z.ly; }
  if (z.act === "charge" && z.at < 1.5) { z.vx = z.lx; z.vy = z.ly; }
  z.x += (z.vx + z.kx) * dt; z.y += (z.vy + z.ky) * dt;
  const f = Math.exp(-dt * 7); z.kx *= f; z.ky *= f;
  // Snagged on something: shuffle sideways for a moment.
  if (g.tick % 40 === z.id % 40) { if (want > 1 && z.px !== undefined && Math.hypot(z.x - z.px, z.y - z.py) < 0.22) { const a = Math.atan2(wy, wx) + (g.rng() < 0.5 ? 1.7 : -1.7); z.side = 0.45; z.sx = Math.cos(a); z.sy = Math.sin(a); } z.px = z.x; z.py = z.y; }
  z.move = Math.hypot(z.vx, z.vy);
  if (z.move > 0.2 && z.stun <= 0) z.a = turn(z.a, Math.atan2(z.vy, z.vx), dt * 7);
}
function clearWalk(g, z, dx, dy, d) {
  for (let s = 0.6; s < d; s += 0.6) if (g.block[Math.floor(z.y + dy * s) * g.L.w + Math.floor(z.x + dx * s)]) return false;
  return true;
}
function downhill(g, x, y, f = g.flow) {
  const W = g.L.w, cx = Math.floor(x), cy = Math.floor(y), at = (i, j) => f[(cy + j) * W + cx + i] ?? 65535;
  let best = at(0, 0), bx = 0, by = 0;
  if (best === 65535) {
    // Standing in a cell the grid calls blocked: make for the nearest one it does not.
    let near = 1e9;
    for (let j = -4; j <= 4; j++) for (let i = -4; i <= 4; i++) { if (at(i, j) === 65535) continue; const ex = cx + i + 0.5 - x, ey = cy + j + 0.5 - y, d = Math.hypot(ex, ey); if (d < near) { near = d; bx = ex; by = ey; } }
  } else for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const v = at(i, j); if ((!i && !j) || v === 65535 || (i && j && (at(i, 0) === 65535 || at(0, j) === 65535))) continue;
    const c = v + (i && j ? 0.4 : 0); if (c < best) { best = c; bx = cx + i + 0.5 - x; by = cy + j + 0.5 - y; }
  }
  const d = Math.hypot(bx, by); return d ? [bx / d, by / d] : null;
}
function attack(g, z, d, p, dist, ux, uy, dt) {
  if (z.act) {
    z.at -= dt;
    if (z.act === "leap") {
      if (z.at < 0.55 && !z.did && dist < 0.95) { z.did = true; hurtPlayer(g, p, d.dmg, { dx: ux, dy: uy }); p.vx += ux * 5; p.vy += uy * 5; }
    } else if (z.act === "charge") {
      if (z.at < 1.5) {
        if (dist < 1.6 && !z.did) { z.did = true; hurtPlayer(g, p, d.dmg * 1.1, { dx: ux, dy: uy }); p.vx += ux * 13; p.vy += uy * 13; }
        for (const o of g.dead) if (o !== z && Math.hypot(o.x - z.x, o.y - z.y) < 1.4) { o.kx += (o.x - z.x) * 5; o.ky += (o.y - z.y) * 5; }
      }
    } else if (z.at <= 0 && !z.did) {
      z.did = true;
      if (z.kind === "bloater") { z.hp = 0; kill(g, z, { blast: true }); return; }
      if (z.kind === "screamer" && z.act === "scream") { say(g, "scream", { x: z.x, y: z.y }); noise(g, z.x, z.y, 60); z.calls = (z.calls || 0) + 1; pack(g, { walker: 3, runner: 3 }, "around"); }
      else for (const q of g.players) { const dx = q.x - z.x, dy = q.y - z.y, e = Math.hypot(dx, dy) || 1; if (e < d.reach + 0.35 && (q === p || z.kind === "brute")) { hurtPlayer(g, q, d.dmg, { dx: dx / e, dy: dy / e }); if (z.kind === "brute") { q.vx += (dx / e) * 11; q.vy += (dy / e) * 11; } } }
      if (z.kind === "brute") say(g, "slam", { x: z.x + ux * 1.4, y: z.y + uy * 1.4 });
    }
    if (z.at <= -0.22) { z.act = ""; z.cool = z.kind === "brute" ? 0.9 : z.kind === "slicer" ? 0.25 : 0.5 + g.rng() * 0.4; }
    return;
  }
  if (z.cool > 0) return;
  const go = (act, t) => { z.act = act; z.at = t; z.did = false; z.a = Math.atan2(uy, ux); };
  if (z.kind === "leaper" && dist > 2.4 && dist < 7 && z.direct) { go("leap", 0.55 + 0.35); z.lx = ux * Math.min(13, dist / 0.42); z.ly = uy * Math.min(13, dist / 0.42); say(g, "crouch", { x: z.x, y: z.y }); z.cool = 0; return; }
  if (z.kind === "brute" && dist > 5 && dist < 13 && z.direct && g.rng() < dt * 0.9) { go("charge", 1.5 + 0.7); z.lx = ux * 9; z.ly = uy * 9; say(g, "roar", { x: z.x, y: z.y }); return; }
  if (z.kind === "screamer" && dist < 11 && (z.calls || 0) < 2 && z.direct) { go("scream", 1.3); z.cool = 6; say(g, "breath", { x: z.x, y: z.y }); return; }
  if (dist < d.reach) { go("swipe", d.wind); say(g, "swipe", { x: z.x, y: z.y, kind: z.kind }); }
}
function separate(g) {
  const cells = new Map(), key = (x, y) => Math.floor(x / 1.6) + Math.floor(y / 1.6) * 4096;
  for (const z of g.dead) { const k = key(z.x, z.y); const c = cells.get(k); if (c) c.push(z); else cells.set(k, [z]); }
  for (const z of g.dead) {
    if (z.rise > 0) continue;
    const k = key(z.x, z.y);
    for (const o of [k, k + 1, k + 4095, k + 4096, k + 4097]) { const c = cells.get(o); if (c) for (const q of c) {
      if (q === z || (o === k && q.id < z.id) || q.rise > 0) continue;
      const dx = q.x - z.x, dy = q.y - z.y, R = (z.r + q.r) * 0.95, d2 = dx * dx + dy * dy; if (d2 >= R * R || d2 < 1e-9) continue;
      const d = Math.sqrt(d2), f = (R - d) * 0.5, mz = DEAD[z.kind].mass, mq = DEAD[q.kind].mass, a = mq / (mz + mq);
      z.x -= (dx / d) * f * a * 1.2; z.y -= (dy / d) * f * a * 1.2; q.x += (dx / d) * f * (1 - a) * 1.2; q.y += (dy / d) * f * (1 - a) * 1.2;
    } }
  }
}

// ---- things in flight, on fire, or ringing ------------------------------------------------------
function moveShells(g, dt) {
  for (const s of g.shells) {
    if (s.kind === "burst") { s.t -= dt; if (s.t <= 0) { s.gone = true; explode(g, s.x, s.y, s.r, s.dmg, { kind: "bile" }); } continue; }
    if (s.kind === "mine") { s.t -= dt; if (s.t < 0 && g.dead.some((z) => Math.hypot(z.x - s.x, z.y - s.y) < 1.1 + z.r && !(z.rise > 0))) { s.gone = true; explode(g, s.x, s.y, s.r, s.dmg); } continue; }
    if (!s.still) {
      const d = Math.hypot(s.vx, s.vy); 
      if (d > 0.1) { const ray = castRay(g, s.x, s.y, s.vx / d, s.vy / d, d * dt + 0.15); if (ray.d < d * dt + 0.12 && (ray.wall || PROPS[ray.prop.kind].h > s.z)) { if (s.kind === "shell") s.t = 0; else { s.vx *= -0.3; s.vy *= -0.3; } } }
      s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt; s.vz -= s.g * dt;
      if (s.kind === "shell" && g.dead.some((z) => s.z < 1.9 && Math.hypot(z.x - s.x, z.y - s.y) < z.r + 0.2)) s.t = 0;
      if (s.z <= 0.08 && s.vz < 0) {
        s.z = 0.08; if (s.kind === "molotov" || s.kind === "shell") s.t = 0;
        else { s.vz *= -0.35; s.vx *= 0.5; s.vy *= 0.5; if (Math.abs(s.vz) < 0.6) { s.still = true; } if (s.kind === "grenade") say(g, "clink", { x: s.x, y: s.y }); }
      }
      if (s.kind === "flare" && !s.lure && s.z < 0.5 && s.vz < 1) { s.lure = { x: s.x, y: s.y, t: s.t, r: 17 }; g.lures.push(s.lure); noise(g, s.x, s.y, 17); }
      if (s.lure) { s.lure.x = s.x; s.lure.y = s.y; }
    }
    s.t -= dt;
    if (s.t > 0) continue;
    s.gone = true;
    if (s.kind === "grenade" || s.kind === "shell") explode(g, s.x, s.y, s.r, s.dmg);
    if (s.kind === "molotov") { say(g, "smash", { x: s.x, y: s.y }); hurtFire(g, s.x, s.y, 2.9, 7, 30); noise(g, s.x, s.y, 20); }
  }
  g.shells = g.shells.filter((s) => !s.gone);
  for (const l of g.lures) l.t -= dt; g.lures = g.lures.filter((l) => l.t > 0);
  for (const f of g.fires) {
    f.t -= dt;
    if (g.tick % 6 === 0) {
      for (const z of g.dead) if (Math.hypot(z.x - f.x, z.y - f.y) < f.r + z.r * 0.5) { z.burn = Math.max(z.burn, 2.2); hurtDead(g, z, f.dmg * 0.1, { fire: true }); }
      for (const p of g.players) if (Math.hypot(p.x - f.x, p.y - f.y) < f.r) hurtPlayer(g, p, 1.8);
      for (const q of near(g, f.x, f.y)) if (q.hp > 0 && Math.hypot(q.x - f.x, q.y - f.y) < f.r + q.hy) hurtProp(g, q, 3);
    }
  }
  g.fires = g.fires.filter((f) => f.t > 0);
  for (const p of g.L.props) {
    if (p.ringing > 0) p.ringing -= dt;
    if (p.burning > 0 && p.hp > 0) { p.burning -= dt; if (p.burning <= 0) { p.hp = 0; p.fuse = 0.01; } }
    if (p.fuse > 0) {
      p.fuse -= dt; if (p.fuse > 0) continue;
      const d = PROPS[p.kind]; p.hp = 0; p.wreck = true; p.ringing = 0; p.scorch = g.t; g.lures = g.lures.filter((l) => l.prop !== p.id);
      if (p.kind === "drum") { p.gone = true; g.dirty = true; }
      explode(g, p.x, p.y, d.blast, p.kind === "drum" ? 120 : 210, { kind: p.kind === "drum" ? "drum" : "car", fire: true }); hurtFire(g, p.x, p.y, d.blast * 0.42, 6, 22);
    }
  }
}

// ---- the script ------------------------------------------------------------------------------
function director(g, dt) {
  const L = g.L, up = alive(g); if (!up.length) return;
  if (g.owed?.length && g.tick % 30 === 0) { const n = {}; for (const k of g.owed.splice(0, 8)) n[k] = 1 / g.tune.count; pack(g, n, "around"); }
  if (g.def.endless) {
    if (g.lull > 0) { g.lull -= dt; if (g.lull <= 0) { g.wave++; g.due = vigil(g.wave); say(g, "wave", { n: g.wave }); } return; }
    if (g.due?.length && g.dead.length < 70) { g.dueT = (g.dueT || 0) - dt; if (g.dueT <= 0) { g.dueT = 5; pack(g, g.due.shift(), "around"); } }
    else if (!g.due?.length && !g.dead.length && !g.owed?.length) { g.lull = 5; g.safe = { wave: g.wave }; revive(g); say(g, "safe", { wave: g.wave }); }
    return;
  }
  const lead = Math.max(...up.map((p) => progress(L, p.x, p.y))), tail = Math.min(...up.map((p) => progress(L, p.x, p.y)));
  const b = L.beats[g.beat];
  if (b && !b.done) {
    if (b.n && lead >= b.s) { b.done = true; g.beat++; pack(g, b.n, b.from); say(g, "pack", { big: Object.keys(b.n).some((k) => DEAD[k].pts > 300) }); }
    else if (b.safe && tail > b.s + 2.5 && lead < b.s + 12) {
      b.done = true; g.passed = g.beat; g.beat++; L.props[b.gateIn].open = 0; g.dirty = true;
      g.dead = g.dead.filter((z) => { const s = progress(L, z.x, z.y); return s > b.s + 12.5; });
      revive(g); setZone(g); g.safe = { beat: g.passed }; say(g, "safe", { beat: g.passed });
    } else if (b.hold && b.on) {
      const S = g.siege; S.t += dt;
      const every = b.hold / b.waves.length;
      while (S.wave < b.waves.length && S.t >= S.wave * every) pack(g, b.waves[S.wave++], "around");
      if (!b.evac) L.props[b.gate].lift = clamp(S.t / b.hold, 0, 1) * 0.25;
      if (S.t >= b.hold) { b.done = true; g.beat++; g.siege = null; if (b.evac) { g.evac = true; say(g, "chopper", {}); } else { L.props[b.gate].open = 0.01; say(g, "gate", { x: L.props[b.gate].x, y: L.props[b.gate].y }); } }
    }
  }
  // Doors slide; the grid changes when they finish.
  for (const p of g.big) if (p.kind === "gate" && p.open > 0 && p.open < 1) { p.open = Math.min(1, p.open + dt / 1.2); if (p.open >= 1) { g.dirty = true; setZone(g); } }
  if (lead > L.length - 4 && g.beat >= L.beats.length && (!L.beats.at(-1).evac || g.evac) && tail > L.length - 14) { g.state = "won"; g.score += Math.round(g.stats.kills * 10 + alive(g).reduce((a, p) => a + p.hp, 0) * 20); say(g, "won", {}); }
}
function vigil(n) {
  const out = [], k = 2 + Math.floor(n / 2), size = 8 + n * 2;
  const kinds = ["runner", n > 1 && "bloater", n > 2 && "leaper", n > 3 && "screamer", n > 4 && "armoured", n > 5 && "slicer"].filter(Boolean);
  for (let i = 0; i < Math.min(k, 9); i++) { const w = { walker: Math.min(22, size) }, a = kinds[(n + i) % kinds.length]; w[a] = a === "runner" ? 3 + n : Math.min(5, 1 + Math.floor(n / 3)); if (n % 5 === 0 && i === k - 1) w.brute = Math.floor(n / 5); out.push(w); }
  return out;
}
function revive(g) { const o = alive(g)[0]; for (const p of g.players) { if (p.down) { p.down = 0; p.hp = maxHp(p) * 0.5; if (o) { p.x = o.x; p.y = o.y + 0.1; } } p.hp = Math.max(p.hp, maxHp(p) * 0.6); p.safe = 2; p.charge = 0; } }
// Close the shop and carry on.
export function leaveSafe(g) {
  if (!g.safe) return; const b = g.L.beats[g.safe.beat]; g.safe = null;
  if (b) { g.L.props[b.gateOut].open = 0.01; say(g, "gate", { x: g.L.props[b.gateOut].x, y: g.L.props[b.gateOut].y }); }
}

// ---- the shop ---------------------------------------------------------------------------------
export function offers(p) {
  const k = p.kit, out = [];
  for (const [id, w] of Object.entries(WEAPONS)) {
    const own = k.guns[id];
    if (!own) out.push({ group: "gun", id, name: w.name, blurb: w.blurb, action: "Buy", price: w.price, lvl: -1 });
    else {
      out.push({ group: "gun", id, name: w.name, blurb: w.blurb, action: own.lvl < 3 ? "Upgrade" : "", price: w.up[own.lvl], lvl: own.lvl });
      if (id !== "rifle") { const full = maxReserve(id, own.lvl), miss = 1 - own.reserve / full; out.at(-1).ammo = { id: "ammo:" + id, price: Math.ceil((miss * w.price * 0.22 + 10) / 10) * 10, have: own.reserve, full }; }
    }
  }
  for (const [id, w] of Object.entries(GEAR)) out.push({ group: "gear", id, name: w.name, blurb: w.blurb, action: k.gear[id] < 3 ? "Upgrade" : "", price: w.up[k.gear[id]], lvl: k.gear[id] });
  for (const [id, w] of Object.entries(ITEMS)) out.push({ group: "item", id, name: w.name, blurb: w.blurb, action: k.items[id] < w.max ? "Buy" : "", price: w.price, have: k.items[id], max: w.max });
  return out;
}
export function buy(p, group, id) {
  const k = p.kit, pay = (n) => n !== undefined && k.cash >= n && ((k.cash -= n), true);
  if (group === "ammo") { const o = offers(p).find((q) => q.id === id)?.ammo; if (!o || o.have >= o.full || !pay(o.price)) return false; k.guns[id].reserve = o.full; return true; }
  if (group === "item") { if (k.items[id] >= ITEMS[id].max || !pay(ITEMS[id].price)) return false; k.items[id]++; return true; }
  if (group === "gear") { if (!pay(GEAR[id].up[k.gear[id]])) return false; k.gear[id]++; if (id === "vest") p.hp += 25; return true; }
  const own = k.guns[id];
  if (!own) { if (!pay(WEAPONS[id].price)) return false; k.guns[id] = { lvl: 0, clip: clipSize(id, 0), reserve: maxReserve(id, 0) }; k.gun = id; return true; }
  if (own.lvl >= 3 || !pay(WEAPONS[id].up[own.lvl])) return false;
  own.lvl++; own.clip = clipSize(id, own.lvl); own.reserve = maxReserve(id, own.lvl); return true;
}

// ---- one tick ---------------------------------------------------------------------------------
export function step(g, inputs, dt = DT) {
  if (g.state !== "play" || g.safe) return;
  g.t += dt; g.tick++; g.stats.time += dt;
  if (g.dirty) rebuild(g);
  if (g.tick >= g.flowAt) { g.flowAt = g.tick + 14; flood(g.L, g.block, alive(g), g.flow, 90); }
  for (const p of g.players) movePlayer(g, p, inputs[p.i] || {}, dt);
  const up = g.players.filter((p) => !p.down), c = up.length ? up : g.players;
  g.cam.x = c.reduce((a, p) => a + p.x, 0) / c.length; g.cam.y = c.reduce((a, p) => a + p.y, 0) / c.length;
  for (const z of g.dead) if (!z.gone) think(g, z, dt);
  g.dead = g.dead.filter((z) => !z.gone);
  separate(g);
  for (const z of g.dead) if (!(z.rise > 0)) {
    const p = pushOut(g, z);
    if (p && z.kind === "brute" && z.act === "charge") { hurtProp(g, p, 400); z.act = ""; z.stun = 1.4; z.cool = 1; say(g, "slam", { x: z.x, y: z.y }); }
  }
  g.dead = g.dead.filter((z) => !z.gone);
  moveShells(g, dt);
  g.dead = g.dead.filter((z) => !z.gone);
  for (const k of g.pickups) {
    k.t += dt; k.x += k.vx * dt; k.y += k.vy * dt; const f = Math.exp(-dt * 4); k.vx *= f; k.vy *= f; pushOut(g, k);
    for (const p of g.players) { if (p.down || k.gone || k.t < 0.35) continue; const d = Math.hypot(p.x - k.x, p.y - k.y);
      const easy = k.kind === "cash" || k.kind === "orb"; if (d < (easy ? 3.4 : 1.7) && easy) { const v = (3.6 - d) * 6 * dt; k.x += ((p.x - k.x) / (d || 1)) * v; k.y += ((p.y - k.y) / (d || 1)) * v; }
      if (d < 0.75 && pickup(g, k, p)) k.gone = true; }
    if (k.t > 40) k.gone = true;
  }
  g.pickups = g.pickups.filter((k) => !k.gone);
  director(g, dt);
}

// ---- a competent survivor, for the tests and the title screen -----------------------------------
export function bot(g, p, mem = (p.mem ||= {})) {
  const q = { mx: 0, my: 0, aim: p.a, reach: 9 }, L = g.L;
  const s = progress(L, p.x, p.y), b = L.beats[g.beat];
  if ((mem.next || 0) <= g.tick) {
    mem.next = g.tick + 30; let goal;
    const loot = p.hp < 60 && g.pickups.find((k) => k.kind === "health" && Math.hypot(k.x - p.x, k.y - p.y) < 14);
    if (g.def.endless) goal = loot || along(L, 32);
    else if (loot) goal = loot;
    else if (b?.winch !== undefined && !b.on && s > b.s - 14) { const w = L.props[b.winch], c = along(L, b.s - 1.6); const d = Math.hypot(c.x - w.x, c.y - w.y) || 1; goal = b.evac ? { x: w.x, y: w.y + 1 } : { x: w.x + ((c.x - w.x) / d) * 1, y: w.y + ((c.y - w.y) / d) * 1 }; }
    else if (g.siege) goal = along(L, b.s - 9 + 6 * Math.sin(g.t * 0.4));
    else goal = along(L, Math.min(g.zone[1] - (b?.safe ? 4 : 2), s + 9));
    let e = goal; if (!free(g, e.x, e.y)) for (let r = 1; r < 6 && e === goal; r++) for (let a = 0; a < 6.3; a += 0.7) if (free(g, goal.x + Math.cos(a) * r, goal.y + Math.sin(a) * r)) { e = { x: goal.x + Math.cos(a) * r, y: goal.y + Math.sin(a) * r }; break; }
    mem.goal = e; flood(L, g.block, [e], g.goal);
  }
  let near1 = null, nd = 1e9, shot = null, sd = 1e9, rx = 0, ry = 0, crowd = 0, big = false;
  for (const z of g.dead) {
    const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d < nd) { nd = d; near1 = z; } if (z.awake && d < 6) crowd++;
    const care = z.kind === "bloater" ? 6 : z.kind === "brute" ? 8 : z.kind === "slicer" ? 6 : 3.6; if (z.awake && d < care) { const w = (care - d) / care; rx -= (dx / d) * w; ry -= (dy / d) * w; }
    if (d < 17 && d < sd && !(z.rise > 0.6) && Math.abs(dx) < VIEW.x && Math.abs(dy) < VIEW.y && sees(g, p, z)) { sd = d; shot = z; big = z.kind === "brute"; }
  }
  const f = downhill(g, p.x, p.y, g.goal); let gx = 0, gy = 0;
  if (f && Math.hypot(mem.goal.x - p.x, mem.goal.y - p.y) > 0.7) { gx = f[0]; gy = f[1]; }
  const calm = g.dead.filter((z) => z.awake && g.goal[Math.floor(z.y) * L.w + Math.floor(z.x)] < 65535 && Math.hypot(z.x - p.x, z.y - p.y) < 13).length;
  const go = calm > 2 ? 0.25 : 1;
  q.mx = gx * go + rx * 2.4; q.my = gy * go + ry * 2.4;
  if (calm <= 2 && b?.winch !== undefined && !b.on) q.use = true;
  if (reachable(g, p) && nd > 5) q.use = true;
  if (shot) {
    q.aim = Math.atan2(shot.y - p.y, shot.x - p.x); q.reach = sd;
    const kit = p.kit, has = (n) => kit.guns[n] && kit.guns[n].clip + kit.guns[n].reserve > 0;
    const pickGun = has("launcher") && sd > 5 && (big || crowd > 4) ? "launcher" : has("shotgun") && sd < 6 ? "shotgun" : has("arc") && crowd > 3 ? "arc" : has("smg") && (crowd > 2 || big) ? "smg" : "rifle";
    if (pickGun !== kit.gun && p.reload <= 0) q.weapon = pickGun;
    q.fire = WEAPONS[kit.gun].auto ? true : g.tick % 13 < 6;
    if (crowd > 5 && nd > 1.2 && g.tick % 40 === 0) { q.item = ["grenade", "molotov", "flare", "mine"].find((n) => kit.items[n] > 0); q.throw = !!q.item; if (q.item !== "flare") q.reach = Math.max(sd, 5); }
  } else if (p.kit.guns[p.kit.gun].clip < WEAPONS[p.kit.gun].clip * 0.5) q.reload = true;
  if (nd < 1.5 && p.meleeCool <= 0 && near1.kind !== "bloater") { q.melee = true; q.aim = Math.atan2(near1.y - p.y, near1.x - p.x); }
  if ((crowd > 6 && nd < 1.6) || (near1?.kind === "brute" && nd < 3) || (near1?.kind === "bloater" && nd < 2.4)) q.dash = true;
  return q;
}
export function botShop(p) {
  for (const [grp, id] of [["gun", "smg"], ["gun", "shotgun"], ["ammo", "smg"], ["ammo", "shotgun"], ["item", "grenade"], ["item", "grenade"], ["gear", "vest"], ["gun", "smg"], ["gun", "rifle"], ["gun", "launcher"], ["ammo", "launcher"], ["gear", "gloves"], ["gun", "shotgun"], ["item", "molotov"], ["item", "grenade"]]) {
    if (grp === "gun" && p.kit.guns[id] && !p.kit.guns.shotgun) continue; buy(p, grp, id);
  }
}
export { ENDLESS };
