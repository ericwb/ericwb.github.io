// SVG board art: a walnut star with tinted corners and glass marbles.
import {holes, corners, tips} from './model.mjs';

export const WIDTH = 640, HEIGHT = 700;
const SIZE = 24, CX = WIDTH / 2, CY = HEIGHT / 2;
export const x = i => CX + SIZE * Math.sqrt(3) * (holes[i].q + holes[i].r / 2);
export const y = i => CY + SIZE * 1.5 * holes[i].r;
const round = v => Math.round(v * 10) / 10;

// Marble glass by seat corner: [base, light, dark].
export const GLASS = [
  ['#d8343c', '#ff9c93', '#7a1020'],
  ['#f0a42a', '#ffe08a', '#93550c'],
  ['#2fa35c', '#9ff0b0', '#0f5530'],
  ['#2f6fd6', '#a7c8ff', '#123a85'],
  ['#8c4fd0', '#d8b4ff', '#44207a'],
  ['#ece6d8', '#ffffff', '#8f8673'],
];
const TINT = ['#e9a89e', '#f0cf8f', '#a9d7a7', '#a7c0e6', '#c9b0e3', '#e6e0d2'];

// The star outline: each corner's tip pushed outward, joined through the
// six inner corners of the hexagon.
function star() {
  const pts = [];
  for (let c = 0; c < 6; c++) {
    const t = tips[c], tx = x(t) - CX, ty = y(t) - CY, len = Math.hypot(tx, ty);
    pts.push([CX + tx * (len + 34) / len, CY + ty * (len + 34) / len]);
    // Inner corner between tip c and tip c+1 sits at angle halfway between them.
    const n = tips[(c + 1) % 6], nx = x(n) - CX, ny = y(n) - CY;
    const ang = Math.atan2(ty + ny, tx + nx), inner = 8 * SIZE * Math.sqrt(3) / 2 * 1.0 + 30;
    pts.push([CX + Math.cos(ang) * inner, CY + Math.sin(ang) * inner]);
  }
  return 'M' + pts.map(([a, b]) => round(a) + ' ' + round(b)).join('L') + 'Z';
}
const outline = star();

function cornerShape(c) {
  const ids = corners[c];
  // The three extreme holes of the triangle, pushed out a little from its centroid.
  const cx = ids.reduce((a, i) => a + x(i), 0) / ids.length, cy = ids.reduce((a, i) => a + y(i), 0) / ids.length;
  const far = ids.map(i => [x(i), y(i)]).sort((a, b) => Math.hypot(b[0] - cx, b[1] - cy) - Math.hypot(a[0] - cx, a[1] - cy)).slice(0, 3);
  return 'M' + far.map(([a, b]) => round(cx + (a - cx) * 1.42) + ' ' + round(cy + (b - cy) * 1.42)).join('L') + 'Z';
}
const cornerPaths = corners.map((_, c) => cornerShape(c));

const defs = '<defs>' + GLASS.map(([base, light, dark], c) =>
  `<radialGradient id="m${c}" cx="38%" cy="32%" r="70%"><stop offset="0" stop-color="${light}"/><stop offset=".45" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></radialGradient>`).join('') +
  '<radialGradient id="hole" cx="50%" cy="40%" r="60%"><stop offset="0" stop-color="#2a170d"/><stop offset="1" stop-color="#5b3a22"/></radialGradient>' +
  '<linearGradient id="wood" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#9a6438"/><stop offset=".5" stop-color="#7d4c29"/><stop offset="1" stop-color="#5e361c"/></linearGradient>' +
  '<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="1.2"/></filter></defs>';

// Fine grain lines across the board, clipped to the star.
const grain = Array.from({length: 34}, (_, k) => {
  const yy = 20 + k * 18 + (k % 3) * 3;
  return `<path d="M0 ${yy}C150 ${yy - 10 + (k % 5) * 4} 420 ${yy + 12 - (k % 4) * 5} 600 ${yy + 2}"/>`;
}).join('');

