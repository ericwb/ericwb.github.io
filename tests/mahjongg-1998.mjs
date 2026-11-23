import assert from "node:assert/strict";
import { Game, POSITIONS, DISTRIBUTIONS, TILE_VALUES, indexAt, tilesMatch, shuffledValues } from "../dist/mahjongg-1998/engine.mjs";
import { DRAW_ORDER, tileAt, tileRect } from "../dist/mahjongg-1998/render.mjs";

const sorted = (values) => [...values].sort((a, b) => a - b).join();

// The applet's turtle: 144 tiles on five levels, numbered x, then y, then z.
assert.equal(POSITIONS.length, 144);
assert.deepEqual([0, 1, 2, 3, 4].map((z) => POSITIONS.filter((p) => p.z === z).length), [87, 36, 16, 4, 1]);
assert.equal(indexAt(1, 3, 0), 0);
assert.equal(indexAt(15, 3, 0), 143);
assert.equal(indexAt(7, 3, 4), 61);
assert.equal(DRAW_ORDER.length, 144);
assert.equal(DRAW_ORDER.at(-1).index, indexAt(1, 3, 0));

// Seasons match seasons and flowers match flowers; everything else needs the same face.
assert(tilesMatch(3, 6) && tilesMatch(7, 10) && tilesMatch(20, 20));
assert(!tilesMatch(6, 7) && !tilesMatch(11, 12) && !tilesMatch(2, 3));
assert.equal(sorted(shuffledValues()), sorted(TILE_VALUES));

// Each fixed distribution is a full tile set, and its stored hints clear the board.
DISTRIBUTIONS.forEach(({ tiles, hints }, n) => {
  assert.equal(sorted(tiles), sorted(TILE_VALUES), `distribution ${n + 1} tile set`);
  assert.equal(new Set(hints).size, 144, `distribution ${n + 1} hint list`);
  const game = new Game({ distribution: n });
  for (let k = 0; k < 144; k += 2) {
    assert.equal(game.findHint().join(), [hints[k], hints[k + 1]].join(), `distribution ${n + 1} hint ${k / 2}`);
    assert.equal(game.click(hints[k]), "select");
    assert.equal(game.click(hints[k + 1]), k === 142 ? "win" : "match");
  }
  assert(game.won && !game.stuck);
});

// Free tiles: open left or right side, nothing on top, and the half-offset ends.
let g = new Game({ distribution: 0 });
const free = (x, y, z) => g.isFree(indexAt(x, y, z));
assert(free(7, 3, 4), "peak");
assert(!free(7, 3, 3), "covered by the peak");
assert(free(1, 3, 0) && free(15, 3, 0) && free(2, 0, 0) && free(13, 7, 0));
assert(!free(2, 3, 0), "left end blocks row 3");
assert(!free(2, 4, 0), "left end also blocks row 4");
assert(!free(13, 4, 0), "right end blocks row 4");
assert(!free(14, 3, 0), "between row-4 neighbor and the far end");
assert(free(6, 2, 2) && free(5, 1, 1) && free(4, 1, 0), "row ends");
assert(!free(7, 2, 2) && !free(6, 1, 1) && !free(5, 1, 0), "flanked or covered");
g.present[indexAt(1, 3, 0)] = false;
assert(free(2, 3, 0) && free(2, 4, 0));
g.present[indexAt(15, 3, 0)] = false;
assert(free(14, 3, 0));
g.present[indexAt(14, 3, 0)] = false;
assert(free(13, 4, 0) && free(13, 3, 0));
g.present[indexAt(7, 3, 4)] = false;
assert(free(7, 3, 3) && free(8, 4, 3));

// Clicks: blocked, select, deselect, mismatch moves the selection, match removes both.
g = new Game({ distribution: 0 });
const [a, b] = DISTRIBUTIONS[0].hints;
assert.equal(g.click(indexAt(7, 3, 3)), "blocked");
assert.equal(g.click(a), "select");
assert.equal(g.click(a), "deselect");
const other = POSITIONS.find((p) => g.isFree(p.index) && !tilesMatch(g.values[p.index], g.values[a])).index;
g.click(a);
assert.equal(g.click(other), "mismatch");
assert.equal(g.selected, other);
g.selected = -1;
g.click(a);
assert.equal(g.click(b), "match");
assert.equal(g.tilesLeft, 142);
assert.equal(g.click(a), "none");

// Undo restores pairs in reverse order.
const [c, d] = DISTRIBUTIONS[0].hints.slice(2, 4);
g.click(c);
g.click(d);
assert(g.undo() && g.present[c] && g.present[d] && !g.present[a]);
assert(g.undo() && g.tilesLeft === 144);
assert(!g.undo());

// After leaving the stored solution, hints fall back to any free matching pair.
g = new Game({ distribution: 0 });
const pairs = g.freePairs();
const offPath = pairs.find(([x, y]) => !DISTRIBUTIONS[0].hints.slice(0, 2).includes(x));
g.remove(...offPath);
const fallback = g.showHint();
assert(fallback && g.isFree(fallback[0]) && g.isFree(fallback[1]) && tilesMatch(g.values[fallback[0]], g.values[fallback[1]]));
assert.equal(g.hintsUsed, 1);

// A board with no free pair is stuck.
g = new Game({ distribution: 0 });
assert(!g.stuck);
const faces = [0, 1, 2, 3, 7, ...Array.from({ length: 31 }, (_, i) => i + 11)];
const freeNow = POSITIONS.filter((p) => g.isFree(p.index));
assert(freeNow.length <= faces.length);
freeNow.forEach((p, i) => (g.values[p.index] = faces[i]));
assert(g.stuck && g.findHint() === null && g.showHint() === null);

// Random deals use the full set.
g = new Game();
assert.equal(sorted(g.values), sorted(TILE_VALUES));
assert.equal(g.solution, null);

// Clicks land on the topmost tile drawn at that point.
g = new Game({ distribution: 0 });
const peak = tileRect(POSITIONS[indexAt(7, 3, 4)]);
assert.equal(tileAt(g, peak.x + 32, peak.y + 32), indexAt(7, 3, 4));
g.present[indexAt(7, 3, 4)] = false;
assert.equal(POSITIONS[tileAt(g, peak.x + 32, peak.y + 32)].z, 3);
const leftEnd = tileRect(POSITIONS[indexAt(1, 3, 0)]);
assert.equal(tileAt(g, leftEnd.x + 60, leftEnd.y + 10), indexAt(1, 3, 0));
assert.equal(tileAt(g, 1, 1), -1);

console.log("PASS: Mahjongg 1998 layout, matching rules, free-tile rules, all four distributions solved by their stored hints, clicks, undo, hint fallback, stuck detection and hit testing.");
