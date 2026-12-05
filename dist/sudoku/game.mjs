import {units, peers, conflicts, row, col, LEVELS} from './model.mjs';
import {newGame, restore, editable, place, toggleNote, erase, undo, restart, fillNotes, nextHint, formatTime} from './session.mjs';
import {enableAudio, soundEffect, toggleSound, soundEnabled} from './audio.mjs';

const el = id => document.getElementById(id);
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch {} },
  remove(key) { try { localStorage.removeItem(key); } catch {} },
};
const SAVE = 'sudoku-game', SOLVED = 'sudoku-solved', MISTAKES = 'sudoku-mark-mistakes', LEVEL = 'sudoku-level';
const bestKey = level => 'sudoku-best-' + level;
const title = level => level[0].toUpperCase() + level.slice(1);
const peerSets = peers.map(p => new Set(p));

let game, selected = null, focusDigit = 0, notesMode = false, paused = false, last = performance.now(), busy = false;
const cells = [], padButtons = [];

for (let b = 0; b < 9; b++) {
  const group = document.createElement('div');
  group.className = 'box';
  for (const i of units[18 + b]) {
    const cell = document.createElement('button');
    cell.className = 'cell';
    cell.tabIndex = -1;
    cell.style.setProperty('--w', row(i) + col(i));
    cell.addEventListener('click', () => { select(i); pressDigitHint(); });
    cell.addEventListener('animationend', () => cell.classList.remove('flash', 'hinted'));
    cells[i] = cell;
    group.append(cell);
  }
  el('board').append(group);
}
for (let d = 1; d <= 9; d++) {
  const button = document.createElement('button');
  button.innerHTML = d + '<small></small>';
  button.addEventListener('click', () => pressDigit(d));
  padButtons[d] = button;
  el('pad').append(button);
}

const say = text => { el('message').textContent = text; };
function pressDigitHint() {
  if (selected === null || !editable(game, selected)) return;
  say(notesMode ? 'Notes are on: numbers go in as pencil marks.' : 'Choose a number. Shift+number adds a pencil note.');
}
function running() {
  return game && !paused && !busy && !game.solved && !document.hidden && !el('help').open && !el('won').open;
}
function tick() {
  const now = performance.now();
  if (running()) game.elapsed += now - last;
  last = now;
  el('clock').textContent = formatTime(game?.elapsed ?? 0);
}
function save() {
  if (!game) return;
  if (game.solved) store.remove(SAVE);
  else store.set(SAVE, JSON.stringify({...game, history: game.history.slice(-200)}));
}

