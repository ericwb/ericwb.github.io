import assert from "node:assert/strict";
const events = {},
  nodes = new Map(),
  touch = [];
let raf,
  now = 0,
  depth = 0,
  pads = [];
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
    textContent: "",
    value: id === "difficulty" ? "normal" : id === "pitch" ? "flight" : "",
    dataset: {},
    classList: { add: (k) => classes.add(k), remove: (k) => classes.delete(k) },
    addEventListener: (t, f) => (handlers[t] = f),
    emit(t, e = {}) {
      const fn = handlers[t] ?? n["on" + t];
      fn?.({ target: n, preventDefault() {}, pointerId: 1, ...e });
    },
    getContext: () => context,
    getBoundingClientRect: () => ({ width: 1200, height: 800 }),
    setAttribute() {},
    setPointerCapture() {},
    focus() {},
    requestFullscreen: () => Promise.resolve(),
  };
  nodes.set(id, n);
  return n;
}
for (const k of ["left", "right", "climb", "dive", "fire"]) {
  const n = node("touch-" + k);
  n.dataset.key = k;
  touch.push(n);
}
globalThis.document = {
  getElementById: node,
  querySelectorAll: () => touch,
  addEventListener: (t, f) => (events[t] = f),
};
globalThis.window = {
  devicePixelRatio: 1,
  addEventListener: (t, f) => (events[t] = f),
};
Object.defineProperty(globalThis, "navigator", {
  value: { getGamepads: () => pads },
  configurable: true,
});
globalThis.ResizeObserver = class {
  observe() {}
};
globalThis.requestAnimationFrame = (f) => (raf = f);
globalThis.localStorage = { getItem: () => null, setItem() {} };
await import("../dist/zaxxon/game.mjs");
const app = window.Zaxxon;
function frames(n) {
  for (let i = 0; i < n; i++) {
    now += 1000 / 60;
    raf(now);
  }
}
function key(code, type = "keydown") {
  events[type]({ code, target: { tagName: "CANVAS" }, preventDefault() {} });
}
const initial = app.snapshot.time;
frames(10);
assert.equal(app.snapshot.time, initial, "Title screen advanced gameplay");
assert.equal(node("pause").disabled,true,"Pause must be disabled on the title screen");
node("start").emit("click");
assert.equal(node("pause").disabled,false,"Starting must enable Pause");
assert(node("overlay").hidden);
let p = app.snapshot.player,
  x = p.x,
  h = p.h;
key("ArrowRight");
key("ArrowDown");
frames(12);
key("ArrowRight", "keyup");
key("ArrowDown", "keyup");
assert(p.x > x + 20 && p.h > h + 15, "Flight-stick keyboard control failed");
key("KeyP");
assert.equal(app.snapshot.state, "paused");
const time = app.snapshot.time;
frames(30);
assert.equal(app.snapshot.time, time);
key("Escape");
assert.equal(app.snapshot.state, "playing");
assert(node("overlay").hidden);
node("pitch").value = "direct";
h = p.h;
key("ArrowUp");
frames(12);
key("ArrowUp", "keyup");
assert(p.h > h + 15, "Direct pitch control failed");
node("touch-dive").emit("pointerdown");
h = p.h;
frames(12);
node("touch-dive").emit("pointerup");
assert(p.h < h - 15, "Touch pitch failed");
key("Space");
frames(2);
key("Space", "keyup");
assert(app.snapshot.shots.length > 0, "Fire key failed");
pads = [{ axes: [-1, 0], buttons: [{ pressed: false }] }];
x = p.x;
frames(12);
pads = [];
assert(p.x < x - 20, "Gamepad steering failed");
events.blur();
assert.equal(app.snapshot.state, "paused");
node("start").emit("click");
assert.equal(app.snapshot.state, "playing");
app.snapshot.state = "dying";
app.snapshot.deathAge = 0.4;
app.pause();
frames(20);
assert.equal(app.snapshot.deathAge, 0.4);
app.pause();
assert.equal(app.snapshot.state, "dying", "Pause lost death transition");
app.snapshot.state = "over";
frames(1);
assert(!node("overlay").hidden);
assert(!node("result").hidden);
node("start").emit("click");
assert.equal(app.snapshot.score, 0);
assert.equal(app.snapshot.state, "playing");
assert.equal(depth, 0, "Unbalanced Canvas state");
console.log(
  "PASS: title, start, both pitch options, steering, touch, gamepad, firing, pause/blur/death transitions, results, restart and Canvas state",
);
