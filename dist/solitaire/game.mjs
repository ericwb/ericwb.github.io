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
import { face } from "./cards.mjs";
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
  autoFinishing = false;
try {
  best = Number(localStorage.getItem("solitaire-best")) || 0;
} catch {}
$("best").textContent = `BEST ${best.toLocaleString()}`;
function card(id, source, index, extra = "") {
  return `<button class="card ${RED[suit(id)] ? "red" : ""} ${selected?.type === source?.type && selected?.pile === (source?.index ?? 0) && selected?.index === index ? "selected" : ""}" draggable="true" data-type="${source.type}" data-pile="${source.index ?? ""}" data-index="${index}" ${extra} aria-label="${name(id)}">${face(id)}</button>`;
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
  $("tableau").innerHTML = game.tableau
    .map(
      (pile, i) =>
        `<div class="column" data-dest="tableau" data-pile="${i}">${
          pile.length
            ? pile
                .map((c, j) => {
                  const y = pile
                    .slice(0, j)
                    .reduce((v, o) => v + (o.up ? 34 : 18), 0);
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
    const bonus = winTimeBonus(seconds);
    game.score += bonus;
    score();
    paused = true;
    render();
    showPanel(
      "You cleared the table.",
      `All four suits reached King in ${formattedTime()}. Time bonus: +${bonus.toLocaleString()}. Final score: ${game.score.toLocaleString()}.`,
      "Play again ↗",
    );
    tone(980);
    message("You won!");
  } else render();
}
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
