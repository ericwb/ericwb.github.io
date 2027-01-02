import {COLS, TOP, DEPTH, CELLS, SEASONS, STAGES, COST, TRUNK_COST, TRUNK_ROOTS, MAX_HEIGHT, MAX_LEAN, WATER, TAPROOT, OLD_GROWTH, SPECIES, cell, xOf, hOf, seasonOf, seasonsLeft, copy, start, act, endSeason,
  lightMap, branchTargets, rootTargets, rootCount, soilAt, lean, balanced, spots, reached, starsFor} from './model.mjs?v=puzzle';
import {LEVELS, playable, pickWild, read} from './levels.mjs?v=puzzle';
import {best, solve} from './gardener.mjs?v=puzzle';
import * as art from './art.mjs?v=puzzle';
import {enableAudio, sound, toggleSound, soundEnabled, birds} from './audio.mjs?v=puzzle';
import {immersiveActive} from '../immersive-view.mjs';

const el = id => document.getElementById(id);
const canvas = el('game'), ctx = canvas.getContext('2d'), stage = el('stage');
const SAVE = 'understory-puzzle', STARS = 'understory-puzzle-stars', BEST = 'understory-best';
const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const {px, py, rx, ry, W, H, GROUND, ease} = art;

let level, state, history = [], busy = false, pruning = false, hover = null, armed = null, hint = null, plan = new Map(), message = '', report = '';
let stars = store.get(STARS) || {}, recent = [];
const total = () => LEVELS.reduce((sum, l) => sum + (stars[l.id] || 0), 0);
// Stars from the older, competitive Understory do not carry over.
if (store.get(BEST) !== null) store.set(BEST, total());
// What is on screen, which lags behind the rules while a season plays out.
let shown, trees = [], soil, shafts = [], born = {}, rootBorn = {}, debris = [], bits = [], turnover = null, run = 0;
const clock = {now: 0, manual: false, clean: false}; // manual and clean are for recording

// ---- Showing a state --------------------------------------------------
function show(next, animate = true) {
  if (shown && animate) {
    for (let c = 0; c < CELLS; c++) {
      if (next.owner[c] >= 0 && shown.owner[c] < 0) born[c] = clock.now;
      else if (next.leaf[c] && !shown.leaf[c]) born[c] = clock.now;
      if (shown.leaf[c] && !next.leaf[c]) scatter(c, shown.owner[c], 7);
    }
    next.root.forEach((r, i) => { if (r !== -1 && shown.root[i] === -1) rootBorn[i] = clock.now; });
  } else { born = {}; rootBorn = {}; debris = []; bits = []; }
  shown = next;
  trees = [];
  for (let who = level.trees.length; who >= 0; who--) trees.push(art.treeShape(next, who));
  light();
}
let lightKey = '';
function light() {
  const season = seasonOf(shown), key = season + shown.leaf.join('');
  if (key === lightKey) return;
  lightKey = key;
  shafts[season] = art.lightShafts(shown, season);
}
const leafTint = [['#8fd14f', '#69ad42', '#f0902f'], ['#a9cc88', '#94c08a', '#ecd982'], ['#5f9f86', '#4f8d78', '#5c8f76'], ['#a9b96c', '#7a9d5c', '#bf9550'], ['#b9cc84', '#8eae70', '#cec472'], ['#9cc09a', '#6f9f82', '#cf9a60']];
const ownTint = [leafTint[0], ['#a8dc52', '#8ccc45', '#f6cf40'], ['#6cc24f', '#55b148', '#7cb84e'], ['#a6cc48', '#78b83e', '#e88a35'], ['#a8d550', '#84c044', '#e6d048'], ['#8ed35e', '#62b84e', '#f09a40']];
function scatter(c, who, count, tint = (who ? leafTint : ownTint)[art.kindOf(level, who)][seasonOf(shown)]) {
  for (let k = 0; k < count && bits.length < 420; k++) bits.push({kind: 'leaf', x: px(xOf(c)) + (Math.random() - .5) * 50, y: py(hOf(c)) + (Math.random() - .5) * 40,
    vx: (Math.random() - .5) * 40, vy: 10 + Math.random() * 30, spin: Math.random() * 6, life: 3.2, tint});
}
// Turn cells that are about to vanish into a falling piece of tree.
function topple(from, who, cells, mode) {
  const part = copy(from);
  for (let c = 0; c < CELLS; c++) if (!cells.includes(c)) { if (part.owner[c] === who) part.owner[c] = -1; }
  for (const c of cells) if (!cells.includes(part.parent[c])) part.parent[c] = -1;
  debris.push({tree: art.treeShape(part, who), mode, at: clock.now, x: px(xOf(cells[0])), side: xOf(cells[0]) < COLS / 2 ? -1 : 1});
}

