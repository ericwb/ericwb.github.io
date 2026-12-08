import {
  newGame,
  undo,
  deal,
  move,
  canMove,
  hint,
  nextAutoFoundationMove,
  canRecycle,
  SUITS,
  RED,
  suit,
  name,
  winTimeBonus,
  winMoveBonus,
} from "./engine.mjs?v=solitaire-move-bonus";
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
  bestThree = 0,
  audio = null,
  drag = null,
  autoFinishing = false,
  celebration = null,
  dealing = null;
const BLOOM_WAVE = 1300, // one ripple across the table
  BLOOM_GAP = 280, // start of one ripple to the next
  BLOOM_SWEEPS = 13, // one ripple per pile
  BLOOM_NOTES = [523, 587, 659, 784, 880, 1046, 1175, 1318, 1568, 1760, 2093, 2349, 2637],
  BLOOM_GILD = 700, // how long each card or slot glows
  BLOOM_TOTAL = (BLOOM_SWEEPS - 1) * BLOOM_GAP + BLOOM_WAVE + BLOOM_GILD;
// Scores saved under an older scoring scheme are cleared once. Bump
// SCORE_VERSION whenever scoring changes so every player starts fresh; deck
// and scoring choices are kept.
const SCORE_VERSION = 2;
let scoresReset = false;
try {
  if (Number(localStorage.getItem("solitaire-score-version")) < SCORE_VERSION) {
    const keys = ["solitaire-best", "solitaire-best-three", "solitaire-stats", "solitaire-vegas"];
    scoresReset = keys.some((key) => localStorage.getItem(key) !== null);
    for (const key of keys) localStorage.removeItem(key);
    localStorage.setItem("solitaire-score-version", String(SCORE_VERSION));
  }
} catch {}
try {
  best = Number(localStorage.getItem("solitaire-best")) || 0;
  bestThree = Number(localStorage.getItem("solitaire-best-three")) || 0;
} catch {}
$("best").textContent = `BEST ${best.toLocaleString()}`;
const clock = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, "0")}`;
const money = (n) => (n < 0 ? `−$${(-n).toLocaleString()}` : `$${n.toLocaleString()}`);
// Lifetime record, kept in this browser. A game counts as played from its
// first move; leaving it unfinished (new deal, reload) ends the win streak.
const tally = { played: 0, won: 0, streak: 0, bestStreak: 0, fastest: 0, inProgress: false };
try {
  Object.assign(tally, JSON.parse(localStorage.getItem("solitaire-stats")) || {});
} catch {}
function saveStats() {
  try {
    localStorage.setItem("solitaire-stats", JSON.stringify(tally));
  } catch {}
}
if (tally.inProgress) {
  tally.streak = 0;
  tally.inProgress = false;
  saveStats();
}
function countGame() {
  if (!game || game.counted || game.preview) return;
  game.counted = true;
  tally.played++;
  tally.inProgress = true;
  saveStats();
}
function abandonGame() {
  if (!game?.counted || game.won || !tally.inProgress) return;
  tally.streak = 0;
  tally.inProgress = false;
  saveStats();
}
function recordWin() {
  if (!game || game.preview) return;
  countGame();
  tally.won++;
  tally.streak++;
  tally.bestStreak = Math.max(tally.bestStreak, tally.streak);
  tally.fastest = tally.fastest ? Math.min(tally.fastest, seconds) : seconds;
  tally.inProgress = false;
  saveStats();
}
// Vegas scoring: every deal costs $52 from a bank that carries over between
// games, and every card on a foundation pays $5. `open` holds the current
// game's winnings so a reload still pays them out.
let scoring = "standard";
const vegas = { bank: 0, open: 0 };
try {
  scoring = localStorage.getItem("solitaire-scoring") === "vegas" ? "vegas" : "standard";
  Object.assign(vegas, JSON.parse(localStorage.getItem("solitaire-vegas")) || {});
} catch {}
vegas.bank += vegas.open;
vegas.open = 0;
function saveVegas() {
  try {
    localStorage.setItem("solitaire-vegas", JSON.stringify(vegas));
  } catch {}
}
const vegasLive = () => game?.vegas && !game.preview && !game.settled;
function syncVegas() {
  if (!vegasLive()) return;
  const open = 5 * game.foundations.reduce((n, pile) => n + pile.length, 0);
  if (open !== vegas.open) {
    vegas.open = open;
    saveVegas();
  }
}
function settleVegas() {
  if (!vegasLive()) return;
  syncVegas();
  vegas.bank += vegas.open;
  vegas.open = 0;
  game.settled = true;
  saveVegas();
}
function recordLine() {
  const parts = [];
  if (tally.played) {
    parts.push(
      `<span><b>${tally.played}</b> played</span>`,
      `<span><b>${tally.won}</b> won (${Math.round((tally.won / tally.played) * 100)}%)</span>`,
      `<span><b>${tally.streak}</b> streak</span>`,
      `<span><b>${tally.bestStreak}</b> best streak</span>`,
    );
    if (tally.fastest) parts.push(`<span><b>${clock(tally.fastest)}</b> fastest</span>`);
  }
  if (scoring === "vegas" || game?.vegas)
    parts.push(`<span><b>${money(vegas.bank + vegas.open)}</b> Vegas bank</span>`);
  return parts.join("");
}
function showRecord() {
  const el = $("record");
  if (!el) return;
  el.innerHTML = recordLine();
  el.hidden = !el.innerHTML;
}
function scoringButtons() {
  return [...($("scoring-choices")?.querySelectorAll?.("[data-scoring]") ?? [])];
}
function chooseScoring(mode, save = true) {
  scoring = mode === "vegas" ? "vegas" : "standard";
  for (const b of scoringButtons()) {
    const on = b.dataset.scoring === scoring;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  }
  if (save)
    try {
      localStorage.setItem("solitaire-scoring", scoring);
    } catch {}
  if (!game) render();
  showRecord();
}
$("scoring-choices")?.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-scoring]");
  if (!b) return;
  chooseScoring(b.dataset.scoring);
  tone(620);
});
$("scoring-choices")?.addEventListener("keydown", (e) => {
  if (!["ArrowRight", "ArrowLeft", "ArrowUp", "ArrowDown"].includes(e.key)) return;
  e.preventDefault();
  chooseScoring(scoring === "vegas" ? "standard" : "vegas");
  scoringButtons()
    .find((b) => b.dataset.scoring === scoring)
    ?.focus();
});
// Start-screen previews use the same card faces as the table, scaled down.
for (const el of document.querySelectorAll?.("[data-face]") ?? []) {
  const id = Number(el.dataset.face);
  el.classList.add(`s${suit(id)}`);
  el.setAttribute("aria-hidden", "true");
  el.innerHTML = `<span class="mini-real">${face(id)}</span>`;
}
const DECKS = ["classic", "crimson", "deco", "gold"];
// Decks past Classic are rewards: each unlocks once the best standard score
// reaches its target.
const DECK_UNLOCK = { crimson: 1000, deco: 1500, gold: 2000 };
const DECK_NAMES = { classic: "Classic", crimson: "Crimson", deco: "Deco", gold: "Gold" };
// Decks unlock from Draw three games only, by their best standard score.
const deckOpen = (deck) => bestThree >= (DECK_UNLOCK[deck] ?? 0);
const lockText = (deck) =>
  `Score ${DECK_UNLOCK[deck].toLocaleString()} or more in a Draw three game with standard scoring to unlock the ${DECK_NAMES[deck]} deck.`;
function deckButtons() {
  return [...($("deck-choices").querySelectorAll?.("[data-deck]") ?? [])];
}
function showDeckLocks() {
  for (const b of deckButtons()) {
    const deck = b.dataset.deck;
    if (!DECK_UNLOCK[deck]) continue;
    const locked = !deckOpen(deck);
    b.classList.toggle("locked", locked);
    b.dataset.tip = locked ? `Locked. ${lockText(deck)}` : "";
    b.setAttribute("aria-disabled", String(locked));
    b.setAttribute(
      "aria-label",
      locked
        ? `${DECK_NAMES[deck]} deck, locked until your best score reaches ${DECK_UNLOCK[deck].toLocaleString()}`
        : `${DECK_NAMES[deck]} deck`,
    );
  }
}
function closeDeckTips() {
  for (const b of deckButtons()) {
    clearTimeout(b.tipTimer);
    b.classList?.remove("tip-open");
  }
}
// A tap anywhere outside the deck choices closes an open explanation.
document.addEventListener?.("pointerdown", (e) => {
  if (!e.target?.closest?.(".deck-choice")) closeDeckTips();
});
function chooseDeck(deck, save = true) {
  if (!DECKS.includes(deck)) return;
  if (!deckOpen(deck)) {
    message(lockText(deck));
    tone(250);
    // Touch screens have no hover, so a tap shows the explanation for a
    // moment, and only one at a time.
    const b = deckButtons().find((el) => el.dataset.deck === deck);
    closeDeckTips();
    if (b) {
      b.classList.add("tip-open");
      b.tipTimer = setTimeout(() => b.classList.remove("tip-open"), 3500);
    }
    return;
  }
  closeDeckTips();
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
showDeckLocks();
chooseDeck(DECKS.includes(savedDeck) && deckOpen(savedDeck) ? savedDeck : "classic", false);
$("deck-choices").addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-deck]");
  if (!b) return;
  if (!deckOpen(b.dataset.deck)) return chooseDeck(b.dataset.deck);
  chooseDeck(b.dataset.deck);
  tone(620);
});
$("deck-choices").addEventListener("keydown", (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const open = DECKS.filter(deckOpen);
  const at = open.indexOf(stage.dataset.deck);
  const next = open[(at + step + open.length) % open.length];
  chooseDeck(next);
  deckButtons()
    .find((b) => b.dataset.deck === next)
    ?.focus();
});
function card(id, source, index, extra = "") {
  return `<button class="card s${suit(id)} ${RED[suit(id)] ? "red" : ""} ${selected?.type === source?.type && selected?.pile === (source?.index ?? 0) && selected?.index === index ? "selected" : ""}" data-id="${id}" data-type="${source.type}" data-pile="${source.index ?? ""}" data-index="${index}" ${extra} aria-label="${name(id)}">${face(id)}</button>`;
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
let stockShown = null,
  wasteBeneath = null;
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
function beneathCard(under, outline = "") {
  return under === undefined
    ? `<div class="slot under" aria-hidden="true">${outline}</div>`
    : `<div class="card under s${suit(under)} ${RED[suit(under)] ? "red" : ""}" aria-hidden="true">${face(under)}</div>`;
}
function renderWaste() {
  $("waste").innerHTML = game.waste.length
    ? deckDepth(wasteBeneath ? wasteBeneath.count : game.waste.length) +
      beneathCard(wasteBeneath ? wasteBeneath.id : game.waste.at(-2)) +
      card(game.waste.at(-1), { type: "waste" }, 0)
    : slot("waste", 0);
}
function render() {
  syncVegas();
  const showVegas = game ? game.vegas : scoring === "vegas";
  $("score").textContent = showVegas
    ? money(vegas.bank + vegas.open)
    : game?.score.toLocaleString() || "0";
  const label = $("score-label");
  if (label) label.textContent = showVegas ? "BANK" : "SCORE";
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
    : canRecycle(game)
      ? '<button class="slot label" data-deal>RECYCLE</button>'
      : slot("stock", 0, "");
  if (stockShown !== null) showStock(stockShown);
  // Under the top card of the waste and each foundation, draw what lies
  // beneath it (the next card, or the empty outline), so a card gliding onto
  // the pile lands on what was there instead of on a gap.
  const beneath = (pile, outline) => beneathCard(pile.at(-2), outline);
  renderWaste();
  $("foundations").innerHTML = game.foundations
    .map(
      (pile, i) =>
        `<div class="pile">${
          pile.length
            ? beneath(pile, SUITS[i]) +
              card(pile.at(-1), { type: "foundation", index: i }, pile.length - 1, `data-dest="foundation"`)
            : slot("foundation", i, SUITS[i])
        }</div>`,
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
                    : `<div class="card back" data-id="${c.id}" style="top:${y}px;z-index:${j + 1}" aria-label="Face-down card"></div>`;
                })
                .join("")
            : slot("tableau", i, "K")
        }</div>`,
    )
    .join("");
}
// Gliding moves: note where every card sits before the table re-renders, then
// slide each one from its old spot to its new one. Newly revealed cards turn
// over, and after a draw the new waste card flies off the stock.
const GLIDE = 190;
function snapshot() {
  const seen = new Map();
  for (const el of $("board").querySelectorAll?.("[data-id]") ?? [])
    seen.set(el.dataset.id, { rect: el.getBoundingClientRect(), back: el.classList.contains("back") });
  return { seen, stock: $("stock").querySelector?.(".card")?.getBoundingClientRect() };
}
function glide(before, drawn) {
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
  for (const el of $("board").querySelectorAll?.("[data-id]") ?? []) {
    if (!el.animate) return;
    const was = before.seen.get(el.dataset.id),
      from = was?.rect ?? (drawn && el.closest("#waste") ? before.stock : null);
    if (!from) continue;
    const now = el.getBoundingClientRect(),
      dx = from.left - now.left,
      dy = from.top - now.top,
      turn = (!was || was.back) && !el.classList.contains("back");
    if (Math.abs(dx) + Math.abs(dy) < 1 && !turn) continue;
    if (turn && !drawn) sfx.flip(0.08);
    const ease = "cubic-bezier(.2,.7,.3,1)";
    if (!turn) {
      el.animate(
        [
          { transform: `translate(${dx}px, ${dy}px)`, zIndex: 60 },
          { transform: "none", zIndex: 60 },
        ],
        { duration: GLIDE, easing: ease },
      );
      continue;
    }
    const cover = document.createElement("span");
    cover.className = "deal-back";
    el.append(cover);
    const options = { duration: GLIDE + 80, easing: ease };
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px)`, zIndex: 60 },
        { transform: `translate(${dx / 2}px, ${dy / 2}px) scaleX(0)`, zIndex: 60 },
        { transform: "none", zIndex: 60 },
      ],
      options,
    );
    cover
      .animate([{ opacity: 1 }, { opacity: 1, offset: 0.5 }, { opacity: 0, offset: 0.5 }, { opacity: 0 }], options)
      .finished.then(() => cover.remove(), () => cover.remove());
  }
}
function glideRender(drawn = false) {
  const before = snapshot();
  render();
  glide(before, drawn);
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
// Card sounds are recordings from Kenney's Casino Audio pack (CC0; see
// audio-credits.txt). They are fetched up front, decoded once the page has
// an audio context, and played with a touch of random pitch so repeats
// don't sound identical.
const CARD_SOUNDS = {
  shuffle: { files: ["shuffle"], level: 0.45 },
  place: { files: ["place-1", "place-2", "place-3", "place-4"], level: 0.4 },
  flip: { files: ["slide-1", "slide-2", "slide-3", "slide-4"], level: 0.35 },
  shove: { files: ["shove"], level: 0.35 },
  fan: { files: ["fan"], level: 0.35 },
};
const soundData = {},
  soundBuffers = {};
if (globalThis.location && typeof fetch === "function")
  for (const { files } of Object.values(CARD_SOUNDS))
    for (const file of files)
      soundData[file] = fetch(`sounds/${file}.mp3?v=kenney-casino`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
function sound() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === "suspended") audio.resume?.();
  return audio;
}
function cardBuffer(file) {
  const a = sound();
  return (soundBuffers[file] ??= Promise.resolve(soundData[file])
    .then((data) => data && a.decodeAudioData(data.slice(0)))
    .catch(() => null));
}
// Decode everything on the first touch or click, so the shuffle that
// follows a Draw choice is ready to play.
document.addEventListener?.(
  "pointerdown",
  () => {
    try {
      for (const file of Object.keys(soundData)) cardBuffer(file);
    } catch {}
  },
  { once: true, capture: true },
);
function playCard(kind, at = 0) {
  try {
    const { files, level } = CARD_SOUNDS[kind],
      file = files[Math.floor(Math.random() * files.length)],
      a = sound(),
      when = a.currentTime + at;
    cardBuffer(file).then((buffer) => {
      if (!buffer) return;
      const src = a.createBufferSource(),
        gain = a.createGain();
      src.buffer = buffer;
      src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.08;
      gain.gain.value = level;
      src.connect(gain).connect(a.destination);
      src.start(Math.max(when, a.currentTime));
    });
  } catch {}
}
const sfx = {
  shuffle: (at) => playCard("shuffle", at),
  place: (at) => playCard("place", at),
  flip: (at) => playCard("flip", at),
  shove: (at) => playCard("shove", at),
  fan: (at) => playCard("fan", at),
};
const SHUFFLE_TIME = 1250; // the deal waits for the shuffle to finish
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
  if (game.draw === 3 && game.score > bestThree) {
    bestThree = game.score;
    try {
      localStorage.setItem("solitaire-best-three", String(bestThree));
    } catch {}
  }
}
function formattedTime() {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
function afterMove(animate = true) {
  selected = null;
  countGame();
  sfx.place();
  if (game.won) {
    let summary,
      unlocked = [];
    recordWin();
    if (game.vegas) {
      settleVegas();
      summary = `All four suits reached King in ${formattedTime()}. The deal cost $52 and paid $260 back. Bank: ${money(vegas.bank)}.`;
    } else {
      const bonus = winTimeBonus(seconds),
        moveBonus = winMoveBonus(game.moves),
        wasOpen = DECKS.filter(deckOpen);
      game.score += bonus + moveBonus;
      if (!game.preview) score();
      summary = `All four suits reached King in ${formattedTime()} and ${game.moves} moves. Time bonus: +${bonus.toLocaleString()}. Move bonus: +${moveBonus.toLocaleString()}. Final score: ${game.score.toLocaleString()}.`;
      unlocked = DECKS.filter((deck) => deckOpen(deck) && !wasOpen.includes(deck));
      if (unlocked.length) showDeckLocks();
      else if (
        game.draw !== 3 &&
        !game.preview &&
        DECKS.some((deck) => !deckOpen(deck) && game.score >= DECK_UNLOCK[deck])
      )
        summary += " Decks unlock from Draw three games.";
    }
    paused = true;
    if (animate) glideRender();
    else render();
    message("You won!");
    const wonGame = game;
    celebrateWin(() => {
      if (game !== wonGame) return;
      showPanel("You cleared the table.", summary, "Play again ↗");
      showUnlocked(unlocked);
    });
  } else {
    if (animate) glideRender();
    else render();
  }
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
// A win that unlocks decks shows them on the win panel; tapping one picks it
// for the next game.
function showUnlocked(decks) {
  const box = $("unlock");
  if (!box) return;
  box.hidden = !decks.length;
  if (!decks.length) return;
  const king = `<span class="mini-face s3"><span class="mini-real">${face(51)}</span></span>`;
  box.innerHTML =
    `<p class="unlock-title">You unlocked ${decks.length > 1 ? "new decks" : "a new deck"}!</p><div class="unlock-decks" style="--count:${decks.length}">` +
    decks
      .map(
        (deck, i) =>
          `<button class="unlock-deck" type="button" data-deck="${deck}" aria-pressed="false" style="--pop-delay:${i * 140}ms">` +
          `<span class="deck-swatch" aria-hidden="true"><span class="mini-back"></span>${king}</span>` +
          `<strong>${DECK_NAMES[deck]}</strong><small>Use next game</small></button>`,
      )
      .join("") +
    "</div>";
}
$("unlock")?.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-deck]");
  if (!b || !deckOpen(b.dataset.deck)) return;
  chooseDeck(b.dataset.deck);
  tone(620);
  for (const other of $("unlock").querySelectorAll("[data-deck]")) {
    const on = other === b;
    other.setAttribute("aria-pressed", String(on));
    other.querySelector("small").textContent = on ? "Selected ✓" : "Use next game";
  }
});
function showPanel(title, copy, button) {
  const box = $("unlock");
  if (box) box.hidden = true;
  const notice = $("notice");
  if (notice) notice.hidden = true;
  $("overlay-title").textContent = title;
  $("overlay-title").hidden = !title;
  $("overlay-copy").textContent = copy;
  $("overlay-copy").hidden = !copy;
  // The start screen is just the record and the choices.
  const kicker = $("overlay-kicker");
  if (kicker) kicker.hidden = !game;
  $("start").textContent = button;
  $("start").hidden = !game;
  $("overlay").hidden = false;
  $("mode").hidden = !!game;
  showRecord();
}
function start(draw = drawRule, { preview = false } = {}) {
  stopCelebration();
  abandonGame();
  settleVegas();
  drawRule = draw;
  game = newGame({ draw, vegas: scoring === "vegas" && !preview });
  game.preview = preview;
  if (game.vegas) {
    vegas.bank -= 52;
    saveVegas();
  }
  paused = false;
  seconds = 0;
  selected = null;
  autoFinishing = false;
  $("overlay").hidden = true;
  message("Select a face-up card, then choose where it goes.");
  render();
  if (!preview) sfx.shuffle();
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
// After the shuffle, 27 gaps + flight + flip ≈ 5 seconds for the full deal.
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
  $("stock").classList?.remove("shuffling");
  releaseBoard(0);
}
// While the shuffle sound plays, a stand-in pack on the stock splits into two
// halves, riffles them together card by card, and squares the pile back onto
// the stock before the deal begins.
const SHUFFLE_CARDS = 16;
function animateShuffle(stockRect, anims, covers, timers) {
  const board = $("board"),
    b = board.getBoundingClientRect(),
    x0 = stockRect.left - b.left - board.clientLeft + board.scrollLeft,
    y0 = stockRect.top - b.top - board.clientTop + board.scrollTop,
    w = stockRect.width,
    layer = document.createElement("div");
  layer.className = "shuffle-pack";
  layer.setAttribute("aria-hidden", "true");
  board.append(layer);
  covers.push(layer);
  $("stock").classList.add("shuffling");
  holdBoard();
  const T = SHUFFLE_TIME - 50,
    half = SHUFFLE_CARDS / 2,
    h = stockRect.height,
    // Each half lifts to one side of the stock, tilted outward; the riffled
    // pile forms between and just below them, so each falling card shows.
    left = { x: x0 - w * 0.16, turn: -7 },
    right = { x: x0 + w * 0.92, turn: 7 },
    middle = { x: x0 + w * 0.38, y: y0 + h * 0.34 };
  const at = (x, y, turn = 0) => `translate(${x}px, ${y}px) rotate(${turn}deg)`;
  for (let i = 0; i < SHUFFLE_CARDS; i++) {
    const side = i % 2 ? right : left,
      j = Math.floor(i / 2), // place in its half, bottom card first
      order = j * 2 + (i % 2), // cards fall alternately from each half
      drop = 0.22 + (order / SHUFFLE_CARDS) * 0.54,
      card = document.createElement("div");
    card.className = "card back";
    card.style.width = `${w}px`;
    card.style.height = `${stockRect.height}px`;
    layer.append(card);
    anims.push(
      card.animate(
        [
          { transform: at(x0, y0 - i * 0.4), zIndex: i, offset: 0 },
          { transform: at(side.x + j * 0.5 * Math.sign(side.turn), y0 - j * 2.4, side.turn), zIndex: j, offset: 0.18, easing: "ease-out" },
          { transform: at(side.x + j * 0.5 * Math.sign(side.turn), y0 - j * 2.4, side.turn), zIndex: 30 + order, offset: drop },
          { transform: at(middle.x, middle.y - order * 1.2), zIndex: 30 + order, offset: Math.min(drop + 0.07, 0.84), easing: "ease-in-out" },
          { transform: at(middle.x, middle.y - order * 1.2), zIndex: 30 + order, offset: 0.86 },
          { transform: at(x0, y0 - order * 0.3), zIndex: 30 + order, offset: 1 },
        ],
        { duration: T, fill: "forwards", easing: "linear" },
      ),
    );
  }
  timers.push(
    setTimeout(() => {
      layer.remove();
      $("stock").classList.remove("shuffling");
      releaseBoard(0);
    }, T),
  );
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
  animateShuffle(s, anims, covers, timers);
  order.forEach((el, i) => {
    const r = el.getBoundingClientRect(),
      start = `translate(${s.left - r.left}px, ${s.top - r.top}px) rotate(-6deg)`,
      delay = SHUFFLE_TIME + i * DEAL_GAP;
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
      setTimeout(() => sfx.place(), delay + DEAL_FLIGHT - 40),
      ...(el.classList.contains("back")
        ? []
        : [setTimeout(() => sfx.flip(), delay + DEAL_FLIGHT + DEAL_FLIP * 0.3)]),
    );
  });
  const d = { anims, timers, covers };
  timers.push(
    setTimeout(() => {
      if (dealing === d) finishDeal();
    }, SHUFFLE_TIME + (order.length - 1) * DEAL_GAP + DEAL_FLIGHT + DEAL_FLIP),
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
let suppressClick = -Infinity,
  lastTap = null;
$("board").addEventListener("click", (e) => {
  if (dealing) {
    finishDeal();
    return;
  }
  if (performance.now() - suppressClick < 400) return;
  if (!game || paused || autoFinishing) return;
  const el = e.target.closest("[data-deal],[data-type],[data-dest]");
  if (!el) return;
  if (el.dataset.deal !== undefined) {
    const before = { id: game.waste.at(-1), count: game.waste.length },
      recycling = !game.stock.length;
    if (deal(game)) {
      if (recycling) sfx.fan();
      else sfx.flip();
      selected = null;
      countGame();
      // While the drawn card glides in, the waste shows the pile as it was
      // before the draw (its top card and its edge), never the other cards
      // just drawn with it; once it lands, the pile is drawn as it now is.
      const glides =
        typeof requestAnimationFrame === "function" &&
        !window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
      if (glides) wasteBeneath = before;
      glideRender(true);
      wasteBeneath = null;
      if (glides) {
        const drawnGame = game,
          top = game.waste.at(-1);
        setTimeout(() => {
          if (!drag && game === drawnGame && game.waste.at(-1) === top) renderWaste();
        }, GLIDE + 140);
      }
      message(
        game.stock.length
          ? "Drew from stock."
          : canRecycle(game)
            ? "Stock empty. Click to recycle."
            : "Stock empty. No passes left.",
      );
    }
    return;
  }
  const from = source(el);
  const to = destination(el);
  const now = performance.now();
  // A double-click or double-tap sends a card to its foundation, and only
  // there; every other move is chosen by the player.
  if (from && lastTap && lastTap.id === el.dataset.id && now - lastTap.at < 450) {
    lastTap = null;
    selected = null;
    const home = { type: "foundation", index: suit(Number(el.dataset.id)) };
    if (from.type !== "foundation" && move(game, from, index(el), home)) afterMove();
    else {
      render();
      message(`${el.getAttribute("aria-label")} can't go to a foundation yet.`);
    }
    return;
  }
  lastTap = null;
  const tappedSelected =
    from && selected?.type === from.type && selected.pile === from.index && selected.index === index(el);
  if (selected && to && !tappedSelected && attempt(to)) return;
  if (!from) return;
  choose(el);
  lastTap = { id: el.dataset.id, at: now };
});
// Pointer dragging works the same for mouse, finger and pen. The card (and
// any run on it) follows the pointer; a legal drop glides into place and an
// illegal one glides back.
const DRAG_START = 6; // pixels of travel before a press becomes a drag
$("board").addEventListener("pointerdown", (e) => {
  if (!game || paused || autoFinishing || dealing || e.button > 0) return;
  const el = e.target.closest?.("[data-type]");
  if (!el) return;
  const from = source(el),
    ix = index(el);
  const cards =
    from.type === "tableau"
      ? [...el.parentNode.querySelectorAll("[data-type]")].filter((c) => index(c) >= ix)
      : [el];
  drag = { from, index: ix, cards, x: e.clientX, y: e.clientY, id: e.pointerId, moving: false };
});
$("board").addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  if (!drag.moving) {
    if (Math.hypot(dx, dy) < DRAG_START) return;
    drag.moving = true;
    selected = null;
    drag.cards[0].setPointerCapture?.(e.pointerId);
    for (const c of drag.cards) c.classList.add("dragging");
    holdBoard();
    // Lifting the waste card uncovers the real next card.
    const under = drag.from.type === "waste" && $("waste").querySelector(".under");
    if (under) under.outerHTML = beneathCard(game.waste.at(-2));
    // Lifting a whole column uncovers its empty King outline.
    if (drag.from.type === "tableau" && drag.index === 0)
      drag.cards[0].parentNode.insertAdjacentHTML("afterbegin", beneathCard(undefined, "K"));
  }
  e.preventDefault();
  for (const c of drag.cards) c.style.transform = `translate(${dx}px, ${dy}px)`;
});
// A card dragged past the edge of the felt would otherwise make the felt
// scroll; hold it still while a drag (and the glide after it) is under way.
let boardHold = 0;
function holdBoard() {
  clearTimeout(boardHold);
  $("board").classList.add("holding");
}
function releaseBoard(after) {
  clearTimeout(boardHold);
  boardHold = setTimeout(() => $("board").classList.remove("holding"), after);
}
function endDrag(e, cancelled) {
  const d = drag;
  if (!d || e.pointerId !== d.id) return;
  drag = null;
  if (!d.moving) return;
  suppressClick = performance.now();
  // Keep the felt from scrolling until the cards have glided home.
  releaseBoard(GLIDE + 120);
  const piles = cancelled ? [] : dropTargets(d);
  const to = piles.find((p) => canMove(game, d.from, d.index, p)) ?? null;
  if (to && move(game, d.from, d.index, to)) {
    // The dragged cards are still where they were dropped, so the glide
    // carries them from there into place.
    afterMove();
    return;
  }
  for (const c of d.cards) {
    const offset = c.style.transform;
    c.classList.remove("dragging");
    c.style.transform = "";
    c.animate?.([{ transform: offset, zIndex: 60 }, { transform: "none", zIndex: 60 }], {
      duration: GLIDE,
      easing: "cubic-bezier(.2,.7,.3,1)",
    });
  }
  if (piles.length) {
    message("That card cannot go there.");
    tone(250);
  }
}
// Piles the dragged card overlaps, most overlap first, so a drop near (not
// exactly on) a pile still lands. The pile it came from is left out.
function dropTargets(d) {
  const held = d.cards[0].getBoundingClientRect();
  const piles = [
    ...[...$("foundations").children].map((p, i) => [p, { type: "foundation", index: i }]),
    ...[...$("tableau").children].map((col, i) => {
      // A column counts down to just below its last card, not all the empty
      // felt beneath it.
      const last = col.lastElementChild ?? col;
      return [col, { type: "tableau", index: i }, last];
    }),
  ];
  return piles
    .map(([el, to, last]) => {
      const r = el.getBoundingClientRect(),
        bottom = last ? last.getBoundingClientRect().bottom + held.height / 2 : r.bottom;
      const w = Math.min(held.right, r.right) - Math.max(held.left, r.left),
        h = Math.min(held.bottom, bottom) - Math.max(held.top, r.top);
      return { to, area: w > 0 && h > 0 ? w * h : 0 };
    })
    .filter((p) => p.area > 0 && !(p.to.type === d.from.type && p.to.index === d.from.index))
    .sort((a, b) => b.area - a.area)
    .map((p) => p.to);
}
$("board").addEventListener("pointerup", (e) => endDrag(e, false));
$("board").addEventListener("pointercancel", (e) => endDrag(e, true));
$("new-game").addEventListener("click", () => {
  stopCelebration();
  finishDeal();
  abandonGame();
  settleVegas();
  autoFinishing = false;
  game = null;
  selected = null;
  paused = false;
  showPanel(
    "",
    "",
    "Deal a new game ↗",
  );
  render();
});
$("start").addEventListener("click", () => start());
$("draw-one").addEventListener("click", () => start(1));
$("draw-three").addEventListener("click", () => start(3));
function undoMove() {
  if (paused || !game || !undo(game)) return;
  selected = null;
  glideRender();
  message("Last move undone.");
  sfx.shove();
}
$("undo").addEventListener("click", undoMove);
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
chooseScoring(scoring, false);
render();
if (scoresReset && $("notice")) {
  $("notice").textContent = "Scoring has changed, so your best score, stats and Vegas bank have been reset.";
  $("notice").hidden = false;
}
// Preview the win animation: open /solitaire/?win for a table one move from
// winning. Move the King of Clubs to its foundation (or press A) to finish.
if (new URLSearchParams(globalThis.location?.search).has("win")) {
  start(1, { preview: true });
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
