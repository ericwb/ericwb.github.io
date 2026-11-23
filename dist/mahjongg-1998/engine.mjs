// Mahjongg 1998 rules, ported from the 1998 Java applet by Eric Brown and Alla Model.
// The board keeps the applet's 16 x 9 x 5 grid, its tile numbering, and its
// four fixed "distributions" with their stored solution hints.

export const COLS = 16, ROWS = 9, LEVELS = 5, TILE_COUNT = 144;

// Every tile face appears four times except the seasons (3-6) and flowers (7-10).
export const TILE_VALUES = Object.freeze([0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 4, 5, 6, 7, 8, 9, 10,
  ...Array.from({ length: 31 }, (_, i) => [i + 11, i + 11, i + 11, i + 11]).flat()]);

// Distribution 2 had three transcription slips in 1998: its hints listed tile 40 twice
// instead of 39, and two of its solution pairs carried a 40 and a 29 where the set
// needs a 38 and a 28. Those pairs are relabelled, so the stored solution still works.
export const DISTRIBUTIONS = Object.freeze([
  { tiles: [12,23,11,36,13,22,2,30,35,11,12,20,41,37,29,30,40,39,39,11,34,27,36,29,28,29,25,20,22,30,24,25,38,2,11,26,27,28,36,19,28,35,5,19,32,21,27,32,16,21,33,0,10,15,1,18,35,12,13,31,39,41,0,14,33,41,15,17,37,15,16,31,4,3,17,2,23,34,14,14,37,40,9,15,34,40,7,22,38,13,26,25,12,13,19,6,24,33,19,20,38,14,16,36,1,23,39,16,30,26,21,24,22,20,25,26,21,18,18,8,24,17,31,27,32,33,31,34,29,17,18,28,0,32,35,37,23,40,1,0,38,41,1,2],
    hints: [61,141,38,103,81,85,106,60,88,100,80,68,56,41,84,77,65,12,44,47,64,97,122,59,29,108,23,25,40,37,21,46,35,90,31,114,96,120,105,76,112,87,116,49,27,99,43,94,55,118,67,74,102,70,83,53,63,79,4,58,0,10,2,9,143,6,142,138,132,139,16,137,18,17,140,32,135,13,3,22,134,8,20,127,125,50,133,124,126,71,15,7,128,14,131,24,123,36,115,109,26,91,30,111,1,136,28,5,45,110,113,11,39,98,117,130,121,129,48,107,66,69,78,101,93,89,57,92,34,19,52,82,86,119,42,95,73,72,33,75,54,104,51,62] },
  { tiles: [18,20,13,16,21,20,17,35,15,18,19,18,14,13,35,11,12,16,19,9,12,24,36,27,38,29,11,28,34,29,14,30,15,5,40,23,39,25,34,37,26,31,36,22,32,7,27,33,37,28,38,3,1,21,0,22,33,2,24,30,40,41,39,23,32,41,0,26,31,1,25,2,4,1,21,0,22,33,2,24,30,40,39,23,32,41,0,26,31,1,25,2,6,40,23,39,25,34,37,26,31,36,22,32,8,27,33,37,28,38,10,12,24,36,27,38,29,11,28,34,29,14,30,15,17,14,13,35,11,12,16,19,19,17,35,15,17,18,41,13,16,20,21,20],
    hints: [61,138,65,85,60,81,47,106,68,88,44,103,64,84,41,100,59,80,38,97,56,77,31,122,29,120,27,118,25,116,23,114,21,112,49,108,46,105,43,102,40,99,37,96,35,94,70,90,67,87,63,83,58,79,55,76,53,74,1,141,5,143,4,142,0,137,3,140,2,139,10,132,8,135,7,134,6,133,9,11,124,136,18,131,13,126,14,127,15,128,16,129,17,130,12,125,32,123,30,121,28,119,26,117,24,115,22,113,20,111,19,110,50,109,48,107,45,104,42,101,39,98,36,95,34,93,33,92,71,91,69,89,66,86,62,82,57,78,54,75,52,73,51,72] },
  { tiles: [1,34,15,11,9,14,11,30,12,17,16,38,13,14,24,20,13,20,11,23,19,17,28,20,30,3,33,41,31,13,36,19,17,27,33,29,30,17,13,34,25,7,35,26,25,36,20,28,40,2,24,21,21,11,29,28,16,35,34,19,12,1,22,23,40,14,33,32,29,31,27,26,37,37,18,32,29,26,39,35,27,5,33,36,41,2,35,41,0,22,19,39,39,32,6,38,26,34,39,27,0,32,21,24,23,22,30,36,2,41,25,31,4,37,12,37,0,38,25,31,40,40,8,23,18,16,18,21,22,15,16,1,15,24,12,38,0,18,14,1,28,15,10,2],
    hints: [100,116,0,61,85,143,25,112,60,114,81,94,29,38,41,122,65,138,4,142,10,56,3,6,1,97,2,141,125,130,9,21,74,137,31,59,17,23,103,133,44,118,77,96,80,99,47,140,35,68,7,106,64,120,27,84,88,136,131,139,49,108,18,53,8,134,12,16,5,13,129,132,11,135,37,32,124,126,20,90,15,46,102,127,105,128,19,123,14,50,40,110,43,71,33,70,22,55,24,36,54,76,28,111,75,93,26,34,39,58,57,79,30,45,113,115,95,117,78,98,48,121,87,109,51,52,91,92,72,73,69,119,63,104,42,86,83,107,67,101,62,89,66,82] },
  { tiles: [27,40,16,38,30,40,37,37,34,18,26,13,22,20,33,39,7,2,29,17,11,38,0,32,29,19,33,1,18,8,41,2,33,24,24,14,35,30,35,20,27,25,18,28,9,24,15,10,0,15,20,33,0,16,21,27,36,36,28,19,11,3,37,39,1,15,13,31,1,13,21,23,17,23,14,24,31,32,4,22,32,34,5,25,19,34,18,12,36,26,12,22,13,21,32,36,28,6,29,25,25,29,22,15,26,30,35,41,16,20,12,17,14,35,19,30,31,41,2,11,1,17,38,39,40,31,23,39,2,41,0,28,38,12,23,26,11,21,16,14,37,34,40,27],
    hints: [97,61,0,143,2,138,1,142,3,132,6,7,8,141,5,124,38,106,112,139,81,85,88,56,21,122,23,94,35,74,53,108,41,100,25,114,90,133,70,137,27,120,105,37,87,110,40,55,126,134,11,92,44,47,43,131,127,123,65,103,60,136,59,84,58,96,77,80,13,109,64,68,67,76,15,63,125,116,99,83,14,26,130,22,111,121,129,107,36,113,91,12,42,9,54,93,62,140,4,115,19,72,73,71,10,135,79,102,118,128,20,119,46,49,16,29,24,98,39,50,89,104,17,31,33,34,30,117,18,101,52,48,78,82,57,95,28,86,32,51,66,69,75,45] },
]);

