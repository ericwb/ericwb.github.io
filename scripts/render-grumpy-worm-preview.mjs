// Records the arcade carousel preview and cover for Grumpy Worm from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8000) &   (skip if the arcade is already served there)
//   node scripts/render-grumpy-worm-preview.mjs /path/to/playwright-core [cover|video]
// Writes dist/grumpy-worm/cover.png (1200x600) and dist/previews/grumpy-worm.mp4 (960x480). Needs ffmpeg on PATH.
// The test player chooses the moves; the page then plays them with the real controls.
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import * as M from "../dist/grumpy-worm/model.mjs";
import { search, moves } from "../tests/grumpy-worm-player.mjs";
const { chromium } = createRequire(import.meta.url)(process.argv[2] || "playwright-core");
const what = process.argv[3];
const FPS = 30, HOLD = 0.1;
const read = (f) => JSON.parse(readFileSync(new URL(`../dist/grumpy-worm/${f}`, import.meta.url)));
const levels = read("levels.json");
// [level, start, end, grump at the start, seconds before a tantrum]
const CLIPS = [[0, 1700, 3420, 0], [1, 4640, 5560, 100, 0.7], [2, 1420, 2560, 20]];
const placed = (M, level, terrain, x, grump) => {
  const g = M.newGame(level, terrain, { seed: 7 }), w = g.worm;
  w.x = w.safeX = x; w.y = M.groundAt(terrain, x) + M.R; g.grump = grump; g.checkpoint = x;
  w.nodes.forEach((n, i) => { n.x = n.px = x - i * M.GAP; n.y = n.py = M.groundAt(terrain, n.x) + M.R; });
  return g;
};
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"], channel: "chromium" });
async function open(w, h, scale) {
  const page = await browser.newPage({ viewport: { width: w + 60, height: h + 260 }, deviceScaleFactor: scale });
  page.on("pageerror", (e) => { throw e; });
  await page.addInitScript(() => { let s = 5; Math.random = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); });
  await page.goto("http://localhost:8000/grumpy-worm/?studio=1");
  await page.waitForFunction(() => window.studio?.mode === "title", null, { timeout: 60000 });
  await page.evaluate(() => { window.__hold = true; });
  await page.addStyleTag({ content: `#stage{width:${w}px!important;height:${h}px!important;aspect-ratio:auto!important;border-radius:0!important;margin:0!important}main{padding:0!important}#hint{display:none}#hearts,.hud{transition:none!important}` });
  await page.evaluate(`window.placed = ${placed}`);
  await page.waitForTimeout(300);
  return page;
}
const stage = (page, path) => page.locator("#stage").screenshot({ path });

if (what !== "video") {
  const page = await open(1200, 600, 2);
  await page.evaluate(async () => {
    const s = studio;
    await s.open(0); s.show("intro"); s.hide(); s.resize();
    const g = (s.g = placed(s.M, s.levels()[0], s.terrains()[0], 3150, 45)); g.ents = []; g.berries = g.berries.filter((b) => b.x > 3000); g.robin.t = -99;
    for (let i = 0; i < 70; i++) s.update(1 / 60);
    s.camera(0, true); s.cam.x = 3150 - 330; s.close = 0.5; s.fade = 0; s.mood.blink = 0; s.mood.gx = 0.35; s.mood.gy = 0.05; s.mood.brow = 1; s.mood.lid = 0.5;
    s.render();
    for (const q of [".hud", "#bubble", "#floats"]) document.querySelector(q).style.display = "none";
  });
  const big = join(tmpdir(), "grumpy-cover.png");
  await stage(page, big);
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", big, "-vf", "scale=1200:600:flags=lanczos", "-frames:v", "1", "dist/grumpy-worm/cover.png"]);
  rmSync(big);
  await page.close();
}
if (what !== "cover") {
  const page = await open(960, 480, 1), dir = mkdtempSync(join(tmpdir(), "grumpy-"));
  let n = 0;
  for (const [i, from, to, grump, rage] of CLIPS) {
    const g = { ...placed(M, levels[i], read(`terrain-${i}.json`), from, grump), headOnly: true };
    const won = search(g, (c) => c.worm.x + c.hearts * 300 - c.time * 60, (c) => c.worm.x > to, { hold: HOLD, width: 40, forward: true });
    if (!won) throw new Error(`no way through clip ${i}`);
    await page.evaluate(async ([i, x, grump]) => {
      const s = studio;
      await s.open(i); s.show("intro"); s.hide(); s.resize();
      s.g = placed(s.M, s.levels()[i], s.terrains()[i], x, grump); s.close = 0; s.fade = 0; s.camera(0, true);
    }, [i, from, grump]);
    const plan = moves(won);
    for (let k = 0; k < plan.length; k++) for (let f = 0; f < Math.round(HOLD * FPS); f++) {
      const t = k * HOLD + f / FPS;
      const jpg = await page.evaluate(([m, rage, dt]) => {
        const key = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
        for (const [k, c] of [["right", "ArrowRight"], ["left", "ArrowLeft"], ["down", "ArrowDown"], ["jump", "Space"]]) key(m[k] ? "keydown" : "keyup", c);
        if (rage) key("keydown", "KeyX");
        studio.update(dt); studio.render();
        return document.getElementById("game").toDataURL("image/jpeg", 0.95).split(",")[1];
      }, [plan[k], rage !== undefined && Math.abs(t - rage) < 0.5 / FPS, 1 / FPS]);
      writeFileSync(join(dir, `f${String(n++).padStart(4, "0")}.jpg`), Buffer.from(jpg, "base64"));
    }
  }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-preset", "slow", "-movflags", "+faststart", "-an", "dist/previews/grumpy-worm.mp4"]);
  rmSync(dir, { recursive: true });
  console.log(`preview: ${(n / FPS).toFixed(1)}s`);
}
await browser.close();
