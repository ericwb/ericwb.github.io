// Grumpy Worm rules and physics. No drawing, sound or browser calls in here.
// Units are game pixels with y pointing up; a view is 600 pixels tall.
export const DT = 1 / 120;
export const VIEW_H = 600;
export const R = 18; // body radius
export const NODES = 20; // points along the body
export const GAP = 11.4; // rest distance between them
export const SPEED = 245; // crawling
export const DIG = 175; // pushing through soil
export const START = 340;
export const MAX_HEARTS = 3;
export const HIDDEN = 34; // this deep, nothing on the surface can touch him
export const FLOOR = 32; // as deep as he goes
export const HOME_LOOK = 2.6; // seconds he spends inspecting a burrow
const BODY_GRAVITY = 1500;
const STEEP = 2.5; // the steepest face he crawls up, as rise over run
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** Seeded dice kept in the state (g.dice), so any copy of a game replays exactly. */
export function roll(g) {
  g.dice = (g.dice + 0x6d2b79f5) >>> 0;
  let t = Math.imul(g.dice ^ (g.dice >>> 15), 1 | g.dice);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

// ---------- the ground, exactly as it was rendered ----------
export function groundAt(t, x) {
  const f = clamp(x / t.step, 0, t.h.length - 1.001);
  const i = Math.floor(f);
  return lerp(t.h[i], t.h[i + 1], f - i);
}
export const hardAt = (t, x) => t.hard[clamp(Math.round(x / t.step), 0, t.hard.length - 1)] === "1";
export const waterAt = (t, x) => t.water.find((w) => x > w[0] && x < w[1]);
// Two more surfaces follow from the ground: what he crawls over (rock faces eased
// to a slope a worm can hold) and the underside of puddles and rocks, his ceiling below.
const shapes = new WeakMap();
function shape(t) {
  let q = shapes.get(t);
  if (q) return q;
  const n = t.h.length, top = Float64Array.from(t.h), roof = Float64Array.from(t.h), blocked = new Uint8Array(n);
  for (let i = 1; i < n; i++) top[i] = Math.max(top[i], top[i - 1] - STEEP * t.step);
  for (let i = n - 2; i >= 0; i--) top[i] = Math.max(top[i], top[i + 1] - STEEP * t.step);
  for (let i = 0; i < n; i++) {
    if (t.hard[i] !== "1") continue;
    let a = i, b = i;
    while (a > 0 && t.hard[a] === "1") a--;
    while (b < n - 1 && t.hard[b] === "1") b++;
    roof[i] = lerp(t.h[a], t.h[b], (i - a) / (b - a));
    blocked[i] = 1;
  }
  for (const [a, b] of t.water) for (let i = Math.floor(a / t.step); i <= Math.ceil(b / t.step); i++) blocked[i] = 1;
  shapes.set(t, (q = { top: { step: t.step, h: top }, roof: { step: t.step, h: roof }, blocked }));
  return q;
}
/** The surface he crawls along. */
export const crawlAt = (t, x) => groundAt(shape(t).top, x);
/** The top of the soil at x, under any rock or puddle. */
export const soilAt = (t, x) => groundAt(shape(t).roof, x);
/** True where rock or water keeps him from going down or coming up. */
export const sealedAt = (t, x) => shape(t).blocked[clamp(Math.round(x / t.step), 0, t.h.length - 1)] === 1;
/** Height of a platform's top at x, or null beside it. */
export function platAt(p, x) {
  const a = p.pts;
  if (x < a[0][0] || x > a[a.length - 1][0]) return null;
  let lo = 0, hi = a.length - 1;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m][0] <= x) lo = m;
    else hi = m;
  }
  return lerp(a[lo][1], a[hi][1], (x - a[lo][0]) / (a[hi][0] - a[lo][0] || 1));
}
/** The highest surface at x: what rain, berries and beaks land on. */
export function topAt(t, x) {
  const w = waterAt(t, x);
  let y = w ? Math.max(w[2] + 30, groundAt(t, x)) : groundAt(t, x);
  for (const p of t.plats) y = Math.max(y, platAt(p, x) ?? -1e9);
  for (const [bx, by, h, r] of t.bouncers) if (Math.abs(x - bx) < r) y = Math.max(y, by + h);
  return y;
}

