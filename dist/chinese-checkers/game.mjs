import {holes, neighbors, opening, moves, movesFrom, play, computerMove, inGoal, COLORS, SEATS} from './model.mjs';
import {boardArt, marble, x, y, WIDTH, HEIGHT, GLASS} from './art.mjs';
import {enableAudio, sound, toggleSound, soundEnabled} from './audio.mjs';

const el = id => document.getElementById(id);
const SAVE = 'chinese-checkers-game', SETUP = 'chinese-checkers-setup', WINS = 'chinese-checkers-wins';
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
};
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let state, history = [], selected = -1, hint = null, busy = false, timer = 0, config, round = 0;

// The 3D table, or the flat drawing when the browser has no WebGL.
let scene = null;
try {
  const {createScene} = await import('./scene.mjs?v=3d');
  scene = createScene(el('view'));
} catch (error) { console.warn('Showing the flat board:', error); }
const board = document.querySelector('.board');
board.classList.add(scene ? 'solid' : 'flat');

// Row and position labels for screen readers: rows 1–17 from the top.
const rowOf = i => holes[i].r + 9;
const placeInRow = holes.map((h, i) => holes.filter(o => o.r === h.r && x(holes.indexOf(o)) < x(i)).length + 1);

const buttons = holes.map((_, i) => {
  const button = document.createElement('button');
  button.className = 'hole';
  if (!scene) {
    button.style.left = x(i) / WIDTH * 100 + '%';
    button.style.top = y(i) / HEIGHT * 100 + '%';
  }
  button.onclick = () => choose(i);
  el('spots').append(button);
  return button;
});

if (scene) {
  // Clicks go to whichever marble or hole is under the pointer. The buttons stay for
  // the keyboard and screen readers, laid over their holes in the picture.
  const view = el('view');
  const usable = event => scene.pick(event.clientX, event.clientY).find(i => !buttons[i].disabled) ?? null;
  const fit = () => {
    scene.resize(board.clientWidth, board.clientHeight);
    buttons.forEach((button, i) => {
      const spot = scene.locate(i);
      button.style.left = spot.x * 100 + '%';
      button.style.top = spot.y * 100 + '%';
      button.style.width = spot.radius * 200 + '%';
    });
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

const computer = p => config.rivals === 'computer' && p !== 0;
const name = p => config.rivals === 'computer' && p === 0 ? 'You' : COLORS[state.seats[p]];
const pan = i => (x(i) - WIDTH / 2) / (WIDTH / 2) * .7;

function choose(i) {
  if (busy || state.winner !== -1 || computer(state.turn)) return;
  const move = selected >= 0 && movesFrom(state, selected).find(m => m.to === i);
  if (move) { history.push(state); perform(move); return; }
  if (state.board[i] === state.turn && i !== selected) { selected = i; sound('select', {pan: pan(i)}); }
  else selected = -1;
  hint = null;
  render();
}

async function perform(move) {
  const playing = round;
  busy = true;
  clearTimeout(timer);
  selected = -1;
  hint = null;
  const seat = state.seats[state.board[move.from]];
  const jumping = !isStep(move.path);
  if (reducedMotion.matches) sound(jumping ? 'hop' : 'step', {pan: pan(move.to)});
  else await fly(seat, move.path, jumping);
  if (playing !== round) return; // a new game began while the marble was moving
  const before = state;
  state = play(state, move);
  busy = false;
  finish(before);
  save();
  render();
}

// Animate one marble along its path, a short arc for each hop.
function fly(seat, path, jumping) {
  const playing = round;
  render({hidden: path[0]});
  if (scene) return scene.fly(path, jumping, leg => {
    if (playing === round) sound(jumping ? 'hop' : 'step', {hop: leg, pan: pan(path[leg + 1])});
  });
  const layer = el('art').querySelector('#flight');
  return new Promise(done => {
    let leg = 0, start = performance.now();
    const length = jumping ? 210 : 150;
    function frame(now) {
      if (playing !== round) { done(); return; }
      const t = Math.min(1, (now - start) / length);
      const a = path[leg], b = path[leg + 1], e = t < .5 ? 2 * t * t : 1 - (2 - 2 * t) ** 2 / 2;
      const lift = jumping ? Math.sin(Math.PI * t) : Math.sin(Math.PI * t) * .3;
      layer.innerHTML = marble(seat, x(a) + (x(b) - x(a)) * e, y(a) + (y(b) - y(a)) * e - lift * 14, 16 * (1 + lift * .22));
      if (t < 1) { requestAnimationFrame(frame); return; }
      sound(jumping ? 'hop' : 'step', {hop: leg, pan: pan(b)});
      if (++leg < path.length - 1) { start = now; requestAnimationFrame(frame); }
      else done();
    }
    requestAnimationFrame(frame);
  });
}

function finish(before) {
  if (before.winner !== -1 || state.winner === -1) return;
  if (state.winner >= 0 && config.rivals === 'computer') {
    if (state.winner === 0) store.set(WINS, String((Number(store.get(WINS)) || 0) + 1));
    sound(state.winner === 0 ? 'win' : 'lose');
  } else if (state.winner >= 0) sound('win');
}

const isStep = path => path.length === 2 && neighbors[path[0]].includes(path[1]);
function describeLast() {
  if (!state.last) return '';
  const hops = state.last.path.length - 1, who = name(state.last.player);
  return who + (isStep(state.last.path) ? ' stepped.' : ' hopped ' + (hops === 1 ? 'once.' : hops + ' times in a row.'));
}

function render(extra = {}) {
  const human = !computer(state.turn), over = state.winner !== -1;
  const targets = selected >= 0 ? movesFrom(state, selected).map(m => m.to) : [];
  const mine = !over && human && !busy ? new Set(moves(state).map(m => m.from)) : new Set();
  const view = {selected, targets, hint, focus: over ? -1 : state.turn, ...extra};
  if (scene) { scene.point(null); scene.show(state, view); }
  else el('art').innerHTML = boardArt(state, view) + '<g id="flight"></g>';
  buttons.forEach((button, i) => {
    const p = state.board[i], target = targets.includes(i);
    button.setAttribute('aria-label', `Row ${rowOf(i)}, hole ${placeInRow[i]}: ` + (p >= 0 ? COLORS[state.seats[p]] + ' marble' : 'empty') + (target ? ', legal move' : ''));
    button.setAttribute('aria-pressed', String(selected === i));
    button.disabled = !(target || mine.has(i));
  });
  const status = el('status'), info = el('hint');
  if (state.winner === -2) { status.textContent = 'A draw'; info.textContent = 'Nobody has a move left.'; }
  else if (over) {
    status.textContent = name(state.winner) === 'You' ? 'You win!' : name(state.winner) + ' wins!';
    info.textContent = `Every hole in the goal filled after ${Math.ceil(state.ply / state.seats.length)} rounds.`;
  } else {
    status.textContent = !human ? name(state.turn) + ' is thinking…' : name(state.turn) === 'You' ? 'Your turn' : name(state.turn) + ' to move';
    info.textContent = ((busy ? '' : describeLast() + ' ') + (!human ? '' : hint ? 'Hint: move the circled marble to the circled hole.' :
      selected >= 0 ? 'Choose a marked hole. One move can chain many hops.' : 'Select one of your marbles. Your goal is the dashed point.')).trim();
  }
  el('players-bar').innerHTML = state.seats.map((seat, p) =>
    `<span class="${!over && p === state.turn ? 'turn' : ''}"><i style="background:${GLASS[seat][0]}"></i>${name(p)} ${inGoal(state, p)}/10</span>`).join('');
  el('undo').disabled = busy || over || !history.length;
  el('suggest').disabled = busy || over || !human;
  if (!over && !busy && !human && !extra.hidden) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      const move = computerMove(state, config.level);
      if (move) perform(move);
    }, config.players > 2 ? 380 : 520);
  }
}

