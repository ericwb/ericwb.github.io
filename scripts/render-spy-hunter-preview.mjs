// Renders the Spy Hunter arcade cover and carousel attract demo from the real game code.
//   node scripts/render-spy-hunter-preview.mjs /path/to/@napi-rs/canvas/index.js /tmp/frames
//   ffmpeg -framerate 16 -i /tmp/frames/%04d.png -vf scale=960:480 -c:v libx264 -preset slow \
//     -crf 27 -pix_fmt yuv420p -movflags +faststart dist/previews/spy-hunter.mp4
// A seeded pilot drives into the Coast Highway boss fight: the command rig weaves ahead,
// hostiles are shot off the road and a missile strikes the rig. Frames show game rows
// 120-720 (no HUD) at 16 fps, the same as the other previews. The cover is one frame.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import {
  createGame,
  step,
  road,
  laneX,
  spawnVehicle,
  SECTOR,
  BOSS_AT,
} from "../dist/spy-hunter/model.mjs";

const require = createRequire(import.meta.url);
const { createCanvas } = require(process.argv[2] || "@napi-rs/canvas");
// Sprites and the lighting map are cached on offscreen canvases.
globalThis.OffscreenCanvas = function (w, h) {
  return createCanvas(w, h);
};
const { render } = await import("../dist/spy-hunter/art.mjs");
const out = process.argv[3] || "preview-frames";
const FPS = 16,
  SECONDS = 6.5,
  DT = 1 / 120,
  TOP = 120;

const g = createGame({ seed: 4242, difficulty: "normal" });
Object.assign(g, {
  distance: 5 * SECTOR + BOSS_AT - 600,
  sector: 5,
  grace: 999,
  time: 30,
  noticeTime: 0,
  banner: null,
  score: 48210,
  spawnIn: 99,
  heliIn: 99,
  vanAuto: 99,
});
Object.assign(g.player, { invulnerable: 999, gun: 3, missiles: 4, x: laneX(road(g.distance), 0.5) });
function pilot(g, t) {
  const p = g.player,
    b = g.boss,
    target = b ? b.x + Math.sin(t * 1.3) * 40 : laneX(road(g.distance), 0.5);
  return {
    steer: Math.max(-1, Math.min(1, (target - p.x) / 40)),
    fire: true,
    throttle: b ? 0 : 0.5,
    missile: !!b && Math.abs(t - 3.1) < 0.02,
  };
}
// Warm up until the rig has arrived and settled ahead of the player.
let t = 0;
for (; t < 4.2; t += DT) step(g, DT, pilot(g, t));
g.boss.fireIn = 1.2;
g.boss.lungeIn = 99;
g.noticeTime = 0;
const r = road(g.distance + 360);
spawnVehicle(g, "switchblade", { x: laneX(r, -1.5), z: g.distance + 360, hp: 2 });
spawnVehicle(g, "enforcer", { x: laneX(r, -0.5), z: g.distance + 520 });
spawnVehicle(g, "rider", { x: laneX(r, 1.5), z: g.distance - 200, hp: 1 });
spawnVehicle(g, "sedan", { x: laneX(r, -1.5), z: g.distance + 120, paint: 1 });

await mkdir(out, { recursive: true });
const full = createCanvas(1200, 800),
  frame = createCanvas(1200, 600),
  fc = frame.getContext("2d");
let frameNo = 0,
  acc = 0,
  cover = null;
for (let s = 0; s < SECONDS; s += DT) {
  step(g, DT, pilot(g, s));
  g.player.health = 100;
  if (g.boss) g.boss.hp = Math.max(g.boss.hp, g.boss.maxHp * 0.55); // the demo never ends the fight
  acc += DT;
  if (acc >= 1 / FPS - 1e-9) {
    acc -= 1 / FPS;
    render(full.getContext("2d"), g, 0, { showHud: false });
    fc.drawImage(full, 0, -TOP);
    await writeFile(`${out}/${String(frameNo++).padStart(4, "0")}.png`, frame.toBuffer("image/png"));
    if (frameNo === 58) cover = frame.toBuffer("image/png");
  }
}
await writeFile(new URL("../dist/spy-hunter/cover.png", import.meta.url), cover);
console.log(`${frameNo} frames → ${out}; cover from frame 58`);
