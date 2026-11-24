// Mahjong solitaire rules. Positions use half-tile units: a tile covers
// [hx, hx + 2) x [hy, hy + 2) on its level z, so tiles can sit half a tile apart.

// 34 kinds appear four times; the four flowers and four seasons appear once each.
export const SUITS = ["c", "d", "b"]; // characters, dots, bamboo
export const KINDS = Object.freeze([
  ...SUITS.flatMap((s) => [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => s + n)),
  "wE", "wS", "wW", "wN", "dR", "dG", "dW",
]);
export const FLOWERS = Object.freeze(["f1", "f2", "f3", "f4"]);
export const SEASONS = Object.freeze(["s1", "s2", "s3", "s4"]);
export const FACES = Object.freeze([...KINDS, ...FLOWERS, ...SEASONS]);

// Any flower matches any flower, and any season matches any season.
export const matchGroup = (face) => (face[0] === "f" ? "F" : face[0] === "s" ? "S" : face);
export const facesMatch = (a, b) => matchGroup(a) === matchGroup(b);

// A quad is four tiles that pair up among themselves.
const QUADS = [...KINDS.map((k) => [k, k, k, k]), FLOWERS, SEASONS];

function turtle() {
  const cells = [];
  const add = (x, y, z, halfX = false, halfY = false) => cells.push([x * 2 + (halfX ? 1 : 0), y * 2 + (halfY ? 1 : 0), z]);
  for (let x = 2; x < 14; x++) for (const y of [0, 3, 4, 7]) add(x, y, 0);
  for (let x = 3; x < 13; x++) for (const y of [2, 5]) add(x, y, 0);
  for (let x = 4; x < 12; x++) for (const y of [1, 6]) add(x, y, 0);
  for (const x of [1, 14, 15]) add(x, 3, 0, false, true);
  for (let x = 5; x < 11; x++) for (let y = 1; y < 7; y++) add(x, y, 1);
  for (let x = 6; x < 10; x++) for (let y = 2; y < 6; y++) add(x, y, 2);
  for (const [x, y] of [[7, 3], [7, 4], [8, 3], [8, 4]]) add(x, y, 3);
  add(7, 3, 4, true, true);
  return cells;
}

function pyramid() {
  const cells = [];
  for (let z = 0; z < 4; z++) {
    const n = 8 - z * 2;
    for (let x = 0; x < n; x++) for (let y = 0; y < n; y++) cells.push([(x + z) * 2, (y + z) * 2, z]);
  }
  return cells;
}

function fortress() {
  const cells = [];
  for (let x = 0; x < 12; x++) for (let y = 0; y < 6; y++) cells.push([x * 2, y * 2, 0]);
  const towers = [[0, 0], [10, 0], [0, 4], [10, 4]];
  for (const z of [1, 2])
    for (const [tx, ty] of towers) for (const [dx, dy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) cells.push([(tx + dx) * 2, (ty + dy) * 2, z]);
  for (let x = 4; x < 8; x++) for (const y of [2, 3]) cells.push([x * 2, y * 2, 1]);
  for (const x of [5, 6]) for (const y of [2, 3]) cells.push([x * 2, y * 2, 2]);
  for (const [tx, ty] of towers) cells.push([tx * 2 + 1, ty * 2 + 1, 3]);
  return cells;
}

function makeLayout(id, name, cells) {
  const positions = cells.map(([hx, hy, z], index) => ({ index, hx, hy, z }));
  const near = (a, b) => Math.abs(a - b) < 2;
  for (const p of positions) {
    p.above = positions.filter((q) => q.z === p.z + 1 && near(q.hx, p.hx) && near(q.hy, p.hy)).map((q) => q.index);
    p.left = positions.filter((q) => q.z === p.z && q.hx === p.hx - 2 && near(q.hy, p.hy)).map((q) => q.index);
    p.right = positions.filter((q) => q.z === p.z && q.hx === p.hx + 2 && near(q.hy, p.hy)).map((q) => q.index);
  }
  return Object.freeze({ id, name, size: positions.length, positions });
}

export const LAYOUTS = Object.freeze({
  turtle: makeLayout("turtle", "Turtle", turtle()),
  pyramid: makeLayout("pyramid", "Pyramid", pyramid()),
  fortress: makeLayout("fortress", "Fortress", fortress()),
});

export function freeIn(layout, present, i) {
  if (!present[i]) return false;
  const p = layout.positions[i], on = (j) => present[j];
  if (p.above.some(on)) return false;
  return !(p.left.some(on) && p.right.some(on));
}

function shuffleInPlace(list, random) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

// Take the board apart by random free pairs. The reverse is a guaranteed solution.
function removalOrder(layout, present, random) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const left = [...present], order = [];
    let count = left.filter(Boolean).length;
    while (count) {
      const free = layout.positions.filter((p) => freeIn(layout, left, p.index)).map((p) => p.index);
      if (free.length < 2) break;
      shuffleInPlace(free, random);
      const [a, b] = free;
      left[a] = left[b] = false;
      order.push([a, b]);
      count -= 2;
    }
    if (!count) return order;
  }
  throw new Error("Could not find a solvable arrangement");
}

