import * as cr from "./engine.mjs?v=craps";

const $ = (id) => document.getElementById(id);
const stage = $("stage"),
  board = $("board"),
  actions = $("actions"),
  stats = $("stats");
// Full screen keeps the score and the actions inside the stage, as in Blackjack.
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
const tally = { rolls: 0, points: 0, sevenOuts: 0, longest: 0, bestRoll: 0, rebuys: 0, peak: 0 };
try {
  Object.assign(tally, JSON.parse(store.get("craps-stats")) || {});
} catch {}
let g = null;
try {
  const saved = JSON.parse(store.get("craps-table"));
  if (cr.valid(saved)) g = { ...cr.newTable(), ...saved };
} catch {}
const firstVisit = !g;
g ??= cr.newTable();
const worth = () => g.bank + cr.onTable(g);
function save() {
  store.set("craps-table", JSON.stringify(g));
  store.set("craps-stats", JSON.stringify(tally));
  if (tally.peak) store.set("craps-best-bank", String(Math.floor(tally.peak)));
}

// ---- Dice sets: unlocked by a big enough bank here or in Blackjack --------
const DICE = ["casino", "ivory", "onyx", "gold"],
  DICE_NAMES = { casino: "Casino", ivory: "Ivory", onyx: "Onyx", gold: "Gold" },
  BANK_UNLOCK = { ivory: 2000, onyx: 3500, gold: 5000 };
const blackjackBest = () => Number(store.get("blackjack-best-bank")) || 0;
const diceOpen = (set) => !BANK_UNLOCK[set] || Math.max(tally.peak, blackjackBest()) >= BANK_UNLOCK[set];
const lockText = (set) => `Build your bank to ${money(BANK_UNLOCK[set])}, here or in Blackjack, to roll the ${DICE_NAMES[set]} dice.`;
const diceButtons = () => [...$("dice-choices").querySelectorAll("[data-dice]")];
function showDiceLocks() {
  for (const b of diceButtons()) {
    const set = b.dataset.dice;
    if (!BANK_UNLOCK[set]) continue;
    const locked = !diceOpen(set);
    b.classList.toggle("locked", locked);
    b.dataset.tip = locked ? `Locked. ${lockText(set)}` : "";
    b.setAttribute("aria-disabled", String(locked));
    b.setAttribute("aria-label", locked ? `${DICE_NAMES[set]} dice, locked` : `${DICE_NAMES[set]} dice`);
  }
}
function chooseDice(set, remember = true) {
  if (!DICE.includes(set)) return;
  const b = diceButtons().find((el) => el.dataset.dice === set);
  if (!diceOpen(set)) {
    say(lockText(set));
    tone(250);
    for (const other of diceButtons()) other.classList.remove("tip-open");
    b?.classList.add("tip-open");
    setTimeout(() => b?.classList.remove("tip-open"), 3500);
    return;
  }
  stage.dataset.dice = set;
  for (const el of diceButtons()) {
    const on = el.dataset.dice === set;
    el.setAttribute("aria-checked", String(on));
    el.tabIndex = on ? 0 : -1;
  }
  if (remember) store.set("craps-dice", set);
}

// ---- Sound: Kenney's casino dice and chips, plus synthesized chimes -------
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
const SOUNDS = {
  shake: { files: ["shake-1", "shake-2", "shake-3"], level: 0.5 },
  throw: { files: ["throw-1", "throw-2", "throw-3"], level: 0.75 },
  chip: { files: ["chip-1", "chip-2", "chip-3"], level: 0.45 },
};
const soundData = {},
  soundBuffers = {};
if (typeof fetch === "function")
  for (const { files } of Object.values(SOUNDS))
    for (const file of files)
      soundData[file] = fetch(`sounds/${file}.mp3?v=kenney-casino`)
        .then((r) => (r.ok ? r.arrayBuffer() : null))
        .catch(() => null);
const buffer = (file) =>
  (soundBuffers[file] ??= Promise.resolve(soundData[file])
    .then((data) => data && context().decodeAudioData(data.slice(0)))
    .catch(() => null));
document.addEventListener(
  "pointerdown",
  () => {
    try {
      for (const file of Object.keys(soundData)) buffer(file);
    } catch {}
  },
  { once: true, capture: true },
);
function play(kind, at = 0, length = 0) {
  try {
    const { files, level } = SOUNDS[kind],
      file = files[Math.floor(Math.random() * files.length)],
      a = context(),
      when = a.currentTime + at;
    buffer(file).then((data) => {
      if (!data) return;
      const src = a.createBufferSource(),
        gain = a.createGain(),
        start = Math.max(when, a.currentTime);
      src.buffer = data;
      src.playbackRate.value = 1 + (Math.random() - 0.5) * 0.08;
      gain.gain.setValueAtTime(level, start);
      if (length) gain.gain.linearRampToValueAtTime(0, start + length);
      src.connect(gain).connect(a.destination);
      src.start(start);
    });
  } catch {}
}
const sfx = {
  shake: (at, length) => play("shake", at, length),
  throw: (at) => play("throw", at),
  chip: (at) => play("chip", at),
  win: () => [660, 880, 1046].forEach((f, i) => tone(f, i * 0.11)),
  big: () => [660, 880, 1046, 1318, 1568].forEach((f, i) => tone(f, i * 0.09, 0.14)),
  lose: () => tone(220, 0, 0.18, 0.04),
};

