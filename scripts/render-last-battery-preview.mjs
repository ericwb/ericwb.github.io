// Renders the Last Battery arcade cover and carousel attract demo from the real game code.
//   node scripts/render-last-battery-preview.mjs /path/to/@napi-rs/canvas/index.js /tmp/frames
//   ffmpeg -framerate 16 -i /tmp/frames/%04d.png -vf scale=960:480 -c:v libx264 -preset slow \
//     -crf 27 -pix_fmt yuv420p -movflags +faststart dist/previews/last-battery.mp4
// The demo gunner (at the attract demo's skill) plays a seeded, busier-than-usual wave 3
// with a few soldiers already dug in at each wall. Frames
// show game rows 125-725 without the HUD at 16 fps, like the other previews; aircraft
// fly 70 px lower than in play so they stay inside that 2:1 crop. The cover is the
// busiest frame of the run.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { createGame, step, autopilot, spawnTrooper, ROOF, GRAVITY, PIVOT, WALL, GROUND } from "../dist/last-battery/model.mjs";

const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require(process.argv[2] || "@napi-rs/canvas");
globalThis.OffscreenCanvas = function (w, h) {
  return createCanvas(w, h);
};
const { render, loadAircraft } = await import("../dist/last-battery/art.mjs");
await loadAircraft((url) => loadImage(fileURLToPath(url)));
const out = process.argv[3] || "preview-frames";
const FPS = 16,
  SECONDS = 7,
  DT = 1 / 120,
  TOP = 125,
  DROP = 70;

const g = createGame({ seed: 1209, difficulty: "regular" });
const seen = new Set();
function lower() {
  for (const a of g.aircraft) {
    if (seen.has(a.id)) continue;
    seen.add(a.id);
    a.y += DROP;
    if (a.kind === "bomber") {
      const fall = Math.sqrt((2 * (ROOF - a.y - 10)) / GRAVITY);
      a.bombAt = PIVOT.x - a.vx * fall + 60;
    }
  }
}
const pilot = (g) => autopilot(g, 0.7);
while (g.wave < 3) {
  step(g, pilot(g), DT);
  lower();
}
g.troopers = [];
for (const x of [WALL.left - 8, WALL.left - 21, WALL.left - 80, WALL.right + 8, WALL.right + 21, 1050]) {
  const t = spawnTrooper(g, x, GROUND - 0.1, 0, { state: "chute", vy: 50 });
  t.x = x;
}
g.queue = ["heli", "heli", "plane", "heli", "bomber", "heli", "heli", "plane", "heli", "heli"];
g.gap = 0.55;
g.spawnIn = 0;
for (let t = 0; t < 3.5; t += DT) {
  step(g, pilot(g), DT);
  lower();
}
g.gun.heat = 20;

await mkdir(out, { recursive: true });
const full = createCanvas(1200, 800),
  frame = createCanvas(1200, 600),
  fctx = frame.getContext("2d");
let bestFrame = null,
  bestScore = -1,
  n = 0;
const perFrame = Math.round(1 / FPS / DT);
for (let f = 0; f < FPS * SECONDS; f++) {
  for (let i = 0; i < perFrame; i++) {
    step(g, pilot(g), DT);
    lower();
  }
  render(full.getContext("2d"), g, { hud: false });
  fctx.drawImage(full, 0, TOP, 1200, 600, 0, 0, 1200, 600);
  const png = frame.toBuffer("image/png");
  await writeFile(`${out}/${String(++n).padStart(4, "0")}.png`, png);
  const chutes = g.troopers.filter((t) => t.state === "chute").length,
    busy = g.aircraft.length * 3 + chutes * 2 + g.troopers.length + g.effects.filter((e) => e.kind === "boom").length * 4 + (g.gun.flash.some((f) => f > 0) ? 3 : 0);
  if (busy > bestScore) {
    bestScore = busy;
    bestFrame = png;
  }
}
await writeFile(new URL("../dist/last-battery/cover.png", import.meta.url), bestFrame);
console.log(`Wrote ${n} frames to ${out} and the cover (wave ${g.wave}, score ${g.score}).`);
