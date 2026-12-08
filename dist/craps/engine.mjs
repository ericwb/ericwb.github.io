// Craps rules, kept free of the page so they can be tested in Node.
//
// One shooter (you) and a standard Las Vegas layout: Pass and Don't Pass,
// Come and Don't Come, 3-4-5x odds (lay up to 6x), place bets, the Field
// (2 pays double, 12 pays triple), hardways, and one-roll propositions.
// Place bets, hardways and odds on come bets are off on the come-out roll.
//
// Money: everything on the layout is in whole dollars; winnings go straight
// to the bank and are paid to the cent. A winning bet stays up for the next
// roll, as at a real table, except odds and come points, which come back to
// the bank with their winnings once their number is decided.

export const START_BANK = 1000;
export const MIN_LINE = 5; // pass, don't pass, come, don't come, place, field
export const MIN_PROP = 1; // hardways and one-roll bets
export const MAX_BET = 1000; // per spot, odds aside
export const CHIPS = [1, 5, 25, 100, 500];
export const POINTS = [4, 5, 6, 8, 9, 10];
export const ODDS_TIMES = { 4: 3, 5: 4, 6: 5, 8: 5, 9: 4, 10: 3 };
export const LAY_TIMES = 6;

const cents = (x) => Math.round(x * 100) / 100;
// [numerator, denominator] for each payout.
const TRUE_ODDS = { 4: [2, 1], 5: [3, 2], 6: [6, 5], 8: [6, 5], 9: [3, 2], 10: [2, 1] };
const PLACE_PAYS = { 4: [9, 5], 5: [7, 5], 6: [7, 6], 8: [7, 6], 9: [7, 5], 10: [9, 5] };
const HARD_PAYS = { 4: [7, 1], 6: [9, 1], 8: [9, 1], 10: [7, 1] };
const PROPS = {
  any7: { pays: [4, 1], wins: (s) => s === 7 },
  anyCraps: { pays: [7, 1], wins: (s) => s === 2 || s === 3 || s === 12 },
  two: { pays: [30, 1], wins: (s) => s === 2 },
  three: { pays: [15, 1], wins: (s) => s === 3 },
  eleven: { pays: [15, 1], wins: (s) => s === 11 },
  twelve: { pays: [30, 1], wins: (s) => s === 12 },
};
const ratio = (p) => (p[0] === p[1] ? "even money" : `${p[0]} to ${p[1]}`);
const word = (n) => ({ 4: "four", 5: "five", 6: "six", 8: "eight", 9: "nine", 10: "ten" })[n];

// Every spot on the layout: a name, what it pays, and its house edge (%).
export const BETS = {
  pass: { name: "Pass Line", pays: "even money", edge: 1.41, min: MIN_LINE },
  dontPass: { name: "Don't Pass", pays: "even money", edge: 1.36, min: MIN_LINE },
  passOdds: { name: "Pass odds", pays: "true odds", edge: 0, min: 1 },
  dontPassOdds: { name: "Lay odds", pays: "true odds", edge: 0, min: 1 },
  come: { name: "Come", pays: "even money", edge: 1.41, min: MIN_LINE },
  dontCome: { name: "Don't Come", pays: "even money", edge: 1.36, min: MIN_LINE },
  field: { name: "Field", pays: "even money; 2 pays double, 12 triple", edge: 2.78, min: MIN_LINE },
};
for (const n of POINTS) {
  BETS[`come${n}`] = { name: `Come ${n}`, pays: "even money", edge: 1.41, min: MIN_LINE, point: n };
  BETS[`come${n}Odds`] = { name: `Odds on come ${n}`, pays: ratio(TRUE_ODDS[n]), edge: 0, min: 1, point: n };
  BETS[`dontCome${n}`] = { name: `Don't come ${n}`, pays: "even money", edge: 1.36, min: MIN_LINE, point: n };
  BETS[`dontCome${n}Odds`] = {
    name: `Lay odds on don't come ${n}`,
    pays: ratio([TRUE_ODDS[n][1], TRUE_ODDS[n][0]]),
    edge: 0,
    min: 1,
    point: n,
  };
  BETS[`place${n}`] = {
    name: `Place ${n}`,
    pays: ratio(PLACE_PAYS[n]),
    edge: { 4: 6.67, 5: 4, 6: 1.52, 8: 1.52, 9: 4, 10: 6.67 }[n],
    min: MIN_LINE,
    point: n,
  };
}
for (const n of [4, 6, 8, 10])
  BETS[`hard${n}`] = { name: `Hard ${n}`, pays: ratio(HARD_PAYS[n]), edge: n === 4 || n === 10 ? 11.11 : 9.09, min: MIN_PROP, point: n };