export function newGame(level, terrain, { seed = 1, score = 0 } = {}) {
  const g = {
    level, terrain, dice: seed >>> 0, time: 0, score, startScore: score,
    hearts: MAX_HEARTS, grump: 0, berriesEaten: 0, acornsFound: 0, falls: 0,
    status: "play", statusT: 0, events: [], checkpoint: null,
    berries: [], acorns: [], ents: [], casts: [], drops: [], nextDrop: 0,
    robin: { phase: "away", t: 1.2, x: 0, y: 0 },
    mole: { phase: "away", t: 0, x: 0, y: 0, dir: -1, walked: 0 },
    stones: level.stones.map(([x, y, r]) => ({ x, y, r })),
    dug: [], dugKeys: new Set(), holes: [],
  };
  // Berries lie on the ground, or (below zero) wait that far down in the soil.
  for (const [x, n, gap, lift] of level.berries)
    for (let i = 0; i < n; i++) {
      const bx = x + i * gap;
      g.berries.push({ x: bx, y: lift > 0 ? crawlAt(terrain, bx) + lift : soilAt(terrain, bx) + lift, buried: lift < 0, got: false });
    }
  for (const [x, y] of level.acorns) g.acorns.push({ x, y, got: false });
  for (const kind of ["ant", "beetle"])
    for (const [x, a, b] of level[kind + "s"])
      g.ents.push({ kind, x, y: groundAt(terrain, x), a, b, dir: -1, state: "walk", t: 0, vx: 0, vy: 0, spin: 0, walked: 0 });
  placeWorm(g, START);
  return g;
}

function placeWorm(g, x) {
  g.worm = {
    x, y: crawlAt(g.terrain, x) + R, vx: 0, vy: 0, face: 1, on: "ground", burrow: 0,
    hurtT: 0, turn: 0, idle: 0, crawl: 0, bonk: 0, trail: [],
    nodes: Array.from({ length: NODES }, (_, i) => {
      const nx = Math.max(-60, x - i * GAP), ny = crawlAt(g.terrain, nx) + R;
      return { x: nx, y: ny, px: nx, py: ny };
    }),
  };
}

const say = (g, type, data = {}) => g.events.push({ type, ...data });
/** Nothing resets his temper, but it does cool when he is left alone. */
export function annoy(g, amount) { g.grump = Math.min(100, g.grump + amount); }

function hurt(g, why) {
  const w = g.worm;
  if (w.hurtT > 0 || g.status !== "play") return false;
  g.hearts--;
  w.hurtT = 1.7;
  annoy(g, 25);
  say(g, "hurt", { why });
  if (g.hearts <= 0) {
    g.status = "fainted";
    g.statusT = 0;
    g.falls++;
    say(g, "faint");
  }
  return true;
}

/** Carry on from the last pile, with full hearts and a smaller score. */
export function revive(g) {
  placeWorm(g, g.checkpoint ?? START);
  g.hearts = MAX_HEARTS;
  g.score = Math.max(g.startScore, g.score - 300);
  g.status = "play";
  g.statusT = 0;
  g.worm.hurtT = 1.5;
  g.robin.phase = "away";
  g.robin.t = 2;
  g.mole.phase = "away";
  g.mole.t = 0;
}

function knock(g, e, dir, points) {
  if (e.state !== "walk") return;
  if (e.kind === "beetle") {
    e.state = "flipped";
    e.vy = 330;
    e.vx = dir * 60;
  } else {
    e.state = "gone";
    e.vy = 480;
    e.vx = dir * 260;
    e.spin = dir * 9;
  }
  e.t = 0;
  g.score += points;
  say(g, "knock", { kind: e.kind, x: e.x, y: e.y, points });
}

const inZone = (zones, x) => zones.some(([a, b]) => x > a && x < b);

