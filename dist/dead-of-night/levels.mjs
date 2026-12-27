// Level design and street generation. Metres everywhere: x runs right, y runs down the screen.
// A mission is a route of straight streets. Everything on it is placed by distance along the
// route (`s`), so the script below reads in the order it is played. Dressing is seeded.
export const T = 4; // building tile
export const HALF = 8; // street half-width, pavements included
export const ROAD = 5; // carriageway half-width

export function rng(seed) {
  let a = seed >>> 0;
  const f = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (lo, hi) => lo + (hi - lo) * f();
  f.pick = (list) => list[Math.floor(f() * list.length)];
  return f;
}

// beats: {s, n, from}      a pack arrives when a survivor reaches s
//        {s, hold, waves}  a shut gate at s; its winch starts a siege lasting `hold` seconds
//        {s, safe}         a safehouse from s to s + 12
export const MISSIONS = [
  {
    id: "wharf", name: "Wharf Road", seed: 41, weather: "rain", sky: "harbour",
    brief: "The last ferry left at dusk and it did not wait. Get off the docks and find the first safehouse before the dead find you.",
    path: [[0, 0], [72, 0], [72, -56], [136, -56], [136, -20], [188, -20]],
    yards: [{ x: 28, y: 8, w: 20, h: 12, ground: "lot" }, { x: 96, y: -76, w: 20, h: 12, ground: "lot" }],
    idle: 0.2,
    beats: [
      { s: 22, n: { walker: 6 }, from: "ahead" },
      { s: 48, n: { walker: 10 }, from: "ahead" },
      { s: 66, n: { walker: 6, runner: 3 }, from: "behind" },
      { s: 100, safe: true },
      { s: 128, n: { walker: 12, runner: 3 }, from: "ahead" },
      { s: 150, n: { walker: 6, bloater: 1 }, from: "ahead" },
      { s: 176, hold: 28, waves: [{ walker: 12 }, { walker: 10, runner: 5 }, { walker: 12, bloater: 1 }] },
      { s: 206, safe: true },
      { s: 232, n: { runner: 9 }, from: "ahead" },
      { s: 262, hold: 34, waves: [{ walker: 14, runner: 4 }, { walker: 12, bloater: 2 }, { runner: 10 }, { walker: 8, brute: 1 }] },
    ],
  },
  {
    id: "market", name: "Market Street", seed: 97, weather: "drizzle", sky: "neon",
    brief: "Every shop alarm in the borough is still wired to a battery. The dead come to noise. So make some, and be elsewhere.",
    path: [[0, 0], [0, -48], [64, -48], [64, 8], [128, 8], [128, -48], [180, -48]],
    yards: [{ x: 24, y: -68, w: 20, h: 12, ground: "plaza" }, { x: 84, y: 16, w: 24, h: 12, ground: "lot" }, { x: 136, y: -28, w: 12, h: 16, ground: "lot" }],
    idle: 0.24,
    beats: [
      { s: 24, n: { walker: 10, runner: 2 }, from: "ahead" },
      { s: 52, n: { walker: 12, screamer: 1 }, from: "ahead" },
      { s: 84, safe: true },
      { s: 108, n: { runner: 8, leaper: 1 }, from: "ahead" },
      { s: 124, n: { walker: 14 }, from: "behind" },
      { s: 146, hold: 32, waves: [{ walker: 14, runner: 4 }, { runner: 8, leaper: 2 }, { walker: 14, bloater: 2 }, { runner: 8, screamer: 1 }] },
      { s: 196, safe: true },
      { s: 222, n: { walker: 14, armoured: 2 }, from: "ahead" },
      { s: 262, hold: 34, waves: [{ walker: 14, leaper: 2 }, { runner: 12 }, { walker: 10, armoured: 3 }, { walker: 10, brute: 1 }] },
      { s: 288, n: { walker: 12, bloater: 3 }, from: "ahead" },
      { s: 314, n: { walker: 16, runner: 8, slicer: 1 }, from: "ahead" },
    ],
  },
  {
    id: "agnes", name: "Saint Agnes", seed: 203, weather: "fog", sky: "park",
    brief: "The hospital sent its last message nine days ago: ward C is loose. Cut through the cemetery and keep the light low.",
    path: [[0, 0], [64, 0], [64, 40], [136, 40], [136, -24], [196, -24], [196, -72]],
    yards: [{ x: 20, y: -28, w: 28, h: 20, ground: "graves" }, { x: 88, y: 48, w: 28, h: 16, ground: "graves" }, { x: 152, y: -44, w: 24, h: 12, ground: "lot" }],
    edge: "woods", idle: 0.3,
    beats: [
      { s: 26, n: { walker: 14, leaper: 1 }, from: "around" },
      { s: 50, n: { walker: 10, slicer: 1 }, from: "ahead" },
      { s: 76, safe: true },
      { s: 106, n: { walker: 16, runner: 5 }, from: "ahead" },
      { s: 128, n: { leaper: 4 }, from: "around" },
      { s: 156, hold: 36, waves: [{ walker: 18, slicer: 1 }, { runner: 12, screamer: 1 }, { walker: 14, leaper: 3 }, { walker: 12, armoured: 3 }] },
      { s: 200, safe: true },
      { s: 226, n: { walker: 16, slicer: 2 }, from: "ahead" },
      { s: 250, n: { runner: 12, bloater: 2 }, from: "behind" },
      { s: 276, hold: 36, waves: [{ walker: 18, armoured: 3 }, { runner: 12, leaper: 3 }, { walker: 14, slicer: 2 }, { walker: 12, brute: 1 }] },
      { s: 312, n: { walker: 14, runner: 6, brute: 1 }, from: "ahead" },
    ],
  },
  {
    id: "crossing", name: "The Crossing", seed: 311, weather: "embers", sky: "fire",
    brief: "One helicopter. One pass over the bridge at dawn. The whole city is walking the same way you are.",
    path: [[0, 0], [48, 0], [48, -40], [224, -40]],
    yards: [{ x: 12, y: 8, w: 24, h: 12, ground: "lot" }],
    edge: "city", water: 92, idle: 0.3,
    beats: [
      { s: 22, n: { walker: 14, runner: 6 }, from: "ahead" },
      { s: 42, n: { walker: 12, armoured: 3 }, from: "ahead" },
      { s: 62, safe: true },
      { s: 92, n: { walker: 18, runner: 6, slicer: 1 }, from: "ahead" },
      { s: 112, n: { runner: 10, leaper: 2 }, from: "behind" },
      { s: 136, hold: 38, waves: [{ walker: 20, runner: 6 }, { walker: 14, slicer: 3 }, { runner: 14, screamer: 1 }, { walker: 14, brute: 2 }] },
      { s: 170, safe: true },
      { s: 198, n: { walker: 20, armoured: 4, bloater: 2 }, from: "ahead" },
      { s: 216, n: { runner: 12, leaper: 3 }, from: "around" },
      { s: 244, hold: 75, evac: true, waves: [{ walker: 20, runner: 6 }, { walker: 14, armoured: 4 }, { runner: 16, leaper: 3 }, { walker: 16, slicer: 3 }, { walker: 16, bloater: 4 }, { walker: 14, brute: 2 }, { runner: 18, screamer: 1 }] },
    ],
  },
];