// Faces for a solvable deal: `pairs` is a list of two-face pairs placed along the removal order.
function assign(layout, present, pairs, random) {
  const order = removalOrder(layout, present, random);
  const values = new Array(layout.size).fill(null);
  shuffleInPlace(pairs, random);
  order.forEach(([a, b], k) => {
    const [x, y] = random() < 0.5 ? pairs[k] : [pairs[k][1], pairs[k][0]];
    values[a] = x;
    values[b] = y;
  });
  return { values, solution: order };
}

export function deal(layoutId, random = Math.random) {
  const layout = LAYOUTS[layoutId];
  const quads = shuffleInPlace(QUADS.map((q) => [...q]), random).slice(0, layout.size / 4);
  const pairs = quads.flatMap((q) => {
    shuffleInPlace(q, random);
    return [[q[0], q[1]], [q[2], q[3]]];
  });
  return assign(layout, new Array(layout.size).fill(true), pairs, random);
}

export class Game {
  constructor(layoutId = "turtle", { random = Math.random, saved = null } = {}) {
    this.random = random;
    if (saved) {
      saved = structuredClone(saved);
      this.layout = LAYOUTS[saved.layout];
      Object.assign(this, {
        values: saved.values, present: saved.present, history: saved.history,
        solution: saved.solution, initial: saved.initial, moves: saved.moves ?? 0, shuffles: saved.shuffles ?? 0,
      });
    } else this.newDeal(layoutId);
    this.selected = -1;
  }

  newDeal(layoutId = this.layout.id) {
    this.layout = LAYOUTS[layoutId];
    const { values, solution } = deal(layoutId, this.random);
    this.values = values;
    this.solution = solution;
    this.initial = { values: [...values], solution };
    this.restart();
  }

  // Same deal from the start.
  restart() {
    this.values = [...this.initial.values];
    this.solution = this.initial.solution;
    this.present = new Array(this.layout.size).fill(true);
    this.history = [];
    this.selected = -1;
    this.moves = 0;
    this.shuffles = 0;
  }

  serialize() {
    const { values, present, history, solution, initial, moves, shuffles } = this;
    return { layout: this.layout.id, values, present, history, solution, initial, moves, shuffles };
  }

  get positions() {
    return this.layout.positions;
  }
  get tilesLeft() {
    return this.present.reduce((n, p) => n + (p ? 1 : 0), 0);
  }
  get won() {
    return this.tilesLeft === 0;
  }
  isFree(i) {
    return freeIn(this.layout, this.present, i);
  }
  freeTiles() {
    return this.positions.filter((p) => this.isFree(p.index)).map((p) => p.index);
  }
  availablePairs() {
    const free = this.freeTiles(), pairs = [];
    for (let a = 0; a < free.length; a++)
      for (let b = a + 1; b < free.length; b++)
        if (facesMatch(this.values[free[a]], this.values[free[b]])) pairs.push([free[a], free[b]]);
    return pairs;
  }
  get stuck() {
    return !this.won && this.availablePairs().length === 0;
  }

  // What a click did: none, blocked, select, deselect, mismatch, match or win.
  click(i) {
    if (i < 0 || !this.present[i]) return { type: "none" };
    if (!this.isFree(i)) return { type: "blocked", tile: i };
    if (this.selected === -1) {
      this.selected = i;
      return { type: "select", tile: i };
    }
    if (this.selected === i) {
      this.selected = -1;
      return { type: "deselect", tile: i };
    }
    const other = this.selected;
    if (!facesMatch(this.values[other], this.values[i])) {
      this.selected = i;
      return { type: "mismatch", tile: i, other };
    }
    this.remove(other, i);
    return { type: this.won ? "win" : "match", pair: [other, i] };
  }

  remove(a, b) {
    this.present[a] = this.present[b] = false;
    this.history.push({ pair: [a, b] });
    this.selected = -1;
    this.moves++;
  }

  undo() {
    const last = this.history.pop();
    if (!last) return null;
    this.selected = -1;
    if (last.pair) for (const i of last.pair) this.present[i] = true;
    else {
      this.values = last.values;
      this.solution = last.solution;
      this.shuffles--;
    }
    return last;
  }

  // The stored solution while it still applies, then any available pair.
  hint() {
    for (const [a, b] of this.solution) {
      if (!this.present[a] && !this.present[b]) continue;
      if (this.present[a] && this.present[b] && this.isFree(a) && this.isFree(b) && facesMatch(this.values[a], this.values[b])) return [a, b];
      break;
    }
    return this.availablePairs()[0] ?? null;
  }

  // Rearrange the remaining tiles into a new solvable position.
  shuffle() {
    if (this.won) return false;
    const groups = new Map();
    this.positions.forEach((p) => {
      if (!this.present[p.index]) return;
      const g = matchGroup(this.values[p.index]);
      groups.set(g, [...(groups.get(g) ?? []), this.values[p.index]]);
    });
    const pairs = [];
    for (const faces of groups.values()) {
      shuffleInPlace(faces, this.random);
      for (let k = 0; k < faces.length; k += 2) pairs.push([faces[k], faces[k + 1]]);
    }
    const before = { values: [...this.values], solution: this.solution };
    const { values, solution } = assign(this.layout, this.present, pairs, this.random);
    this.values = this.values.map((v, i) => (this.present[i] ? values[i] : v));
    this.solution = solution;
    this.history.push({ shuffle: true, ...before });
    this.selected = -1;
    this.shuffles++;
    return true;
  }
}
