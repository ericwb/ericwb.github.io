import { Game, LAYOUTS } from "./engine.mjs";
import { Board, tileOrigin } from "./board.mjs";
import { FONT, GLYPHS, TILE_W, TILE_H } from "./tiles.mjs";
import { sfx, sound } from "./sound.mjs";
import { TableMode } from "./table-ui.mjs";
import { WIND_NAMES } from "./table-engine.mjs";

const $ = (id) => document.getElementById(id);
const store = {
  get(key, fallback = null) {
    try {
      const v = localStorage.getItem(key);
      return v === null ? fallback : JSON.parse(v);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  },
};

const settings = Object.assign({ mode: "solitaire", layout: "turtle", rounds: 1, highlightFree: true, sound: true }, store.get("mahjong-settings", {}));
if (settings.mode !== "table") settings.mode = "solitaire";
if (![1, 4].includes(settings.rounds)) settings.rounds = 1;
if (!LAYOUTS[settings.layout]) settings.layout = "turtle";
const saveSettings = () => store.set("mahjong-settings", settings);
sound.on = settings.sound;

const canvas = $("board"), stage = $("stage"), toolbar = $("toolbar");
const board = new Board(canvas);
board.highlightFree = settings.highlightFree;

// Four-player mode draws on the same canvas while it is active.
function tableHud(s) {
  $("t-round").textContent = `${WIND_NAMES[s.prevailing]} · ${s.handNumber}`;
  $("t-wall").textContent = s.wall.length;
  $("t-score").textContent = `${s.players[0].score > 0 ? "+" : ""}${s.players[0].score}`;
  $("t-wins").textContent = store.get("mahjong-table-wins", 0) || 0;
  $("layout-name").textContent = `4 players · ${s.rounds === 1 ? "East round" : "Full game"}`;
}
const table = new TableMode({ canvas, store, onScores: tableHud });
let mode = "solitaire";
function setMode(next) {
  mode = next;
  document.body.dataset.mode = next;
  board.active = next === "solitaire";
  table.activate(next === "table");
  board.background = null;
  board.dirty = true;
  board.resize();
  canvas.setAttribute("aria-label", next === "table"
    ? "Four-player Mahjong table. Your hand is along the bottom; pick a tile twice to discard it."
    : "Mahjong board. Use the mouse or touch to pick matching free tiles; H for a hint.");
  if (next === "table") {
    stopClock();
    showOverlay(null);
    $("stuck").hidden = $("won").hidden = true;
  } else {
    if (game) updateHud();
    else $("layout-name").textContent = "";
  }
}

let game = null, elapsed = 0, runningSince = 0, clock = 0, finished = false;

// ---- Clock ---------------------------------------------------------------
const seconds = () => Math.floor((elapsed + (runningSince ? performance.now() - runningSince : 0)) / 1000);
const pad2 = (n) => String(n).padStart(2, "0");
const clockText = (s) => (s >= 3600 ? `${Math.floor(s / 3600)}:${pad2(Math.floor(s / 60) % 60)}` : `${Math.floor(s / 60)}`) + `:${pad2(s % 60)}`;
function startClock() {
  if (runningSince || finished || !game || (game.history.length === 0 && game.selected < 0)) return;
  runningSince = performance.now();
  clearInterval(clock);
  clock = setInterval(() => ($("time").textContent = clockText(seconds())), 500);
}
function stopClock() {
  if (runningSince) elapsed += performance.now() - runningSince;
  runningSince = 0;
  clearInterval(clock);
}

// ---- Saving --------------------------------------------------------------
function save() {
  if (!game) return;
  if (finished) return store.set("mahjong-save", null);
  store.set("mahjong-save", { game: game.serialize(), elapsed: seconds() * 1000 });
}
addEventListener("pagehide", save);
// The clock stops while the tab is hidden and carries on when you return.
let hiddenWhileRunning = false;
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    save();
    hiddenWhileRunning = Boolean(runningSince);
    stopClock();
  } else if (hiddenWhileRunning) {
    hiddenWhileRunning = false;
    startClock();
  }
});

const bestKey = (layout) => `mahjong-best-${layout}`;

// ---- UI ------------------------------------------------------------------
function updateHud() {
  $("tiles-left").textContent = game.tilesLeft;
  $("matches").textContent = game.won ? "—" : game.availablePairs().length;
  $("time").textContent = clockText(seconds());
  const best = store.get(bestKey(game.layout.id));
  $("best").textContent = best ? clockText(best) : "—";
  $("undo").disabled = !game.history.length || finished;
  $("hint").disabled = finished;
  $("shuffle").disabled = finished;
  $("layout-name").textContent = `${game.layout.name} · ${game.layout.size} tiles`;
}

