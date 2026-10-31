// node scripts/render-solitaire-cover.mjs /path/to/@napi-rs/canvas/index.js
import { pathToFileURL } from 'node:url';
import { writeFile } from 'node:fs/promises';

const { createCanvas } = await import(pathToFileURL(process.argv[2]).href);
const canvas = createCanvas(1200, 600);
const c = canvas.getContext('2d');
const W = 132, H = 187, gap = 14, left = 96, top = 48, row = 260;
const xFor = (column) => left + column * (W + gap);

const wood = c.createLinearGradient(0, 0, 1200, 600);
wood.addColorStop(0, '#704d39');
wood.addColorStop(.5, '#472b23');
wood.addColorStop(1, '#271b1c');
c.fillStyle = wood;
c.fillRect(0, 0, 1200, 600);
c.fillStyle = '#d1aa75';
c.fillRect(17, 17, 1166, 566);
const felt = c.createRadialGradient(580, 280, 25, 580, 280, 640);
felt.addColorStop(0, '#287a5c');
felt.addColorStop(1, '#0d362e');
c.fillStyle = felt;
c.fillRect(28, 28, 1144, 544);
for (let i = 0; i < 420; i++) {
  const x = (i * 541) % 1140 + 29, y = (i * 733) % 540 + 30;
  c.fillStyle = i % 3 ? '#ffffff07' : '#00180f09';
  c.fillRect(x, y, 2, 2);
}

