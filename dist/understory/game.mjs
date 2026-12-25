import {COLS, TOP, DEPTH, CELLS, SEASONS, STAGES, COST, TRUNK_COST, TRUNK_ROOTS, rootCount, growPlan, MAX_HEIGHT, MAX_LEAN, WATER, TAPROOT, OLD_GROWTH, outgrown, SPECIES, cell, xOf, hOf, seasonOf, yearOf, copy, start, act, endSeason,
  lightMap, branchTargets, rootTargets, soilAt, height, lean, starsFor} from './model.mjs?v=oldgrowth';
import {LEVELS, playable, pickForest} from './levels.mjs?v=oldgrowth';
import {solve, suggest} from './gardener.mjs?v=oldgrowth';
import * as art from './art.mjs?v=oldgrowth';
import {enableAudio, sound, toggleSound, soundEnabled, birds} from './audio.mjs?v=oldgrowth';
import {immersiveActive} from '../immersive-view.mjs';

const el = id => document.getElementById(id);
const canvas = el('game'), ctx = canvas.getContext('2d'), stage = el('stage');
const SAVE = 'understory-game', STARS = 'understory-stars', BEST = 'understory-best';
const store = {
  get(key) { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch {} },
};
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const {px, py, rx, ry, W, H, GROUND, ease} = art;

let level, state, history = [], busy = false, pruning = false, hover = null, armed = null, hint = null, plan = null, message = '', report = '';
let stars = store.get(STARS) || {};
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
  for (let who = level.rivals.length; who >= 0; who--) trees.push(art.treeShape(next, who));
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
  if (action.type === 'prune') topple(state, 0, lost(state, next), 'drop');
  state = next;
  hint = null; armed = null; message = report = '';
  show(next);
  sound(action.type);
  save(); ui();
  return true;
}
const lost = (a, b) => { const list = []; for (let c = 0; c < CELLS; c++) if (a.owner[c] >= 0 && b.owner[c] < 0) list.push(c); return list; };
function refusal({type}) {
  if (type === 'trunk') return state.girth >= OLD_GROWTH ? 'The trunk is as thick as it gets.' : needs();
  if (type === 'prune') return 'Your first shoot has to stay.';
  return state.sugar < 2 ? 'Not enough sugar. End the season and let the sun shine.' : 'Nothing can grow there.';
}

const needs = () => `A thicker trunk needs ${TRUNK_COST[state.girth]} sugar and ${TRUNK_ROOTS[state.girth]} roots to stand on. You have ${rootCount(state)} roots.`;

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
  // First the neighbors grow and the sun is caught...
  const middle = copy(before);
  for (const p of events.grown) growPlan(middle, p);
  middle.intents = [];
  show(middle);
  if (events.grown.length) sound('leaf');
  await wait(420); if (token !== run) return;
  harvest(middle, events);
  sound('harvest', events.made);
  await wait(1050); if (token !== run) return;
  // ...then leaves wither, trees fall and the year turns.
  const winter = season === 2 && after.status !== 'won';
  if (events.withered.length || events.starved.length) sound('wither');
  if (after.status === 'won') { show(after); sound('win'); busy = false; message = ''; ui(); el('advice').textContent = 'Your crown has reached the light.'; busy = true; await wait(1500); if (token !== run) return; settle(events); return; }
  const calm = copy(after);
  for (const c of [...events.snapped, ...lost(middle, after)]) if (!events.withered.includes(c)) { calm.owner[c] = middle.owner[c]; calm.parent[c] = middle.parent[c]; calm.leaf[c] = middle.leaf[c]; }
  calm.turn = before.turn;
  show(calm);
  if (events.fell.length) {
    await wait(250); if (token !== run) return;
    for (const who of events.fell) { topple(calm, who, lost(calm, after).filter(c => calm.owner[c] === who), 'tip'); for (const c of lost(calm, after)) if (calm.owner[c] === who) { scatter(c, who, 5); calm.owner[c] = -1; calm.leaf[c] = 0; } }
    sound('fall');
    show(copy(calm));
    await wait(1300); if (token !== run) return;
  }
  shafts[(season + 1) % 3] = art.lightShafts(after, (season + 1) % 3);
  turnover = {from: season, to: (season + 1) % 3, at: clock.now, length: (reduced.matches ? .2 : 1) * (winter ? 3300 : 1000), winter};
  sound(winter ? 'storm' : 'season');
  if (winter) el('season').textContent = 'Winter';
  if (winter) {
    await wait(1300); if (token !== run) return;
    const falls = [{who: 0, cells: events.snapped}, ...events.broken].filter(b => b.cells.length);
    if (falls.length) {
      sound('snap');
      for (const {who, cells} of falls) topple(calm, who, cells, 'drop');
      for (const {cells} of falls) for (const c of cells) { calm.owner[c] = -1; calm.leaf[c] = 0; }
      show(copy(calm));
    }
    await wait(1950); if (token !== run) return;
  } else { await wait(980); if (token !== run) return; }
  turnover = null;
  show(after, false);
  settle(events);
}