Object.assign(BETS, {
  any7: { name: "Any Seven", pays: "4 to 1", edge: 16.67, min: MIN_PROP },
  anyCraps: { name: "Any Craps", pays: "7 to 1", edge: 11.11, min: MIN_PROP },
  two: { name: "Aces (2)", pays: "30 to 1", edge: 13.89, min: MIN_PROP },
  three: { name: "Ace-Deuce (3)", pays: "15 to 1", edge: 11.11, min: MIN_PROP },
  eleven: { name: "Yo (11)", pays: "15 to 1", edge: 11.11, min: MIN_PROP },
  twelve: { name: "Boxcars (12)", pays: "30 to 1", edge: 13.89, min: MIN_PROP },
});
export const KEYS = Object.keys(BETS);

function random(g) {
  let x = g.rng >>> 0 || 1;
  x ^= x << 13;
  x ^= x >>> 17;
  x ^= x << 5;
  g.rng = x >>> 0;
  return g.rng / 2 ** 32;
}
export const rollDice = (g) => [1 + Math.floor(random(g) * 6), 1 + Math.floor(random(g) * 6)];

export function newTable({ seed = Math.floor(Math.random() * 2 ** 32), bank = START_BANK } = {}) {
  return {
    rng: seed >>> 0 || 1,
    bank,
    bets: {},
    point: null,
    dice: null,
    history: [], // recent sums, newest last
    rolls: 0,
    handRolls: 0, // rolls since this shooter came out
    lost: {}, // what the last roll took, for Rebet
    net: 0, // the last roll's result
  };
}

export const onTable = (g) => Object.values(g.bets).reduce((s, v) => s + v, 0);
export const broke = (g) => onTable(g) === 0 && g.bank < MIN_PROP;
// A spot under its table minimum (chips can build up to it), or null.
export const short = (g) => Object.keys(g.bets).find((key) => g.bets[key] < BETS[key].min) ?? null;
export const canRoll = (g) => onTable(g) > 0 && !short(g);
export const oneRoll = (key) => key === "field" || key in PROPS;

