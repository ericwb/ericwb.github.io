// Grumpy Worm rules and physics. No drawing, sound or browser calls in here.
// Units are game pixels with y pointing up; a view is 600 pixels tall.
export const DT = 1 / 120;
export const VIEW_H = 600;
export const R = 18; // body radius
export const NODES = 20; // points along the body
export const GAP = 11.4; // rest distance between them
export const SPEED = 275;
export const START = 340;
export const JUMP = 850;
export const GRAVITY = 1900;
export const MAX_HEARTS = 3;
export const BURROW_TIME = 3;
export const HOME_LOOK = 2.6; // seconds he spends inspecting a burrow
export const TANTRUM_REACH = 520;
const BODY_GRAVITY = 1500;
const WALL_STEP = 15; // a rise this big within 8px is a wall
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
  return y;
}

export function newGame(level, terrain, { seed = 1, score = 0 } = {}) {
  const g = {
    level, terrain, dice: seed >>> 0, time: 0, score, startScore: score,
    hearts: MAX_HEARTS, grump: 0, berriesEaten: 0, acornsFound: 0, falls: 0,
    status: "play", statusT: 0, events: [], checkpoint: null, tantrumT: 0, tantrumX: 0,
    berries: [], acorns: [], ents: [], casts: [], drops: [], nextDrop: 0,
    robin: { phase: "away", t: 1.2, x: 0, y: 0, scared: [] },
    bouncers: terrain.bouncers.map(([x, y, h, r]) => ({ x, base: y, top: y + h, r, squash: 0 })),
  };
  for (const [x, n, gap, lift] of level.berries)
    for (let i = 0; i < n; i++) {
      const bx = x + i * gap;
      // A row over a puddle or a toadstool arches, inviting the jump.
      const arch = lift > 100 ? Math.sin(((i + 0.5) / n) * Math.PI) * 30 : 0;
      g.berries.push({ x: bx, y: (lift > 200 ? groundAt(terrain, bx) : topAt(terrain, bx)) + lift + arch - (lift > 100 && lift < 200 ? 60 : 0), got: false });
    }
  for (const [x, lift] of level.acorns)
    g.acorns.push({ x, y: (lift > 200 ? groundAt(terrain, x) : topAt(terrain, x)) + lift, got: false });
  for (const kind of ["ant", "beetle"])
    for (const [x, a, b] of level[kind + "s"])
      g.ents.push({ kind, x, y: groundAt(terrain, x), a, b, dir: -1, state: "walk", t: 0, vx: 0, vy: 0, spin: 0, walked: 0 });
  placeWorm(g, START);
  return g;
}

function placeWorm(g, x) {
  const y = groundAt(g.terrain, x) + R;
  g.worm = {
    x, y, vx: 0, vy: 0, face: 1, on: "ground", coyote: 0, buffer: 0, burrow: 0, under: 0, stuffy: 0,
    hurtT: 0, turn: 0, landT: 9, idle: 0, crawl: 0, safeX: x, held: false,
    nodes: Array.from({ length: NODES }, (_, i) => {
      const nx = Math.max(-60, x - i * GAP), ny = groundAt(g.terrain, nx) + R;
      return { x: nx, y: ny, px: nx, py: ny };
    }),
  };
}

const say = (g, type, data = {}) => g.events.push({ type, ...data });
export function annoy(g, amount) {
  const before = g.grump;
  g.grump = Math.min(100, g.grump + amount);
  if (before < 100 && g.grump >= 100) say(g, "furious");
}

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

export function tantrum(g) {
  if (g.grump < 100 || g.status !== "play" || g.worm.burrow > 0.5) return false;
  const w = g.worm;
  g.grump = 0;
  g.tantrumT = 0.9;
  g.tantrumX = w.x;
  w.hurtT = Math.max(w.hurtT, 1);
  say(g, "tantrum", { x: w.x, y: w.y });
  for (const e of g.ents)
    if (Math.abs(e.x - w.x) < TANTRUM_REACH) knock(g, e, Math.sign(e.x - w.x) || 1, e.kind === "beetle" ? 250 : 100);
  const r = g.robin;
  if (["warn", "strike", "stuck"].includes(r.phase)) {
    r.scared.push(robinZone(g));
    r.phase = "leave";
    r.t = 0;
    g.score += 500;
    say(g, "scared", { x: r.x, y: r.y, points: 500 });
  }
  g.drops.length = 0;
  return true;
}

const robinZone = (g) => g.level.robins.findIndex(([a, b]) => g.worm.x > a && g.worm.x < b);

