import {
  createGame,
  step,
  current,
  maxPower,
  adjust,
  fire,
  cycleWeapon,
  selectWeapon,
  buy,
  sell,
  finishShopping,
  nextRound,
  defenseDone,
  battery,
  energize,
  moveTank,
  retreat,
  standings,
  W,
  H,
} from "./model.mjs?v=talking-tanks";
import {
  ITEMS,
  WEAPONS,
  CATALOG,
  SHIELDS,
  GUIDES,
  BRAIN_DESCRIPTIONS,
  TANK_TYPES,
  COLORS,
} from "./catalog.mjs?v=talking-tanks";
import { render, tank as drawTank } from "./art.mjs?v=talking-tanks";
import { ArtilleryAudio } from "./audio.mjs?v=talking-tanks";
import { highScore } from "../high-scores.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  audio = new ArtilleryAudio(),
  keys = new Set();
let g = null,
  preview = createGame({
    players: 4,
    seed: 4917,
    rounds: 10,
    landscape: "desert",
  }),
  lastTime = null,
  accumulator = 0,
  panelMode = "setup",
  category = "Weapons",
  lastPhase = "",
  lastActive = -1,
  moveMode = false,
  moveElapsed = 0,
  speed = 1,
  autoFast = true,
  inventoryKey = "",
  returnPanel = "",
  lastPowerLimit = -1,
  selectedTanks = Array(10).fill("battle");
preview.tanks.forEach((t, i) => {
  t.name = ["You", "CPU 1", "CPU 2", "CPU 3"][i];
  t.power = 520;
});
const best = highScore(
  "scorched-earth-best",
  (v) => ($("best").textContent = `BEST ${v.toLocaleString()}`),
);
const money = (v) => "$" + Math.floor(v).toLocaleString();
const manager = () =>
  g ? (g.phase === "defense" ? g.tanks[g.defender] : current(g)) : null;
function drawPowerLimit(limit) {
  const slider = $("power"),
    width = slider.getBoundingClientRect().width;
  if (!width) return false;
  // The thumb's center travels between its two 8px insets, not the edges.
  const stop = 8 + (width - 16) * (limit / 1000);
  slider.style.background = `linear-gradient(to right, #477d7c 0 ${stop}px, #bd514c ${stop}px 100%)`;
  return true;
}
const humanAim = () =>
  !!g && !g.paused && g.phase === "aim" && current(g).human;
const humanManage = () =>
  !!g && !g.paused && ["aim", "defense"].includes(g.phase) && manager().human;
const spectatorsOnly = () =>
  !!g &&
  ["aim", "flight", "settle"].includes(g.phase) &&
  !g.tanks.some((t) => t.human && t.alive);
const playbackRate = () =>
  !g || !["aim", "flight", "settle"].includes(g.phase)
    ? 1
    : autoFast && spectatorsOnly()
      ? 16
      : speed;