// The most more that can go on a spot right now (0 when it is closed).
export function room(g, key) {
  const b = BETS[key];
  if (!b) return 0;
  const has = g.bets[key] || 0,
    p = g.point;
  let max = MAX_BET;
  if (key === "pass" || key === "dontPass") {
    if (p) return 0; // contract bets: only on the come-out
  } else if (key === "come" || key === "dontCome") {
    if (!p) return 0;
  } else if (key === "passOdds") {
    if (!p || !g.bets.pass) return 0;
    max = g.bets.pass * ODDS_TIMES[p];
  } else if (key === "dontPassOdds") {
    if (!p || !g.bets.dontPass) return 0;
    max = g.bets.dontPass * LAY_TIMES;
  } else if (/^come\d+Odds$/.test(key)) {
    const flat = g.bets[`come${b.point}`];
    if (!flat) return 0;
    max = flat * ODDS_TIMES[b.point];
  } else if (/^dontCome\d+Odds$/.test(key)) {
    const flat = g.bets[`dontCome${b.point}`];
    if (!flat) return 0;
    max = flat * LAY_TIMES;
  } else if (/^(come|dontCome)\d+$/.test(key)) return 0; // only the dice put bets there
  return Math.max(0, max - has);
}
// Why a chip can't go on a spot, or "" when it can.
export function refusal(g, key, amount) {
  const b = BETS[key];
  if (!b) return "That isn't a bet.";
  const open = room(g, key);
  if (!open) {
    if (key === "pass" || key === "dontPass") return `${b.name} bets go down before the come-out roll.`;
    if (key === "come" || key === "dontCome") return `${b.name} bets open once a point is set.`;
    if (key === "passOdds") return g.point ? "Put a bet on the Pass Line first." : "Odds open once a point is set.";
    if (key === "dontPassOdds") return g.point ? "Put a bet on Don't Pass first." : "Odds open once a point is set.";
    if (/Odds$/.test(key) && !g.bets[key]) return `There's no ${b.name.replace(/^(Lay )?[Oo]dds on /, "")} bet to back.`;
    if (/Odds$/.test(key)) return `That's the most odds allowed: ${oddsLimit(key)}.`;
    return `The table limit is $${MAX_BET.toLocaleString()} a spot.`;
  }
  if (amount > open)
    return /Odds$/.test(key) ? `That's more than the odds allow: ${oddsLimit(key)}.` : `The table limit is $${MAX_BET.toLocaleString()} a spot.`;
  if (amount > g.bank) return "Your bank won't cover that chip.";
  return "";
}
const oddsLimit = (key) => {
  const n = BETS[key].point;
  if (key === "passOdds") return "3x on 4 and 10, 4x on 5 and 9, 5x on 6 and 8";
  if (key === "dontPassOdds" || key.startsWith("dontCome")) return `${LAY_TIMES}x the flat bet`;
  return `${ODDS_TIMES[n]}x on the ${n}`;
};
export function addBet(g, key, amount) {
  if (!(amount > 0) || refusal(g, key, amount)) return false;
  g.bets[key] = (g.bets[key] || 0) + amount;
  g.bank = cents(g.bank - amount);
  return true;
}

// Pass and come bets with a point are contracts and stay until decided.
export function canRemove(g, key) {
  if (!g.bets[key]) return false;
  if (key === "pass") return !g.point;
  if (/^come\d+$/.test(key)) return false;
  return true;
}
// Take some (or all) of a bet back. Odds go with a flat bet taken down.
export function removeBet(g, key, amount = Infinity) {
  if (!canRemove(g, key)) return 0;
  const take = Math.min(amount, g.bets[key]);
  let back = take;
  g.bets[key] -= take;
  if (!g.bets[key]) delete g.bets[key];
  const odds = { dontPass: "dontPassOdds", pass: "passOdds" }[key] ?? (/^dontCome\d+$/.test(key) ? `${key}Odds` : null);
  if (odds && g.bets[odds]) {
    // Keep the odds within what the smaller flat bet allows.
    const limit = key === "pass" ? (g.bets.pass || 0) * ODDS_TIMES[g.point] : (g.bets[key] || 0) * LAY_TIMES;
    const over = Math.max(0, g.bets[odds] - limit);
    if (over) {
      g.bets[odds] -= over;
      back += over;
      if (!g.bets[odds]) delete g.bets[odds];
    }
  }
  g.bank = cents(g.bank + back);
  return back;
}
export function clearBets(g) {
  let back = 0;
  for (const key of Object.keys(g.bets)) if (canRemove(g, key)) back += removeBet(g, key);
  return back;
}
// Put the bets the last roll took back down, where they are allowed.
export function rebet(g) {
  const plan = Object.entries(g.lost).filter(([key, v]) => !g.bets[key] && room(g, key) >= v);
  const cost = plan.reduce((s, [, v]) => s + v, 0);
  if (!plan.length || cost > g.bank) return false;
  for (const [key, v] of plan) addBet(g, key, v);
  return true;
}
export const rebetCost = (g) =>
  Object.entries(g.lost)
    .filter(([key, v]) => !g.bets[key] && room(g, key) >= v)
    .reduce((s, [, v]) => s + v, 0);

