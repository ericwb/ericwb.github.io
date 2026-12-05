// Records the arcade carousel attract demo and cover for Frogs & Flies from the real game in headless Chrome.
//   node scripts/render-frogs-and-flies-preview.mjs /path/to/playwright-core /tmp/frames [chrome-executable]
//   ffmpeg -framerate 16 -i /tmp/frames/%04d.png -vf "crop=ih*2:ih,scale=960:480:flags=lanczos" -c:v libx264 \
//     -preset slow -crf 27 -pix_fmt yuv420p -movflags +faststart dist/previews/frogs-and-flies.mp4
// It also writes /tmp/frames/cover.png (1200x600): copy it to dist/assets/frogs-and-flies-cover.png.
// The page runs on a seeded Math.random and a stepped clock, and the CPU logic plays both frogs at Hard.
// Seeds are searched for a 6.5s window with jumps, tongue strikes and catches by both frogs and no
// predator ending. Frames show the whole pond (no HUD; it is HTML over the canvas) at 16 fps.
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import path from 'node:path';

const require = createRequire(import.meta.url);
const {chromium} = require(process.argv[2] || 'playwright-core');
const out = process.argv[3] || 'preview-frames', executablePath = process.argv[4];
const FPS = 16, SECONDS = 6.5, STEPS = 3, DT = 1 / (FPS * STEPS), WARMUP = 2.5;
const url = pathToFileURL(path.resolve('dist/frogs-and-flies.html')).href;

const browser = await chromium.launch(executablePath ? {executablePath} : {});
const page = await browser.newPage({viewport: {width: 1320, height: 900}, deviceScaleFactor: 2});
page.on('pageerror', e => console.error('page error:', e.message));
await page.addInitScript(() => {
  // xorshift32 seeded from ?seed=, plus a clock that only moves when the recorder steps it.
  let s = (+new URLSearchParams(location.search).get('seed') || 1) >>> 0;
  Math.random = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  // Both the modern and classic games run frame loops, so keep every pending callback.
  let now = 0, pending = [];
  performance.now = () => now;
  window.requestAnimationFrame = f => { pending.push(f); return pending.length; };
  window.__clock = dt => { now += dt * 1000; const run = pending; pending = []; for (const f of run) f(now); };
});

async function load(seed) {
  await page.goto(`${url}?seed=${seed}`);
  await page.evaluate(() => {
    document.getElementById('sound').click();
    document.getElementById('mode').value = 'cpu';
    document.getElementById('difficulty').value = 'hard';
    document.getElementById('start').click();
    // The CPU brain drives the green frog through the same keys a player would press.
    window.__tick = dt => {
      keys.clear();
      if (state === 'playing') {
        const k = cpuControls(frogs[0], dt);
        for (const [on, code] of [[k.left, 'ArrowLeft'], [k.right, 'ArrowRight'], [k.jump, 'ArrowUp'], [k.fire, 'Space'], [k.brace, 'ArrowDown']]) if (on) keys.add(code);
      }
      window.__clock(dt);
    };
    window.__run = (seconds, dt) => {
      const stats = {catches: [0, 0], jumps: 0, strikes: 0, water: 0, ended: false};
      const before = frogs.map(f => ({score: f.score, ground: f.ground, tongue: f.tongue}));
      for (let t = 0; t < seconds; t += dt) {
        window.__tick(dt);
        frogs.forEach((f, i) => {
          if (f.score > before[i].score) stats.catches[i]++;
          if (before[i].ground && !f.ground && !f.recovery) stats.jumps++;
          if (before[i].tongue <= 0 && f.tongue > 0) stats.strikes++;
          before[i] = {score: f.score, ground: f.ground, tongue: f.tongue};
        });
        if (frogs.some(f => f.recovery)) stats.water += dt;
        if (state !== 'playing') stats.ended = true;
      }
      return stats;
    };
  });
}

