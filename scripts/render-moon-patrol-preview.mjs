// Renders the Moon Patrol arcade cover and carousel attract demo from the real game code.
//   node scripts/render-moon-patrol-preview.mjs /path/to/@napi-rs/canvas/index.js /tmp/frames
//   ffmpeg -framerate 16 -i /tmp/frames/%04d.png -vf scale=960:480 -c:v libx264 -preset slow \
//     -crf 27 -pix_fmt yuv420p -movflags +faststart dist/previews/moon-patrol.mp4
// A seeded patrol in sector I: the buggy, shielded and with the spread cannon, jumps a twin
// crater and a big rock while the carrier sweeps overhead dropping bombs and is shot at in
// bursts. Frames show game rows 140-740 (no HUD) at 16 fps, as in the other previews.
// The cover is one frame, mid-jump.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { createGame, step, terrain } from "../dist/moon-patrol/model.mjs?v=lunar-2";

const require = createRequire(import.meta.url);
const { createCanvas } = require(process.argv[2] || "@napi-rs/canvas");
// The regolith grain is cached on an offscreen canvas.
globalThis.OffscreenCanvas = function (w, h) {
  return createCanvas(w, h);
};
const { render } = await import("../dist/moon-patrol/art.mjs?v=lunar-2");
const out = process.argv[3] || "preview-frames";
const FPS = 16,
  SECONDS = 6.5,
  DT = 1 / 120,
  TOP = 140,
  COVER_FRAME = 33; // the buggy at the top of its jump over the twin crater

const g = createGame({ seed: 1969, difficulty: "beginner" });
const X = 8200;
Object.assign(g, {
  checkpoint: 8,
  checkpointX: 8000,
  score: 18450,
  time: 40,
  nextUfo: 0,
  shield: true,
  noticeTime: 0,
});
g.power.spread = 99;
Object.assign(g.player, { x: X, speed: 330, invulnerable: 0 });
const rock = (x, w, h) => ({ kind: "bigrock", x, homeX: x, width: w, height: h, hp: 2, maxHp: 2, dead: false, passed: false });
g.obstacles = [
  { kind: "pit", x: X + 820, width: 200, parts: [[-70, 60], [70, 60]], dead: false, passed: false },
  rock(X + 1750, 66, 56),
  { kind: "mine", x: X + 2350, width: 42, height: 24, hp: 1, dead: false, passed: false },
  rock(X + 2900, 60, 50),
];
// Let the carrier arrive and settle into its sweep before filming.
g.player.invulnerable = 999;
for (let t = 0; t < 3.5; t += DT) step(g, DT, { x: 0 });
for (const o of g.obstacles) Object.assign(o, { dead: false, passed: false, hp: o.maxHp ?? 1 });
g.pickups = [];
g.particles = [];
g.flashes = [];
g.combo = 0;
const boss = g.ufos.find((u) => u.kind === "carrier");
boss.phase = 1.2;
g.bombs = [];
g.noticeTime = 0;
Object.assign(g.player, { x: X, y: 0, vy: 0, grounded: true, speed: 330, invulnerable: 0 });

function pilot(s) {
  const p = g.player,
    next = g.obstacles.find((o) => !o.dead && !o.passed && o.x > p.x);
  const takeoff = !!next && p.grounded && next.x - p.x < p.speed * 0.5;
  return {
    x: 1,
    jump: takeoff ? !g.jumpHeld : !p.grounded,
    // Bursts: a third of a second on, a little off, as a player keeps the cannons cool.
    fire: s % 0.55 < 0.35,
  };
}

await mkdir(out, { recursive: true });
const full = createCanvas(1200, 760),
  frame = createCanvas(1200, 600),
  fc = frame.getContext("2d");
let frameNo = 0,
  acc = 0,
  cover = null;
for (let s = 0; s < SECONDS; s += DT) {
  step(g, DT, pilot(s));
  // The demo never ends the fight or the patrol.
  g.player.invulnerable = Math.max(g.player.invulnerable, 0.01);
  g.shield = true;
  if (boss.alive) boss.hp = Math.max(boss.hp, 6);
  if (g.state !== "playing") throw new Error(`Demo patrol stopped: ${g.state} (${g.notice})`);
  acc += DT;
  if (acc >= 1 / FPS - 1e-9) {
    acc -= 1 / FPS;
    g.noticeTime = 0;
    render(full.getContext("2d"), g, 0, { hud: false });
    fc.drawImage(full, 0, -TOP);
    const png = frame.toBuffer("image/png");
    await writeFile(`${out}/${String(frameNo++).padStart(4, "0")}.png`, png);
    if (frameNo === COVER_FRAME + 1) cover = png;
  }
}
await writeFile(new URL("../dist/moon-patrol/cover.png", import.meta.url), cover);
console.log(`${frameNo} frames → ${out}; cover from frame ${COVER_FRAME}; buggy ${Math.round(g.player.x - X)} px on, ground ${Math.round(terrain(g.player.x))}`);