function settle(events) {
  busy = false;
  const say = [`You caught ${events.sun} sun and drank ${events.water} water: ${events.made} sugar made, ${events.upkeep} spent on wood.`];
  const mine = events.withered.filter(c => state.owner[c] === 0).length, many = (n, one, more) => n === 1 ? one : n + more;
  if (events.starved.length) say.push(`Hungry, you dropped ${many(events.starved.length, 'one tuft of leaves', ' tufts of leaves')}.`);
  if (mine) say.push(many(mine, 'One shaded tuft withered.', ' shaded tufts withered.'));
  if (events.fell.length) say.push('The old beech came down.');
  if (events.snapped.length) say.push(`The winter storm snapped ${many(events.snapped.length, 'one lopsided branch', ' pieces from your heavy side')}.`);
  report = say.join(' ');
  save();
  ui();
  if (state.status !== 'play') result();
}

function harvest(s, events) {
  const base = {x: px(level.x), y: GROUND - 6};
  let glow = events.made;
  for (let c = 0; c < CELLS; c++) if (s.owner[c] === 0 && s.leaf[c]) for (let k = 0; k < events.light[c]; k++) {
    const used = glow-- > 0;
    bits.push({kind: 'mote', tint: used ? '#fff0a0' : '#a8b7ae', x: px(xOf(c)) + (Math.random() - .5) * 30, y: py(hOf(c)) + (Math.random() - .5) * 26, to: base, t: -k * .09 - Math.random() * .12, fade: used ? 1 : .45, life: 1.7});
  }
  s.root.forEach((r, i) => { if (s.rootOwner[i] === 0) for (let k = 0; k < (r === -2 ? TAPROOT : WATER[soilAt(level, i)]); k++) bits.push({kind: 'mote', tint: '#9be2ff', x: rx(i) + (Math.random() - .5) * 24, y: ry(i) + (Math.random() - .5) * 20, to: base, t: -k * .1, fade: 1, life: 1.7}); });
}