let toastTimer = 0;
function toast(text, ms = 2200) {
  const el = $("toast");
  el.textContent = text;
  el.hidden = false;
  el.classList.remove("show");
  void el.offsetWidth;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), ms);
}

function showOverlay(id) {
  for (const o of ["setup", "stuck", "won"]) $(o).hidden = o !== id;
  if (id) $(id).querySelector("button.gold")?.focus({ preventScroll: true });
}

function afterChange() {
  board.refresh();
  updateHud();
  save();
  if (!finished && game.stuck) setTimeout(() => game.stuck && !finished && $("setup").hidden && showOverlay("stuck"), 650);
}

function begin(newGame, { animate = true } = {}) {
  game = newGame;
  finished = false;
  stopClock();
  elapsed = 0;
  board.setGame(game);
  if (animate) {
    board.deal();
    sfx.deal();
  }
  showOverlay(null);
  afterChange();
}

function newGame(layout = settings.layout) {
  settings.layout = layout;
  saveSettings();
  begin(new Game(layout));
}

function win() {
  finished = true;
  stopClock();
  const time = seconds(), key = bestKey(game.layout.id), best = store.get(key);
  const record = !best || time < best;
  if (record) store.set(key, time);
  store.set("mahjong-wins", (store.get("mahjong-wins", 0) || 0) + 1);
  store.set("mahjong-save", null);
  $("won-time").textContent = clockText(time);
  $("won-shuffles").textContent = game.shuffles;
  $("won-best").textContent = clockText(record ? time : best);
  $("won-title").textContent = record ? (best ? "A new best time!" : "Beautifully done.") : "Table cleared.";
  $("won-note").textContent = record && best ? `You beat your old ${game.layout.name} record of ${clockText(best)}.` : `${game.layout.name} layout, ${game.layout.size} tiles.`;
  updateHud();
  setTimeout(() => {
    sfx.win();
    board.celebrate();
  }, 450);
  setTimeout(() => showOverlay("won"), 1300);
}

// ---- Actions ---------------------------------------------------------------
function act(result) {
  switch (result.type) {
    case "select":
      sfx.select();
      board.clearHint();
      startClock();
      break;
    case "deselect":
      sfx.deselect();
      break;
    case "blocked":
      sfx.deny();
      board.shake(result.tile);
      toast("That tile is blocked. It needs a free left or right side and nothing on top.");
      break;
    case "mismatch":
      sfx.deny();
      board.shake(result.other);
      break;
    case "match":
    case "win":
      board.match(...result.pair);
      board.clearHint();
      sfx.match();
      startClock();
      if (result.type === "win") win();
      break;
  }
  afterChange();
}

function hint() {
  if (finished || !game) return;
  const pair = game.hint();
  if (!pair) return showOverlay("stuck");
  game.selected = -1;
  board.showHint(pair);
  sfx.hint();
  board.dirty = true;
}

function undo() {
  if (finished || !game || !game.history.length) return;
  const before = [...game.values], step = game.undo();
  if (step.pair) board.appear(step.pair);
  else board.flip(before);
  sfx.undo();
  showOverlay(null);
  afterChange();
}

function shuffle() {
  if (finished || !game) return;
  const before = [...game.values];
  if (!game.shuffle()) return;
  board.clearHint();
  board.flip(before);
  sfx.shuffle();
  showOverlay(null);
  toast("Shuffled. This position can still be cleared.");
  afterChange();
}

// ---- Input -------------------------------------------------------------------
canvas.addEventListener("pointerdown", (event) => {
  if (mode !== "solitaire" || !game || finished || event.button > 0) return;
  event.preventDefault();
  act(game.click(board.tileAt(event.clientX, event.clientY)));
});
canvas.addEventListener("pointermove", (event) => {
  if (mode !== "solitaire" || event.pointerType !== "mouse" || !game) return;
  const i = board.tileAt(event.clientX, event.clientY);
  if (i !== board.hover) {
    board.hover = i;
    board.dirty = true;
  }
  canvas.style.cursor = i >= 0 && board.free.has(i) ? "pointer" : "default";
});
canvas.addEventListener("pointerleave", () => {
  board.hover = -1;
  board.dirty = true;
});

