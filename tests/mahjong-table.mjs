import assert from "node:assert/strict";
import * as T from "../dist/mahjong/table-engine.mjs";

function seeded(seed) {
  return () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}
let nextId = 1000;
const tiles = (spec) => spec.split(" ").filter(Boolean).map((face) => ({ id: nextId++, face }));
const counts = (list) => {
  const c = new Array(34).fill(0);
  for (const t of list) c[T.typeOf(t.face)]++;
  return c;
};

// The tile set: 136 playing tiles plus four flowers and four seasons.
const all = T.allTiles();
assert.equal(all.length, 144);
assert.equal(new Set(all.map((t) => t.id)).size, 144);
assert.equal(all.filter((t) => T.isBonus(t.face)).length, 8);
assert(!T.isBonus("dR") && !T.isBonus("d5") && T.isBonus("s3") && T.isBonus("f1"));

// Winning shapes.
assert(T.isWinningHand(tiles("c1 c2 c3 d4 d5 d6 b7 b8 b9 wE wE wE dR dR"), []));
assert(!T.isWinningHand(tiles("c1 c2 c3 d4 d5 d6 b7 b8 b9 wE wE wS dR dR"), []));
assert(T.isWinningHand(tiles("c1 c1 c1 c2 c3 c4 c5 c6 c7 c8 c9 c9 c9"), [], { face: "c5" }), "nine gates shape");
assert(T.isWinningHand(tiles("c1 c9 d1 d9 b1 b9 wE wS wW wN dR dG dW dW"), []), "thirteen orphans");
assert(!T.isWinningHand(tiles("c1 c9 d1 d9 b1 b9 wE wS wW wN dR dG dW c5"), []));
const meld = { type: "pung", tiles: tiles("b2 b2 b2"), concealed: false };
assert(T.isWinningHand(tiles("c1 c2 c3 d4 d5 d6 b7 b8 b9 dR dR"), [meld]), "with a claimed pung");
assert.equal(T.shanten(counts(tiles("c1 c2 c3 d4 d5 d6 b7 b8 b9 wE wE wE dR dR")), 0), -1);
assert.equal(T.shanten(counts(tiles("c1 c2 c3 d4 d5 d6 b7 b8 b9 wE wE wE dR")), 0), 0);
assert.equal(T.shanten(counts(tiles("c1 c9 d1 d9 b1 b9 wE wS wW wN dR dG dW")), 0), 0, "thirteen orphans wait");

// Scoring, on hands placed by hand.
function table(hand, { melds = [], bonus = "", dealer = 0, prevailing = 0 } = {}) {
  const s = T.newMatch({ random: seeded(1) });
  s.dealer = dealer;
  s.prevailing = prevailing;
  Object.assign(s.players[0], { hand: tiles(hand), melds, bonus: tiles(bonus), discards: [] });
  return s;
}
const names = (r) => r.items.map((i) => i.name).sort();
let s = table("c1 c2 c3 c4 c5 c6 c7 c8 c9 c2 c3 c4 c9 c9");
let r = T.scoreHand(s, 0, { selfDrawn: true });
assert.deepEqual(names(r), ["All chows", "Concealed hand", "No bonus tiles", "Pure one suit", "Self-drawn"].sort());
assert.equal(r.faan, 11);
s = table("dR dR dR dG dG dG dW dW c1 c1 c1 d2 d2", { bonus: "f1" });
r = T.scoreHand(s, 0, { selfDrawn: false, winTile: { id: 1, face: "d2" } });
assert(names(r).includes("Small three dragons") && names(r).includes("All pungs") && names(r).includes("Own flower"));
assert(!names(r).includes("Dragon pung"), "small three dragons replaces the single dragon pungs");
// With player 3 dealing, player 0 sits South: a South pung is the seat wind, East the round wind.
s = table("wE wE wE wS wS wS c5 c6 c7 b2 b2 b8 b8", { dealer: 3 });
assert.equal(T.seatWind(s, 0), 1);
r = T.scoreHand(s, 0, { selfDrawn: false, winTile: { id: 2, face: "b8" } });
assert(names(r).includes("Seat wind pung") && names(r).includes("Prevailing wind pung"));
s = table("wE wE wE wW wW wW c5 c6 c7 b2 b2 b8 b8", { dealer: 3 });
r = T.scoreHand(s, 0, { selfDrawn: false, winTile: { id: 3, face: "b8" } });
assert(!names(r).includes("Seat wind pung"), "West is not player 0's seat");
assert.equal(T.basePoints(0), 1);
assert.equal(T.basePoints(3), 8);
assert.equal(T.basePoints(13), 256);

// Claims: Mahjong beats Pung beats Chow, and only the next player may Chow.
s = T.newMatch({ random: seeded(4) });
Object.assign(s, { turn: 0, phase: "discard" });
s.players[0].hand = tiles("c5 b1 b1 b1 b2 b3 b4 b5 b6 b7 b8 b9 d1 d1");
s.players[1].hand = tiles("c3 c4 d2 d3 d4 d5 d6 d7 d8 b9 b9 wN wN");
s.players[2].hand = tiles("c5 c5 d1 d2 d3 d4 d6 d7 d8 b9 b9 wW wW");
s.players[3].hand = tiles("c1 c9 d1 d9 b1 b9 wE wS wW wN dR dG dW");
let discardTile = s.players[0].hand[0];
T.discard(s, 0, discardTile.id);
assert.deepEqual(T.claimOptions(s, 1).chows, [["c3", "c4"]]);
assert.equal(T.claimOptions(s, 2).pung, true);
assert.deepEqual(T.claimOptions(s, 2).chows, [], "only the next player may chow");
assert.equal(T.claimOptions(s, 3).win, false);
T.resolveClaims(s, { 1: { type: "chow", faces: ["c3", "c4"] }, 2: { type: "pung" } });
assert.equal(s.turn, 2, "pung beats chow");
assert.equal(s.players[2].melds[0].type, "pung");
assert.equal(s.players[0].discards.length, 0, "the claimed tile leaves the pond");
assert.equal(s.phase, "discard");