// The turtle: 87 + 36 + 16 + 4 + 1 tiles. The three end tiles and the peak sit half a tile off the grid.
function buildLayout() {
  const slot = new Set(), key = (x, y, z) => `${x},${y},${z}`;
  slot.add(key(7, 3, 4));
  for (const [x, y] of [[7, 3], [7, 4], [8, 3], [8, 4]]) slot.add(key(x, y, 3));
  for (let x = 6; x < 10; x++) for (let y = 2; y < 6; y++) slot.add(key(x, y, 2));
  for (let x = 5; x < 11; x++) for (let y = 1; y < 7; y++) slot.add(key(x, y, 1));
  for (let x = 2; x < 14; x++) for (const y of [0, 3, 4, 7]) slot.add(key(x, y, 0));
  for (let x = 3; x < 13; x++) for (const y of [2, 5]) slot.add(key(x, y, 0));
  for (let x = 4; x < 12; x++) for (const y of [1, 6]) slot.add(key(x, y, 0));
  for (const x of [1, 14, 15]) slot.add(key(x, 3, 0));
  // Same numbering as the applet: x, then y, then z.
  const positions = [];
  for (let x = 0; x < COLS; x++) for (let y = 0; y < ROWS; y++) for (let z = 0; z < LEVELS; z++) {
    if (!slot.has(key(x, y, z))) continue;
    const halfY = (z === 0 && y === 3 && (x === 1 || x === 14 || x === 15)) || z === 4;
    positions.push(Object.freeze({ index: positions.length, x, y, z, halfX: z === 4, halfY }));
  }
  return positions;
}
export const POSITIONS = Object.freeze(buildLayout());
const INDEX = new Map(POSITIONS.map((p) => [`${p.x},${p.y},${p.z}`, p.index]));
export const indexAt = (x, y, z) => INDEX.get(`${x},${y},${z}`) ?? -1;

