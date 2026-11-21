export const SUITS = ["♠", "♥", "♣", "♦"];
export const RED = [false, true, false, true];
export const rank = (id) => (id % 13) + 1;
export const suit = (id) => Math.floor(id / 13);
export const name = (id) =>
  `${["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"][rank(id)]}${SUITS[suit(id)]}`;
// Fewer moves score more: 5 points for every move under 250 (draws count as
// moves; undo takes a move back).
export const winMoveBonus = (moves) => Math.max(0, (250 - moves) * 5);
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
export function valid(g) {
  const seen = [];
  seen.push(...g.stock, ...g.waste);
  for (const p of g.foundations) seen.push(...p);
  for (const p of g.tableau) seen.push(...p.map((c) => c.id));
  return seen.length === 52 && new Set(seen).size === 52;
}
