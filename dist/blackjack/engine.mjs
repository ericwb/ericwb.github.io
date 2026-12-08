// Blackjack rules, kept free of the page so they can be tested in Node.
//
// Six decks, dealer stands on all 17s, blackjack pays 3 to 2, insurance pays
// 2 to 1, double on any first two cards (also after a split), split up to four
// hands, split aces take one card each, late surrender. The dealer checks for
// blackjack under an ace or a ten before anyone plays.
//
// Cards are numbered 0..311 across the shoe; `n % 52` is the Solitaire card
// id, so the faces, suits and ranks come straight from the Solitaire deck.
import { rank, name as cardName } from "../solitaire/engine.mjs";

export const SHOE_DECKS = 6;
export const SHOE_SIZE = 52 * SHOE_DECKS;
// The cut card: the shoe is reshuffled before a round once fewer than this
// many cards are left (75% penetration).
export const CUT_CARD = 78;
export const MIN_BET = 5;
export const MAX_BET = 1000;
export const START_BANK = 1000;
export const MAX_HANDS = 4;
export const CHIPS = [5, 25, 100, 500];

export const faceId = (n) => n % 52;
export const points = (n) => Math.min(10, rank(n % 52));
export const label = (n) => cardName(n % 52);

export function score(cards) {
  let total = 0,
    aces = 0;
  for (const n of cards) {
    const p = points(n);
    total += p;
    if (p === 1) aces++;
  }
  const soft = aces > 0 && total + 10 <= 21;
  return { total: soft ? total + 10 : total, soft };
}
export const isNatural = (hand) =>
  !!hand && !hand.split && hand.cards.length === 2 && score(hand.cards).total === 21;
export const dealerNatural = (g) => g.dealer.length === 2 && score(g.dealer).total === 21;

function random(g) {
  let x = g.rng >>> 0 || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  g.rng = x >>> 0;
  return g.rng / 2 ** 32;
}

const freshHand = (bet, cards = []) => ({
  cards,
  bet,
  split: false,
  splitAces: false,
  doubled: false,
  surrendered: false,
  busted: false,
  done: false,
  outcome: null,
  payout: 0,
});

export function newTable({ seed = Math.floor(Math.random() * 2 ** 32), bank = START_BANK, bet = 25 } = {}) {
  const g = {
    rng: seed >>> 0 || 1,
    shoe: [],
    discards: 0,
    shuffles: 0,
    bank,
    bet: Math.min(bet, MAX_BET, Math.floor(bank / MIN_BET) * MIN_BET),
    phase: "betting",
    dealer: [],
    hole: true,
    hands: [],
    active: 0,
    insurance: null,
    round: 0,
    net: 0,
  };
  shuffleShoe(g);
  return g;
}

// A fresh shoe of every card not already on the table.
export function shuffleShoe(g) {
  const out = new Set([...g.dealer, ...g.hands.flatMap((h) => h.cards)]);
  const shoe = [];
  for (let n = 0; n < SHOE_SIZE; n++) if (!out.has(n)) shoe.push(n);
  for (let i = shoe.length - 1; i > 0; i--) {
    const j = Math.floor(random(g) * (i + 1));
    [shoe[i], shoe[j]] = [shoe[j], shoe[i]];
  }
  g.shoe = shoe;
  g.discards = 0;
  g.shuffles++;
}
export const needsShuffle = (g) => g.shoe.length < CUT_CARD;
function draw(g) {
  if (!g.shoe.length) shuffleShoe(g);
  return g.shoe.pop();
}

// Betting happens between rounds; the bet carries over to the next deal.
export const canBet = (g) => g.phase === "betting" || g.phase === "done";
export function addChip(g, value) {
  if (!canBet(g) || !CHIPS.includes(value)) return false;
  const next = g.bet + value;
  if (next > MAX_BET || next > g.bank) return false;
  g.bet = next;
  return true;
}
export function clearBet(g) {
  if (!canBet(g) || !g.bet) return false;
  g.bet = 0;
  return true;
}
// Sweep a finished round's cards into the discard tray.
export function collect(g) {
  if (g.phase !== "done") return false;
  g.discards += g.dealer.length + g.hands.reduce((n, h) => n + h.cards.length, 0);
  g.dealer = [];
  g.hands = [];
  g.phase = "betting";
  return true;
}
export const canDeal = (g) => canBet(g) && g.bet >= MIN_BET && g.bet <= g.bank && g.bet <= MAX_BET;
export const broke = (g) => canBet(g) && g.bank < MIN_BET;

