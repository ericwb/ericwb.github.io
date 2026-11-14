import assert from "node:assert/strict";
import fs from "node:fs";
import {
  step,
  damage,
  current,
} from "../dist/scorched-earth/model.mjs?v=scorch-launch";
const events = {},
  winEvents = {},
  nodes = new Map(),
  html = fs.readFileSync("dist/scorched-earth/index.html", "utf8");
let raf,
  depth = 0;
function context(canvas) {
  return new Proxy(
    {
      canvas,
      save() {
        depth++;
      },
      restore() {
        assert(depth > 0);
        depth--;
      },
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createImageData: (w, h) => ({
        data: new Uint8ClampedArray(w * h * 4),
        width: w,
        height: h,
      }),
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
}
function node(id) {
  const handlers = {},
    classes = new Set(),
    n = {
      id,
      tagName: "DIV",
      value: "",
      checked: false,
      hidden: false,
      disabled: false,
      textContent: "",
      innerHTML: "",
      style: {},
      dataset: {},
      width: 1280,
      height: 720,
      open: false,
      attributes: {},
      classList: {
        toggle(k, on) {
          on ? classes.add(k) : classes.delete(k);
        },
        contains: (k) => classes.has(k),
      },
      setAttribute(k, v) {
        this.attributes[k] = v;
      },
      addEventListener(k, f) {
        handlers[k] = f;
      },
      emit(k, e = {}) {
        handlers[k]?.({ target: n, preventDefault() {}, ...e });
      },
      click() {
        if (!n.disabled) n.emit("click");
      },
      focus() {
        document.activeElement = n;
      },
      getBoundingClientRect: () => ({
        left: 0,
        top: 0,
        width: 1280,
        height: 720,
      }),
      getContext() {
        return (n.ctx ??= context(n));
      },
    };
  return n;
}
for (const [, id] of html.matchAll(/\bid="([^"]+)"/g)) nodes.set(id, node(id));
for (const [, id, body] of html.matchAll(
  /<select id="([^"]+)"[^>]*>([\s\S]*?)<\/select>/g,
)) {
  const values = [...body.matchAll(/<option([^>]*)>([^<]+)<\/option>/g)],
    chosen = values.find((m) => m[1].includes("selected")) || values[0];
  nodes.get(id).value =
    chosen?.[1].match(/value="([^"]+)"/)?.[1] ?? chosen?.[2] ?? "";
  nodes.get(id).tagName = "SELECT";
}
nodes.get("pause").disabled = true;
nodes.get("tunneling").checked = true;
nodes.get("game").tagName = "CANVAS";
globalThis.document = {
  getElementById: (id) => nodes.get(id) || null,
  createElement: (tag) => node(tag),
  addEventListener: (k, f) => (events[k] = f),
  hidden: false,
  activeElement: null,
};
globalThis.window = { addEventListener: (k, f) => (winEvents[k] = f) };
globalThis.requestAnimationFrame = (f) => (raf = f);
const storage = new Map([
  ["scorched-earth-best", "1200"],
  [
    "scorched-earth-settings",
    JSON.stringify({
      players: 3,
      humans: 2,
      tankTypes: ["classic", "destroyer", "invalid"],
    }),
  ],
]);
globalThis.localStorage = {
  getItem: (k) => storage.get(k) || null,
  setItem: (k, v) => storage.set(k, String(v)),
};
const { app } = await import("../dist/scorched-earth/game.mjs");
const $ = (id) => nodes.get(id),
  click = (id) => $(id).click(),
  key = (key, extra = {}) =>
    events.keydown({ key, target: $("game"), preventDefault() {}, ...extra });
