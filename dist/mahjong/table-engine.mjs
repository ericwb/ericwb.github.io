// Four-player Mahjong, Hong Kong style: rules, scoring and computer players.
// Player 0 is the person at the bottom of the table; turns run 0 -> 1 -> 2 -> 3
// (each player's right-hand neighbour plays next, as at a real table).
import { KINDS } from "./engine.mjs";

export const TYPES = KINDS; // 34 tile types: c1-c9, d1-d9, b1-b9, wE wS wW wN, dR dG dW
const INDEX = new Map(TYPES.map((f, i) => [f, i]));
export const typeOf = (face) => INDEX.get(face);
export const isBonus = (face) => face[0] === "f" || face[0] === "s";
export const WINDS = ["E", "S", "W", "N"];
export const WIND_NAMES = ["East", "South", "West", "North"];
const DRAGONS = [31, 32, 33];
const isHonor = (t) => t >= 27;
const isWind = (t) => t >= 27 && t <= 30;
const isDragon = (t) => t >= 31;
const isTerminalOrHonor = (t) => t >= 27 || t % 9 === 0 || t % 9 === 8;
const suitOf = (t) => (t < 27 ? Math.floor(t / 9) : 3);
const ORPHANS = [0, 8, 9, 17, 18, 26, 27, 28, 29, 30, 31, 32, 33];

export function allTiles() {
  const tiles = [];
  for (const face of TYPES) for (let k = 0; k < 4; k++) tiles.push({ id: tiles.length, face });
  for (const face of ["f1", "f2", "f3", "f4", "s1", "s2", "s3", "s4"]) tiles.push({ id: tiles.length, face });
  return tiles;
}

function shuffle(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

export const sortHand = (hand) => hand.sort((a, b) => typeOf(a.face) - typeOf(b.face) || a.id - b.id);

function counts(tiles) {
  const c = new Array(34).fill(0);
  for (const t of tiles) c[typeOf(t.face)]++;
  return c;
}

// ---- Hand shape ---------------------------------------------------------------

// Every way to split concealed tiles into `sets` sets plus one pair.
export function decompositions(c, sets) {
  const out = [];
  const found = [];
  function take(i) {
    while (i < 34 && c[i] === 0) i++;
    if (i === 34) {
      out.push([...found]);
      return;
    }
    if (c[i] >= 3) {
      c[i] -= 3;
      found.push({ type: "pung", t: i });
      take(i);
      found.pop();
      c[i] += 3;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
      c[i]--, c[i + 1]--, c[i + 2]--;
      found.push({ type: "chow", t: i });
      take(i);
      found.pop();
      c[i]++, c[i + 1]++, c[i + 2]++;
    }
  }
  const total = c.reduce((a, b) => a + b, 0);
  if (total !== sets * 3 + 2) return out;
  for (let p = 0; p < 34; p++) {
    if (c[p] < 2) continue;
    c[p] -= 2;
    const before = out.length;
    take(0);
    for (let k = before; k < out.length; k++) out[k] = { pair: p, sets: out[k] };
    c[p] += 2;
  }
  return out.filter((d) => d.sets.length === sets);
}

export function isThirteenOrphans(c) {
  return ORPHANS.every((t) => c[t] >= 1) && ORPHANS.some((t) => c[t] === 2) && c.reduce((a, b) => a + b, 0) === 14;
}

export function isWinningHand(hand, melds, extra = null) {
  const c = counts(extra ? [...hand, extra] : hand);
  if (!melds.length && isThirteenOrphans(c)) return true;
  return decompositions(c, 4 - melds.length).length > 0;
}

// Tiles away from a complete hand: -1 is complete, 0 is ready (waiting on one tile).
export function shanten(c, melds) {
  let best = 8;
  function dfs(i, sets, partials, pair) {
    while (i < 34 && c[i] === 0) i++;
    if (i === 34) {
      const s = 8 - 2 * sets - Math.min(partials, 4 - sets) - pair;
      if (s < best) best = s;
      return;
    }
    if (c[i] >= 3) {
      c[i] -= 3;
      dfs(i, sets + 1, partials, pair);
      c[i] += 3;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 1] && c[i + 2]) {
      c[i]--, c[i + 1]--, c[i + 2]--;
      dfs(i, sets + 1, partials, pair);
      c[i]++, c[i + 1]++, c[i + 2]++;
    }
    if (c[i] >= 2) {
      c[i] -= 2;
      if (!pair) dfs(i, sets, partials, 1);
      dfs(i, sets, partials + 1, pair);
      c[i] += 2;
    }
    if (i < 27 && i % 9 <= 7 && c[i + 1]) {
      c[i]--, c[i + 1]--;
      dfs(i, sets, partials + 1, pair);
      c[i]++, c[i + 1]++;
    }
    if (i < 27 && i % 9 <= 6 && c[i + 2]) {
      c[i]--, c[i + 2]--;
      dfs(i, sets, partials + 1, pair);
      c[i]++, c[i + 2]++;
    }
    c[i]--;
    dfs(i + 1, sets, partials, pair);
    c[i]++;
  }
  dfs(0, melds, 0, 0);
  let s = best;
  if (melds === 0) {
    // Thirteen orphans.
    const kinds = ORPHANS.filter((t) => c[t]).length, pair = ORPHANS.some((t) => c[t] >= 2) ? 1 : 0;
    s = Math.min(s, 13 - kinds - pair);
  }
  return s;
}

