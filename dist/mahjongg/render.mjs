// Draws the board the way the applet's paint() did: 64px tiles, each level shifted
// 5px right and up, dark-gray edges on exposed left and bottom sides.
import { POSITIONS, indexAt } from "./engine.mjs";

export const TILE = 64, LIFT = 5;
// Board area in logical pixels; the applet's grid is cropped to the tiles plus a margin.
export const BOARD_W = 1000, BOARD_H = 548;
const ORIGIN_X = -43, ORIGIN_Y = 16;
export const TILE_SETS = Object.freeze({ mahjongg: "Mahjongg", foods: "Foods", money: "Money" });

export function tileRect({ x, y, z, halfX, halfY }) {
  return {
    x: ORIGIN_X + TILE * x + (halfX ? TILE / 2 : 0) + LIFT * z,
    y: ORIGIN_Y + TILE * y + (halfY ? TILE / 2 : 0) - LIFT * z,
  };
}

// Level by level, row by row; the left end tile last so it covers its neighbor's edge.
const LEFT_END = indexAt(1, 3, 0);
export const DRAW_ORDER = Object.freeze([
  ...[...POSITIONS].filter((p) => p.index !== LEFT_END).sort((a, b) => a.z - b.z || a.y - b.y || a.x - b.x),
  POSITIONS[LEFT_END],
]);

export function tileAt(game, px, py) {
  for (let i = DRAW_ORDER.length - 1; i >= 0; i--) {
    const p = DRAW_ORDER[i];
    if (!game.present[p.index]) continue;
    const r = tileRect(p);
    if (px >= r.x && px < r.x + TILE && py >= r.y && py < r.y + TILE) return p.index;
  }
  return -1;
}

function edges(ctx, game, p, X, Y) {
  const { x, y, z } = p;
  ctx.fillStyle = "#404040";
  if (x === 0 || !game.has(x - 1, y, z) || (x === 2 && y === 3 && z === 0)) {
    ctx.beginPath();
    ctx.moveTo(X - 5, Y + 5);
    ctx.lineTo(X - 5, Y + 68);
    ctx.lineTo(X, Y + 64);
    ctx.lineTo(X, Y);
    ctx.fill();
  }
  if (!game.has(x, y + 1, z)) {
    ctx.beginPath();
    ctx.moveTo(X, Y + 63);
    ctx.lineTo(X - 5, Y + 68);
    ctx.lineTo(X + 58, Y + 68);
    ctx.lineTo(X + 63, Y + 63);
    ctx.fill();
  }
}

// The applet's white-black-white frame, plus a tint so the choice is easy to spot.
function outline(ctx, X, Y, tint) {
  ctx.fillStyle = tint;
  ctx.fillRect(X, Y, TILE, TILE);
  ctx.lineWidth = 1;
  for (const [inset, color] of [[0, "#fff"], [1, "#000"], [2, "#fff"]]) {
    ctx.strokeStyle = color;
    ctx.strokeRect(X + inset + 0.5, Y + inset + 0.5, 63 - inset * 2, 63 - inset * 2);
  }
}

// `sheet` is the 7 x 6 tile image; `scale` and the offset map logical pixels to canvas pixels.
export function drawBoard(ctx, game, sheet, scale = 1, dx = 0, dy = 0) {
  ctx.setTransform(scale, 0, 0, scale, dx, dy);
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#c0c0c0";
  ctx.fillRect(0, 0, BOARD_W, BOARD_H);
  const hinted = new Set(game.hint ?? []);
  for (const p of DRAW_ORDER) {
    if (!game.present[p.index]) continue;
    const { x: X, y: Y } = tileRect(p), v = game.values[p.index];
    ctx.drawImage(sheet, (v % 7) * TILE, Math.floor(v / 7) * TILE, TILE, TILE, X, Y, TILE, TILE);
    if (p.index === game.selected) outline(ctx, X, Y, "#0000004d");
    else if (hinted.has(p.index)) outline(ctx, X, Y, "#ffe14059");
    edges(ctx, game, p, X, Y);
  }
}