function shape(x, y, width = W, height = H, radius = 8) {
  c.beginPath();
  c.roundRect(x, y, width, height, radius);
}
function paperDepth(x, y, depth) {
  if (depth < 1) return;
  c.save();
  c.shadowColor = '#001b1677';
  c.shadowBlur = 10;
  c.shadowOffsetY = 5;
  c.fillStyle = '#eee8dc';
  shape(x + Math.min(3, Math.ceil(depth / 4)), y + depth);
  c.fill();
  c.shadowBlur = 0;
  c.shadowOffsetY = 0;
  for (let py = y + H; py < y + H + depth; py += 3) {
    c.fillStyle = py % 2 ? '#bdb4a6' : '#fffdf5';
    c.fillRect(x + 6, py, W - 5, Math.min(2, y + H + depth - py));
  }
  c.restore();
}
function back(x, y, depth = 0) {
  paperDepth(x, y, depth);
  c.save();
  c.shadowColor = '#031b16a0';
  c.shadowBlur = 10;
  c.shadowOffsetY = 4;
  c.fillStyle = '#e5e2d5';
  shape(x, y);
  c.fill();
  c.shadowBlur = 0;
  c.fillStyle = '#244e62';
  shape(x + 5, y + 5, W - 10, H - 10, 5);
  c.fill();
  c.strokeStyle = '#9fc4bd';
  c.lineWidth = 2;
  c.strokeRect(x + 15, y + 15, W - 30, H - 30);
  c.fillStyle = '#dce9dc';
  c.font = '49px Georgia';
  c.textAlign = 'center';
  c.fillText('✧', x + W / 2, y + H / 2 + 16);
  c.restore();
}
function corner(x, y, rank, suit, upsideDown = false) {
  c.save();
  if (upsideDown) {
    c.translate(x + W, y + H);
    c.rotate(Math.PI);
  } else c.translate(x, y);
  c.fillStyle = suit === '♥' || suit === '♦' ? '#b53531' : '#28384a';
  c.textAlign = 'center';
  c.font = 'bold 25px Georgia';
  c.fillText(rank, 16, 27);
  c.font = '18px Georgia';
  c.fillText(suit, 16, 47);
  c.restore();
}
function court(x, y, rank, color) {
  c.strokeStyle = color;
  c.lineWidth = 1.5;
  c.strokeRect(x + 34, y + 27, W - 68, H - 54);
  for (const [dy, flip] of [[61, false], [H - 61, true]]) {
    c.save();
    c.translate(x + W / 2, y + dy);
    if (flip) c.rotate(Math.PI);
    c.fillStyle = '#d9ad59';
    c.beginPath();
    c.moveTo(-18, -15); c.lineTo(-13, -32); c.lineTo(0, -20);
    c.lineTo(13, -32); c.lineTo(18, -15); c.fill();
    c.fillStyle = '#e5b78d';
    c.beginPath(); c.ellipse(0, 1, 14, 19, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = color;
    c.beginPath(); c.moveTo(-25, 38); c.lineTo(-17, 19);
    c.lineTo(17, 19); c.lineTo(25, 38); c.fill();
    c.restore();
  }
  c.fillStyle = color;
  c.font = 'bold 19px Georgia';
  c.textAlign = 'center';
  c.fillText(rank, x + W / 2, y + H / 2 + 7);
}
const pipRows = {
  2: [[.5, .22], [.5, .78]],
  3: [[.5, .22], [.5, .5], [.5, .78]],
  7: [[.27, .18], [.73, .18], [.5, .33], [.27, .5], [.73, .5], [.27, .82], [.73, .82]],
  8: [[.27, .18], [.73, .18], [.5, .33], [.27, .5], [.73, .5], [.5, .67], [.27, .82], [.73, .82]],
  9: [[.27, .18], [.73, .18], [.27, .39], [.73, .39], [.5, .5], [.27, .61], [.73, .61], [.27, .82], [.73, .82]],
  10: [[.27, .17], [.73, .17], [.5, .28], [.27, .39], [.73, .39], [.27, .61], [.73, .61], [.5, .72], [.27, .83], [.73, .83]],
};
function front(x, y, rank, suit, depth = 0) {
  paperDepth(x, y, depth);
  c.save();
  c.shadowColor = '#031b16a0';
  c.shadowBlur = 10;
  c.shadowOffsetY = 4;
  c.fillStyle = '#fffefa';
  shape(x, y);
  c.fill();
  c.shadowBlur = 0;
  c.strokeStyle = '#d6d0bf';
  c.lineWidth = 1;
  c.stroke();
  const color = suit === '♥' || suit === '♦' ? '#b53531' : '#28384a';
  corner(x, y, rank, suit);
  corner(x, y, rank, suit, true);
  c.fillStyle = color;
  c.textAlign = 'center';
  if (['J', 'Q', 'K'].includes(rank)) court(x, y, rank, color);
  else if (rank === 'A') {
    c.font = '72px Georgia';
    c.fillText(suit, x + W / 2, y + H / 2 + 22);
  } else {
    c.font = '29px Georgia';
    for (const [px, py] of pipRows[Number(rank)] || [])
      c.fillText(suit, x + W * px, y + H * py + 10);
  }
  c.restore();
}
function emptyFoundation(x, y, suit) {
  c.save();
  c.strokeStyle = '#aacdb488';
  c.lineWidth = 2;
  c.setLineDash([7, 5]);
  shape(x, y);
  c.stroke();
  c.setLineDash([]);
  c.fillStyle = '#a9d2b8';
  c.font = '49px Georgia';
  c.textAlign = 'center';
  c.fillText(suit, x + W / 2, y + H / 2 + 17);
  c.restore();
}

back(xFor(0), top, 8);
c.fillStyle = '#071e1cba';
shape(xFor(0) + W - 32, top + H - 24, 26, 19, 9);
c.fill();
c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = '13px sans-serif';
c.fillText('16', xFor(0) + W - 19, top + H - 10);
front(xFor(1), top, '9', '♦', 1);
front(xFor(3), top, 'A', '♠');
front(xFor(4), top, '2', '♥');
front(xFor(5), top, '3', '♣');
emptyFoundation(xFor(6), top, '♦');

const columns = [['K', '♠'], ['Q', '♥'], ['J', '♣'], ['10', '♦'], ['9', '♠'], ['8', '♥'], ['7', '♣']];
for (let i = 0; i < 7; i++) {
  const x = xFor(i);
  for (let j = 0; j < i; j++) back(x, row + j * 18);
  front(x, row + i * 18, ...columns[i]);
}
await writeFile(new URL('../dist/solitaire/cover.png', import.meta.url), canvas.toBuffer('image/png'));