// ---- Scoring --------------------------------------------------------------------

export const seatWind = (state, p) => (p - state.dealer + 4) % 4;

// Faan for one way of reading the hand; returns [{ name, faan }].
function scoreReading(state, p, sets, pair, info) {
  const pl = state.players[p], seat = seatWind(state, p), items = [];
  const add = (name, faan) => items.push({ name, faan });
  const exposed = pl.melds.some((m) => !m.concealed);
  if (info.selfDrawn) add("Self-drawn", 1);
  if (!exposed) add("Concealed hand", 1);
  const chows = sets.filter((s) => s.type === "chow").length;
  if (chows === 4) add("All chows", 1);
  if (chows === 0) add("All pungs", 3);
  const tiles = [pair, ...sets.flatMap((s) => (s.type === "chow" ? [s.t, s.t + 1, s.t + 2] : [s.t]))];
  const suits = new Set(tiles.filter((t) => t < 27).map(suitOf)), honors = tiles.some(isHonor);
  if (!suits.size) add("All honors", 10);
  else if (suits.size === 1 && !honors) add("Pure one suit", 7);
  else if (suits.size === 1) add("Mixed one suit", 3);
  const pungOf = (t) => sets.some((s) => s.type === "pung" && s.t === t);
  const dragonPungs = DRAGONS.filter(pungOf).length;
  if (dragonPungs === 3) add("Big three dragons", 8);
  else if (dragonPungs === 2 && isDragon(pair)) add("Small three dragons", 5);
  else for (let k = 0; k < dragonPungs; k++) add("Dragon pung", 1);
  const windPungs = [27, 28, 29, 30].filter(pungOf);
  if (windPungs.length === 4) add("Big four winds", 13);
  else if (windPungs.length === 3 && isWind(pair)) add("Small four winds", 10);
  else {
    if (pungOf(27 + seat)) add("Seat wind pung", 1);
    if (pungOf(27 + state.prevailing)) add("Prevailing wind pung", 1);
  }
  for (const b of pl.bonus) if (Number(b.face[1]) === seat + 1) add(b.face[0] === "f" ? "Own flower" : "Own season", 1);
  if (!pl.bonus.length) add("No bonus tiles", 1);
  if (info.replacement) add("Win on a kong replacement", 1);
  if (info.lastTile) add("Win on the last tile", 1);
  return items;
}

export const LIMIT = 13;
export const basePoints = (faan) => 2 ** Math.min(faan, 8);

export function scoreHand(state, p, info) {
  const pl = state.players[p];
  const concealed = info.winTile ? [...pl.hand, info.winTile] : pl.hand;
  const c = counts(concealed);
  const extra = { ...info, lastTile: state.wall.length === 0 };
  if (!pl.melds.length && isThirteenOrphans(c)) {
    const items = [{ name: "Thirteen orphans", faan: LIMIT }];
    return { items, faan: LIMIT };
  }
  const meldSets = pl.melds.map((m) => ({ type: m.type === "chow" ? "chow" : "pung", t: typeOf(m.tiles[0].face) }));
  meldSets.forEach((s, k) => {
    if (s.type === "chow") s.t = Math.min(...pl.melds[k].tiles.map((t) => typeOf(t.face)));
  });
  let best = null;
  for (const d of decompositions(c, 4 - pl.melds.length)) {
    const items = scoreReading(state, p, [...d.sets, ...meldSets], d.pair, extra);
    const faan = Math.min(LIMIT, items.reduce((a, b) => a + b.faan, 0));
    if (!best || faan > best.faan) best = { items, faan };
  }
  return best;
}

