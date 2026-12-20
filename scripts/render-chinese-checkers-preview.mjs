// Renders dist/chinese-checkers/cover.png and dist/previews/chinese-checkers.mp4
// from the real model and board art, with seeded computer players.
// Run from the repository root with Node, rsvg-convert and ffmpeg on PATH.
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {opening, play, computerMove, COLORS} from '../dist/chinese-checkers/model.mjs';
import {boardArt, WIDTH, HEIGHT} from '../dist/chinese-checkers/art.mjs';

let seed = 11;
const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const frames = mkdtempSync(join(tmpdir(), 'chinese-checkers-'));
const scale = 560 / HEIGHT;

function frame(s, caption) {
  const glow = Array.from({length: 18}, (_, k) =>
    `<circle cx="${(k * 173) % 1200}" cy="${40 + (k * 97) % 520}" r="${2 + (k % 3)}" fill="#f6d9a8" opacity="${.12 + (k % 4) * .05}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600">
  <defs><radialGradient id="bg" cx="70%" cy="50%" r="75%"><stop offset="0" stop-color="#57283c"/><stop offset="1" stop-color="#1f0e17"/></radialGradient></defs>
  <rect width="1200" height="600" fill="url(#bg)"/>${glow}
  <g fill="#f8ead6" font-family="Baskerville, Georgia, serif"><text x="78" y="262" font-size="104" font-weight="bold">Chinese</text>
  <text x="80" y="372" font-size="104" font-style="italic" fill="#e9bd6f">Checkers</text></g>
  <text x="84" y="428" font-family="sans-serif" letter-spacing="4" font-size="20" fill="#e7cfc2">${caption}</text>
  <g transform="translate(${1200 - 40 - WIDTH * scale} 20) scale(${scale})">${boardArt(s, {focus: s.winner === -1 ? s.turn : -1})}</g></svg>`;
}
function raster(svg, dest, width) {
  execFileSync('rsvg-convert', ['-w', String(width), '-o', dest], {input: svg});
}
try {
  // Cover: a three-player race, a dozen rounds in.
  let s = opening(3);
  for (let i = 0; i < 36; i++) s = play(s, computerMove(s, 'hard', random));
  raster(frame(s, 'HOP ACROSS THE STAR'), 'dist/chinese-checkers/cover.png', 1200);
  // Preview: a six-player opening, one frame per move.
  s = opening(6);
  let index = 0;
  for (let i = 0; i < 48 && s.winner === -1; i++) {
    raster(frame(s, `${COLORS[s.seats[s.turn]].toUpperCase()} TO MOVE`), join(frames, String(index++).padStart(3, '0') + '.png'), 800);
    s = play(s, computerMove(s, 'hard', random));
  }
  execFileSync('ffmpeg', ['-loglevel', 'error', '-y', '-framerate', '4', '-i', join(frames, '%03d.png'), '-vf', 'fps=24',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', 'dist/previews/chinese-checkers.mp4']);
} finally { rmSync(frames, {recursive: true, force: true}); }