// ---- Choosing and leaving glades --------------------------------------
const levelFrom = playable;
// A forest not just played, picked at random.
const fresh = id => playable(id, pickForest(id, level?.id === id ? level.seed : 0));
function begin(next, saved = null) {
  run++;
  level = next; state = saved || start(level); history = [];
  busy = pruning = false; hover = armed = hint = plan = turnover = null; waits = []; lightKey = ''; shafts = [];
  soil = art.soilLayer(level);
  message = ''; report = `You are a young ${level.sp ?? 'maple'}. ${level.note}`;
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
  el('glades').innerHTML = LEVELS.map((l, k) => `<button type="button" data-id="${l.id}" class="${l === next ? 'next' : ''}"><small>Glade ${k + 1}</small><b>${l.name}</b><span class="stars" aria-label="${stars[l.id] || 0} of 3 stars">${starText(stars[l.id] || 0)}</span></button>`).join('');
  el('resume').hidden = !(state && state.status === 'play' && (state.turn || history.length));
  if (!el('resume').hidden) el('resume').textContent = 'Keep growing in ' + level.name;
}
function result() {
  const won = state.status === 'won', at = LEVELS.findIndex(l => l.id === level.id), seasons = state.turn + (won ? 1 : 0);
  const got = won ? starsFor(level, seasons) : 0;
  if (won && level.id !== 'wild' && got > (stars[level.id] || 0)) {
    stars = {...stars, [level.id]: got};
    store.set(STARS, stars);
    store.set(BEST, LEVELS.reduce((sum, l) => sum + (stars[l.id] || 0), 0));
  }
  const count = n => n === 1 ? '1 season' : n + ' seasons';
  el('result-title').textContent = won ? 'An old-growth giant' : state.status === 'dead' ? 'The seedling fades' : 'The canopy closed';
  el('result-stars').innerHTML = won ? starText(got) : '';
  el('result-stars').hidden = !won;
  el('result-text').textContent = won ? `${level.name}, finished in ${count(seasons)}.` + (got < 3 ? ` ${count(level.pars[0])} or fewer earns three stars.` : ' That is as good as it gets.')
    : state.status === 'dead' ? 'No leaves and no sugar left to grow them. Go back a season and keep something in the sun.' : `Time ran out before you had an old-growth trunk, height ${level.goal.height} and ${level.goal.sun} sun in one season. Go back a season, or start again with a new plan.`;
  const next = el('result-next');
  next.textContent = !won ? 'Go back a season' : level.id === 'wild' ? 'Another wild glade' : LEVELS[at + 1] ? 'Next: ' + LEVELS[at + 1].name : 'Try a wild glade';
  next.onclick = () => { if (!won) { overlay(null); undoSeason(); } else if (level.id !== 'wild' && LEVELS[at + 1]) begin(fresh(LEVELS[at + 1].id)); else wild(); };
  overlay('result');
  if (!won) sound('lose');
  next.focus({preventScroll: true});
}
const wild = () => begin(fresh('wild'));
function undo() {
  if (busy || !history.length) return;
  state = history.pop();
  hint = armed = null; message = report = '';
  show(state, false);
  sound('undo');
  save(); ui();
}
function undoSeason() {
  // After a loss, step back to just before the last season ended.
  if (history.length) undo(); else begin(level);
}
function askHint() {
  if (busy || state.status !== 'play') return;
  const key = JSON.stringify(state);
  if (!plan?.has(key)) {
    const best = solve(level, state, 24);
    plan = new Map();
    let s = state;
    if (best) for (const a of best.actions) { plan.set(JSON.stringify(s), a); s = a.type === 'end' ? endSeason(s, level).state : act(s, level, a); }
    else plan.set(key, suggest(state, level) || {type: 'end'});
    plan.sure = !!best;
  }
  hint = plan.get(key);
  const what = {branch: 'grow a branch at the ringed spot', leaf: 'regrow the ringed leaves', root: 'send a root to the ringed spot', trunk: 'thicken the trunk', end: 'end the season'}[hint.type];
  message = `Hint: ${what}.` + (plan.sure ? '' : ' It may be too late to win from here; Undo goes back as far as you like.');
  ui();
}