/** Advance one fixed step. input: {left, right, up, down} as held keys. */
export function step(g, input = {}) {
  g.statusT += DT;
  const w = g.worm, t = g.terrain;
  if (g.status === "play") {
    g.time += DT;
    g.grump = Math.max(0, g.grump - 1.6 * DT);
    moveWorm(g, input);
    collect(g);
  } else if (g.status === "home") {
    // Down the hole, a look round, then his head comes back out to complain.
    const floor = groundAt(t, g.level.goal), up = g.statusT > HOME_LOOK;
    w.on = null;
    w.vx = 0;
    w.face = 1;
    w.x = lerp(w.x, g.level.goal + (up ? 30 : 0), up ? 0.02 : 0.03);
    if (g.statusT > 0.35 && !up) w.y = Math.max(floor - 300, w.y - 170 * DT);
    if (up) w.y = lerp(w.y, floor + 88, 0.022);
    if (!g.headOnly) tunnel(g, w.y < floor + R);
  }
  if (!g.headOnly) moveBody(g); // the test player skips the body for speed
  moveCreatures(g);
  moveRobin(g);
  moveMole(g);
  moveRain(g);
}

function moveWorm(g, input) {
  const w = g.worm, t = g.terrain, L = g.level.length;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0), rise = (input.up ? 1 : 0) - (input.down ? 1 : 0);
  w.turn = dir && dir !== w.face ? 1.3 : Math.max(0, w.turn - DT);
  if (dir) w.face = dir;
  w.hurtT = Math.max(0, w.hurtT - DT);
  w.bonk = Math.max(0, w.bonk - DT);
  w.idle = dir || rise ? 0 : w.idle + DT;
  const stopped = (why) => {
    if (w.bonk <= 0) say(g, "blocked", { why });
    w.bonk = 1.2;
  };

  if (w.on === "ground") {
    if (rise < 0 && !sealedAt(t, w.x)) {
      w.on = "soil";
      w.vy = 0;
      w.trail.push({ x: w.x, y: w.y });
      g.holes.push({ x: w.x, y: groundAt(t, w.x), t: g.time });
      say(g, "dig", { x: w.x, y: w.y - R });
    } else {
      if (rise < 0) stopped(waterAt(t, w.x) ? "water" : "rock");
      w.vx += clamp(dir * SPEED - w.vx, -1800 * DT, 1800 * DT);
      w.vy = 0;
      const s = Math.sign(w.vx);
      // Steep ground takes longer: he covers its length, not its width.
      const slope = (crawlAt(t, w.x + 4) - crawlAt(t, w.x - 4)) / 8;
      const nx = clamp(w.x + (w.vx * DT) / Math.hypot(1, slope), 20, L - 20);
      if (s && waterAt(t, nx + s * 12)) { stopped("water"); w.vx = 0; } // he is a worm, he hates water
      else w.x = nx;
      w.y = crawlAt(t, w.x) + R;
      w.crawl += Math.abs(w.vx) * DT;
    }
  }
  if (w.on === "soil") {
    const k = dir && rise ? Math.SQRT1_2 : 1;
    w.vx += clamp(dir * DIG * k - w.vx, -1500 * DT, 1500 * DT);
    w.vy += clamp(rise * DIG * k - w.vy, -1500 * DT, 1500 * DT);
    let x = clamp(w.x + w.vx * DT, 20, L - 20), y = Math.max(FLOOR, w.y + w.vy * DT);
    for (const q of g.stones) { // round a buried stone, never through it
      const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy) || 0.01, far = q.r + R * 0.75;
      if (d < far) { x = q.x + (dx / d) * far; y = Math.max(FLOOR, q.y + (dy / d) * far); }
    }
    if (sealedAt(t, x)) {
      const roof = soilAt(t, x) - R - 7;
      if (y > roof) {
        // Nose down along the side of it, unless he is asking to go up.
        if (sealedAt(t, w.x) && roof > w.y - 3) y = roof;
        else {
          x = w.x;
          if (dir && rise <= 0) y = Math.max(FLOOR, w.y - DIG * 0.8 * DT);
          else y = w.y;
        }
        if (rise > 0) stopped(waterAt(t, x) ? "water" : "rock");
      }
    }
    w.crawl += Math.hypot(x - w.x, y - w.y);
    w.x = x;
    w.y = y;
    const top = crawlAt(t, x) + R;
    if (y >= top && !sealedAt(t, x)) {
      w.y = top;
      w.on = "ground";
      w.vy = 0;
      if (!g.headOnly) tunnel(g, false, true);
      g.holes.push({ x, y: groundAt(t, x), t: g.time });
      say(g, "surface", { x, y: top - R });
      for (const e of g.ents)
        if (Math.abs(e.x - x) < 56 && Math.abs(e.y - (top - R)) < 45) knock(g, e, w.face, e.kind === "beetle" ? 250 : 100);
      w.hurtT = Math.max(w.hurtT, 0.35);
    } else if (!g.headOnly) tunnel(g, true);
  }
  w.burrow = w.on === "soil" ? clamp((soilAt(t, w.x) + R - w.y) / HIDDEN, 0, 1) : 0;
}

