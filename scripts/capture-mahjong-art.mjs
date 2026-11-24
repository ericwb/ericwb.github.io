// node scripts/capture-mahjong-art.mjs /path/to/playwright-core [chrome-executable]
// Captures the Mahjong cover, icons and arcade preview from the real game (needs ffmpeg on PATH).
import { createServer } from "node:http";
import { readFile, writeFile, mkdtemp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, extname } from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";

const { chromium } = await import(pathToFileURL(join(process.argv[2], "index.mjs")).href);
const chrome = process.argv[3] ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const types = { ".html": "text/html", ".mjs": "text/javascript", ".js": "text/javascript", ".css": "text/css", ".png": "image/png" };
const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    const body = await readFile(join(dist, path));
    res.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
}).listen(0);
const base = `http://localhost:${server.address().port}/mahjong/`;
const browser = await chromium.launch({ executablePath: chrome, headless: true });

// Show only the board, at a 2:1 aspect ratio.
async function boardOnly(page, w, h) {
  await page.addStyleTag({ content: `header,.topline,.toolbar,.help{display:none!important}main{margin:0!important;padding:0!important;max-width:none!important}
    #stage{position:fixed!important;inset:0!important;padding:0!important;border-radius:0!important;width:${w}px!important;height:${h}px!important;margin:0!important;box-shadow:none!important}
    #stage>canvas{width:${w}px!important;height:${h}px!important;aspect-ratio:auto!important;border-radius:0!important}` });
  await page.evaluate(() => {
    mahjong.board.ratio = 0.5;
    mahjong.board.resize();
  });
}
const click = async (page, i) => {
  const c = await page.evaluate((k) => mahjong.tileCenter(k), i);
  await page.mouse.click(c.x, c.y);
};
// Clear the saved game so every capture starts from a fresh Turtle deal.
const fresh = async (page) => {
  await page.goto(base);
  await page.evaluate(() => localStorage.clear());
  await page.goto(base + "?capture");
  await page.click("#deal");
  await page.waitForFunction(() => window.mahjong?.game);
};

// Cover: a dozen pairs in, one tile picked up and a pair in flight.
{
  const page = await browser.newPage({ viewport: { width: 1200, height: 600 }, deviceScaleFactor: 1 });
  await fresh(page);
  await boardOnly(page, 1200, 600);
  await page.waitForTimeout(2600);
  const pairs = await page.evaluate(() => mahjong.game.solution.slice(0, 14));
  for (const [a, b] of pairs.slice(0, 12)) {
    await click(page, a);
    await click(page, b);
  }
  await page.waitForTimeout(900);
  await click(page, pairs[13][0]);
  await click(page, pairs[12][0]);
  await click(page, pairs[12][1]);
  await page.waitForTimeout(330);
  await page.screenshot({ path: join(dist, "mahjong/cover.png") });
  await page.close();
}

// Icons: the red dragon tile on jade.
{
  const page = await browser.newPage({ viewport: { width: 400, height: 400 } });
  await fresh(page);
  for (const [file, size] of [["favicon-32.png", 32], ["apple-touch-icon.png", 180]]) {
    const data = await page.evaluate(async (size) => {
      const { tileSprite, TILE_W, TILE_H, DEPTH, SPRITE_PAD } = await import("./tiles.mjs");
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const g = c.getContext("2d");
      if (size > 64) {
        const bg = g.createLinearGradient(0, 0, 0, size);
        bg.addColorStop(0, "#22664f");
        bg.addColorStop(1, "#0d2c23");
        g.fillStyle = bg;
        g.fillRect(0, 0, size, size);
      }
      const total = TILE_H + DEPTH + SPRITE_PAD * 2, scale = (size * (size > 64 ? 0.8 : 1)) / total;
      const sprite = tileSprite("dR", scale * 2, (w, h) => Object.assign(document.createElement("canvas"), { width: w, height: h }));
      const w = sprite.width / 2, h = sprite.height / 2;
      g.drawImage(sprite, (size - w) / 2, (size - h) / 2, w, h);
      return c.toDataURL("image/png");
    }, size);
    await writeFile(join(dist, "mahjong", file), Buffer.from(data.split(",")[1], "base64"));
  }
  await page.close();
}

// Preview: the deal, then pairs lifting off, from Chrome's screencast at 960 x 480.
{
  const dir = await mkdtemp(join(tmpdir(), "mahjong-video-"));
  const page = await browser.newPage({ viewport: { width: 960, height: 480 }, deviceScaleFactor: 1 });
  await fresh(page);
  await boardOnly(page, 960, 480);
  await page.waitForTimeout(2600);
  const cdp = await page.context().newCDPSession(page), frames = [];
  cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
    frames.push({ data, t: metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "png", maxWidth: 960, maxHeight: 480, everyNthFrame: 1 });
  await page.waitForTimeout(200);
  const dealt = Date.now() / 1000;
  await page.evaluate(() => {
    mahjong.board.setGame(mahjong.game);
    mahjong.board.deal();
  });
  await page.waitForTimeout(1700);
  const pairs = await page.evaluate(() => mahjong.game.solution.slice(0, 6));
  for (const [a, b] of pairs) {
    await click(page, a);
    await page.waitForTimeout(130);
    await click(page, b);
    await page.waitForTimeout(260);
  }
  await page.waitForTimeout(600);
  await cdp.send("Page.stopScreencast");
  // Resample to a steady 25 fps: each output frame shows the latest captured frame.
  let k = 0;
  for (let n = 0; n < 100; n++) {
    const t = dealt + n / 25;
    while (k + 1 < frames.length && frames[k + 1].t <= t) k++;
    await writeFile(join(dir, `f${String(n).padStart(3, "0")}.png`), Buffer.from(frames[k].data, "base64"));
  }
  await page.close();
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "25", "-i", join(dir, "f%03d.png"), "-vf", "scale=960:480",
    "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "26", "-movflags", "+faststart", "-an", join(dist, "previews/mahjong.mp4")]);
  await rm(dir, { recursive: true });
}

await browser.close();
server.close();
console.log("Wrote Mahjong cover, icons and preview.");