// ---- The layout -----------------------------------------------------------
const PIPS = {
  1: [[50, 50]],
  2: [[27, 27], [73, 73]],
  3: [[27, 27], [50, 50], [73, 73]],
  4: [[27, 27], [73, 27], [27, 73], [73, 73]],
  5: [[27, 27], [73, 27], [50, 50], [27, 73], [73, 73]],
  6: [[27, 27], [73, 27], [27, 50], [73, 50], [27, 73], [73, 73]],
};
const miniDie = (v, x) =>
  `<rect x="${x + 1}" y="1" width="22" height="22" rx="5"/>` +
  PIPS[v].map(([px, py]) => `<circle cx="${x + 1 + (px / 100) * 22}" cy="${1 + (py / 100) * 22}" r="2.6"/>`).join("");
const pair = (a, b) => `<svg class="mini-dice" viewBox="0 0 52 24" aria-hidden="true">${miniDie(a, 0)}${miniDie(b, 28)}</svg>`;
const NUMBER_WORD = { 4: "4", 5: "5", 6: "SIX", 8: "8", 9: "NINE", 10: "10" };

// Each spot on the felt: which bets it shows, and which one a chip adds to.
const SPOTS = {};
const spot = (id, keys, add, html, cls = id) => (SPOTS[id] = { id, keys, add, html, cls });
spot("pass", ["pass"], "pass", `<span class="print big">PASS LINE</span>`);
spot("passOdds", ["passOdds"], "passOdds", `<span class="print">ODDS</span>`, "odds pass-odds");
spot("dontPass", ["dontPass"], "dontPass", `<span class="print">DON'T PASS BAR</span>${pair(6, 6)}`, "bar dont-pass");
spot("dontPassOdds", ["dontPassOdds"], "dontPassOdds", `<span class="print">LAY</span>`, "odds lay-odds");
spot("dontCome", ["dontCome"], "dontCome", `<span class="print">DON'T COME BAR</span>${pair(6, 6)}`, "bar dont-come");
spot("come", ["come"], "come", `<span class="print huge">COME</span>`);
spot(
  "field",
  ["field"],
  "field",
  `<span class="print big">FIELD</span><span class="field-nums"><i class="ring">2<small>DOUBLE</small></i>3 · 4 · 9 · 10 · 11<i class="ring">12<small>TRIPLE</small></i></span>`,
);
for (const n of cr.POINTS) {
  spot(`dc${n}`, [`dontCome${n}`, `dontCome${n}Odds`], `dontCome${n}Odds`, `<span class="print tiny">DON'T COME</span>`, "strip dc-strip");
  spot(`place${n}`, [`place${n}`], `place${n}`, `<span class="number">${NUMBER_WORD[n]}</span>`, "place");
  spot(`c${n}`, [`come${n}`, `come${n}Odds`], `come${n}Odds`, `<span class="print tiny">COME</span>`, "strip come-strip");
}
for (const [n, a] of [
  [6, 3],
  [10, 5],
  [8, 4],
  [4, 2],
])
  spot(`hard${n}`, [`hard${n}`], `hard${n}`, `${pair(a, a)}<span class="pays">${n === 4 || n === 10 ? "7" : "9"} to 1</span>`, "prop hard");
spot("any7", ["any7"], "any7", `<span class="print">ANY SEVEN</span><span class="pays">4 to 1</span>`, "prop wide seven");
spot("two", ["two"], "two", `${pair(1, 1)}<span class="pays">30 to 1</span>`, "prop");
spot("three", ["three"], "three", `${pair(1, 2)}<span class="pays">15 to 1</span>`, "prop");
spot("eleven", ["eleven"], "eleven", `${pair(5, 6)}<span class="pays">15 to 1</span>`, "prop");
spot("twelve", ["twelve"], "twelve", `${pair(6, 6)}<span class="pays">30 to 1</span>`, "prop");
spot("anyCraps", ["anyCraps"], "anyCraps", `<span class="print">ANY CRAPS</span><span class="pays">7 to 1</span>`, "prop wide craps");
const SPOT_OF = {};
for (const s of Object.values(SPOTS)) for (const k of s.keys) SPOT_OF[k] = s.id;

