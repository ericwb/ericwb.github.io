import * as bj from "./engine.mjs?v=blackjack";
import { face } from "../solitaire/cards.mjs?v=solitaire-decks";
import { suit, RED } from "../solitaire/engine.mjs";

const $ = (id) => document.getElementById(id);
const stage = $("stage"),
  board = $("board"),
  actions = $("actions"),
  stats = $("stats");
// Full screen keeps the score and the actions inside the stage, as in Solitaire.
{
  const actionsHome = [actions.parentNode, actions.nextSibling],
    statsHome = [stats.parentNode, stats.nextSibling];
  new MutationObserver(() => {
    if (stage.classList.contains("arcade-is-fullscreen")) {
      if (stats.parentNode !== stage) stage.append(stats);
      if (actions.parentNode !== stage) stage.append(actions);
    } else {
      if (stats.parentNode === stage) statsHome[0].insertBefore(stats, statsHome[1]);
      if (actions.parentNode === stage) actionsHome[0].insertBefore(actions, actionsHome[1]);
    }
  }).observe(stage, { attributes: true, attributeFilter: ["class"] });
}

const reduced = () => !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const money = (n) => {
  const v = Math.abs(n),
    text = Number.isInteger(v)
      ? v.toLocaleString()
      : v.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${n < 0 ? "−" : ""}$${text}`;
};
const signed = (n) => (n > 0 ? `+${money(n)}` : n < 0 ? money(n) : "$0");
const store = {
  get(key) {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  set(key, value) {
    try {
      localStorage.setItem(key, value);
    } catch {}
  },
};

// ---- Saved table and lifetime record ----------------------------------
const tally = { rounds: 0, hands: 0, won: 0, lost: 0, pushed: 0, blackjacks: 0, rebuys: 0, peak: 0 };
try {
  Object.assign(tally, JSON.parse(store.get("blackjack-stats")) || {});
} catch {}
let g = null;
try {
  const saved = JSON.parse(store.get("blackjack-table"));
  if (saved && Array.isArray(saved.shoe) && Array.isArray(saved.hands) && bj.valid(saved)) g = saved;
} catch {}
const firstVisit = !g;
g ??= bj.newTable();
function save() {
  store.set("blackjack-table", JSON.stringify(g));
  store.set("blackjack-stats", JSON.stringify(tally));
  if (tally.peak) store.set("blackjack-best-bank", String(Math.floor(tally.peak)));
}

// ---- Decks: the Solitaire decks, unlocked by a big enough bank here or by
// a high enough Draw three score in Solitaire --------------------------------
const DECKS = ["classic", "crimson", "deco", "gold"],
  DECK_NAMES = { classic: "Classic", crimson: "Crimson", deco: "Deco", gold: "Gold" },
  BANK_UNLOCK = { crimson: 2000, deco: 3500, gold: 5000 },
  SOLITAIRE_UNLOCK = { crimson: 1000, deco: 1500, gold: 2000 };
const solitaireBest = () => Number(store.get("solitaire-best-three")) || 0;
const deckOpen = (deck) =>
  !BANK_UNLOCK[deck] || tally.peak >= BANK_UNLOCK[deck] || solitaireBest() >= SOLITAIRE_UNLOCK[deck];
const lockText = (deck) =>
  `Build your bank to ${money(BANK_UNLOCK[deck])}, or unlock it in Solitaire, to use the ${DECK_NAMES[deck]} deck.`;
const deckButtons = () => [...$("deck-choices").querySelectorAll("[data-deck]")];
for (const el of document.querySelectorAll("[data-face]")) {
  const id = Number(el.dataset.face);
  el.classList.add(`s${suit(id)}`);
  el.innerHTML = `<span class="mini-real">${face(id)}</span>`;
}
function showDeckLocks() {
  for (const b of deckButtons()) {
    const deck = b.dataset.deck;
    if (!BANK_UNLOCK[deck]) continue;
    const locked = !deckOpen(deck);
    b.classList.toggle("locked", locked);
    b.dataset.tip = locked ? `Locked. ${lockText(deck)}` : "";
    b.setAttribute("aria-disabled", String(locked));
    b.setAttribute("aria-label", locked ? `${DECK_NAMES[deck]} deck, locked` : `${DECK_NAMES[deck]} deck`);
  }
}
function chooseDeck(deck, remember = true) {
  if (!DECKS.includes(deck)) return;
  const b = deckButtons().find((el) => el.dataset.deck === deck);
  if (!deckOpen(deck)) {
    say(lockText(deck));
    tone(250);
    for (const other of deckButtons()) other.classList.remove("tip-open");
    b?.classList.add("tip-open");
    setTimeout(() => b?.classList.remove("tip-open"), 3500);
    return;
  }
  stage.dataset.deck = deck;
  for (const el of deckButtons()) {
    const on = el.dataset.deck === deck;
    el.setAttribute("aria-checked", String(on));
    el.tabIndex = on ? 0 : -1;
  }
  if (remember) store.set("blackjack-deck", deck);
}
showDeckLocks();
{
  const saved = store.get("blackjack-deck") ?? store.get("solitaire-deck");
  chooseDeck(DECKS.includes(saved) && deckOpen(saved) ? saved : "classic", false);
}
$("deck-choices").addEventListener("click", (e) => {
  const b = e.target.closest("[data-deck]");
  if (!b) return;
  const open = deckOpen(b.dataset.deck);
  chooseDeck(b.dataset.deck);
  if (open) tone(620);
});
$("deck-choices").addEventListener("keydown", (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const open = DECKS.filter(deckOpen),
    next = open[(open.indexOf(stage.dataset.deck) + step + open.length) % open.length];
  chooseDeck(next);
  deckButtons()
    .find((b) => b.dataset.deck === next)
    ?.focus();
});

// ---- Sound: the Solitaire card recordings, plus synthesized chips ------
let audio = null;
function context() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === "suspended") audio.resume?.();
  return audio;
}
function tone(freq = 590, at = 0, length = 0.1, level = 0.05) {
  try {
    const a = context(),
      o = a.createOscillator(),
      gain = a.createGain(),
      t = a.currentTime + at;
    o.type = "sine";
    o.frequency.value = freq;
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + length);
    o.connect(gain).connect(a.destination);
    o.start(t);
    o.stop(t + length + 0.01);
  } catch {}
}
// Two clay chips knocking: short bursts of band-passed noise.
function chipClick(at = 0) {
  try {
    const a = context();
    for (const [delay, freq, level] of [
      [0, 3600, 0.28],
      [0.045, 2900, 0.18],
    ]) {
      const t = a.currentTime + at + delay,
        length = 0.035,
        buffer = a.createBuffer(1, Math.ceil(a.sampleRate * length), a.sampleRate),
        data = buffer.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3;
      const src = a.createBufferSource(),
        band = a.createBiquadFilter(),
        gain = a.createGain();
      src.buffer = buffer;
      band.type = "bandpass";
      band.frequency.value = freq * (0.92 + Math.random() * 0.16);
      band.Q.value = 3;
      gain.gain.value = level;
      src.connect(band).connect(gain).connect(a.destination);
      src.start(t);
    }
  } catch {}
}
const CARD_SOUNDS = {
  shuffle: { files: ["shuffle"], level: 0.45 },
  place: { files: ["place-1", "place-2", "place-3", "place-4"], level: 0.4 },
  flip: { files: ["slide-1", "slide-2", "slide-3", "slide-4"], level: 0.35 },
  shove: { files: ["shove"], level: 0.3 },
};
const soundData = {},
  soundBuffers = {};
if (typeof fetch === "function")
  for (const { files } of Object.values(CARD_SOUNDS))
    for (const file of files)
      soundData[file] = fetch(`../solitaire/sounds/${file}.mp3?v=kenney-casino`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
const cardBuffer = (file) =>
  (soundBuffers[file] ??= Promise.resolve(soundData[file])
    .then((data) => data && context().decodeAudioData(data.slice(0)))
    .catch(() => null));
document.addEventListener(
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
      a = context(),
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
  chip: chipClick,
  win: () => [660, 880, 1046].forEach((f, i) => tone(f, i * 0.11)),
  blackjack: () => [660, 880, 1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.09, 0.14)),
  lose: () => tone(220, 0, 0.18, 0.04),
};

// ---- Drawing the table ---------------------------------------------------
const CHIP_VALUES = [500, 100, 25, 5];
function chipsFor(amount) {
  const out = [];
  let left = amount;
  for (const v of CHIP_VALUES)
    while (left >= v && out.length < 12) {
      out.push(v);
      left -= v;
    }
  if (left > 0 && out.length < 12) out.push(1); // odd dollars from a 3:2 payout
  return out.reverse();
}
function stack(amount, key, { pay = false, from = "rack", hand = 0 } = {}) {
  if (!amount) return "";
  return `<span class="stack${pay ? " pay" : ""}">${chipsFor(amount)
    .map(
      (v, k) =>
        `<span class="chip c${v}" data-key="${key}-${k}" data-from="${from}" data-value="${v}" data-hand="${hand}" style="--k:${k}"><b>${v === 1 ? "¢" : v}</b></span>`,
    )
    .join("")}</span>`;
}
function cardHtml(n, i, { hidden = false, sideways = false } = {}) {
  const id = bj.faceId(n);
  return hidden
    ? `<div class="card back" data-key="c${n}" style="--i:${i}" aria-label="Face-down card"></div>`
    : `<div class="card s${suit(id)}${RED[suit(id)] ? " red" : ""}${sideways ? " sideways" : ""}" data-key="c${n}" style="--i:${i}" role="img" aria-label="${bj.label(n)}">${face(id)}</div>`;
}
function depth(count, max = 14) {
  if (count < 2) return "";
  const d = Math.min(max, Math.ceil(count / 8));
  return `<span class="deck-depth" style="--deck-depth:${d}px;--deck-side:${Math.min(3, Math.ceil(d / 4))}px" aria-hidden="true"></span>`;
}
const totalText = (cards) => {
  const { total, soft } = bj.score(cards);
  return soft && total < 21 ? `${total - 10} / ${total}` : String(total);
};
const RESULT = {
  blackjack: (h) => `BLACKJACK ${signed(h.payout - h.bet)}`,
  win: (h) => `WIN ${signed(h.payout - h.bet)}`,
  push: () => "PUSH",
  lose: (h) => `LOSE ${money(-h.bet)}`,
  bust: (h) => `BUST ${money(-h.bet)}`,
  surrender: (h) => `SURRENDER ${money(-h.bet / 2)}`,
};
let suggested = null,
  running = false,
  overlayOpen = false;
const inPlay = () => !bj.canBet(g);

function render() {
  // Shoe, with the cut card shown at its depth, and the discard tray.
  $("shoe").innerHTML =
    (g.shoe.length ? `<div class="card back shoe-card" aria-hidden="true"></div>` : "") +
    `<span class="shoe-box"><span class="count">${g.shoe.length} CARDS</span></span>`;
  $("shoe").setAttribute("aria-label", `Shoe: ${g.shoe.length} cards, reshuffled below ${bj.CUT_CARD}`);
  $("tray").innerHTML = g.discards
    ? `${depth(g.discards, 12)}<div class="card back tray-card" aria-hidden="true"></div><span class="shoe-box"><span class="count">${g.discards} OUT</span></span>`
    : `<span class="slot">DISCARDS</span>`;

  // Dealer: the hole card stays face down until the dealer plays.
  $("dealer").style.setProperty("--n", g.dealer.length || 1);
  $("dealer").innerHTML = g.dealer.map((n, i) => cardHtml(n, i, { hidden: i === 1 && g.hole })).join("");
  const dt = $("dealer-total");
  dt.hidden = !g.dealer.length;
  if (g.dealer.length) {
    const shown = g.hole ? g.dealer.slice(0, 1) : g.dealer,
      { total } = bj.score(shown);
    dt.textContent = total > 21 ? `BUST ${total}` : g.hole ? `SHOWS ${bj.points(shown[0]) === 1 ? "A" : total}` : totalText(shown);
    dt.className = `total${total > 21 ? " bust" : !g.hole && bj.dealerNatural(g) ? " natural" : ""}`;
    if (!g.hole && bj.dealerNatural(g)) dt.textContent = "BLACKJACK";
  }
  $("dealer").setAttribute("aria-label", `Dealer's hand${g.dealer.length ? `, ${dt.textContent.toLowerCase()}` : ""}`);

  // Insurance bet, on the printed line.
  // Lost insurance goes to the dealer as soon as the dealer has checked.
  const insured = g.insurance && (g.phase === "insurance" || bj.dealerNatural(g));
  $("insurance").innerHTML = insured
    ? stack(g.insurance, "ins", { hand: -1 }) +
      (g.phase === "done" ? stack(g.insurance * 2, "ins-pay", { pay: true, from: "dealer", hand: -1 }) : "")
    : "";

  // Player spots: one betting circle between rounds, one per hand in play.
  const hands = g.hands.length ? g.hands : [{ cards: [], bet: g.bet, betting: true }];
  $("spots").innerHTML = hands
    .map((h, i) => {
      const playing = g.phase === "player" && g.hands.length > 1,
        active = playing && i === g.active,
        waiting = playing && i !== g.active,
        lost = ["lose", "bust"].includes(h.outcome),
        betShown = h.outcome === "surrender" ? h.bet / 2 : lost ? 0 : h.bet,
        payShown = h.outcome && h.payout > h.bet ? h.payout - h.bet : 0,
        { total } = h.cards.length ? bj.score(h.cards) : { total: 0 },
        natural = bj.isNatural(h);
      const label = h.cards.length
        ? `<span class="total${total > 21 ? " bust" : natural ? " natural" : ""}">${natural ? "BLACKJACK" : total > 21 ? `BUST ${total}` : totalText(h.cards)}</span>`
        : "";
      const cards = h.cards
        .map((n, j) => cardHtml(n, j, { sideways: h.doubled && j === h.cards.length - 1 && j === 2 }))
        .join("");
      return `<div class="spot${active ? " active" : ""}${waiting ? " waiting" : ""}" role="group" aria-label="${g.hands.length > 1 ? `Hand ${i + 1}` : "Your hand"}">${label}<div class="hand${h.doubled ? " doubled" : ""}" style="--n:${h.cards.length || 1}">${cards}</div>${
        h.outcome ? `<span class="result ${h.outcome}">${RESULT[h.outcome](h)}</span>` : ""
      }<div class="circle${betShown || payShown ? "" : " empty"}">${stack(betShown, `h${i}-bet`, { hand: i })}${stack(payShown, `h${i}-pay`, { pay: true, from: "dealer", hand: i })}${
        h.betting && h.bet ? `<span class="circle-amount">${money(h.bet)}</span>` : !h.betting && h.bet ? `<span class="circle-amount">${money(h.bet)}</span>` : ""
      }</div></div>`;
    })
    .join("");
  fitSpots();

  // Stats.
  $("bank").textContent = money(g.bank);
  $("bet").textContent = money(inPlay() ? g.hands.reduce((s, h) => s + h.bet, 0) + (g.insurance || 0) : g.bet);
  $("played").textContent = tally.rounds.toLocaleString();
  $("best").textContent = `BEST BANK ${tally.peak ? money(Math.floor(tally.peak)) : "—"}`;

  // Controls.
  const betting = bj.canBet(g) && !running,
    out = bj.broke(g) && !running;
  for (const b of $("rack").querySelectorAll("[data-chip]")) {
    const v = Number(b.dataset.chip);
    b.disabled = !betting || g.bet + v > bj.MAX_BET || g.bet + v > g.bank;
  }
  const show = (id, on, enabled = true) => {
    $(id).hidden = !on;
    $(id).disabled = !enabled || running;
    $(id).classList.toggle("suggest", on && suggested === id);
  };
  show("clear", betting && !out, g.bet > 0);
  show("deal", betting && !out, bj.canDeal(g));
  $("deal").textContent = g.bet ? `Deal ${money(g.bet)}` : "Deal";
  show("rebuy", out);
  const insuring = g.phase === "insurance" && !running,
    even = insuring && bj.isNatural(g.hands[0]);
  show("take-insurance", insuring, bj.canInsure(g));
  show("no-insurance", insuring);
  if (insuring) {
    $("take-insurance").textContent = even ? "Even money" : `Insurance ${money(bj.insuranceCost(g))}`;
    $("no-insurance").textContent = even ? "No, play it" : "No insurance";
  }
  const deciding = g.phase === "player" && bj.needsInput(g) && !running;
  show("hit", deciding, bj.canHit(g));
  show("stand", deciding, bj.canStand(g));
  show("double", deciding, bj.canDouble(g));
  show("split", deciding && bj.canSplit(g));
  show("surrender", deciding && bj.canSurrender(g));
  $("hint").disabled = running || !["insurance", "player"].includes(g.phase) || !bj.needsInput(g);
  $("prompt").innerHTML = prompt();
}
// Several split hands shrink together until they fit across the felt.
function fitSpots() {
  const spots = $("spots");
  spots.style.setProperty("--spot-scale", "1");
  const room = spots.clientWidth,
    need = spots.scrollWidth;
  if (room && need > room) spots.style.setProperty("--spot-scale", String(Math.max(0.45, (room / need) * 0.97)));
}
let note = "";
function upName() {
  const p = bj.points(g.dealer[0]);
  return p === 1 ? "an ace" : p === 8 ? "an 8" : `a ${p}`;
}
function prompt() {
  if (note) return note;
  if (running) return g.phase === "dealer" ? "Dealer plays…" : "Dealing…";
  if (bj.broke(g)) return "You're out of chips. Rebuy to keep playing.";
  if (g.phase === "insurance")
    return bj.isNatural(g.hands[0])
      ? `Blackjack! The dealer shows an ace. Take even money?`
      : `Dealer shows an ace. Insurance costs <b>${money(bj.insuranceCost(g))}</b>.`;
  if (g.phase === "player") {
    const h = g.hands[g.active],
      { total, soft } = bj.score(h.cards),
      which = g.hands.length > 1 ? `Hand ${g.active + 1}: ` : "";
    return `${which}<b>${soft ? "soft " : ""}${total}</b> against ${upName()}. Hit or stand?`;
  }
  if (g.phase === "done") {
    const best = g.hands.find((h) => h.outcome === "blackjack");
    const line =
      g.net > 0 ? `${best ? "Blackjack! " : ""}You win <b>${money(g.net)}</b>.` : g.net < 0 ? `You lose <b>${money(-g.net)}</b>.` : "Push. Your bet comes back.";
    return `${line} Deal again, or change your bet.`;
  }
  return g.bet ? `Bet <b>${money(g.bet)}</b>. Deal when you're ready.` : "Place your bet: tap a chip.";
}
function say(text) {
  $("message").textContent = text;
}

