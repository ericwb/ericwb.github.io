// Records the arcade carousel preview and cover for Understory from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8000) &   (skip if the arcade is already served there)
//   node scripts/render-understory-preview.mjs /path/to/playwright-core [chrome-executable]
// Writes dist/understory/cover.png (1200x600) and dist/previews/understory.mp4 (960x480). Needs ffmpeg on PATH.
// Math.random is seeded, the page's clock is stepped by hand and a recorded solution is played. Every frame is the game's own draw().
import {createRequire} from 'node:module';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const {chromium} = require(process.argv[2] || 'playwright-core');
const executablePath = process.argv[3];
const FPS = 20, SECONDS = 10, SPEED = 1.7;

const browser = await chromium.launch(executablePath ? {executablePath} : {});
const page = await browser.newPage({viewport: {width: 1300, height: 1100}, deviceScaleFactor: 1.5});
await page.addInitScript(() => {
  let s = 20261224;
  Math.random = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
});
await page.goto('http://localhost:8000/understory/');
await page.waitForTimeout(500);
// Start a puzzle and hand its recorded solution to the recorder.
const setUp = id => page.evaluate(id => {
  const u = window.__understory, level = u.levelFrom(id);
  u.clock.manual = true;
  u.begin(level);
  window.__moves = u.read(level.solution);
  window.__pause = .8;
  u.tick(1);
}, id);
// The 2:1 window runs from just under the top of the sky into the soil.
const grab = (w, h, top) => page.evaluate(([w, h, top]) => {
  const c = document.getElementById('game'), k = c.width / 1200, out = document.createElement('canvas');
  out.width = w; out.height = h;
  const g = out.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(c, 0, top * k, 1200 * k, 600 * k, 0, 0, w, h);
  return out.toDataURL('image/png').split(',')[1];
}, [w, h, top]);

// The cover is a posed forest: every branch is grown with the game's own rules, with sugar to spare.
await page.evaluate(async () => {
  const u = window.__understory, m = await import('./model.mjs');
  const level = {...u.levelFrom('pines'), id: 'first', sp: 'maple', solution: '', dry: false, x: 9, sugar: 500, lights: [], trees: [{sp: 'pine', x: 3, top: 8, spread: 2}, {sp: 'birch', x: 14, top: 7}, {sp: 'oak', x: 17, top: 6, spread: 2}, {sp: 'hazel', x: 6, top: 3, spread: 1}],
    soil: ['...................', '......w....w.......', '...................']};
  let s = {...m.start(level), girth: 4};
  while (m.rootCount(s) < 13) s = m.act(s, level, {type: 'root', at: [...m.rootTargets(s, level).keys()].sort((a, b) => Math.abs(a % 19 - 9) - Math.abs(b % 19 - 9) || a - b)[0]});
  for (const [x, h] of [[9, 2], [9, 3], [8, 4], [10, 4], [7, 5], [9, 5], [11, 5], [6, 5], [8, 6], [10, 6], [12, 6], [7, 6], [9, 7], [11, 7], [8, 7], [10, 7], [12, 4]]) s = m.act(s, level, {type: 'branch', at: m.cell(x, h)}) || s;
  for (const h of [1, 2]) s.leaf[m.cell(9, h)] = 0;
  u.clock.manual = u.clock.clean = true;
  u.begin(level, s);
  u.tick(1);
  u.draw();
});
writeFileSync('dist/understory/cover.png', Buffer.from(await grab(1200, 600, 118), 'base64'));
await page.evaluate(() => { window.__understory.clock.clean = false; });

await setUp('fall');
const dir = mkdtempSync(join(tmpdir(), 'understory-'));
for (let i = 0; i < SECONDS * FPS; i++) {
  await page.evaluate(dt => {
    const u = window.__understory;
    if (!u.busy && (window.__pause -= dt) <= 0 && window.__moves.length) {
      const a = window.__moves.shift();
      window.__pause = .42;
      if (a.type === 'end') u.finishSeason(); else u.perform(a);
    }
    u.tick(dt);
  }, SPEED / FPS);
  await page.evaluate(() => window.__understory.draw());
  writeFileSync(join(dir, `f${String(i).padStart(4, '0')}.png`), Buffer.from(await grab(960, 480, 70), 'base64'));
}
await browser.close();
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(dir, 'f%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '25', '-preset', 'slow', '-movflags', '+faststart', '-an', 'dist/previews/understory.mp4']);
rmSync(dir, {recursive: true});
console.log('Wrote dist/understory/cover.png and dist/previews/understory.mp4');