const button = (id) => {
  const s = SPOTS[id];
  return `<button class="spot ${s.cls}" type="button" data-spot="${id}"><span class="label">${s.html}</span><span class="stacks"></span></button>`;
};
$("layout").innerHTML = `<div class="main">
  <div class="boxes"><div class="puck-home" id="puck-home"></div>${cr.POINTS.map(
    (n) => `<div class="box" data-n="${n}">${button(`dc${n}`)}${button(`place${n}`)}${button(`c${n}`)}</div>`,
  ).join("")}</div>
  ${button("come")}
  ${button("field")}
  <div class="dont-row">${button("dontCome")}${button("dontPass")}${button("dontPassOdds")}</div>
  <div class="pass-row">${button("pass")}${button("passOdds")}</div>
</div>
<div class="side">
  <div class="dice-zone" id="dice-zone"><div class="wall" aria-hidden="true"></div><ol class="history" id="history" aria-label="Recent rolls"></ol><div class="dice" id="dice"></div><p class="call" id="call" aria-hidden="true"></p></div>
  <div class="props"><span class="props-title">HARDWAYS</span><div class="hardways">${[6, 10, 8, 4].map((n) => button(`hard${n}`)).join("")}</div>${button("any7")}<div class="horn">${["two", "three", "eleven", "twelve"].map(button).join("")}</div>${button("anyCraps")}</div>
</div>`;
const spotEl = (id) => board.querySelector(`[data-spot="${id}"]`);

// The dice: two cubes, with the faces opposite each other adding to 7.
const FACE_TURN = { 1: [0, 0], 6: [0, 180], 3: [0, -90], 4: [0, 90], 2: [-90, 0], 5: [90, 0] };
const FACES = { front: 1, back: 6, right: 3, left: 4, top: 2, bottom: 5 };
$("dice").innerHTML = [0, 1]
  .map(
    (i) =>
      `<div class="die-wrap" data-die="${i}"><div class="die">${Object.entries(FACES)
        .map(
          ([side, v]) =>
            `<span class="face ${side}${v === 1 ? " one" : ""}">${PIPS[v].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join("")}</span>`,
        )
        .join("")}</div></div>`,
  )
  .join("");
const TILT = "rotateX(-16deg) rotateY(14deg)";
let poses = [
  { x: 36, y: 54, z: -18 },
  { x: 64, y: 49, z: 23 },
];
const dieTransform = (v, z, spinX = 0, spinY = 0) =>
  `${TILT} rotateZ(${z}deg) rotateX(${FACE_TURN[v][0] + spinX}deg) rotateY(${FACE_TURN[v][1] + spinY}deg)`;
function placeDice() {
  const shown = g.dice ?? [6, 1];
  $("dice").querySelectorAll(".die-wrap").forEach((wrap, i) => {
    wrap.style.left = `${poses[i].x}%`;
    wrap.style.top = `${poses[i].y}%`;
    wrap.firstElementChild.style.transform = dieTransform(shown[i], poses[i].z);
  });
  $("dice").setAttribute("aria-label", g.dice ? `Dice: ${g.dice[0]} and ${g.dice[1]}` : "Dice");
}

// ---- Drawing --------------------------------------------------------------
const CHIP_VALUES = [500, 100, 25, 5, 1];
function chipsFor(amount, max = 9) {
  const out = [];
  let left = Math.floor(amount);
  for (const v of CHIP_VALUES)
    while (left >= v && out.length < max) {
      out.push(v);
      left -= v;
    }
  return out.reverse();
}
const chipStack = (amount, attrs = "") =>
  `<span class="stack"${attrs}>${chipsFor(amount)
    .map((v, k) => `<span class="chip c${v}" style="--k:${k}"><b>${v}</b></span>`)
    .join("")}</span>`;

let selected = Number(store.get("craps-chip")) || 5,
  hovering = null,
  suggested = null,
  running = false,
  overlayOpen = false,
  note = "";
if (!cr.CHIPS.includes(selected)) selected = 5;
const undo = [];

