// Solves every Understory puzzle, finds random ones worth playing and writes
// dist/understory/solutions.mjs. Run after changing the rules or a puzzle:
//   node scripts/build-understory-solutions.mjs      (about a minute, using several processes)
import {writeFileSync} from 'node:fs';
import {execFile} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {availableParallelism} from 'node:os';
import {start} from '../dist/understory/model.mjs?v=puzzle';
import {LEVELS, wild, write} from '../dist/understory/levels.mjs';
import {best} from '../dist/understory/gardener.mjs';

const PARTS = 18, EACH = 25000; // slices of random seeds, and milliseconds for each
const [kind, arg] = process.argv.slice(2);
if (kind === 'level') {
  // Several widths, because a wider search can still miss what a narrow one meets.
  let run = null;
  const level = LEVELS.find(l => l.id === arg);
  for (const width of [20, 60, 140, 260]) { const r = best(level, start(level), {width, limit: run ? run.moves - 1 : 40}); if (r) run = r; }
  if (!run) throw new Error(`No solution found for ${arg}`);
  console.log(JSON.stringify({par: run.moves, solution: write(run.actions)}));
} else if (kind === 'wild') {
  const out = [], stop = Date.now() + EACH;
  for (let seed = 1 + Number(arg); Date.now() < stop && out.length < 4; seed += PARTS) {
    const base = wild(seed);
    if (!base) continue;
    let level, run = null;
    for (let sugar = 6; sugar <= 42 && !run; sugar += 4) { level = {...base, sugar}; run = best(level, start(level), {width: 12, limit: 18}); }
    if (!run) continue;
    // Worth playing: long enough, and the obvious moves are not the best ones.
    const hasty = best(level, start(level), {width: 1});
    if (run.moves < 7 || (hasty && hasty.moves <= run.moves)) continue;
    for (const width of [30, 80]) { const r = best(level, start(level), {width, limit: run.moves - 1}); if (r) run = r; }
    if (run.moves >= 7) out.push([seed, level.sugar, run.moves, write(run.actions)]);
  }
  console.log(JSON.stringify(out));
} else {
  const self = fileURLToPath(import.meta.url), jobs = [...LEVELS.map(l => ['level', l.id]), ...Array.from({length: PARTS}, (_, k) => ['wild', k])], solutions = {}, found = [];
  const work = async () => {
    for (let job; (job = jobs.shift());) await new Promise((done, fail) => execFile(process.execPath, [self, ...job.map(String)], (error, text) => {
      if (error) return fail(error);
      if (job[0] === 'level') solutions[job[1]] = JSON.parse(text); else found.push(...JSON.parse(text));
      done();
    }));
  };
  await Promise.all(Array.from({length: Math.max(1, availableParallelism() - 2)}, work));
  found.sort((a, b) => a[2] - b[2] || a[0] - b[0]);
  writeFileSync(new URL('../dist/understory/solutions.mjs', import.meta.url), `// Written by scripts/build-understory-solutions.mjs. par is the fewest moves the\n// gardener found; levels.mjs explains how solutions are written.\nexport const SOLUTIONS = {\n${LEVELS.map(l => `  ${l.id}: {par: ${solutions[l.id].par}, solution: '${solutions[l.id].solution}'},`).join('\n')}\n};\n// Random puzzles: [seed, sugar, par, solution], shortest first.\nexport const WILD = [\n${found.map(([a, b, c, d]) => `  [${a}, ${b}, ${c}, '${d}'],`).join('\n')}\n];\n`);
  console.log(LEVELS.map(l => `${l.id} ${solutions[l.id].par}`).join(', '), '| wild', found.length, 'par', found[0]?.[2], 'to', found.at(-1)?.[2]);
}