function savePlayback() {
  try {
    localStorage.setItem(
      "scorched-earth-playback",
      JSON.stringify({ speed, autoFast }),
    );
  } catch {}
}
function options(node, values, value) {
  node.innerHTML = values
    .map(([id, label]) => `<option value="${id}">${label}</option>`)
    .join("");
  node.value = String(value);
}
function hidePanels() {
  for (const id of ["setup", "shop", "results", "help", "confirmation"])
    $(id).hidden = true;
  $("secondary").hidden = true;
  $("panel-hint").hidden = false;
}
function openPanel(mode) {
  panelMode = mode;
  hidePanels();
  $("overlay").hidden = false;
  $("overlay").classList.toggle("wide", mode !== "setup");
  $("panel-intro").hidden = false;
  if (mode === "setup") {
    $("status").textContent =
      "Set angle and power. Watch the wind. Leave no tank standing.";
    $("setup").hidden = false;
    $("eyebrow").textContent = "THE MOTHER OF ALL GAMES · REIMAGINED";
    $("panel-title").innerHTML = "Scorched<br>Earth<span>.</span>";
    $("panel-intro").innerHTML =
      "One mountain range. An outrageous arsenal.<br>Only one tank left standing.";
    $("start").textContent = "Start battle ↗";
    $("panel-hint").textContent =
      "Classic sequential turns · 2–10 tanks · Local multiplayer";
  }
  if (mode === "shop") {
    const t = g.tanks[g.shopIndex];
    $("shop").hidden = false;
    $("eyebrow").textContent = g.round
      ? `ROUND ${g.round} COMPLETE · ARMORY`
      : "BEFORE THE FIRST SHOT";
    $("panel-title").textContent = `${t.name} · resupply`;
    $("panel-intro").textContent =
      "Choose your weapons. Keep something in reserve.";
    $("start").textContent = g.tanks.some((o) => o.human && o.id > t.id)
      ? "Next player →"
      : `Begin round ${g.round + 1} ↗`;
    $("panel-hint").textContent =
      "Baby Missiles are always unlimited. All purchases are in-game cash.";
    renderShop();
  }
  if (mode === "result") {
    const final = g.phase === "matchOver",
      winner = final ? standings(g)[0] : g.tanks[g.roundWinner];
    $("results").hidden = false;
    $("eyebrow").textContent = final
      ? "MATCH COMPLETE"
      : `ROUND ${g.round} / ${g.config.rounds}`;
    $("panel-title").textContent = winner
      ? `${winner.name} ${final ? "wins the match" : "survives"}`
      : "No survivors";
    $("panel-intro").textContent = final
      ? "Most round victories wins. Score breaks ties."
      : "The smoke clears. The survivors count their winnings.";
    $("start").textContent = final ? "New match ↗" : "Visit the armory →";
    $("panel-hint").textContent = final
      ? "Your best score is saved in this browser."
      : "All tanks return next round. Equipment and money carry over.";
    $("results").innerHTML =
      `<table class="standings"><thead><tr><th>#</th><th>Commander</th><th>Wins</th><th>Score</th><th>Cash</th></tr></thead><tbody>${standings(
        g,
      )
        .map(
          (t, i) =>
            `<tr class="${t.human ? "human" : ""}"><td>${i + 1}</td><td style="color:${t.color}">${t.name}</td><td>${t.wins}</td><td>${Math.round(t.score).toLocaleString()}</td><td>${money(t.cash)}</td></tr>`,
        )
        .join("")}</tbody></table>`;
    for (const t of g.tanks.filter((t) => t.human)) best.submit(t.score);
  }
  if (mode === "pause") {
    $("eyebrow").textContent = "CEASE FIRE";
    $("panel-title").textContent = "Paused";
    $("panel-intro").textContent =
      "Your angle, power, and shot are waiting for you.";
    $("start").textContent = "Resume battle →";
    $("secondary").hidden = false;
    $("secondary").textContent = "Field guide";
    $("panel-hint").textContent = "Escape also resumes.";
  }
  if (mode === "help") {
    $("help").hidden = false;
    $("eyebrow").textContent = "FIELD GUIDE";
    $("panel-title").textContent = "Know your arsenal";
    $("panel-intro").textContent =
      "The angle is yours. So are the consequences.";
    $("start").textContent = "Return to battle →";
    $("panel-hint").hidden = true;
  }
  if (mode === "retreat") {
    $("confirmation").hidden = false;
    $("eyebrow").textContent = "EMERGENCY EXTRACTION";
    $("panel-title").textContent = "Leave this round?";
    $("panel-intro").hidden = true;
    $("start").textContent = "Retreat";
    $("secondary").hidden = false;
    $("secondary").textContent = "Keep fighting";
    $("panel-hint").hidden = true;
  }
}
function closePanel() {
  hidePanels();
  panelMode = "";
  $("overlay").hidden = true;
  canvas.focus({ preventScroll: true });
}
function renderTankSelection() {
  const count = Math.min(
    Number($("humans").value) || 1,
    Number($("players").value) || 2,
  );
  const player = Math.max(
    0,
    Math.min(count - 1, Number($("tank-player").value) || 0),
  );
  options(
    $("tank-player"),
    Array.from({ length: count }, (_, i) => [
      i,
      count === 1 ? "You" : `Player ${i + 1}`,
    ]),
    player,
  );
  $("tank-player-label").hidden = count === 1;
  $("tank-type").value = selectedTanks[player];
  const kind =
    TANK_TYPES.find((t) => t.id === selectedTanks[player]) || TANK_TYPES[0];
  $("tank-description").textContent = kind.description;
  const picture = $("tank-preview"),
    p = picture.getContext("2d");
  p.clearRect(0, 0, picture.width, picture.height);
  p.save();
  p.translate(picture.width / 2, picture.height - 18);
  p.scale(6, 6);
  drawTank(
    p,
    {
      id: player,
      alive: true,
      x: 0,
      y: 0,
      angle: 32,
      recoil: 0,
      energy: 100,
      color: COLORS[player],
      tankType: kind.id,
    },
    { time: 0 },
    false,
  );
  p.restore();
  picture.setAttribute(
    "aria-label",
    `${count === 1 ? "Your" : `Player ${player + 1}'s`} ${kind.name}`,
  );
}
$("tank-player").addEventListener("change", renderTankSelection);
$("tank-type").addEventListener("change", () => {
  const value = $("tank-type").value;
  if (TANK_TYPES.some((t) => t.id === value))
    selectedTanks[Number($("tank-player").value) || 0] = value;
  renderTankSelection();
});
function readSetup() {
  const config = {};
  for (const id of [
    "players",
    "humans",
    "rounds",
    "brain",
    "cash",
    "landscape",
    "wind",
    "gravity",
    "walls",
    "viscosity",
    "suspend",
    "talk",
  ])
    config[id] = $(id).value;
  for (const id of ["changingWind", "traces", "tunneling"])
    config[id] = $(id).checked;
  config.tankTypes = [...selectedTanks];
  return config;
}
export function startGame(config = readSetup()) {
  audio.unlock();
  g = createGame(config);
  keys.clear();
  moveMode = false;
  moveElapsed = 0;
  lastPhase = "";
  lastActive = -1;
  inventoryKey = "";
  lastTime = null;
  accumulator = 0;
  try {
    localStorage.setItem("scorched-earth-settings", JSON.stringify(config));
  } catch {}
  closePanel();
  sync();
  if (typeof window.scrollTo === "function")
    requestAnimationFrame(() => window.scrollTo(0, 0));
  return g;
}
export function pause(on = !g?.paused) {
  if (!g || !["aim", "flight", "settle", "defense"].includes(g.phase)) return;
  g.paused = on;
  keys.clear();
  $("pause").textContent = on ? "Resume" : "Pause";
  $("pause").setAttribute("aria-pressed", String(on));
  if (on) openPanel("pause");
  else closePanel();
  sync();
}
function renderShop() {
  const t = g.tanks[g.shopIndex];
  $("shop-wallet").textContent = money(t.cash);
  $("shop-weapons").classList.toggle("selected", category === "Weapons");
  $("shop-equipment").classList.toggle("selected", category === "Equipment");
  $("shop-list").innerHTML = ITEMS.filter((i) => i.category === category)
    .map((i) => {
      const own = t.inventory[i.id],
        cost = i.permanent
          ? i.cost * Math.max(1, g.config.rounds - g.round)
          : i.cost,
        disabled =
          i.id === "baby" ||
          own >= 99 ||
          t.cash < cost ||
          (i.permanent && t.auto) ||
          (i.id === "fuel" && t.tankType === "emplacement");
      return `<div class="shop-row"><div><strong>${i.name}</strong><p>${i.description}</p></div><span class="stock">${own === Infinity ? "∞" : own} owned</span><span class="price">${i.id === "baby" ? "Free" : money(cost)}<small>${i.permanent ? "all remaining rounds" : `${i.bundle} per bundle`}</small></span><div class="buy-actions"><button data-buy="${i.id}" ${disabled ? "disabled" : ""} aria-label="Buy ${i.name}">Buy</button>${own > 0 && i.id !== "baby" && !i.permanent ? `<button data-sell="${i.id}" class="sell" aria-label="Sell one ${i.name}">−</button>` : ""}</div></div>`;
    })
    .join("");
}
function sync() {
  const active = g
    ? ["aim", "flight", "settle", "defense"].includes(g.phase)
    : false;
  $("pause").disabled = !active;
  $("toolbar").hidden = !g || !active;
  $("game-speed").value = String(speed);
  $("auto-fast").checked = autoFast;
  $("speed-status").textContent =
    autoFast && spectatorsOnly() ? "CPU fast-forward · 16×" : "";
  if (!g) return;
  const t = manager(),
    aim = humanAim(),
    manage = humanManage();
  if (g.phase !== lastPhase) {
    lastPhase = g.phase;
    if (g.phase === "shop") openPanel("shop");
    else if (["roundOver", "matchOver"].includes(g.phase)) openPanel("result");
    else if (!g.paused && panelMode !== "help" && panelMode !== "retreat")
      closePanel();
  }
  if (lastActive !== t.id) {
    lastActive = t.id;
    moveMode = false;
    inventoryKey = "";
  }
  const defense = g.phase === "defense";
  $("turn-name").textContent =
    `${t.name}${defense ? " · prepare defenses" : moveMode ? " · fuel movement" : ""}`;
  $("turn-name").style.color = t.color;
  $("turn-stats").textContent =
    `Energy ${Math.ceil(t.energy)} · ${money(t.cash)} · ${t.wins} wins${t.shield > 0 ? ` · shield ${Math.ceil(t.shield)}` : ""}`;
  $("angle").value = Math.round(t.angle);
  const powerLimit = maxPower(t);
  $("power").max = 1000;
  if (powerLimit !== lastPowerLimit && drawPowerLimit(powerLimit))
    lastPowerLimit = powerLimit;
  $("power").value = Math.round(t.power);
  $("angle-value").textContent =
    `${Math.round(Math.min(t.angle, 180 - t.angle))}° ${t.angle > 90 ? "←" : t.angle === 90 ? "↑" : "→"}`;
  $("power-value").textContent = `${Math.round(t.power)} / ${powerLimit}`;
  for (const id of ["angle", "power", "weapon", "fire"]) $(id).disabled = !aim;
  $("fire").textContent = defense
    ? "Ready →"
    : g.phase === "flight"
      ? "In flight…"
      : g.phase === "settle"
        ? "Settling…"
        : !t.human
          ? "CPU aiming…"
          : "FIRE · Space";
  if (defense) $("fire").disabled = false;
  const signature =
    t.id +
    ":" +
    Object.values(t.inventory).join(",") +
    ":" +
    g.tanks.map((o) => o.alive).join(",");
  if (signature !== inventoryKey) {
    inventoryKey = signature;
    options(
      $("weapon"),
      WEAPONS.filter((w) => t.inventory[w.id] > 0).map((w) => [
        w.id,
        `${w.name} · ${t.inventory[w.id] === Infinity ? "∞" : t.inventory[w.id]}`,
      ]),
      t.weapon,
    );
    options(
      $("shield-type"),
      [
        ["none", "No shield"],
        ...SHIELDS.filter((w) => t.inventory[w.id] > 0).map((w) => [
          w.id,
          `${w.name} · ${t.inventory[w.id]}`,
        ]),
      ],
      t.inventory[t.selectedShield] > 0 ? t.selectedShield : "none",
    );
    options(
      $("guidance"),
      [
        ["none", "No guidance"],
        ...GUIDES.filter((w) => t.inventory[w.id] > 0).map((w) => [
          w.id,
          `${w.name} · ${t.inventory[w.id]}`,
        ]),
      ],
      t.guide,
    );
    const targets = g.tanks
      .filter((o) => o.alive && o !== t)
      .sort((a, b) => a.x - b.x);
    if (!targets.some((o) => o.id === t.target))
      t.target = targets[0]?.id ?? t.id;
    options(
      $("target"),
      targets.map((o) => [o.id, o.name]),
      t.target,
    );
  }
  $("weapon").value = t.weapon;
  $("guidance").value = t.guide;
  $("target").value = t.target;
  $("charge").value = t.charge;
  $("battery").textContent = `Battery · ${t.inventory.battery} (+10)`;
  $("battery").disabled = !manage || !t.inventory.battery || t.energy >= 100;
  $("parachute").textContent =
    `Parachutes ${t.parachutes ? "ON" : "OFF"} · ${t.inventory.parachute}`;
  $("parachute").disabled = !manage || !t.inventory.parachute;
  $("parachute").setAttribute("aria-pressed", String(t.parachutes));
  $("trigger").textContent =
    `Contact triggers ${t.trigger ? "ON" : "OFF"} · ${t.inventory.trigger}`;
  $("trigger").disabled = !manage || !t.inventory.trigger;
  $("trigger").setAttribute("aria-pressed", String(t.trigger));
  for (const id of ["shield-type", "energize", "guidance", "target", "charge"])
    $(id).disabled = !manage;
  for (const id of ["move-left", "move-right"])
    $(id).disabled =
      !aim ||
      t.tankType === "emplacement" ||
      !(t.fuel > 0 || t.inventory.fuel > 0);
  $("retreat").disabled = !aim;
  $("inventory-summary").textContent =
    `${t.inventory.battery} batteries · ${t.inventory.parachute} parachutes · ${t.inventory.fuel} fuel cans`;
  if (defense) {
    $("equipment-details").open = true;
    $("status").textContent =
      `${t.name}: Auto Defense lets you energize a shield before firing begins. Click Ready when finished.`;
  } else
    $("status").textContent = g.paused
      ? "Paused."
      : g.phase === "aim"
        ? t.human
          ? moveMode
            ? "Fuel movement: ← / → drive; F returns to aiming."
            : t.guide !== "none"
              ? "Guidance selected. Choose your target in Equipment or click its tank."
              : "← → angle · ↑ ↓ power · Tab weapon · Space fires · B battery · Escape pauses"
          : `${t.name} is lining up a shot.`
        : g.phase === "flight"
          ? "Shot in flight. Watch where it lands."
          : g.phase === "settle"
            ? "Waiting for the terrain and tanks to settle."
            : g.phase === "shop"
              ? "Buy weapons and equipment using your in-game earnings."
              : "Round complete.";
}
function shoot() {
  audio.unlock();
  if (g?.phase === "defense") {
    defenseDone(g);
    lastPhase = "";
    sync();
    return;
  }
  if (humanAim()) {
    fire(g);
    keys.clear();
    canvas.focus({ preventScroll: true });
    sync();
  }
}
$("start").addEventListener("click", () => {
  audio.unlock();
  if (panelMode === "setup") startGame();
  else if (panelMode === "shop") {
    finishShopping(g);
    lastPhase = "";
    sync();
  } else if (panelMode === "result") {
    if (g.phase === "matchOver") {
      g = null;
      lastPhase = "";
      $("toolbar").hidden = true;
      $("pause").disabled = true;
      openPanel("setup");
    } else {
      nextRound(g);
      lastPhase = "";
      sync();
    }
  } else if (panelMode === "pause") pause(false);
  else if (panelMode === "help") {
    if (returnPanel === "pause") openPanel("pause");
    else {
      g.paused = false;
      closePanel();
      sync();
    }
  } else if (panelMode === "retreat") {
    g.paused = false;
    retreat(g);
    closePanel();
    sync();
  }
});
$("secondary").addEventListener("click", () => {
  if (panelMode === "pause") {
    returnPanel = "pause";
    openPanel("help");
  } else if (panelMode === "retreat") {
    g.paused = false;
    closePanel();
    sync();
  }
});
$("pause").addEventListener("click", () => pause());
$("sound").addEventListener("click", () => {
  audio.unlock();
  audio.muted = !audio.muted;
  $("sound").textContent = audio.muted ? "Sound off" : "Sound on";
  $("sound").setAttribute("aria-pressed", String(!audio.muted));
});
$("game-speed").addEventListener("change", () => {
  const value = Number($("game-speed").value);
  speed = [1, 2, 4, 8, 16].includes(value) ? value : 1;
  savePlayback();
  sync();
});
$("auto-fast").addEventListener("change", () => {
  autoFast = $("auto-fast").checked;
  savePlayback();
  sync();
});
$("shop-weapons").addEventListener("click", () => {
  category = "Weapons";
  renderShop();
});
$("shop-equipment").addEventListener("click", () => {
  category = "Equipment";
  renderShop();
});
$("shop-list").addEventListener("click", (e) => {
  const b = e.target.closest("[data-buy], [data-sell]");
  if (!b || b.disabled || g?.phase !== "shop") return;
  const id = b.dataset.buy || b.dataset.sell,
    ok = b.dataset.buy
      ? buy(g, g.tanks[g.shopIndex], id)
      : sell(g, g.tanks[g.shopIndex], id);
  $("shop-note").textContent = ok
    ? `${b.dataset.buy ? "Purchased" : "Sold"} ${CATALOG[id].name}.`
    : "You can't buy that bundle.";
  renderShop();
});
$("angle").addEventListener("input", () => {
  if (humanAim()) current(g).angle = Number($("angle").value);
  sync();
});
$("power").addEventListener("input", () => {
  if (humanAim())
    current(g).power = Math.min(maxPower(current(g)), Number($("power").value));
  sync();
});
if (typeof ResizeObserver !== "undefined")
  new ResizeObserver(() => {
    if (g) drawPowerLimit(maxPower(manager()));
  }).observe($("power"));
