import {FORESTS} from './forests.mjs?v=oldgrowth';

// The eight glades. x is the player's column and sp its species (looks only); soil rows run from the surface
// down: '.' earth, 'w' a water pocket, '#' rock. pace is how many things a
// neighbor may buy in a season. Every win also needs an old-growth trunk.
export const LEVELS = [
  {id: 'clearing', name: 'The Clearing', sp: 'maple', years: 7, x: 9, pace: 1, goal: {height: 6, sun: 22},
    note: 'Click a gold dot to grow a branch or a blue dot to grow a root. When your sugar is spent, end the season.',
    rivals: [{sp: 'birch', x: 14}],
    soil: ['...................', '......w.....w......', '..##....w.....##...']},
  {id: 'twins', name: 'Between Birches', sp: 'birch', years: 8, x: 9, pace: 1, goal: {height: 7, sun: 24},
    note: 'Birches race straight up. Their faint outlines show where they grow next: get there first.',
    rivals: [{sp: 'birch', x: 6}, {sp: 'birch', x: 13, age: 1}],
    soil: ['.....##............', '....w...##...w.....', '.......w....##..w..']},
  {id: 'hazel', name: 'Hazel Thicket', sp: 'birch', years: 8, x: 8, pace: 1, goal: {height: 7, sun: 34},
    note: 'Hazel crowds the ground quickly but never grows tall.',
    rivals: [{sp: 'hazel', x: 5, age: 1}, {sp: 'hazel', x: 12, age: 1}, {sp: 'birch', x: 16}],
    soil: ['.......#...........', '....w......#....w..', '..#.....w......#...']},
  {id: 'gap', name: 'The Gap', sp: 'beech', years: 8, x: 10, pace: 2, goal: {height: 8, sun: 32},
    note: 'The old beech is hollow. It will come down after the autumn of year 2, and everyone wants its place.',
    rivals: [{sp: 'beech', x: 7, top: 8, spread: 4, falls: 5}, {sp: 'pine', x: 14, age: 1}, {sp: 'birch', x: 3}],
    soil: ['...........#.......', '......#.w.....w....', '..w.....##..#......']},
  {id: 'dry', name: 'Dry Ridge', sp: 'pine', years: 9, x: 9, pace: 2, goal: {height: 8, sun: 28}, dry: true,
    note: 'Summers are dry: roots give half their water. Look for the deep pockets.',
    rivals: [{sp: 'pine', x: 4}, {sp: 'birch', x: 14, age: 1}],
    soil: ['......#...#........', '...#...#...#....#..', '..w...w..w..w...w..']},
  {id: 'oak', name: 'Beside the Oak', sp: 'oak', years: 9, x: 12, pace: 2, goal: {height: 8, sun: 42},
    note: 'An oak spreads wide and takes the light from everything below. Do not let it settle over you.',
    rivals: [{sp: 'oak', x: 7, age: 3}, {sp: 'hazel', x: 16, age: 1}],
    soil: ['.........##........', '.....w.......#..w..', '..........w#.......']},
  {id: 'pines', name: 'Pine Wall', sp: 'pine', years: 10, x: 9, pace: 2, goal: {height: 9, sun: 34},
    note: 'Pines on both sides. Balance your crown before every winter.',
    rivals: [{sp: 'pine', x: 5, age: 1}, {sp: 'pine', x: 14, age: 1}, {sp: 'birch', x: 17}],
    soil: ['.......#...........', '....w.....##....w..', '.......#w.....#....']},
  {id: 'forest', name: 'Old Forest', sp: 'beech', years: 10, x: 9, pace: 3, goal: {height: 9, sun: 40}, dry: true,
    note: 'Two old beeches, a hungry oak and dry summers. Bide your time in the shade.',
    rivals: [{sp: 'beech', x: 4, top: 9, spread: 3, falls: 8}, {sp: 'beech', x: 13, top: 8, spread: 3, falls: 5}, {sp: 'oak', x: 16, age: 2}, {sp: 'birch', x: 7}],
    soil: ['..........#........', '...w...#....#...w..', '......w...w...#....']},
];

// Every play grows a new forest from a glade: the same goal and neighbors, but
// a random mirror image, spacing, starting spot and soil. Wild glades also draw
// their neighbors and goal. The same seed always gives the same forest; null
// means the seed has no room for everyone.
export function forest(id, seed) {
  let n = (seed * 2654435761 + id.length * 977) >>> 0;
  const random = () => {
    n = (n + 0x6d2b79f5) >>> 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const pick = list => list[(random() * list.length) | 0], between = (a, b) => a + ((random() * (b - a + 1)) | 0);
  const free = (x, rivals, at) => at >= 1 && at <= 17 && Math.abs(at - x) >= 3 && rivals.every(r => Math.abs(r.x - at) >= 3);
  let x = 0, rivals = [], level;
  if (id === 'wild') {
    x = between(4, 14);
    const count = between(2, 4), beech = random() < .4;
    for (let tries = 0; rivals.length < count && tries < 60; tries++) {
      const at = between(1, 17), old = beech && !rivals.length;
      if (!free(x, rivals, at)) continue;
      rivals.push(old ? {sp: 'beech', x: at, top: between(7, 9), spread: between(2, 4), falls: 3 * between(1, 2) + 2}
        : {sp: pick(['birch', 'birch', 'pine', 'oak', 'hazel']), x: at, age: between(0, 2)});
    }
    const tall = between(6, 9), kin = rivals.map(r => r.sp).filter(sp => sp !== 'hazel');
    level = {id, name: 'Wild Glade ' + seed, sp: kin[seed % kin.length] ?? 'maple', years: tall > 7 ? 10 : 8, dry: random() < .25, pace: tall > 7 ? 2 : 1,
      goal: {height: tall, sun: 12 + tall * 2 + between(0, 6)}, note: 'Nobody planned this one. Read the light before you spend.'};
  } else {
    const base = LEVELS.find(l => l.id === id);
    for (let tries = 0; tries < 200 && rivals.length < base.rivals.length; tries++) {
      const side = random() < .5 ? -1 : 1;
      x = between(4, 14); rivals = [];
      for (const r of base.rivals) {
        const off = (r.x - base.x) * side, at = x + Math.sign(off) * Math.max(3, Math.abs(off) + between(-2, 2));
        if (!free(x, rivals, at)) break;
        rivals.push({...r, x: at});
      }
    }
    if (rivals.length < base.rivals.length) return null;
    level = {...base};
  }
  // Rocks and water pockets; the earth right beside the seedling is clear.
  const soil = [0, 1, 2].map(d => Array.from({length: 19}, (_, k) => {
    const r = random();
    if (!d && (Math.abs(k - x) < 2 || rivals.some(q => q.x === k))) return '.';
    return r < .1 ? '#' : r < .12 + d * .07 ? 'w' : '.';
  }).join(''));
  return {...level, seed, x, rivals, soil};
}

// A forest from the checked list, with star targets to suit it.
export function playable(id, seed) {
  const list = FORESTS[id], [chosen, best] = list?.find(f => f[0] === seed) ?? list?.[0] ?? [];
  return chosen ? {...forest(id, chosen), pars: [best + 2, best + 5]} : undefined;
}
export function pickForest(id, not = 0, random = Math.random) {
  const list = FORESTS[id].filter(f => f[0] !== not);
  return list[(random() * list.length) | 0][0];
}
