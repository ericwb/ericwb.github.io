// node tests/blackjack.mjs — rules, payouts, shoe and basic-strategy checks.
import assert from "node:assert/strict";
import * as bj from "../dist/blackjack/engine.mjs";

const { score, newTable, startRound, step, play, needsInput, valid } = bj;
// Card numbers: n % 52 is the Solitaire id (rank = id % 13 + 1, suit = id / 13).
const A = 0, TWO = 1, THREE = 2, FOUR = 3, FIVE = 4, SIX = 5, SEVEN = 6, EIGHT = 7, NINE = 8, TEN = 9, J = 10, Q = 11, K = 12;
const card = (rank, copy = 0) => rank + 13 * (copy % 4) + 52 * Math.floor(copy / 4);

assert.deepEqual(score([card(A), card(K)]), { total: 21, soft: true });
assert.deepEqual(score([card(A), card(A), card(NINE)]), { total: 21, soft: true });
assert.deepEqual(score([card(A), card(SIX), card(TEN)]), { total: 17, soft: false });
assert.deepEqual(score([card(TEN), card(J), card(TWO)]), { total: 22, soft: false });
assert.equal(bj.points(card(Q, 7)), 10);
assert.equal(bj.label(card(A, 5)), "A♥");

// A table whose next cards come off the shoe in the given order:
// player, dealer up, player, dealer hole, then hits.
function rigged(order, { bank = 1000, bet = 100 } = {}) {
  const g = newTable({ seed: 7, bank, bet });
  const used = new Set(order);
  g.shoe = g.shoe.filter((n) => !used.has(n)).slice(0, 200).concat([...order].reverse());
  g.discards = bj.SHOE_SIZE - g.shoe.length;
  assert(startRound(g));
  play(g);
  return g;
}

// Natural pays 3 to 2 and needs no decisions.
let g = rigged([card(A), card(NINE), card(K), card(SEVEN)]);
assert.equal(g.phase, "done");
assert.equal(g.hands[0].outcome, "blackjack");
assert.equal(g.bank, 1150);
assert.equal(g.net, 150);
assert.equal(g.hole, false, "the hole card is shown at the end");

// Dealer blackjack under a ten: checked before play, the player loses one bet.
g = rigged([card(TEN), card(K, 1), card(NINE), card(A, 1)]);
assert.equal(g.phase, "done");
assert.equal(g.hands[0].outcome, "lose");
assert.equal(g.bank, 900);

// Both blackjack push.
g = rigged([card(A), card(TEN), card(K), card(A, 1)]);
assert.equal(g.phase, "done", "no insurance under a ten");
assert.equal(g.hands[0].outcome, "push");
g = rigged([card(A), card(K, 1), card(K), card(A, 1)]);
assert.equal(g.hands[0].outcome, "push");
assert.equal(g.bank, 1000);

// Insurance under an ace pays 2 to 1 when the dealer has it.
g = rigged([card(TEN), card(A, 1), card(NINE), card(K, 1)]);
assert.equal(g.phase, "insurance");
assert(bj.canInsure(g));
assert.equal(bj.advise(g).action, "decline");
assert(bj.insure(g, true));
play(g);
assert.equal(g.hands[0].outcome, "lose");
assert.equal(g.bank, 1000, "insurance of 50 pays 100 and covers the lost 100");
// ...and is lost when the dealer doesn't.
g = rigged([card(TEN), card(A, 1), card(NINE), card(FIVE, 1), card(K, 2), card(TWO)]);
assert(bj.insure(g, true));
play(g);
assert.equal(g.phase, "player");
assert(bj.stand(g));
play(g);
assert.equal(g.dealer.length, 4, "soft 16 hits, hard 16 hits, then 18 stands");
assert.equal(score(g.dealer).total, 18);
assert.equal(g.hands[0].outcome, "win");
assert.equal(g.bank, 1000 - 100 - 50 + 200);
// Dealer stands on soft 17.
g = rigged([card(TEN), card(A, 1), card(EIGHT), card(SIX, 1)]);
assert(bj.insure(g, false));
play(g);
assert(bj.stand(g));
play(g);
assert.equal(g.dealer.length, 2, "dealer stands on soft 17");
assert.equal(g.hands[0].outcome, "win", "18 beats soft 17");
assert.equal(g.bank, 1100);

// Hit to bust ends the hand; the dealer still turns the hole card.
g = rigged([card(TEN), card(SIX), card(SIX), card(TEN, 1), card(K, 2)]);
assert.equal(g.phase, "player");
assert(bj.hit(g));
assert.equal(g.hands[0].busted, true);
const events = play(g);
assert.deepEqual(events.map((e) => e.type), ["reveal", "settle"], "no dealer draws against a bust");
assert.equal(g.bank, 900);

// Double takes one card, doubles the bet and ends the hand.
g = rigged([card(SIX), card(SIX, 1), card(FIVE), card(TEN), card(TEN, 1), card(NINE)]);
assert.equal(bj.advise(g).action, "double");
assert(bj.double(g));
assert.equal(g.hands[0].bet, 200);
assert.equal(g.hands[0].cards.length, 3);
play(g);
assert.equal(score(g.dealer).total, 25);
assert.equal(g.hands[0].outcome, "win");
assert.equal(g.bank, 1200);