export const ENDLESS = {
  id: "vigil", name: "The Vigil", seed: 77, weather: "drizzle", sky: "harbour", endless: true,
  brief: "No route and no rescue. A square, a light, and however long you can keep it.",
  path: [[0, 0], [64, 0]],
  yards: [{ x: 4, y: -28, w: 56, h: 20, ground: "plaza" }, { x: 4, y: 8, w: 56, h: 20, ground: "plaza" }],
  idle: 0, beats: [],
};
export const findMission = (id) => (id === ENDLESS.id ? ENDLESS : MISSIONS.find((m) => m.id === id));

// What stands in the street. hx/hy are half extents along the prop's own axes, h its height.
export const PROPS = {
  car: { hx: 2.2, hy: 0.95, h: 1.45, hp: 150, blast: 6, steel: true },
  van: { hx: 2.7, hy: 1.1, h: 2.3, hp: 210, blast: 6.5, steel: true },
  ambulance: { hx: 2.8, hy: 1.15, h: 2.5, hp: 210, blast: 6.5, steel: true },
  bus: { hx: 5.4, hy: 1.3, h: 2.9, steel: true },
  drum: { hx: 0.38, hy: 0.38, h: 1.05, hp: 24, blast: 4.5, steel: true, round: true },
  brazier: { hx: 0.38, hy: 0.38, h: 0.95, round: true, steel: true },
  dumpster: { hx: 1.0, hy: 0.65, h: 1.3, loot: true, steel: true },
  crate: { hx: 0.55, hy: 0.4, h: 0.7, loot: true },
  barrier: { hx: 1.35, hy: 0.32, h: 0.85, low: true },
  sandbags: { hx: 1.5, hy: 0.45, h: 0.8, low: true },
  lamp: { hx: 0.13, hy: 0.13, h: 5.6, round: true, thin: true },
  tree: { hx: 0.28, hy: 0.28, h: 6, round: true },
  grave: { hx: 0.45, hy: 0.14, h: 0.95, low: true },
  tomb: { hx: 1.5, hy: 1.1, h: 2.1 },
  bench: { hx: 0.95, hy: 0.32, h: 0.75, low: true },
  gate: { hx: HALF, hy: 0.4, h: 2.6, steel: true },
  winch: { hx: 0.4, hy: 0.35, h: 1.25, steel: true },
  terminal: { hx: 0.9, hy: 0.45, h: 1.6, steel: true },
};