// ---- Turns --------------------------------------------------------------
const forecast = () => endSeason(state, level).events;
function perform(action) {
  if (busy || state.status !== 'play') return false;
  const next = act(state, level, action);
  if (!next) { message = refusal(action); ui(); return false; }
  history.push(state);
  const had = reached(state, level).length;
  if (action.type === 'prune') topple(state, 0, lost(state, next), 'drop');
  state = next;
  hint = null; armed = null; message = report = '';
  show(next);
  sound(action.type);
  if (reached(next, level).length > had) sound('leaf');
  save(); ui();
  return true;
}
const lost = (a, b) => { const list = []; for (let c = 0; c < CELLS; c++) if (a.owner[c] >= 0 && b.owner[c] < 0) list.push(c); return list; };
const needs = () => `The next trunk takes ${TRUNK_COST[state.girth]} sugar and a base of ${TRUNK_ROOTS[state.girth]} roots. You have ${state.sugar} sugar and ${rootCount(state)} ${rootCount(state) === 1 ? 'root' : 'roots'}.`;
function refusal({type}) {
  if (type === 'trunk') return state.girth >= OLD_GROWTH ? 'The trunk is already old growth.' : needs();
  if (type === 'prune') return 'Your first shoot has to stay.';
  return state.sugar < 2 ? 'Not enough sugar. End the season to earn more, or undo.' : 'Nothing can grow there.';
}

const wait = ms => new Promise(done => { const at = clock.now + (reduced.matches ? ms * .15 : ms); waits.push({at, done}); });
let waits = [];
const hurry = () => { for (const w of waits) w.at = 0; if (turnover) turnover.length = 1; };

async function finishSeason() {
  if (busy || state.status !== 'play') return;
  const token = ++run, before = state, season = seasonOf(before), {state: after, events} = endSeason(before, level);
  busy = true; pruning = false; hover = armed = hint = null; message = report = '';
  history.push(before);
  state = after;
  save();
  ui();
  await wait(120); if (token !== run) return;
  harvest(before, events);
  sound('harvest', events.made);
  await wait(900); if (token !== run) return;
  if (after.status === 'won') { sound('win'); celebrate(); await wait(2100); if (token !== run) return; settle(events); return; }
  // The year turns; after autumn comes the storm, then an old beech may fall.
  const winter = season === 2, calm = copy(before);
  shafts[(season + 1) % 3] = art.lightShafts(after, (season + 1) % 3);
  turnover = {from: season, to: (season + 1) % 3, at: clock.now, length: (reduced.matches ? .2 : 1) * (winter ? 3300 : 850), winter};
  sound(winter ? 'storm' : 'season');
  if (winter) {
    el('season').textContent = 'Winter';
    await wait(1200); if (token !== run) return;
    if (events.snapped.length) {
      sound('snap');
      topple(calm, 0, events.snapped, 'drop');
      for (const c of events.snapped) { calm.owner[c] = -1; calm.leaf[c] = 0; }
      show(copy(calm));
    }
  }
  if (events.fell.length) {
    for (const who of events.fell) { const cells = lost(calm, after).filter(c => calm.owner[c] === who); topple(calm, who, cells, 'tip'); for (const c of cells) { if (calm.leaf[c]) scatter(c, who, 5); calm.owner[c] = -1; calm.leaf[c] = 0; } calm.standing[who] = false; }
    sound('fall');
    show(copy(calm));
  }
  await wait(winter ? 2050 : 830); if (token !== run) return;
  turnover = null;
  show(after, false);
  settle(events);
}
// Solved: the light spots burst and leaves of light drift over the crown.
function celebrate() {
  for (const c of spots(level)) for (let k = 0; k < 26; k++) { const a = k / 26 * 6.283; bits.push({kind: 'leaf', x: px(xOf(c)), y: py(hOf(c)), vx: Math.cos(a) * 90, vy: Math.sin(a) * 90 - 40, spin: a, life: 2.4, tint: k % 2 ? '#ffe88a' : '#c8f27a'}); }
}

function settle(events) {
  busy = false;
  const thirsty = events.sun > events.water, one = events.sun === 1 ? '1 leaf in the sun' : `${events.sun} leaves in the sun`, say = [`${one}, ${events.water} water: ${events.made} sugar made.`];
  if (thirsty) say.push('More water would have made more.');
  if (events.snapped.length) say.push(`The winter storm snapped ${events.snapped.length === 1 ? 'one branch' : events.snapped.length + ' branches'} from your heavy side.`);
  if (events.fell.length) say.push('The old beech came down.');
  report = say.join(' ');
  save();
  ui();
  if (state.status !== 'play') result();
}

function harvest(s, events) {
  const base = {x: px(level.x), y: GROUND - 6};
  let glow = events.made * 2;
  for (let c = 0; c < CELLS; c++) if (s.owner[c] === 0 && s.leaf[c] && shafts[seasonOf(s)].map[c]) for (let k = 0; k < 2; k++) {
    const used = glow-- > 0;
    bits.push({kind: 'mote', tint: used ? '#fff0a0' : '#a8b7ae', x: px(xOf(c)) + (Math.random() - .5) * 30, y: py(hOf(c)) + (Math.random() - .5) * 26, to: base, t: -k * .09 - Math.random() * .12, fade: used ? 1 : .45, life: 1.7});
  }
  s.root.forEach((r, i) => { if (s.rootOwner[i] === 0) for (let k = 0; k < (r === -2 ? TAPROOT : WATER[soilAt(level, i)]); k++) bits.push({kind: 'mote', tint: '#9be2ff', x: rx(i) + (Math.random() - .5) * 24, y: ry(i) + (Math.random() - .5) * 20, to: base, t: -k * .1, fade: 1, life: 1.7}); });
}