let clock = 0;
function tick(n = 1) {
  for (let i = 0; i < n; i++) raf((clock += 1000 / 60));
  assert.equal(depth, 0);
}
assert.equal(app.game, null);
tick();
assert($("best").textContent.includes("1,200"));
assert.equal($("pause").disabled, true);
assert.equal($("tank-type").value, "classic", "Saved chassis is restored");
assert.equal($("tank-player-label").hidden, false);
$("tank-player").value = "1";
$("tank-player").emit("change");
assert.equal($("tank-type").value, "destroyer");
$("tank-type").value = "emplacement";
$("tank-type").emit("change");
assert($("tank-description").textContent.includes("cannot buy or use fuel"));
$("tank-player").value = "0";
$("tank-player").emit("change");
assert.equal(
  $("tank-type").value,
  "classic",
  "Each human retains their own selection",
);
$("humans").value = "1";
$("humans").emit("change");
assert($("tank-player-label").hidden);
$("humans").value = "2";
$("humans").emit("change");
click("start");
assert.equal(app.game.tanks[0].tankType, "classic");
assert.equal(app.game.tanks[1].tankType, "emplacement");
assert.equal(
  JSON.parse(storage.get("scorched-earth-settings")).tankTypes[1],
  "emplacement",
);
app.start({ players: 2, humans: 2, rounds: 2, cash: 50000, seed: 9, wind: 0 });
assert.equal(app.panel, "shop");
assert.equal(app.game.shopIndex, 0);
assert($("shop-list").innerHTML.includes("Baby Nuke"));
assert($("pause").disabled);
$("shop-list").emit("click", {
  target: {
    closest: () => ({ dataset: { buy: "babyNuke" }, disabled: false }),
  },
});
assert.equal(app.game.tanks[0].inventory.babyNuke, 3);
assert.equal(app.game.tanks[0].cash, 40000);
assert($("shop-note").textContent.includes("Purchased"));
click("shop-equipment");
assert($("shop-list").innerHTML.includes("Parachute"));
assert(!$("shop-list").innerHTML.includes("Baby Nuke"));
click("start");
assert.equal(app.game.shopIndex, 1);
assert.equal(app.panel, "shop");
click("start");
assert.equal(app.game.phase, "aim");
assert.equal(app.panel, "");
assert(!$("toolbar").hidden);
assert(!$("pause").disabled);
let t = current(app.game);
const initial = t.angle;
key("ArrowLeft");
tick(10);
events.keyup({ key: "ArrowLeft" });
assert(t.angle > initial);
const power = t.power;
key("ArrowUp", { altKey: true });
assert.equal(t.power, power + 1);
key("ArrowUp", { altKey: true, repeat: true });
assert.equal(t.power, power + 1);
$("power").value = "580";
$("power").emit("input");
assert.equal(t.power, 580);
const healthyEnergy = t.energy;
t.energy = 60;
app.sync();
assert.equal(Number($("power").max), 1000);
const sliderWidth = $("power").getBoundingClientRect().width;
assert($("power").style.background.includes(`${8 + (sliderWidth - 16) * 0.6}px`));
$("power").value = "900";
$("power").emit("input");
assert.equal(t.power, 600);
t.energy = healthyEnergy;
t.power = 580;
app.sync();
$("angle").value = "65";
$("angle").emit("input");
assert.equal(t.angle, 65);
t.inventory.missile = 2;
app.sync();
key("Tab");
assert.notEqual(t.weapon, "baby");
key("Escape");
assert(app.game.paused);
assert.equal(app.panel, "pause");
const tm = app.game.time;
tick(4);
assert.equal(app.game.time, tm);
click("secondary");
assert.equal(app.panel, "help");
assert(app.game.paused);
click("start");
assert.equal(app.panel, "pause");
key("Escape");
assert(!app.game.paused);
assert.equal(app.panel, "");
const turn = app.game.active;
key(" ");
assert.equal(app.game.phase, "flight");
assert.equal(app.game.shot, 1);
key(" ", { repeat: true });
assert.equal(app.game.shot, 1);
assert($("fire").disabled);
assert($("power").disabled);
tick(3);
click("pause");
const px = app.game.projectiles[0]?.x;
tick(3);
assert.equal(app.game.projectiles[0]?.x, px);
click("start");
assert(!app.game.paused);
for (
  let n = 0;
  n < 12000 && !["aim", "roundOver"].includes(app.game.phase);
  n++
)
  step(app.game, 1 / 120);
app.sync();
assert.equal(app.game.phase, "aim");
assert.notEqual(app.game.active, turn);
assert(!$("fire").disabled);
t = current(app.game);
t.energy = 60;
t.inventory.battery = 3;
t.inventory.parachute = 2;
t.inventory.shield = 1;
t.inventory.vertical = 1;
t.inventory.fuel = 2;
app.sync();
click("battery");
assert.equal(t.energy, 70);
click("parachute");
assert.equal(t.parachutes, false);
key("p");
assert(t.parachutes);
$("shield-type").value = "shield";
$("shield-type").emit("change");
click("energize");
assert.equal(t.shield, 100);
$("guidance").value = "vertical";
$("guidance").emit("change");
assert.equal(t.guide, "vertical");
$("charge").value = "2";
$("charge").emit("change");
assert.equal(t.charge, 2);
click("retreat");
assert.equal(app.panel, "retreat");
assert(app.game.paused);
click("secondary");
assert.equal(app.panel, "");
assert(!app.game.paused);
click("retreat");
click("start");
assert(!t.alive);
for (let n = 0; n < 200 && app.game.phase !== "roundOver"; n++)
  step(app.game, 1 / 120);