// ---- Match flow ---------------------------------------------------------------------

export function newMatch({ random = Math.random, rounds = 1, names = ["You", "Lin", "Mei", "Kai"] } = {}) {
  const state = {
    players: names.map((name, i) => ({ name, human: i === 0, score: 0 })),
    dealer: 0, prevailing: 0, rounds, handNumber: 0, firstDealer: 0, over: false, log: [],
  };
  startHand(state, random);
  return state;
}

function event(state, e) {
  state.log.push(e);
}

export function startHand(state, random = Math.random) {
  state.handNumber++;
  state.wall = shuffle(allTiles(), random);
  for (const pl of state.players) Object.assign(pl, { hand: [], melds: [], bonus: [], discards: [], revealed: false });
  for (let r = 0; r < 13; r++) for (let k = 0; k < 4; k++) state.players[(state.dealer + k) % 4].hand.push(state.wall.shift());
  state.players[state.dealer].hand.push(state.wall.shift());
  // Bonus tiles go face up beside the player and are replaced from the back of the wall.
  for (let k = 0; k < 4; k++) {
    const p = (state.dealer + k) % 4, pl = state.players[p];
    let bonus;
    while ((bonus = pl.hand.find((t) => isBonus(t.face)))) {
      pl.hand.splice(pl.hand.indexOf(bonus), 1);
      pl.bonus.push(bonus);
      event(state, { type: "bonus", player: p, tile: bonus.id });
      pl.hand.push(state.wall.pop());
    }
  }
  state.players.forEach((pl) => sortHand(pl.hand));
  Object.assign(state, { turn: state.dealer, phase: "discard", lastDiscard: null, lastDraw: null, replacement: false, result: null });
  event(state, { type: "deal", dealer: state.dealer });
}

// Draws for player p; returns false when the wall is empty.
function draw(state, p, fromBack = false) {
  const pl = state.players[p];
  let replacement = fromBack;
  if (!state.wall.length) return false;
  let tile = fromBack ? state.wall.pop() : state.wall.shift();
  while (isBonus(tile.face)) {
    pl.bonus.push(tile);
    event(state, { type: "bonus", player: p, tile: tile.id });
    if (!state.wall.length) return false;
    tile = state.wall.pop();
    replacement = true;
  }
  pl.hand.push(tile);
  Object.assign(state, { turn: p, phase: "discard", lastDraw: tile, replacement });
  event(state, { type: "draw", player: p, tile: tile.id });
  return true;
}

function exhausted(state) {
  state.result = { draw: true };
  state.phase = "handover";
  state.players.forEach((pl) => (pl.revealed = true));
  event(state, { type: "drawgame" });
}

// What the player whose turn it is may declare before discarding.
export function selfOptions(state, p) {
  if (state.phase !== "discard" || state.turn !== p) return { win: false, kongs: [] };
  const pl = state.players[p], c = counts(pl.hand), kongs = [];
  for (let t = 0; t < 34; t++) if (c[t] === 4) kongs.push({ kind: "concealed", face: TYPES[t] });
  for (const m of pl.melds) if (m.type === "pung" && c[typeOf(m.tiles[0].face)]) kongs.push({ kind: "added", face: m.tiles[0].face });
  return { win: isWinningHand(pl.hand, pl.melds), kongs };
}

// What player p may do with the current discard.
export function claimOptions(state, p) {
  const none = { win: false, pung: false, kong: false, chows: [] };
  const d = state.lastDiscard;
  if (state.phase !== "claim" || !d || d.from === p) return none;
  const pl = state.players[p], t = typeOf(d.tile.face), c = counts(pl.hand);
  const chows = [];
  if ((d.from + 1) % 4 === p && t < 27) {
    const r = t % 9;
    for (const [a, b] of [[-2, -1], [-1, 1], [1, 2]]) {
      if (r + a < 0 || r + b > 8) continue;
      if (c[t + a] && c[t + b]) chows.push([TYPES[t + a], TYPES[t + b]]);
    }
  }
  return { win: isWinningHand(pl.hand, pl.melds, d.tile), pung: c[t] >= 2, kong: c[t] >= 3 && state.wall.length > 0, chows };
}

export function discard(state, p, tileId) {
  const pl = state.players[p];
  const k = pl.hand.findIndex((t) => t.id === tileId);
  if (state.phase !== "discard" || state.turn !== p || k < 0) throw new Error("Illegal discard");
  const [tile] = pl.hand.splice(k, 1);
  sortHand(pl.hand);
  pl.discards.push(tile);
  Object.assign(state, { phase: "claim", lastDiscard: { tile, from: p }, lastDraw: null });
  event(state, { type: "discard", player: p, tile: tile.id });
}

