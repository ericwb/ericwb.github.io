import {COLS, CELLS, hOf, xOf, isLit, start} from './model.mjs?v=puzzle';
import {SOLUTIONS, WILD} from './solutions.mjs?v=puzzle';

const FLAT = '...................';
// The puzzles. x is the player's column and sp its species (looks only). girth,
// grown, roots and sugar are what the seedling starts with, lights the glowing
// spots to reach as [column, height] and seasons the time allowed. soil rows run
// from the surface down: '.' earth, 'w' a water pocket, '#' rock.
export const LEVELS = [
  {id: 'first', name: 'First Light', note: 'A glowing spot marks the light. Get one of your leaves there, and grow the trunk to old growth.',
    x: 9, sp: 'maple', girth: 3, grown: [[9, 2], [9, 3]], roots: [[8, 1], [10, 1], [7, 1], [9, 1]], sugar: 18, seasons: 3, lights: [[9, 6]],
    trees: [{sp: 'oak', x: 5, top: 8, spread: 3}, {sp: 'oak', x: 13, top: 8, spread: 3}], soil: [FLAT, FLAT, FLAT]},
  {id: 'gap', name: 'The Gap', note: 'The beech’s crown is a roof. Go round it.',
    x: 8, sp: 'oak', girth: 3, grown: [[8, 2]], roots: [[7, 1], [9, 1], [8, 1]], sugar: 24, seasons: 4, lights: [[11, 6]],
    trees: [{sp: 'beech', x: 6, top: 8, spread: 4}, {sp: 'birch', x: 14, top: 7}], soil: [FLAT, FLAT, FLAT]},
  {id: 'morning', name: 'Morning Window', note: 'This window only catches the low spring sun. Being there is not enough: be there in spring.',
    x: 6, sp: 'birch', girth: 3, grown: [[6, 2]], roots: [[5, 1], [7, 1]], sugar: 18, seasons: 4, lights: [[8, 5]],
    trees: [{sp: 'oak', x: 10, top: 9, spread: 3}, {sp: 'birch', x: 2, top: 6}], soil: [FLAT, FLAT, FLAT]},
  {id: 'prune', name: 'The Old Branch', note: 'You grew this branch when you were young. Is it still helping?',
    x: 9, sp: 'maple', girth: 3, grown: [[9, 2], [8, 3], [8, 4], [8, 5], [9, 6], [10, 6]], roots: [[8, 1], [10, 1], [9, 1]], sugar: 14, seasons: 5, lights: [[10, 4]],
    trees: [{sp: 'oak', x: 5, top: 8, spread: 3}, {sp: 'oak', x: 14, top: 8, spread: 3}], soil: [FLAT, FLAT, FLAT]},
  {id: 'fall', name: 'When the Beech Falls', note: 'The old beech is hollow and will fall after the first autumn. Its light will be yours, if you are ready.',
    x: 10, sp: 'beech', girth: 2, grown: [[10, 2]], roots: [[9, 1]], sugar: 26, seasons: 5, lights: [[7, 5]],
    trees: [{sp: 'beech', x: 6, top: 8, spread: 4, falls: 2}, {sp: 'pine', x: 14, top: 8, spread: 2}], soil: [FLAT, '......w............', FLAT]},
  {id: 'thirst', name: 'Under the Rocks', note: 'Your roots are ringed with rock. The water is on the far side of a gap.',
    x: 9, sp: 'pine', girth: 2, grown: [[8, 2], [10, 2], [7, 2], [11, 2]], roots: [], sugar: 22, seasons: 5, lights: [[9, 6]],
    trees: [{sp: 'pine', x: 4, top: 8, spread: 2}, {sp: 'pine', x: 14, top: 8, spread: 2}], soil: ['.......#...#.......', '......w##.##w......', '.......w.##........']},
  {id: 'two', name: 'Two Windows', note: 'Two windows, one season. Both leaves must be in the sun at the same time.',
    x: 9, sp: 'birch', girth: 2, grown: [[9, 2]], roots: [[8, 1], [10, 1]], sugar: 16, seasons: 5, lights: [[6, 5], [12, 5]],
    trees: [{sp: 'oak', x: 2, top: 8, spread: 3}, {sp: 'oak', x: 16, top: 8, spread: 3}], soil: [FLAT, '.......w...........', FLAT]},
  {id: 'balance', name: 'Counterweight', note: 'The light is a long way over. Whatever leans one way has to be paid back on the other.',
    x: 5, sp: 'oak', girth: 3, grown: [[5, 2], [5, 3]], roots: [[4, 1], [6, 1], [5, 1]], sugar: 12, seasons: 5, lights: [[10, 6]],
    trees: [{sp: 'oak', x: 13, top: 5, spread: 3}, {sp: 'pine', x: 1, top: 7}], soil: [FLAT, '..w................', FLAT]},
  {id: 'dry', name: 'Dry Ridge', note: 'In a dry summer plain earth gives nothing. Only the blue pockets last.',
    x: 10, sp: 'pine', girth: 2, grown: [[10, 2], [11, 2]], roots: [[10, 1]], sugar: 20, seasons: 5, lights: [[12, 7]], dry: true,
    trees: [{sp: 'pine', x: 6, top: 8, spread: 2}, {sp: 'birch', x: 15, top: 7}], soil: ['........#..#.......', '......w......#.....', '...........w.......']},
  {id: 'seed', name: 'From Seed', note: 'From a single leaf. Spend early sugar on what earns more.',
    x: 9, sp: 'oak', girth: 1, sugar: 26, seasons: 6, lights: [[8, 6]],
    trees: [{sp: 'oak', x: 4, top: 8, spread: 3}, {sp: 'hazel', x: 13, top: 3, spread: 2}], soil: [FLAT, '......w....w.......', FLAT]},
  {id: 'pines', name: 'Pine Wall', note: 'Pines are dark almost to the ground, but there are chinks.',
    x: 9, sp: 'pine', girth: 1, sugar: 34, seasons: 6, lights: [[7, 7], [11, 5]],
    trees: [{sp: 'pine', x: 5, top: 9, spread: 2}, {sp: 'pine', x: 13, top: 9, spread: 2}], soil: ['.......#...........', '..........w........', '.......w...........']},
  {id: 'forest', name: 'Old Forest', note: 'Two windows, dry summers and a beech that falls after the first autumn.',
    x: 7, sp: 'beech', girth: 1, sugar: 34, seasons: 6, lights: [[9, 6], [5, 6]], dry: true,
    trees: [{sp: 'beech', x: 11, top: 9, spread: 3, falls: 2}, {sp: 'oak', x: 2, top: 8, spread: 3}, {sp: 'pine', x: 16, top: 9, spread: 2}], soil: ['..........#........', '......w............', '.........w.........']},
];

