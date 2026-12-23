// Renders the Last Battery aircraft, soldier and supply drop sprites from their 3D models.
//   node scripts/last-battery-aircraft/bake.mjs /path/to/@napi-rs/canvas/index.js
// Each sprite sheet in dist/last-battery/aircraft/ is a column of equal frames at three
// pixels per model unit: the airframe, then the spinning rotor or propellers at six
// points of one blade interval, then the blades stopped (for wrecks). The bomber is a
// jet; its second and third frames have the bomb bay open, loaded and empty. FRAME in art.mjs must
// match W, H, CX, CY and SCALE here. dist/last-battery/cargo/ holds the five loads and
// the parachutes (green open, green fallen, red open, red fallen, then the soldiers'
// orange one open and in four frames of streaming shot through) at two pixels per
// model unit; LOAD and CHUTE in art.mjs must match loadView and chuteView.
// aircraft/heli-spin.webp is a grid of the scorched helicopter turning through a full
// circle, without its main rotor, and heli-rotor.png is that rotor at twelve points of a
// half turn, both at two pixels per model unit; TURN and ROTOR in art.mjs must match.
// aircraft/bomb.webp is a grid of the bomb: a row for each dive angle from level to straight
// down, and along it a quarter turn of roll; BOMB in art.mjs must match.
// fire/bed.webp and fire/torch.webp are looping frames of a simulated fire, a wide bed and
// a single flame; BED and TORCH in art.mjs must match.
// dist/last-battery/soldier.png is a grid of the soldier's poses; SOLDIER in art.mjs must
// match soldierView, FRAMES and COLUMNS, and hold the printed muzzle position.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { render } from "./render.mjs";
import { helicopter, transport, bomber } from "./models.mjs";
import { LOADS, openChute, fallenChute, tornChute } from "./cargo.mjs";
import { bomb, placed, LENGTH } from "./bomb.mjs";
import { burn } from "./fire.mjs";
import { soldier, FRAMES, COLUMNS } from "./soldiers.mjs";

const { createCanvas } = createRequire(import.meta.url)(process.argv[2] || "@napi-rs/canvas");
const W = 540,
  H = 248,
  SCALE = 3,
  // Nearly side-on: a slight turn and a view from just below show the wings.
  view = { W, H, scale: SCALE, cx: 270, cy: 139, yaw: 0.12, pitch: 0.13, SS: 3 },
  dir = new URL("../../dist/last-battery/aircraft/", import.meta.url),
  cargo = new URL("../../dist/last-battery/cargo/", import.meta.url),
  loadView = { W: 160, H: 144, scale: 2, cx: 80, cy: 132, yaw: 0.32, pitch: -0.07, SS: 4 },
  chuteView = { W: 280, H: 160, scale: 2, cx: 140, cy: 120, yaw: 0, SS: 3 },
  // Four pixels per game unit, twelve model units being four game units.
  soldierView = { W: 192, H: 176, scale: 4 / 3, cx: 84, cy: 112, yaw: 0.35, pitch: 0, SS: 4 };

function sheet(frames, { W: w, H: h } = view) {
  const c = createCanvas(w, h * frames.length),
    x = c.getContext("2d");
  frames.forEach((pixels, i) => {
    const data = x.createImageData(w, h);
    data.data.set(pixels);
    x.putImageData(data, 0, i * h);
  });
  return c.toBuffer("image/png");
}
function spinning(model) {
  const frames = Array.from({ length: 6 }, (_, i) => render(model, { ...view, phase: i / 6 }));
  return sheet([frames[0].body, ...frames.map((f) => f.spin), render(model, { ...view, phase: 0.2, still: true }).spin]);
}

