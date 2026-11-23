// node scripts/render-mahjongg-1998-art.mjs /path/to/@napi-rs/canvas/index.js
// Writes the Mahjongg 1998 cover, icons and arcade preview (needs ffmpeg on PATH).
import { pathToFileURL } from "node:url";
import { writeFile, mkdtemp, rm } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Game, DISTRIBUTIONS } from "../dist/mahjongg-1998/engine.mjs";
import { BOARD_W, BOARD_H, TILE, drawBoard } from "../dist/mahjongg-1998/render.mjs";

const { createCanvas, loadImage } = await import(pathToFileURL(process.argv[2]).href);
const dist = new URL("../dist/", import.meta.url);
const out = (path) => new URL(path, dist);
const sheet = await loadImage(await import("node:fs").then((fs) => fs.readFileSync(out("mahjongg-1998/tiles/mahjongg.png"))));

// Full-bleed applet gray with the board centered.
function frame(width, height, game) {
  const canvas = createCanvas(width, height), c = canvas.getContext("2d");
  c.fillStyle = "#c0c0c0";
  c.fillRect(0, 0, width, height);
  const scale = Math.min(width / BOARD_W, height / BOARD_H);
  drawBoard(c, game, sheet, scale, (width - BOARD_W * scale) / 2, (height - BOARD_H * scale) / 2);
  return canvas;
}

// Cover: Distribution 1 a dozen pairs in, with one tile picked up.
const { hints } = DISTRIBUTIONS[0];
const cover = new Game({ distribution: 0 });
for (let k = 0; k < 24; k += 2) cover.remove(hints[k], hints[k + 1]);
cover.selected = hints[24];
await writeFile(out("mahjongg-1998/cover.png"), frame(1200, 600, cover).toBuffer("image/png"));

// Icons: the red dragon tile with the applet's dark edge.
for (const [file, size] of [["favicon-32.png", 32], ["apple-touch-icon.png", 180]]) {
  const canvas = createCanvas(size, size), c = canvas.getContext("2d");
  const s = size / 72;
  if (size > 32) {
    c.fillStyle = "#005555";
    c.fillRect(0, 0, size, size);
  }
  c.setTransform(s, 0, 0, s, 0, 0);
  c.imageSmoothingEnabled = size > 64;
  c.fillStyle = "#404040";
  c.beginPath();
  c.moveTo(4, 9); c.lineTo(4, 72); c.lineTo(67, 72); c.lineTo(72, 68); c.lineTo(9, 68); c.lineTo(9, 4);
  c.fill();
  c.drawImage(sheet, TILE, 0, TILE, TILE, 8, 4, TILE, TILE);
  await writeFile(out("mahjongg-1998/" + file), canvas.toBuffer("image/png"));
}

// Preview: four seconds of pairs being matched, 25 frames a second.
const dir = await mkdtemp(join(tmpdir(), "mahjongg-1998-preview-"));
const game = new Game({ distribution: 0 });
let n = 0;
const shoot = async (count) => {
  const png = frame(960, 480, game).toBuffer("image/png");
  for (let i = 0; i < count; i++) await writeFile(join(dir, `f${String(n++).padStart(4, "0")}.png`), png);
};
for (let k = 0; k < 20; k += 2) {
  game.selected = hints[k];
  await shoot(6);
  game.remove(hints[k], hints[k + 1]);
  await shoot(4);
}
execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "25", "-i", join(dir, "f%04d.png"), "-c:v", "libx264",
  "-pix_fmt", "yuv420p", "-crf", "26", "-movflags", "+faststart", "-an", new URL("previews/mahjongg-1998.mp4", dist).pathname]);
await rm(dir, { recursive: true });
console.log("Wrote Mahjongg 1998 cover, icons and preview.");
