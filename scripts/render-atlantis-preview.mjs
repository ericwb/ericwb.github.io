// Renders the Atlantis arcade cover and carousel attract demo from the real game code.
//   node scripts/render-atlantis-preview.mjs /path/to/@napi-rs/canvas/index.js /tmp/frames
//   ffmpeg -framerate 16 -i /tmp/frames/%04d.png -vf scale=960:480 -c:v libx264 -preset slow \
//     -crf 27 -pix_fmt yuv420p -movflags +faststart dist/previews/atlantis.mp4
// A seeded dawn defence in wave 3: an automatic gunner leads its shots on the formations
// and the crossing mothership, a depth charge ripples the field and the Trident pulse
// clears the low sky. Frames show game rows 170-770 (no HUD) at 16 fps, as in the other
// previews; for the demo the mothership flies one lane low so it stays in frame.
// The cover is one frame.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { createGame, step, canFire, POSTS, LANES, SEA_Y } from "../dist/atlantis/model.mjs?v=deep-2";

const require = createRequire(import.meta.url);
const { createCanvas } = require(process.argv[2] || "@napi-rs/canvas");
const { render } = await import("../dist/atlantis/art.mjs?v=deep-2");
const out = process.argv[3] || "preview-frames";
const FPS = 16,
  SECONDS = 6.5,
  DT = 1 / 120,
  TOP = 170,
  COVER_FRAME = Number(process.env.COVER_FRAME ?? 24), // the mothership launching over the city
  PULSE_AT = 4.1;

const g = createGame({ seed: 3303, difficulty: "normal" });
Object.assign(g, {
  wave: 3,
  quota: 60,
  spawned: 3,
  spawnTimer: 0.6,
  motherSpawned: true,
  score: 41250,
  chain: 4,
  field: 82,
  noticeTime: 0,
  time: 20,
});
// The staged sky: a mothership crossing, a mine-layer over the city, a gunship and
// cruisers in the low lanes, and a lancer beginning its dive.
let id = 100;
const ship = (kind, x, lane, dir, extra = {}) => ({
  id: id++, kind, x, y: LANES[lane], lane, dir, speed: 185 + 28, rx: 46, ry: 17,
  hp: 1, hit: 0, drops: 0, dropIn: 0, state: "flying", alive: true, charge: 0,
  target: null, rayClock: 0, variant: id % 3, ...extra,
});
const mother = ship("mother", 200, 1, 1, { y: LANES[1] + 6, speed: 52, rx: 112, ry: 30, hp: 14, maxHp: 14, launchIn: 1.8 });
g.enemies = [
  mother,
  ship("layer", 980, 2, -1, { speed: 150 }),
  ship("cruiser", 380, 2, 1),
  ship("gunship", 860, 3, -1, { rx: 52, ry: 19, hp: 2, speed: 150 }),
  ship("skimmer", 140, 3, 1),
  ship("lancer", 700, 1, -1, { rx: 30, ry: 10, state: "diving", vy: 90, target: "acropolis" }),
];
g.charges.push({ x: 420, y: 330, vy: 150, target: "palace", sway: 1 });

// Lead each target: fire the post whose fixed trajectory meets a ship soonest.
function chooseShot() {
  let best = null,
    bestTime = 999;
  for (const post of ["left", "center", "right"]) {
    if (!canFire(g, post) || g.shots.some((s) => s.post === post)) continue;
    const p = POSTS[post];
    for (const e of g.enemies) {
      if (!e.alive) continue;
      const t = (e.y - p.y) / p.vy;
      if (t <= 0 || t > 0.9) continue;
      const moving = e.state === "flying" || e.state === "departing",
        ex = e.x + (moving ? (e.dir || 0) * (e.speed || 0) * t : 0),
        ey = e.state === "diving" ? e.y + (e.vy || 0) * t : e.y;
      if (Math.abs(ex - (p.x + p.vx * t)) < e.rx * 0.75 && Math.abs(ey - (p.y + p.vy * t)) < e.ry + 30) {
        const priority = t + (e.state === "diving" ? -1 : e.lane === 3 ? -0.8 : 0);
        if (priority < bestTime) {
          bestTime = priority;
          best = post;
        }
      }
    }
  }
  return best;
}

await mkdir(out, { recursive: true });
const full = createCanvas(1200, 800),
  frame = createCanvas(1200, 600),
  fc = frame.getContext("2d");
let frameNo = 0,
  acc = 0,
  cover = null;
for (let s = 0; s < SECONDS; s += DT) {
  // Fire about twice a second, so the sky stays busy enough to read.
  const post = s % 0.5 < 0.06 ? chooseShot() : null;
  step(g, { post, fire: !!post, pulse: s >= PULSE_AT && s < PULSE_AT + DT * 2 && ((g.pulse = 1), true) }, DT);
  // The demo never loses the city or ends the wave.
  for (const b of g.city) b.alive = true;
  g.field = Math.max(g.field, 45);
  g.fieldDown = false;
  if (mother.alive) mother.hp = Math.max(mother.hp, 5);
  if (g.phase !== "playing") throw new Error(`Demo stopped: ${g.phase}`);
  acc += DT;
  if (acc >= 1 / FPS - 1e-9) {
    acc -= 1 / FPS;
    g.noticeTime = 0;
    g.banditWarning = 0;
    render(full.getContext("2d"), g, { hud: false });
    fc.drawImage(full, 0, -TOP);
    const png = frame.toBuffer("image/png");
    await writeFile(`${out}/${String(frameNo++).padStart(4, "0")}.png`, png);
    if (frameNo === COVER_FRAME + 1) cover = png;
  }
}
await writeFile(new URL("../dist/atlantis/cover.png", import.meta.url), cover);
console.log(`${frameNo} frames → ${out}; cover from frame ${COVER_FRAME}; ${g.kills} kills, sea at row ${SEA_Y - TOP}, lanes ${LANES.map((y) => y - TOP)}`);