function render() {
  for (const s of Object.values(SPOTS)) {
    const el = spotEl(s.id),
      shown = s.keys.filter((k) => g.bets[k]);
    el.querySelector(".stacks").innerHTML = shown
      .map(
        (k) =>
          `<span class="bet${/Odds$/.test(k) ? " odds-bet" : ""}" data-key="bet-${k}" data-bet="${k}">${chipStack(g.bets[k])}<span class="amt">${money(g.bets[k])}</span></span>`,
      )
      .join("");
    const room = cr.room(g, s.add);
    el.classList.toggle("closed", !room && !shown.length);
    el.classList.toggle("has-bet", shown.length > 0);
    el.classList.toggle("suggest", suggested === s.id);
    el.setAttribute("aria-label", spotLabel(s, shown));
  }
  // The puck: OFF in its corner, ON over the point.
  const puck = `<span class="puck${g.point ? " on" : ""}" data-key="puck">${g.point ? "ON" : "OFF"}</span>`;
  for (const old of board.querySelectorAll(".puck")) old.remove();
  (g.point ? board.querySelector(`.box[data-n="${g.point}"]`) : $("puck-home")).insertAdjacentHTML("beforeend", puck);
  for (const box of board.querySelectorAll(".box")) box.classList.toggle("point", Number(box.dataset.n) === g.point);

  $("history").innerHTML = g.history
    .slice(-10)
    .map((s) => `<li class="${s === 7 ? "seven" : cr.POINTS.includes(s) ? "" : "craps"}">${s}</li>`)
    .join("");

  // Stats.
  $("bank").textContent = money(g.bank);
  $("table-total").textContent = money(cr.onTable(g));
  $("point").textContent = g.point ? String(g.point) : "OFF";
  $("best").textContent = `BEST BANK ${tally.peak ? money(Math.floor(tally.peak)) : "—"}`;

  // The rack and the moves.
  for (const b of $("rack").querySelectorAll("[data-chip]")) {
    const v = Number(b.dataset.chip);
    b.setAttribute("aria-pressed", String(v === selected));
    b.classList.toggle("selected", v === selected);
    b.disabled = running || v > g.bank;
  }
  const out = cr.onTable(g) === 0 && g.bank < cr.MIN_LINE;
  const show = (id, on, enabled = true) => {
    $(id).hidden = !on;
    $(id).disabled = !enabled || running;
    $(id).classList.toggle("suggest", on && suggested === id);
  };
  const rebet = cr.rebetCost(g);
  show("undo", !out, undo.length > 0);
  show("clear", !out, Object.keys(g.bets).some((k) => cr.canRemove(g, k)));
  show("rebet", !out && rebet > 0 && rebet <= g.bank);
  $("rebet").textContent = `Rebet ${money(rebet)}`;
  show("roll", !out, cr.canRoll(g));
  show("rebuy", out);
  $("hint").disabled = running || out;
  $("prompt").innerHTML = prompt();
}
function spotLabel(s, shown) {
  const b = cr.BETS[s.add],
    on = shown.map((k) => `${money(g.bets[k])} on ${cr.BETS[k].name}`).join(", ");
  return `${b.name}, pays ${b.pays}${on ? `. ${on}` : ""}`;
}
function prompt() {
  if (hovering) {
    const s = SPOTS[hovering],
      b = cr.BETS[s.add],
      room = cr.room(g, s.add),
      shown = s.keys.filter((k) => g.bets[k]).map((k) => `${money(g.bets[k])} on ${cr.BETS[k].name}`);
    const why = room ? "" : ` <span class="dim">${cr.refusal(g, s.add, selected)}</span>`;
    return `<b>${b.name}</b> pays ${b.pays} · house edge ${b.edge}%${shown.length ? ` · ${shown.join(", ")}` : ""}${why}`;
  }
  if (note) return note;
  if (running) return "Dice are out…";
  if (cr.onTable(g) === 0 && g.bank < cr.MIN_LINE) return "You're out of chips. Rebuy to keep playing.";
  const short = cr.short(g);
  if (short) return `<b>${cr.BETS[short].name}</b> needs at least ${money(cr.BETS[short].min)} to roll.`;
  if (!g.point)
    return g.bets.pass || g.bets.dontPass
      ? "Coming out! <b>Roll</b> when you're ready."
      : "Coming out. Pick a chip, then bet the <b>Pass Line</b> to get started.";
  const odds = g.bets.pass && cr.room(g, "passOdds") ? " Odds behind the line pay true odds." : "";
  return `The point is <b>${g.point}</b>. ${g.bets.dontPass && !g.bets.pass ? "A 7 first wins for the don't." : `Roll a ${g.point} before a 7.`}${odds}`;
}
function say(text) {
  $("message").textContent = text;
}