$("new-game").addEventListener("click", () => openSetup());
$("undo").addEventListener("click", undo);
$("hint").addEventListener("click", hint);
$("shuffle").addEventListener("click", shuffle);
$("stuck-shuffle").addEventListener("click", shuffle);
$("stuck-undo").addEventListener("click", undo);
$("won-again").addEventListener("click", () => newGame(game.layout.id));
$("won-layout").addEventListener("click", () => openSetup());
$("suggest").addEventListener("click", () => table.suggestDiscard());

// Sound toggle.
const soundButton = $("sound");
function syncSound() {
  soundButton.textContent = sound.on ? "Sound on" : "Sound off";
  soundButton.setAttribute("aria-pressed", String(sound.on));
}
soundButton.addEventListener("click", () => {
  sound.on = settings.sound = !sound.on;
  saveSettings();
  syncSound();
  if (sound.on) sfx.select();
});
syncSound();

// Layout chooser with small silhouettes of each layout.
let chosen = settings.layout;
function layoutPreview(layout) {
  const c = document.createElement("canvas"), w = 150, h = 92, dpr = Math.min(2, devicePixelRatio || 1);
  c.width = w * dpr;
  c.height = h * dpr;
  const g = c.getContext("2d");
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of layout.positions) {
    const o = tileOrigin(p);
    minX = Math.min(minX, o.x);
    minY = Math.min(minY, o.y);
    maxX = Math.max(maxX, o.x + TILE_W + 8);
    maxY = Math.max(maxY, o.y + TILE_H + 8);
  }
  const s = Math.min((w - 12) / (maxX - minX), (h - 12) / (maxY - minY)) * dpr;
  g.translate((w * dpr - (maxX - minX) * s) / 2 - minX * s, (h * dpr - (maxY - minY) * s) / 2 - minY * s);
  for (const p of [...layout.positions].sort((a, b) => a.z - b.z || a.hx + a.hy - b.hx - b.hy)) {
    const o = tileOrigin(p);
    g.fillStyle = "#0f5a3e";
    g.beginPath();
    g.roundRect((o.x + 6) * s, (o.y + 6) * s, TILE_W * s, TILE_H * s, 5 * s);
    g.fill();
    g.fillStyle = `hsl(42, 45%, ${86 + p.z * 3}%)`;
    g.beginPath();
    g.roundRect(o.x * s, o.y * s, TILE_W * s, TILE_H * s, 5 * s);
    g.fill();
  }
  return c;
}
for (const layout of Object.values(LAYOUTS)) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "layout-choice";
  b.dataset.layout = layout.id;
  b.setAttribute("role", "radio");
  b.append(layoutPreview(layout));
  const label = document.createElement("strong");
  label.textContent = layout.name;
  const size = document.createElement("small");
  size.textContent = `${layout.size} tiles`;
  b.append(label, size);
  b.addEventListener("click", () => {
    chosen = layout.id;
    syncChoices();
  });
  b.addEventListener("dblclick", () => newGame(layout.id));
  $("layouts").append(b);
}
function syncChoices() {
  for (const b of $("layouts").children) b.setAttribute("aria-checked", String(b.dataset.layout === chosen));
}
// The dialog has a Solitaire tab and a 4 Players tab. Its second button returns to a
// game of the selected kind: "Cancel" mid-game, "Resume game" at launch or when switching.
let tab = settings.mode, rounds = settings.rounds, launching = false;
const tableInProgress = () => (table.state && !table.state.over ? table.state : table.saved);
function syncSetup() {
  for (const b of document.querySelectorAll(".mode-choice")) b.setAttribute("aria-checked", String(b.dataset.choice === tab));
  for (const pane of document.querySelectorAll("[data-pane]")) pane.hidden = pane.dataset.pane !== tab;
  for (const b of document.querySelectorAll(".round-choice")) b.setAttribute("aria-checked", String(Number(b.dataset.rounds) === rounds));
  const back = $("setup-cancel"), resuming = launching || tab !== mode;
  if (tab === "solitaire") {
    back.hidden = !game || finished;
    back.textContent = resuming && game ? `Resume game · ${game.tilesLeft} tiles left` : "Cancel";
  } else {
    const t = tableInProgress();
    back.hidden = !t;
    back.textContent = resuming && t ? `Resume game · ${WIND_NAMES[t.prevailing]} round, hand ${t.handNumber}` : "Cancel";
  }
}
for (const b of document.querySelectorAll(".mode-choice")) b.addEventListener("click", () => {
  tab = b.dataset.choice;
  syncSetup();
});
for (const b of document.querySelectorAll(".round-choice")) b.addEventListener("click", () => {
  rounds = Number(b.dataset.rounds);
  syncSetup();
});
function openSetup({ launch = false } = {}) {
  launching = launch;
  tab = mode;
  rounds = settings.rounds;
  chosen = game?.layout.id ?? settings.layout;
  syncChoices();
  $("highlight-free").checked = settings.highlightFree;
  if (runningSince) stopClock();
  table.stop();
  $("hand-over").hidden = $("match-over").hidden = true;
  syncSetup();
  showOverlay("setup");
}
$("deal").addEventListener("click", () => {
  settings.mode = tab;
  saveSettings();
  if (tab === "solitaire") {
    setMode("solitaire");
    return newGame(chosen);
  }
  settings.rounds = rounds;
  saveSettings();
  setMode("table");
  showOverlay(null);
  table.start({ rounds });
});
// Escape closes the dialog and returns to the game being played, whichever tab is showing.
function closeSetup() {
  if ($("setup").hidden) return false;
  tab = mode;
  syncSetup();
  if ($("setup-cancel").hidden) return false;
  $("setup-cancel").click();
  return true;
}
$("setup-cancel").addEventListener("click", () => {
  showOverlay(null);
  launching = false;
  if (tab !== mode) {
    settings.mode = tab;
    saveSettings();
    setMode(tab);
  }
  if (tab === "table") {
    if (table.state && !table.state.over) table.after(true);
    else table.resume();
  } else if (game && (game.history.length || game.selected >= 0)) startClock();
});
$("highlight-free").addEventListener("change", (e) => {
  settings.highlightFree = board.highlightFree = e.target.checked;
  saveSettings();
  board.dirty = true;
});