// ---- Choosing and leaving glades --------------------------------------
const levelFrom = playable;
function begin(next, saved = null) {
  run++;
  level = next; state = saved || start(level); history = [];
  busy = pruning = false; hover = armed = hint = turnover = null; waits = []; lightKey = ''; shafts = []; bits = []; debris = [];
  plan = new Map();
  if (level.solution) learn(start(level), read(level.solution));
  soil = art.soilLayer(level);
  message = ''; report = level.note;
  show(state, false);
  overlay(null);
  save(); ui();
}
function save() { store.set(SAVE, {id: level.id, seed: level.seed, state}); }
function overlay(which) {
  el('overlay').hidden = !which;
  el('overlay').classList.toggle('clear', which === 'result');
  el('home').hidden = which !== 'home';
  el('result').hidden = which !== 'result';
  if (which === 'home') home();
}
const starText = n => '★'.repeat(n) + '<s>' + '★'.repeat(3 - n) + '</s>';
function home() {
  const next = LEVELS.find(l => !stars[l.id]) || null;
  el('glades').innerHTML = LEVELS.map((l, k) => `<button type="button" data-id="${l.id}" class="${l === next ? 'next' : ''}"><small>Puzzle ${k + 1}</small><b>${l.name}</b><span class="stars" aria-label="${stars[l.id] || 0} of 3 stars">${starText(stars[l.id] || 0)}</span></button>`).join('');
  el('resume').hidden = !(state && state.status === 'play' && (state.moves || history.length));
  if (!el('resume').hidden) el('resume').textContent = 'Back to ' + level.name;
}
const count = n => n === 1 ? '1 move' : n + ' moves';
function result() {
  const won = state.status === 'won', at = LEVELS.findIndex(l => l.id === level.id);
  const got = won ? starsFor(level, state.moves) : 0;
  if (won && level.id !== 'wild' && got > (stars[level.id] || 0)) { stars = {...stars, [level.id]: got}; store.set(STARS, stars); store.set(BEST, total()); }
  el('result-title').textContent = won ? 'Old growth' : 'Out of seasons';
  el('result-stars').innerHTML = won ? starText(got) : '';
  el('result-stars').hidden = !won;
  el('result-text').textContent = won ? `${level.name}, solved in ${count(state.moves)}.` + (state.moves < level.par ? ` That beats the ${level.par} we knew of. Beautifully grown.` : got === 3 ? ' That is the fewest we know of.' : ` It can be done in ${level.par}.`)
    : 'Step back as far as you like and try another way, or ask for a hint.';
  const next = el('result-next');
  next.textContent = !won ? 'Step back a season' : level.id === 'wild' ? 'Another random puzzle' : LEVELS[at + 1] ? 'Next: ' + LEVELS[at + 1].name : 'Try a random puzzle';
  next.onclick = () => { if (!won) { overlay(null); undo(); } else if (level.id !== 'wild' && LEVELS[at + 1]) begin(levelFrom(LEVELS[at + 1].id)); else wild(); };
  el('result-again').textContent = won && got < 3 ? 'Try for three stars' : 'Start this one over';
  overlay('result');
  if (!won) sound('lose');
  next.focus({preventScroll: true});
}
function wild() { const seed = pickWild(recent); recent = [seed, ...recent].slice(0, 12); begin(levelFrom('wild', seed)); }
function undo() {
  if (busy || !history.length) return;
  state = history.pop();
  hint = armed = null; message = report = '';
  show(state, false);
  sound('undo');
  save(); ui();
}
function restart() { if (busy || (!state.moves && !history.length)) return; history.push(state); state = start(level); hint = armed = null; message = ''; report = level.note + ' (Undo brings your tree back.)'; show(state, false); sound('undo'); save(); ui(); }
// Remember the next move from every state along a solution.
const keyFor = s => s.turn + '|' + s.sugar + '|' + s.girth + '|' + s.owner.map((o, c) => o === 0 ? c : '').join('') + '|' + s.rootOwner.map((o, c) => o === 0 ? c : '').join('.');
function learn(from, actions) {
  let s = from;
  for (const a of actions) {
    if (!s || s.status !== 'play') return;
    plan.set(keyFor(s), a); s = a.type === 'end' ? endSeason(s, level).state : act(s, level, a);
  }
}
async function askHint() {
  if (busy || state.status !== 'play') return;
  const token = run, asked = state;
  if (!plan.has(keyFor(state))) {
    message = 'Thinking…'; ui();
    await new Promise(done => setTimeout(done, 40));
    if (token !== run || state !== asked || busy) return;
    const found = solve(level, state, {width: 30}) || best(level, state, {width: 60});
    if (found) learn(state, found.actions);
  }
  hint = plan.get(keyFor(state)) || null;
  message = hint ? `Hint: ${{branch: 'grow a branch at the ringed spot', root: 'send a root to the ringed spot', prune: 'cut at the ringed spot', trunk: 'thicken the trunk', end: 'end the season'}[hint.type]}.` : 'I cannot find a way to finish from here. Undo a few moves and ask again.';
  ui();
}

