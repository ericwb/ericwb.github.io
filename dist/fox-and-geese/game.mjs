import {opening, moves, play, outcome, computerMove, points, row} from './model.mjs';
import {boardArt, x, y} from './art.mjs';
import {enableAudio, soundEffect, toggleSound, soundEnabled} from './audio.mjs';
const el = id => document.getElementById(id);
let state, selected, timer, scene = null;
// The 3D table, or the flat drawing when the browser has no WebGL.
try {
  const {createScene} = await import('./scene.mjs?v=3d');
  scene = createScene(el('view'));
} catch (error) { console.warn('Showing the flat board:', error); }
const board = document.querySelector('.board');
board.classList.add(scene ? 'solid' : 'flat');
const buttons = new Map();
for (const i of points) {
  const button = document.createElement('button');
  button.className = 'point';
  if (!scene) {
    button.style.left = x(i)/504*100+'%';
    button.style.top = y(i)/504*100+'%';
  }
  button.onclick = () => choose(i);
  el('spots').append(button);
  buttons.set(i, button);
}

if (scene) {
  // Clicks go to whichever piece or hole is under the pointer. The buttons stay for
  // the keyboard and screen readers, laid over their points in the picture.
  const view = el('view'), usable = event => {
    const list = scene.pick(event.clientX,event.clientY).filter(i => !buttons.get(i).disabled);
    // A head can hide the marked point behind it, so a marked point under the pointer wins.
    const marked = list.find(i => moves(state).some(m => m.from === selected && m.to === i));
    return marked ?? list[0] ?? null;
  };
  const fit = () => {
    scene.resize(board.clientWidth,board.clientHeight);
    for (const [i, button] of buttons) {
      const {x:left, y:top, radius} = scene.locate(i);
      button.style.left = left*100+'%';
      button.style.top = top*100+'%';
      button.style.width = radius*190+'%';
    }
  };
  new ResizeObserver(fit).observe(board);
  fit();
  view.onclick = event => { const i = usable(event); if (i !== null) choose(i); };
  view.onpointermove = event => {
    if (event.pointerType === 'touch') return;
    const i = usable(event);
    view.style.cursor = i === null ? '' : 'pointer';
    scene.point(i);
  };
  view.onpointerleave = () => scene.point(null);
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
  render(move.end ? null : move);
}
function render(move = null, fresh = false) {
  clearTimeout(timer);
  const legal = moves(state), result = outcome(state, legal);
  const targets = !result && human() ? legal.filter(m => m.from === selected).map(m => m.to) : [];
  const shown = result ? null : selected;
  if (scene) { scene.point(null); scene.show({...state, fresh}, {move, selected:shown, targets}); }
  else el('art').innerHTML = boardArt(state, shown, targets);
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
  if (!result && !human()) timer = setTimeout(() => advance(computerMove(state)), 700);
}
function reset() {
  state = opening(Number(el('size').value));
  selected = human() && state.turn === 'fox' ? state.fox : null;
  render(null, true);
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