else
  window.addEventListener("resize", () => {
    if (g) drawPowerLimit(maxPower(manager()));
  });
$("weapon").addEventListener("change", () => {
  if (humanAim()) selectWeapon(g, $("weapon").value);
  sync();
});
$("fire").addEventListener("click", shoot);
$("battery").addEventListener("click", () => {
  if (humanManage()) battery(g, manager());
  sync();
});
$("parachute").addEventListener("click", () => {
  if (humanManage()) manager().parachutes = !manager().parachutes;
  sync();
});
$("trigger").addEventListener("click", () => {
  if (humanManage()) manager().trigger = !manager().trigger;
  sync();
});
$("shield-type").addEventListener("change", () => {
  if (humanManage()) manager().selectedShield = $("shield-type").value;
});
$("energize").addEventListener("click", () => {
  if (humanManage()) energize(g, manager(), $("shield-type").value);
  inventoryKey = "";
  sync();
});
$("guidance").addEventListener("change", () => {
  if (humanManage()) manager().guide = $("guidance").value;
  sync();
});
$("target").addEventListener("change", () => {
  if (humanManage()) manager().target = Number($("target").value);
});
$("charge").addEventListener("change", () => {
  if (humanManage()) manager().charge = Number($("charge").value);
});
for (const [id, dir] of [
  ["move-left", -1],
  ["move-right", 1],
])
  $(id).addEventListener("click", () => {
    if (humanAim()) moveTank(g, dir);
    sync();
  });
