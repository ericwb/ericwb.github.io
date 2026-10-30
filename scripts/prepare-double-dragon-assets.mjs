// Isolate sprite silhouettes and record hand/ground anchors; retain source PNGs.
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
      // Keep the largest connected silhouette: generated sheets have small
      // fragments of adjacent poses crossing nominal frame boundaries.
      const yStart =
        col === 9 && name === "fighters" ? [190, 430, 665, 900][row] : top;
      const visited = new Set();
      let main = [];
      for (let y = yStart; y < bottom; y++)
        for (let x = left; x < right; x++) {
          const start = y * w + x;
          if (visited.has(start) || pixels[start * 4 + 3] <= 120) continue;
          const component = [start];
          visited.add(start);
          for (let at = 0; at < component.length; at++) {
            const n = component[at],
              cx = n % w,
              cy = Math.floor(n / w);
            for (const [nx, ny] of [
              [cx - 1, cy],
              [cx + 1, cy],
              [cx, cy - 1],
              [cx, cy + 1],
            ]) {
              const next = ny * w + nx;
              if (
                nx < left ||
                nx >= right ||
                ny < yStart ||
                ny >= bottom ||
                visited.has(next) ||
                pixels[next * 4 + 3] <= 120
              )
                continue;
              visited.add(next);
              component.push(next);
            }
          }
          if (component.length > main.length) main = component;
        }
      if (!main.length) throw Error(`Missing ${name} ${row}:${col}`);
      let x0 = right,
        x1 = left,
        y0 = bottom,
        y1 = top;
      const keep = new Set();
      for (const n of main) {
        const x = n % w,
          y = Math.floor(n / w);
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        for (
          let yy = Math.max(yStart, y - 2);
          yy <= Math.min(bottom - 1, y + 2);
          yy++
        )
          for (
            let xx = Math.max(left, x - 2);
            xx <= Math.min(right - 1, x + 2);
            xx++
          )
            keep.add(yy * w + xx);
      }
      const clean = c.createImageData(right - left, bottom - top);
      for (const n of keep) {
        const x = n % w,
          y = Math.floor(n / w),
          at = ((y - top) * (right - left) + x - left) * 4;
        for (let k = 0; k < 4; k++) clean.data[at + k] = pixels[n * 4 + k];
      }
      c.putImageData(clean, left, top);
      const hips =
        name === "fighters"
          ? [
              [87, 235, 394, 554, 721, 862, 1008, 1198, 1367, 1518],
              [94, 244, 402, 562, 725, 869, 1010, 1205, 1378, 1520],
              [91, 241, 396, 556, 720, 864, 1013, 1200, 1374, 1518],
              [89, 243, 399, 565, 731, 875, 1010, 1225, 1382, 1518],
            ]
          : [
              [94, 270, 455, 635, 820, 1010, 1170, 1390, 1585, 1750],
              [94, 270, 455, 635, 820, 1010, 1170, 1390, 1585, 1750],
              [88, 270, 460, 645, 830, 1030, 1200, 1400, 1585, 1750],
            ];
      const hands =
        name === "fighters"
          ? [
              [
                [127, 93],
                [280, 136],
                [425, 138],
                [517, 84],
                [801, 98],
                [906, 95],
                [1029, 101],
                [1240, 70],
                [1411, 122],
                [1500, 220],
              ],
              [
                [130, 330],
                [288, 366],
                [444, 366],
                [524, 311],
                [807, 327],
                [916, 318],
                [1032, 345],
                [1241, 302],
                [1415, 333],
                [1500, 450],
              ],
              [
                [130, 565],
                [282, 606],
                [440, 608],
                [520, 557],
                [798, 566],
                [902, 572],
                [1027, 587],
                [1236, 546],
                [1413, 592],
                [1500, 688],
              ],
              [
                [149, 797],
                [293, 842],
                [439, 840],
                [527, 787],
                [813, 800],
                [927, 797],
                [1044, 820],
                [1264, 780],
                [1415, 819],
                [1500, 930],
              ],
            ]
          : Array.from({ length: rows }, () => [
              [143, 106],
              [322, 170],
              [495, 168],
              [586, 110],
              [944, 109],
              [1064, 124],
              [1201, 132],
              [1446, 93],
              [1634, 145],
              [1750, 260],
            ]);
      const pivot = hips[row][col],
        hand = hands[row][col];
      list.push({
        x: x0,
        y: y0,
        w: x1 - x0 + 1,
        h: y1 - y0 + 1,
        ax: pivot - x0,
        ay: y1 - y0,
        hx: hand[0] - x0,
        hy: hand[1] - y0,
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