/** Remember where he has been: his body follows this path, and the soil stays open. */
function tunnel(g, soil, force = false) {
  const w = g.worm, a = w.trail, last = a[a.length - 1];
  if (!last || force || Math.hypot(last.x - w.x, last.y - w.y) > 6) {
    a.push({ x: w.x, y: w.y });
    if (a.length > 130) a.shift();
  }
  if (soil) dig(g, w.x, w.y, 33);
}
function dig(g, x, y, r) {
  const key = Math.round(x / 9) * 4096 + Math.round(y / 9);
  if (g.dugKeys.has(key)) return;
  g.dugKeys.add(key);
  g.dug.push(x, y, r);
}

function collect(g) {
  const w = g.worm;
  for (const b of g.berries)
    if (!b.got && Math.hypot(b.x - w.x, b.y - w.y) < 36) {
      b.got = true;
      g.berriesEaten++;
      g.score += 25;
      annoy(g, 1.5); // far too sweet
      say(g, "berry", { x: b.x, y: b.y });
    }
  for (const a of g.acorns)
    if (!a.got && Math.hypot(a.x - w.x, a.y - w.y) < 46) {
      a.got = true;
      g.acornsFound++;
      g.score += 300;
      say(g, "acorn", { x: a.x, y: a.y, points: 300 });
    }
  for (const x of g.level.checkpoints)
    if (w.x > x && (g.checkpoint ?? 0) < x) {
      g.checkpoint = x;
      g.hearts = Math.min(MAX_HEARTS, g.hearts + 1);
      g.casts.push({ x, y: groundAt(g.terrain, x), t: g.time });
      say(g, "checkpoint", { x });
    }
  if (w.x > g.level.goal - 12) {
    g.status = "home";
    g.statusT = 0;
    w.vx = 0;
    const quick = Math.max(0, Math.round((g.level.length / 75 - g.time) * 10));
    g.bonus = { time: quick, hearts: g.hearts * 150, tidy: g.falls ? 0 : 400 };
    g.score += g.bonus.time + g.bonus.hearts + g.bonus.tidy;
    say(g, "home");
    w.trail.push({ x: w.x, y: w.y });
  }
}

