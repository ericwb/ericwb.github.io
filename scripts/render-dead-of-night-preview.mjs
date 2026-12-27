// Records the arcade cover and carousel preview for Dead of Night from the real page in headless Chrome.
//   (cd dist && python3 -m http.server 8000) &   (skip if the arcade is already served there)
//   node scripts/render-dead-of-night-preview.mjs /path/to/playwright-core [cover|video]
// Writes dist/dead-of-night/cover.png (1200x600) and dist/previews/dead-of-night.mp4 (960x480). Needs ffmpeg on PATH.
// The test player from model.mjs plays seeded missions; Math.random is seeded too, for the smoke and sparks.
import { createRequire } from "node:module";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const { chromium } = createRequire(import.meta.url)(process.argv[2] || "playwright-core"), what = process.argv[3], FPS = 30;
// mission, safehouse to start from, seconds to skip, seconds to show
const CLIPS = [["market", 5, 28, 3.2], ["agnes", 2, 30, 3], ["crossing", 2, 40, 3.4]], COVER = ["wharf", -1, 1];
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"], channel: "chromium" });
async function open(w, h, scale) {
  const page = await browser.newPage({ viewport: { width: w + 60, height: h + 260 }, deviceScaleFactor: scale }); page.on("pageerror", (e) => { throw e; });
  await page.addInitScript(() => { let s = 5; Math.random = () => ((s = (s * 1103515245 + 12345) >>> 0) / 4294967296); });
  await page.goto("http://localhost:8000/dead-of-night/?studio=1"); await page.waitForFunction(() => window.studio?.mode === "title");
  await page.addStyleTag({ content: `#stage{width:${w}px!important;height:${h}px!important;aspect-ratio:auto!important;border-radius:0!important;margin:0!important}main{padding:0!important}` });
  await page.evaluate(() => {
    window.__hold = window.__pilot = true;
    const frame = studio.R.frame; window.scene = ([mission, from, skip], dist) => {
      studio.R.frame = function (g, dt, o) { return frame.call(this, g, dt, { ...o, dist }); }; // closer than in play: the card is small
      const s = studio, p = { kit: s.M.newKit(30000), hp: 100 }; for (const w of ["smg", "shotgun", "launcher"]) s.M.buy(p, "gun", w); for (let i = 0; i < 6; i++) for (const w of ["grenade", "molotov"]) s.M.buy(p, "item", w);
      s.begin({ mission, from, seed: 3, kits: [p.kit] }); s.play(); s.fit(); for (let t = 0; t < skip; t += 1 / 30) tick();
    };
    window.tick = () => { const s = studio; s.g.players[0].hp = Math.max(s.g.players[0].hp, 80); s.advance(1 / 30); if (s.g.safe) s.M.leaveSafe(s.g); s.R.hurt = 0; s.draw(1 / 30); };
    window.grab = (type) => { tick(); return document.getElementById("game").toDataURL(type, 0.95).split(",")[1]; };
  });
  return page;
}
if (what !== "video") {
  const page = await open(1200, 600, 2); await page.evaluate(() => (studio.R.quality = 1)); await page.evaluate((c) => scene(c, 14), COVER);
  // Stage the horde: a crowd walking up the beam.
  await page.evaluate(() => {
    const g = studio.g, p = g.players[0]; p.x += 9; p.kit.gun = "smg"; g.dead = [];
    for (let i = 0; i < 54; i++) { const d = 4.6 + (i / 54) * 11, z = studio.M.spawn(g, i % 9 === 4 ? "runner" : i === 30 ? "bloater" : i === 41 ? "slicer" : "walker", p.x + d, p.y + (Math.random() - 0.5) * (3 + d * 0.62)); z.a = Math.PI; }
    for (let i = 0; i < 26; i++) tick();
  });
  const big = join(tmpdir(), "dead-of-night-cover.png"); writeFileSync(big, Buffer.from(await page.evaluate(() => grab("image/png")), "base64"));
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-i", big, "-vf", "scale=1200:600:flags=lanczos", "-frames:v", "1", "dist/dead-of-night/cover.png"]); rmSync(big); await page.close();
}
if (what !== "cover") {
  const page = await open(960, 480, 1), dir = mkdtempSync(join(tmpdir(), "dead-of-night-")); let n = 0;
  for (const [m, from, skip, show] of CLIPS) { await page.evaluate((c) => scene(c, 17), [m, from, skip]); for (let i = 0; i < show * FPS; i++) writeFileSync(join(dir, `f${String(n++).padStart(4, "0")}.jpg`), Buffer.from(await page.evaluate(() => grab("image/jpeg")), "base64")); }
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(dir, "f%04d.jpg"), "-vf", "scale=960:480", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "27", "-preset", "slow", "-movflags", "+faststart", "-an", "dist/previews/dead-of-night.mp4"]); rmSync(dir, { recursive: true });
}
await browser.close();
