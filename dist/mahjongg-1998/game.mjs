import { Game, DISTRIBUTIONS } from "./engine.mjs";
import { BOARD_W, BOARD_H, TILE_SETS, drawBoard, tileAt } from "./render.mjs";

const $ = (id) => document.getElementById(id);
const canvas = $("board"), ctx = canvas.getContext("2d"), stage = $("stage"), toolbar = $("toolbar");
const SCALE = canvas.width / BOARD_W;
const BEST_KEY = "mahjongg-1998-best-time";

const store = {
  get(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(key, value); } catch {}
  },
};

const sounds = { doh: new Audio("sounds/dohh.mp3"), woohoo: new Audio("sounds/woohoo.mp3") };
let soundOn = store.get("mahjongg-1998-sound") !== "off";
function play(name) {
  if (!soundOn) return;
  const a = sounds[name];
  a.currentTime = 0;
  a.play().catch(() => {});
}

const sheets = {};
function sheet(name) {
  if (!sheets[name]) {
    sheets[name] = new Image();
    sheets[name].src = `tiles/${name}.png`;
    sheets[name].addEventListener("load", draw);
  }
  return sheets[name];
}
let tileSet = TILE_SETS[store.get("mahjongg-1998-tiles")] ? store.get("mahjongg-1998-tiles") : "mahjongg";
const savedDeal = store.get("mahjongg-1998-deal");
let deal = savedDeal !== null && DISTRIBUTIONS[Number(savedDeal)] ? Number(savedDeal) : null;

let game = new Game({ distribution: deal });
let started = 0, finished = 0, clock = 0;

function bestTime() {
  const n = Number(store.get(BEST_KEY));
  return store.get(BEST_KEY) !== null && Number.isFinite(n) && n > 0 ? n : null;
}
const clockText = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
const elapsed = () => (started ? Math.floor(((finished || Date.now()) - started) / 1000) : 0);

function draw() {
  const img = sheet(tileSet);
  if (!img.complete || !img.naturalWidth) return;
  drawBoard(ctx, game, img, SCALE);
}

function message(text) {
  $("message").textContent = text;
}

function update() {
  $("tiles-left").textContent = game.tilesLeft;
  $("time").textContent = clockText(elapsed());
  const best = bestTime();
  $("best").textContent = best ? clockText(best) : "—";
  $("undo").disabled = !game.history.length || game.won;
  $("hint").disabled = game.won;
  draw();
}

function tick() {
  $("time").textContent = clockText(elapsed());
}

function newGame() {
  game = new Game({ distribution: deal });
  started = finished = 0;
  clearInterval(clock);
  $("win").hidden = true;
  message(deal === null
    ? "Random deal. Match pairs of free tiles."
    : `Distribution ${deal + 1}: a fixed deal that can always be cleared.`);
  update();
}

function startClock() {
  if (started) return;
  started = Date.now();
  clock = setInterval(tick, 1000);
}

function win() {
  finished = Date.now();
  clearInterval(clock);
  const time = Math.max(1, elapsed()), best = bestTime(), record = !best || time < best;
  if (record) store.set(BEST_KEY, String(time));
  play("woohoo");
  $("win-time").textContent = clockText(time);
  $("win-note").textContent = record
    ? best ? `A new best time, beating ${clockText(best)}.` : "Your first best time."
    : `Best time: ${clockText(best)}.`;
  $("win").hidden = false;
  message(`Cleared in ${time} seconds.`);
  update();
}

function afterMove() {
  if (game.stuck) message("No free pairs left. Undo or start a new game.");
  else message(`${game.freePairs().length} matching pairs are free.`);
}

canvas.addEventListener("pointerdown", (event) => {
  if (game.won) return;
  const box = canvas.getBoundingClientRect();
  // In full screen the canvas keeps its aspect ratio inside a larger box.
  const scale = Math.min(box.width / BOARD_W, box.height / BOARD_H);
  const x = (event.clientX - box.left - (box.width - BOARD_W * scale) / 2) / scale;
  const y = (event.clientY - box.top - (box.height - BOARD_H * scale) / 2) / scale;
  const result = game.click(tileAt(game, x, y));
  if (result === "blocked" || result === "mismatch") play("doh");
  if (result === "blocked") message("That tile is not free. It needs an open left or right side and nothing on top.");
  if (result === "mismatch") message("Those tiles do not match.");
  if (result === "select") {
    startClock();
    message("Now pick a matching free tile.");
  }
  if (result === "deselect") message("Selection cleared.");
  if (result === "match") afterMove();
  update();
  if (result === "win") win();
});

function hint() {
  if (game.won) return;
  if (game.showHint()) message("Try this highlighted pair.");
  else message("No free pairs left. Undo or start a new game.");
  update();
}
function undo() {
  if (game.won || !game.undo()) return;
  message("Took back the last pair.");
  update();
}

$("new-game").addEventListener("click", newGame);
$("win-new").addEventListener("click", newGame);
$("hint").addEventListener("click", hint);
$("undo").addEventListener("click", undo);

const dealSelect = $("deal");
dealSelect.value = deal === null ? "random" : String(deal);
dealSelect.addEventListener("change", () => {
  deal = dealSelect.value === "random" ? null : Number(dealSelect.value);
  store.set("mahjongg-1998-deal", deal === null ? "random" : String(deal));
  newGame();
});

const tileSelect = $("tileset");
tileSelect.value = tileSet;
tileSelect.addEventListener("change", () => {
  tileSet = tileSelect.value;
  store.set("mahjongg-1998-tiles", tileSet);
  draw();
});

const soundButton = $("sound");
function syncSound() {
  soundButton.textContent = soundOn ? "Sound on" : "Sound off";
  soundButton.setAttribute("aria-pressed", String(soundOn));
}
soundButton.addEventListener("click", () => {
  soundOn = !soundOn;
  store.set("mahjongg-1998-sound", soundOn ? "on" : "off");
  syncSound();
});
syncSound();

document.addEventListener("keydown", (event) => {
  if (event.target.closest?.("select, input, textarea")) return;
  const key = event.key.toLowerCase();
  if ((event.metaKey || event.ctrlKey) && key === "z") {
    event.preventDefault();
    undo();
  } else if (event.metaKey || event.ctrlKey || event.altKey) return;
  else if (key === "n") newGame();
  else if (key === "h") hint();
  else if (key === "u") undo();
});

// In full screen the controls travel with the board.
const toolbarParent = toolbar.parentNode, toolbarNext = toolbar.nextSibling;
new MutationObserver(() => {
  if (stage.classList.contains("arcade-is-fullscreen")) {
    if (toolbar.parentNode !== stage) stage.insertBefore(toolbar, canvas);
  } else if (toolbar.parentNode === stage) toolbarParent.insertBefore(toolbar, toolbarNext);
}).observe(stage, { attributes: true, attributeFilter: ["class"] });

newGame();