// The body is a rope dragged by the head. Above ground it drapes over whatever he
// crosses; below, it can only be where his head has already dug.
const TUNNEL = 13;
function moveBody(g) {
  const w = g.worm, t = g.terrain, n = w.nodes;
  n[0].px = n[0].x;
  n[0].py = n[0].y;
  n[0].x = w.x;
  n[0].y = w.y;
  n[0].under = w.on === "soil";
  const wave = Math.min(1, Math.hypot(w.vx, w.vy) / 160);
  for (let i = 1; i < NODES; i++) {
    const p = n[i], vx = p.x - p.px, vy = p.y - p.py;
    p.px = p.x;
    p.py = p.y;
    if (p.under) continue; // packed soil holds him exactly where he is
    p.x += vx * 0.8;
    p.y += vy * 0.985 - BODY_GRAVITY * DT * DT;
  }
  for (let k = 0; k < 7; k++) {
    for (let i = 1; i < NODES; i++) {
      const a = n[i - 1], b = n[i];
      const want = GAP * (1 + 0.2 * wave * Math.sin(w.crawl * 0.075 + i * 0.75));
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
      // Turning round, the head slides back over the body rather than shoving it.
      const slack = a.under || b.under || (w.turn > 0 && dx * w.face > 0);
      if (slack && d < want) continue;
      const f = (d - want) / d, share = i === 1 || a.under ? 0 : 0.42;
      a.x += dx * f * share;
      a.y += dy * f * share;
      b.x -= dx * f * (1 - share);
      b.y -= dy * f * (1 - share);
      if (i > 1 && !slack) { // a little stiffness: flesh does not fold like string
        const c = n[i - 2], mx = (c.x + b.x) / 2 - a.x, my = (c.y + b.y) / 2 - a.y;
        a.x += mx * 0.07;
        a.y += my * 0.07;
      }
    }
    // Flesh cannot fold flat: points two and four apart keep their distance.
    for (const [span, least] of [[2, 1.6], [4, 2.7]])
      for (let i = span; i < NODES; i++) {
        const a = n[i - span], b = n[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
        const f = (d - GAP * least) / d;
        if (f >= 0 || a.under || b.under || (w.turn > 0 && dx * w.face > 0)) continue;
        const share = i === span ? 0 : 0.5;
        a.x += dx * f * share;
        a.y += dy * f * share;
        b.x -= dx * f * (1 - share);
        b.y -= dy * f * (1 - share);
      }
    for (let i = 1; i < NODES; i++) hold(t, w, n[i], bodyRadius(i / (NODES - 1)) * R);
  }
}
/** Keep one point of him on the ground or inside his own tunnel, whichever is nearer. */
function hold(t, w, p, r) {
  const y = crawlAt(t, p.x) + r;
  p.under = false;
  if (p.y >= y) return;
  let best = 1e9, near = null;
  for (const q of w.trail) {
    const d = (q.x - p.x) ** 2 + (q.y - p.y) ** 2;
    if (d < best) { best = d; near = q; }
  }
  const d = Math.sqrt(best);
  if (d <= TUNNEL) p.under = p.y < y - 5;
  else if (d - TUNNEL < y - p.y) {
    p.x += (near.x - p.x) * (1 - TUNNEL / d);
    p.y += (near.y - p.y) * (1 - TUNNEL / d);
    p.under = true;
  } else {
    p.y = lerp(p.y, y, 0.85);
    p.py = Math.max(p.py, p.y); // pushed up, not thrown up
  }
}
/** Thickness along the body, 0 = snout, 1 = tail. */
export function bodyRadius(f) {
  const nose = Math.min(1, 0.72 + f * 5), tail = Math.min(1, (1 - f) * 3.2 + 0.18);
  const band = Math.exp(-(((f - 0.27) / 0.055) ** 4)) * 0.1;
  return Math.min(nose, Math.sqrt(tail)) * (1.02 - 0.16 * f) + band;
}

function moveCreatures(g) {
  const w = g.worm, t = g.terrain;
  for (const e of g.ents) {
    e.t += DT;
    if (e.state === "gone") {
      if (e.t > 3) continue;
      e.vy -= 1500 * DT;
      e.x += e.vx * DT;
      e.y += e.vy * DT;
      continue;
    }
    const y = groundAt(t, e.x);
    if (e.state === "flipped") {
      e.vy -= 1500 * DT;
      e.x += e.vx * DT;
      e.y = Math.max(y, e.y + e.vy * DT);
      if (e.y === y) e.vx *= 0.9;
      continue;
    }
    const speed = e.kind === "ant" ? 78 : 46;
    e.x += e.dir * speed * DT;
    e.walked += speed * DT;
    if (e.x < e.a) e.dir = 1;
    if (e.x > e.b) e.dir = -1;
    e.y = groundAt(t, e.x);
    if (g.status !== "play" || w.burrow > 0.5 || (w.on === "soil" && w.vy > 0)) continue; // coming up under one wins
    const half = e.kind === "ant" ? 36 : 48;
    if (Math.abs(w.x - e.x) < half && Math.abs(w.y - R - e.y) < 45 && hurt(g, e.kind)) {
      const s = Math.sign(w.x - e.x || 1);
      w.vx = s * 420;
      e.dir = -s;
    }
  }
}

export const ROBIN = { warn: 1.15, lock: 0.3, strike: 0.13, stuck: 0.75, leave: 0.45 };
function moveRobin(g) {
  const r = g.robin, w = g.worm, t = g.terrain, zone = inZone(g.level.robins, w.x);
  r.t += DT;
  const go = (phase) => { r.phase = phase; r.t = 0; };
  if (r.phase === "away") {
    if (g.status === "play" && zone && w.burrow < 1 && r.t > 2.4) {
      r.x = w.x + w.vx * 0.5;
      go("warn");
      say(g, "shadow", { x: r.x });
    }
  } else if (r.phase === "warn") {
    if (r.t < ROBIN.warn - ROBIN.lock) r.x += clamp(w.x + w.vx * 0.32 - r.x, -520 * DT, 520 * DT);
    r.y = topAt(t, r.x);
    if (!zone) go("away");
    else if (r.t > ROBIN.warn) go("strike");
  } else if (r.phase === "strike") {
    if (r.t > ROBIN.strike) {
      go("stuck");
      say(g, "peck", { x: r.x, y: r.y });
      if (g.status === "play" && w.burrow < 0.6 && Math.abs(w.x - r.x) < 44 && Math.abs(w.y - R - r.y) < 60) {
        if (hurt(g, "robin")) w.vx = Math.sign(w.x - r.x || 1) * 420;
      } else {
        annoy(g, 18);
        g.score += 50;
        say(g, "missed", { x: r.x, y: r.y });
      }
    }
  } else if (r.phase === "stuck") {
    if (r.t > ROBIN.stuck) go("leave");
  } else if (r.t > ROBIN.leave) go("away");
}

// The mole owns the deep soil in places. He is heard first, then comes straight
// through at the depth he last heard the worm.
export const MOLE = { warn: 1.1, speed: 540, start: 900, r: 44 };
function moveMole(g) {
  const m = g.mole, w = g.worm, t = g.terrain;
  m.t += DT;
  const go = (phase) => { m.phase = phase; m.t = 0; };
  // It holds the depth it chose, ducking in good time under puddles and dips.
  const steer = () => {
    const roof = (x) => Math.max(FLOOR + 14, soilAt(t, x) - 62);
    const want = Math.min(m.aim, roof(m.x), roof(m.x + m.dir * 70), roof(m.x + m.dir * 140));
    m.y = Math.min(m.y + clamp(want - m.y, -480 * DT, 480 * DT), roof(m.x));
  };
  if (m.phase === "away") {
    if (g.status === "play" && w.burrow >= 1 && m.t > 2.6 && inZone(g.level.moles, w.x)) {
      m.dir = -w.face;
      m.y = m.aim = w.y;
      m.x = w.x - m.dir * MOLE.start;
      m.hit = false;
      go("warn");
      say(g, "rumble", { x: m.x, y: m.y });
    }
  } else if (m.phase === "warn") {
    m.aim += clamp(w.y - m.aim, -240 * DT, 240 * DT);
    m.x = w.x - m.dir * MOLE.start;
    steer();
    if (m.t > MOLE.warn) go("charge");
  } else {
    m.x += m.dir * MOLE.speed * DT;
    m.walked += MOLE.speed * DT;
    steer();
    if (!g.headOnly && m.x > 0 && m.x < g.level.length) dig(g, m.x, m.y, 62);
    if (g.status === "play" && Math.abs(w.x - m.x) < 95 && Math.abs(w.y - m.y) < MOLE.r + R * 0.6 && hurt(g, "mole")) m.hit = true;
    if (m.t > (2 * MOLE.start) / MOLE.speed) {
      if (!m.hit && g.status === "play") { annoy(g, 18); g.score += 50; say(g, "missed", { x: w.x, y: w.y }); }
      go("away");
    }
  }
}

function moveRain(g) {
  if (g.level.theme !== "rain") return;
  const w = g.worm, t = g.terrain;
  g.nextDrop -= DT;
  if (g.nextDrop <= 0 && g.status === "play") {
    g.nextDrop = 0.16 + roll(g) * 0.3;
    const x = w.x + (roll(g) - 0.4) * 1500;
    if (x > 0 && x < g.level.length) g.drops.push({ x, y: 1150, floor: topAt(t, x), r: 8 + roll(g) * 6 });
  }
  for (const d of g.drops) {
    d.y -= 760 * DT;
    if (w.burrow < 0.4 && g.status === "play" && Math.hypot(d.x - w.x, d.y - w.y) < 30) {
      d.done = true;
      w.vx *= 0.25;
      annoy(g, 9);
      say(g, "splat", { x: d.x, y: d.y });
    } else if (d.y < d.floor) {
      d.done = true;
      say(g, "drip", { x: d.x, y: d.floor });
    }
  }
  g.drops = g.drops.filter((d) => !d.done);
}
