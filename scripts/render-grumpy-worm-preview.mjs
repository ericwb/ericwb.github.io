// Records the arcade carousel preview and cover for Grumpy Worm from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8000) &   (skip if the arcade is already served there)
//   node scripts/render-grumpy-worm-preview.mjs /path/to/playwright-core [cover|video]
// Writes dist/grumpy-worm/cover.png (1200x600) and dist/previews/grumpy-worm.mp4 (960x480). Needs ffmpeg on PATH.
// Each clip is a short list of held keys, played with the real controls.
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)(process.argv[2] || "playwright-core");
const what = process.argv[3];
const FPS = 30;
// [level, start, seconds since the robin and mole last called, [keys, seconds]...]; keys: r l u d
const CLIPS = [
  [0, 2190, 0, ["r", 0.5], ["rd", 1.15], ["r", 1.05], ["ru", 1.2], ["r", 0.7]],
  [1, 4850, 1.2, ["d", 1.15], ["r", 2.1], ["ru", 0.7], ["r", 0.8]],
  [2, 3470, 1.6, ["r", 0.5], ["d", 0.7], ["r", 0.6], ["rd", 0.9], ["r", 1.6]],
];
const placed = (M, level, terrain, x, since) => {
  const g = M.newGame(level, terrain, { seed: 7 }), w = g.worm;
  w.x = x; w.y = M.crawlAt(terrain, x) + M.R; g.checkpoint = x; g.robin.t = g.mole.t = since;
  w.nodes.forEach((n, i) => { n.x = n.px = x - i * M.GAP; n.y = n.py = M.crawlAt(terrain, n.x) + M.R; });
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
    const g = (s.g = placed(s.M, s.levels()[0], s.terrains()[0], 930, -99)); g.ents = g.ents.slice(0, 1); g.ents[0].x = 1240;
    const hold = (keys, t) => { for (const c of ["ArrowRight", "ArrowDown"]) dispatchEvent(new KeyboardEvent(keys.includes(c) ? "keydown" : "keyup", { code: c })); for (let i = 0; i < t * 60; i++) s.update(1 / 60); };
    hold(["ArrowRight"], 0.3); hold(["ArrowRight", "ArrowDown"], 1.05); hold(["ArrowRight"], 0.5); g.ents[0].x = 1235;
    s.camera(0, true); s.cam.x = g.worm.x - 560; s.close = 0.42; s.fade = 0; s.mood.blink = 0; s.mood.gx = 0.35; s.mood.gy = 0.1; s.mood.brow = 1; s.mood.lid = 0.5;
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
  for (const [i, from, since, ...plan] of CLIPS) {
    await page.evaluate(async ([i, x, since]) => {
      const s = studio;
      await s.open(i); s.show("intro"); s.hide(); s.resize();
      s.g = placed(s.M, s.levels()[i], s.terrains()[i], x, since); s.close = 0; s.fade = 0; s.camera(0, true);
    }, [i, from, since]);
    for (const [keys, secs] of plan) for (let f = 0; f < Math.round(secs * FPS); f++) {
      const jpg = await page.evaluate(([keys, dt]) => {
        for (const [k, code] of [["r", "ArrowRight"], ["l", "ArrowLeft"], ["d", "ArrowDown"], ["u", "ArrowUp"]]) window.dispatchEvent(new KeyboardEvent(keys.includes(k) ? "keydown" : "keyup", { code }));
        studio.update(dt); studio.render();
        return document.getElementById("game").toDataURL("image/jpeg", 0.95).split(",")[1];
      }, [keys, 1 / FPS]);
      writeFileSync(join(dir, `f${String(n++).padStart(4, "0")}.jpg`), Buffer.from(jpg, "base64"));
    }
  }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%04d.jpg"), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-preset", "slow", "-movflags", "+faststart", "-an", "dist/previews/grumpy-worm.mp4"]);
  rmSync(dir, { recursive: true });
  console.log(`preview: ${(n / FPS).toFixed(1)}s`);
}
await browser.close();