/** Advance one fixed step. input: {left, right, down, jump} as held keys. */
export function step(g, input = {}) {
  g.statusT += DT;
  const w = g.worm, t = g.terrain;
  if (g.status === "play") {
    g.time += DT;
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
  } else {
    w.vy -= GRAVITY * DT;
    w.y = Math.max(groundAt(t, w.x) + R * 0.8, w.y + w.vy * DT);
  }
  if (!g.headOnly) moveBody(g); // the test player skips the body for speed
  moveCreatures(g);
  moveRobin(g);
  moveRain(g);
  g.tantrumT = Math.max(0, g.tantrumT - DT);
  for (const b of g.bouncers) b.squash = Math.max(0, b.squash - DT * 1.6);
}

function moveWorm(g, input) {
  const w = g.worm, t = g.terrain;
  const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
  w.turn = dir && dir !== w.face ? 1.3 : Math.max(0, w.turn - DT);
  if (dir) w.face = dir;
  w.hurtT = Math.max(0, w.hurtT - DT);
  w.landT += DT;
  w.idle = dir || !w.on ? 0 : w.idle + DT;

  // Burrowing: only in soft earth, and only for as long as he can stand it.
  const soft = w.on === "ground" && !hardAt(t, w.x) && !waterAt(t, w.x);
  w.stuffy = Math.max(0, w.stuffy - DT);
  const wasUnder = w.under > 0;
  if (input.down && soft && w.stuffy <= 0 && w.under < BURROW_TIME) {
    if (!wasUnder) say(g, "dig", { x: w.x, y: w.y - R });
    w.under += DT;
  } else if (wasUnder) {
    if (w.under >= BURROW_TIME) say(g, "stuffy");
    w.under = 0;
    w.stuffy = 0.35;
    say(g, "surface", { x: w.x, y: w.y - R });
    for (const e of g.ents)
      if (Math.abs(e.x - w.x) < 52 && Math.abs(e.y - (w.y - R)) < 40) knock(g, e, w.face, e.kind === "beetle" ? 250 : 100);
    w.hurtT = Math.max(w.hurtT, 0.35);
  }
  w.burrow = clamp(w.burrow + (w.under > 0 ? DT : -DT) / 0.16, 0, 1);

  const top = w.under > 0 ? 165 : SPEED;
  const acc = w.on ? 2000 : 1350;
  const want = dir * top;
  w.vx += clamp(want - w.vx, -acc * DT, acc * DT);
  w.crawl += Math.abs(w.vx) * DT;

  // Jumping: a little forgiveness on both sides, and short hops for taps.
  w.buffer = input.jump && !w.held ? 0.12 : Math.max(0, w.buffer - DT);
  w.held = !!input.jump;
  w.coyote = w.on ? 0.1 : Math.max(0, w.coyote - DT);
  if (w.buffer > 0 && w.coyote > 0) {
    w.vy = JUMP;
    w.on = null;
    w.buffer = w.coyote = 0;
    w.cut = true;
    say(g, "jump");
  }
  if (!input.jump && w.cut && w.vy > 330) w.vy = 330;
  if (w.vy <= 330) w.cut = false;

  // Sideways, stopping at rock faces and at the edges of the burrowable earth.
  let nx = clamp(w.x + w.vx * DT, 20, g.level.length - 20);
  const s = Math.sign(w.vx);
  if (s && (!w.on || w.on === "ground")) {
    const ahead = groundAt(t, nx + s * 8);
    if (ahead - Math.max(w.y - R, w.on ? groundAt(t, nx) : -1e9) > WALL_STEP ||
        (w.under > 0 && (hardAt(t, nx + s * 14) || waterAt(t, nx + s * 14)))) {
      nx = w.x;
      w.vx = 0;
    }
  }
  const prev = w.y - R, prevX = w.x;
  w.x = nx;

  if (input.down && typeof w.on === "number") {
    w.on = null; // let go of a platform
    w.y -= 8;
  }
  if (w.on === "ground") {
    const y = groundAt(t, w.x);
    if (y < w.y - R - 9) w.on = null;
    else w.y = y + R;
  } else if (typeof w.on === "number") {
    const y = platAt(t.plats[w.on], w.x);
    if (y === null || y < w.y - R - 12) w.on = null;
    else w.y = y + R;
  }
  if (!w.on && w.on !== 0) {
    w.vy = Math.max(-1000, w.vy - GRAVITY * DT);
    w.y += w.vy * DT;
    const foot = w.y - R;
    if (w.vy <= 0) {
      for (const b of g.bouncers)
        if (Math.abs(w.x - b.x) < b.r + 8 && prev >= b.top - 14 && foot <= b.top - 6) {
          w.vy = 1230;
          w.y = b.top + R;
          w.cut = false;
          b.squash = 1;
          say(g, "bounce", { x: b.x, y: b.top });
          return;
        }
      for (let i = 0; i < t.plats.length; i++) {
        const y = platAt(t.plats[i], w.x), was = platAt(t.plats[i], prevX) ?? y;
        if (y !== null && prev >= was - 5 && foot <= y) return land(g, i, y);
      }
    }
    const y = groundAt(t, w.x);
    if (foot <= y) land(g, "ground", y);
  }
  // Puddles. He is a worm. He hates water.
  const pool = waterAt(t, w.x);
  if (pool && w.y - R < pool[2] - 8) {
    say(g, "splash", { x: w.x, y: pool[2] });
    w.hurtT = 0;
    if (hurt(g, "puddle") && g.hearts > 0) {
      const { hurtT } = w;
      placeWorm(g, w.safeX);
      g.worm.hurtT = hurtT;
    }
    return;
  }
  if (w.on === "ground" && !waterAt(t, w.x - 50) && !waterAt(t, w.x + 50) && !waterAt(t, w.x)) w.safeX = w.x;
}