// Splitting: each hand gets its second card in turn and is played alone.
g = rigged([card(EIGHT), card(SIX), card(EIGHT, 1), card(TEN), card(THREE), card(TEN, 2), card(TWO), card(NINE)]);
assert.equal(bj.advise(g).action, "split");
assert(bj.split(g));
assert.equal(g.hands.length, 2);
assert.equal(g.bank, 800);
assert.equal(needsInput(g), false);
step(g); // 8 + 3
assert.deepEqual(g.hands[0].cards.map(bj.points), [8, 3]);
assert.equal(bj.advise(g).action, "double", "double after split");
assert(bj.double(g));
assert.equal(g.active, 1);
step(g); // second hand: 8 + 2
assert(bj.stand(g));
play(g);
assert.deepEqual(g.hands.map((h) => h.outcome), ["win", "win"], "dealer 16 + 9 busts");
assert.equal(g.bank, 800 - 100 + 400 + 200);

// Split aces take one card each and stop; 21 there is not a blackjack.
g = rigged([card(A), card(SIX), card(A, 1), card(TEN), card(K), card(NINE), card(TEN, 3)]);
assert(bj.split(g));
play(g);
assert.equal(g.phase, "done");
assert.deepEqual(g.hands.map((h) => h.outcome), ["win", "win"]);
assert.equal(g.hands[0].payout, 200, "split-ace 21 pays even money");

// Up to four hands.
g = rigged([card(EIGHT), card(SIX), card(EIGHT, 1), card(TEN), card(EIGHT, 2), card(EIGHT, 3), card(EIGHT, 4), card(TEN, 1)]);
assert(bj.split(g));
step(g);
assert(bj.split(g));
step(g);
assert(bj.split(g));
step(g);
assert.equal(g.hands.length, 4);
assert.equal(bj.canSplit(g), false);

// Late surrender returns half.
g = rigged([card(TEN), card(TEN, 1), card(SIX), card(SEVEN)]);
assert.equal(bj.advise(g).action, "surrender");
assert(bj.surrender(g));
play(g);
assert.equal(g.hands[0].outcome, "surrender");
assert.equal(g.bank, 950);

// Betting limits.
g = newTable({ seed: 1, bank: 60, bet: 25 });
assert.equal(g.bet, 25);
assert(bj.addChip(g, 25));
assert.equal(bj.addChip(g, 25), false, "can't bet more than the bank");
assert(bj.addChip(g, 5));
assert(bj.clearBet(g));
assert.equal(bj.canDeal(g), false);
assert.equal(bj.addChip(g, 7), false);

// Basic strategy spot checks.
const spot = (cards, up) => {
  const t = newTable({ seed: 3, bank: 1000, bet: 10 });
  t.phase = "player";
  t.hands = [{ cards, bet: 10, split: false, splitAces: false, done: false }];
  t.dealer = [up, card(NINE, 9)];
  return bj.advise(t).action;
};
assert.equal(spot([card(TEN), card(SIX)], card(TEN, 2)), "surrender");
assert.equal(spot([card(TEN), card(TWO)], card(THREE, 2)), "hit");
assert.equal(spot([card(TEN), card(TWO)], card(FOUR, 2)), "stand");
assert.equal(spot([card(A), card(SEVEN)], card(NINE, 2)), "hit");
assert.equal(spot([card(A), card(SEVEN)], card(SEVEN, 2)), "stand");
assert.equal(spot([card(A), card(SEVEN)], card(FIVE, 2)), "double");
assert.equal(spot([card(SIX), card(FIVE)], card(A, 2)), "hit");
assert.equal(spot([card(NINE), card(NINE, 1)], card(SEVEN, 2)), "stand");
assert.equal(spot([card(TEN), card(K)], card(SIX, 2)), "stand");
assert.equal(spot([card(FIVE), card(FIVE, 1)], card(SIX, 2)), "double");

// A long session played by basic strategy: every card stays accounted for,
// money is conserved, the shoe is reshuffled at the cut card, and the
// house edge looks like blackjack (a small loss per hand, not a fortune).
g = newTable({ seed: 2026, bank: 1e9, bet: 10 });
let shuffles = 0, wagered = 0, naturals = 0, splits = 0, rounds = 0;
for (; rounds < 40000; rounds++) {
  g.bet = 10;
  const before = g.bank;
  const r = startRound(g);
  assert(r);
  if (r.shuffled) shuffles++;
  while (g.phase !== "done") {
    if (!needsInput(g)) { step(g); continue; }
    const advice = bj.advise(g);
    if (g.phase === "insurance") bj.insure(g, false);
    else if (advice.action === "split") { splits++; bj.split(g); }
    else if (!bj[advice.action](g)) throw new Error(`advice ${advice.action} not allowed`);
    assert(valid(g), "card accounting");
  }
  if (g.hands[0].outcome === "blackjack") naturals++;
  const staked = g.hands.reduce((s, h) => s + h.bet, 0) + (g.insurance || 0);
  wagered += staked;
  assert.equal(g.bank - before, g.net);
  assert.equal(g.net, g.hands.reduce((s, h) => s + h.payout, 0) - staked);
}
const edge = -(g.bank - 1e9) / wagered;
assert(shuffles >= 40000 / 60 && shuffles < 40000 / 40, `reshuffles: ${shuffles}`);
assert(naturals / rounds > 0.04 && naturals / rounds < 0.055, `naturals ${naturals / rounds}`);
assert(splits > 0);
assert(edge > -0.03 && edge < 0.03, `house edge ${edge}`);
console.log(`blackjack ok: ${rounds} hands, edge ${(edge * 100).toFixed(2)}%, ${shuffles} shoes`);
