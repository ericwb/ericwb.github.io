// The gardener plays the game by looking a year ahead: it gives hints, sets
// the star targets and proves that a wild glade can be won.
import {act, branchTargets, rootTargets, endSeason, height, CELLS, COLS, hOf, MAX_HEIGHT, TRUNK_COST} from './model.mjs';

// A style is how much the gardener cares about each thing. save: hold sugar
// back for the trunk once the tree is this close to its height limit.
export const STYLES = [
  {full: 1, tall: 2, sugar: 1, trunk: 5, income: 3, spare: .3, save: 0},
  {full: 1, tall: 4, sugar: 1, trunk: 9, income: 2, spare: .3, save: 1},
  {full: 2, tall: 2, sugar: .8, trunk: 6, income: 4, spare: .5, save: 0},
];
export function randomStyle(random = Math.random) {
  const r = (a, b) => a + (b - a) * random();
  return {full: r(.3, 4), tall: r(.5, 6), sugar: r(.6, 1.3), trunk: r(3, 14), income: r(.8, 6), spare: r(.05, .8), save: random() < .3 ? -1 : random() < .6 ? 0 : 1};
}

function worth(s, level, style) {
  let n = s, full = 0, made = 0, spare = 0;
  for (let k = 0; k < 3 && n.status === 'play'; k++) {
    const r = endSeason(n, level), e = r.events;
    n = r.state;
    full += Math.min(e.sun, level.goal.sun) / 3;
    made += e.made - e.upkeep - e.starved.length * 2;
    spare += Math.min(e.sun, 50) + Math.min(e.water, 50);
    if (n.status === 'won') return 10000 - k * 1000 + n.sugar;
  }
  if (n.status === 'dead') return -10000;
  return n.sugar * style.sugar + made / 3 * style.income + spare / 3 * style.spare + full / 3 * style.full +
    Math.min(height(n), level.goal.height) * style.tall + s.girth * style.trunk;
}

export function options(s, level) {
  const list = [];
  if (s.sugar >= 2) {
    for (const at of branchTargets(s).keys()) list.push({type: 'branch', at});
    for (const at of rootTargets(s, level).keys()) list.push({type: 'root', at});
  }
  if (s.sugar >= 1) for (let c = COLS; c < CELLS; c++) if (s.owner[c] === 0 && !s.leaf[c]) list.push({type: 'leaf', at: c});
  if (s.girth < 4 && s.sugar >= TRUNK_COST[s.girth]) list.push({type: 'trunk'});
  return list;
}

// The best single action now, or null when it is best to end the season.
export function suggest(s, level, style = STYLES[0]) {
  const saving = style.save >= 0 && s.girth < 4 && level.goal.height > MAX_HEIGHT[s.girth] && height(s) >= MAX_HEIGHT[s.girth] - style.save;
  let best = null, top = worth(s, level, style);
  for (const action of options(s, level)) {
    if (saving && action.type === 'branch' && hOf(action.at) < height(s)) continue;
    const n = act(s, level, action), value = n ? worth(n, level, style) : -Infinity;
    if (value > top + 1e-9) { top = value; best = action; }
  }
  return best;
}

export function playOut(level, start, style = STYLES[0]) {
  let s = start;
  const actions = [];
  while (s.status === 'play') {
    for (let k = 0; k < 40; k++) {
      const a = suggest(s, level, style);
      if (!a) break;
      s = act(s, level, a);
      actions.push(a);
    }
    s = endSeason(s, level).state;
    actions.push({type: 'end'});
  }
  return {state: s, actions, turns: actions.filter(a => a.type === 'end').length};
}

// Try many styles and keep the quickest win. tries sets the time spent.
export function solve(level, from, tries = 60, random = Math.random) {
  let best = null;
  for (let k = 0; k < tries; k++) {
    const run = playOut(level, from, STYLES[k] ?? randomStyle(random));
    if (run.state.status === 'won' && (!best || run.turns < best.turns)) best = run;
  }
  return best;
}