function showHelp() {
  if (!g) return;
  returnPanel = g.paused ? "pause" : "";
  g.paused = true;
  keys.clear();
  openPanel("help");
}
function confirmRetreat() {
  if (!humanAim()) return;
  g.paused = true;
  keys.clear();
  openPanel("retreat");
}
$("retreat").addEventListener("click", confirmRetreat);
$("help-button").addEventListener("click", showHelp);
canvas.addEventListener("pointerdown", (e) => {
  audio.unlock();
  canvas.focus();
  if (!humanManage() || manager().guide === "none") return;
  const rect = canvas.getBoundingClientRect(),
    x = ((e.clientX - rect.left) / rect.width) * W,
    y = ((e.clientY - rect.top) / rect.height) * H;
  const near = g.tanks
    .filter((t) => t.alive && t !== manager())
    .sort(
      (a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
    )[0];
  if (near) {
    manager().target = near.id;
    sync();
  }
});
function cycleGear(kind) {
  const t = manager(),
    list = [
      "none",
      ...(kind === "guide" ? GUIDES : SHIELDS)
        .filter((i) => t.inventory[i.id] > 0)
        .map((i) => i.id),
    ],
    key = kind === "guide" ? "guide" : "selectedShield";
  t[key] = list[(list.indexOf(t[key]) + 1) % list.length];
  inventoryKey = "";
  sync();
}
document.addEventListener("keydown", (e) => {
  const tag = e.target?.tagName?.toLowerCase();
  if (["input", "select", "textarea", "button", "summary"].includes(tag))
    return;
  if (e.key === "Escape") {
    e.preventDefault();
    if (panelMode === "help") {
      $("start").click();
    } else if (panelMode === "retreat") {
      $("secondary").click();
    } else pause();
    return;
  }
  if (e.key === "F1") {
    e.preventDefault();
    showHelp();
    return;
  }
  if (panelMode || !humanManage()) return;
  const key = e.key.toLowerCase();
  if (
    [
      "arrowleft",
      "arrowright",
      "arrowup",
      "arrowdown",
      "pageup",
      "pagedown",
      " ",
      "enter",
      "tab",
    ].includes(key)
  )
    e.preventDefault();
  audio.unlock();
  if (key === " " || key === "enter") {
    if (!e.repeat) shoot();
    return;
  }
  if (key === "tab") {
    if (!e.repeat && humanAim()) cycleWeapon(g, e.shiftKey ? -1 : 1);
    sync();
    return;
  }
  if (!e.repeat) {
    if (key === "b") battery(g, manager());
    if (key === "p" && manager().inventory.parachute)
      manager().parachutes = !manager().parachutes;
    if (key === "s") cycleGear("shield");
    if (key === "e") energize(g, manager());
    if (key === "g") cycleGear("guide");
    if (key === "-" && manager().inventory.trigger)
      manager().trigger = !manager().trigger;
    if (key === "f" && manager().tankType !== "emplacement")
      moveMode = !moveMode;
    if (key === "t") $("equipment-details").open = !$("equipment-details").open;
    if (key === "i") $("weapon").focus();
    if (key === "r") confirmRetreat();
  }
  if (humanAim() && e.altKey) {
    if (!e.repeat)
      adjust(
        g,
        key === "arrowleft" ? 1 : key === "arrowright" ? -1 : 0,
        key === "arrowup" ? 1 : key === "arrowdown" ? -1 : 0,
      );
  } else keys.add(key);
  sync();
});
document.addEventListener("keyup", (e) => keys.delete(e.key.toLowerCase()));
window.addEventListener("blur", () => {
  keys.clear();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden) keys.clear();
});
$("players").addEventListener("change", () => {
  if (Number($("humans").value) > Number($("players").value))
    $("humans").value = $("players").value;
  renderTankSelection();
});
$("humans").addEventListener("change", () => {
  if (Number($("humans").value) > Number($("players").value))
    $("players").value = $("humans").value;
  renderTankSelection();
});
try {
  const saved = JSON.parse(
    localStorage.getItem("scorched-earth-settings") || "null",
  );
  if (Array.isArray(saved?.tankTypes))
    selectedTanks = selectedTanks.map((v, i) =>
      TANK_TYPES.some((t) => t.id === saved.tankTypes[i])
        ? saved.tankTypes[i]
        : v,
    );
  if (saved)
    for (const [k, v] of Object.entries(saved)) {
      if (!$(k)) continue;
      if (typeof v === "boolean") $(k).checked = v;
      else $(k).value = v;
    }
} catch {}
try {
  const saved = JSON.parse(
    localStorage.getItem("scorched-earth-playback") || "null",
  );
  if (saved) {
    if ([1, 2, 4, 8, 16].includes(saved.speed)) speed = saved.speed;
    if (typeof saved.autoFast === "boolean") autoFast = saved.autoFast;
  }
} catch {}
$("game-speed").value = String(speed);
$("auto-fast").checked = autoFast;
function describeBrain() {
  $("brain-description").textContent =
    BRAIN_DESCRIPTIONS[$("brain").value] || "";
}
$("brain").addEventListener("change", describeBrain);
describeBrain();
renderTankSelection();
function frame(now) {
  if (lastTime === null) lastTime = now;
  const elapsed = Math.min(0.1, (now - lastTime) / 1000);
  lastTime = now;
  if (g) {
    accumulator += elapsed;
    while (accumulator >= 1 / 120) {
      if (humanAim() && !panelMode) {
        const slow = keys.has("shift") ? 0.18 : 1,
          dir =
            (keys.has("arrowleft") ? 1 : 0) - (keys.has("arrowright") ? 1 : 0);
        if (moveMode) {
          moveElapsed += 1 / 120;
          if (dir && moveElapsed >= 0.05) {
            moveTank(g, -dir);
            moveElapsed %= 0.05;
          }
        } else {
          moveElapsed = 0;
          adjust(
            g,
            (dir * 35 * slow) / 120,
            (((keys.has("arrowup") ? 1 : 0) - (keys.has("arrowdown") ? 1 : 0)) *
              100 *
              slow) /
              120 +
              (((keys.has("pageup") ? 1 : 0) - (keys.has("pagedown") ? 1 : 0)) *
                400) /
                120,
          );
        }
      }
      // More fixed physics steps, never a larger timestep or faster aiming input.
      const rate = playbackRate();
      for (let i = 0; i < rate; i++) {
        step(g, 1 / 120);
        if (["shop", "roundOver", "matchOver"].includes(g.phase)) break;
      }
      accumulator -= 1 / 120;
    }
    for (const e of g.events.splice(0)) audio.event(e);
    sync();
    render(ctx, g);
  } else {
    preview.time += elapsed;
    render(ctx, preview, { hud: false });
  }
  requestAnimationFrame(frame);
}
export const app = {
  get game() {
    return g;
  },
  get panel() {
    return panelMode;
  },
  get audio() {
    return audio;
  },
  get speed() {
    return playbackRate();
  },
  start: startGame,
  pause,
  shoot,
  sync,
  frame,
};
requestAnimationFrame(frame);
