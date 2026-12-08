// node tests/craps.mjs — rules, payouts, contract bets, odds limits and house edges.
import assert from "node:assert/strict";
import * as cr from "../dist/craps/engine.mjs";

const { newTable, addBet, roll, room, removeBet, canRemove, valid, onTable } = cr;
const table = (bank = 1000) => newTable({ seed: 11, bank });
const bet = (g, key, amount) => assert(addBet(g, key, amount), `${key} ${amount}: ${cr.refusal(g, key, amount)}`);
const outcome = (r, key) => r.results.find((x) => x.key === key);

// Dice: fair and in range.
{
  const g = table();
  const counts = Array(13).fill(0);
  for (let i = 0; i < 360000; i++) {
    const [a, b] = cr.rollDice(g);
    assert(a >= 1 && a <= 6 && b >= 1 && b <= 6);
    counts[a + b]++;
  }
  for (let s = 2; s <= 12; s++) {
    const expect = (6 - Math.abs(s - 7)) * 10000;
    assert(Math.abs(counts[s] - expect) < expect * 0.04, `sum ${s}: ${counts[s]}`);
  }
}

// Come-out: 7 and 11 win the pass line (the bet stays up), craps loses it.
{
  let g = table();
  bet(g, "pass", 10);
  bet(g, "dontPass", 10);
  let r = roll(g, [5, 6]);
  assert.equal(r.event, "natural");
  assert.equal(outcome(r, "pass").outcome, "win");
  assert.equal(outcome(r, "dontPass").outcome, "lose");
  assert.equal(g.bets.pass, 10);
  assert.equal(g.bets.dontPass, undefined);
  assert.equal(g.bank, 990);
  assert.equal(g.net, 0);
  assert.deepEqual(g.lost, { dontPass: 10 });
  assert(cr.rebet(g));
  assert.equal(g.bets.dontPass, 10);
  r = roll(g, [6, 6]);
  assert.equal(r.event, "craps");
  assert.equal(outcome(r, "dontPass").outcome, "push", "12 is barred on don't pass");
  assert.equal(g.bets.pass, undefined);
  assert.equal(g.bets.dontPass, 10);
  r = roll(g, [1, 2]);
  assert.equal(outcome(r, "dontPass").outcome, "win");
  assert.equal(g.bank, 990, "won $10, $10 still up");
  assert.equal(g.point, null);
}

// A point, odds behind it, and the point made.
{
  const g = table();
  bet(g, "pass", 10);
  assert.equal(room(g, "passOdds"), 0, "no odds before a point");
  assert.equal(room(g, "come"), 0, "no come bets before a point");
  roll(g, [2, 4]);
  assert.equal(g.point, 6);
  assert.equal(room(g, "pass"), 0, "no new pass bets with a point on");
  assert(!canRemove(g, "pass"), "the pass line is a contract once a point is on");
  assert.equal(room(g, "passOdds"), 50, "5x odds on the 6");
  assert(!addBet(g, "passOdds", 55));
  bet(g, "passOdds", 50);
  bet(g, "place8", 12);
  bet(g, "hard6", 5);
  bet(g, "field", 5);
  const r = roll(g, [3, 3]);
  assert.equal(r.event, "made");
  assert.equal(outcome(r, "passOdds").win, 60, "6 to 5 on $50");
  assert.equal(outcome(r, "pass").win, 10);
  assert.equal(outcome(r, "hard6").win, 45, "hard 6 pays 9 to 1");
  assert.equal(outcome(r, "field").outcome, "lose");
  assert.equal(outcome(r, "place8"), undefined);
  assert.equal(g.point, null);
  assert.equal(g.bets.pass, 10, "the flat bet stays for the next come-out");
  assert.equal(g.bets.passOdds, undefined, "odds come back with their winnings");
  assert.equal(g.bets.hard6, 5);
  assert.equal(g.bank, 1000 - 10 - 50 - 12 - 5 - 5 + 60 + 50 + 10 + 45);
}