await mkdir(dir, { recursive: true });
await writeFile(new URL("heli.png", dir), spinning(helicopter()));
{
  const w = 360,
    h = 166,
    n = 72,
    columns = 8,
    c = createCanvas(w * columns, (h * n) / columns),
    x = c.getContext("2d"),
    model = helicopter(true),
    rotor = Object.assign(Object.create(Object.getPrototypeOf(model)), { g: [], d: model.d.slice(0, 1) }),
    turning = { ...view, W: w, H: h, scale: 2, cx: 180, cy: 93, level: false },
    sun = [0.45, 0.8, 0.55];
  model.d = model.d.slice(1);
  for (let i = 0; i < n; i++) {
    const turn = (i / n) * 2 * Math.PI,
      // The model stays put and the camera circles it, so the sun circles too.
      light = [sun[0] * Math.cos(turn) + sun[2] * Math.sin(turn), sun[1], sun[2] * Math.cos(turn) - sun[0] * Math.sin(turn)],
      shot = render(model, { ...turning, yaw: view.yaw + turn, sun: light }),
      one = createCanvas(w, h),
      o = one.getContext("2d"),
      put = createCanvas(w, h),
      q = put.getContext("2d");
    for (const pixels of [shot.body, shot.spin]) {
      const data = q.createImageData(w, h);
      data.data.set(pixels);
      q.putImageData(data, 0, 0);
      o.drawImage(put, 0, 0);
    }
    o.globalCompositeOperation = "source-atop";
    o.fillStyle = "rgba(14,12,10,0.38)";
    o.fillRect(0, 0, w, h);
    x.drawImage(one, (i % columns) * w, Math.floor(i / columns) * h);
  }
  await writeFile(new URL("heli-spin.webp", dir), c.toBuffer("image/webp", 90));
  const blades = { ...turning, H: 60, cy: 72, yaw: 0 };
  await writeFile(
    new URL("heli-rotor.png", dir),
    sheet(
      Array.from({ length: 12 }, (_, i) => render(rotor, { ...blades, phase: i / 12 }).spin),
      blades,
    ),
  );
}
await writeFile(new URL("plane.png", dir), spinning(transport()));
await writeFile(new URL("supply.png", dir), spinning(transport(true)));
await writeFile(new URL("bomber.png", dir), sheet([render(bomber(), view).body, render(bomber(true), view).body, render(bomber(true, false), view).body]));
{
  const size = 128,
    rolls = 16,
    dives = 8,
    c = createCanvas(size * rolls, size * dives),
    x = c.getContext("2d");
  for (let j = 0; j < dives; j++)
    for (let i = 0; i < rolls; i++) {
      const roll = ((i / rolls) * Math.PI) / 2,
        model = placed(bomb(roll * 4), { roll, yaw: 0.3, dive: ((j / (dives - 1)) * Math.PI) / 2 }),
        // 24 game units long, at 4.5 pixels each.
        shot = render(model, { W: size, H: size, scale: (24 * 4.5) / LENGTH, yaw: 0, pitch: 0, level: false, SS: 4 }),
        data = x.createImageData(size, size);
      data.data.set(shot.body);
      x.putImageData(data, i * size, j * size);
    }
  await writeFile(new URL("bomb.webp", dir), c.toBuffer("image/webp", 92));
}
await mkdir(cargo, { recursive: true });
await writeFile(
  new URL("loads.png", cargo),
  sheet(
    Object.values(LOADS).map((load) => render(load(), loadView).body),
    loadView,
  ),
);
const chutes = ["green", "red"].flatMap((color) => [render(openChute(color), { ...chuteView, pitch: 0.16 }).body, render(fallenChute(color), { ...chuteView, pitch: -0.12 }).body]);
chutes.push(render(openChute("orange"), { ...chuteView, pitch: 0.16 }).body);
for (let i = 0; i < 4; i++) chutes.push(render(tornChute("orange", i / 4), { ...chuteView, pitch: 0.1 }).body);
await writeFile(new URL("chutes.png", cargo), sheet(chutes, chuteView));
{
  const { W: w, H: h, cx, cy } = soldierView,
    poses = Object.entries(FRAMES).flatMap(([kind, n]) => Array.from({ length: n }, (_, i) => [kind, i])),
    c = createCanvas(w * COLUMNS, h * Math.ceil(poses.length / COLUMNS)),
    x = c.getContext("2d");
  poses.forEach(([kind, i], at) => {
    const { model, muzzle } = soldier(kind, i),
      shot = render(model, soldierView),
      data = x.createImageData(w, h);
    data.data.set(shot.body);
    x.putImageData(data, (at % COLUMNS) * w, Math.floor(at / COLUMNS) * h);
    if (muzzle) {
      const [mx, my] = shot.proj(muzzle);
      console.log(`Muzzle when prone: [${((mx - cx) / 4).toFixed(1)}, ${((my - cy) / 4).toFixed(1)}]`);
    }
  });
  await writeFile(new URL("../../dist/last-battery/soldier.png", import.meta.url), c.toBuffer("image/png"));
}
{
  const fire = new URL("../../dist/last-battery/fire/", import.meta.url);
  await mkdir(fire, { recursive: true });
  for (const [name, columns, o] of [
    ["bed", 8, { W: 192, H: 128, bed: 150, frames: 40 }],
    ["torch", 16, { W: 64, H: 128, bed: 24, updraft: 2, cooling: 0.0095, frames: 32, seed: 4, steady: 0.62, root: 16 }],
  ]) {
    const frames = burn(o),
      c = createCanvas(o.W * columns, (o.H * frames.length) / columns),
      x = c.getContext("2d");
    frames.forEach((pixels, i) => {
      const data = x.createImageData(o.W, o.H);
      data.data.set(pixels);
      x.putImageData(data, (i % columns) * o.W, Math.floor(i / columns) * o.H);
    });
    await writeFile(new URL(`${name}.webp`, fire), c.toBuffer("image/webp", 88));
  }
}
console.log("Wrote the sprite sheets to dist/last-battery/.");