function render() {
  if (!game) return;
  const clash = conflicts(game.values), markAll = el('show-mistakes').checked;
  const digit = selected !== null && game.values[selected] ? game.values[selected] : focusDigit;
  const counts = new Array(10).fill(0);
  for (let i = 0; i < 81; i++) {
    const cell = cells[i], value = game.values[i], given = !!game.puzzle[i];
    counts[value]++;
    const wrong = value && !given && value !== game.solution[i] && (markAll || game.flagged.includes(i));
    const bad = clash.has(i) || wrong;
    cell.classList.toggle('given', given);
    cell.classList.toggle('selected', selected === i);
    cell.classList.toggle('peer', selected !== null && peerSets[selected].has(i));
    cell.classList.toggle('same', !!digit && value === digit);
    cell.classList.toggle('bad', !!bad && !given);
    cell.tabIndex = i === (selected ?? 0) ? 0 : -1;
    let html = value ? String(value) : '', label;
    if (!value && game.notes[i]) {
      html = '<span class="notes">';
      for (let n = 1; n <= 9; n++) html += game.notes[i] & (1 << n) ? `<span${n === digit ? ' class="lit"' : ''}>${n}</span>` : '<span></span>';
      html += '</span>';
    }
    if (cell.dataset.html !== html) { cell.innerHTML = html; cell.dataset.html = html; }
    if (value) label = `${value}${given ? ', given' : ''}${bad && !given ? (clash.has(i) ? ', repeats' : ', wrong') : ''}`;
    else label = game.notes[i] ? 'notes ' + [1, 2, 3, 4, 5, 6, 7, 8, 9].filter(n => game.notes[i] & (1 << n)).join(' ') : 'empty';
    cell.setAttribute('aria-label', `Row ${row(i) + 1}, column ${col(i) + 1}: ${label}`);
  }
  for (let d = 1; d <= 9; d++) {
    const left = 9 - counts[d], button = padButtons[d];
    button.querySelector('small').textContent = left > 0 ? left : '';
    button.classList.toggle('done', left <= 0 && !clash.size);
    button.classList.toggle('focus', d === digit);
    button.setAttribute('aria-label', `${d}, ${Math.max(left, 0)} left`);
    button.disabled = paused || game.solved;
  }
  const canEdit = selected !== null && editable(game, selected) && !paused;
  el('undo').disabled = !game.history.length || paused || game.solved;
  el('erase').disabled = !canEdit || !(game.values[selected] || game.notes[selected]);
  el('hint').disabled = el('fill-notes').disabled = paused || game.solved;
  el('restart').disabled = game.solved || paused;
  el('notes').setAttribute('aria-pressed', String(notesMode));
  el('notes-state').textContent = notesMode ? 'on' : 'off';
  el('pause').textContent = paused ? 'Resume' : 'Pause';
  el('pause').setAttribute('aria-pressed', String(paused));
  el('pause').disabled = game.solved;
  el('veil').hidden = !paused;
  el('puzzle-label').textContent = `${title(game.level)} · No. ${game.seed}`;
  el('share').setAttribute('aria-label', `Share ${title(game.level)} puzzle number ${game.seed}`);
  const best = Number(store.get(bestKey(game.level)));
  const solved = Number(store.get(SOLVED)) || 0;
  el('record').textContent = (best > 0 ? `Best ${title(game.level)}: ${formatTime(best * 1000)} · ` : '') + `${solved} solved` + (game.mistakes ? ` · ${game.mistakes} mistake${game.mistakes > 1 ? 's' : ''}` : '');
  // Keyboard focus follows the selection (hints and undo move it).
  const active = document.activeElement;
  if (selected !== null && active?.classList.contains("cell") && active !== cells[selected]) cells[selected].focus({preventScroll: true});
  tick();
}

function select(i, focus = false) {
  if (paused || !game) return;
  selected = i;
  if (game.values[i]) focusDigit = game.values[i];
  render();
  if (focus) cells[i].focus();
}
function flash(unitList) {
  const lit = new Map();
  for (const u of unitList) units[u].forEach((i, k) => lit.set(i, Math.min(lit.get(i) ?? 9, k)));
  for (const [i, k] of lit) {
    cells[i].classList.remove('flash');
    void cells[i].offsetWidth;
    cells[i].style.setProperty('--d', k);
    cells[i].classList.add('flash');
  }
}
function put(i, digit, fromHint = false) {
  const result = place(game, i, digit);
  if (!result) return;
  if (!digit) soundEffect('erase', col(i));
  else if (result.wrong && conflicts(game.values).has(i)) soundEffect('conflict', col(i));
  else if (!fromHint) soundEffect('place', col(i));
  if (result.units.length) { flash(result.units); if (!result.solved) soundEffect('unit', col(i)); }
  if (digit) focusDigit = digit;
  if (result.solved) win();
  save();
  render();
}
function pressDigit(d) {
  enableAudio();
  if (!game || paused || game.solved) return;
  if (selected !== null && editable(game, selected)) {
    if (notesMode) {
      if (game.values[selected]) put(selected, 0);
      if (toggleNote(game, selected, d)) { soundEffect('note', col(selected)); save(); }
      render();
    } else put(selected, game.values[selected] === d ? 0 : d);
  } else {
    focusDigit = focusDigit === d ? 0 : d;
    render();
  }
}
function note(d) {
  if (selected === null || !editable(game, selected) || paused) return;
  if (game.values[selected]) put(selected, 0);
  if (toggleNote(game, selected, d)) { soundEffect('note', col(selected)); save(); }
  render();
}
function doErase() {
  if (selected === null || paused) return;
  if (game.values[selected]) put(selected, 0);
  else if (erase(game, selected)) { soundEffect('erase', col(selected)); save(); render(); }
}
function doUndo() {
  if (paused) return;
  const i = undo(game);
  if (i === null) return;
  selected = i;
  soundEffect('erase', col(i));
  say('Undone.');
  save();
  render();
}
function doHint() {
  if (paused || game.solved) return;
  enableAudio();
  const step = nextHint(game, selected);
  if (!step) return;
  selected = step.cell;
  soundEffect('hint', col(step.cell));
  if (!step.fix) put(step.cell, step.digit, true);
  cells[step.cell].classList.remove('hinted');
  void cells[step.cell].offsetWidth;
  cells[step.cell].classList.add('hinted');
  say(step.text);
  save();
  render();
}
function setPaused(on) {
  if (game.solved) on = false;
  tick();
  paused = on;
  el('veil-text').textContent = 'Paused';
  render();
  if (paused) el('resume').focus();
  else cells[selected ?? 0].focus();
}