document.addEventListener("keydown", (event) => {
  if (event.target.closest?.("input, select, textarea")) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) && key === "z") {
    if (mode !== "solitaire" || !$("setup").hidden) return;
    event.preventDefault();
    return undo();
  }
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (!$("setup").hidden && key !== "escape") return;
  if (mode === "table") {
    if (key === "h") table.suggestDiscard();
    else if (key === "n") openSetup();
    else if (key === "escape") closeSetup();
    return;
  }
  if (key === "h") hint();
  else if (key === "u") undo();
  else if (key === "s") shuffle();
  else if (key === "n") openSetup();
  else if (key === "escape") {
    if (closeSetup() || !$("setup").hidden) return;
    if (game) {
      game.selected = -1;
      board.dirty = true;
    }
  }
});

// In full screen the toolbar travels with the board.
const toolbarParent = toolbar.parentNode, toolbarNext = toolbar.nextSibling;
new MutationObserver(() => {
  if (stage.classList.contains("arcade-is-fullscreen")) {
    if (toolbar.parentNode !== stage) stage.insertBefore(toolbar, canvas);
  } else if (toolbar.parentNode === stage) toolbarParent.insertBefore(toolbar, toolbarNext);
  board.resize();
}).observe(stage, { attributes: true, attributeFilter: ["class"] });

// For automated checks and the art script.
window.mahjong = {
  get game() {
    return game;
  },
  board,
  table,
  tileCenter: (i) => board.tileCenterClient(i),
};

// ---- Start: wait briefly for the tile font, then resume or deal. ------------------
const fontLoad = Promise.all([document.fonts.load(`900 40px ${FONT}`, GLYPHS), document.fonts.load('800 9px "DM Sans"', "0123456789ESWN")]);
await Promise.race([fontLoad, new Promise((r) => setTimeout(r, 2500))]);
board.rebuildSprites();
table.board.rebuildSprites();
fontLoad.then(() => {
  board.rebuildSprites();
  table.board.rebuildSprites();
}).catch(() => {});

// Every launch opens the layout chooser. A saved game with moves in it is
// restored behind the dialog and can be resumed from there.
const saved = store.get("mahjong-save");
if (saved?.game?.history?.length && LAYOUTS[saved.game.layout]) {
  try {
    begin(new Game(saved.game.layout, { saved: saved.game }), { animate: false });
    elapsed = saved.elapsed || 0;
    updateHud();
  } catch {
    game = null;
  }
}
// The last mode played comes back; a saved four-player game waits behind the dialog.
setMode(settings.mode);
if (settings.mode === "table" && table.saved) {
  table.board.setState(table.saved, { instant: true });
  tableHud(table.saved);
}
openSetup({ launch: true });