// ---- Panels -------------------------------------------------------------
// Which kind of growth would help most right now: 'root', 'trunk' or neither.
function need(f) {
  if (state.status !== 'play') return '';
  if (f.sun > f.water) return 'root';
  if (outgrown(state, level)) return rootCount(state) < TRUNK_ROOTS[state.girth] ? 'root' : 'trunk';
  return '';
}
function advice(f) {
  if (message) return message;
  const cap = MAX_HEIGHT[state.girth], top = height(state);
  if (pruning) return 'Pruning: click a branch to remove it and everything it carries. Click Prune again to stop.';
  if (f.starved.length) return 'You are about to go hungry. Wood costs sugar: grow into better light or prune.';
  if (seasonOf(state) === 2 && Math.abs(lean(state, level)) > MAX_LEAN[state.girth]) return 'Winter follows autumn. Your crown leans too far: balance it or a storm will.';
  if (f.sun > f.water) return state.sugar < COST.root ? `Your leaves are thirsty: ${f.sun} sun but only ${f.water} water. End the season, then grow a root before any more branches.` : `Your leaves are thirsty: ${f.sun} sun but only ${f.water} water. Grow a root (blue dots) and you will earn more every season.`;
  if (state.sugar < COST.branch) return 'Out of sugar. End the season and let the sun shine.';
  if (top >= cap && level.goal.height > cap) return `A ${STAGES[state.girth - 1].toLowerCase()} stops at height ${cap}. Thicken the trunk to go higher: ${TRUNK_COST[state.girth]} sugar, on a base of ${TRUNK_ROOTS[state.girth]} roots (you have ${rootCount(state)}).`;
  if (outgrown(state, level)) return `Tall enough. Now grow old: the next trunk takes ${TRUNK_COST[state.girth]} sugar and ${TRUNK_ROOTS[state.girth]} roots (you have ${rootCount(state)}). Only an old-growth trunk wins.`;
  if (state.girth < OLD_GROWTH && f.water > f.sun && rootCount(state) >= TRUNK_ROOTS[state.girth] && state.sugar >= TRUNK_COST[state.girth]) return 'Your roots can carry a thicker trunk now.';
  if (f.water > f.sun + 3) return 'You have water to spare. More leaves in the light will turn it into sugar.';
  return 'Choose a dot to grow. Point at any spot to see its light through the year.';
}
function ui() {
  const f = state.status === 'play' ? forecast() : {sun: 0, water: 0, made: 0, upkeep: 0, starved: []}, at = busy ? shown : state, season = seasonOf(at), over = state.status !== 'play', top = height(state);
  el('season').textContent = SEASONS[season];
  el('year').textContent = `Year ${Math.min(yearOf(at), level.years)} of ${level.years}`;
  let days = '';
  for (let y = 0; y < level.years; y++) days += '<span>' + [0, 1, 2].map(k => { const t = y * 3 + k; return `<i class="${t < at.turn ? 'past' : t === at.turn ? 'now' : ''}"></i>`; }).join('') + '</span>';
  el('calendar').innerHTML = days;
  const goal = (id, value, want) => { const g = el(id); g.querySelector('b').textContent = `${value} / ${want}`; g.querySelector('.bar i').style.width = Math.min(100, value / want * 100) + '%'; g.classList.toggle('met', value >= want); };
  if (!busy) { goal('goal-height', top, level.goal.height); goal('goal-trunk', state.girth, OLD_GROWTH); if (!over) goal('goal-sun', f.sun, level.goal.sun); }
  if (!busy) {
    el('sugar').textContent = state.sugar;
  }
  if (!busy && !over) {
    el('f-sun').textContent = `${f.sun} sun`; el('f-water').textContent = `${f.water} water`;
    el('f-sun').classList.toggle('low', f.sun < f.water); el('f-water').classList.toggle('low', f.water < f.sun);
    const net = f.made - f.upkeep;
    el('net').textContent = `This season ${net < 0 ? '−' : '+'}${Math.abs(net)}`;
    el('detail').textContent = `(${f.made} made, ${f.upkeep} upkeep)`;
    el('net').classList.toggle('bad', net < 0);
  }
  const pull = lean(state, level), limit = MAX_LEAN[state.girth], bad = Math.abs(pull) > limit;
  el('balance').classList.toggle('bad', bad);
  el('balance').firstElementChild.textContent = bad ? 'Leaning too far' : 'Balance';
  el('balance').title = `Crown leans ${Math.abs(pull)} to the ${pull < 0 ? 'left' : 'right'}; this trunk holds ${limit}.`;
  el('balance').querySelector('i').style.left = 50 + Math.max(-50, Math.min(50, pull / limit * 36)) + '%';
  el('trunk').textContent = state.girth >= OLD_GROWTH ? 'Old growth' : rootCount(state) < TRUNK_ROOTS[state.girth] ? `Trunk: ${rootCount(state)}/${TRUNK_ROOTS[state.girth]} roots` : `Thicken trunk (${TRUNK_COST[state.girth]})`;
  el('trunk').disabled = busy || over || state.girth >= OLD_GROWTH || state.sugar < TRUNK_COST[state.girth] || rootCount(state) < TRUNK_ROOTS[state.girth];
  el('trunk').title = state.girth >= OLD_GROWTH ? '' : `Next, ${STAGES[state.girth].toLowerCase()}: grow to height ${MAX_HEIGHT[state.girth + 1]} and hold a wider crown. Costs ${TRUNK_COST[state.girth]} sugar and needs ${TRUNK_ROOTS[state.girth]} roots.`;
  el('prune').disabled = el('hint').disabled = el('end').disabled = busy || over;
  el('prune').setAttribute('aria-pressed', String(pruning));
  canvas.classList.toggle('pruning', pruning);
  el('undo').disabled = busy || !history.length;
  wanted = busy ? '' : need(f);
  el('trunk').classList.toggle('wanted', wanted === 'trunk' && !el('trunk').disabled);
  const words = busy ? '' : advice(f);
  const spoken = (busy ? '' : report + ' ' + words).trim();
  if (el('status').textContent !== spoken) el('status').textContent = spoken;
  el('advice').textContent = words;
  el('report').textContent = busy ? '' : report;
  tip();
}

