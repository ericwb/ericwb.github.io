// Renders the Last Battery aircraft, soldier and supply drop sprites from their 3D models.
//   node scripts/last-battery-aircraft/bake.mjs /path/to/@napi-rs/canvas/index.js
// Each sprite sheet in dist/last-battery/aircraft/ is a column of equal frames at three
// pixels per model unit: the airframe, then the spinning rotor or propellers at six
// points of one blade interval, then the blades stopped (for wrecks). The bomber is a
// jet; its second frame is the airframe with the bomb bay open. FRAME in art.mjs must
// match W, H, CX, CY and SCALE here. dist/last-battery/cargo/ holds the five loads and
// the parachutes (green open, green fallen, red open, red fallen, then the soldiers'
// orange one open and in four frames of streaming shot through) at two pixels per
// model unit; LOAD and CHUTE in art.mjs must match loadView and chuteView.
// dist/last-battery/soldier.png is a grid of the soldier's poses; SOLDIER in art.mjs must
// match soldierView, FRAMES and COLUMNS, and hold the printed muzzle position.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { render } from "./render.mjs";
import { helicopter, transport, bomber } from "./models.mjs";
import { LOADS, openChute, fallenChute, tornChute } from "./cargo.mjs";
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
await writeFile(new URL("plane.png", dir), spinning(transport()));
await writeFile(new URL("supply.png", dir), spinning(transport(true)));
await writeFile(new URL("bomber.png", dir), sheet([render(bomber(), view).body, render(bomber(true), view).body]));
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
console.log("Wrote the sprite sheets to dist/last-battery/.");
