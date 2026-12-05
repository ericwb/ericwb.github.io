import {points, neighbors, row} from './model.mjs';
export const x = i => 60 + (i%7)*64;
export const y = i => 60 + row(i)*64;
const fox = '<path fill="#bd502c" d="M-22-18l14 6q9-5 17 0l13-8-3 22L1 20-18 5z"/><path fill="#ffdfa1" d="m-20-1 14 5 7 13 6-13 13-7-6 12L1 20-13 10z"/><path fill="#2c2720" d="m-11-3 6 2-2 3zm23-1-4 6-2-3zM-3 14h8l-4 5z"/>';
const goose = `
  <g stroke-linejoin="round" stroke-linecap="round">
    <path d="m-6 10-1 6 4 1m5-7 1 6 4 1" fill="none" stroke="#c47232" stroke-width="1.8"/>
    <path d="M-20 2l7 2Q-7 0 0 2q5 0 6-10l-1-7q-1-5 4-6 5-1 6 4l-1 3-4 1 1 9q2 12-9 16-12 3-18-6z"
      fill="#fffefa" stroke="#806e57" stroke-width="1.25"/>
    <path d="M-16 5q7 2 15-1-3 6-11 5z" fill="#e1ded3"/>
    <path d="m14-18 6 3-1 1-6-1z" fill="#d88030"/>
    <circle cx="11.1" cy="-17.7" r="1" fill="#483d32"/>
  </g>`;
export function boardArt(s, selected = null, targets = []) {
  const lines = points.flatMap(i => neighbors.get(i).filter(j => j>i).map(j =>
    '<path d="M'+x(i)+' '+y(i)+'L'+x(j)+' '+y(j)+'"/>')).join('');
  const pieces = points.map(i => {
    const piece = i === s.fox ? fox : s.geese.includes(i) ? goose : '';
    const target = targets.includes(i);
    return '<g transform="translate('+x(i)+' '+y(i)+')">'+
      (piece ? '<circle cy="3" r="24" fill="#655138"/><circle r="24" fill="'+(i===s.fox?'#653422':'#cbb583')+'" stroke="#4a3c28" stroke-width="1.6"/><circle cy="-1" r="20.8" fill="'+(i===s.fox?'#f1aa66':'#eee1bf')+'"/>'+piece :
      '<circle r="'+(target?8:3.1)+'" fill="'+(target?'#20715a':'#574b35')+'"/>')+
      (selected===i || target ? '<circle r="'+(target?14:28)+'" fill="none" stroke="#226b53" stroke-width="3"/>' : '')+'</g>';
  }).join('');
  return '<rect width="504" height="504" rx="18" fill="#6c4c33"/><rect x="5" y="4" width="494" height="493" rx="15" fill="#e5c99a"/><rect x="13" y="12" width="478" height="476" rx="10" fill="none" stroke="#ab8859"/><path fill="#eed9b2" stroke="#bc9b6e" d="M156 28h192v128h128v192H348v128H156V348H28V156h128z"/><g stroke="#9b825c" stroke-width="2" fill="none">'+lines+'</g>'+pieces;
}