// Score each seed: catches by both frogs and leaps count for it, time spent swimming counts against.
// SEED=n skips the search (seed 20 was chosen for the current preview).
let chosen = process.env.SEED ? {seed: +process.env.SEED, stats: 'given'} : null;
for (let seed = 1; !process.env.SEED && seed <= (+process.env.SEEDS || 40); seed++) {
  await load(seed);
  await page.evaluate(([w, dt]) => window.__run(w, dt), [WARMUP, DT]);
  const stats = await page.evaluate(([s, dt]) => window.__run(s, dt), [SECONDS, DT]);
  if (stats.ended || !stats.catches[0] || !stats.catches[1]) continue;
  const score = 3 * (stats.catches[0] + stats.catches[1]) + Math.min(stats.jumps, 5) + stats.strikes - 4 * stats.water;
  if (process.env.DEBUG) console.log(seed, score.toFixed(1), JSON.stringify(stats));
  if (!chosen || score > chosen.score) chosen = {seed, score, stats};
}
if (!chosen) throw new Error('no seed produced a clip with catches by both frogs');
console.log('seed', chosen.seed, JSON.stringify(chosen.stats));

await mkdir(out, {recursive: true});
await load(chosen.seed);
await page.evaluate(([w, dt]) => window.__run(w, dt), [WARMUP, DT]);
for (let i = 0; i < FPS * SECONDS; i++) {
  const png = await page.evaluate(([steps, dt]) => {
    for (let k = 0; k < steps; k++) window.__tick(dt);
    return canvas.toDataURL('image/png');
  }, [STEPS, DT]);
  const file = path.join(out, String(i + 1).padStart(4, '0') + '.png');
  await writeFile(file, Buffer.from(png.split(',')[1], 'base64'));
}

// Cover: a staged moment matching the card's alt text. The green frog leaps from the left pad and
// catches a fly at the top of its jump while the brown frog waits on the right pad. The crop keeps
// canvas x 100-1100, y 66-566 (2:1) so the frogs read at card size.
await load(chosen.seed);
const cover = await page.evaluate(dt => {
  // Hand the brown frog to an idle second player so it stays on its pad.
  duo = true; flies.length = 0;
  Object.assign(frogs[0], {x: 255, dir: 1});
  Object.assign(frogs[1], {x: 960, dir: -1});
  for (let i = 0; i < 40; i++) { keys.clear(); window.__clock(dt); }
  // Run a few steps first so the leap leaves the pad at speed (legs trailing, not a straight-up jump),
  // then hop right off the pad and strike at a fly placed on the tongue's path near the apex.
  for (let i = 0; i < 8; i++) { keys.clear(); keys.add('ArrowRight'); window.__clock(dt); }
  for (let i = 0; i < 200 && (frogs[0].ground || frogs[0].vy < -120); i++) { keys.clear(); keys.add('ArrowUp'); keys.add('ArrowRight'); window.__clock(dt); }
  spawn(); const fly = flies[flies.length - 1], m = mouthPosition(frogs[0]);
  Object.assign(fly, {x: m.x + Math.cos(TONGUE_ANGLE) * 92, y: m.y - Math.sin(TONGUE_ANGLE) * 92, vx: 0, vy: 0, gold: false, moth: false, dragon: false, mosquito: false});
  keys.clear(); keys.add('Space'); window.__clock(dt); keys.clear();
  for (let i = 0; i < 4; i++) window.__clock(dt);
  const k = canvas.width / 1200;
  const crop = document.createElement('canvas'); crop.width = 1200; crop.height = 600;
  crop.getContext('2d').drawImage(canvas, 100 * k, 66 * k, 1000 * k, 500 * k, 0, 0, 1200, 600);
  return crop.toDataURL('image/png');
}, DT);
await writeFile(path.join(out, 'cover.png'), Buffer.from(cover.split(',')[1], 'base64'));
console.log('cover', path.join(out, 'cover.png'));
await browser.close();
