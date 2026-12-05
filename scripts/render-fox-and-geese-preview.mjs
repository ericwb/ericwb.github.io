// Run from the repository root with Node, rsvg-convert and ffmpeg on PATH.
import {mkdtempSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
import {opening, moves, play, computerMove, outcome} from '../dist/fox-and-geese/model.mjs';
import {boardArt} from '../dist/fox-and-geese/art.mjs';

const frames = mkdtempSync(join(tmpdir(), 'fox-geese-'));
function landscape() {
  return Array.from({length:42}, (_,i) => {
    const x = i*31, h = 40+(i*37)%90, y = 515+36*Math.sin(i/4);
    return '<path transform="translate('+x+' '+y+') scale('+h/100+')" d="M0-100l-17 40h9l-19 32h12l-23 28h33v16H4V0h32L13-28h12L7-60h9z"/>';
  }).join('');
}
function frame(s, selected, targets) {
  const heading = s.turn === 'geese' ? 'GEESE TO MOVE' : 'FOX TO MOVE';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600">
  <rect width="1200" height="600" fill="#233e33"/><circle cx="140" cy="96" r="44" fill="#d4b47a"/>
  <path d="M0 257Q170 130 295 221T610 161T950 167L1200 110V600H0" fill="#365141"/>
  <path d="M0 342Q175 230 385 302T770 230T1200 250V600H0" fill="#2e4738"/>
  <g fill="#1d342c">${landscape()}</g><path fill="#1d342c" d="M0 512q160 64 340 6t380-6 480 0v88H0z"/>
  <g fill="#f9ecc9" font-family="Georgia, serif"><text x="83" y="269" font-size="96" font-weight="bold">Fox <tspan font-size="60" font-style="italic" fill="#ebc07c">and</tspan></text>
  <text x="81" y="370" font-size="115" font-weight="bold">Geese</text></g>
  <text x="89" y="422" font-family="sans-serif" letter-spacing="4" font-size="20" fill="#eedbb2">${heading}</text>
  <g transform="translate(581 26) scale(1.08)">${boardArt(s, selected, targets)}</g></svg>`;
}
function raster(svg, dest, width) {
  execFileSync('rsvg-convert',['-w',String(width),'-o',dest],{input:svg});
}
try {
  let s = opening(), index = 0;
  raster(frame(s,null,[]),'dist/fox-and-geese/cover.png',1200);
  for (let i=0; i<16 && !outcome(s); i++) {
    const move = computerMove(s);
    const targets = moves(s).filter(m => m.from === move.from).map(m => m.to);
    for (const svg of [frame(s, move.from, targets),frame(play(s,move),null,[])])
      raster(svg,join(frames,String(index++).padStart(3,'0')+'.png'),800);
    s = play(s,move);
  }
  execFileSync('ffmpeg',['-loglevel','error','-y','-framerate','2','-i',join(frames,'%03d.png'),'-vf','fps=24','-c:v','libx264','-pix_fmt','yuv420p','-movflags','+faststart','dist/previews/fox-and-geese.mp4']);
} finally { rmSync(frames,{recursive:true,force:true}); }