s = T.newMatch({ random: seeded(5) });
Object.assign(s, { turn: 0, phase: "discard" });
s.players[0].hand = tiles("dR b1 b1 b1 b2 b3 b4 b5 b6 b7 b8 b9 d1 d1");
s.players[1].hand = tiles("dR dR d2 d3 d4 d5 d6 d7 d8 b9 b9 wN wN");
s.players[3].hand = tiles("c1 c9 d1 d9 b1 b9 wE wS wW wN dR dG dW");
T.discard(s, 0, s.players[0].hand[0].id);
assert.equal(T.claimOptions(s, 3).win, true);
const before = s.players.map((p) => p.score);
T.resolveClaims(s, { 1: { type: "pung" }, 3: { type: "win" } });
assert.equal(s.result.winner, 3, "a win beats a pung");
assert.equal(s.result.faan, 13);
assert.deepEqual(s.result.payments, [-512, 0, 0, 512], "the discarder pays double");
assert.equal(s.players[3].score - before[3], 512);
assert.equal(s.phase, "handover");

// Self-drawn wins collect from everyone; the dealer keeps the deal after winning.
s = T.newMatch({ random: seeded(6) });
s.players[0].hand = tiles("c1 c2 c3 d4 d5 d6 b7 b8 b9 wN wN wN c9 c9");
s.players[0].bonus = tiles("s2");
Object.assign(s, { turn: 0, phase: "discard" });
assert(T.selfOptions(s, 0).win);
T.declareSelfWin(s, 0);
assert(s.result.selfDrawn);
assert.equal(s.result.payments.reduce((a, b) => a + b, 0), 0);
assert(s.result.payments.slice(1).every((p) => p === -s.result.base));
T.nextHand(s, seeded(7));
assert.equal(s.dealer, 0);
assert.equal(s.handNumber, 2);

// Concealed kongs draw a replacement from the back of the wall.
s = T.newMatch({ random: seeded(8) });
s.players[0].hand = tiles("b5 b5 b5 b5 c1 c2 c3 d4 d5 d6 wE wE dG dG");
Object.assign(s, { turn: 0, phase: "discard" });
const wallBefore = s.wall.length, lastWallTile = s.wall.at(-1);
assert.deepEqual(T.selfOptions(s, 0).kongs, [{ kind: "concealed", face: "b5" }]);
T.declareKong(s, 0, "b5");
assert.equal(s.players[0].melds[0].type, "kong");
assert(s.players[0].melds[0].concealed);
assert.equal(s.wall.length < wallBefore, true);
assert(T.isBonus(lastWallTile.face) || s.players[0].hand.some((t) => t.id === lastWallTile.id));

// Dealer rotation and match length: an East round ends after the deal has gone round once.
s = T.newMatch({ random: seeded(9), rounds: 1 });
for (const winner of [1, 2, 3]) {
  s.result = { winner };
  T.nextHand(s, seeded(10 + winner));
}
assert.equal(s.dealer, 3);
assert.equal(s.over, false);
s.result = { draw: true };
T.nextHand(s, seeded(20));
assert.equal(s.dealer, 3, "a drawn hand keeps the dealer");
s.result = { winner: 1 };
T.nextHand(s, seeded(21));
assert(s.over && s.phase === "matchover");
assert.equal(s.prevailing, 0, "the round shown stays East");

// Whole matches between four computer players.
function play(seed, rounds) {
  const random = seeded(seed), s = T.newMatch({ random, rounds });
  let steps = 0, hands = 0;
  while (!s.over) {
    assert(++steps < 20000, "match finishes");
    const ids = T.tileCount(s);
    assert.equal(ids.length, 144);
    assert.equal(new Set(ids).size, 144);
    if (s.phase === "discard") {
      const p = s.turn, move = T.aiSelf(s, p);
      if (move?.type === "win") T.declareSelfWin(s, p);
      else if (move?.type === "kong") T.declareKong(s, p, move.face);
      else T.discard(s, p, T.aiDiscard(s, p));
    } else if (s.phase === "claim") {
      const decisions = {};
      for (let p = 0; p < 4; p++) {
        const o = T.claimOptions(s, p);
        if (o.win || o.pung || o.kong || o.chows.length) decisions[p] = T.aiClaim(s, p, o);
      }
      T.resolveClaims(s, decisions);
    } else if (s.phase === "handover") {
      hands++;
      if (!s.result.draw) {
        const w = s.players[s.result.winner];
        assert(T.isWinningHand(w.hand, w.melds), "the winner holds a complete hand");
        assert.equal(s.result.payments.reduce((a, b) => a + b, 0), 0);
      }
      // A saved game is plain JSON and plays on unchanged.
      const copy = JSON.parse(JSON.stringify(s));
      assert.deepEqual(copy.players.map((p) => p.hand.length), s.players.map((p) => p.hand.length));
      T.nextHand(s, random);
    }
  }
  assert.equal(s.players.reduce((a, p) => a + p.score, 0), 0, "scores are zero-sum");
  return hands;
}
let hands = 0;
for (let seed = 1; seed <= 12; seed++) hands += play(seed, 1);
hands += play(99, 4);
assert(hands >= 50);

console.log(`PASS: four-player tile set, winning shapes, shanten, faan scoring, claim priority, self-drawn and discard payments, kongs, dealer rotation, match length and ${hands} computer-played hands.`);