app.sync();
assert.equal(app.panel, "result");
assert($("results").innerHTML.includes("Commander"));
assert(Number(storage.get("scorched-earth-best")) >= 5000);
assert($("pause").disabled);
click("start");
assert.equal(app.panel, "shop");
click("start");
click("start");
assert.equal(app.game.round, 2);
assert.equal(app.panel, "");
winEvents.blur();
assert(!app.game.paused);
const beforeBlur = app.game.time;
tick(3);
assert(app.game.time > beforeBlur, "Switching windows must keep play running");
document.hidden = true;
events.visibilitychange();
assert(!app.game.paused, "Hiding a tab must not invoke Pause");
document.hidden = false;
events.visibilitychange();
app.start({ players: 2, humans: 1, rounds: 1, seed: 88 });
app.game.active = 1;
app.sync();
assert($("fire").disabled);
const shots = app.game.shot;
click("fire");
key(" ");
assert.equal(app.game.shot, shots, "Cannot fire for the CPU");
// Speed changes simulation cadence without changing aim sensitivity or skipping physics.
app.start({ players: 4, humans: 2, rounds: 2, seed: 16 });
app.game.active = 0;
app.sync();
$("game-speed").value = "4";
$("game-speed").emit("change");
assert.equal(app.speed, 4);
tick();
const fastStart = app.game.time,
  angleStart = current(app.game).angle;
key("ArrowLeft");
tick(12);
events.keyup({ key: "ArrowLeft" });
assert(Math.abs(app.game.time - fastStart - 0.8) < 0.04);
assert(
  Math.abs(current(app.game).angle - angleStart - 7) < 0.4,
  "Aim remains at normal sensitivity at 4×",
);
key("ArrowLeft");
winEvents.blur();
const angleAfterBlur = current(app.game).angle;
tick(3);
assert.equal(
  current(app.game).angle,
  angleAfterBlur,
  "Blur clears held keys without pausing",
);
damage(app.game, app.game.tanks[0], 200, 2);
app.game.active = 1;
app.sync();
assert.equal(
  app.speed,
  4,
  "A surviving hotseat player prevents automatic fast-forward",
);
damage(app.game, app.game.tanks[1], 200, 2);
app.game.active = 2;
app.game.aiDelay = 100;
app.sync();
assert.equal(app.speed, 16);
assert($("speed-status").textContent.includes("CPU fast-forward"));
const spectatorStart = app.game.time;
tick(6);
assert(Math.abs(app.game.time - spectatorStart - 1.6) < 0.14);
click("pause");
const pausedFast = app.game.time;
tick(4);
assert.equal(
  app.game.time,
  pausedFast,
  "Manual Pause still stops fast-forward",
);
click("start");
$("auto-fast").checked = false;
$("auto-fast").emit("change");
assert.equal(app.speed, 4);
$("game-speed").value = "8";
$("game-speed").emit("change");
assert.equal(app.speed, 8);
assert.deepEqual(JSON.parse(storage.get("scorched-earth-playback")), {
  speed: 8,
  autoFast: false,
});
$("auto-fast").checked = true;
$("auto-fast").emit("change");
assert.equal(app.speed, 16);
app.game.phase = "roundOver";
app.game.roundWinner = 2;
app.sync();
assert.equal(app.speed, 1, "Automatic acceleration ends at the round results");
click("start");
assert.equal(app.panel, "shop");
assert.equal(app.speed, 1);
click("start");
click("start");
assert.equal(app.game.round, 2);
assert.equal(
  app.speed,
  8,
  "Next round restores the selected speed with humans alive",
);
assert.equal($("speed-status").textContent, "");
const muted = app.audio.muted;
click("sound");
assert.equal(app.audio.muted, !muted);
assert.equal($("sound").textContent, "Sound off");
click("sound");
assert.equal($("sound").textContent, "Sound on");
console.log(
  "PASS: setup, records/settings, shop, hotseat, aiming, fire lockout, manual pause/help, background play, equipment, retreat/results, CPU input isolation, speed selection, unchanged aim sensitivity, automatic spectator fast-forward and round restoration, balanced Canvas drawing.",
);
