// Renders the Last Battery aircraft and supply drop sprites from their 3D models.
//   node scripts/last-battery-aircraft/bake.mjs /path/to/@napi-rs/canvas/index.js
// Each sprite sheet in dist/last-battery/aircraft/ is a column of equal frames at three
// pixels per model unit: the airframe, then the spinning rotor or propellers at six
// points of one blade interval, then the blades stopped (for wrecks). The bomber is a
// jet; its second frame is the airframe with the bomb bay open. FRAME in art.mjs must
// match W, H, CX, CY and SCALE here. dist/last-battery/cargo/ holds the five loads and
// the parachutes (green open, green fallen, red open, red fallen) at two pixels per
// model unit; LOAD and CHUTE in art.mjs must match loadView and chuteView.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { render } from "./render.mjs";
import { helicopter, transport, bomber } from "./models.mjs";
import { LOADS, openChute, fallenChute } from "./cargo.mjs";

const { createCanvas } = createRequire(import.meta.url)(process.argv[2] || "@napi-rs/canvas");
const W = 540,
  H = 248,
  SCALE = 3,
  // Nearly side-on: a slight turn and a view from just below show the wings.
  view = { W, H, scale: SCALE, cx: 270, cy: 139, yaw: 0.12, pitch: 0.13, SS: 3 },
  dir = new URL("../../dist/last-battery/aircraft/", import.meta.url),
  cargo = new URL("../../dist/last-battery/cargo/", import.meta.url),
  loadView = { W: 160, H: 144, scale: 2, cx: 80, cy: 132, yaw: 0.32, pitch: -0.07, SS: 4 },
  chuteView = { W: 280, H: 160, scale: 2, cx: 140, cy: 120, yaw: 0, SS: 3 };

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
await writeFile(new URL("chutes.png", cargo), sheet(chutes, chuteView));
console.log("Wrote the sprite sheets to dist/last-battery/aircraft/ and cargo/.");