// ---- Pointing -------------------------------------------------------------
let wanted = '';
let view = {x0: 0, x1: W, y0: 0, y1: H, k: 1, ox: 0, oy: 0};
// A place is {type, at}: something the player can do there, or just 'look'.
function places() {
  if (pruning) { const list = []; for (let c = COLS; c < CELLS; c++) if (state.owner[c] === 0 && !(hOf(c) === 1 && xOf(c) === level.x)) list.push({type: 'prune', at: c}); return list; }
  const list = [...branchTargets(state).keys()].map(at => ({type: 'branch', at}));
  for (let c = COLS; c < CELLS; c++) if (state.owner[c] === 0 && !state.leaf[c]) list.push({type: 'leaf', at: c});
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
  const now = forecast(), afterwards = p.type === 'look' || p.type === 'soil' ? null : act(state, level, p);
  if (p.type === 'root' || p.type === 'soil') {
    const kind = soilAt(level, p.at), holder = state.rootOwner[p.at], mine = holder === 0;
    title = mine ? 'Your root' : holder > 0 ? SPECIES[level.rivals[holder - 1].sp].name + ' root' : p.type === 'root' ? 'Grow a root · 2 sugar' : kind === '#' ? 'No way through' : kind === 'w' ? 'Water pocket' : 'Earth';
    const coming = state.intents.find(i => i.type === 'root' && i.to === p.at);
    if (coming) extra = `<em>${SPECIES[level.rivals[coming.who - 1].sp].name} sends a root here next</em>`;
    if (kind !== '#') rows = `<span>${state.root[p.at] === -2 ? TAPROOT : WATER[kind]} water a season</span>`;
  } else {
    const who = shown.owner[p.at], maps = [0, 1, 2].map(k => lightMap(state, k)[p.at]);
    const coming = state.intents.find(i => i.type === 'branch' && i.to === p.at);
    title = p.type === 'branch' ? 'Grow a branch · 2 sugar' : p.type === 'leaf' ? 'Regrow leaves · 1 sugar' : p.type === 'prune' ? 'Prune from here up' : who === 0 ? 'Your leaves' : who > 0 ? SPECIES[level.rivals[who - 1].sp].name : hOf(p.at) > MAX_HEIGHT[state.girth] ? 'Too high for this trunk' : 'Out of reach';
    if (who === 0 && state.leaf[p.at] && !maps[seasonOf(state)] && p.type !== 'prune') extra = state.dark[p.at] ? '<em class="bad">In the dark: withers this season</em>' : '<em class="bad">In the dark this season</em>';
    if (who > 0 && level.rivals[who - 1].falls !== undefined) extra = `<em>Falls after autumn of year ${(level.rivals[who - 1].falls + 1) / 3}</em>`;
    if (who > 0 && !SPECIES[level.rivals[who - 1].sp].still) {
      const t = state.their[who];
      extra = `<span>${STAGES[t.girth - 1]}, height ${height(state, who)}<br>${t.sugar} sugar, ${rootCount(state, who)} roots</span>` + (state.intents.some(i => i.who === who && i.type === 'trunk') ? '<br><em>Thickens its trunk next</em>' : '');
    }
    if (coming && who < 0) extra = `<em>${SPECIES[level.rivals[coming.who - 1].sp].name} grows here next</em>`;
    rows = maps.map((n, k) => { const dots = n === 3 ? 3 : n; return `<span class="${k === seasonOf(state) ? 'now' : ''}">${SEASONS[k]}</span><span class="dots" aria-label="${n} light">${'●'.repeat(dots)}<s>${'●'.repeat(3 - dots)}</s></span>`; }).join('');
  }
  if (afterwards) { const later = endSeason(afterwards, level).events, a = now.made - now.upkeep, b = later.made - later.upkeep, sign = n => (n < 0 ? '−' : '+') + Math.abs(n); extra += `${extra ? '<br>' : ''}<em class="${b < a ? 'bad' : ''}">This season ${sign(a)} → ${sign(b)}</em>`; }
  else if (['branch', 'root', 'leaf'].includes(p.type)) extra += `${extra ? '<br>' : ''}<em class="bad">Not enough sugar</em>`;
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
  if (e.pointerType === 'touch' && !same(p, armed) && act(state, level, p)) { armed = p; message = 'Tap again to ' + ({branch: 'grow here', leaf: 'regrow leaves', root: 'grow this root', prune: 'cut here'})[p.type] + '.'; ui(); return; }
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
el('glades').onclick = e => { const id = e.target.closest('button')?.dataset.id; if (id) begin(fresh(id)); };
el('resume').onclick = () => { overlay(null); canvas.focus({preventScroll: true}); };
el('wild').onclick = wild;
el('result-again').onclick = () => begin(level);
el('result-fresh').onclick = () => begin(fresh(level.id));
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
  const run = {e: finishSeason, t: () => perform({type: 'trunk'}), p: togglePrune, u: undo, h: askHint}[key];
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
  if (!busy) drawIntents(time, options);
  for (const tree of trees) art.drawTree(ctx, tree, level, options);
  drawDebris(now, options);
  art.drawGrass(ctx, view, winter > .6 ? art.NIGHT : mixIn > .5 ? to : from, wind * .6 * Math.sin(time * .8), winter);
  if (!busy && !clock.clean && state.status === 'play' && el('overlay').hidden) drawMarks(time);
  drawBits();
  if (winter > .05 && still) drawSnow(time, winter);
}
function drawIntents(time, options) {
  for (const i of state.intents) {
    if (i.type === 'trunk' || i.type === 'leaf') continue;
    const deep = i.type === 'root', x = deep ? rx(i.to) : px(xOf(i.to)), y = deep ? ry(i.to) : py(hOf(i.to)), fx = deep ? rx(i.from) : px(xOf(i.from)), fy = deep ? ry(i.from) : py(hOf(i.from));
    ctx.save();
    if (deep) {
      ctx.globalAlpha = .75; ctx.strokeStyle = '#d9c3ad'; ctx.lineWidth = 2; ctx.setLineDash([4, 5]); ctx.lineDashOffset = -time * 8;
      ctx.beginPath(); ctx.moveTo(fx, fy); ctx.lineTo(x, y); ctx.moveTo(x + 11, y); ctx.arc(x, y, 11, 0, 7); ctx.stroke();
      ctx.restore();
      continue;
    }
    ctx.globalAlpha = .3 + Math.sin(time * 2.2 + i.to) * .06;
    art.drawLeaf(ctx, i.who, level, seasonOf(state), 3, i.to % 3, x, y, .8);
    ctx.globalAlpha = .85;
    ctx.strokeStyle = '#f7f3dc'; ctx.lineWidth = 2; ctx.setLineDash([5, 6]); ctx.lineDashOffset = -time * 8;
    ctx.beginPath(); ctx.arc(x, y, 25, 0, 7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(fx + (x - fx) * .3, fy + (y - fy) * .3); ctx.lineTo(fx + (x - fx) * .56, fy + (y - fy) * .56); ctx.stroke();
    ctx.restore();
  }
}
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
    if (p.type === 'branch') { const n = map[p.at]; dot(x, y, (n === 3 ? 9 : n ? 6.4 : 4) * beat, n === 3 ? '#ffdf6e' : n ? '#d9b659' : '#8d8a62', '#fff8d8', state.sugar < COST.branch ? .4 : 1); }
    else if (p.type === 'root') dot(x, y, (level.soil[p.at / COLS | 0][p.at % COLS] === 'w' ? 9.5 : 6) * beat, '#7fd4f7', '#e6f9ff', state.sugar < COST.root ? .4 : 1);
    else if (p.type === 'leaf') dot(x, y, 5.5 * beat, '#a8e05c', '#f2ffd9', state.sugar < COST.leaf ? .35 : .95);
    else if (hot) {
      ctx.globalAlpha = 1; ctx.strokeStyle = '#ff9471'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(x - 13, y - 13); ctx.lineTo(x + 13, y + 13); ctx.moveTo(x + 13, y - 13); ctx.lineTo(x - 13, y + 13); ctx.stroke();
    }
    if (hot && p.type === 'branch') { ctx.globalAlpha = .55; art.drawLeaf(ctx, 0, level, seasonOf(state), map[p.at], p.at % 3, x, y, .9); }
    if (p.type === 'root' && wanted === 'root' && state.sugar >= COST.root) {
      const t = (time * .8 + p.at * .13) % 1;
      ctx.globalAlpha = 1 - t; ctx.strokeStyle = '#9fe4ff'; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(x, y, 9 + t * 17, 0, 7); ctx.stroke();
    }
    if (hot) { ctx.globalAlpha = 1; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(x, y, 28, 0, 7); ctx.stroke(); }
  }
  // Leaves that will wither this season.
  for (let c = 0; c < CELLS; c++) if (state.owner[c] === 0 && state.leaf[c] && state.dark[c] && !map[c]) {
    ctx.globalAlpha = .65 + Math.sin(time * 4) * .3; ctx.strokeStyle = '#ffa06f'; ctx.lineWidth = 3; ctx.setLineDash([4, 5]); ctx.beginPath(); ctx.arc(px(xOf(c)), py(hOf(c)), 24, 0, 7); ctx.stroke(); ctx.setLineDash([]);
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

const saved = store.get(SAVE), stored = saved && levelFrom(saved.id, saved.seed), known = stored?.seed === saved?.seed ? stored : null;
begin(known || fresh(LEVELS[0].id), known && saved.state?.owner?.length === CELLS && saved.state.rootOwner && saved.state.status === 'play' ? saved.state : null);
overlay('home');
window.addEventListener('resize', tip);
requestAnimationFrame(frame);
// For the preview recorder and browser checks.
window.__understory = {begin, perform, finishSeason, tick, draw, clock, levelFrom, solve, get state() { return state; }, get level() { return level; }, get busy() { return busy; }, spot, get view() { return view; }};
