import {
  newGame,
  undo,
  deal,
  move,
  canMove,
  hint,
  targetFoundation,
  nextAutoFoundationMove,
  SUITS,
  RED,
  suit,
  name,
  winTimeBonus,
} from "./engine.mjs?v=time-score";
import { face } from "./cards.mjs?v=solitaire-decks";
const $ = (id) => document.getElementById(id);
const stage = $("stage"),
  actions = $("actions"),
  actionsParent = actions.parentNode,
  actionsNext = actions.nextSibling,
  stats = $("stats"),
  statsParent = stats.parentNode,
  statsNext = stats.nextSibling;
new MutationObserver(() => {
  if (stage.classList.contains("arcade-is-fullscreen")) {
    if (stats.parentNode !== stage) stage.append(stats);
    if (actions.parentNode !== stage) stage.append(actions);
  } else {
    if (stats.parentNode === stage) statsParent.insertBefore(stats, statsNext);
    if (actions.parentNode === stage)
      actionsParent.insertBefore(actions, actionsNext);
  }
}).observe(stage, { attributes: true, attributeFilter: ["class"] });
let game = null,
  drawRule = 1,
  selected = null,
  paused = false,
  seconds = 0,
  best = 0,
  sound = true,
  audio = null,
  dragged = null,
  lastCardClick = null,
  autoFinishing = false,
  celebration = null,
  foundationSizes = [0, 0, 0, 0];
const BLOOM_WAVE = 1300,
  BLOOM_TOTAL = 2100;