export const isSeason = (v) => v >= 3 && v <= 6;
export const isFlower = (v) => v >= 7 && v <= 10;
export const tilesMatch = (a, b) => a === b || (isSeason(a) && isSeason(b)) || (isFlower(a) && isFlower(b));

export function shuffledValues(random = Math.random) {
  const values = [...TILE_VALUES];
  for (let i = values.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [values[i], values[j]] = [values[j], values[i]];
  }
  return values;
}

export class Game {
  constructor({ distribution = null, random = Math.random } = {}) {
    this.deal(distribution, random);
  }

  deal(distribution = null, random = Math.random) {
    const dist = distribution === null ? null : DISTRIBUTIONS[distribution];
    this.distribution = distribution;
    this.values = dist ? [...dist.tiles] : shuffledValues(random);
    this.solution = dist ? dist.hints : null;
    this.present = new Array(TILE_COUNT).fill(true);
    this.selected = -1;
    this.hint = null;
    this.history = [];
    this.hintsUsed = 0;
  }

  get tilesLeft() {
    return this.present.reduce((n, p) => n + (p ? 1 : 0), 0);
  }
  get won() {
    return this.tilesLeft === 0;
  }
  has(x, y, z) {
    const i = indexAt(x, y, z);
    return i >= 0 && this.present[i];
  }

  // A tile is free when nothing rests on it and its left or right side is open.
  isFree(i) {
    if (!this.present[i]) return false;
    const { x, y, z } = POSITIONS[i];
    if (z === 4) return true;
    if (z === 3 && this.has(7, 3, 4)) return false;
    if (this.has(x, y, z + 1)) return false;
    let left = this.has(x - 1, y, z), right = this.has(x + 1, y, z);
    if (z === 0) {
      // The half-offset end tiles touch both middle rows.
      if (x === 2 && y === 4 && this.has(1, 3, 0)) left = true;
      if (x === 13 && y === 4 && this.has(14, 3, 0)) right = true;
      if (x === 14 && y === 3 && this.has(13, 4, 0)) left = true;
    }
    return !(left && right);
  }

  freePairs() {
    const free = POSITIONS.filter((p) => this.isFree(p.index)).map((p) => p.index), pairs = [];
    for (let a = 0; a < free.length; a++)
      for (let b = a + 1; b < free.length; b++)
        if (tilesMatch(this.values[free[a]], this.values[free[b]])) pairs.push([free[a], free[b]]);
    return pairs;
  }
  get stuck() {
    return !this.won && this.freePairs().length === 0;
  }

  // Returns what happened so the page can play the right sound.
  click(i) {
    if (i < 0 || !this.present[i]) return "none";
    if (!this.isFree(i)) return "blocked";
    this.hint = null;
    if (this.selected === -1) {
      this.selected = i;
      return "select";
    }
    if (this.selected === i) {
      this.selected = -1;
      return "deselect";
    }
    if (!tilesMatch(this.values[this.selected], this.values[i])) {
      this.selected = i;
      return "mismatch";
    }
    this.remove(this.selected, i);
    return this.won ? "win" : "match";
  }

  remove(a, b) {
    this.present[a] = this.present[b] = false;
    this.history.push([a, b]);
    this.selected = -1;
    this.hint = null;
  }

  undo() {
    const last = this.history.pop();
    if (!last) return false;
    for (const i of last) this.present[i] = true;
    this.selected = -1;
    this.hint = null;
    return true;
  }

  // Fixed distributions follow their stored solution while it still applies.
  findHint() {
    if (this.solution) {
      for (let k = 0; k < this.solution.length; k += 2) {
        const [a, b] = [this.solution[k], this.solution[k + 1]];
        if (!this.present[a] && !this.present[b]) continue;
        if (this.present[a] && this.present[b] && this.isFree(a) && this.isFree(b)
          && tilesMatch(this.values[a], this.values[b])) return [a, b];
        break;
      }
    }
    return this.freePairs()[0] ?? null;
  }

  showHint() {
    this.selected = -1;
    this.hint = this.findHint();
    if (this.hint) this.hintsUsed++;
    return this.hint;
  }
}