const pay = (amount, [num, den]) => cents((amount * num) / den);

// Roll the dice (or the dice given) and settle every bet. Returns what
// happened to each bet: win (paid; `stays` when the stake stays up), lose,
// push, off (returned untouched: come odds on a come-out 7) or move (a come
// bet travelling to its number).
export function roll(g, dice = rollDice(g)) {
  if (!canRoll(g)) return null;
  const [a, b] = dice,
    sum = a + b,
    hard = a === b,
    point = g.point,
    comeOut = !point,
    results = [],
    bets = g.bets;
  const win = (key, amount, stays = false) => results.push({ key, outcome: "win", stake: bets[key], win: amount, stays });
  const lose = (key) => results.push({ key, outcome: "lose", stake: bets[key], win: 0 });
  const push = (key) => results.push({ key, outcome: "push", stake: bets[key], win: 0, stays: true });
  const off = (key) => results.push({ key, outcome: "off", stake: bets[key], win: 0 });

  // Come and don't come points already on the numbers.
  for (const n of POINTS) {
    const c = `come${n}`,
      co = `${c}Odds`,
      d = `dontCome${n}`,
      dodds = `${d}Odds`;
    if (bets[c]) {
      if (sum === n) {
        win(c, bets[c]);
        if (bets[co]) win(co, pay(bets[co], TRUE_ODDS[n]));
      } else if (sum === 7) {
        lose(c);
        if (bets[co]) (comeOut ? off : lose)(co);
      }
    } else if (bets[co]) off(co); // odds left without a bet (never from play)
    if (bets[d]) {
      if (sum === 7) {
        win(d, bets[d]);
        if (bets[dodds]) win(dodds, pay(bets[dodds], [TRUE_ODDS[n][1], TRUE_ODDS[n][0]]));
      } else if (sum === n) {
        lose(d);
        if (bets[dodds]) lose(dodds);
      }
    } else if (bets[dodds]) off(dodds);
  }
  // Come and don't come bets waiting in their boxes.
  const moves = [];
  if (bets.come) {
    // A 7 is also the seven-out, so that win comes back: the come box closes.
    if (sum === 7 || sum === 11) win("come", bets.come, sum === 11);
    else if (sum === 2 || sum === 3 || sum === 12) lose("come");
    else moves.push(["come", `come${sum}`]);
  }
  if (bets.dontCome) {
    if (sum === 2 || sum === 3) win("dontCome", bets.dontCome, true);
    else if (sum === 12) push("dontCome");
    else if (sum === 7 || sum === 11) lose("dontCome");
    else moves.push(["dontCome", `dontCome${sum}`]);
  }
  // The line.
  if (comeOut) {
    if (bets.pass) {
      if (sum === 7 || sum === 11) win("pass", bets.pass, true);
      else if (sum === 2 || sum === 3 || sum === 12) lose("pass");
    }
    if (bets.dontPass) {
      if (sum === 2 || sum === 3) win("dontPass", bets.dontPass, true);
      else if (sum === 12) push("dontPass");
      else if (sum === 7 || sum === 11) lose("dontPass");
    }
  } else if (sum === point || sum === 7) {
    const made = sum === point;
    if (bets.pass) made ? win("pass", bets.pass, true) : lose("pass");
    if (bets.passOdds) made ? win("passOdds", pay(bets.passOdds, TRUE_ODDS[point])) : lose("passOdds");
    if (bets.dontPass) made ? lose("dontPass") : win("dontPass", bets.dontPass, true);
    if (bets.dontPassOdds)
      made ? lose("dontPassOdds") : win("dontPassOdds", pay(bets.dontPassOdds, [TRUE_ODDS[point][1], TRUE_ODDS[point][0]]));
  }
  // Place bets and hardways work only while a point is on.
  if (!comeOut)
    for (const n of POINTS) {
      const pl = `place${n}`,
        hd = `hard${n}`;
      if (bets[pl]) {
        if (sum === n) win(pl, pay(bets[pl], PLACE_PAYS[n]), true);
        else if (sum === 7) lose(pl);
      }
      if (bets[hd]) {
        if (sum === n && hard) win(hd, pay(bets[hd], HARD_PAYS[n]), true);
        else if (sum === n || sum === 7) lose(hd);
      }
    }
  // One-roll bets.
  if (bets.field) {
    if ([3, 4, 9, 10, 11].includes(sum)) win("field", bets.field, true);
    else if (sum === 2) win("field", bets.field * 2, true);
    else if (sum === 12) win("field", bets.field * 3, true);
    else lose("field");
  }
  for (const [key, prop] of Object.entries(PROPS))
    if (bets[key]) prop.wins(sum) ? win(key, pay(bets[key], prop.pays), true) : lose(key);

  // Settle: winnings to the bank, finished stakes back, losers to the house.
  let net = 0;
  const lost = {};
  for (const r of results) {
    if (r.outcome === "win") {
      net += r.win;
      g.bank += r.win;
      if (!r.stays) {
        g.bank += r.stake;
        delete bets[r.key];
      }
    } else if (r.outcome === "lose") {
      net -= r.stake;
      if (!/^(come|dontCome)\d+/.test(r.key) && !/Odds$/.test(r.key)) lost[r.key] = r.stake;
      delete bets[r.key];
    } else if (r.outcome === "off") {
      g.bank += r.stake;
      delete bets[r.key];
    }
  }
  for (const [from, to] of moves) {
    results.push({ key: from, outcome: "move", stake: bets[from], win: 0, to });
    bets[to] = bets[from];
    delete bets[from];
  }
  g.bank = cents(g.bank);
  g.net = cents(net);
  g.lost = lost;

  // The point.
  let event = null;
  if (comeOut) {
    if (POINTS.includes(sum)) {
      g.point = sum;
      event = "point";
    } else event = sum === 7 || sum === 11 ? "natural" : "craps";
  } else if (sum === point) {
    g.point = null;
    event = "made";
  } else if (sum === 7) {
    g.point = null;
    event = "sevenOut";
  }
  g.dice = [a, b];
  g.history = [...g.history, sum].slice(-24);
  g.rolls++;
  g.handRolls = event === "sevenOut" ? 0 : g.handRolls + 1;
  return { dice: [a, b], sum, hard, comeOut, point, event, results, net: g.net };
}