// A random puzzle: a few full-grown trees, a young one of yours and one or two
// spots that the others leave lit only part of the year. The same seed always
// gives the same puzzle; null means the seed makes nothing worth playing. The
// sugar comes from the builder, which looks for the least that is enough.
export function wild(seed, sugar = 0) {
  let n = (seed * 2654435761) >>> 0;
  const random = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = list => list[(random() * list.length) | 0], between = (a, b) => a + ((random() * (b - a + 1)) | 0);
  const x = between(4, 14), trees = [], count = between(2, 4);
  for (let tries = 0; trees.length < count && tries < 40; tries++) {
    const sp = pick(['birch', 'pine', 'oak', 'oak', 'beech', 'hazel']), at = between(1, 17);
    if (Math.abs(at - x) < 3 || trees.some(t => Math.abs(t.x - at) < 3) || (sp === 'beech' && trees.some(t => t.sp === sp))) continue;
    const tree = {sp, x: at, top: sp === 'hazel' ? 3 : between(6, 9), spread: {birch: 1, pine: 2, hazel: 2}[sp] ?? between(2, 4)};
    if (sp === 'beech' && random() < .6) tree.falls = 2;
    trees.push(tree);
  }
  const girth = between(1, 3), kin = trees.map(t => t.sp).filter(sp => sp !== 'hazel');
  const level = {id: 'wild', seed, name: 'Wild Puzzle ' + seed, note: trees.some(t => t.falls) ? 'The old beech falls after the first autumn.' : 'Find the season when the light comes in.', x, sp: kin[seed % kin.length] ?? 'maple', girth,
    grown: [[], [], [[x, 2]], [[x, 2], [x, 3]]][girth], roots: [[], [], [[x, 1]], [[x, 1], [x - 1, 1], [x + 1, 1]]][girth], sugar, seasons: [0, 6, 5, 4][girth], dry: random() < .2, trees};
  const s = start({...level, lights: []}), wanted = random() < .35 ? 2 : 1, open = [];
  for (let c = 0; c < CELLS; c++) {
    const h = hOf(c), dx = Math.abs(xOf(c) - x), sun = [0, 1, 2].filter(k => isLit(s, c, k)).length;
    if (s.owner[c] < 0 && h >= 4 && h <= 8 && dx <= 5 && dx + h >= 6 && sun > 0 && sun < 3) open.push([xOf(c), h]);
  }
  if (open.length < 6) return null;
  level.lights = [pick(open)];
  if (wanted > 1) { const far = open.filter(([a]) => Math.abs(a - level.lights[0][0]) >= 3); if (!far.length) return null; level.lights.push(pick(far)); }
  level.soil = [0, 1, 2].map(d => Array.from({length: COLS}, (_, k) => {
    const r = random();
    if (Math.abs(k - x) < 2 || (!d && trees.some(t => t.x === k))) return '.';
    return r < .14 ? '#' : r < .16 + d * .06 ? 'w' : '.';
  }).join(''));
  return level;
}

// A puzzle ready to play: with its move target and a recorded solution.
export function playable(id, seed) {
  if (id !== 'wild') { const level = LEVELS.find(l => l.id === id); return level && {...level, ...SOLUTIONS[id]}; }
  const [n, sugar, par, solution] = WILD.find(w => w[0] === seed) ?? WILD[0];
  return {...wild(n, sugar), par, solution};
}
// A random puzzle other than the last few played.
export function pickWild(recent = [], random = Math.random) {
  const fresh = WILD.filter(w => !recent.includes(w[0])), list = fresh.length ? fresh : WILD;
  return list[(random() * list.length) | 0][0];
}

// Solutions are written as words: b9,4 a branch, r8,0 a root, p9,4 a cut at
// [column, height or depth], t the trunk and e the end of a season.
const LETTERS = {b: 'branch', r: 'root', p: 'prune', t: 'trunk', e: 'end'};
export const read = text => text.split(' ').map(word => { const [a, b] = word.slice(1).split(',').map(Number); return word.length > 1 ? {type: LETTERS[word[0]], at: b * COLS + a} : {type: LETTERS[word]}; });
export const write = actions => actions.map(({type, at}) => type[0] + (at === undefined ? '' : at % COLS + ',' + ((at / COLS) | 0))).join(' ');
