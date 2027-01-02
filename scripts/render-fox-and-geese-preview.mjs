// Records the arcade cover and preview for Fox and Geese from the game's own 3D table.
//   (cd dist && python3 -m http.server 8000) &   (skip if the arcade is already served there)
//   node scripts/render-fox-and-geese-preview.mjs /path/to/playwright-core
// Writes dist/fox-and-geese/cover.png (1200x600) and dist/previews/fox-and-geese.mp4 (800x400).
// Needs Google Chrome, and ffmpeg on PATH. The computer plays both sides with Math.random seeded.
import {createRequire} from 'node:module';
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

const {chromium} = createRequire(import.meta.url)(process.argv[2] || 'playwright-core');
const FPS = 24, SECONDS = 15;
const frames = mkdtempSync(join(tmpdir(),'fox-geese-'));
const browser = await chromium.launch({channel:'chrome'});
try {
  const page = await browser.newPage({viewport:{width:1200,height:600}});
  await page.addInitScript(() => {
    let s = 41;
    Math.random = () => ((s = (Math.imul(s,1103515245)+12345) >>> 0) / 4294967296);
  });
  await page.goto('http://localhost:8000/fox-and-geese/');
  await page.evaluate(async () => {
    const {createScene} = await import('./scene.mjs?v=3d'), model = await import('./model.mjs');
    document.body.innerHTML = `<style>
      body{width:1200px;height:600px;overflow:hidden;padding:0;position:relative}
      canvas{position:absolute;left:448px;top:8px;width:744px;height:584px}
      h1{position:absolute;left:54px;top:182px;font-size:118px;line-height:.9}
      p{position:absolute;left:60px;top:408px;margin:0;font-size:20px;letter-spacing:4px;color:#eedbb2}
    </style><h1>Fox <i>and</i><br>Geese</h1><p></p><canvas></canvas>`;
    const scene = createScene(document.querySelector('canvas'),{manual:true});
    let state = model.opening(), move = null, clock = 0;
    const label = () => { document.querySelector('p').textContent = state.turn === 'geese' ? 'GEESE TO MOVE' : 'FOX TO MOVE'; };
    scene.resize(744,584,1);
    scene.show({...state,fresh:true}); label(); scene.step(0);
    // Each turn: a pause, the piece is chosen, then it hops.
    window.advance = ms => {
      clock += ms;
      if (!move && clock > 250 && !model.outcome(state)) {
        move = model.computerMove(state);
        scene.show(state,{selected:move.from,targets:model.moves(state).filter(m => m.from === move.from).map(m => m.to)});
      } else if (move && clock > 700) {
        state = model.play(state,move);
        scene.show(state,{move}); label();
        move = null; clock = -450;
      }
      scene.step(ms);
    };
  });
  await page.screenshot({path:'dist/fox-and-geese/cover.png'});
  for (let i=0;i<FPS*SECONDS;i++) {
    await page.evaluate(ms => window.advance(ms),1000/FPS);
    await page.screenshot({path:join(frames,String(i).padStart(4,'0')+'.png')});
  }
  execFileSync('ffmpeg',['-loglevel','error','-y','-framerate',String(FPS),'-i',join(frames,'%04d.png'),'-vf','scale=800:400:flags=lanczos',
    '-c:v','libx264','-crf','22','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart','dist/previews/fox-and-geese.mp4']);
} finally { await browser.close(); rmSync(frames,{recursive:true,force:true}); }