export function along(L, s) {
  s = Math.max(0, Math.min(L.length, s));
  for (const g of L.segs) if (s <= g.s1 || g === L.segs.at(-1)) {
    const d = s - g.s0;
    return { x: g.x0 + g.dx * d, y: g.y0 + g.dy * d, dx: g.dx, dy: g.dy, a: Math.atan2(g.dy, g.dx) };
  }
}
export function progress(L, x, y) {
  let best = 1e9, at = 0;
  for (const g of L.segs) {
    const d = Math.max(0, Math.min(g.s1 - g.s0, (x - g.x0) * g.dx + (y - g.y0) * g.dy));
    const e = Math.hypot(x - g.x0 - g.dx * d, y - g.y0 - g.dy * d);
    if (e < best - 1e-6) { best = e; at = g.s0 + d; }
  }
  return at;
}
export const openTile = (L, x, y) => {
  const tx = Math.floor(x / T), ty = Math.floor(y / T);
  return tx >= 0 && ty >= 0 && tx < L.tw && ty < L.th && L.tiles[ty * L.tw + tx] > 0;
};

export function buildLevel(def) {
  const r = rng(def.seed), margin = 28;
  // Shift the route so that everything sits in positive space on the tile grid.
  const pts = def.path, xs = [], ys = [];
  for (const [x, y] of pts) { xs.push(x); ys.push(y); }
  for (const y of def.yards) { xs.push(y.x, y.x + y.w); ys.push(y.y, y.y + y.h); }
  const ox = margin - Math.min(...xs), oy = margin - Math.min(...ys);
  const L = { def, id: def.id, segs: [], props: [], lots: [], lights: [], yards: [], edge: def.edge || "city", weather: def.weather };
  L.w = Math.ceil((Math.max(...xs) + ox + margin) / T) * T;
  L.h = Math.ceil((Math.max(...ys) + oy + margin) / T) * T;
  L.tw = L.w / T; L.th = L.h / T;
  L.tiles = new Uint8Array(L.tw * L.th); // 0 solid, 1 street, 2 yard
  let s = 0;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], len = Math.hypot(x1 - x0, y1 - y0);
    L.segs.push({ x0: x0 + ox, y0: y0 + oy, x1: x1 + ox, y1: y1 + oy, dx: (x1 - x0) / len, dy: (y1 - y0) / len, s0: s, s1: s + len });
    s += len;
  }
  L.length = s;
  const fill = (x, y, w, h, v) => {
    for (let ty = Math.floor(y / T); ty < Math.ceil((y + h) / T); ty++)
      for (let tx = Math.floor(x / T); tx < Math.ceil((x + w) / T); tx++) if (!L.tiles[ty * L.tw + tx]) L.tiles[ty * L.tw + tx] = v;
  };
  for (const g of L.segs) fill(Math.min(g.x0, g.x1) - HALF, Math.min(g.y0, g.y1) - HALF, Math.abs(g.x1 - g.x0) + HALF * 2, Math.abs(g.y1 - g.y0) + HALF * 2, 1);
  for (const y of def.yards) { const k = { ...y, x: y.x + ox, y: y.y + oy }; L.yards.push(k); fill(k.x, k.y, k.w, k.h, 2); }

  const add = (kind, x, y, a = 0, extra = {}) => {
    const d = PROPS[kind], p = { id: L.props.length, kind, x, y, a, hx: d.hx, hy: d.hy, h: d.h, hp: d.hp || 0, seed: r(), ...extra };
    L.props.push(p); return p;
  };
  // Fixed story pieces first; dressing keeps clear of them.
  const keep = [{ s: 0, r: 7 }, { s: L.length, r: 6 }];
  L.beats = def.beats.map((b) => ({ ...b }));
  for (const b of L.beats) {
    if (b.safe) {
      const p0 = along(L, b.s), p1 = along(L, b.s + 12), mid = along(L, b.s + 6);
      b.gateIn = add("gate", p0.x, p0.y, p0.a + Math.PI / 2, { open: 1 }).id;
      b.gateOut = add("gate", p1.x, p1.y, p1.a + Math.PI / 2, { open: 0 }).id;
      add("terminal", mid.x - mid.dy * 6.8, mid.y + mid.dx * 6.8, mid.a);
      L.lights.push({ x: mid.x, y: mid.y, z: 4.2, c: [1.0, 0.82, 0.52], i: 30, r: 15 });
      keep.push({ s: b.s + 6, r: 11 });
    } else if (b.hold && !b.evac) {
      const p = along(L, b.s), w = along(L, b.s - 1.6);
      b.gate = add("gate", p.x, p.y, p.a + Math.PI / 2, { open: 0 }).id;
      b.winch = add("winch", w.x - w.dy * 4.2, w.y + w.dx * 4.2, w.a).id;
      L.lights.push({ x: w.x - w.dy * 4.2, y: w.y + w.dx * 4.2, z: 2.6, c: [1, 0.25, 0.12], i: 9, r: 8, winch: b.winch });
      keep.push({ s: b.s, r: 4.5 });
    } else if (b.evac) {
      const p = along(L, b.s);
      b.winch = add("winch", p.x, p.y - 5, 0).id;
      L.lights.push({ x: p.x, y: p.y - 5, z: 2.6, c: [1, 0.25, 0.12], i: 9, r: 8, winch: b.winch });
      keep.push({ s: b.s, r: 7 });
    }
  }
  const clear = (x, y, pad) => {
    for (const k of keep) { const p = along(L, k.s); if (Math.max(Math.abs(p.x - x), Math.abs(p.y - y)) < k.r + pad && (k.r < 10 || Math.abs(progress(L, x, y) - k.s) < k.r)) return false; }
    return true;
  };
  const start = along(L, 0), end = along(L, L.length);
  // Place a prop only if a person can still walk the whole route around it.
  const tryAdd = (kind, x, y, a, extra) => {
    const d = PROPS[kind], pad = d.hx;
    if (!clear(x, y, pad)) return null;
    for (const [i, j] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      const c = Math.cos(a), n = Math.sin(a), px = x + c * i * d.hx - n * j * d.hy, py = y + n * i * d.hx + c * j * d.hy;
      if (!openTile(L, px, py)) return null;
    }
    for (const q of L.props) if (Math.hypot(q.x - x, q.y - y) < (q.kind === "gate" ? 3 + pad : q.hx * 0.8 + pad * 0.8 + 0.5)) return null;
    const p = add(kind, x, y, a, extra);
    if (kind !== "lamp" && kind !== "grave" && !connected(L, start, end)) { L.props.pop(); return null; }
    return p;
  };

  const woods = L.edge === "woods";
  for (const g of L.segs) {
    const len = g.s1 - g.s0, at = (d, side) => [g.x0 + g.dx * d - g.dy * side, g.y0 + g.dy * d + g.dx * side], a = Math.atan2(g.dy, g.dx);
    // Street lamps, about half of them still on the emergency circuit.
    for (let d = 9, k = 0; d < len - 6; d += 17, k++) {
      const side = k % 2 ? 6.1 : -6.1, [x, y] = at(d, side);
      const lit = r() < 0.55, p = tryAdd("lamp", x, y, side > 0 ? a - Math.PI / 2 : a + Math.PI / 2, { lit });
      if (p && lit) L.lights.push({ x: x + Math.cos(p.a) * 1.5, y: y + Math.sin(p.a) * 1.5, z: 5.2, c: woods ? [0.75, 0.95, 0.85] : [1, 0.62, 0.28], i: 26, r: 14, flicker: r() < 0.35 ? r.range(1, 9) : 0 });
    }
    // Abandoned traffic: parked at the kerb, or slewed across the road.
    for (let d = 8; d < len - 5; d += r.range(5.5, 10)) {
      const parked = r() < 0.55, side = parked ? (r() < 0.5 ? -3.9 : 3.9) : r.range(-2.6, 2.6);
      const [x, y] = at(d, side), roll = r();
      const kind = roll < 0.66 ? "car" : roll < 0.85 ? "van" : woods ? "ambulance" : roll < 0.93 ? "bus" : "van";
      const p = tryAdd(kind, x, y, a + (r() < 0.5 ? Math.PI : 0) + (parked ? r.range(-0.07, 0.07) : r.range(-1.1, 1.1)));
      if (p && kind !== "bus") {
        const v = r();
        if (v < 0.2) p.alarm = true;
        else if (v < 0.3) p.wreck = true, p.hp = 0;
        if (v > 0.72) p.loot = true;
      }
    }
    for (let d = 5; d < len; d += r.range(4, 8)) {
      const side = (r() < 0.5 ? -1 : 1) * r.range(5.7, 7.2), [x, y] = at(d, side), v = r();
      const kind = v < 0.2 ? "drum" : v < 0.36 ? "dumpster" : v < 0.5 ? "crate" : v < 0.58 ? "brazier" : v < 0.76 ? (woods ? "tree" : "bench") : v < 0.9 ? "barrier" : "sandbags";
      const p = tryAdd(kind, x, y, a + r.range(-0.15, 0.15));
      if (p && kind === "brazier") L.lights.push({ x, y, z: 1.5, c: [1, 0.42, 0.12], i: 13, r: 10, fire: true });
    }
  }
  for (const k of L.yards) {
    if (k.ground === "graves") {
      for (let y = k.y + 2.5; y < k.y + k.h - 1; y += 3.4) for (let x = k.x + 2; x < k.x + k.w - 1; x += 2.6) if (r() < 0.72) tryAdd("grave", x + r.range(-0.3, 0.3), y, r.range(-0.12, 0.12));
      tryAdd("tomb", k.x + k.w * r.range(0.3, 0.7), k.y + k.h / 2, 0);
      for (let i = 0; i < 4; i++) tryAdd("tree", k.x + r.range(2, k.w - 2), k.y + r.range(2, k.h - 2), r() * 6);
    } else {
      const n = (k.w * k.h) / 42;
      for (let i = 0; i < n; i++) {
        const x = k.x + r.range(2.5, k.w - 2.5), y = k.y + r.range(2, k.h - 2);
        if (k.ground === "lot") tryAdd(r() < 0.7 ? "car" : "van", x, y, Math.PI / 2 + r.range(-0.1, 0.1), { alarm: r() < 0.25, loot: r() < 0.3 });
        else tryAdd(r.pick(["bench", "sandbags", "barrier", "drum", "tree", "car"]), x, y, r() * 6.28);
      }
    }
    const c = tryAdd("crate", k.x + k.w * r.range(0.2, 0.8), k.y + (k.h > 14 ? 3 : k.h / 2), 0, { rich: true });
    if (c) { c.rich = true; L.lights.push({ x: c.x, y: c.y, z: 2.2, c: [0.45, 0.9, 1], i: 6, r: 6, crate: c.id }); }
    L.lights.push({ x: k.x + k.w / 2, y: k.y + k.h / 2, z: 5, c: woods ? [0.6, 0.85, 0.8] : [0.7, 0.85, 1], i: 18, r: 14, flicker: 4 });
  }

  // Everything solid near the route becomes a building, a stand of trees or open water.
  const used = new Uint8Array(L.tiles.length), solid = (x, y) => x >= 0 && y >= 0 && x < L.tw && y < L.th && !L.tiles[y * L.tw + x] && !used[y * L.tw + x];
  for (let ty = 0; ty < L.th; ty++) for (let tx = 0; tx < L.tw; tx++) {
    if (!solid(tx, ty)) continue;
    const wx = tx * T + 2, wy = ty * T + 2;
    const water = def.water && progress(L, wx, wy) > def.water - 1 && Math.abs(wy - end.y) < 60 && wx > along(L, def.water).x - 2;
    let w = 1, h = 1; const mw = 2 + Math.floor(r() * 3), mh = 2 + Math.floor(r() * 3);
    if (!water) {
      while (w < mw && solid(tx + w, ty) && !(def.water && (tx + w) * T + 2 > along(L, def.water).x - 2)) w++;
      grow: while (h < mh) { for (let i = 0; i < w; i++) if (!solid(tx + i, ty + h)) break grow; h++; }
    }
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) used[(ty + j) * L.tw + tx + i] = 1;
    if (water) continue;
    // The camera looks north, so anything with a street close behind it stays low.
    let low = false;
    for (let j = 1; j <= 6 && !low; j++) for (let i = -1; i <= w; i++) if (ty - j >= 0 && L.tiles[(ty - j) * L.tw + Math.max(0, Math.min(L.tw - 1, tx + i))]) low = true;
    const lot = { x: tx * T, y: ty * T, w: w * T, d: h * T, h: low ? r.range(2.6, 3.7) : r.range(7, 17), seed: r(), low };
    lot.kind = woods && r() < 0.8 ? "woods" : "house";
    L.lots.push(lot);
    if (lot.kind === "woods") lot.h = 0.5;
    // Neon over shop fronts that face the street from the north side.
    const fy = (ty + h) * T;
    if (lot.kind === "house" && !low && openTile(L, lot.x + lot.w / 2, fy + 1) && r() < (def.sky === "neon" ? 0.85 : 0.35)) {
      lot.sign = r.pick([[1, 0.15, 0.3], [0.15, 0.8, 1], [1, 0.55, 0.1], [0.4, 1, 0.5], [0.85, 0.3, 1]]);
      L.lights.push({ x: lot.x + lot.w / 2, y: fy + 1.2, z: 3.4, c: lot.sign, i: 11, r: 10, flicker: r() < 0.4 ? r.range(1, 9) : 0 });
    }
  }
  L.water = def.water ? { x: along(L, def.water).x - 4 } : null;
  L.start = start; L.end = end;
  return L;
}

