// Finds random forests for Understory that can be won and writes them to
// dist/understory/forests.mjs. Run after changing the rules or glades:
//   node scripts/build-understory-forests.mjs      (about a minute, using several processes)
// Each entry is [seed, quickest finish, winning style], so the test can replay the exact win.
import {writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {availableParallelism} from 'node:os';
import * as m from '../dist/understory/model.mjs?v=oldgrowth';
import {LEVELS, forest} from '../dist/understory/levels.mjs';
import {playOut, styleOf} from '../dist/understory/gardener.mjs';

const WANT = {wild: 48}, EACH = 24, STYLES = 24, PARTS = 3;

function beginnerWins(level, random) {
  const pick = list => list[(random() * list.length) | 0];
  let wins = 0;
  for (let game = 0; game < 12; game++) {
    let t = m.start(level);
    while (t.status === 'play') {
      for (let k = 0; k < 30; k++) {
        const roots = [...m.rootTargets(t, level).keys()], spots = [...m.branchTargets(t).keys()];
        const next = (random() < .5 && m.act(t, level, {type: 'trunk'})) || m.act(t, level, random() < .3 ? {type: 'root', at: pick(roots)} : {type: 'branch', at: pick(spots)});
        if (!next) break;
        t = next;
      }
      t = m.endSeason(t, level).state;
    }
    if (t.status === 'won') wins++;
  }
  return wins;
}

if (process.argv[2]) {
  const [id, part] = process.argv.slice(2), out = [], want = Math.ceil((WANT[id] ?? EACH) / PARTS);
  for (let seed = 1 + Number(part); out.length < want && seed < 600; seed += PARTS) {
    const level = forest(id, seed);
    if (!level) continue;
    let idle = m.start(level);
    while (idle.turn < level.years * 3) idle = {...m.endSeason(idle, level).state, status: 'play'};
    if (m.rootRoom(idle, level) < 17) continue;
    let n = seed;
    const random = () => (n = (Math.imul(n, 1664525) + 1013904223) >>> 0) / 4294967296;
    if (LEVELS.slice(0, 3).some(l => l.id === id) && beginnerWins(level, random) < 11) continue;
    let best = null, wins = 0;
    for (let k = 0; k < STYLES; k++) {
      const run = playOut(level, m.start(level), styleOf(k));
      if (run.state.status !== 'won') continue;
      wins++;
      if (!best || run.turns < best[1]) best = [seed, run.turns, k];
    }
    if (wins >= 4 && best[1] >= 3 && best[1] <= level.years * 3 - 5) out.push(best);
  }
  console.log(JSON.stringify(out));
} else {
  const self = fileURLToPath(import.meta.url), jobs = [...LEVELS.map(l => l.id), 'wild'].flatMap(id => Array.from({length: PARTS}, (_, part) => [id, part])), found = {};
  const work = async () => {
    for (let job; (job = jobs.shift());) await new Promise((done, fail) => execFile(process.execPath, [self, ...job.map(String)], (error, text) => {
      if (error) return fail(error);
      (found[job[0]] ??= []).push(...JSON.parse(text));
      done();
    }));
  };
  await Promise.all(Array.from({length: Math.max(1, availableParallelism() - 2)}, work));
  const lines = [...LEVELS.map(l => l.id), 'wild'].map(id => `  ${id}: ${JSON.stringify(found[id].sort((a, b) => a[0] - b[0])).replaceAll(',', ', ')},`);
  writeFileSync(new URL('../dist/understory/forests.mjs', import.meta.url), `// Written by scripts/build-understory-forests.mjs: forests known to be winnable,\n// as [seed, quickest finish in seasons, winning gardener style].\nexport const FORESTS = {\n${lines.join('\n')}\n};\n`);
  for (const id in found) console.log(id, found[id].length, 'quickest', Math.min(...found[id].map(f => f[1])), 'slowest', Math.max(...found[id].map(f => f[1])));
}
