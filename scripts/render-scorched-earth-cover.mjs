// Usage: node scripts/render-scorched-earth-cover.mjs /path/to/@napi-rs/canvas/index.js
import { pathToFileURL } from "node:url";
import { writeFile } from "node:fs/promises";
import {
  createGame,
  fire,
  step,
  solveAim,
} from "../dist/scorched-earth/model.mjs";
import { render, setCanvasFactory } from "../dist/scorched-earth/art.mjs";
const { createCanvas } = await import(pathToFileURL(process.argv[2]).href);
setCanvasFactory(createCanvas);
const game = createGame({
  players: 4,
  humans: 4,
  tankTypes: ["battle", "classic", "destroyer", "emplacement"],
  seed: 4917,
  landscape: "desert",
  wind: 40,
  traces: true,
});
game.active = 0;
const shooter = game.tanks[0],
  target = game.tanks[1],
  plan = solveAim(game, shooter, target);
Object.assign(shooter, {
  angle: plan.angle,
  power: plan.power,
  weapon: "babyNuke",
});
shooter.inventory.babyNuke = 1;
game.tanks[2].shield = 100;
game.tanks[2].shieldType = "shield";
fire(game);
for (let i = 0; i < 2000; i++) {
  step(game, 1 / 120);
  if (game.blasts.some((b) => b.r > 60 && b.age > 0.1)) break;
}
const full = createCanvas(1280, 720);
render(full.getContext("2d"), game, { hud: false });
const cover = createCanvas(1200, 600);
cover.getContext("2d").drawImage(full, 0, 50, 1280, 640, 0, 0, 1200, 600);
await writeFile(
  new URL("../dist/scorched-earth/cover.png", import.meta.url),
  cover.toBuffer("image/png"),
);