// Clear the table into the discard tray, reshuffle at the cut card, take the
// bet and start dealing. Cards then come one at a time from step().
export function startRound(g) {
  if (!canDeal(g)) return null;
  g.discards += g.dealer.length + g.hands.reduce((n, h) => n + h.cards.length, 0);
  g.dealer = [];
  g.hands = [];
  const shuffled = needsShuffle(g);
  if (shuffled) shuffleShoe(g);
  g.hands = [freshHand(g.bet)];
  g.bank -= g.bet;
  g.active = 0;
  g.hole = true;
  g.insurance = null;
  g.net = 0;
  g.round++;
  g.phase = "dealing";
  return { shuffled };
}

// True when the game is waiting on the player; otherwise step() moves it on.
export function needsInput(g) {
  if (g.phase === "betting" || g.phase === "done" || g.phase === "insurance") return true;
  if (g.phase === "player") return g.hands[g.active].cards.length >= 2;
  return false;
}

// One automatic event: a card dealt, the hole card turned, or the settlement.
export function step(g) {
  if (g.phase === "dealing") {
    const dealt = g.hands[0].cards.length + g.dealer.length,
      toPlayer = dealt % 2 === 0,
      n = draw(g);
    (toPlayer ? g.hands[0].cards : g.dealer).push(n);
    if (dealt === 3) opening(g);
    return { type: "card", to: toPlayer ? "player" : "dealer", hand: 0, n, hidden: dealt === 3 };
  }
  if (g.phase === "player") {
    const hand = g.hands[g.active];
    if (hand.cards.length >= 2) return null;
    // A split hand takes its second card when its turn comes.
    const n = draw(g),
      at = g.active;
    hand.cards.push(n);
    check(g);
    return { type: "card", to: "player", hand: at, n };
  }
  if (g.phase === "dealer") {
    if (g.hole) {
      g.hole = false;
      return { type: "reveal", n: g.dealer[1] };
    }
    if (dealerDraws(g)) {
      const n = draw(g);
      g.dealer.push(n);
      return { type: "card", to: "dealer", n };
    }
    settle(g);
    return { type: "settle", net: g.net };
  }
  return null;
}
// Run every automatic step until the player is needed (tests, previews).
export function play(g) {
  const events = [];
  while (!needsInput(g)) events.push(step(g));
  return events;
}

function opening(g) {
  if (points(g.dealer[0]) === 1) g.phase = "insurance";
  else peek(g);
}
function peek(g) {
  const hand = g.hands[0];
  if (dealerNatural(g) || isNatural(hand)) {
    hand.done = true;
    g.phase = "dealer";
  } else g.phase = "player";
}

export const insuranceCost = (g) => g.hands[0]?.bet / 2;
export const canInsure = (g) => g.phase === "insurance" && g.bank >= insuranceCost(g);
export function insure(g, take) {
  if (g.phase !== "insurance" || (take && !canInsure(g))) return false;
  if (take) {
    g.insurance = insuranceCost(g);
    g.bank -= g.insurance;
  } else g.insurance = 0;
  peek(g);
  return true;
}

const current = (g) =>
  g.phase === "player" && g.hands[g.active]?.cards.length >= 2 && !g.hands[g.active].done
    ? g.hands[g.active]
    : null;