// What the stickman says.
export function call({ dice: [a, b], sum, event, point }) {
  const hard = a === b;
  if (event === "sevenOut") return "Seven out!";
  if (event === "made") return `Winner! ${cap(word(sum))}${hard ? ", the hard way" : ""}. The point is made.`;
  if (event === "point") return `${cap(word(sum))}${hard ? " the hard way" : ""}. The point is ${sum}.`;
  if (sum === 7) return "Seven, winner on the pass line!";
  if (sum === 11) return "Yo eleven!";
  if (sum === 2) return "Craps, aces!";
  if (sum === 3) return "Craps, ace-deuce!";
  if (sum === 12) return "Craps, boxcars!";
  if (POINTS.includes(sum)) return `${cap(word(sum))}${hard && sum !== 5 && sum !== 9 ? " the hard way" : ""}.${point ? ` The point is ${point}.` : ""}`;
  return `${sum}.`;
}
const cap = (s) => s[0].toUpperCase() + s.slice(1);

// A sensible next bet, with the reason: the line, then full odds behind it,
// then a couple of come bets with odds; it also warns off the costly bets.
export function advise(g, chip = 5) {
  const unit = Math.max(MIN_LINE, chip);
  const fit = (key, want) => Math.min(want, room(g, key), Math.floor(g.bank));
  const costly = Object.keys(g.bets)
    .filter((k) => BETS[k].edge >= 9 && canRemove(g, k))
    .sort((x, y) => BETS[y].edge - BETS[x].edge)[0];
  if (costly)
    return {
      action: "remove",
      key: costly,
      why: `${BETS[costly].name} gives the house ${BETS[costly].edge}%. Odds and the line give it 1.4% or less.`,
    };
  if (!g.point) {
    if (!g.bets.pass && !g.bets.dontPass && fit("pass", unit) >= MIN_LINE)
      return {
        action: "add",
        key: "pass",
        amount: fit("pass", unit),
        why: "Bet the Pass Line: 7 or 11 wins now, 2, 3 or 12 loses, anything else becomes the point. House edge 1.41%.",
      };
    return { action: "roll", why: "You're set for the come-out. Roll the dice." };
  }
  const p = g.point;
  if (g.bets.pass && fit("passOdds", Infinity) >= 1)
    return {
      action: "add",
      key: "passOdds",
      amount: fit("passOdds", g.bets.pass * ODDS_TIMES[p] - (g.bets.passOdds || 0)),
      why: `Take odds behind the line: they pay ${ratio(TRUE_ODDS[p])} on the ${p}, the true odds, so the house has no edge. Up to ${ODDS_TIMES[p]}x.`,
    };
  if (g.bets.dontPass && fit("dontPassOdds", Infinity) >= 1)
    return {
      action: "add",
      key: "dontPassOdds",
      amount: fit("dontPassOdds", g.bets.dontPass * LAY_TIMES - (g.bets.dontPassOdds || 0)),
      why: `Lay odds against the ${p}: they pay ${ratio([TRUE_ODDS[p][1], TRUE_ODDS[p][0]])}, the true odds, so the house has no edge.`,
    };
  for (const n of POINTS) {
    for (const [flat, times] of [
      [`come${n}`, ODDS_TIMES[n]],
      [`dontCome${n}`, LAY_TIMES],
    ]) {
      const odds = `${flat}Odds`;
      if (g.bets[flat] && fit(odds, Infinity) >= 1)
        return {
          action: "add",
          key: odds,
          amount: fit(odds, g.bets[flat] * times - (g.bets[odds] || 0)),
          why: `Back your ${BETS[flat].name.toLowerCase()} with odds: no house edge on them.`,
        };
    }
  }
  const comePoints = POINTS.filter((n) => g.bets[`come${n}`] || g.bets[`dontCome${n}`]).length;
  const side = g.bets.dontPass && !g.bets.pass ? "dontCome" : "come";
  if (comePoints < 2 && !g.bets.come && !g.bets.dontCome && fit(side, unit) >= MIN_LINE)
    return {
      action: "add",
      key: side,
      amount: fit(side, unit),
      why: `A ${BETS[side].name} bet works like a new ${side === "come" ? "pass line" : "don't pass"} bet: the next roll gives it a point of its own. House edge ${BETS[side].edge}%.`,
    };
  return { action: "roll", why: `You're well placed. Roll for the ${p}.` };
}

const numberOk = (v) => typeof v === "number" && Number.isFinite(v);
export function valid(g) {
  if (!g || typeof g !== "object" || !numberOk(g.bank) || g.bank < 0 || !numberOk(g.rng)) return false;
  if (!(g.point === null || POINTS.includes(g.point))) return false;
  if (!g.bets || typeof g.bets !== "object" || !Array.isArray(g.history)) return false;
  for (const [key, v] of Object.entries(g.bets)) if (!BETS[key] || !Number.isInteger(v) || v <= 0) return false;
  if (!g.point && (g.bets.come || g.bets.dontCome || g.bets.passOdds || g.bets.dontPassOdds)) return false;
  if (g.bets.passOdds && !g.bets.pass) return false;
  if (g.bets.dontPassOdds && !g.bets.dontPass) return false;
  for (const n of POINTS) {
    if (g.bets[`come${n}Odds`] && !g.bets[`come${n}`]) return false;
    if (g.bets[`dontCome${n}Odds`] && !g.bets[`dontCome${n}`]) return false;
  }
  if (g.dice !== null && !(Array.isArray(g.dice) && g.dice.length === 2 && g.dice.every((d) => d >= 1 && d <= 6))) return false;
  return true;
}