function win() {
  selected = null;
  focusDigit = 0;
  const seconds = Math.max(1, Math.floor(game.elapsed / 1000));
  game.elapsed = seconds * 1000;
  const solved = (Number(store.get(SOLVED)) || 0) + 1;
  store.set(SOLVED, String(solved));
  const previous = Number(store.get(bestKey(game.level)));
  // Hints can solve a puzzle outright, so only hint-free solves set a best time.
  const record = !game.hints && (!(previous > 0) || seconds < previous);
  if (record) store.set(bestKey(game.level), String(seconds));
  el('board').classList.add('won');
  soundEffect('win');
  say(`Solved in ${formatTime(seconds * 1000)}.`);
  el('won-kicker').textContent = record && previous > 0 ? `New ${title(game.level)} record` : `${title(game.level)} solved`;
  el('won-time').textContent = formatTime(seconds * 1000);
  const extras = [game.hints ? `${game.hints} hint${game.hints > 1 ? 's' : ''}` : 'no hints', game.mistakes ? `${game.mistakes} mistake${game.mistakes > 1 ? 's' : ''}` : 'no mistakes'];
  el('won-detail').textContent = `Puzzle No. ${game.seed} · ${extras.join(' · ')}` + (game.hints ? " · best times need a hint-free solve" : !record ? ` · best ${formatTime(previous * 1000)}` : "");
  setTimeout(() => { if (game.solved && !el('won').open) el('won').showModal(); }, 1300);
}

// A link that opens this exact puzzle, e.g. …/sudoku/?puzzle=medium-18132
export const shareLink = (level, seed, base = location.href) => {
  const url = new URL(base);
  url.search = `?puzzle=${level}-${seed}`;
  url.hash = '';
  return url.href;
};
async function share(text, note) {
  const url = shareLink(game.level, game.seed);
  // Phones get the system share sheet; desktops copy the link.
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    try { await navigator.share({title: 'Sudoku', text, url}); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url); note(`Link copied: ${url}`); }
  catch { note(`Copy this link: ${url}`); }
}

function start(level, seed = 1 + Math.floor(Math.random() * 99999), greeting = 'Choose a cell, then a number.') {
  busy = true;
  say('Shuffling a fresh puzzle…');
  el('board').classList.remove('won');
  setTimeout(() => {
    game = newGame(level, seed);
    busy = false;
    selected = null; focusDigit = 0; paused = false;
    last = performance.now();
    el('level').value = level;
    say(greeting);
    save();
    render();
  }, 20);
}