function land(g, on, y) {
  const w = g.worm;
  if (w.vy < -250) say(g, "land", { x: w.x, y, force: -w.vy });
  w.on = on;
  w.y = y + R;
  w.vy = 0;
  w.landT = 0;
}

function collect(g) {
  const w = g.worm;
  for (const b of g.berries)
    if (!b.got && w.burrow < 0.5 && Math.hypot(b.x - w.x, b.y - w.y) < 36) {
      b.got = true;
      g.berriesEaten++;
      g.score += 25;
      annoy(g, 1.5); // far too sweet
      say(g, "berry", { x: b.x, y: b.y });
    }
  for (const a of g.acorns)
    if (!a.got && w.burrow < 0.5 && Math.hypot(a.x - w.x, a.y - w.y) < 46) {
      a.got = true;
      g.acornsFound++;
      g.score += 300;
      say(g, "acorn", { x: a.x, y: a.y, points: 300 });
    }
  for (const x of g.level.checkpoints)
    if (w.x > x && (g.checkpoint ?? 0) < x && w.on === "ground") {
      g.checkpoint = x;
      g.hearts = Math.min(MAX_HEARTS, g.hearts + 1);
      g.casts.push({ x, y: groundAt(g.terrain, x), t: g.time });
      say(g, "checkpoint", { x });
    }
  if (w.x > g.level.goal - 12 && w.on === "ground") {
    g.status = "home";
    g.statusT = 0;
    w.vx = 0;
    const quick = Math.max(0, Math.round((g.level.length / 90 - g.time) * 10));
    g.bonus = { time: quick, hearts: g.hearts * 150, tidy: g.falls ? 0 : 400 };
    g.score += g.bonus.time + g.bonus.hearts + g.bonus.tidy;
    say(g, "home");
  }
}