export function declareKong(state, p, face) {
  const pl = state.players[p], opts = selfOptions(state, p).kongs.find((k) => k.face === face);
  if (!opts) throw new Error("Illegal kong");
  if (opts.kind === "concealed") {
    const tiles = pl.hand.filter((t) => t.face === face);
    pl.hand = pl.hand.filter((t) => t.face !== face);
    pl.melds.push({ type: "kong", tiles, concealed: true });
  } else {
    const tile = pl.hand.find((t) => t.face === face);
    pl.hand.splice(pl.hand.indexOf(tile), 1);
    const meld = pl.melds.find((m) => m.type === "pung" && m.tiles[0].face === face);
    meld.type = "kong";
    meld.tiles.push(tile);
  }
  event(state, { type: "kong", player: p, face, concealed: opts.kind === "concealed" });
  if (!draw(state, p, true)) exhausted(state);
}

export function declareSelfWin(state, p) {
  if (!selfOptions(state, p).win) throw new Error("Not a winning hand");
  finishWin(state, p, null, { selfDrawn: true, replacement: state.replacement });
}

function finishWin(state, p, from, info) {
  const pl = state.players[p];
  const winTile = from === null ? null : state.lastDiscard.tile;
  if (winTile) state.players[from].discards.pop();
  const score = scoreHand(state, p, { ...info, winTile });
  if (winTile) pl.hand.push(winTile);
  sortHand(pl.hand);
  const base = basePoints(score.faan), payments = [0, 0, 0, 0];
  if (from === null) for (let q = 0; q < 4; q++) if (q !== p) payments[q] = -base;
  if (from !== null) payments[from] = -2 * base;
  payments[p] = -payments.reduce((a, b) => a + b, 0);
  state.players.forEach((pl, q) => (pl.score += payments[q]));
  state.players.forEach((pl) => (pl.revealed = true));
  state.result = { winner: p, from, selfDrawn: from === null, winTile: winTile?.id ?? state.lastDraw?.id, ...score, base, payments };
  state.phase = "handover";
  event(state, { type: "win", player: p, from });
}

// decisions: { [player]: { type: "win"|"kong"|"pung"|"chow"|"pass", faces? } } for players with options.
export function resolveClaims(state, decisions) {
  const { tile, from } = state.lastDiscard, order = [1, 2, 3].map((k) => (from + k) % 4);
  const pick = (type) => order.find((p) => decisions[p]?.type === type);
  let p = pick("win");
  if (p !== undefined) return finishWin(state, p, from, { selfDrawn: false });
  p = pick("kong") ?? pick("pung");
  const chowPlayer = p === undefined ? pick("chow") : undefined;
  if (p === undefined && chowPlayer === undefined) {
    const next = (from + 1) % 4;
    if (!draw(state, next)) exhausted(state);
    return;
  }
  const claimant = p ?? chowPlayer, pl = state.players[claimant], dec = decisions[claimant];
  state.players[from].discards.pop();
  let tiles;
  if (dec.type === "chow") {
    tiles = dec.faces.map((f) => pl.hand.find((t) => t.face === f));
    if (tiles.some((t) => !t) || tiles[0] === tiles[1]) throw new Error("Illegal chow");
  } else tiles = pl.hand.filter((t) => t.face === tile.face).slice(0, dec.type === "kong" ? 3 : 2);
  pl.hand = pl.hand.filter((t) => !tiles.includes(t));
  const meldTiles = [...tiles, tile].sort((a, b) => typeOf(a.face) - typeOf(b.face));
  pl.melds.push({ type: dec.type, tiles: meldTiles, concealed: false, from, claimed: tile.id });
  Object.assign(state, { turn: claimant, phase: "discard", lastDiscard: null, lastDraw: null, replacement: false });
  event(state, { type: dec.type, player: claimant, from, tile: tile.id });
  if (dec.type === "kong" && !draw(state, claimant, true)) exhausted(state);
}

// After a hand: rotate the dealer unless the dealer won or the wall ran out.
export function nextHand(state, random = Math.random) {
  const r = state.result;
  const keep = r.draw || r.winner === state.dealer;
  // The match ends when the deal would pass into a round beyond the last one.
  if (!keep && (state.dealer + 1) % 4 === state.firstDealer && state.prevailing + 1 >= state.rounds) {
    state.over = true;
    state.phase = "matchover";
    event(state, { type: "matchover" });
    return;
  }
  if (!keep) {
    state.dealer = (state.dealer + 1) % 4;
    if (state.dealer === state.firstDealer) state.prevailing++;
  }
  startHand(state, random);
}

