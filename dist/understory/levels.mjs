// The eight glades. x is the player's column; soil rows run from the surface
// down: '.' earth, 'w' a water pocket, '#' rock. pars: finish within this many
// seasons for three stars or two (the gardener's best is about two quicker).
export const LEVELS = [
  {id: 'clearing', name: 'The Clearing', years: 4, x: 9, pars: [6, 8], goal: {height: 4, sun: 18},
    note: 'Click a gold dot to grow a branch or a blue dot to grow a root. When your sugar is spent, end the season.',
    rivals: [{sp: 'birch', x: 14}],
    soil: ['...................', '......w.....w......', '..##....w.....##...']},
  {id: 'twins', name: 'Between Birches', years: 5, x: 9, pars: [10, 12], goal: {height: 6, sun: 20},
    note: 'Birches race straight up. Their faint outlines show where they grow next: get there first.',
    rivals: [{sp: 'birch', x: 6, age: 2}, {sp: 'birch', x: 13, age: 3}],
    soil: ['.....##............', '....w...##...w.....', '.......w....##..w..']},
  {id: 'hazel', name: 'Hazel Thicket', years: 5, x: 8, pars: [10, 12], goal: {height: 7, sun: 32},
    note: 'Hazel crowds the ground quickly but never grows tall.',
    rivals: [{sp: 'hazel', x: 5, age: 4}, {sp: 'hazel', x: 12, age: 5}, {sp: 'birch', x: 16, age: 3}],
    soil: ['.......#.#.........', '....w......#....w..', '..#....#w......#...']},
  {id: 'gap', name: 'The Gap', years: 6, x: 10, pars: [14, 16], goal: {height: 7, sun: 28},
    note: 'The old beech is hollow. It will come down after the autumn of year 2, and everyone wants its place.',
    rivals: [{sp: 'beech', x: 7, top: 8, spread: 4, falls: 5}, {sp: 'pine', x: 14, age: 4}, {sp: 'birch', x: 3, age: 2}],
    soil: ['...........#.......', '......#.w.....w....', '..w.....##..#......']},
  {id: 'dry', name: 'Dry Ridge', years: 6, x: 9, pars: [11, 14], goal: {height: 7, sun: 24}, dry: true,
    note: 'Summers are dry: roots give half their water. Look for the deep pockets.',
    rivals: [{sp: 'pine', x: 4, age: 2}, {sp: 'birch', x: 14, age: 3}],
    soil: ['......#...#........', '...#...#...#....#..', '..w...w..w..w...w..']},
  {id: 'oak', name: 'Beside the Oak', years: 6, x: 12, pars: [12, 15], goal: {height: 8, sun: 40},
    note: 'An oak spreads wide and takes the light from everything below. Do not let it settle over you.',
    rivals: [{sp: 'oak', x: 7, age: 8}, {sp: 'hazel', x: 16, age: 3}],
    soil: ['.........##........', '.....w.......#..w..', '..........w#.......']},
  {id: 'pines', name: 'Pine Wall', years: 8, x: 9, pars: [16, 20], goal: {height: 9, sun: 28},
    note: 'Pines on both sides, already well up. Balance your crown before every winter.',
    rivals: [{sp: 'pine', x: 5, age: 4}, {sp: 'pine', x: 14, age: 4}, {sp: 'birch', x: 17, age: 2}],
    soil: ['.......#...........', '....w.....##....w..', '.......#w.....#....']},
  {id: 'forest', name: 'Old Forest', years: 8, x: 9, pars: [20, 22], goal: {height: 9, sun: 38}, dry: true,
    note: 'Two old beeches, a hungry oak and dry summers. Bide your time in the shade.',
    rivals: [{sp: 'beech', x: 4, top: 9, spread: 3, falls: 8}, {sp: 'beech', x: 13, top: 8, spread: 3, falls: 5}, {sp: 'oak', x: 16, age: 4}, {sp: 'birch', x: 7, age: 1}],
    soil: ['..........#........', '...w...#....#...w..', '......w...w...#....']},
];

// Seeds the gardener has won, with its quickest finish in seasons (checked by
// tests/understory.mjs), so every wild glade on offer can be won.
export const WILD = [[1, 8], [2, 6], [5, 6], [7, 8], [8, 6], [10, 7], [11, 11], [12, 6], [13, 12], [14, 7], [15, 8], [17, 10], [19, 6], [20, 11], [21, 6], [22, 9],
  [24, 9], [25, 8], [26, 7], [27, 8], [31, 9], [32, 10], [33, 12], [35, 7], [36, 9], [37, 7], [38, 16], [39, 7], [40, 10], [41, 8], [44, 8], [45, 6],
  [46, 8], [49, 7], [50, 9], [51, 7], [52, 7], [53, 8], [55, 6], [56, 10], [58, 9], [60, 9], [62, 6], [63, 12], [64, 7], [66, 11], [68, 8], [69, 9],
  [70, 7], [71, 7], [72, 8], [73, 8], [74, 6], [76, 8], [77, 10], [78, 10], [80, 11], [81, 14], [83, 8], [84, 7], [85, 13], [86, 10], [87, 9], [88, 7]];

// A wild glade grown from a seed: random neighbours, soil and goal.
export function wildGlade(seed) {
  let n = (seed * 2654435761) >>> 0;
  const random = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = list => list[(random() * list.length) | 0], between = (a, b) => a + ((random() * (b - a + 1)) | 0);
  const x = between(6, 12), rivals = [], count = between(2, 4), beech = random() < .4;
  for (let tries = 0; rivals.length < count && tries < 60; tries++) {
    const at = between(1, 17), old = beech && !rivals.length;
    if (Math.abs(at - x) < 3 || rivals.some(r => Math.abs(r.x - at) < 3)) continue;
    rivals.push(old ? {sp: 'beech', x: at, top: between(7, 9), spread: between(2, 4), falls: 3 * between(1, 2) + 2}
      : {sp: pick(['birch', 'birch', 'pine', 'oak', 'hazel']), x: at, age: between(0, 4)});
  }
  const soil = [0, 1, 2].map(d => Array.from({length: 19}, (_, k) => {
    const r = random();
    return !d && k === x ? '.' : r < .1 ? '#' : r < .1 + d * .08 ? 'w' : '.';
  }).join(''));
  const tall = between(5, 9), best = WILD.find(w => w[0] === seed)?.[1] ?? 10;
  return {id: 'wild', seed, name: 'Wild Glade ' + seed, years: tall > 7 ? 8 : 6, x, dry: random() < .25,
    goal: {height: tall, sun: 12 + tall * 2 + between(0, 6)}, rivals, soil, pars: [best + 2, best + 4], note: 'Nobody planned this one. Read the light before you spend.'};
}
