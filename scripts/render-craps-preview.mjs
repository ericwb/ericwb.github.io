// Records the arcade carousel preview and cover for Craps from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8765) &
//   node scripts/render-craps-preview.mjs /path/to/playwright-core [chrome-executable]
// Writes dist/craps/cover.png (1200x600) and dist/previews/craps.mp4 (960x480). Needs ffmpeg on PATH.
// The table's dice generator is seeded so the shooter sets a point of 6, rolls an 8 (paying a
// place bet and moving a come bet to the 8), then makes the point the hard way. Every bet goes
// through the real UI; only the page chrome around the felt is hidden so the table fills the frame.
import {createRequire} from 'node:module';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {newTable, rollDice} from '../dist/craps/engine.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.argv[2] || 'playwright-core');
const executablePath = process.argv[3];
const URL = 'http://127.0.0.1:8765/craps/';

// Seed 2021 rolls 1-5, 2-6, 3-3.
const SEED = 2021;
{
  const g = newTable({seed: SEED});
  const rolls = [rollDice(g), rollDice(g), rollDice(g)].map(d => d.join('-')).join(' ');
  if (rolls !== '1-5 2-6 3-3') throw new Error(`seed ${SEED} now rolls ${rolls}`);
}
const table = () => JSON.stringify({...newTable({seed: SEED, bank: 1000}), history: [5, 8, 11, 4, 9, 6, 9, 7], dice: [2, 5], rolls: 57});
const FRAME = `header,.topline,.actions{display:none!important}main{margin:0!important;padding:0!important;max-width:none!important}
  .stage{width:100vw!important;height:100vh!important;margin:0!important;border-radius:0!important}.stage>canvas{aspect-ratio:auto!important;height:100%!important}`;

const browser = await chromium.launch(executablePath ? {executablePath} : {});
async function open(options, css = '') {
  const context = await browser.newContext({viewport: {width: 1200, height: 600}, ...options});
  await context.addInitScript(([s, style]) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('craps-table', s);
      localStorage.setItem('craps-chip', '25');
      localStorage.setItem('craps-stats', JSON.stringify({rolls: 57, points: 6, sevenOuts: 7, longest: 14, bestRoll: 210, rebuys: 0, peak: 1480}));
    }
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), {textContent: style})));
  }, [table(), FRAME + css]);
  const page = await context.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(URL);
  await page.waitForSelector('#roll', {state: 'attached'});
  // Keep the pointer off the felt so the prompt isn't showing hover help.
  await page.mouse.move(1199, 599);
  return {context, page};
}
const settled = page => page.waitForFunction(() => document.querySelector('#call.show') && !document.querySelector('#roll').disabled);
const tap = async (page, spot, times = 1) => {
  for (let i = 0; i < times; i++) await page.click(`[data-spot="${spot}"]`);
  await page.mouse.move(1199, 599);
};
const chip = (page, value) => page.evaluate(v => document.querySelector(`[data-chip="${v}"]`).click(), value);

// Cover: the dice in mid-tumble against the back wall, with a full layout of bets.
{
  // The dock is invisible and out of the flow, but still where the dice are thrown from.
  const {context, page} = await open({deviceScaleFactor: 2}, '.dock{position:absolute!important;right:0;bottom:0;opacity:0;pointer-events:none}');
  await tap(page, 'pass');
  await page.evaluate(() => document.getElementById('roll').click());
  await settled(page);
  await tap(page, 'passOdds', 2);
  await tap(page, 'come');
  await chip(page, 5);
  await tap(page, 'place8', 2);
  await tap(page, 'hard6');
  await page.evaluate(() => document.getElementById('roll').click());
  await settled(page);
  await chip(page, 25);
  await tap(page, 'c8', 2);
  await page.waitForTimeout(2500);
  await page.evaluate(() => document.getElementById('roll').click());
  await page.waitForFunction(() => document.querySelector('.die .face') && document.querySelector('.die').getAnimations().length);
  await page.evaluate(() => {
    for (const a of document.getAnimations()) {
      a.pause();
      if (a.effect?.target?.closest?.('.dice')) a.currentTime = 600;
    }
  });
  await page.waitForTimeout(100);
  await page.screenshot({path: 'dist/craps/cover-2x.png'});
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', 'dist/craps/cover-2x.png', '-vf', 'scale=1200:600:flags=lanczos', 'dist/craps/cover.png']);
  rmSync('dist/craps/cover-2x.png');
  await context.close();
}

// Preview: record three rolls in real time.
const dir = mkdtempSync(join(tmpdir(), 'craps-preview-'));
try {
  const opened = Date.now();
  const {context, page} = await open({recordVideo: {dir, size: {width: 1200, height: 600}}});
  const start = Date.now();
  const pause = ms => page.waitForTimeout(ms);
  await pause(500);
  await tap(page, 'pass'); await pause(450);
  await page.click('#roll');
  await settled(page); await pause(900);
  await tap(page, 'passOdds'); await pause(250);
  await tap(page, 'passOdds'); await pause(350);
  await tap(page, 'come'); await pause(350);
  await chip(page, 5); await pause(200);
  await tap(page, 'place8'); await pause(200);
  await tap(page, 'place8'); await pause(250);
  await tap(page, 'hard6'); await pause(450);
  await page.click('#roll');
  await settled(page); await pause(1500);
  await chip(page, 25); await pause(200);
  await tap(page, 'c8'); await pause(250);
  await tap(page, 'c8'); await pause(450);
  await page.click('#roll');
  await settled(page); await pause(2600);
  const seconds = (Date.now() - start) / 1000;
  await context.close();
  const [video] = readdirSync(dir).filter(f => f.endsWith('.webm'));
  const lead = (start - opened) / 1000;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(lead), '-i', join(dir, video), '-t', String(seconds),
    '-vf', 'fps=24,scale=960:480:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', '-an', 'dist/previews/craps.mp4']);
} finally {
  rmSync(dir, {recursive: true, force: true});
  await browser.close();
}
