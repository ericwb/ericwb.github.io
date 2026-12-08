// Records the arcade carousel preview and cover for Blackjack from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8765) &
//   node scripts/render-blackjack-preview.mjs /path/to/playwright-core [chrome-executable]
// Writes dist/blackjack/cover.png (1200x600) and dist/previews/blackjack.mp4 (960x480). Needs ffmpeg on PATH.
// The shoe is stacked so a scripted player splits eights, doubles one hand, watches the dealer
// bust, then deals a blackjack. Every move goes through the real UI; only the page chrome around
// the felt is hidden so the table fills the frame.
import {createRequire} from 'node:module';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {newTable, SHOE_SIZE} from '../dist/blackjack/engine.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.argv[2] || 'playwright-core');
const executablePath = process.argv[3];
const URL = 'http://127.0.0.1:8765/blackjack/';

// Cards in the order they leave the shoe (n % 52 is the Solitaire card id).
const SPLIT = [7, 5, 20, 22, 2, 12, 35, 46]; // 8♠ 8♥ vs 6♠ (10♥): 3♠+K♠ doubled, 10♣; dealer draws 8♦
const BLACKJACK = [0, 19, 50, 48]; // A♠ Q♦ vs 7♥ (10♦)
function stacked(order, bet) {
  const g = newTable({seed: 1225, bank: 1500, bet});
  const used = new Set(order);
  g.shoe = g.shoe.filter(n => !used.has(n)).slice(0, 190).concat([...order].reverse());
  g.discards = SHOE_SIZE - g.shoe.length;
  g.round = 6; // mid-shoe, so the first deal doesn't stop to shuffle
  return JSON.stringify(g);
}
const FRAME = `header,.topline,.actions{display:none!important}main{margin:0!important;padding:0!important;max-width:none!important}
  .stage{width:100vw!important;height:100vh!important;margin:0!important;border-radius:0!important}.stage>canvas{aspect-ratio:auto!important;height:100%!important}`;

const browser = await chromium.launch(executablePath ? {executablePath} : {});
async function open(state, options, css = '') {
  const context = await browser.newContext({viewport: {width: 1200, height: 600}, ...options});
  await context.addInitScript(([s, style]) => {
    if (!sessionStorage.getItem('seeded')) {
      sessionStorage.setItem('seeded', '1');
      localStorage.clear();
      localStorage.setItem('blackjack-table', s);
      localStorage.setItem('blackjack-stats', JSON.stringify({rounds: 41, hands: 44, won: 20, lost: 20, pushed: 4, blackjacks: 3, rebuys: 0, peak: 1650}));
    }
    addEventListener('DOMContentLoaded', () => document.head.append(Object.assign(document.createElement('style'), {textContent: style})));
  }, [state, FRAME + css]);
  const page = await context.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(URL);
  await page.waitForSelector('#deal:not([disabled])', {state: 'attached'});
  return {context, page};
}

// Cover: a blackjack paid 3 to 2, without the controls, so the cards can be larger.
{
  const {context, page} = await open(stacked(BLACKJACK, 150), {deviceScaleFactor: 2}, '.dock{display:none!important}.table{--base-w:96px!important;padding-top:16px!important}');
  await page.evaluate(() => document.getElementById('deal').click());
  await page.waitForSelector('.result.blackjack');
  await page.waitForTimeout(900);
  await page.screenshot({path: 'dist/blackjack/cover-2x.png'});
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', 'dist/blackjack/cover-2x.png', '-vf', 'scale=1200:600:flags=lanczos', 'dist/blackjack/cover.png']);
  rmSync('dist/blackjack/cover-2x.png');
  await context.close();
}

// Preview: record two rounds in real time.
const dir = mkdtempSync(join(tmpdir(), 'blackjack-preview-'));
try {
  const opened = Date.now();
  const g = JSON.parse(stacked([...SPLIT, ...BLACKJACK], 25));
  const {context, page} = await open(JSON.stringify(g), {recordVideo: {dir, size: {width: 1200, height: 600}}});
  const start = Date.now();
  const pause = ms => page.waitForTimeout(ms);
  await pause(500);
  await page.click('[data-chip="25"]'); await pause(450);
  await page.click('#deal');
  await page.waitForSelector('#split:not([hidden])'); await pause(700);
  await page.click('#split');
  await page.waitForSelector('#double:not([hidden]):not([disabled])'); await pause(600);
  await page.click('#double');
  await page.waitForSelector('.spot.active:nth-child(2)'); await page.waitForSelector('#stand:not([hidden]):not([disabled])'); await pause(700);
  await page.click('#stand');
  await page.waitForSelector('.result'); await pause(1900);
  await page.click('#deal');
  await page.waitForSelector('.result.blackjack'); await pause(2200);
  const seconds = (Date.now() - start) / 1000;
  await context.close();
  const [video] = readdirSync(dir).filter(f => f.endsWith('.webm'));
  const lead = (start - opened) / 1000;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(lead), '-i', join(dir, video), '-t', String(seconds),
    '-vf', 'fps=24,scale=960:480:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', '-an', 'dist/previews/blackjack.mp4']);
} finally {
  rmSync(dir, {recursive: true, force: true});
  await browser.close();
}
