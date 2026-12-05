// Records the arcade carousel preview and cover for Sudoku from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8765) &
//   node scripts/render-sudoku-preview.mjs /path/to/playwright-core [chrome-executable]
// Writes dist/sudoku/cover.png (1200x600) and dist/previews/sudoku.mp4 (960x480). Needs ffmpeg on PATH.
// A Medium puzzle is saved half-finished with pencil notes, then a scripted player finishes it:
// notes, a hint, row and box flashes and the closing wave. Every move goes through the real UI.
import {createRequire} from 'node:module';
import {mkdtempSync, readdirSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {newGame, place, fillNotes} from '../dist/sudoku/session.mjs';
import {row, col, box} from '../dist/sudoku/model.mjs';

const require = createRequire(import.meta.url);
const {chromium} = require(process.argv[2] || 'playwright-core');
const executablePath = process.argv[3];
const URL = 'http://127.0.0.1:8765/sudoku/';

// Leave the final cells of one row and one box open so the finish shows unit flashes.
const game = newGame('medium', 2718);
const blanks = game.puzzle.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
const target = blanks.find(i => row(i) === 4) ?? blanks[0];
const finale = blanks.filter(i => row(i) === row(target) || box(i) === box(target));
// About a third of the other cells stay open too, so the board still reads as a puzzle.
const openCells = new Set([...finale, ...blanks.filter((i, k) => k % 3 === 0)]);
for (const i of blanks) if (!openCells.has(i)) place(game, i, game.solution[i]);
fillNotes(game);
for (const i of blanks) if (!finale.includes(i) && i % 2) game.notes[i] = 0;
Object.assign(game, {history: [], elapsed: 402000, mistakes: 0, hints: 0});
const saved = JSON.stringify(game);

const browser = await chromium.launch(executablePath ? {executablePath} : {});
async function open(options) {
  const context = await browser.newContext({viewport: {width: 1200, height: 600}, ...options});
  await context.addInitScript(state => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    localStorage.clear();
    localStorage.setItem('sudoku-game', state);
    localStorage.setItem('sudoku-sound', 'off');
    localStorage.setItem('sudoku-solved', '23');
    localStorage.setItem('sudoku-best-medium', '371');
  }, saved);
  const page = await context.newPage();
  page.on('pageerror', e => console.error('page error:', e.message));
  await page.goto(URL);
  await page.waitForSelector('.cell.given');
  return {context, page};
}
const cell = i => `.box:nth-child(${box(i) + 1}) .cell:nth-child(${(row(i) % 3) * 3 + (col(i) % 3) + 1})`;

// Cover: a crisp mid-game frame with a selection, highlighted digit and an explanation.
{
  const {context, page} = await open({deviceScaleFactor: 2});
  await page.click(cell(finale[0]));
  await page.keyboard.press(String(game.solution[finale[0]]));
  await page.keyboard.press('h');
  await page.waitForTimeout(1700);
  await page.mouse.move(0, 0);
  await page.screenshot({path: 'dist/sudoku/cover-2x.png'});
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-i', 'dist/sudoku/cover-2x.png', '-vf', 'scale=1200:600:flags=lanczos', 'dist/sudoku/cover.png']);
  rmSync('dist/sudoku/cover-2x.png');
  await context.close();
}

// Preview: record the finish in real time.
const dir = mkdtempSync(join(tmpdir(), 'sudoku-preview-'));
try {
  const opened = Date.now();
  const {context, page} = await open({recordVideo: {dir, size: {width: 1200, height: 600}}});
  const start = Date.now();
  await page.waitForTimeout(600);
  const [first, ...rest] = finale;
  await page.click(cell(first)); await page.waitForTimeout(450);
  await page.keyboard.press('Shift+Digit' + ((game.solution[first] % 9) + 1)); await page.waitForTimeout(500);
  await page.keyboard.press(String(game.solution[first])); await page.waitForTimeout(650);
  for (const [k, i] of rest.entries()) {
    if (k === 2) { await page.keyboard.press('h'); await page.waitForTimeout(1300); continue; }
    if (await page.locator(cell(i)).textContent() == game.solution[i]) continue;
    await page.click(cell(i)); await page.waitForTimeout(380);
    await page.click(`#pad button:nth-child(${game.solution[i]})`); await page.waitForTimeout(620);
  }
  await page.waitForTimeout(1250);
  if (!(await page.locator(cell(target)).textContent()).trim()) throw new Error("the finale did not finish");
  const seconds = (Date.now() - start) / 1000;
  await context.close();
  const [video] = readdirSync(dir).filter(f => f.endsWith('.webm'));
  // Trim the page load and loop back on the half-finished board.
  const lead = (start - opened) / 1000;
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-ss', String(lead), '-i', join(dir, video), '-t', String(seconds),
    '-vf', 'fps=20,scale=960:480:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-movflags', '+faststart', '-an', 'dist/previews/sudoku.mp4']);
} finally {
  rmSync(dir, {recursive: true, force: true});
  await browser.close();
}