// ---- Panels -------------------------------------------------------------
function advice(f) {
  if (message) return message;
  const lit = reached(state, level).length, all = level.lights.length, old = state.girth >= OLD_GROWTH;
  if (pruning) return 'Pruning: click a branch to remove it and everything it carries. Click Prune again to stop.';
  if (lit === all && old && balanced(state, level)) return 'Solved! End the season to finish.';
  if (lit === all && old) return 'Everything is in place, but your crown leans too far for this trunk. Balance it.';
  if (seasonOf(state) === 2 && !balanced(state, level)) return 'Winter follows autumn. Your crown leans too far: balance it or a storm will.';
  if (seasonsLeft(state, level) === 1) return 'This is the last season.';
  const held = spots(level).some(c => state.owner[c] === 0);
  if (held && lit < all && spots(level).some(c => state.owner[c] === 0 && !shafts[seasonOf(state)].map[c])) return 'You are at the glowing spot, but it is in shade this season. Point at it to see when the sun comes.';
  if (f.sun > f.water) return `Thirsty: ${f.sun} leaves in the sun but only ${f.water} water. A root would earn more each season.`;
  if (lit === all) return needs();
  return '';
}
function ui() {
  const over = state.status !== 'play', f = over ? {sun: 0, water: 0, made: 0} : forecast(), at = busy ? shown : state, first = level.first ?? 0;
  el('season').textContent = SEASONS[seasonOf(at)];
  const left = Math.max(0, seasonsLeft(at, level));
  el('year').textContent = left === 1 ? 'Last season' : `${left} seasons left`;
  el('calendar').innerHTML = Array.from({length: level.seasons}, (_, k) => first + k).map(t => `<i class="${t < at.turn ? 'past' : t === at.turn ? 'now' : ''}" title="${SEASONS[t % 3]}">${SEASONS[t % 3].slice(0, 2)}</i>`).join('');
  const goal = (id, text, met) => { const g = el(id); g.querySelector('b').textContent = text; g.classList.toggle('met', met); };
  if (!busy) {
    const lit = reached(state, level).length;
    goal('goal-light', `${lit} / ${level.lights.length}`, lit === level.lights.length);
    goal('goal-trunk', `${state.girth} / ${OLD_GROWTH}`, state.girth >= OLD_GROWTH);
    goal('goal-moves', `${state.moves}`, false);
    el('par').textContent = `★★★ in ${level.par}`;
    el('par').classList.toggle('over', state.moves > level.par);
    el('sugar').textContent = state.sugar;
  }
  if (!busy && !over) {
    el('f-sun').textContent = `${f.sun} in the sun`; el('f-water').textContent = `${f.water} water`;
    el('f-sun').classList.toggle('low', f.sun < f.water); el('f-water').classList.toggle('low', f.water < f.sun);
    el('net').textContent = `This season +${f.made} sugar`;
  }
  const pull = lean(state, level), limit = MAX_LEAN[state.girth], bad = Math.abs(pull) > limit;
  el('balance').classList.toggle('bad', bad);
  el('balance').firstElementChild.textContent = bad ? 'Leaning too far' : 'Balance';
  el('balance').title = `Crown leans ${Math.abs(pull)} to the ${pull < 0 ? 'left' : 'right'}; this trunk holds ${limit}.`;
  el('balance').querySelector('i').style.left = 50 + Math.max(-50, Math.min(50, pull / limit * 36)) + '%';
  el('trunk').textContent = state.girth >= OLD_GROWTH ? 'Old growth' : rootCount(state) < TRUNK_ROOTS[state.girth] ? `Trunk: ${rootCount(state)}/${TRUNK_ROOTS[state.girth]} roots` : `Thicken trunk · ${TRUNK_COST[state.girth]}`;
  el('trunk').disabled = busy || over || state.girth >= OLD_GROWTH || state.sugar < TRUNK_COST[state.girth] || rootCount(state) < TRUNK_ROOTS[state.girth];
  el('trunk').title = state.girth >= OLD_GROWTH ? '' : `Next, ${STAGES[state.girth].toLowerCase()}: reach height ${MAX_HEIGHT[state.girth + 1]} and hold a wider crown. Costs ${TRUNK_COST[state.girth]} sugar and needs ${TRUNK_ROOTS[state.girth]} roots.`;
  el('prune').disabled = el('hint').disabled = el('end').disabled = busy || over;
  el('prune').setAttribute('aria-pressed', String(pruning));
  canvas.classList.toggle('pruning', pruning);
  el('undo').disabled = el('restart').disabled = busy || !history.length;
  el('trunk').classList.toggle('wanted', hint?.type === 'trunk'); el('end').classList.toggle('wanted', hint?.type === 'end');
  // The puzzle's note leads until there is something more useful to say.
  const words = busy ? '' : advice(f);
  const spoken = (busy ? '' : report + ' ' + words).trim();
  if (el('status').textContent !== spoken) el('status').textContent = spoken;
  el('advice').textContent = words || (busy ? '' : report);
  el('report').textContent = busy || !words ? '' : report;
  tip();
}

