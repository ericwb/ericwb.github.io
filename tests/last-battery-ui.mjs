import assert from "node:assert/strict";
const events = {},
  nodes = new Map(),
  buttons = [],
  saved = new Map();
let raf,
  now = 0,
  depth = 0,
  gamepads = [];
const gradient = { addColorStop() {} };
const context = new Proxy(
  {
    save() {
      depth++;
    },
    restore() {
      depth--;
    },
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  },
  { get: (o, k) => o[k] ?? (() => {}) },
);
function node(id) {
  if (nodes.has(id)) return nodes.get(id);
  const handlers = {},
    classes = new Set();
  const n = {
    id,
    hidden: false,
    disabled: false,
    textContent: "",
    value: id === "difficulty" ? "regular" : "",
    dataset: {},
    clientWidth: 1200,
    handlers,
    classList: {
      add: (v) => classes.add(v),
      remove: (v) => classes.delete(v),
      toggle(v, on) {
        on ? classes.add(v) : classes.delete(v);
      },
      contains: (v) => classes.has(v),
    },
    addEventListener: (t, f) => (handlers[t] = f),
    emit(t, e = {}) {
      handlers[t]?.({ target: n, preventDefault() {}, pointerId: 1, button: 0, pointerType: "mouse", ...e });
    },
    getContext: () => context,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1200, height: 800 }),
    setAttribute() {},
    setPointerCapture() {},
    focus() {},
  };
  nodes.set(id, n);
  return n;
}
for (const control of ["left", "flak", "fire", "right"]) {
  const b = node(`touch-${control}`);
  b.dataset.control = control;
  buttons.push(b);
}
globalThis.document = {
  getElementById: node,
  querySelectorAll: () => buttons,
  addEventListener: (t, f) => (events["doc-" + t] = f),
  hidden: false,
};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener: (t, f) => (events[t] = f),
};
globalThis.ResizeObserver = class {
  observe() {}
};
globalThis.requestAnimationFrame = (f) => (raf = f);
globalThis.localStorage = {
  getItem: (key) => saved.get(key) ?? null,
  setItem: (key, value) => saved.set(key, value),
};
Object.defineProperty(globalThis, "navigator", {
  value: { getGamepads: () => gamepads },
  configurable: true,
});
await import("../dist/last-battery/game.mjs");
const app = window.LastBattery,
  canvas = node("game");
const frames = (n) => {
  for (let i = 0; i < n; i++) {
    now += 1000 / 60;
    raf(now);
  }
};
function key(code, type = "keydown") {
  events[type]({ code, target: { tagName: "CANVAS" }, preventDefault() {}, repeat: false });
}
function hush() {
  // Keep the sky empty so the test controls everything that happens.
  const g = app.snapshot;
  g.queue = ["heli"];
  g.spawnIn = 1e9;
}

// Title screen: an attract demo plays behind the briefing; Pause is unavailable.
assert(!node("overlay").hidden);
assert.equal(node("pause").disabled, true);
const demo = app.snapshot;
frames(240);
assert(demo.time > 3, "the attract demo runs behind the menu");
assert.equal(node("best").textContent, "No score yet on this difficulty");

node("start").emit("click");
assert(node("overlay").hidden);
assert.equal(node("pause").disabled, false);
assert.notEqual(app.snapshot, demo);
assert.equal(app.snapshot.difficulty, "regular");
hush();

// Keyboard: turn and fire.
key("ArrowRight");
frames(20);
key("ArrowRight", "keyup");
assert(app.snapshot.gun.angle > 0.5);
key("Space");
frames(2);
key("Space", "keyup");
assert.equal(app.snapshot.stats.shots, 1);
key("ArrowDown");
frames(1);
key("ArrowDown", "keyup");
assert.equal(app.snapshot.gun.flak, 2, "Down fires a flak shell");

// A tap released before the next frame still fires.
app.snapshot.gun.wait = 0;
key("Space");
key("Space", "keyup");
frames(1);
assert.equal(app.snapshot.stats.shots, 2, "a quick tap fires");
key("KeyX");
key("KeyX", "keyup");
app.snapshot.gun.flakWait = 0;
frames(1);
assert.equal(app.snapshot.gun.flak, 1, "a quick flak tap fires");
app.snapshot.gun.flak = 2;