// ---- Computer players ------------------------------------------------------------------

function unseen(state, p) {
  const seen = new Array(34).fill(0);
  const see = (t) => {
    const k = typeOf(t.face);
    if (k !== undefined) seen[k]++;
  };
  state.players.forEach((pl, q) => {
    pl.discards.forEach(see);
    pl.melds.forEach((m) => (q === p || !m.concealed ? m.tiles.forEach(see) : null));
  });
  state.players[p].hand.forEach(see);
  return seen.map((n) => Math.max(0, 4 - n));
}

// Keep honors that score when paired up; drop lonely terminals first.
function keepValue(state, p, t) {
  if (isDragon(t)) return 2;
  if (t === 27 + seatWind(state, p) || t === 27 + state.prevailing) return 1.5;
  if (isHonor(t)) return 0;
  return t % 9 === 0 || t % 9 === 8 ? 0.3 : 1;
}

export function bestDiscards(state, p) {
  const pl = state.players[p], c = counts(pl.hand), left = unseen(state, p), melds = pl.melds.length;
  const options = [];
  for (let t = 0; t < 34; t++) {
    if (!c[t]) continue;
    c[t]--;
    const s = shanten(c, melds);
    let wait = 0;
    for (let u = 0; u < 34; u++) {
      if (!left[u]) continue;
      c[u]++;
      if (shanten(c, melds) < s) wait += left[u];
      c[u]--;
    }
    c[t]++;
    options.push({ t, s, wait, value: keepValue(state, p, t) * (c[t] >= 2 ? 2 : 1) });
  }
  options.sort((a, b) => a.s - b.s || b.wait - a.wait || a.value - b.value);
  return options;
}

export function aiDiscard(state, p) {
  const [best] = bestDiscards(state, p);
  const hand = state.players[p].hand;
  // Prefer the freshly drawn copy so sorted hands look natural.
  return [...hand].reverse().find((t) => typeOf(t.face) === best.t).id;
}

export function aiSelf(state, p) {
  const opts = selfOptions(state, p);
  if (opts.win) return { type: "win" };
  const pl = state.players[p], c = counts(pl.hand), s0 = shanten(c, pl.melds.length);
  for (const k of opts.kongs) {
    const t = typeOf(k.face);
    if (k.kind === "added") return { type: "kong", face: k.face };
    c[t] -= 4;
    const s1 = shanten(c, pl.melds.length + 1);
    c[t] += 4;
    if (s1 <= s0 && state.wall.length > 4) return { type: "kong", face: k.face };
  }
  return null;
}

export function aiClaim(state, p, opts) {
  if (opts.win) return { type: "win" };
  const pl = state.players[p], t = typeOf(state.lastDiscard.tile.face), c = counts(pl.hand);
  const s0 = shanten(c, pl.melds.length);
  const after = (remove) => {
    remove.forEach((u) => c[u]--);
    let s = 9;
    for (let u = 0; u < 34; u++) {
      if (!c[u]) continue;
      c[u]--;
      s = Math.min(s, shanten(c, pl.melds.length + 1));
      c[u]++;
    }
    remove.forEach((u) => c[u]++);
    return s;
  };
  const valuable = isDragon(t) || t === 27 + seatWind(state, p) || t === 27 + state.prevailing;
  if (opts.kong) {
    c[t] -= 3;
    const s = shanten(c, pl.melds.length + 1);
    c[t] += 3;
    if (s <= s0) return { type: "kong" };
  }
  if (opts.pung) {
    const s = after([t, t]);
    if (s < s0 || (valuable && s <= s0)) return { type: "pung" };
  }
  let bestChow = null;
  for (const faces of opts.chows) {
    const s = after(faces.map(typeOf));
    if (s < s0 && (!bestChow || s < bestChow.s)) bestChow = { s, faces };
  }
  if (bestChow) return { type: "chow", faces: bestChow.faces };
  return { type: "pass" };
}

// Tiles still in the game, for checks: every one of the 144 is somewhere exactly once.
export function tileCount(state) {
  const ids = [...state.wall];
  for (const pl of state.players) ids.push(...pl.hand, ...pl.bonus, ...pl.discards, ...pl.melds.flatMap((m) => m.tiles));
  return ids.map((t) => t.id);
}