try {
  best = Number(localStorage.getItem("solitaire-best")) || 0;
} catch {}
$("best").textContent = `BEST ${best.toLocaleString()}`;
// Start-screen previews use the same card faces as the table, scaled down.
for (const el of document.querySelectorAll?.("[data-face]") ?? []) {
  const id = Number(el.dataset.face);
  el.classList.add(`s${suit(id)}`);
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<span class="mini-real">${face(id)}</span>`;
}
const DECKS = ["classic", "crimson", "deco", "four-color"];
function deckButtons() {
  return [...($("deck-choices").querySelectorAll?.("[data-deck]") ?? [])];
}
function chooseDeck(deck, save = true) {
  if (!DECKS.includes(deck)) return;
  stage.dataset.deck = deck;
  for (const b of deckButtons()) {
    const on = b.dataset.deck === deck;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  }
  if (save)
    try {
      localStorage.setItem("solitaire-deck", deck);
    } catch {}
}
let savedDeck = null;
try {
  savedDeck = localStorage.getItem("solitaire-deck");
} catch {}
chooseDeck(DECKS.includes(savedDeck) ? savedDeck : "classic", false);
$("deck-choices").addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-deck]");
  if (!b) return;
  chooseDeck(b.dataset.deck);
  tone(620);
});
$("deck-choices").addEventListener("keydown", (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const at = DECKS.indexOf(stage.dataset.deck);
  const next = DECKS[(at + step + DECKS.length) % DECKS.length];
  chooseDeck(next);
  deckButtons()
    .find((b) => b.dataset.deck === next)
    ?.focus();
});
function card(id, source, index, extra = "") {
  return `<button class="card s${suit(id)} ${RED[suit(id)] ? "red" : ""} ${selected?.type === source?.type && selected?.pile === (source?.index ?? 0) && selected?.index === index ? "selected" : ""}" draggable="true" data-type="${source.type}" data-pile="${source.index ?? ""}" data-index="${index}" ${extra} aria-label="${name(id)}">${face(id)}</button>`;
}
function slot(type, index, text = "") {
  return `<button class="slot" data-dest="${type}" data-pile="${index}" aria-label="Empty ${type} ${index + 1}">${text}</button>`;
}
function deckDepth(count) {
  if (count < 2) return "";
  const depth = Math.min(12, Math.ceil((count - 1) / 2));
  const side = Math.min(3, Math.ceil(depth / 4));
  return `<span class="deck-depth" style="--deck-depth:${depth}px;--deck-side:${side}px" aria-hidden="true"></span>`;
}
let fanScale = 1;
if (typeof ResizeObserver === "function" && $("stock"))
  new ResizeObserver(() => {
    const next = Math.max(1, ($("stock").offsetWidth || 92) / 92);
    if (game && Math.abs(next - fanScale) > 0.02) render();
  }).observe($("stock"));
function render() {
  $("score").textContent = game?.score.toLocaleString() || "0";
  $("moves").textContent = game?.moves || "0";
  $("time").textContent =
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  $("pause").disabled = !game || game.won || autoFinishing;
  $("undo").disabled = !game?.history.length || paused || autoFinishing;
  $("hint").disabled = !game || paused || game.won || autoFinishing;
  $("auto-finish").disabled = !game || paused || autoFinishing || !nextAutoFoundationMove(game);
  $("board").hidden = !game;
  if (!game) {
    $("start").hidden = true;
    for (const pile of ["stock", "waste", "foundations", "tableau"])
      $(pile).innerHTML = "";
    return;
  }
  $("stock").innerHTML = game.stock.length
    ? `${deckDepth(game.stock.length)}<button class="card back" data-deal aria-label="Draw from stock"></button><span class="stock-count">${game.stock.length}</span>`
    : game.waste.length
      ? '<button class="slot label" data-deal>RECYCLE</button>'
      : slot("stock", 0, "");
  $("waste").innerHTML = game.waste.length
    ? deckDepth(game.waste.length) +
      card(game.waste.at(-1), { type: "waste" }, 0)
    : slot("waste", 0);
  $("foundations").innerHTML = game.foundations
    .map(
      (pile, i) =>
        `<div class="pile">${pile.length ? card(pile.at(-1), { type: "foundation", index: i }, pile.length - 1, `data-dest="foundation"`) : slot("foundation", i, SUITS[i])}</div>`,
    )
    .join("");
  // Fan spacing grows with the cards so each index stays readable.
  fanScale = Math.max(1, ($("stock")?.offsetWidth || 92) / 92);
  $("tableau").innerHTML = game.tableau
    .map(
      (pile, i) =>
        `<div class="column" data-dest="tableau" data-pile="${i}">${
          pile.length
            ? pile
                .map((c, j) => {
                  const y = pile
                    .slice(0, j)
                    .reduce((v, o) => v + Math.round((o.up ? 34 : 18) * fanScale), 0);
                  return c.up
                    ? card(
                        c.id,
                        { type: "tableau", index: i },
                        j,
                        `style="top:${y}px;z-index:${j + 1}" data-dest="tableau"`,
                      )
                    : `<div class="card back" style="top:${y}px;z-index:${j + 1}" aria-label="Face-down card"></div>`;
                })
                .join("")
            : slot("tableau", i, "K")
        }</div>`,
    )
    .join("");
  foundationSizes = game.foundations.map((pile) => pile.length);
}
function tone(freq = 590) {
  if (!sound) return;
  try {
    audio ??= new (window.AudioContext || window.webkitAudioContext)();
    const o = audio.createOscillator(),
      gain = audio.createGain();
    o.type = "sine";
    o.frequency.value = freq;
    gain.gain.setValueAtTime(0.055, audio.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.1);
    o.connect(gain).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.11);
  } catch {}
}
function message(s) {
  $("message").textContent = s;
}
function score() {
  if (game.score > best) {
    best = game.score;
    $("best").textContent = `BEST ${best.toLocaleString()}`;
    try {
      localStorage.setItem("solitaire-best", String(best));
    } catch {}
  }
}
function formattedTime() {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
function afterMove() {
  selected = null;
  lastCardClick = null;
  tone(720);
  if (game.won) {
    const pile = Math.max(0, foundationSizes.indexOf(12));
    const bonus = winTimeBonus(seconds);
    game.score += bonus;
    score();
    paused = true;
    render();
    message("You won!");
    const wonGame = game;
    celebrateWin(pile, () => {
      if (game !== wonGame) return;
      showPanel(
        "You cleared the table.",
        `All four suits reached King in ${formattedTime()}. Time bonus: +${bonus.toLocaleString()}. Final score: ${game.score.toLocaleString()}.`,
        "Play again ↗",
      );
    });
  } else render();
}
function chime() {
  [660, 880, 1046, 1318].forEach((freq, i) =>
    setTimeout(() => tone(freq), 120 + i * 110),
  );
}
function stopCelebration() {
  const c = celebration;
  if (!c) return;
  celebration = null;
  clearTimeout(c.timer);
  c.layer.remove();
  for (const el of c.lit) {
    el.classList.remove("gild");
    el.style.removeProperty("--gild-delay");
  }
}
// Gold-leaf bloom: a ripple of gold light spreads from the foundation that
// took the last card, edging every card and slot in gold as it passes and
// leaving a faint suit watermark on the felt before the win panel appears.
function celebrateWin(pile, done) {
  chime();
  const from = $("foundations").children?.[pile];
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced || !from || !stage.getBoundingClientRect) return done();
  const box = stage.getBoundingClientRect(),
    origin = from.getBoundingClientRect(),
    left = box.left + stage.clientLeft,
    top = box.top + stage.clientTop,
    width = stage.clientWidth,
    height = stage.clientHeight,
    x = origin.left + origin.width / 2 - left,
    y = origin.top + origin.height / 2 - top,
    reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
  const layer = document.createElement("div");
  layer.className = "win-bloom";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = '<div class="bloom-suits"></div><div class="bloom-ring"></div>';
  if (!layer.animate) return done();
  stage.append(layer);
  const [suits, ring] = layer.children;
  Object.assign(ring.style, {
    left: `${x - reach}px`,
    top: `${y - reach}px`,
    width: `${reach * 2}px`,
    height: `${reach * 2}px`,
  });
  ring.animate(
    [
      { transform: "scale(0)", opacity: 1 },
      { transform: "scale(.7)", opacity: 1, offset: 0.7 },
      { transform: "scale(1)", opacity: 0 },
    ],
    { duration: BLOOM_WAVE, fill: "forwards" },
  );
  suits.animate(
    [
      { clipPath: `circle(0px at ${x}px ${y}px)` },
      { clipPath: `circle(${reach}px at ${x}px ${y}px)` },
    ],
    { duration: BLOOM_WAVE, fill: "forwards" },
  );
  suits.animate(
    [
      { opacity: 0 },
      { opacity: 0.3, offset: 0.12 },
      { opacity: 0.3, offset: 0.6 },
      { opacity: 0 },
    ],
    { duration: BLOOM_TOTAL - 100, fill: "forwards" },
  );
  const lit = [...$("board").querySelectorAll(".card,.slot")];
  for (const el of lit) {
    const r = el.getBoundingClientRect(),
      d = Math.hypot(r.left + r.width / 2 - left - x, r.top + r.height / 2 - top - y);
    el.style.setProperty("--gild-delay", `${Math.round((d / reach) * BLOOM_WAVE)}ms`);
    el.classList.add("gild");
  }
  const finish = () => {
    if (celebration?.layer !== layer) return;
    stopCelebration();
    done();
  };
  celebration = { layer, lit, finish, timer: setTimeout(finish, BLOOM_TOTAL) };
}
stage.addEventListener?.("pointerdown", () => celebration?.finish());
function autoFinish() {
  if (!game || paused || autoFinishing || !nextAutoFoundationMove(game)) return;
  autoFinishing = true;
  selected = null;
  lastCardClick = null;
  const currentGame = game;
  message("Moving cards to the foundations…");
  render();
  const step = () => {
    if (game !== currentGame || !autoFinishing) return;
    const next = nextAutoFoundationMove(game);
    if (!next) {
      autoFinishing = false;
      render();
      message("Arrange the remaining cards, then use Auto finish again.");
      return;
    }
    move(game, next.from, next.index, next.to);
    afterMove();
    if (game.won) {
      autoFinishing = false;
      return;
    }
    setTimeout(step, 110);
  };
  step();
}
function showPanel(title, copy, button) {
  $("overlay-title").textContent = title;
  $("overlay-copy").textContent = copy;
  $("start").textContent = button;
  $("start").hidden = !game;
  $("overlay").hidden = false;
  $("mode").hidden = !!game;
  $("overlay-tip").hidden = !!game;
}
function start(draw = drawRule) {
  stopCelebration();
  drawRule = draw;
  game = newGame({ draw });
  paused = false;
  seconds = 0;
  selected = null;
  lastCardClick = null;
  autoFinishing = false;
  $("overlay").hidden = true;
  $("pause").textContent = "Pause";
  message("Select a face-up card, then choose where it goes.");
  render();
  tone(520);
}
function togglePause() {
  if (!game || game.won || autoFinishing) return;
  paused = !paused;
  $("pause").textContent = paused ? "Resume" : "Pause";
  $("pause").setAttribute("aria-pressed", String(paused));
  if (paused)
    showPanel(
      "Game paused.",
      "Your cards and time are waiting.",
      "Resume game →",
    );
  else $("overlay").hidden = true;
  render();
}
function source(el) {
  const type = el?.dataset.type;
  if (!type) return null;
  return { type, index: Number(el.dataset.pile) || 0 };
}
function index(el) {
  return Number(el?.dataset.index) || 0;
}
function destination(el) {
  const type = el?.dataset.dest;
  if (!type) return null;
  return { type, index: Number(el.dataset.pile) || 0 };
}
function choose(el) {
  const from = source(el);
  if (!from) return;
  const ix = index(el);
  if (
    selected &&
    selected.type === from.type &&
    selected.pile === from.index &&
    selected.index === ix
  ) {
    selected = null;
    render();
    return;
  }
  selected = { type: from.type, pile: from.index, index: ix };
  message(`Selected ${el.getAttribute("aria-label")}. Choose a destination.`);
  render();
}
function attempt(to) {
  if (!selected || !to) return false;
  const from = { type: selected.type, index: selected.pile };
  if (move(game, from, selected.index, to)) {
    afterMove();
    return true;
  }
  message("That card cannot go there.");
  tone(250);
  return false;
}
$("board").addEventListener("click", (e) => {
  if (!game || paused || autoFinishing) return;
  const el = e.target.closest("[data-deal],[data-type],[data-dest]");
  if (!el) return;
  if (el.dataset.deal !== undefined) {
    lastCardClick = null;
    if (deal(game)) {
      selected = null;
      render();
      tone(450);
      message(
        game.stock.length
          ? "Drew from stock."
          : "Stock empty. Click to recycle.",
      );
    }
    return;
  }
  const from = source(el);
  if (from) {
    const cardKey = `${from.type}:${from.index}:${index(el)}:${el.getAttribute("aria-label")}`;
    const now = performance.now();
    if (
      lastCardClick?.key === cardKey &&
      now - lastCardClick.at < 500
    ) {
      lastCardClick = null;
      if (targetFoundation(game, from, index(el))) {
        afterMove();
        return;
      }
    } else lastCardClick = { key: cardKey, at: now };
  } else lastCardClick = null;
  const to = destination(el);
  if (selected && to && attempt(to)) return;
  if (from) choose(el);
  else if (to && selected) attempt(to);
});
$("board").addEventListener("dragstart", (e) => {
  if (!game || paused || autoFinishing) return;
  const el = e.target.closest("[data-type]");
  if (!el) return;
  dragged = { from: source(el), index: index(el) };
  e.dataTransfer?.setData("text/plain", "card");
});
$("board").addEventListener("dragover", (e) => {
  if (e.target.closest("[data-dest]")) e.preventDefault();
});
$("board").addEventListener("drop", (e) => {
  e.preventDefault();
  if (!game || paused || autoFinishing || !dragged) return;
  const to = destination(e.target.closest("[data-dest]"));
  if (to && move(game, dragged.from, dragged.index, to)) afterMove();
  dragged = null;
});
$("board").addEventListener("dragend", () => (dragged = null));
$("new-game").addEventListener("click", () => {
  stopCelebration();
  autoFinishing = false;
  game = null;
  selected = null;
  lastCardClick = null;
  paused = false;
  showPanel(
    "Make your move.",
    "Build each suit from Ace to King. Stack alternating colors in descending order. Clear all four foundations to win.",
    "Deal a new game ↗",
  );
  render();
});
$("start").addEventListener("click", () => {
  if (game && paused && !game.won) togglePause();
  else start();
});
$("draw-one").addEventListener("click", () => start(1));
$("draw-three").addEventListener("click", () => start(3));
$("pause").addEventListener("click", togglePause);
$("undo").addEventListener("click", () => {
  if (!paused && undo(game)) {
    selected = null;
    lastCardClick = null;
    render();
    message("Last move undone.");
    tone(350);
  }
});
$("hint").addEventListener("click", () => {
  const h = hint(game);
  if (!h) {
    message("No moves remain. Start another game.");
    return;
  }
  if (h.deal) {
    message("Try drawing from the stock.");
    $("stock").classList.add("hint");
    setTimeout(() => $("stock").classList.remove("hint"), 1100);
  } else {
    selected = { type: h.from.type, pile: h.from.index, index: h.index };
    render();
    message(
      `Try moving the highlighted card to ${h.to.type === "foundation" ? "a foundation" : `column ${h.to.index + 1}`}.`,
    );
  }
});
$("auto-finish").addEventListener("click", autoFinish);
$("sound").addEventListener("click", () => {
  sound = !sound;
  $("sound").textContent = sound ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(sound));
  if (sound) tone();
});
document.addEventListener("keydown", (e) => {
  if (celebration) {
    celebration.finish();
    return;
  }
  if (["INPUT", "SELECT", "BUTTON"].includes(e.target?.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === "n") $("new-game").click();
  if (k === "u") $("undo").click();
  if (k === "h") $("hint").click();
  if (k === "a") $("auto-finish").click();
  if (k === "p") $("pause").click();
  if (k === "escape" && paused) togglePause();
});
setInterval(() => {
  if (game && !paused && !game.won) {
    seconds++;
    $("time").textContent =
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
}, 1000);
render();