export const canHit = (g) => !!current(g);
export const canStand = canHit;
export function canDouble(g) {
  const hand = current(g);
  return !!hand && hand.cards.length === 2 && g.bank >= hand.bet;
}
export function canSplit(g) {
  const hand = current(g);
  return (
    !!hand &&
    hand.cards.length === 2 &&
    points(hand.cards[0]) === points(hand.cards[1]) &&
    g.hands.length < MAX_HANDS &&
    !hand.splitAces &&
    g.bank >= hand.bet
  );
}
export function canSurrender(g) {
  const hand = current(g);
  return !!hand && g.hands.length === 1 && hand.cards.length === 2;
}

export function hit(g) {
  const hand = current(g);
  if (!hand) return false;
  hand.cards.push(draw(g));
  check(g);
  return true;
}
export function stand(g) {
  const hand = current(g);
  if (!hand) return false;
  hand.done = true;
  advance(g);
  return true;
}
export function double(g) {
  if (!canDouble(g)) return false;
  const hand = current(g);
  g.bank -= hand.bet;
  hand.bet *= 2;
  hand.doubled = true;
  hand.cards.push(draw(g));
  if (score(hand.cards).total > 21) hand.busted = true;
  hand.done = true;
  advance(g);
  return true;
}
export function split(g) {
  if (!canSplit(g)) return false;
  const hand = current(g),
    [a, b] = hand.cards,
    aces = points(a) === 1;
  g.bank -= hand.bet;
  hand.cards = [a];
  hand.split = true;
  hand.splitAces = aces;
  const twin = freshHand(hand.bet, [b]);
  twin.split = true;
  twin.splitAces = aces;
  g.hands.splice(g.active + 1, 0, twin);
  return true;
}
export function surrender(g) {
  if (!canSurrender(g)) return false;
  const hand = current(g);
  hand.surrendered = true;
  hand.done = true;
  advance(g);
  return true;
}

function check(g) {
  const hand = g.hands[g.active],
    { total } = score(hand.cards);
  if (total > 21) hand.busted = true;
  if (total >= 21 || (hand.splitAces && hand.cards.length >= 2)) {
    hand.done = true;
    advance(g);
  }
}
function advance(g) {
  while (g.active < g.hands.length && g.hands[g.active].done) g.active++;
  if (g.active >= g.hands.length) {
    g.active = g.hands.length - 1;
    g.phase = "dealer";
  }
}
// Hands still waiting on the dealer's total.
const live = (hand) => !hand.busted && !hand.surrendered && !isNatural(hand);
function dealerDraws(g) {
  if (dealerNatural(g) || !g.hands.some(live)) return false;
  return score(g.dealer).total < 17;
}

function settle(g) {
  const dealer = score(g.dealer).total,
    natural = dealerNatural(g);
  let returned = g.insurance && natural ? g.insurance * 3 : 0,
    staked = g.insurance || 0;
  for (const hand of g.hands) {
    const { total } = score(hand.cards),
      blackjack = isNatural(hand);
    let outcome, pay;
    if (hand.surrendered) [outcome, pay] = ["surrender", hand.bet / 2];
    else if (hand.busted) [outcome, pay] = ["bust", 0];
    else if (blackjack && !natural) [outcome, pay] = ["blackjack", hand.bet * 2.5];
    else if (natural) [outcome, pay] = blackjack ? ["push", hand.bet] : ["lose", 0];
    else if (dealer > 21 || total > dealer) [outcome, pay] = ["win", hand.bet * 2];
    else if (total === dealer) [outcome, pay] = ["push", hand.bet];
    else [outcome, pay] = ["lose", 0];
    hand.outcome = outcome;
    hand.payout = pay;
    returned += pay;
    staked += hand.bet;
  }
  g.bank += returned;
  g.net = returned - staked;
  g.phase = "done";
  // Keep the same bet for the next hand when the bank still covers it.
  g.bet = Math.min(g.bet, Math.floor(g.bank / MIN_BET) * MIN_BET);
}