// ---- Pointing -------------------------------------------------------------
let view = {x0: 0, x1: W, y0: 0, y1: H, k: 1, ox: 0, oy: 0};
// A place is {type, at}: something the player can do there, or just 'look'.
function places() {
  if (pruning) { const list = []; for (let c = COLS; c < CELLS; c++) if (state.owner[c] === 0 && !(hOf(c) === 1 && xOf(c) === level.x)) list.push({type: 'prune', at: c}); return list; }
  const list = [...branchTargets(state).keys()].map(at => ({type: 'branch', at}));
  for (const at of rootTargets(state, level).keys()) list.push({type: 'root', at});
  return list;
}
const spot = p => p.type === 'root' || p.type === 'soil' ? [rx(p.at), ry(p.at)] : [px(xOf(p.at)), py(hOf(p.at))];
function placeAt(event) {
  const r = canvas.getBoundingClientRect();
  const x = ((event.clientX - r.left) / r.width * canvas.width - view.ox) / view.k, y = ((event.clientY - r.top) / r.height * canvas.height - view.oy) / view.k;
  let best = null, near = event.pointerType === 'touch' ? 52 : 36;
  for (const p of places()) { const [a, b] = spot(p), d = Math.hypot(a - x, b - y); if (d < near) { near = d; best = p; } }
  if (best) return best;
  const gx = Math.round((x - 60) / 60);
  if (gx < 0 || gx >= COLS) return null;
  if (y > GROUND + 4) { const d = Math.floor((y - GROUND) / 60); return d < DEPTH ? {type: 'soil', at: d * COLS + gx} : null; }
  const h = Math.round((GROUND - y) / 60);
  return h >= 1 && h <= TOP ? {type: 'look', at: cell(gx, h)} : null;
}
const same = (a, b) => a && b && a.type === b.type && a.at === b.at;
function tip() {
  const box = el('tip'), p = hover;
  if (!p || busy || state.status !== 'play' || !el('overlay').hidden) { box.hidden = true; return; }
  let title = '', extra = '', rows = '';
  const afterwards = p.type === 'look' || p.type === 'soil' ? null : act(state, level, p);
  if (p.type === 'root' || p.type === 'soil') {
    const kind = soilAt(level, p.at), mine = state.rootOwner[p.at] === 0;
    title = mine ? 'Your root' : p.type === 'root' ? 'Grow a root · 2 sugar' : kind === '#' ? 'Rock: no way through' : kind === 'w' ? 'Water pocket' : 'Earth';
    if (kind !== '#') rows = `<span>${state.root[p.at] === -2 ? TAPROOT : WATER[kind]} water a season${level.dry && kind !== 'w' ? ', none in summer' : ''}</span>`;
  } else {
    const who = shown.owner[p.at], tree = level.trees[who - 1], maps = [0, 1, 2].map(k => lightMap(state, k)[p.at]), goal = spots(level).includes(p.at);
    title = (goal ? 'Glowing spot · ' : '') + (p.type === 'branch' ? 'Grow a branch · 2 sugar' : p.type === 'prune' ? 'Prune from here up' : who === 0 ? 'Your leaves' : tree ? SPECIES[tree.sp] : hOf(p.at) > MAX_HEIGHT[state.girth] ? 'Too high for this trunk' : 'Out of reach');
    if (tree?.falls !== undefined) extra = `<em>Falls after ${tree.falls < 3 ? 'the first' : 'the second'} autumn</em>`;
    rows = maps.map((lit, k) => `<span class="${k === seasonOf(state) ? 'now' : ''}">${SEASONS[k]}</span><span class="${lit ? 'dots' : 'shade'}">${lit ? '● sun' : '○ shade'}</span>`).join('');
  }
  if (afterwards) { const a = forecast().made, b = endSeason(afterwards, level).events.made; if (a !== b) extra += `${extra ? '<br>' : ''}<em class="${b < a ? 'bad' : ''}">This season +${a} → +${b} sugar</em>`; }
  else if (['branch', 'root'].includes(p.type)) extra += `${extra ? '<br>' : ''}<em class="bad">Not enough sugar</em>`;
  box.innerHTML = `<b>${title}</b><div class="rows">${rows}</div>${extra}`;
  box.hidden = false;
  const [x, y] = spot(p), r = canvas.getBoundingClientRect(), s = stage.getBoundingClientRect(), scale = r.width / canvas.width;
  const bx = r.left - s.left + (x * view.k + view.ox) * scale, by = r.top - s.top + (y * view.k + view.oy) * scale, half = box.offsetWidth / 2 + 6, gap = 38 * view.k * scale;
  const above = by - gap - box.offsetHeight > 4;
  box.style.left = Math.max(half, Math.min(s.width - half, bx)) + 'px';
  box.style.top = (above ? by - gap : Math.min(by + gap + box.offsetHeight, s.height - 4)) + 'px';
}
canvas.addEventListener('pointermove', e => { if (e.pointerType === 'touch') return; const p = placeAt(e); if (!same(p, hover)) { hover = p; tip(); } });
canvas.addEventListener('pointerleave', e => { if (e.pointerType !== 'touch') { hover = null; tip(); } });
canvas.addEventListener('pointerup', e => {
  if (e.button) return;
  if (busy) { hurry(); return; }
  const p = placeAt(e);
  if (!p) { hover = armed = null; tip(); return; }
  hover = p;
  if (p.type === 'look' || p.type === 'soil') { armed = null; tip(); return; }
  // On touch the first tap shows what a spot offers and the second grows it.
  if (e.pointerType === 'touch' && !same(p, armed) && act(state, level, p)) { armed = p; message = 'Tap again to ' + ({branch: 'grow here', root: 'grow this root', prune: 'cut here'})[p.type] + '.'; ui(); return; }
  if (perform(p) && e.pointerType === 'touch') { hover = null; tip(); }
});
function moveCursor(dx, dy) {
  const list = places();
  if (!list.length) return;
  if (!list.some(p => same(p, hover))) { hover = list.reduce((a, b) => Math.hypot(spot(a)[0] - px(level.x), spot(a)[1] - 500) <= Math.hypot(spot(b)[0] - px(level.x), spot(b)[1] - 500) ? a : b); tip(); return; }
  const [x, y] = spot(hover);
  let best = null, near = Infinity;
  for (const p of list) { const [a, b] = spot(p), along = (a - x) * dx + (b - y) * dy, off = Math.abs((a - x) * dy) + Math.abs((b - y) * dx); if (along > 5 && along + off * 2 < near) { near = along + off * 2; best = p; } }
  if (best) { hover = best; tip(); }
}

