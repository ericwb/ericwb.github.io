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
  audio = null,
  dragged = null,
  lastCardClick = null,
  autoFinishing = false,
  celebration = null,
  dealing = null;
const BLOOM_WAVE = 1300, // one ripple across the table
  BLOOM_GAP = 280, // start of one ripple to the next
  BLOOM_SWEEPS = 13, // one ripple per pile
  BLOOM_NOTES = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568, 1760, 2093, 2349, 2637],
  BLOOM_GILD = 700, // how long each card or slot glows
  BLOOM_TOTAL = (BLOOM_SWEEPS - 1) * BLOOM_GAP + BLOOM_WAVE + BLOOM_GILD;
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
function depthOf(count) {
  // Piles of up to 24 cards grow to 12px; the full 52-card deck at the start
  // of the deal stands a little taller, up to 18px.
  const depth =
    count > 24
      ? 12 + Math.round(((count - 24) / 28) * 6)
      : Math.min(12, Math.ceil((count - 1) / 2));
  return { depth, side: Math.min(3, Math.ceil(depth / 4)) };
}
function deckDepth(count) {
  if (count < 2) return "";
  const { depth, side } = depthOf(count);
  return `<span class="deck-depth" style="--deck-depth:${depth}px;--deck-side:${side}px" aria-hidden="true"></span>`;
}
// Show the stock holding `count` cards while the deal is still taking them.
// render() keeps showing that count until finishDeal() clears it.
let stockShown = null;
function showStock(count) {
  stockShown = count;
  const pile = $("stock");
  const label = pile.querySelector?.(".stock-count"),
    edge = pile.querySelector?.(".deck-depth");
  if (label) label.textContent = count;
  if (edge) {
    const { depth, side } = depthOf(count);
    edge.style.setProperty("--deck-depth", `${depth}px`);
    edge.style.setProperty("--deck-side", `${side}px`);
  }
}
let fanScale = 1;
if (typeof ResizeObserver === "function" && $("stock"))
  new ResizeObserver(() => {
    const next = Math.max(1, ($("stock").offsetWidth || 92) / 92);
    if (game && Math.abs(next - fanScale) > 0.02) render();
  }).observe($("stock"));
let tableauHeight = 0;
if (typeof ResizeObserver === "function" && $("tableau"))
  new ResizeObserver(() => {
    const next = $("tableau").clientHeight;
    if (game && Math.abs(next - tableauHeight) > 4) {
      tableauHeight = next;
      render();
    }
  }).observe($("tableau"));
