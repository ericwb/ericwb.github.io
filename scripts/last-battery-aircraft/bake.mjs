// Renders the Last Battery aircraft sprites from their 3D models.
//   node scripts/last-battery-aircraft/bake.mjs /path/to/@napi-rs/canvas/index.js
// Each sprite sheet in dist/last-battery/aircraft/ is a column of equal frames at three
// pixels per model unit: the airframe, then the spinning rotor or propellers at six
// points of one blade interval, then the blades stopped (for wrecks). The bomber is a
// jet; its second frame is the airframe with the bomb bay open. FRAME in art.mjs must
// match W, H, CX, CY and SCALE here.
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { render } from "./render.mjs";
import { helicopter, transport, bomber } from "./models.mjs";

const { createCanvas } = createRequire(import.meta.url)(process.argv[2] || "@napi-rs/canvas");
const W = 540,
  H = 248,
  SCALE = 3,
  // Nearly side-on: a slight turn and a view from just below show the wings.
  view = { W, H, scale: SCALE, cx: 270, cy: 139, yaw: 0.12, pitch: 0.13, SS: 3 },
  dir = new URL("../../dist/last-battery/aircraft/", import.meta.url);

function sheet(frames) {
  const c = createCanvas(W, H * frames.length),
    x = c.getContext("2d");
  frames.forEach((pixels, i) => {
    const data = x.createImageData(W, H);
    data.data.set(pixels);
    x.putImageData(data, 0, i * H);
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
console.log("Wrote four sprite sheets to dist/last-battery/aircraft/.");
