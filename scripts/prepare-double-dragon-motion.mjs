// Pack new locomotion illustrations at a shared body scale and ground baseline.
// node scripts/prepare-double-dragon-motion.mjs /path/to/@napi-rs/canvas/index.js
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { createCanvas, loadImage } = await import(
    pathToFileURL(process.argv[2]).href
  ),
  root = new URL("../dist/double-dragon/", import.meta.url),
  canvas = createCanvas(2048, 1024),
  c = canvas.getContext("2d"),
  frames = [];
for (let row = 0; row < 4; row++) {
  const carry = row >= 2,
    name = carry
      ? "locomotion-source"
      : row
        ? "walk-jimmy-source"
        : "walk-billy-source",
    image = await loadImage(
      await readFile(new URL("assets/" + name + ".png", root)),
    ),
    source = createCanvas(image.width, image.height),
    sc = source.getContext("2d");
  sc.drawImage(image, 0, 0);
  const pixels = sc.getImageData(0, 0, image.width, image.height).data,
    list = [];
  for (let frame = 0; frame < 8; frame++) {
    const sy = carry ? (row === 2 ? 497 : 730) : frame < 4 ? 0 : 485,
      ey = carry
        ? row === 2
          ? 730
          : image.height
        : frame < 4
          ? 485
          : image.height,
      col = carry ? frame : frame % 4,
      edges = carry
        ? [0, 207, 410, 615, 820, 1025, 1230, 1435, image.width]
        : [0, 460, 875, 1240, image.width],
      sx = edges[col],
      ex = edges[col + 1];
    let x0 = ex,
      x1 = sx,
      y0 = ey,
      y1 = sy;
    for (let y = sy; y < ey; y++)
      for (let x = sx; x < ex; x++)
        if (pixels[(y * image.width + x) * 4 + 3] > 120) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    const hips = carry
        ? [105, 310, 515, 720, 925, 1130, 1335, 1540]
        : [248, 663, 1040, 1415, 230, 650, 1030, 1417],
      handsX = carry
        ? [171, 379, 587, 790, 993, 1203, 1410, 1609]
        : [367, 776, 1154, 1536, 353, 766, 1154, 1537],
      handsY = carry
        ? row === 2
          ? [606, 607, 605, 596, 609, 613, 605, 594]
          : [834, 834, 833, 825, 839, 839, 834, 824]
        : [224, 236, 207, 175, 700, 713, 683, 655],
      ground = carry ? (row === 2 ? 724 : 953) : frame < 4 ? 465 : 945,
      scale = carry ? 0.78 : 0.4;
    const w = Math.ceil((x1 - x0 + 1) * scale),
      h = Math.ceil((y1 - y0 + 1) * scale),
      x = frame * 256 + Math.floor((256 - w) / 2),
      y = row * 256 + Math.floor((256 - h) / 2);
    c.drawImage(image, x0, y0, x1 - x0 + 1, y1 - y0 + 1, x, y, w, h);
    list.push({
      x,
      y,
      w,
      h,
      ax: (hips[frame] - x0) * scale,
      ay: (ground - y0) * scale,
      hx: (handsX[frame] - x0) * scale,
      hy: (handsY[frame] - y0) * scale,
    });
  }
  frames.push(list);
}
await writeFile(
  new URL("assets/motion.webp", root),
  await canvas.encode("webp", 94),
);
await writeFile(
  new URL("motion.mjs", root),
  "// Per-pose pelvis, ground and hand registration in the locomotion atlas.\nexport const MOTION = " +
    JSON.stringify({ base: 174, frames }) +
    ";\n",
);
console.log("Packed four eight-frame walk/carry sequences.");