// Seven out: the line, odds, place bets and hardways lose; don't pass wins with its lay odds.
{
  const g = table();
  bet(g, "pass", 10);
  bet(g, "dontPass", 10);
  roll(g, [4, 6]);
  assert.equal(g.point, 10);
  assert.equal(room(g, "passOdds"), 30, "3x on the 10");
  assert.equal(room(g, "dontPassOdds"), 60, "lay 6x");
  bet(g, "passOdds", 30);
  bet(g, "dontPassOdds", 40);
  bet(g, "place5", 10);
  bet(g, "hard4", 1);
  bet(g, "any7", 5);
  const r = roll(g, [3, 4]);
  assert.equal(r.event, "sevenOut");
  for (const key of ["pass", "passOdds", "place5", "hard4"]) assert.equal(outcome(r, key).outcome, "lose", key);
  assert.equal(outcome(r, "dontPassOdds").win, 20, "1 to 2 against the 10");
  assert.equal(outcome(r, "any7").win, 20, "any seven pays 4 to 1");
  assert.deepEqual(Object.keys(g.lost).sort(), ["hard4", "pass", "place5"]);
  assert.deepEqual(g.bets, { dontPass: 10, any7: 5 });
  // A come bet wins on the seven-out but can't stay: the come box closes with the point.
  bet(g, "pass", 10);
  roll(g, [2, 2]);
  bet(g, "come", 10);
  const bank = g.bank;
  const out = roll(g, [6, 1]);
  assert.equal(outcome(out, "come").outcome, "win");
  assert.equal(g.bets.come, undefined);
  assert.equal(g.bank, bank + 10 + 10 + 10, "come wins $10 and its $10 comes back; don't pass wins $10");
  assert.equal(g.handRolls, 0);
}

// Come bets travel to their number, take odds, and win or lose on their own.
{
  const g = table();
  bet(g, "pass", 5);
  roll(g, [4, 4]);
  bet(g, "come", 10);
  bet(g, "dontCome", 10);
  let r = roll(g, [2, 3]);
  assert.deepEqual(
    r.results.filter((x) => x.outcome === "move").map((x) => x.to),
    ["come5", "dontCome5"],
  );
  assert.equal(g.bets.come5, 10);
  assert.equal(g.bets.dontCome5, 10);
  assert(!canRemove(g, "come5"));
  assert(canRemove(g, "dontCome5"));
  assert.equal(room(g, "come5Odds"), 40, "4x on the 5");
  bet(g, "come5Odds", 40);
  bet(g, "dontCome5Odds", 30);
  bet(g, "come", 10);
  const bank = g.bank;
  r = roll(g, [1, 4]);
  // The 5 wins the come point (with 3 to 2 odds), loses the don't come, and a new come bet moves to 5.
  assert.equal(outcome(r, "come5").win, 10);
  assert.equal(outcome(r, "come5Odds").win, 60);
  assert.equal(outcome(r, "dontCome5").outcome, "lose");
  assert.equal(g.bets.come5, 10, "the new come bet replaced the old one");
  assert.equal(g.bank, bank + 10 + 10 + 60 + 40);
  // The come-out after the point is made: come odds are off on a 7.
  roll(g, [4, 4]);
  assert.equal(g.point, null);
  bet(g, "come5Odds", 20);
  r = roll(g, [3, 4]);
  assert.equal(outcome(r, "come5").outcome, "lose");
  assert.equal(outcome(r, "come5Odds").outcome, "off", "come odds are returned on a come-out 7");
  assert.equal(outcome(r, "pass").outcome, "win");
}

// Place bets are off on the come-out; payouts are exact to the cent.
{
  const g = table();
  bet(g, "place6", 5);
  bet(g, "place4", 5);
  let r = roll(g, [3, 3]);
  assert.equal(r.event, "point");
  assert.equal(outcome(r, "place6"), undefined, "off on the come-out");
  r = roll(g, [2, 2]);
  assert.equal(outcome(r, "place4").win, 9);
  r = roll(g, [1, 5]);
  assert.equal(outcome(r, "place6").win, 5.83, "7 to 6 on $5");
  assert.equal(g.bank, 1000 - 10 + 5.83 + 9);
}

// Field and propositions.
{
  const g = table();
  for (const k of ["field", "anyCraps", "two", "three", "eleven", "twelve"]) bet(g, k, k === "field" ? 5 : 1);
  let r = roll(g, [1, 1]);
  assert.equal(outcome(r, "field").win, 10, "2 pays double in the field");
  assert.equal(outcome(r, "two").win, 30);
  assert.equal(outcome(r, "anyCraps").win, 7);
  assert.equal(outcome(r, "three").outcome, "lose");
  assert.equal(g.bets.twelve, undefined, "the 12 lost on the 2");
  bet(g, "twelve", 1);
  r = roll(g, [6, 6]);
  assert.equal(outcome(r, "field").win, 15, "12 pays triple");
  assert.equal(outcome(r, "twelve").win, 30);
  r = roll(g, [5, 6]);
  assert.equal(outcome(r, "field").win, 5);
  assert.equal(outcome(r, "eleven"), undefined, "the 11 bet lost on the 12");
}

