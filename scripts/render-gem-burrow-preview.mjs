// Records the arcade carousel preview and cover for Gem Burrow from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8765) &
//   node scripts/render-gem-burrow-preview.mjs /path/to/playwright-core [chrome-executable]
// Writes dist/gem-burrow/cover.png (1200x600) and dist/previews/gem-burrow.mp4 (960x480). Needs ffmpeg on PATH.
// Math.random is seeded, the page's own loop is switched to manual stepping, and a scripted player digs toward the nearest gem,
// sparks crawlers lined up in its tunnel and backs away from close ones. Every frame is the game's own draw().
import {createRequire} from 'node:module';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

const require = createRequire(import.meta.url);
const {chromium} = require(process.argv[2] || 'playwright-core');
const executablePath = process.argv[3];
const URL = 'http://127.0.0.1:8765/gem-burrow/';
const FPS = 20, WARMUP = 3.5, SECONDS = 8;

const browser = await chromium.launch(executablePath ? {executablePath} : {});
const page = await browser.newPage({viewport: {width: 760, height: 900}, deviceScaleFactor: 2});
await page.addInitScript(() => {
  let s = 20261220;
  Math.random = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296);
});
await page.goto(URL);
await page.evaluate(() => document.fonts.ready);
await page.waitForTimeout(300);

await page.evaluate(({FPS, WARMUP}) => {
  const g = window.__gemBurrow, W = 15, H = 10, DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  g.newGame();
  const G = g.G;
  G.mode = 'play';
  g.manual = true; // the page's own loop only redraws; frames advance below
  const chestAt = (x, y) => G.chests.some(c => c.s !== 'gold' && Math.abs(c.x - x) < 0.99 && Math.abs(c.y - y) < 0.99);
  function steer() {
    const p = G.p, px = Math.round(p.x), py = Math.round(p.y);
    g.held.length = 0;
    if (G.mode !== 'play') return;
    for (const e of G.enemies) {
      const aligned = (Math.round(e.y) === py && Math.sign(e.x - p.x) === DX[p.face] && DY[p.face] === 0) ||
        (Math.round(e.x) === px && Math.sign(e.y - p.y) === DY[p.face] && DX[p.face] === 0);
      if (aligned && G.charge <= 0) g.fire();
    }
    const near = G.enemies.find(e => Math.abs(e.x - p.x) + Math.abs(e.y - p.y) < 2.2);
    // Breadth-first search to the nearest gem, through dirt or tunnel but not through chests or crawlers.
    const prev = new Int16Array(W * H).fill(-1), q = [py * W + px];
    prev[q[0]] = q[0];
    let goal = -1;
    for (let i = 0; i < q.length && goal < 0; i++) {
      const c = q[i], x = c % W, y = (c / W) | 0;
      for (let d = 0; d < 4; d++) {
        const nx = x + DX[d], ny = y + DY[d], n = ny * W + nx;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || prev[n] >= 0 || chestAt(nx, ny)) continue;
        if (G.enemies.some(e => Math.abs(e.x - nx) + Math.abs(e.y - ny) < 1.2)) continue;
        prev[n] = c; q.push(n);
        if (G.gem[n]) { goal = n; break; }
      }
    }
    let dir = -1;
    if (near) {
      let best = -1;
      for (let d = 0; d < 4; d++) {
        const nx = px + DX[d], ny = py + DY[d];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H || chestAt(nx, ny)) continue;
        const s = Math.abs(nx - near.x) + Math.abs(ny - near.y);
        if (s > best) { best = s; dir = d; }
      }
    } else if (goal >= 0) {
      let c = goal;
      while (prev[c] !== py * W + px) c = prev[c];
      const nx = c % W, ny = (c / W) | 0;
      dir = DX.findIndex((dx, d) => dx === nx - px && DY[d] === ny - py);
    }
    if (dir >= 0) g.held.push(dir);
  }
  window.__step = () => { steer(); g.update(1 / FPS); g.draw(); };
  for (let i = 0; i < WARMUP * FPS; i++) window.__step();
}, {FPS, WARMUP});

const frame = (w, h) => page.evaluate(({w, h}) => {
  const cv = document.getElementById('game'), k = cv.width / 600, out = document.createElement('canvas');
  out.width = w; out.height = h;
  // The 2:1 window skips the score bar and centres rows 1 to 9 of the burrow.
  out.getContext('2d').drawImage(cv, 0, 94 * k, 600 * k, 300 * k, 0, 0, w, h);
  const G = window.__gemBurrow.G;
  const inView = (x, y) => x > 1.5 && x < 12.5 && y > 1.8 && y < 7.6;
  const busy = G.mode !== 'play' || !inView(G.p.x, G.p.y) ? -9 :
    G.enemies.filter(e => inView(e.x, e.y)).length * 2 + (G.spark ? 1 : 0) + G.chests.filter(c => c.s === 'wobble' || c.s === 'fall' || c.s === 'gold').length;
  return {png: out.toDataURL('image/png').split(',')[1], busy};
}, {w, h});

const dir = mkdtempSync(join(tmpdir(), 'gem-burrow-'));
let cover = null;
for (let i = 0; i < SECONDS * FPS; i++) {
  await page.evaluate(() => window.__step());
  const f = await frame(960, 480);
  writeFileSync(join(dir, `f${String(i).padStart(4, '0')}.png`), Buffer.from(f.png, 'base64'));
  if (!cover || f.busy > cover.busy) cover = {busy: f.busy, png: (await frame(1200, 600)).png};
}
writeFileSync('dist/gem-burrow/cover.png', Buffer.from(cover.png, 'base64'));
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', join(dir, 'f%04d.png'),
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '24', '-movflags', '+faststart', 'dist/previews/gem-burrow.mp4']);
rmSync(dir, {recursive: true, force: true});
await browser.close();
console.log(`Wrote dist/gem-burrow/cover.png (busiest frame: ${cover.busy}) and dist/previews/gem-burrow.mp4`);
