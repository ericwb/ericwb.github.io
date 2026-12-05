import {opening, moves, play, outcome, computerMove, points, row} from './model.mjs';
import {boardArt, x, y} from './art.mjs';
import {enableAudio, soundEffect, toggleSound, soundEnabled} from './audio.mjs';
const el = id => document.getElementById(id);
let state, selected, timer;
const buttons = new Map();
for (const i of points) {
  const button = document.createElement('button');
  button.className = 'point';
  button.style.left = x(i)/504*100+'%';
  button.style.top = y(i)/504*100+'%';
  button.onclick = () => choose(i);
  el('spots').append(button);
  buttons.set(i, button);
}

function human() { return el('mode').value === 'local' || state.turn === el('mode').value; }
function choose(i) {
  if (!human() || outcome(state)) return;
  const legal = moves(state);
  const move = legal.find(m => m.from === selected && m.to === i);
  if (move) advance(move);
  else if (legal.some(m => m.from === i)) { selected = i; render(); }
}
function advance(move) {
  const side = state.turn;
  state = play(state, move);
  if (!move.end) soundEffect(move.capture !== undefined ? 'capture' : side, move.to);
  const result = outcome(state);
  if (result) soundEffect(result === 'Fox trapped' ? 'flockWin' : 'foxWin');
  selected = state.turn === 'fox' && human() ? state.fox : null;
  render();
}
function render() {
  clearTimeout(timer);
  const legal = moves(state), result = outcome(state, legal);
  const targets = !result && human() ? legal.filter(m => m.from === selected).map(m => m.to) : [];
  el('art').innerHTML = boardArt(state, result ? null : selected, targets);
  for (const [i, button] of buttons) {
    const piece = i === state.fox ? 'Fox' : state.geese.includes(i) ? 'Goose' : 'Empty';
    button.setAttribute('aria-label', piece+' '+String.fromCharCode(65+i%7)+(7-row(i))+(targets.includes(i)?', legal move':''));
    button.setAttribute('aria-pressed', String(selected === i));
    button.disabled = !!result || !human() || !(targets.includes(i) || legal.some(m => m.from === i));
  }
  el('status').textContent = result ? (result === 'Fox trapped' ? 'The geese win!' : 'The fox wins!') : state.turn === 'fox' ? 'Fox to move' : 'Geese to move';
  el('hint').textContent = result || (!human() ? 'Computer is thinking…' : state.chain ? 'Jump again or end your turn.' : selected !== null ? 'Choose a marked point.' : 'Select a goose to see its moves.');
  el('count').textContent = state.geese.length+' geese on board';
  el('end').hidden = !(state.chain && human() && !result);
  if (!result && !human()) timer = setTimeout(() => advance(computerMove(state)), 450);
}
function reset() {
  state = opening(Number(el('size').value));
  selected = human() && state.turn === 'fox' ? state.fox : null;
  render();
}
function showSoundSetting() {
  el('sound').textContent = soundEnabled() ? 'Sound on' : 'Sound off';
  el('sound').setAttribute('aria-pressed', String(soundEnabled()));
}
document.addEventListener('pointerdown', enableAudio, true);
document.addEventListener('click', enableAudio, true);
document.addEventListener('change', enableAudio, true);
el('sound').onclick = () => {
  toggleSound();
  showSoundSetting();
  if (soundEnabled()) soundEffect('geese');
};
showSoundSetting();
el('end').onclick = () => advance({end:true});
el('new').onclick = el('mode').onchange = el('size').onchange = reset;
el('rules').onclick = () => document.querySelector('dialog').showModal();
reset();