// Mouse: the gun follows the pointer; hold to fire, right button for flak.
canvas.emit("pointermove", { clientX: 200, clientY: 300 });
frames(60);
assert(app.snapshot.gun.angle < -0.8, "the gun swings toward the pointer");
const shots = app.snapshot.stats.shots;
canvas.emit("pointerdown", { clientX: 200, clientY: 300 });
frames(30);
canvas.emit("pointerup");
assert(app.snapshot.stats.shots > shots + 1, "holding the button keeps firing");
canvas.emit("pointerdown", { clientX: 200, clientY: 300, button: 2 });
frames(1);
canvas.emit("pointerup");
assert.equal(app.snapshot.gun.flak, 1);
// Keys take over from the mouse until it moves again.
key("ArrowRight");
frames(10);
key("ArrowRight", "keyup");
const keyed = app.snapshot.gun.angle;
frames(10);
assert.equal(app.snapshot.gun.angle, keyed);

// Touch buttons.
node("touch-left").emit("pointerdown", { pointerType: "touch" });
assert(node("touch-left").classList.contains("pressed"));
frames(10);
node("touch-left").emit("pointerup");
assert(!node("touch-left").classList.contains("pressed"));
assert(app.snapshot.gun.angle < keyed);
app.snapshot.gun.heat = 0;
app.snapshot.gun.wait = 0;
const touchShots = app.snapshot.stats.shots;
node("touch-fire").emit("pointerdown", { pointerType: "touch" });
frames(4);
node("touch-fire").emit("pointerup");
assert(app.snapshot.stats.shots > touchShots);

// Gamepad: stick turns, A fires.
gamepads = [{ connected: true, axes: [1, 0, 0, 0], buttons: [{ pressed: true }, { pressed: false }] }];
const before = app.snapshot.gun.angle,
  padShots = app.snapshot.stats.shots;
app.snapshot.gun.heat = 0;
frames(10);
assert(app.snapshot.gun.angle > before);
assert(app.snapshot.stats.shots > padShots);
gamepads = [];

// Pause with P, Escape, the button, and when the window loses focus.
key("KeyP");
const time = app.snapshot.time;
frames(20);
assert.equal(app.snapshot.time, time);
assert(!node("overlay").hidden);
assert.equal(node("title").textContent, "Paused");
node("start").emit("click");
assert(node("overlay").hidden);
events.blur();
const blurred = app.snapshot.time;
frames(10);
assert.equal(app.snapshot.time, blurred);
node("pause").emit("click");
frames(1);
assert(app.snapshot.time > blurred);
key("Escape");
assert(!node("overlay").hidden);
node("restart").emit("click");
assert(node("overlay").hidden);
assert.equal(app.snapshot.stats.shots, 0, "New battle starts over");

// Game over: the result shows after the explosion and the best score is saved per difficulty.
app.snapshot.score = 4321;
app.snapshot.phase = "over";
app.snapshot.cause = "overrun";
frames(30);
assert(node("overlay").hidden, "the battery's last moments play before the result");
frames(90);
assert(!node("overlay").hidden);
assert(node("pause").disabled);
assert(node("description").textContent.includes("4,321"));
assert.equal(node("title").textContent, "Overrun.");
assert.equal(saved.get("last-battery-best-regular"), "4321");
assert.equal(node("eyebrow").textContent, "NEW BEST ON THIS HILL");
node("difficulty").value = "veteran";
node("difficulty").emit("change");
assert.equal(node("best").textContent, "No score yet on this difficulty");
node("start").emit("click");
assert.equal(app.snapshot.difficulty, "veteran");
assert.equal(app.snapshot.gun.armor, 2);
assert.equal(depth, 0, "Canvas save/restore must remain balanced");
console.log("Last Battery UI passed: attract demo, keyboard/mouse/touch/gamepad aiming and fire, flak, pause/blur/restart, results and per-difficulty best scores");
