export const SUITS = ["♠", "♥", "♣", "♦"];
export const RED = [false, true, false, true];
export const rank = (id) => (id % 13) + 1;
export const suit = (id) => Math.floor(id / 13);
export const name = (id) =>
  `${["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][rank(id)]}${SUITS[suit(id)]}`;
export const winTimeBonus = (seconds) =>
  Math.round(100000 / Math.max(30, Math.floor(seconds)));
const clone = (state) => ({
  stock: [...state.stock],
  waste: [...state.waste],
  foundations: state.foundations.map((p) => [...p]),
  tableau: state.tableau.map((p) => p.map((c) => ({ ...c }))),
  score: state.score,
  moves: state.moves,
  won: state.won,
  passes: state.passes,
});
export function newGame({
  draw = 1,
  seed = Math.floor(Math.random() * 2 ** 32),
  vegas = false,
} = {}) {
  let rng = seed >>> 0 || 1;
  const random = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return (rng >>> 0) / 2 ** 32;
  };
  const deck = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau = Array.from({ length: 7 }, () => []);
  let at = 0;
  for (let col = 0; col < 7; col++)
    for (let row = 0; row <= col; row++)
      tableau[col].push({ id: deck[at++], up: row === col });
  return {
    draw: draw === 3 ? 3 : 1,
    seed,
    vegas,
    // Vegas allows one pass through the stock when drawing one, three when
    // drawing three; standard play recycles without limit.
    maxPasses: vegas ? (draw === 3 ? 3 : 1) : Infinity,
    stock: deck.slice(at).reverse(),
    waste: [],
    foundations: [[], [], [], []],
    tableau,
    score: 0,
    moves: 0,
    won: false,
    passes: 0,
    history: [],
  };
}
function record(g) {
  g.history.push(clone(g));
  if (g.history.length > 300) g.history.shift();
}
export function undo(g) {
  const prior = g.history.pop();
  if (!prior) return false;
  Object.assign(g, prior);
  return true;
}
export function canRecycle(g) {
  return !g.stock.length && g.waste.length > 0 && g.passes + 1 < (g.maxPasses ?? Infinity);
}
export function deal(g) {
  if (!g.stock.length) {
    if (!canRecycle(g)) return false;
    record(g);
    g.stock = g.waste.reverse();
    g.waste = [];
    g.passes++;
    g.moves++;
    return true;
  }
  record(g);
  for (let i = 0; i < g.draw && g.stock.length; i++)
    g.waste.push(g.stock.pop());
  g.moves++;
  return true;
}
const top = (pile) => pile.at(-1);
export function canMove(g, from, index, to) {
  if (
    g.won ||
    !from ||
    !to ||
    (from.type === to.type && from.index === to.index)
  )
    return false;
  let cards;
  if (from.type === "waste") {
    if (!g.waste.length) return false;
    cards = [top(g.waste)];
  } else if (from.type === "foundation") {
    if (!g.foundations[from.index]?.length) return false;
    cards = [top(g.foundations[from.index])];
  } else if (from.type === "tableau") {
    const pile = g.tableau[from.index];
    if (!pile || !pile[index]?.up) return false;
    cards = pile.slice(index).map((c) => c.id);
    if (
      cards.some(
        (id, i) =>
          i &&
          !(
            rank(cards[i - 1]) === rank(id) + 1 &&
            RED[suit(cards[i - 1])] !== RED[suit(id)]
          ),
      )
    )
      return false;
  } else return false;
  const id = cards[0];
  if (to.type === "foundation") {
    if (cards.length !== 1 || to.index !== suit(id)) return false;
    const last = top(g.foundations[to.index]);
    return last === undefined ? rank(id) === 1 : rank(id) === rank(last) + 1;
  }
  if (to.type === "tableau") {
    const pile = g.tableau[to.index];
    if (!pile) return false;
    const last = top(pile)?.id;
    return last === undefined
      ? rank(id) === 13
      : rank(id) === rank(last) - 1 && RED[suit(id)] !== RED[suit(last)];
  }
  return false;
}
export function move(g, from, index, to) {
  if (!canMove(g, from, index, to)) return false;
  record(g);
  let cards;
  if (from.type === "waste") cards = [g.waste.pop()];
  else if (from.type === "foundation")
    cards = [g.foundations[from.index].pop()];
  else {
    cards = g.tableau[from.index].splice(index).map((c) => c.id);
    const last = top(g.tableau[from.index]);
    if (last && !last.up) {
      last.up = true;
      g.score += 5;
    }
  }
  if (to.type === "foundation") {
    g.foundations[to.index].push(cards[0]);
    g.score += 10;
  } else {
    g.tableau[to.index].push(...cards.map((id) => ({ id, up: true })));
    if (from.type === "waste") g.score += 5;
    else if (from.type === "foundation") g.score = Math.max(0, g.score - 15);
  }
  g.moves++;
  g.won = g.foundations.every((p) => p.length === 13);
  return true;
}
export function targetFoundation(g, from, index) {
  const id =
    from.type === "waste"
      ? top(g.waste)
      : from.type === "tableau"
        ? g.tableau[from.index]?.[index]?.id
        : undefined;
  if (id === undefined) return false;
  return move(g, from, index, { type: "foundation", index: suit(id) });
}
export function nextAutoFoundationMove(g) {
  if (g.won || g.stock.length || g.tableau.some((pile) => pile.some((card) => !card.up)))
    return null;
  for (let column = 0; column < g.tableau.length; column++) {
    const pile = g.tableau[column];
    const index = pile.length - 1;
    if (index < 0) continue;
    const from = { type: "tableau", index: column };
    const to = { type: "foundation", index: suit(pile[index].id) };
    if (canMove(g, from, index, to)) return { from, index, to };
  }
  if (g.waste.length) {
    const from = { type: "waste" };
    const to = { type: "foundation", index: suit(top(g.waste)) };
    if (canMove(g, from, 0, to)) return { from, index: 0, to };
  }
  return null;
}
export function hint(g) {
  for (let t = 0; t < 7; t++) {
    const pile = g.tableau[t];
    for (let i = 0; i < pile.length; i++)
      if (pile[i].up) {
        const from = { type: "tableau", index: t };
        const f = { type: "foundation", index: suit(pile[i].id) };
        if (canMove(g, from, i, f)) return { from, index: i, to: f };
        for (let d = 0; d < 7; d++) {
          const to = { type: "tableau", index: d };
          if (canMove(g, from, i, to)) return { from, index: i, to };
        }
      }
  }
  if (g.waste.length) {
    const from = { type: "waste" };
    const id = top(g.waste);
    const f = { type: "foundation", index: suit(id) };
    if (canMove(g, from, 0, f)) return { from, index: 0, to: f };
    for (let d = 0; d < 7; d++) {
      const to = { type: "tableau", index: d };
      if (canMove(g, from, 0, to)) return { from, index: 0, to };
    }
  }
  return g.stock.length || canRecycle(g) ? { deal: true } : null;
}
// Could some card still in play (stock, waste or face up on the table) be
// placed on `id`? Used to keep the stuck check on the cautious side. A table
// card already resting on an equal parent doesn't count: moving it across
// changes nothing.
function wanted(g, id) {
  const fits = (c) => rank(c) === rank(id) - 1 && RED[suit(c)] !== RED[suit(id)];
  const resting = (pile, i) =>
    i > 0 &&
    pile[i - 1].up &&
    rank(pile[i - 1].id) === rank(pile[i].id) + 1 &&
    RED[suit(pile[i - 1].id)] !== RED[suit(pile[i].id)];
  return (
    g.stock.some(fits) ||
    g.waste.some(fits) ||
    g.tableau.some((pile) => pile.some((c, i) => c.up && fits(c.id) && !resting(pile, i)))
  );
}
// A move that makes progress: anything from the waste or to a foundation, a
// tableau run that uncovers a face-down card, empties a column for a King, or
// frees a card that can go to its foundation or take another card, or a
// foundation card that can come back down. Shuffling a run between
// two equal homes, or a King between empty columns, doesn't count.
function productiveMove(g) {
  if (g.waste.length) {
    const from = { type: "waste" }, id = top(g.waste);
    if (canMove(g, from, 0, { type: "foundation", index: suit(id) })) return true;
    for (let d = 0; d < 7; d++) if (canMove(g, from, 0, { type: "tableau", index: d })) return true;
  }
  for (let t = 0; t < 7; t++) {
    const pile = g.tableau[t];
    for (let i = 0; i < pile.length; i++) {
      if (!pile[i].up) continue;
      const from = { type: "tableau", index: t };
      if (i === pile.length - 1 && canMove(g, from, i, { type: "foundation", index: suit(pile[i].id) }))
        return true;
      const below = pile[i - 1];
      const home = below && top(g.foundations[suit(below.id)]);
      const helps = !below
        ? rank(pile[0].id) !== 13
        : !below.up ||
          (home === undefined ? rank(below.id) === 1 : rank(below.id) === rank(home) + 1) ||
          wanted(g, below.id);
      if (helps)
        for (let d = 0; d < 7; d++) if (canMove(g, from, i, { type: "tableau", index: d })) return true;
    }
  }
  // Foundation cards can start chains (one comes down so another can follow),
  // so any card that can legally come back down counts.
  for (let f = 0; f < 4; f++) {
    if (!g.foundations[f].length) continue;
    for (let d = 0; d < 7; d++)
      if (canMove(g, { type: "foundation", index: f }, 0, { type: "tableau", index: d })) return true;
  }
  return false;
}
// True when no productive move exists now or anywhere in the remaining stock
// passes, so the game cannot progress.
export function isStuck(g) {
  if (g.won) return false;
  const s = clone(g);
  s.draw = g.draw;
  s.maxPasses = g.maxPasses;
  const cycle = Math.ceil((s.stock.length + s.waste.length) / s.draw) + 1;
  for (let i = 0; i <= 2 * cycle; i++) {
    if (productiveMove(s)) return false;
    if (s.stock.length) for (let k = 0; k < s.draw && s.stock.length; k++) s.waste.push(s.stock.pop());
    else if (canRecycle(s)) {
      s.stock = s.waste.reverse();
      s.waste = [];
      s.passes++;
    } else return true;
  }
  return true;
}
export function valid(g) {
  const seen = [];
  seen.push(...g.stock, ...g.waste);
  for (const p of g.foundations) seen.push(...p);
  for (const p of g.tableau) seen.push(...p.map((c) => c.id));
  return seen.length === 52 && new Set(seen).size === 52;
}