// Basic strategy for six decks, dealer stands on soft 17, double after split
// and late surrender. Returns the play and a one-line reason.
export function advise(g) {
  if (g.phase === "insurance")
    return {
      action: "decline",
      why: isNatural(g.hands[0])
        ? "Even money pays less over time than letting a blackjack ride. Decline."
        : "Insurance is a side bet that the hole card is a ten; it loses money over time. Decline.",
    };
  const hand = current(g);
  if (!hand) return null;
  const up = points(g.dealer[0]),
    upName = up === 1 ? "an ace" : up === 10 ? "a ten" : `a ${up}`,
    { total, soft } = score(hand.cards),
    pair = hand.cards.length === 2 && points(hand.cards[0]) === points(hand.cards[1]),
    two = hand.cards.length === 2,
    canD = canDouble(g),
    between = (lo, hi) => up >= lo && up <= hi;
  const say = (action, why) => ({ action, why });
  if (canSurrender(g) && !(pair && points(hand.cards[0]) === 8) && !soft) {
    if ((total === 16 && (up >= 9 || up === 1)) || (total === 15 && up === 10))
      return say("surrender", `Hard ${total} against ${upName} loses most of the time. Surrender and keep half your bet.`);
  }
  if (pair && canSplit(g)) {
    const p = points(hand.cards[0]);
    const splits = {
      1: () => true,
      8: () => true,
      9: () => between(2, 6) || up === 8 || up === 9,
      7: () => between(2, 7),
      6: () => between(2, 6),
      4: () => between(5, 6),
      3: () => between(2, 7),
      2: () => between(2, 7),
    };
    if (splits[p]?.())
      return say(
        "split",
        p === 1
          ? "Always split aces: each one starts a hand at 11."
          : p === 8
            ? "Always split eights: 16 is the worst total, and 8 is a fine start."
            : `Split ${p}s against ${upName}: two hands beat one weak total here.`,
      );
  }
  if (soft) {
    if (total >= 20) return say("stand", `Soft ${total} is a strong hand. Stand.`);
    if (total === 19)
      return canD && up === 6
        ? say("double", "Soft 19 against a 6: the dealer busts often enough to double.")
        : say("stand", "Soft 19 is a strong hand. Stand.");
    if (total === 18) {
      if (between(2, 6)) return canD ? say("double", `Soft 18 against ${upName}: double while the dealer is weak.`) : say("stand", "Soft 18 against a weak card: stand.");
      if (up === 7 || up === 8) return say("stand", `Soft 18 against ${upName} is ahead. Stand.`);
      return say("hit", `Soft 18 is behind against ${upName}, and a soft hand can't bust on one card. Hit.`);
    }
    const doubleFrom = { 17: 3, 16: 4, 15: 4, 14: 5, 13: 5 }[total] ?? 99;
    if (canD && between(doubleFrom, 6)) return say("double", `Soft ${total} against ${upName}: double while the dealer is weak.`);
    return say("hit", `Soft ${total} can't bust on one card. Hit.`);
  }
  if (total >= 17) return say("stand", `Hard ${total}: the risk of busting is too high. Stand.`);
  if (total >= 13)
    return between(2, 6)
      ? say("stand", `Hard ${total} against ${upName}: let the dealer risk busting. Stand.`)
      : say("hit", `Hard ${total} against ${upName} is likely beaten. Hit.`);
  if (total === 12)
    return between(4, 6)
      ? say("stand", `12 against ${upName}: the dealer busts often. Stand.`)
      : say("hit", `12 against ${upName}: only a ten busts you. Hit.`);
  if (total === 11)
    return canD && up !== 1 ? say("double", `11 against ${upName}: double for one card.`) : say("hit", `11 against ${upName}: hit.`);
  if (total === 10)
    return canD && between(2, 9) ? say("double", `10 against ${upName}: double for one card.`) : say("hit", `10 against ${upName}: hit.`);
  if (total === 9 && two)
    return canD && between(3, 6) ? say("double", `9 against ${upName}: double for one card.`) : say("hit", `9 against ${upName}: hit.`);
  return say("hit", `${total} can't bust. Hit.`);
}

// Every card is in exactly one place: the shoe, the table or the tray.
export function valid(g) {
  const table = [...g.dealer, ...g.hands.flatMap((h) => h.cards)];
  const all = [...g.shoe, ...table];
  return new Set(all).size === all.length && all.length + g.discards === SHOE_SIZE;
}