export function marble(seat, cx, cy, r = 16) {
  return `<g transform="translate(${round(cx)} ${round(cy)})"><ellipse cx="1.5" cy="${r * .35}" rx="${r * .95}" ry="${r * .55}" fill="#1c0e06" opacity=".45" filter="url(#soft)"/>` +
    `<circle r="${r}" fill="url(#m${seat})"/><circle r="${r - .6}" fill="none" stroke="#000" stroke-opacity=".22"/>` +
    `<ellipse cx="${-r * .32}" cy="${-r * .4}" rx="${r * .33}" ry="${r * .2}" fill="#fff" opacity=".75" transform="rotate(-30 ${-r * .32} ${-r * .4})"/></g>`;
}

// s: game state; options: selected hole, target holes, hint {from,to},
// hidden hole (marble in flight), and which corners to tint brighter.
export function boardArt(s, {selected = -1, targets = [], hint = null, hidden = -1, focus = -1} = {}) {
  const parts = [defs,
    `<path d="${outline}" fill="#3b2213" stroke="#3b2213" stroke-width="30" stroke-linejoin="round" transform="translate(0 7)"/>`,
    `<path d="${outline}" fill="url(#wood)" stroke="url(#wood)" stroke-width="30" stroke-linejoin="round"/>`,
    `<clipPath id="starclip"><path d="${outline}"/></clipPath><g clip-path="url(#starclip)" stroke="#4d2c16" stroke-opacity=".28" fill="none" stroke-width="1.4">${grain}</g>`,
    `<path d="${outline}" fill="none" stroke="#c8925a" stroke-opacity=".5" stroke-width="2" stroke-linejoin="round"/>`];
  // Corner triangles in the seat colors; unseated corners stay plain wood.
  for (let c = 0; c < 6; c++) {
    const seated = s.seats.includes(c);
    const mine = focus >= 0 && c === s.seats[focus], goal = focus >= 0 && c === (s.seats[focus] + 3) % 6;
    // The player to move sees their goal in their own color, dashed.
    const tint = goal && !seated ? TINT[s.seats[focus]] : seated ? TINT[c] : '#c79a6a';
    parts.push(`<path d="${cornerPaths[c]}" fill="${tint}" fill-opacity="${mine ? .6 : goal ? .42 : seated ? .34 : .14}" stroke="${goal ? TINT[s.seats[focus]] : tint}" stroke-opacity="${mine || goal ? .95 : .4}" stroke-width="${mine || goal ? 3 : 1.5}"${goal ? ' stroke-dasharray="9 6"' : ''} stroke-linejoin="round"/>`);
  }
  // The last move's path, as a faint trail.
  if (s.last && s.last.path.length > 1) {
    const d = 'M' + s.last.path.map(i => round(x(i)) + ' ' + round(y(i))).join('L');
    parts.push(`<path d="${d}" fill="none" stroke="${GLASS[s.seats[s.last.player]][1]}" stroke-opacity=".55" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="2 9"/>`);
  }
  for (let i = 0; i < holes.length; i++) {
    const hx = x(i), hy = y(i), p = s.board[i];
    parts.push(`<circle cx="${round(hx)}" cy="${round(hy)}" r="7.5" fill="url(#hole)"/><circle cx="${round(hx)}" cy="${round(hy + 1.2)}" r="7.5" fill="none" stroke="#d9a873" stroke-opacity=".35" stroke-width="1"/>`);
    if (p >= 0 && i !== hidden) parts.push(marble(s.seats[p], hx, hy));
    if (i === selected) parts.push(`<circle cx="${round(hx)}" cy="${round(hy)}" r="20.5" fill="none" stroke="#fff4d6" stroke-width="3"/>`);
  }
  for (const t of targets) {
    const glass = s.seats[s.board[selected]] ?? s.seats[s.turn];
    parts.push(`<circle class="target" cx="${round(x(t))}" cy="${round(y(t))}" r="9" fill="${GLASS[glass][0]}" fill-opacity=".55" stroke="#fff4d6" stroke-width="2.5"/>`);
  }
  if (hint) for (const i of [hint.from, hint.to])
    parts.push(`<circle class="hint" cx="${round(x(i))}" cy="${round(y(i))}" r="21" fill="none" stroke="#ffe7a1" stroke-width="3" stroke-dasharray="6 5"/>`);
  return parts.join('');
}