function save() {
  store.set(SAVE, JSON.stringify({config, state, history: history.slice(-60)}));
}
function readSetup() {
  config = {players: Number(el('players').value), rivals: el('rivals').value, level: el('level').value};
  el('level-row').hidden = config.rivals !== 'computer';
  store.set(SETUP, JSON.stringify(config));
}
function reset() {
  round++;
  clearTimeout(timer);
  readSetup();
  state = opening(config.players);
  history = [];
  selected = -1; hint = null; busy = false;
  save();
  render();
}
function restore() {
  try {
    const setup = JSON.parse(store.get(SETUP));
    if (setup && SEATS[setup.players]) {
      el('players').value = setup.players;
      el('rivals').value = setup.rivals === 'local' ? 'local' : 'computer';
      el('level').value = ['easy', 'medium', 'hard'].includes(setup.level) ? setup.level : 'medium';
    }
    const saved = JSON.parse(store.get(SAVE));
    if (saved?.state?.board?.length === holes.length && SEATS[saved.config?.players]?.length === saved.state.seats.length) {
      el('players').value = saved.config.players;
      el('rivals').value = saved.config.rivals;
      el('level').value = saved.config.level;
      readSetup();
      state = saved.state;
      history = Array.isArray(saved.history) ? saved.history : [];
      render();
      return;
    }
  } catch {}
  reset();
}

function showSoundSetting() {
  el('sound').textContent = soundEnabled() ? 'Sound on' : 'Sound off';
  el('sound').setAttribute('aria-pressed', String(soundEnabled()));
}
for (const type of ['pointerdown', 'click', 'change', 'keydown']) document.addEventListener(type, enableAudio, true);
el('sound').onclick = () => { toggleSound(); showSoundSetting(); if (soundEnabled()) sound('step'); };
showSoundSetting();
el('new').onclick = el('players').onchange = el('rivals').onchange = reset;
// Changing the computer's level takes effect at once, without restarting.
el('level').onchange = () => { readSetup(); save(); };
el('undo').onclick = () => {
  if (busy || !history.length) return;
  clearTimeout(timer);
  state = history.pop();
  selected = -1; hint = null;
  sound('undo');
  save();
  render();
};
el('suggest').onclick = () => {
  if (busy || computer(state.turn) || state.winner !== -1) return;
  hint = computerMove(state, 'hard', () => .5);
  selected = hint ? hint.from : -1;
  render();
};
el('rules').onclick = () => document.querySelector('dialog').showModal();
restore();
