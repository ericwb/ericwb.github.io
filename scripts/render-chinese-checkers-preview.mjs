// Records the arcade cover and preview for Chinese Checkers from the game's own 3D table.
//   (cd dist && python3 -m http.server 8000) &   (skip if the arcade is already served there)
//   node scripts/render-chinese-checkers-preview.mjs /path/to/playwright-core
// Writes dist/chinese-checkers/cover.png (1200x600) and dist/previews/chinese-checkers.mp4 (800x400).
// Needs Google Chrome, and ffmpeg on PATH. Hard computer players with Math.random seeded.
import {createRequire} from 'node:module';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

const {chromium} = createRequire(import.meta.url)(process.argv[2] || 'playwright-core');
const FPS = 24, SECONDS = 15;
const frames = mkdtempSync(join(tmpdir(), 'chinese-checkers-'));
const browser = await chromium.launch({channel: 'chrome', args: ['--use-angle=metal', '--ignore-gpu-blocklist']});
try {
  const page = await browser.newPage({viewport: {width: 1200, height: 600}});
  await page.addInitScript(() => {
    let s = 41;
    Math.random = () => ((s = (Math.imul(s, 1103515245) + 12345) >>> 0) / 4294967296);
  });
  await page.goto('http://localhost:8000/chinese-checkers/');
  await page.evaluate(async () => {
    const {createScene} = await import('./scene.mjs?v=3d'), model = await import('./model.mjs');
    document.body.innerHTML = `<style>
      body{width:1200px;height:600px;overflow:hidden;padding:0;position:relative}
      canvas{position:absolute;left:548px;top:4px;width:640px;height:592px}
      h1{position:absolute;left:62px;top:182px;font-size:112px;line-height:.9}
      p{position:absolute;left:68px;top:408px;margin:0;font-size:20px;letter-spacing:4px;color:#e7cfc2}
    </style><h1>Chinese<br><i>Checkers</i></h1><p>HOP ACROSS THE STAR</p><canvas></canvas>`;
    const scene = createScene(document.querySelector('canvas'), {manual: true});
    // A three-player race, already well under way.
    let state = model.opening(3), move = null, clock = 0, flying = false;
    for (let i = 0; i < 33; i++) state = model.play(state, model.computerMove(state, 'hard'));
    scene.resize(640, 592, 1);
    const show = extra => scene.show(state, {focus: state.winner === -1 ? state.turn : -1, ...extra});
    show(); scene.step(0);
    // Each turn: a pause, the marble is chosen, then it rolls or hops.
    window.advance = async ms => {
      clock += ms;
      if (!flying && !move && clock > 150 && state.winner === -1) {
        move = model.computerMove(state, 'hard');
        show({selected: move.from, targets: model.movesFrom(state, move.from).map(m => m.to)});
      } else if (!flying && move && clock > 520) {
        flying = true;
        const step = move.path.length === 2 && model.neighbors[move.path[0]].includes(move.path[1]);
        show();
        scene.fly(move.path, !step).then(() => {
          state = model.play(state, move);
          move = null; flying = false; clock = 0;
          show();
        });
      }
      scene.step(ms);
    };
  });
  await page.screenshot({path: 'dist/chinese-checkers/cover.png'});
  for (let i = 0; i < FPS * SECONDS; i++) {
    await page.evaluate(ms => window.advance(ms), 1000 / FPS);
    await page.screenshot({path: join(frames, String(i).padStart(4, '0') + '.png')});
  }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', String(FPS), '-i', join(frames, '%04d.png'), '-vf', 'scale=800:400:flags=lanczos',
    '-c:v', 'libx264', '-crf', '22', '-preset', 'slow', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'dist/previews/chinese-checkers.mp4']);
} finally { await browser.close(); rmSync(frames, {recursive: true, force: true}); }