// The body is a rope dragged by the head, so it drapes over whatever he crosses.
function moveBody(g) {
  const w = g.worm, t = g.terrain, n = w.nodes;
  const sink = w.burrow * 42;
  n[0].px = n[0].x;
  n[0].py = n[0].y;
  n[0].x = w.x;
  n[0].y = w.y - sink;
  const wave = Math.min(1, Math.abs(w.vx) / 160) * (w.on !== null ? 1 : 0.2);
  for (let i = 1; i < NODES; i++) {
    const p = n[i], vx = p.x - p.px, vy = p.y - p.py;
    p.px = p.x;
    p.py = p.y;
    // In the air his body goes along with the jump instead of swinging under it.
    p.x += p.rest ? vx * 0.8 : lerp(vx, w.vx * DT, 0.05);
    p.y += vy * 0.985 - BODY_GRAVITY * DT * DT;
  }
  for (let k = 0; k < 7; k++) {
    for (let i = 1; i < NODES; i++) {
      const a = n[i - 1], b = n[i];
      const want = GAP * (1 + 0.2 * wave * Math.sin(w.crawl * 0.075 + i * 0.75));
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.001;
      // Turning round, the head slides back over the body rather than shoving it.
      const ahead = w.turn > 0 && dx * w.face > 0;
      if (ahead && d < want) continue;
      const f = (d - want) / d, share = i === 1 ? 0 : 0.42;
      a.x += dx * f * share;
      a.y += dy * f * share;
      b.x -= dx * f * (1 - share);
      b.y -= dy * f * (1 - share);
      if (i > 1 && !ahead) { // a little stiffness: flesh does not fold like string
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
        if (f >= 0 || (w.turn > 0 && dx * w.face > 0)) continue;
        const share = i === span ? 0 : 0.5;
        a.x += dx * f * share;
        a.y += dy * f * share;
        b.x -= dx * f * (1 - share);
        b.y -= dy * f * (1 - share);
      }
    // Unless he is turning round, his tail stays behind him.
    if (w.turn <= 0)
      for (let i = 1; i < NODES; i++) {
        const over = (n[i].x - n[0].x) * w.face + i * GAP * 0.2;
        if (over > 0) n[i].x -= over * w.face * 0.3;
      }
    for (let i = 1; i < NODES; i++) {
      const p = n[i], r = bodyRadius(i / (NODES - 1)) * R;
      let y = groundAt(t, p.x);
      const pool = waterAt(t, p.x);
      if (pool) y = Math.max(y, pool[2] - 4);
      for (const pl of t.plats) {
        const py = platAt(pl, p.x);
        if (py !== null && p.py - r > py - 12) y = Math.max(y, py);
      }
      y += r - sink * (pool ? 0 : 1);
      if (g.status === "home" && (Math.abs(p.x - g.level.goal) < 40 || p.y < y - 40)) y = -1e9; // nothing under him but burrow
      p.rest = p.y <= y + 0.5;
      if (p.y < y) {
        p.y = lerp(p.y, y, 0.85);
        p.py = Math.max(p.py, p.y); // pushed up, not thrown up
      }
    }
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
    if (g.status !== "play" || w.burrow > 0.4) continue;
    const half = e.kind === "ant" ? 40 : 52, tall = e.kind === "ant" ? 42 : 56;
    const dx = Math.abs(w.x - e.x), foot = w.y - R - e.y;
    if (dx > half + 6 || foot > tall || foot < -30) continue;
    if (w.vy < -40 && foot > tall * 0.3) {
      w.vy = input_bounce(e);
      w.on = null;
      w.cut = false;
      annoy(g, 8);
      if (e.kind === "ant") knock(g, e, w.face, 100);
      else say(g, "clank", { x: e.x, y: e.y + tall });
    } else if (dx < half - 4 && hurt(g, e.kind)) {
      w.vx = Math.sign(w.x - e.x || 1) * 330;
      w.vy = 380;
      w.on = null;
      w.cut = false;
      e.dir = Math.sign(e.x - w.x) || 1;
    }
  }
}
const input_bounce = (e) => (e.kind === "ant" ? 620 : 760);

export const ROBIN = { warn: 1.15, lock: 0.3, strike: 0.13, stuck: 0.75, leave: 0.45 };
function moveRobin(g) {
  const r = g.robin, w = g.worm, t = g.terrain, zone = robinZone(g);
  r.t += DT;
  const go = (phase) => { r.phase = phase; r.t = 0; };
  if (r.phase === "away") {
    if (g.status === "play" && zone >= 0 && !r.scared.includes(zone) && r.t > 2.4) {
      r.x = w.x + w.vx * 0.5;
      go("warn");
      say(g, "shadow", { x: r.x });
    }
  } else if (r.phase === "warn") {
    if (r.t < ROBIN.warn - ROBIN.lock) r.x += clamp(w.x + w.vx * 0.32 - r.x, -520 * DT, 520 * DT);
    r.y = topAt(t, r.x);
    if (zone < 0) go("away");
    else if (r.t > ROBIN.warn) go("strike");
  } else if (r.phase === "strike") {
    if (r.t > ROBIN.strike) {
      go("stuck");
      say(g, "peck", { x: r.x, y: r.y });
      if (g.status === "play" && w.burrow < 0.6 && Math.abs(w.x - r.x) < 44 && Math.abs(w.y - R - r.y) < 60) {
        if (hurt(g, "robin")) { w.vx = Math.sign(w.x - r.x || 1) * 320; w.vy = 350; w.on = null; w.cut = false; }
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
      if (w.vy > 0) w.vy *= 0.5;
      annoy(g, 9);
      say(g, "splat", { x: d.x, y: d.y });
    } else if (d.y < d.floor) {
      d.done = true;
      say(g, "drip", { x: d.x, y: d.floor });
    }
  }
  g.drops = g.drops.filter((d) => !d.done);
}