// ---- Motion ------------------------------------------------------------
// Note where every card and chip is, redraw, then glide each from where it
// was. New cards fly from the shoe (turning face up on the way), new chips
// come from the rack or the dealer, and cards that left the table fly to the
// discard tray.
const FLIGHT = 380;
function rectOf(el) {
  return el?.getBoundingClientRect?.() ?? null;
}
function snapshot() {
  const seen = new Map();
  for (const el of board.querySelectorAll("[data-key]"))
    seen.set(el.dataset.key, {
      rect: el.getBoundingClientRect(),
      back: el.classList.contains("back"),
      html: el.outerHTML,
      card: el.classList.contains("card"),
      hand: Number(el.dataset.hand),
      sideways: el.classList.contains("sideways"),
      width: el.offsetWidth,
      height: el.offsetHeight,
      font: getComputedStyle(el).getPropertyValue("--card-w"),
    });
  return seen;
}
function ghostLayer() {
  let layer = stage.querySelector(".ghosts");
  if (!layer) {
    layer = document.createElement("div");
    layer.className = "ghosts";
    layer.setAttribute("aria-hidden", "true");
    stage.append(layer);
  }
  return layer;
}
function flyAway(was, target) {
  if (!target) return;
  const layer = ghostLayer(),
    base = layer.getBoundingClientRect(),
    holder = document.createElement("div");
  holder.innerHTML = was.html;
  const el = holder.firstElementChild;
  el.removeAttribute("data-key");
  // Chips carry their size in --chip, cards in --card-w; keep the old size.
  el.style.setProperty("--card-w", `${was.card ? was.width : was.width / 0.62}px`);
  el.style.setProperty("--card-h", `${was.card ? was.height : 0}px`);
  el.style.setProperty("--chip", `${was.width}px`);
  el.style.left = `${was.rect.left - base.left + (was.rect.width - was.width) / 2}px`;
  el.style.top = `${was.rect.top - base.top + (was.rect.height - was.height) / 2}px`;
  layer.append(el);
  const dx = target.left + target.width / 2 - (was.rect.left + was.rect.width / 2),
    dy = target.top + target.height / 2 - (was.rect.top + was.rect.height / 2);
  el.animate(
    [
      { transform: "none", opacity: 1 },
      { transform: `translate(${dx}px, ${dy}px) scale(${was.card ? 0.8 : 0.6})`, opacity: was.card ? 1 : 0 },
    ],
    { duration: FLIGHT + 120, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
  ).finished.then(
    () => el.remove(),
    () => el.remove(),
  );
}
function glide(before, { from: origin } = {}) {
  if (reduced() || !board.animate) return;
  const shoe = rectOf($("shoe").querySelector(".card") ?? $("shoe")),
    tray = rectOf($("tray")),
    dealerSide = rectOf($("dealer")),
    stageBox = rectOf(stage),
    bankSide = stageBox && { left: stageBox.left + stageBox.width / 2, top: stageBox.bottom + 30, width: 0, height: 0 },
    ease = "cubic-bezier(.2,.7,.3,1)",
    present = new Set();
  let delay = 0;
  for (const el of board.querySelectorAll("[data-key]")) {
    const key = el.dataset.key;
    present.add(key);
    const was = before.get(key),
      now = el.getBoundingClientRect(),
      isCard = el.classList.contains("card");
    let from = was?.rect;
    if (!from)
      from = isCard
        ? shoe
        : el.dataset.from === "dealer"
          ? dealerSide
          : rectOf($("rack").querySelector(`[data-chip="${el.dataset.value}"]`)) ?? origin;
    if (!from) continue;
    const dx = from.left + from.width / 2 - (now.left + now.width / 2),
      dy = from.top + from.height / 2 - (now.top + now.height / 2),
      turn = isCard && (!was || was.back) && !el.classList.contains("back");
    if (Math.abs(dx) + Math.abs(dy) < 1 && !turn) continue;
    if (!isCard) {
      if (!was) {
        el.animate(
          [
            { transform: `translate(${dx}px, ${dy}px)`, opacity: 0.6 },
            { transform: "none", opacity: 1 },
          ],
          { duration: FLIGHT, delay, easing: ease, fill: "backwards" },
        );
        delay += 30;
      } else el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }], { duration: FLIGHT, easing: ease });
      continue;
    }
    if (!turn) {
      el.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 30 }, { transform: "none", zIndex: 30 }], {
        duration: was ? 240 : FLIGHT,
        easing: ease,
      });
      continue;
    }
    // The hand's total waits for the card to land.
    if (!was)
      el.closest(".spot, .dealer")
        ?.querySelector(".total")
        ?.animate([{ opacity: 0 }, { opacity: 0, offset: 0.98 }, { opacity: 1 }], { duration: FLIGHT + 120 });
    // Turning over: in place for the hole card, in flight for a new card.
    const cover = document.createElement("span");
    cover.className = "deal-back";
    el.append(cover);
    const flight = was ? 0 : FLIGHT,
      flip = 240,
      landed = flight / (flight + flip),
      turned = landed + (1 - landed) / 2,
      options = { duration: flight + flip, easing: "linear" };
    el.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) rotate(${was ? 0 : -8}deg)`, zIndex: 30, easing: ease },
        ...(was ? [] : [{ transform: "none", zIndex: 30, offset: landed, easing: "ease-in" }]),
        { transform: "scaleX(0)", zIndex: 30, offset: turned, easing: "ease-out" },
        { transform: "none", zIndex: 30 },
      ],
      options,
    );
    cover
      .animate([{ opacity: 1 }, { opacity: 1, offset: turned }, { opacity: 0, offset: turned }, { opacity: 0 }], options)
      .finished.then(
        () => cover.remove(),
        () => cover.remove(),
      );
  }
  for (const [key, was] of before) {
    if (present.has(key)) continue;
    if (was.card) flyAway(was, tray);
    else {
      // Lost chips go to the dealer; anything else goes back to the player.
      const lost =
        was.hand === -1 ? !bj.dealerNatural(g) : ["lose", "bust", "surrender"].includes(g.hands[was.hand]?.outcome);
      flyAway(was, lost ? dealerSide : bankSide);
    }
  }
}
function redraw(options) {
  const before = snapshot();
  render();
  glide(before, options);
}

// ---- Playing -------------------------------------------------------------
let hurry = false;
const pace = (ms) => (hurry || reduced() ? Math.min(ms, 90) : ms);
async function run() {
  if (running) return;
  running = true;
  note = "";
  render();
  let settled = null;
  try {
    while (!bj.needsInput(g)) {
      const before = snapshot(),
        event = bj.step(g);
      render();
      glide(before);
      save();
      if (event.type === "card") {
        sfx.place(pace(FLIGHT) / 1000 - 0.04);
        if (!event.hidden) sfx.flip(pace(FLIGHT) / 1000 + 0.02);
        await wait(pace(event.to === "dealer" && g.phase === "dealer" ? 720 : 430));
      } else if (event.type === "reveal") {
        sfx.flip();
        await wait(pace(640));
      } else if (event.type === "settle") settled = event;
    }
  } finally {
    running = false;
    hurry = false;
  }
  if (settled) finishRound();
  render();
  save();
  focusMove();
}
function finishRound() {
  const wasOpen = DECKS.filter(deckOpen);
  tally.rounds++;
  for (const h of g.hands) {
    tally.hands++;
    if (h.outcome === "blackjack") tally.blackjacks++;
    if (["win", "blackjack"].includes(h.outcome)) tally.won++;
    else if (h.outcome === "push") tally.pushed++;
    else tally.lost++;
  }
  tally.peak = Math.max(tally.peak || bj.START_BANK, g.bank);
  const unlocked = DECKS.filter((d) => deckOpen(d) && !wasOpen.includes(d));
  if (g.hands.some((h) => h.outcome === "blackjack") && g.net > 0) sfx.blackjack();
  else if (g.net > 0) sfx.win();
  else if (g.net < 0) sfx.lose();
  if (g.net) sfx.chip(0.15);
  say(prompt().replace(/<[^>]+>/g, ""));
  if (unlocked.length) {
    showDeckLocks();
    note = `You unlocked the <b>${unlocked.map((d) => DECK_NAMES[d]).join(" and ")}</b> deck${unlocked.length > 1 ? "s" : ""}! Choose it under Table &amp; decks.`;
    sfx.blackjack();
  }
}
// Keep keyboard focus on the move most likely to come next.
function focusMove() {
  if (overlayOpen) return;
  const active = document.activeElement;
  if (active && active !== document.body && !active.hidden && !active.disabled && !$("moves").contains(active)) return;
  const next = ["hit", "no-insurance", "deal", "rebuy"].map($).find((b) => !b.hidden && !b.disabled);
  next?.focus({ preventScroll: true });
}
async function deal() {
  if (running || !bj.canDeal(g)) return;
  note = "";
  suggested = null;
  const fresh = g.round === 0;
  const before = snapshot();
  const started = bj.startRound(g);
  if (!started) return;
  render();
  glide(before);
  save();
  if (g.discards === 0 && before.size) sfx.shove();
  if (started.shuffled || fresh) {
    running = true;
    render();
    sfx.shuffle();
    shuffleShoe();
    await wait(pace(1250));
    running = false;
  } else await wait(pace(before.size ? 360 : 120));
  run();
}
// While the shuffle plays, the shoe rocks and a few cards riffle into it.
function shuffleShoe() {
  const shoe = $("shoe");
  if (reduced() || !shoe.animate) return;
  shoe.animate(
    [
      { transform: "none" },
      { transform: "rotate(-3deg) translateY(-3px)" },
      { transform: "rotate(2deg)" },
      { transform: "rotate(-2deg) translateY(-2px)" },
      { transform: "none" },
    ],
    { duration: 1100, easing: "ease-in-out" },
  );
  const card = shoe.querySelector(".card");
  if (!card) return;
  const box = card.getBoundingClientRect();
  for (let i = 0; i < 8; i++) {
    const was = {
      rect: { left: box.left + (i % 2 ? 1 : -1) * box.width * 0.9, top: box.top - box.height * 0.3, width: box.width, height: box.height },
      html: `<div class="card back"></div>`,
      card: true,
      width: card.offsetWidth,
      height: card.offsetHeight,
    };
    setTimeout(() => flyAway(was, box), i * 120);
  }
}
function act(move) {
  if (running || !move(g)) return false;
  note = "";
  suggested = null;
  redraw();
  save();
  sfx.place(0.3);
  run();
  return true;
}
function addChip(value) {
  if (running) return;
  if (g.phase === "done") collectTable();
  const before = snapshot();
  if (!bj.addChip(g, value)) {
    tone(250);
    say(g.bet + value > bj.MAX_BET ? `The table limit is ${money(bj.MAX_BET)}.` : "Your bank won't cover that chip.");
    return;
  }
  note = "";
  render();
  glide(before);
  sfx.chip();
  save();
}
function collectTable() {
  const before = snapshot();
  if (!bj.collect(g)) return;
  note = "";
  render();
  glide(before);
  sfx.shove();
}
function clearBet() {
  if (running) return;
  if (g.phase === "done") collectTable();
  const before = snapshot();
  if (!bj.clearBet(g)) return;
  render();
  glide(before);
  sfx.chip();
  save();
}
function rebuy() {
  if (running || !bj.broke(g)) return;
  tally.rebuys++;
  g.bank += bj.START_BANK;
  g.bet = 25;
  note = "";
  render();
  sfx.chip();
  sfx.chip(0.12);
  save();
  focusMove();
}
function hint() {
  const advice = bj.advise(g);
  if (!advice || running) return;
  suggested = { hit: "hit", stand: "stand", double: "double", split: "split", surrender: "surrender", decline: "no-insurance" }[advice.action];
  note = `<b>Hint:</b> ${advice.why}`;
  say(advice.why);
  render();
  $(suggested)?.focus({ preventScroll: true });
}

$("rack").addEventListener("click", (e) => {
  const b = e.target.closest("[data-chip]");
  if (b && !b.disabled) addChip(Number(b.dataset.chip));
});
$("clear").addEventListener("click", clearBet);
$("deal").addEventListener("click", deal);
$("rebuy").addEventListener("click", rebuy);
$("take-insurance").addEventListener("click", () => act((t) => bj.insure(t, true)) && sfx.chip());
$("no-insurance").addEventListener("click", () => act((t) => bj.insure(t, false)));
$("hit").addEventListener("click", () => act(bj.hit));
$("stand").addEventListener("click", () => act(bj.stand));
$("double").addEventListener("click", () => act(bj.double) && sfx.chip());
$("split").addEventListener("click", () => act(bj.split) && sfx.chip());
$("surrender").addEventListener("click", () => act(bj.surrender));
$("hint").addEventListener("click", hint);
// Tapping the felt while cards are moving hurries the dealer along.
board.addEventListener("pointerdown", (e) => {
  if (running && !e.target.closest("button")) hurry = true;
});

// ---- Setup panel ---------------------------------------------------------
function recordLine() {
  if (!tally.rounds) return "";
  const parts = [
    `<span><b>${tally.rounds.toLocaleString()}</b> rounds</span>`,
    `<span><b>${tally.won.toLocaleString()}</b> hands won (${Math.round((tally.won / Math.max(1, tally.hands)) * 100)}%)</span>`,
    `<span><b>${tally.blackjacks.toLocaleString()}</b> blackjacks</span>`,
    `<span><b>${money(Math.floor(tally.peak))}</b> best bank</span>`,
  ];
  if (tally.rebuys) parts.push(`<span><b>${tally.rebuys}</b> rebuys</span>`);
  return parts.join("");
}
function openPanel() {
  overlayOpen = true;
  showDeckLocks();
  $("record").innerHTML = recordLine();
  $("record").hidden = !tally.rounds;
  $("seat").textContent = firstVisit && !tally.rounds ? "Take a seat ↗" : "Back to the table ↗";
  $("overlay").hidden = false;
  $("seat").focus({ preventScroll: true });
}
function closePanel() {
  overlayOpen = false;
  $("overlay").hidden = true;
  render();
  focusMove();
}
$("menu").addEventListener("click", () => (overlayOpen ? closePanel() : openPanel()));
$("seat").addEventListener("click", () => {
  tone(620);
  closePanel();
});

// ---- Keyboard ------------------------------------------------------------
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (overlayOpen) {
    if (e.key === "Escape") closePanel();
    return;
  }
  if (running) {
    hurry = true;
    return;
  }
  const k = e.key.toLowerCase(),
    onButton = e.target?.tagName === "BUTTON";
  const press = (id) => {
    const b = $(id);
    if (b.hidden || b.disabled) return;
    e.preventDefault();
    b.click();
  };
  if ((k === " " || k === "enter") && !onButton) press(bj.broke(g) ? "rebuy" : "deal");
  else if (k === "h") press("hit");
  else if (k === "s") press("stand");
  else if (k === "d") press("double");
  else if (k === "p") press("split");
  else if (k === "r") press("surrender");
  else if (k === "y" || k === "i") press("take-insurance");
  else if (k === "n") press("no-insurance");
  else if (k === "c" || k === "backspace") press("clear");
  else if (k === "?" || k === "/") press("hint");
  else if ("1234".includes(k) && k) {
    const b = $("rack").querySelectorAll("[data-chip]")[Number(k) - 1];
    if (b && !b.disabled) {
      e.preventDefault();
      addChip(Number(b.dataset.chip));
    }
  }
});

if (typeof ResizeObserver === "function") {
  let width = 0;
  new ResizeObserver(() => {
    const now = board.clientWidth;
    if (Math.abs(now - width) > 2) {
      width = now;
      fitSpots();
    }
  }).observe(board);
}

render();
if (firstVisit) openPanel();
// A round interrupted by a reload carries on where it stopped.
if (!bj.needsInput(g)) run();
