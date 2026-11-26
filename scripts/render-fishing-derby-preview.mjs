// Records the arcade carousel attract demo for Fishing Derby from the real game code.
//   node scripts/render-fishing-derby-preview.mjs /path/to/@napi-rs/canvas/index.js /tmp/frames
//   ffmpeg -framerate 16 -i /tmp/frames/%04d.png -vf scale=960:480 -c:v libx264 -preset slow \
//     -crf 27 -pix_fmt yuv420p -movflags +faststart dist/previews/fishing-derby.mp4
// Two CPU anglers play a seeded derby. The clip window is chosen so that a fish is landed in it,
// the blue marlin cruises along the seabed and the crab walks the bottom. Frames show game rows
// 138-738 (hat tops to seabed, no HUD) at 16 fps, the same as the other previews.
import {createRequire} from 'node:module';
import {mkdir, writeFile} from 'node:fs/promises';
import {createGame, step, cpuInput, W} from '../dist/fishing-derby/model.mjs';
import {render} from '../dist/fishing-derby/art.mjs';

const require = createRequire(import.meta.url);
const {createCanvas} = require(process.argv[2] || '@napi-rs/canvas');
const out = process.argv[3] || 'preview-frames';
const FPS = 16, SECONDS = 6.5, DT = 1 / 120, WARMUP = 24, TOP = 138;

function play(seed, seconds, onTick) {
  const g = createGame({seed, mode: 'cpu', difficulty: 'normal'});
  for (let t = 0; t < seconds; t += DT) {
    step(g, DT, [cpuInput(g, g.players[0], 'normal'), {}]);
    onTick?.(g, t);
  }
  return g;
}

// Find a seed whose window [WARMUP, WARMUP+SECONDS] lands a fish about halfway through,
// with a hook earlier in the clip, so the demo shows a full catch.
function findSeed() {
  for (let seed = 1; seed < 400; seed++) {
    let land = null, hook = false;
    play(seed, WARMUP + SECONDS, (g, t) => {
      if (t < WARMUP) return;
      for (const e of g.events) {
        if (e.type === 'hook' && t < WARMUP + 2.5) hook = true;
        if (e.type === 'land' && land === null && !e.trophy) land = t - WARMUP;
      }
    });
    if (hook && land !== null && land > 2.6 && land < 4.8) return seed;
  }
  throw new Error('No seed produced a catch in the clip window');
}

// Visual effects the live page adds on top of the model (splash, bubbles and +LB banners).
function spawnEffects(g, effects, rand) {
  for (const e of g.events) {
    if (!['hook', 'land', 'steal', 'snap'].includes(e.type)) continue;
    const p = g.players[e.player ?? 0], x = e.x ?? p.x, y = e.y ?? p.y, land = e.type === 'land';
    for (let i = 0; i < (land ? 20 : 9); i++) {
      const life = .6 + rand() * .5;
      effects.push({kind: land ? 'drop' : 'bubble', x, y, vx: (rand() - .5) * (land ? 200 : 65), vy: land ? -60 - rand() * 150 : -30 - rand() * 55, r: 1.5 + rand() * 2, life, duration: life});
    }
  }
}

const seed = findSeed();
const g = play(seed, WARMUP);
// Bring the marlin on from the left and keep the shark in view; place the crab mid-seabed.
const marlin = g.fish.find(f => f.kind === 'marlin'), tuna = g.fish.find(f => f.kind === 'tuna');
Object.assign(tuna, {state: 'waiting', wait: 999});
Object.assign(marlin, {state: 'free', origin: 1, dir: 1, x: 170, age: 0});
Object.assign(g.crab, {x: 395, dir: -1, pause: 0});
if (g.shark.x < 150 || g.shark.x > W - 150) Object.assign(g.shark, {x: 520, vx: 90, targetV: 90});

await mkdir(out, {recursive: true});
const full = createCanvas(1200, 800), frame = createCanvas(1200, 600), fc = frame.getContext('2d');
let effects = [], frameNo = 0, acc = 0, rs = 7;
const rand = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
for (let t = 0; t < SECONDS; t += DT) {
  step(g, DT, [cpuInput(g, g.players[0], 'normal'), {}]);
  if (marlin.state === 'waiting') marlin.wait = 999; // one marlin pass per clip
  // Keep the crab where the seabed rises highest, so it stays inside the frame.
  if (g.crab.x < 290) g.crab.dir = 1; else if (g.crab.x > 400) g.crab.dir = -1;
  spawnEffects(g, effects, rand);
  for (const e of effects) { e.life -= DT; e.x += e.vx * DT; e.y += e.vy * DT; if (e.kind === 'drop') e.vy += 280 * DT; }
  effects = effects.filter(e => e.life > 0);
  acc += DT;
  if (acc >= 1 / FPS - 1e-9) {
    acc -= 1 / FPS;
    render(full.getContext('2d'), g, {effects, showHud: false});
    fc.drawImage(full, 0, -TOP);
    await writeFile(`${out}/${String(frameNo++).padStart(4, '0')}.png`, frame.toBuffer('image/png'));
  }
}
console.log(`seed ${seed}: ${frameNo} frames → ${out}`);