const togglePrune = () => { if (busy || state.status !== 'play') return; pruning = !pruning; hover = armed = null; message = ''; ui(); };
el('end').onclick = finishSeason;
el('trunk').onclick = () => perform({type: 'trunk'});
el('prune').onclick = togglePrune;
el('undo').onclick = undo;
el('hint').onclick = askHint;
el('menu').onclick = () => { if (busy) hurry(); if (el('overlay').hidden) overlay('home'); else if (el('result').hidden) overlay(null); else overlay('home'); tip(); };
el('glades').onclick = e => { const id = e.target.closest('button')?.dataset.id; if (id) begin(levelFrom(id)); };
el('resume').onclick = () => { overlay(null); canvas.focus({preventScroll: true}); };
el('wild').onclick = wild;
el('result-again').onclick = () => begin(level);
el('restart').onclick = restart;
el('result-menu').onclick = () => overlay('home');
const showSound = () => { el('sound').textContent = soundEnabled() ? 'Sound on' : 'Sound off'; el('sound').setAttribute('aria-pressed', String(soundEnabled())); };
el('sound').onclick = () => { toggleSound(); showSound(); };
showSound();
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, enableAudio, true);
document.addEventListener('keydown', e => {
  if (e.altKey || e.ctrlKey || e.metaKey || e.repeat && e.key === 'e') return;
  const key = e.key.toLowerCase();
  if (key === 'm') { el('sound').click(); return; }
  if (key === 'f') { el('fullscreen').click(); return; }
  if (!el('overlay').hidden) return;
  const arrow = {arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1]}[key];
  if (arrow) { e.preventDefault(); if (!busy) moveCursor(...arrow); return; }
  if ((key === 'enter' || key === ' ') && !e.target.closest('button, a, summary')) { e.preventDefault(); if (busy) hurry(); else if (hover && hover.type !== 'look' && hover.type !== 'soil') perform(hover); return; }
  const run = {e: finishSeason, t: () => perform({type: 'trunk'}), p: togglePrune, u: undo, h: askHint, r: restart}[key];
  if (run) { e.preventDefault(); run(); }
});

