// Slice the generated sprite grids without changing their artwork or alpha.
// Usage: node scripts/prepare-double-dragon-assets.mjs /path/to/@napi-rs/canvas/index.js
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
const { createCanvas, loadImage } = await import(
  pathToFileURL(process.argv[2]).href
);
const root = new URL("../dist/double-dragon/", import.meta.url),
  atlases = {};
for (const [name, rows] of [
  ["fighters", 4],
  ["companions", 3],
]) {
  const image = await loadImage(
      await readFile(new URL("assets/" + name + ".png", root)),
    ),
    w = image.width,
    h = image.height,
    canvas = createCanvas(w, h),
    c = canvas.getContext("2d");
  c.drawImage(image, 0, 0);
  const pixels = c.getImageData(0, 0, w, h).data;
  let transparent = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i] < 16) transparent++;
  if (transparent < w * h * 0.2)
    throw Error(name + " must have genuine transparency");
  const rowEdges =
    name === "fighters" ? [0, 245, 480, 715, h] : [0, 300, 580, h];
  const columnEdges =
    name === "fighters"
      ? [
          [0, 160, 325, 480, 640, 820, 940, 1142, 1265, 1430, w],
          [0, 170, 325, 485, 640, 827, 945, 1140, 1280, 1430, w],
          [0, 165, 325, 480, 640, 815, 935, 1140, 1280, 1425, w],
          [0, 165, 325, 480, 650, 827, 955, 1160, 1290, 1425, w],
        ]
      : Array.from({ length: rows }, () => [
          0,
          180,
          365,
          545,
          725,
          955,
          1100,
          1330,
          1478,
          1640,
          w,
        ]);
  const frames = [];
  for (let row = 0; row < rows; row++) {
    const list = [];
    for (let col = 0; col < 10; col++) {
      const left = columnEdges[row][col],
        right = columnEdges[row][col + 1],
        top = rowEdges[row],
        bottom = rowEdges[row + 1];
      let x0 = right,
        x1 = left,
        y0 = bottom,
        y1 = top;
      for (let y = top; y < bottom; y++)
        for (let x = left; x < right; x++)
          if (pixels[(y * w + x) * 4 + 3] > 120) {
            x0 = Math.min(x0, x);
            x1 = Math.max(x1, x);
            y0 = Math.min(y0, y);
            y1 = Math.max(y1, y);
          }
      let sum = 0,
        count = 0;
      for (let y = Math.max(y0, y1 - 12); y <= y1; y++)
        for (let x = x0; x <= x1; x++)
          if (pixels[(y * w + x) * 4 + 3] > 150) {
            sum += x;
            count++;
          }
      const pivot = count ? sum / count : (x0 + x1) / 2;
      list.push({
        x: x0,
        y: y0,
        w: x1 - x0 + 1,
        h: y1 - y0 + 1,
        ax: pivot - x0,
        ay: y1 - y0,
      });
    }
    frames.push(list);
  }
  atlases[name] = { width: w, height: h, rows, frames };
  await writeFile(
    new URL("assets/" + name + ".webp", root),
    await canvas.encode("webp", 94),
  );
}
const image = await loadImage(
    await readFile(new URL("assets/stages.png", root)),
  ),
  canvas = createCanvas(image.width, image.height);
canvas.getContext("2d").drawImage(image, 0, 0);
await writeFile(
  new URL("assets/stages.webp", root),
  await canvas.encode("webp", 92),
);
atlases.stages = { width: image.width, height: image.height, rows: 4 };
await writeFile(
  new URL("atlas.mjs", root),
  "// Generated frame bounds and foot pivots; source PNGs retain original artwork.\nexport const ATLAS = " +
    JSON.stringify(atlases) +
    ";\n",
);
console.log(
  JSON.stringify(
    Object.fromEntries(
      Object.entries(atlases).map(([key, a]) => [
        key,
        { width: a.width, height: a.height, rows: a.rows },
      ]),
    ),
  ),
);
