import { rank, suit, SUITS } from "./engine.mjs";

const RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const pipLayouts = {
  2: [[50, 21], [50, 79, 1]],
  3: [[50, 20], [50, 50], [50, 80, 1]],
  4: [[29, 21], [71, 21], [29, 79, 1], [71, 79, 1]],
  5: [[29, 21], [71, 21], [50, 50], [29, 79, 1], [71, 79, 1]],
  6: [[29, 19], [71, 19], [29, 50], [71, 50], [29, 81, 1], [71, 81, 1]],
  7: [[29, 19], [71, 19], [50, 34], [29, 50], [71, 50], [29, 81, 1], [71, 81, 1]],
  8: [[29, 19], [71, 19], [50, 34], [29, 50], [71, 50], [50, 66, 1], [29, 81, 1], [71, 81, 1]],
  9: [[29, 18], [71, 18], [29, 39], [71, 39], [50, 50], [29, 61, 1], [71, 61, 1], [29, 82, 1], [71, 82, 1]],
  10: [[29, 17], [71, 17], [50, 28], [29, 39], [71, 39], [29, 61, 1], [71, 61, 1], [50, 72, 1], [29, 83, 1], [71, 83, 1]],
};

function courtArt(r, s) {
  const ink = s === 0 || s === 2 ? "#28384a" : "#b53531";
  const robe = r === 12 ? "#b63739" : r === 13 ? "#253d77" : "#29766c";
  const gold = "#d7ad54";
  const motif = r === 12
    ? '<path d="M26 21l4-9 6 5 6-8 6 8 6-5 4 9z"/>'
    : r === 13
      ? '<path d="M24 22l4-12 7 8 7-12 7 12 7-8 4 12z"/>'
      : '<path d="M27 22l4-11 11 7 11-7 4 11z"/>';
  const portrait = `<g stroke="#25323a" stroke-width="1.35" stroke-linejoin="round">
    <path d="M10 74Q10 52 28 47L42 55 56 47Q74 52 74 74Z" fill="${robe}"/>
    <path d="M19 69l10-18 13 12 13-12 10 18" fill="none" stroke="${gold}" stroke-width="3"/>
    <path d="M35 46v12l7 5 7-5V46" fill="#e5b68d"/>
    <path d="M30 25Q31 15 42 15T54 25L53 41Q50 52 42 53 34 52 31 41Z" fill="#efc6a0"/>
    <path d="M30 28q-5-15 12-16 17 1 12 16l-5-5-7 2-7-2z" fill="#4c302b"/>
    <path d="M35 35h3m8 0h3" stroke-width="2"/><path d="M39 43q3 2 6 0" fill="none"/>
    <g fill="${gold}">${motif}</g>
    <path d="M12 65l-6-24m66 24 6-24" stroke="${gold}" stroke-width="3"/>
    <circle cx="42" cy="66" r="3" fill="${gold}"/>
    <text x="42" y="78" text-anchor="middle" font-size="13" stroke="none" fill="${ink}">${SUITS[s]}</text>
  </g>`;
  return `<svg class="court-art" viewBox="0 0 84 166" aria-hidden="true"><rect x="1" y="1" width="82" height="164" rx="3" fill="#fffefa" stroke="${ink}" stroke-width="1.6"/><g>${portrait}</g><g transform="translate(84 166) rotate(180)">${portrait}</g><path d="M9 83h66" stroke="${gold}" stroke-width="2"/></svg>`;
}

export function face(id) {
  const r = rank(id), s = suit(id), symbol = SUITS[s];
  const corner = `<span class="card-corner"><b>${RANKS[r]}</b><span>${symbol}</span></span>`;
  const middle = r === 1
    ? `<span class="ace-pip">${symbol}</span>`
    : r >= 11
      ? courtArt(r, s)
      : `<span class="pip-field">${pipLayouts[r].map(([x, y, flipped]) => `<span class="face-pip${flipped ? " flipped" : ""}" style="left:${x}%;top:${y}%">${symbol}</span>`).join("")}</span>`;
  return `${corner}${middle}<span class="card-corner opposite"><b>${RANKS[r]}</b><span>${symbol}</span></span>`;
}