// ---- Drawing -----------------------------------------------------------------
function fitCanvas() {
  const r = canvas.getBoundingClientRect(), dpr = Math.min(2, window.devicePixelRatio || 1), full = immersiveActive(stage);
  const w = full ? Math.round(r.width * dpr) : Math.round(Math.min(2400, Math.max(600, r.width * dpr))), h = full ? Math.round(r.height * dpr) : Math.round(w * H / W);
  if (r.width && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  let k = canvas.width / W, ox = 0, oy = 0;
  if (full) {
    const bar = q => stage.querySelector(q).offsetHeight * dpr, top = bar('.toolbar') + 6, bottom = bar('.instruments');
    k = Math.min(canvas.width / W, (canvas.height - top - bottom) / (H - 20));
    ox = (canvas.width - W * k) / 2;
    oy = top + (canvas.height - top - bottom - (H - 20) * k) / 2;
  }
  view = {k, ox, oy, x0: -ox / k, x1: (canvas.width - ox) / k, y0: -oy / k, y1: (canvas.height - oy) / k};
}

function draw() {
  fitCanvas();
  const now = clock.now, time = now / 1000, still = reduced.matches ? 0 : 1;
  ctx.setTransform(view.k, 0, 0, view.k, view.ox, view.oy);
  // Start clean, so one bad frame can never leave later ones faded out.
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.setLineDash([]);
  const from = turnover ? turnover.from : seasonOf(shown), to = turnover ? turnover.to : from;
  const t = turnover ? Math.min(1, (now - turnover.at) / turnover.length) : 0, p = ease(t);
  // Winter comes and goes inside the turn from autumn to spring.
  const winter = turnover?.winter ? ease(Math.min(1, t * 3.4)) * ease(Math.min(1, (1 - t) * 3.4)) : 0;
  const leafy = turnover?.winter ? Math.max(1 - ease(t * 3.2), ease((t - .7) / .3)) : 1;
  const wind = still * (1 + winter * 7 + Math.sin(time * .37) * .4);
  const mixIn = turnover?.winter ? (t > .5 ? 1 : 0) : p;
  art.drawSky(ctx, view, from, 1);
  if (mixIn) art.drawSky(ctx, view, to, mixIn);
  if (winter) art.drawSky(ctx, view, art.NIGHT, winter);
  const place = [-1, 0, 1];
  art.drawSun(ctx, turnover?.winter ? (t < .5 ? 1 + t : -1 - (1 - t)) : place[from] + (place[to] - place[from]) * p, mixIn > .5 ? to : from, 1 - winter);
  if (turnover?.winter) art.drawForest(ctx, mixIn ? to : from, 1 - winter);
  else { art.drawForest(ctx, from, 1); if (mixIn) art.drawForest(ctx, to, mixIn); }
  if (winter) art.drawForest(ctx, art.NIGHT, winter);
  art.drawSun(ctx, turnover?.winter ? (t < .5 ? 1 + t : -1 - (1 - t)) : place[from] + (place[to] - place[from]) * p, mixIn > .5 ? to : from, (1 - winter) * .4);
  if (shafts[from]) art.drawShafts(ctx, shafts[from], (1 - mixIn) * (1 - winter));
  if (mixIn && shafts[to]) art.drawShafts(ctx, shafts[to], mixIn * (1 - winter));
  art.drawSoil(ctx, soil);
  const grow = (map, c) => map[c] === undefined ? 1 : ease((now - map[c]) / (reduced.matches ? 1 : 480));
  art.drawRoots(ctx, shown, level, i => grow(rootBorn, i));
  const map = (mixIn > .5 ? shafts[to] : shafts[from])?.map;
  const options = {time, wind, light: map, leafScale: leafy, grow: c => grow(born, c), season: c => (turnover?.winter ? t > .5 : p > (c * 7 % 10) / 10 && p > 0) ? to : from};
  if (turnover?.winter && t > .5) options.light = shafts[to]?.map ?? map;
  for (const tree of trees) art.drawTree(ctx, tree, level, options);
  drawDebris(now, options);
  art.drawGrass(ctx, view, winter > .6 ? art.NIGHT : mixIn > .5 ? to : from, wind * .6 * Math.sin(time * .8), winter);
  if (!clock.clean) drawGoals(time, winter);
  if (!busy && !clock.clean && state.status === 'play' && el('overlay').hidden) drawMarks(time);
  drawBits();
  if (winter > .05 && still) drawSnow(time, winter);
}
// The glowing spots, with a ring that closes when a leaf is there in the sun,
// and a sign on any tree that is due to fall.
function drawGoals(time, winter) {
  const done = reached(shown, level), map = shafts[seasonOf(shown)]?.map;
  ctx.save();
  for (const c of spots(level)) {
    const x = px(xOf(c)), y = py(hOf(c)), here = done.includes(c), beat = reduced.matches ? 0 : Math.sin(time * 2.2 + c), r = 27 + beat * 1.5;
    ctx.globalAlpha = 1 - winter * .6;
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 58);
    glow.addColorStop(0, here ? '#fff6b8cc' : '#ffe98acc'); glow.addColorStop(.5, '#ffd95a55'); glow.addColorStop(1, '#ffd95a00');
    if (shown.owner[c] !== 0) { ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(x, y, 58, 0, 7); ctx.fill(); }
    ctx.lineWidth = 7; ctx.strokeStyle = '#3a2c0870'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
    ctx.lineWidth = 4; ctx.strokeStyle = here ? '#d8ff7a' : map?.[c] ? '#ffe27a' : '#e9cf86';
    if (!here) { ctx.setLineDash([11, 8]); ctx.lineDashOffset = -time * 14; }
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke(); ctx.setLineDash([]);
    if (here) { ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#2c4a12'; ctx.beginPath(); ctx.moveTo(x + 15, y - 24); ctx.lineTo(x + 21, y - 17); ctx.lineTo(x + 32, y - 31); ctx.stroke(); ctx.lineWidth = 3; ctx.strokeStyle = '#e6ff9e'; ctx.stroke(); }
    else { // three marks for the three seasons: lit or shaded
      for (let k = 0; k < 3; k++) { ctx.beginPath(); ctx.arc(x - 13 + k * 13, y + r + 12, k === seasonOf(shown) ? 5.2 : 4, 0, 7); ctx.fillStyle = seasonLight(k)[c] ? '#ffe066' : '#33463d'; ctx.fill(); ctx.lineWidth = 1.6; ctx.strokeStyle = k === seasonOf(shown) ? '#fff' : '#17241c'; ctx.stroke(); }
    }
  }
  level.trees.forEach((t, i) => {
    if (t.falls === undefined || !shown.standing[i + 1]) return;
    const x = px(t.x), y = py(3) + 14, soon = t.falls === shown.turn, text = soon ? 'Falls this winter' : 'Falls after autumn';
    ctx.globalAlpha = 1 - winter; ctx.font = '600 15px "DM Sans", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const w = ctx.measureText(text).width + 20;
    ctx.fillStyle = '#5a3b20ee'; ctx.strokeStyle = '#d9b27a'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.rect(x - w / 2, y - 13, w, 26); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#ffe9c4'; ctx.fillText(text, x, y + 1);
  });
  ctx.restore();
}
let lightCache = {state: null, maps: []};
const seasonLight = k => { if (lightCache.state !== shown) lightCache = {state: shown, maps: []}; return lightCache.maps[k] ??= lightMap(shown, k); };
function dot(x, y, r, fill, line, alpha) {
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#10201890'; ctx.beginPath(); ctx.arc(x, y, r + 3, 0, 7); ctx.fill();
  ctx.fillStyle = fill; ctx.strokeStyle = line; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill(); ctx.stroke();
}
function drawMarks(time) {
  const map = shafts[seasonOf(state)].map;
  ctx.save();
  for (const p of places()) {
    const [x, y] = spot(p), hot = same(p, hover), beat = hot ? 1.35 : 1 + Math.sin(time * 2.6 + p.at) * .06;
    if (p.type === 'branch') { const n = map[p.at]; dot(x, y, (n ? 9 : 5) * beat, n ? '#ffdf6e' : '#6f7f6c', '#fff8d8', state.sugar < COST.branch ? .4 : 1); }
    else if (p.type === 'root') dot(x, y, (level.soil[p.at / COLS | 0][p.at % COLS] === 'w' ? 9.5 : 6) * beat, '#7fd4f7', '#e6f9ff', state.sugar < COST.root ? .4 : 1);
    else if (hot) {
      ctx.globalAlpha = 1; ctx.strokeStyle = '#ff9471'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 13, y - 13); ctx.lineTo(x + 13, y + 13); ctx.moveTo(x + 13, y - 13); ctx.lineTo(x - 13, y + 13); ctx.stroke();
    }
    if (hot && p.type === 'branch') { ctx.globalAlpha = .55; art.drawLeaf(ctx, 0, level, seasonOf(state), map[p.at], p.at % 3, x, y, .9); }
    if (hot) { ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 28, 0, 7); ctx.stroke(); }
  }
  if (hint && hint.at !== undefined) {
    const [x, y] = spot(hint);
    ctx.globalAlpha = 1; ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(x, y, 24 + Math.sin(time * 5) * 5, 0, 7); ctx.stroke();
  }
  ctx.restore();
}
function drawDebris(now, options) {
  debris = debris.filter(d => now - d.at < 1500);
  for (const d of debris) {
    const t = Math.max(0, (now - d.at) / 1000);
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, (d.mode === 'tip' ? 1.5 : 1.1) * 2.4 - t * 2.4));
    if (d.mode === 'tip') { ctx.translate(d.x, GROUND); ctx.rotate(d.side * Math.min(1.5, t * t * 1.25)); ctx.translate(-d.x, -GROUND); }
    else { ctx.translate(d.x, t * t * 420); ctx.rotate(d.side * t * .35); ctx.translate(-d.x, 0); }
    art.drawTree(ctx, d.tree, level, {...options, grow: () => 1});
    ctx.restore();
  }
}
function drawBits() {
  ctx.save();
  for (const b of bits) {
    if (b.kind === 'leaf') {
      ctx.globalAlpha = Math.min(1, b.life); ctx.fillStyle = b.tint;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.spin); ctx.beginPath(); ctx.ellipse(0, 0, 6, 3.2 * Math.abs(Math.cos(b.spin * 1.7)) + .8, 0, 0, 7); ctx.fill(); ctx.restore();
    } else if (b.t > 0) {
      const e = ease(b.t), x = b.x + (b.to.x - b.x) * e + Math.sin(b.t * 7 + b.x) * 12 * (1 - e), y = b.y + (b.to.y - b.y) * e, r = 4.5 * (1 - e * .4);
      ctx.globalAlpha = b.fade * Math.min(1, b.t * 5, (1 - b.t) * 6 + .05) * .35; ctx.fillStyle = b.tint;
      ctx.beginPath(); ctx.arc(x, y, r * 2.4, 0, 7); ctx.fill();
      ctx.globalAlpha = b.fade * Math.min(1, b.t * 5, (1 - b.t) * 6 + .05);
      ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    }
  }
  ctx.restore();
}
function drawSnow(time, amount) {
  ctx.save(); ctx.fillStyle = '#fff'; ctx.globalAlpha = amount * .9;
  const w = view.x1 - view.x0;
  ctx.beginPath();
  for (let k = 0; k < 230; k++) {
    const s = 1.4 + k % 5 * .6, x = view.x0 + (((k * 137.5 + time * (120 + k % 7 * 30)) % w) + w) % w, y = view.y0 + (k * 71.3 + time * (110 + k % 9 * 22)) % (GROUND - view.y0);
    ctx.moveTo(x + s, y); ctx.arc(x, y, s, 0, 7);
  }
  ctx.fill(); ctx.restore();
}
function tick(dt) {
  clock.now += dt * 1000;
  for (const b of bits) {
    b.life -= dt;
    if (b.kind === 'mote') b.t += dt / .95;
    else { b.vy = Math.min(70, b.vy + 40 * dt); b.x += (b.vx + Math.sin(b.life * 4 + b.spin) * 26) * dt; b.y += b.vy * dt; b.spin += dt * 3; if (b.y > GROUND + 2) { b.y = GROUND + 2; b.vy = 0; b.vx = 0; } }
  }
  bits = bits.filter(b => b.life > 0 && (b.kind === 'leaf' || b.t < 1));
  const due = waits.filter(w => w.at <= clock.now);
  if (due.length) { waits = waits.filter(w => w.at > clock.now); for (const w of due) w.done(); }
}
let last = 0;
function frame(at) {
  requestAnimationFrame(frame);
  if (clock.manual) return;
  tick(Math.min(.05, (at - last) / 1000 || 0));
  last = at;
  birds(at, !!turnover?.winter || document.hidden);
  draw();
}

const saved = store.get(SAVE), known = saved && levelFrom(saved.id, saved.seed), fits = known && known.seed === saved.seed && saved.state?.owner?.length === CELLS && saved.state.status === 'play';
begin(fits ? known : levelFrom((LEVELS.find(l => !stars[l.id]) || LEVELS[0]).id), fits ? saved.state : null);
overlay('home');
window.addEventListener('resize', tip);
requestAnimationFrame(frame);
// For the preview recorder and browser checks.
window.__understory = {begin, perform, finishSeason, tick, draw, clock, levelFrom, read, get state() { return state; }, get level() { return level; }, get busy() { return busy; }, spot, get view() { return view; }};