// Limits, refusals and taking bets down.
{
  const g = table(50);
  assert(!addBet(g, "pass", 100), "can't bet more than the bank");
  bet(g, "dontPass", 10);
  roll(g, [3, 3]);
  bet(g, "dontPassOdds", 30);
  assert.equal(removeBet(g, "dontPass", 5), 5 + 0, "odds still fit 6x of $5");
  assert.equal(removeBet(g, "dontPass"), 5 + 30, "odds come down with the flat bet");
  assert.equal(onTable(g), 0);
  assert.equal(g.bank, 50);
  assert(cr.refusal(g, "come5", 5), "the dice place come points, not the player");
  bet(g, "field", 1);
  assert.equal(cr.short(g), "field", "the field minimum is $5");
  assert.equal(roll(g, [1, 1]), null, "no roll under a minimum");
  bet(g, "field", 4);
  assert(cr.canRoll(g));
  removeBet(g, "field");
  assert(valid(g));
  assert(!valid({ ...g, bets: { passOdds: 5 } }));
  assert(!valid({ ...g, point: 7 }));
}

// Hints: the line first, then odds, then a come bet, and off the expensive bets.
{
  const g = table();
  assert.equal(cr.advise(g).key, "pass");
  bet(g, "pass", 10);
  bet(g, "any7", 1);
  assert.equal(cr.advise(g).action, "remove");
  removeBet(g, "any7");
  assert.equal(cr.advise(g).action, "roll");
  roll(g, [4, 5]);
  const a = cr.advise(g);
  assert.equal(a.key, "passOdds");
  assert.equal(a.amount, 40);
  bet(g, "passOdds", 40);
  assert.equal(cr.advise(g).key, "come");
}

// A long session of every bet: money is conserved roll by roll, and each
// bet's long-run cost per decision is close to its published house edge.
{
  const g = newTable({ seed: 2026, bank: 1e9 });
  const wagered = {},
    returned = {};
  const flat = ["pass", "dontPass", "field", "place6", "place5", "place4", "hard8", "any7", "eleven"];
  const add = (key, amount) => {
    if (addBet(g, key, amount)) wagered[key] = (wagered[key] || 0) + amount;
  };
  for (let i = 0; i < 400000; i++) {
    // Keep one unit on each flat bet, re-staked each roll it is decided.
    for (const key of flat) if (!g.bets[key] && room(g, key)) add(key, 10);
    if (g.point && g.bets.pass && !g.bets.passOdds) add("passOdds", room(g, "passOdds"));
    if (g.point && !g.bets.come) add("come", 10);
    for (const n of cr.POINTS) if (g.bets[`come${n}`] && !g.bets[`come${n}Odds`]) add(`come${n}Odds`, room(g, `come${n}Odds`));
    const before = g.bank + onTable(g);
    const r = roll(g);
    const after = g.bank + onTable(g);
    assert(Math.abs(after - before - r.net) < 1e-6, "money is conserved");
    assert(Number.isInteger(Math.round(g.bank * 100)) && Math.abs(g.bank * 100 - Math.round(g.bank * 100)) < 1e-6);
    for (const x of r.results) {
      // Count each decided bet: what it returned for what it risked.
      if (x.outcome === "win") returned[x.key] = (returned[x.key] || 0) + x.win + x.stake;
      else if (x.outcome === "push" || x.outcome === "off") returned[x.key] = (returned[x.key] || 0) + x.stake;
      // A stake that stays up is re-wagered: count it as returned and wagered again.
      if (x.stays) wagered[x.key] = (wagered[x.key] || 0) + x.stake;
    }
    assert(valid(g), `invalid table after ${r.sum}: ${JSON.stringify(g.bets)}`);
  }
  // Stakes still on the layout haven't been decided; leave them out.
  for (const [key, v] of Object.entries(g.bets)) wagered[key] -= v;
  const edge = (key) => (1 - (returned[key] || 0) / wagered[key]) * 100;
  const close = (key, want, slack) => assert(Math.abs(edge(key) - want) < slack, `${key} edge ${edge(key).toFixed(2)}% vs ${want}%`);
  close("pass", 1.41, 0.6);
  close("dontPass", 1.36, 0.6);
  close("field", 2.78, 0.6);
  close("place6", 1.52, 0.8);
  close("place4", 6.67, 1.2);
  close("hard8", 9.09, 2.5);
  close("any7", 16.67, 1);
  close("passOdds", 0, 1.5);
  console.log(
    `craps ok: ${g.rolls.toLocaleString()} rolls; edges ${["pass", "dontPass", "field", "place6", "place4", "any7", "passOdds"]
      .map((k) => `${k} ${edge(k).toFixed(2)}%`)
      .join(", ")}`,
  );
}