function render() {
  $("score").textContent = game?.score.toLocaleString() || "0";
  $("moves").textContent = game?.moves || "0";
  $("time").textContent =
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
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
  if (stockShown !== null) showStock(stockShown);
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
  // A column taller than the tableau tightens its fan so it stays on the felt.
  const room =
    ($("tableau")?.clientHeight || 0) - ($("stock")?.offsetHeight || 0) - 6;
  const fanFor = (pile) => {
    const total = pile
      .slice(0, -1)
      .reduce((v, o) => v + (o.up ? 34 : 18) * fanScale, 0);
    return room > 0 && total > room ? (fanScale * room) / total : fanScale;
  };
  $("tableau").innerHTML = game.tableau
    .map(
      (pile, i) =>
        `<div class="column" data-dest="tableau" data-pile="${i}">${
          pile.length
            ? pile
                .map((c, j, all) => {
                  const fan = j ? fanFor(all) : fanScale;
                  const y = pile
                    .slice(0, j)
                    .reduce((v, o) => v + Math.floor((o.up ? 34 : 18) * fan), 0);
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
    message("You won!");
    const wonGame = game;
    celebrateWin(() => {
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
  for (const t of c.timers) clearTimeout(t);
  for (const a of c.glows) a.cancel();
  c.layer.remove();
}
// Gold-leaf bloom: ripples of gold light sweep the table corner to corner,
// starting at the foundation that took the last card. Each sweep edges every
// card and slot in gold, over a faint suit watermark on the felt, before the
// win panel appears.
function celebrateWin(done) {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduced || !stage.getBoundingClientRect) {
    chime();
    return done();
  }
  const box = stage.getBoundingClientRect(),
    left = box.left + stage.clientLeft,
    top = box.top + stage.clientTop,
    width = stage.clientWidth,
    height = stage.clientHeight;
  const layer = document.createElement("div");
  layer.className = "win-bloom";
  layer.setAttribute("aria-hidden", "true");
  layer.innerHTML = '<div class="bloom-suits"></div>';
  if (!layer.animate) {
    chime();
    return done();
  }
  stage.append(layer);
  // One ripple blooms from every pile in turn, travelling around the table:
  // the foundations from the rightmost King leftward, the waste and stock,
  // then the tableau columns left to right.
  const piles = [
    ...[...$("foundations").children].reverse(),
    $("waste"),
    $("stock"),
    ...$("tableau").children,
  ];
  const sweeps = piles.slice(0, BLOOM_SWEEPS).map((el) => {
    const r = (el.firstElementChild ?? el).getBoundingClientRect();
    return [r.left + r.width / 2 - left, r.top + r.height / 2 - top];
  });
  const [x0, y0] = sweeps[0],
    reach0 = Math.hypot(Math.max(x0, width - x0), Math.max(y0, height - y0));
  const suits = layer.firstChild;
  suits.animate(
    [
      { clipPath: `circle(0px at ${x0}px ${y0}px)` },
      { clipPath: `circle(${reach0}px at ${x0}px ${y0}px)` },
    ],
    { duration: BLOOM_WAVE, fill: "forwards" },
  );
  suits.animate(
    [
      { opacity: 0 },
      { opacity: 0.3, offset: 0.06 },
      { opacity: 0.3, offset: 0.8 },
      { opacity: 0 },
    ],
    { duration: BLOOM_TOTAL - 100, fill: "forwards" },
  );
  const lit = [...$("board").querySelectorAll(".card,.slot")].map((el) => {
    const r = el.getBoundingClientRect();
    return [el, r.left + r.width / 2 - left, r.top + r.height / 2 - top];
  });
  const glows = [],
    timers = [];
  sweeps.forEach(([x, y], k) => {
    const start = k * BLOOM_GAP,
      reach = Math.hypot(Math.max(x, width - x), Math.max(y, height - y));
    const ring = document.createElement("div");
    ring.className = "bloom-ring";
    Object.assign(ring.style, {
      left: `${x - reach}px`,
      top: `${y - reach}px`,
      width: `${reach * 2}px`,
      height: `${reach * 2}px`,
    });
    layer.append(ring);
    ring.animate(
      [
        { transform: "scale(0)", opacity: 1 },
        { transform: "scale(.7)", opacity: 1, offset: 0.7 },
        { transform: "scale(1)", opacity: 0 },
      ],
      { duration: BLOOM_WAVE, delay: start, fill: "both" },
    );
    for (const [el, cx, cy] of lit)
      glows.push(
        el.animate(
          [
            {},
            {
              borderColor: "#efd092",
              boxShadow: "0 0 0 2px #efd092, 0 0 24px #f7c769b0",
              offset: 0.35,
            },
            {},
          ],
          {
            duration: BLOOM_GILD,
            delay: start + (Math.hypot(cx - x, cy - y) / reach) * BLOOM_WAVE,
            easing: "ease-out",
          },
        ),
      );
    timers.push(setTimeout(() => tone(BLOOM_NOTES[k] ?? 2637), start + 60));
  });
  const finish = () => {
    if (celebration?.layer !== layer) return;
    stopCelebration();
    done();
  };
  timers.push(setTimeout(finish, BLOOM_TOTAL));
  celebration = { layer, glows, timers, finish };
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
  message("Select a face-up card, then choose where it goes.");
  render();
  tone(520);
  // Wait for the table's resize observers to settle the layout before dealing.
  const token = ++dealQueued;
  if (typeof requestAnimationFrame === "function") {
    $("tableau").classList?.add("pre-deal");
    showStock(52);
    requestAnimationFrame(() =>
      requestAnimationFrame(() => token === dealQueued && animateDeal()),
    );
  }
}
// 27 gaps + flight + flip ≈ 5 seconds for the full deal.
const DEAL_GAP = 155, // one card leaving the stock to the next
  DEAL_FLIGHT = 500, // stock to tableau
  DEAL_FLIP = 260; // face-up cards turn over after landing
let dealQueued = 0;
function finishDeal() {
  dealQueued++;
  $("tableau").classList?.remove("pre-deal");
  if (game) showStock(game.stock.length);
  stockShown = null;
  const d = dealing;
  if (!d) return;
  dealing = null;
  for (const t of d.timers) clearTimeout(t);
  for (const a of d.anims) a.finish();
  for (const el of d.covers) el.remove();
}
// Deal the tableau from the stock the traditional way, one card to each
// column across and then the next row, turning each column's top card face up
// as it lands.
function animateDeal() {
  finishDeal();
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const stock = $("stock").querySelector?.(".card");
  if (reduced || !stock?.animate) return;
  const s = stock.getBoundingClientRect();
  const columns = [...$("tableau").children].map((col) => [...col.querySelectorAll(".card")]);
  const order = [];
  for (let row = 0; row < 7; row++)
    for (let col = row; col < 7; col++) if (columns[col][row]) order.push(columns[col][row]);
  const total = game.stock.length + order.length;
  showStock(total);
  const anims = [],
    timers = [],
    covers = [],
    fly = "cubic-bezier(.2,.7,.3,1)";
  order.forEach((el, i) => {
    const r = el.getBoundingClientRect(),
      start = `translate(${s.left - r.left}px, ${s.top - r.top}px) rotate(-6deg)`,
      delay = i * DEAL_GAP;
    if (el.classList.contains("back")) {
      anims.push(
        el.animate(
          [
            { transform: start, opacity: 0, easing: fly },
            { opacity: 1, offset: 0.08 },
            { transform: "none", opacity: 1 },
          ],
          { duration: DEAL_FLIGHT, delay, fill: "backwards" },
        ),
      );
    } else {
      const landed = DEAL_FLIGHT / (DEAL_FLIGHT + DEAL_FLIP),
        turned = landed + (1 - landed) / 2,
        cover = document.createElement("span");
      cover.className = "deal-back";
      el.append(cover);
      covers.push(cover);
      const options = { duration: DEAL_FLIGHT + DEAL_FLIP, delay, fill: "backwards" };
      anims.push(
        el.animate(
          [
            { transform: start, opacity: 0, easing: fly },
            { opacity: 1, offset: 0.08 },
            { transform: "none", offset: landed, easing: "ease-in" },
            { transform: "scaleX(0)", offset: turned, easing: "ease-out" },
            { transform: "none", opacity: 1 },
          ],
          options,
        ),
        cover.animate(
          [
            { opacity: 1 },
            { opacity: 1, offset: turned },
            { opacity: 0, offset: turned },
            { opacity: 0 },
          ],
          options,
        ),
      );
    }
    timers.push(
      setTimeout(() => showStock(total - i - 1), delay),
      setTimeout(() => tone(330 + (i % 7) * 18), delay + DEAL_FLIGHT - 40),
    );
  });
  const d = { anims, timers, covers };
  timers.push(
    setTimeout(() => {
      if (dealing === d) finishDeal();
    }, (order.length - 1) * DEAL_GAP + DEAL_FLIGHT + DEAL_FLIP),
  );
  dealing = d;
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
  if (dealing) {
    finishDeal();
    return;
  }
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
  if (!game || paused || autoFinishing || dealing) return;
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
  finishDeal();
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
$("start").addEventListener("click", () => start());
$("draw-one").addEventListener("click", () => start(1));
$("draw-three").addEventListener("click", () => start(3));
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
});
setInterval(() => {
  if (game && !paused && !game.won && !dealing) {
    seconds++;
    $("time").textContent =
      `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  }
}, 1000);
render();
// Preview the win animation: open /solitaire/?win for a table one move from
// winning. Move the King of Clubs to its foundation (or press A) to finish.
if (new URLSearchParams(globalThis.location?.search).has("win")) {
  start(1);
  finishDeal();
  game.stock = [];
  game.foundations = [0, 1, 2, 3].map((s) =>
    Array.from({ length: s === 2 ? 12 : 13 }, (_, r) => s * 13 + r),
  );
  game.tableau = Array.from({ length: 7 }, (_, i) =>
    i === 3 ? [{ id: 38, up: true }] : [],
  );
  render();
  message("Preview: move the King of Clubs to its foundation to win.");
}