// Walkability on a 1 m grid, used by the generator and by everything that hunts.
export function blockGrid(L, props = L.props) {
  const W = L.w, H = L.h, b = new Uint8Array(W * H);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (!openTile(L, x + 0.5, y + 0.5)) b[y * W + x] = 1;
  for (const p of props) {
    if (p.open >= 1 || p.kind === "lamp" || p.gone) continue;
    const pad = 0.38, R = Math.hypot(p.hx, p.hy) + 1, c = Math.cos(p.a), s = Math.sin(p.a);
    for (let y = Math.max(0, Math.floor(p.y - R)); y <= Math.min(H - 1, p.y + R); y++) for (let x = Math.max(0, Math.floor(p.x - R)); x <= Math.min(W - 1, p.x + R); x++) {
      const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y;
      if (Math.abs(dx * c + dy * s) < p.hx + pad && Math.abs(-dx * s + dy * c) < p.hy + pad) b[y * W + x] = 2;
    }
  }
  return b;
}
export function flood(L, block, sources, out, limit = 1e9) {
  const W = L.w, H = L.h; out.fill(65535);
  const q = flood.q && flood.q.length >= W * H ? flood.q : (flood.q = new Int32Array(W * H));
  let head = 0, tail = 0;
  for (const s of sources) { const i = Math.floor(s.y) * W + Math.floor(s.x); if (i >= 0 && i < W * H && out[i]) { out[i] = 0; q[tail++] = i; } }
  while (head < tail) {
    const i = q[head++], d = out[i] + 1, x = i % W;
    if (d > limit) break;
    if (x > 0 && out[i - 1] === 65535 && !block[i - 1]) { out[i - 1] = d; q[tail++] = i - 1; }
    if (x < W - 1 && out[i + 1] === 65535 && !block[i + 1]) { out[i + 1] = d; q[tail++] = i + 1; }
    if (i >= W && out[i - W] === 65535 && !block[i - W]) { out[i - W] = d; q[tail++] = i - W; }
    if (i < W * (H - 1) && out[i + W] === 65535 && !block[i + W]) { out[i + W] = d; q[tail++] = i + W; }
  }
  return out;
}
function connected(L, a, b) {
  const grid = blockGrid(L, L.props.filter((p) => p.kind !== "gate"));
  const f = flood(L, grid, [a], new Uint16Array(L.w * L.h));
  return f[Math.floor(b.y) * L.w + Math.floor(b.x)] < 65535;
}