// ---- Motion ---------------------------------------------------------------
const FLIGHT = 420;
const rectOf = (el) => el?.getBoundingClientRect?.() ?? null;
function snapshot() {
  const seen = new Map();
  for (const el of board.querySelectorAll("[data-key]"))
    seen.set(el.dataset.key, { rect: el.getBoundingClientRect(), html: el.outerHTML, bet: el.dataset.bet });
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
const centre = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
// Fly a copy of some markup through points on the page, then drop it.
function fly(html, path, { delay = 0, duration = FLIGHT + 120, fade = true, size = null } = {}) {
  if (reduced() || !board.animate || path.some((r) => !r)) return;
  const layer = ghostLayer(),
    base = layer.getBoundingClientRect(),
    holder = document.createElement("div");
  holder.innerHTML = html;
  const el = holder.firstElementChild;
  el.removeAttribute("data-key");
  el.classList.add("ghost");
  el.style.setProperty("--chip", `${size ?? (path[0].width || chipSize())}px`);
  layer.append(el);
  const box = el.getBoundingClientRect(),
    start = centre(path[0]);
  el.style.left = `${start.x - base.left - box.width / 2}px`;
  el.style.top = `${start.y - base.top - box.height / 2}px`;
  const frames = path.map((r, i) => {
    const c = centre(r);
    return {
      transform: `translate(${c.x - start.x}px, ${c.y - start.y}px)`,
      opacity: fade && i === path.length - 1 ? 0 : 1,
      offset: path.length > 2 && i === 1 ? 0.45 : undefined,
    };
  });
  if (path.length > 2) frames.splice(2, 0, { ...frames[1], offset: 0.62 });
  el.animate(frames, { duration, delay, easing: "cubic-bezier(.4,0,.2,1)", fill: "both" }).finished.then(
    () => el.remove(),
    () => el.remove(),
  );
}
function badge(text, cls, near, delay = 0) {
  if (!near) return;
  const layer = ghostLayer(),
    base = layer.getBoundingClientRect(),
    el = document.createElement("span"),
    c = centre(near);
  el.className = `badge ${cls}`;
  el.textContent = text;
  el.style.left = `${c.x - base.left}px`;
  el.style.top = `${c.y - base.top}px`;
  el.style.animationDelay = `${delay}ms`;
  layer.append(el);
  setTimeout(() => el.remove(), 2300 + delay);
}
const chipSize = () => $("rack").querySelector(".chip")?.offsetWidth * 0.8 || 30;
const houseRect = () => rectOf($("dice-zone"));
function bankRect() {
  const r = rectOf($("bank")),
    s = rectOf(stage);
  return r && r.width && r.bottom > 0 && r.top < innerHeight ? r : s && { left: s.left + s.width / 2, top: s.bottom, width: 0, height: 0 };
}
function chipFrom(value) {
  return rectOf($("rack").querySelector(`[data-chip="${value}"]`));
}
// After a redraw, chips that appeared fly in from the rack (or from where
// a come bet stood), and chips that left fly back to the rack.
function glide(before, { moved = {}, gone = "rack" } = {}) {
  if (reduced() || !board.animate) return;
  const present = new Set();
  for (const el of board.querySelectorAll("[data-key]")) {
    const key = el.dataset.key;
    present.add(key);
    const was = before.get(key) ?? before.get(moved[key]),
      now = el.getBoundingClientRect();
    const from = was?.rect ?? (key.startsWith("bet-") ? chipFrom(selected) : null);
    if (!from) continue;
    const dx = from.left + from.width / 2 - (now.left + now.width / 2),
      dy = from.top + from.height / 2 - (now.top + now.height / 2);
    if (Math.abs(dx) + Math.abs(dy) < 1) continue;
    el.animate([{ transform: `translate(${dx}px, ${dy}px)`, zIndex: 30 }, { transform: "none", zIndex: 30 }], {
      duration: FLIGHT,
      easing: "cubic-bezier(.2,.7,.3,1)",
    });
  }
  if (gone)
    for (const [key, was] of before)
      if (!present.has(key) && key.startsWith("bet-") && !Object.values(moved).includes(key))
        fly(was.html, [was.rect, gone === "rack" ? chipFrom(selected) ?? bankRect() : bankRect()]);
}

// ---- Betting --------------------------------------------------------------
function placeChip(id, value = selected) {
  if (running || overlayOpen) return;
  const key = SPOTS[id].add,
    why = cr.refusal(g, key, value);
  if (why) {
    note = why;
    tone(250);
    say(why);
    render();
    return;
  }
  const before = snapshot();
  cr.addBet(g, key, value);
  undo.push({ key, amount: value });
  note = "";
  suggested = null;
  render();
  glide(before);
  sfx.chip();
  save();
}
function takeChip(id, value = selected) {
  if (running || overlayOpen) return;
  const s = SPOTS[id],
    key = [...s.keys].reverse().find((k) => cr.canRemove(g, k));
  if (!key) {
    if (s.keys.some((k) => g.bets[k])) {
      note = `${cr.BETS[s.keys.find((k) => g.bets[k])].name} is a contract bet: it stays until it's decided.`;
      tone(250);
      render();
    }
    return;
  }
  const before = snapshot();
  cr.removeBet(g, key, value);
  note = "";
  render();
  glide(before);
  sfx.chip();
  save();
}
function undoChip() {
  if (running) return;
  while (undo.length) {
    const { key, amount } = undo.pop();
    if (!cr.canRemove(g, key)) continue;
    const before = snapshot();
    cr.removeBet(g, key, amount);
    note = "";
    render();
    glide(before);
    sfx.chip();
    save();
    return;
  }
  render();
}
function clearAll() {
  if (running) return;
  const before = snapshot();
  if (!cr.clearBets(g)) return;
  undo.length = 0;
  note = "";
  render();
  glide(before);
  sfx.chip();
  sfx.chip(0.06);
  save();
}
function rebet() {
  if (running) return;
  const before = snapshot();
  const lost = { ...g.lost };
  if (!cr.rebet(g)) return;
  for (const [key, amount] of Object.entries(lost)) if (g.bets[key] === amount) undo.push({ key, amount });
  note = "";
  render();
  glide(before);
  sfx.chip();
  sfx.chip(0.08);
  save();
}
function rebuy() {
  if (running || cr.onTable(g) > 0 || g.bank >= cr.MIN_LINE) return;
  tally.rebuys++;
  g.bank = cr.START_BANK + g.bank;
  g.lost = {};
  note = "";
  render();
  sfx.chip();
  sfx.chip(0.12);
  save();
  focusMove();
}
function selectChip(value) {
  if (!cr.CHIPS.includes(value)) return;
  selected = value;
  store.set("craps-chip", String(value));
  render();
  tone(520 + cr.CHIPS.indexOf(value) * 60, 0, 0.06, 0.03);
}

// ---- Rolling --------------------------------------------------------------
let hurry = false;
const pace = (ms) => (hurry || reduced() ? Math.min(ms, 90) : ms);
const live = new Set();
function track(animation) {
  live.add(animation);
  animation.finished.then(
    () => live.delete(animation),
    () => live.delete(animation),
  );
  return animation;
}
function hurryUp() {
  hurry = true;
  for (const a of live) a.finish();
}
async function throwDice(dice) {
  const zone = $("dice"),
    wraps = [...zone.querySelectorAll(".die-wrap")],
    spread = () => (Math.random() - 0.5) * 2;
  poses = [
    { x: 34 + spread() * 7, y: 52 + spread() * 8, z: spread() * 40 },
    { x: 66 + spread() * 7, y: 50 + spread() * 8, z: spread() * 40 },
  ];
  placeDice();
  if (reduced() || !board.animate) return;
  const from = rectOf($("roll")),
    wall = rectOf(zone);
  if (!from || !wall) return;
  const duration = 1050;
  wraps.forEach((wrap, i) => {
    const now = wrap.getBoundingClientRect(),
      c = centre(now),
      start = centre(from),
      dx = start.x - c.x + (i ? 14 : -14),
      dy = start.y - c.y,
      hitY = wall.top + now.height * 0.6 - c.y,
      hitX = (i ? 1 : -1) * now.width * (0.4 + Math.random() * 0.5);
    track(
      wrap.animate(
        [
          { transform: `translate(${dx}px, ${dy}px) scale(1.5)`, opacity: 0 },
          { transform: `translate(${dx * 0.8}px, ${dy * 0.8}px) scale(1.55)`, opacity: 1, offset: 0.08 },
          { transform: `translate(${hitX}px, ${hitY}px) scale(1.12)`, offset: 0.48, easing: "ease-out" },
          { transform: `translate(${hitX * 0.4}px, ${hitY * 0.15}px) scale(1)`, offset: 0.7, easing: "ease-in" },
          { transform: `translate(${-hitX * 0.1}px, ${-hitY * 0.08}px) scale(1.04)`, offset: 0.84, easing: "ease-out" },
          { transform: "none" },
        ],
        { duration, delay: i * 40, easing: "linear", fill: "backwards" },
      ),
    );
    const die = wrap.firstElementChild,
      turns = () => (2 + Math.floor(Math.random() * 3)) * 360 * (Math.random() < 0.5 ? -1 : 1);
    track(
      die.animate(
        [
          { transform: dieTransform(dice[i], poses[i].z - 220, turns(), turns()) },
          { transform: dieTransform(dice[i], poses[i].z, 0, 0) },
        ],
        { duration: duration * 0.86, delay: i * 40, easing: "cubic-bezier(.15,.6,.3,1)", fill: "backwards" },
      ),
    );
  });
  sfx.throw(pace(duration * 0.44) / 1000);
  await Promise.all([...live].map((a) => a.finished.catch(() => {})));
}
async function rollDice() {
  if (running || !cr.canRoll(g)) return;
  running = true;
  hurry = false;
  note = "";
  suggested = null;
  $("call").className = "call";
  render();
  const before = snapshot(),
    worthBefore = worth(),
    shooter = g.handRolls;
  const r = cr.roll(g);
  undo.length = 0;
  save();
  sfx.shake(0, 0.5);
  await wait(pace(360));
  await throwDice(r.dice);
  running = false;
  settle(r, before, shooter, worthBefore);
  hurry = false;
  save();
  focusMove();
}
// Show what the roll did: the call, chips paid or taken, the puck moved.
function settle(r, before, shooter, worthBefore) {
  const moved = {};
  for (const x of r.results) if (x.outcome === "move") moved[`bet-${x.to}`] = `bet-${x.key}`;
  render();
  glide(before, { moved, gone: null });
  const house = houseRect(),
    bank = bankRect(),
    size = chipSize();
  let delay = 0;
  for (const x of r.results) {
    const was = before.get(`bet-${x.key}`),
      at = was?.rect ?? rectOf(spotEl(SPOT_OF[x.key]));
    if (x.outcome === "lose") {
      if (was) fly(was.html, [was.rect, house], { delay: 120 });
      badge(`−${money(x.stake).slice(1)}`, "lose", at, 80);
    } else if (x.outcome === "win") {
      const pay = chipStack(x.win);
      fly(pay, [house, at, bank], { delay: 200 + delay, duration: 1500, size });
      if (!x.stays && was) fly(was.html, [was.rect, bank], { delay: 900 + delay, duration: 700 });
      badge(`+${money(x.win).slice(1)}`, "win", at, 260 + delay);
      delay += 70;
    } else if (x.outcome === "off") {
      if (was) fly(was.html, [was.rect, bank], { delay: 300 });
      badge("OFF", "push", at, 200);
    } else if (x.outcome === "push") badge("PUSH", "push", at, 200);
  }

  // Bookkeeping.
  tally.rolls++;
  if (r.event === "made") tally.points++;
  if (r.event === "sevenOut") {
    tally.sevenOuts++;
    tally.longest = Math.max(tally.longest, shooter + 1);
  } else tally.longest = Math.max(tally.longest, g.handRolls);
  tally.bestRoll = Math.max(tally.bestRoll, r.net);
  const wasOpen = DICE.filter(diceOpen);
  tally.peak = Math.max(tally.peak || cr.START_BANK, worth());
  const unlocked = DICE.filter((d) => diceOpen(d) && !wasOpen.includes(d));

  // The stickman's call, and how the roll went for you.
  const call = cr.call(r),
    change = worth() - worthBefore;
  const big = r.event === "sevenOut" ? "SEVEN OUT" : r.event === "made" ? "WINNER!" : String(r.sum);
  $("call").innerHTML = `<b>${big}</b><span>${call.replace(/^Seven out!\s*/, "Line away.").replace(/^Winner! /, "")}</span>`;
  $("call").className = `call show ${r.event === "sevenOut" ? "out" : r.net > 0 ? "good" : ""}`;
  const result =
    r.net > 0 ? ` You win <b>${money(r.net)}</b>.` : r.net < 0 ? ` You lose <b>${money(-r.net)}</b>.` : r.results.some((x) => x.outcome === "move") ? "" : "";
  note = `<b>${call}</b>${result}`;
  if (unlocked.length) {
    showDiceLocks();
    note += ` You unlocked the <b>${unlocked.map((d) => DICE_NAMES[d]).join(" and ")}</b> dice! Choose them under Table &amp; dice.`;
  }
  say(note.replace(/<[^>]+>/g, ""));
  const bankEl = $("bank");
  bankEl.classList.remove("up", "down");
  if (change) {
    bankEl.classList.add(change > 0 ? "up" : "down");
    setTimeout(() => bankEl.classList.remove("up", "down"), 1600);
  }
  if (unlocked.length || r.net >= 100) sfx.big();
  else if (r.net > 0) sfx.win();
  else if (r.net < 0) sfx.lose();
  if (r.net > 0) sfx.chip(0.35);
  render();
}
function focusMove() {
  if (overlayOpen) return;
  const active = document.activeElement;
  if (active && active !== document.body && !active.hidden && !active.disabled) return;
  ["roll", "rebuy"]
    .map($)
    .find((b) => !b.hidden && !b.disabled)
    ?.focus({ preventScroll: true });
}
function hint() {
  if (running) return;
  const advice = cr.advise(g, selected);
  const id = advice.action === "roll" ? "roll" : SPOT_OF[advice.key];
  suggested = id;
  hovering = null;
  const how =
    advice.action === "add"
      ? ` Tap it to add a chip${advice.amount > selected ? `; up to ${money(advice.amount)} more` : ""}.`
      : advice.action === "remove"
        ? " Right-click it (or Shift-click) to take it down."
        : "";
  note = `<b>Hint:</b> ${advice.why}${how}`;
  say(advice.why);
  render();
  (advice.action === "roll" ? $("roll") : spotEl(id))?.focus({ preventScroll: true });
}

// ---- Input ------------------------------------------------------------------
board.addEventListener("click", (e) => {
  const s = e.target.closest("[data-spot]");
  if (!s) return;
  if (e.shiftKey || e.altKey) takeChip(s.dataset.spot);
  else placeChip(s.dataset.spot);
});
// A mouse click on the felt doesn't keep focus there, so Space still rolls;
// keyboard players can still Tab to a spot and press Enter or Space.
board.addEventListener("mousedown", (e) => {
  if (e.target.closest("[data-spot]")) e.preventDefault();
});
board.addEventListener("contextmenu", (e) => {
  const s = e.target.closest("[data-spot]");
  if (!s) return;
  e.preventDefault();
  takeChip(s.dataset.spot);
});
const hoverOn = (e) => {
  const s = e.target.closest?.("[data-spot]");
  const id = s?.dataset.spot ?? null;
  if (id === hovering) return;
  hovering = id;
  $("prompt").innerHTML = prompt();
};
board.addEventListener("pointerover", (e) => e.pointerType === "mouse" && hoverOn(e));
board.addEventListener("pointerleave", () => {
  hovering = null;
  $("prompt").innerHTML = prompt();
});
board.addEventListener("focusin", (e) => e.target.matches?.(":focus-visible") && hoverOn(e));
board.addEventListener("focusout", () => {
  hovering = null;
  $("prompt").innerHTML = prompt();
});
// Tapping the felt while the dice fly hurries them along.
board.addEventListener("pointerdown", (e) => {
  if (running && !e.target.closest("button")) hurryUp();
});
$("rack").addEventListener("click", (e) => {
  const b = e.target.closest("[data-chip]");
  if (b && !b.disabled) selectChip(Number(b.dataset.chip));
});
$("undo").addEventListener("click", undoChip);
$("clear").addEventListener("click", clearAll);
$("rebet").addEventListener("click", rebet);
$("roll").addEventListener("click", rollDice);
$("rebuy").addEventListener("click", rebuy);
$("hint").addEventListener("click", hint);

// ---- Setup panel ------------------------------------------------------------
function recordLine() {
  if (!tally.rolls) return "";
  const parts = [
    `<span><b>${tally.rolls.toLocaleString()}</b> rolls</span>`,
    `<span><b>${tally.points.toLocaleString()}</b> points made</span>`,
    `<span><b>${tally.longest}</b> rolls in your longest hand</span>`,
    `<span><b>${money(Math.floor(tally.peak))}</b> best bank</span>`,
  ];
  if (tally.bestRoll > 0) parts.push(`<span><b>${money(tally.bestRoll)}</b> best roll</span>`);
  if (tally.rebuys) parts.push(`<span><b>${tally.rebuys}</b> rebuys</span>`);
  return parts.join("");
}
function openPanel() {
  overlayOpen = true;
  showDiceLocks();
  $("record").innerHTML = recordLine();
  $("record").hidden = !tally.rolls;
  $("seat").textContent = firstVisit && !tally.rolls ? "Step up to the table ↗" : "Back to the table ↗";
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
for (const el of document.querySelectorAll("[data-face]")) {
  el.innerHTML = PIPS[el.dataset.face].map(([x, y]) => `<i style="left:${x}%;top:${y}%"></i>`).join("");
}
showDiceLocks();
{
  const saved = store.get("craps-dice");
  chooseDice(DICE.includes(saved) && diceOpen(saved) ? saved : "casino", false);
}
$("dice-choices").addEventListener("click", (e) => {
  const b = e.target.closest("[data-dice]");
  if (!b) return;
  const open = diceOpen(b.dataset.dice);
  chooseDice(b.dataset.dice);
  if (open) tone(620);
});
$("dice-choices").addEventListener("keydown", (e) => {
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const open = DICE.filter(diceOpen),
    next = open[(open.indexOf(stage.dataset.dice) + step + open.length) % open.length];
  chooseDice(next);
  diceButtons()
    .find((b) => b.dataset.dice === next)
    ?.focus();
});

// ---- Keyboard ---------------------------------------------------------------
document.addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (overlayOpen) {
    if (e.key === "Escape") closePanel();
    return;
  }
  if (running) {
    hurryUp();
    return;
  }
  const k = e.key.toLowerCase(),
    onButton = e.target?.tagName === "BUTTON",
    onSpot = e.target?.closest?.("[data-spot]");
  const press = (id) => {
    const b = $(id);
    if (b.hidden || b.disabled) return;
    e.preventDefault();
    b.click();
  };
  if (onSpot && (k === "delete" || k === "backspace" || k === "-")) {
    e.preventDefault();
    takeChip(onSpot.dataset.spot);
  } else if (onSpot && (k === "+" || k === "=")) {
    e.preventDefault();
    placeChip(onSpot.dataset.spot);
  } else if ((k === " " || k === "enter") && !onButton) press(cr.onTable(g) === 0 && g.bank < cr.MIN_LINE ? "rebuy" : "roll");
  else if (k === "r") press("roll");
  else if (k === "u" || k === "backspace") press("undo");
  else if (k === "c") press("clear");
  else if (k === "b") press("rebet");
  else if (k === "?" || k === "/") press("hint");
  else if ("12345".includes(k) && k) {
    e.preventDefault();
    selectChip(cr.CHIPS[Number(k) - 1]);
  }
});

placeDice();
render();
if (g.dice) {
  $("call").innerHTML = `<b>${g.dice[0] + g.dice[1]}</b><span>Last roll</span>`;
  $("call").className = "call show quiet";
}
if (firstVisit) openPanel();
