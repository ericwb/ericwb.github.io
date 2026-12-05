export const points = Array.from({length: 49}, (_, i) => i).filter(i =>
  (i % 7 >= 2 && i % 7 <= 4) || (i >= 14 && i < 35));
export const row = i => Math.floor(i / 7);
export const neighbors = new Map(points.map(i => [i, points.filter(j => {
  const dx = Math.abs(i % 7 - j % 7), dy = Math.abs(row(i) - row(j));
  return i !== j && dx <= 1 && dy <= 1 && (dx + dy === 1 || i % 2 === 0);
})]));

export function opening(size = 15) {
  return {size, fox: 24, geese: points.filter(i => row(i) > 3 ||
    (row(i) === 3 && Math.abs(i % 7 - 3) >= (size === 15 ? 3 : 2))),
    turn: size === 15 ? 'geese' : 'fox', chain: false};
}

export function moves(s) {
  const result = [];
  const foxTurn = s.turn === 'fox';
  for (const from of foxTurn ? [s.fox] : s.geese) {
    for (const to of neighbors.get(from)) {
      if (to === s.fox || (!foxTurn && row(to) > row(from))) continue;
      if (!s.geese.includes(to)) {
        if (!s.chain) result.push({from, to});
      } else if (foxTurn) {
        const land = 2 * to - from;
        if (neighbors.get(to).includes(land) && !s.geese.includes(land))
          result.push({from, to: land, capture: to});
      }
    }
  }
  if (s.chain) result.push({end: true});
  return result;
}

export function play(s, move) {
  const next = {...s, chain: false, turn: s.turn === 'fox' ? 'geese' : 'fox'};
  if (move.end) return next;
  if (s.turn === 'geese') return {...next, geese: s.geese.map(i => i === move.from ? move.to : i)};
  next.fox = move.to;
  if (move.capture !== undefined) {
    next.geese = s.geese.filter(i => i !== move.capture);
    if (s.size === 17) {
      const chain = {...next, turn: 'fox', chain: true};
      if (moves(chain).some(m => !m.end)) return chain;
    }
  }
  return next;
}

export function outcome(s, legal = moves(s)) {
  if (s.geese.length <= 2) return 'Flock reduced to two';
  if (s.size === 17 && row(s.fox) === 6 && s.geese.every(i => row(i) < 6)) return 'Fox escaped';
  if (!legal.length) return s.turn === 'fox' ? 'Fox trapped' : 'Flock blocked';
  return '';
}

function evaluate(s, depth, alpha, beta) {
  const legal = moves(s), result = outcome(s, legal);
  if (result) return (result === 'Fox trapped' ? -1 : 1) * (10000 + depth);
  if (!depth) {
    const space = moves({...s, turn: 'fox', chain: false}).length;
    const distance = s.geese.reduce((sum, i) => sum + Math.abs(row(i)-row(s.fox)) + Math.abs(i%7-s.fox%7), 0);
    return -90*s.geese.length + 7*space + distance/s.geese.length + (s.size === 17 ? 3*row(s.fox) : 0);
  }
  const max = s.turn === 'fox';
  let best = max ? -Infinity : Infinity;
  for (const move of legal) {
    const value = evaluate(play(s, move), depth-1, alpha, beta);
    best = max ? Math.max(best, value) : Math.min(best, value);
    if (max) alpha = Math.max(alpha, best);
    else beta = Math.min(beta, best);
    if (alpha >= beta) break;
  }
  return best;
}

export function computerMove(s) {
  const sign = s.turn === 'fox' ? 1 : -1;
  let best = -Infinity, choice;
  for (const move of moves(s)) {
    const score = sign * evaluate(play(s, move), 2, -Infinity, Infinity) + Math.random() * 0.35;
    if (score > best) { best = score; choice = move; }
  }
  return choice;
}