// --- Input --------------------------------------------------------------------------
document.addEventListener('keydown', e => {
  if (!game || busy || el('help').open || el('won').open) return;
  if (e.target.closest?.('select') || (e.target.tagName === 'INPUT' && e.key !== 'Escape')) return;
  if (e.altKey) return;
  const command = e.ctrlKey || e.metaKey;
  const key = e.key.length === 1 ? e.key.toLowerCase() : e.key;
  if (command && key === 'z') { e.preventDefault(); doUndo(); return; }
  if (command) return;
  if (key === 'p') { setPaused(!paused); return; }
  if (paused) return;
  const moves = {ArrowUp: -9, ArrowDown: 9, ArrowLeft: -1, ArrowRight: 1};
  if (moves[key]) {
    e.preventDefault();
    if (selected === null) return select(40, true);
    const r = row(selected), c = col(selected);
    const next = key === 'ArrowUp' ? ((r + 8) % 9) * 9 + c : key === 'ArrowDown' ? ((r + 1) % 9) * 9 + c
      : key === 'ArrowLeft' ? r * 9 + (c + 8) % 9 : r * 9 + (c + 1) % 9;
    return select(next, true);
  }
  const code = /^(?:Digit|Numpad)([0-9])$/.exec(e.code)?.[1] ?? (/^[0-9]$/.test(key) ? key : null);
  if (code !== null && code !== '0') {
    e.preventDefault();
    if (e.shiftKey || notesMode) { if (selected !== null && editable(game, selected)) note(+code); else pressDigit(+code); }
    else pressDigit(+code);
    return;
  }
  if (key === 'Backspace' || key === 'Delete' || code === '0') { e.preventDefault(); doErase(); }
  else if (key === 'n') { notesMode = !notesMode; say(notesMode ? 'Notes on: numbers go in as pencil marks.' : 'Notes off.'); render(); }
  else if (key === 'h') doHint();
  else if (key === 'u') doUndo();
  else if (key === 'f') el('fill-notes').click();
  else if (key === 'Escape') { selected = null; focusDigit = 0; render(); }
});
el('undo').onclick = doUndo;
el('erase').onclick = doErase;
el('hint').onclick = doHint;
el('notes').onclick = () => { notesMode = !notesMode; say(notesMode ? 'Notes on: numbers go in as pencil marks.' : 'Notes off.'); render(); };
el('fill-notes').onclick = () => {
  if (paused || game.solved) return;
  if (fillNotes(game)) { soundEffect('note'); say('Every empty cell now shows the numbers that could go there.'); save(); }
  render();
};
el('restart').onclick = () => {
  if (restart(game)) { soundEffect('erase'); say('Back to the start. Undo brings your entries back.'); save(); }
  selected = null;
  render();
};
el('share').onclick = () => share(`Try Sudoku ${title(game.level)} No. ${game.seed}.`, say);
el('won-share').onclick = () => share(`I solved Sudoku ${title(game.level)} No. ${game.seed} in ${formatTime(game.elapsed)}. Your turn!`,
  text => { el('won-note').textContent = text; });
el('won').addEventListener('close', () => { el('won-note').textContent = ''; });
el('pause').onclick = () => setPaused(!paused);
el('resume').onclick = () => setPaused(false);
el('new').onclick = () => start(el('level').value);
el('level').onchange = () => { store.set(LEVEL, el('level').value); start(el('level').value); };
el('show-mistakes').onchange = () => { store.set(MISTAKES, el('show-mistakes').checked ? 'on' : 'off'); render(); };
el('rules').onclick = () => { tick(); el('help').showModal(); };
el('help').addEventListener('close', () => { last = performance.now(); });
el('won').addEventListener('close', () => { if (el('won').returnValue === 'next') start(game.level); });
function showSound() {
  el('sound').textContent = soundEnabled() ? 'Sound on' : 'Sound off';
  el('sound').setAttribute('aria-pressed', String(soundEnabled()));
}
el('sound').onclick = () => { toggleSound(); showSound(); soundEffect('place'); };
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, enableAudio, true);
document.addEventListener('visibilitychange', () => { tick(); save(); });
window.addEventListener('pagehide', () => { tick(); save(); });
setInterval(tick, 250);
setInterval(save, 5000);

showSound();
el('show-mistakes').checked = store.get(MISTAKES) === 'on';
const shared = /^(easy|medium|hard|expert)-(\d{1,6})$/.exec(new URLSearchParams(location.search).get('puzzle') ?? '');
const saved = restore(store.get(SAVE));
// Drop ?puzzle= once read: the autosave resumes this puzzle, and a reload after Next puzzle must not bring it back.
if (shared) history.replaceState(null, '', location.pathname + location.hash);
if (shared && !(saved?.level === shared[1] && saved.seed === Number(shared[2])))
  start(shared[1], Number(shared[2]), `Someone shared ${title(shared[1])} No. ${shared[2]} with you. Good luck!`);
else if (saved) {
  game = saved;
  el('level').value = game.level;
  say('Welcome back. Your puzzle is where you left it.');
  render();
} else start(LEVELS.includes(store.get(LEVEL)) ? store.get(LEVEL) : 'easy');
