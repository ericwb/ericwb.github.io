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
    value: id === "difficulty" ? "beginner" : id === "pitch" ? "flight" : "",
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
for (const k of ["left", "right", "jump", "fire"]) {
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
const saved = new Map([["moon-patrol-best", "800"]]);
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
};
await import("../dist/moon-patrol/game.mjs");
const app = window.MoonPatrol;
function frames(n) {
  for (let i = 0; i < n; i++) {
    now += 1000 / 60;
    raf(now);
  }
}
function key(code, type = "keydown") {
  events[type]({ code, target: { tagName: "CANVAS" }, preventDefault() {} });
}

frames(10);
assert.equal(app.snapshot.time, 0);
assert.equal(node("best").textContent, "BEST 800");
assert.equal(node("pause").disabled,true,"Pause must be disabled on the title screen");
node("start").emit("click");
assert.equal(node("pause").disabled,false,"Starting must enable Pause");
assert(node("overlay").hidden);
app.snapshot.obstacles = [];
app.snapshot.nextUfo = 9999;
const p = app.snapshot.player;
key("ArrowRight");
frames(20);
key("ArrowRight", "keyup");
assert(p.speed > 340);
key("ArrowUp");
frames(12);
key("ArrowUp", "keyup");
assert(p.y > 65);
key("Space");
frames(3);
key("Space", "keyup");
assert(app.snapshot.shots.length >= 2);
key("KeyP");
const time = app.snapshot.time;
frames(20);
assert.equal(app.snapshot.time, time);
assert.equal(app.snapshot.state, "paused");
key("Escape");
assert.equal(app.snapshot.state, "playing");
frames(70);
assert(p.grounded);
node("touch-jump").emit("pointerdown");
frames(10);
node("touch-jump").emit("pointerup");
assert(p.y > 40);
pads = [{ axes: [-1], buttons: [{ pressed: false }, { pressed: true }] }];
const speed = p.speed;
frames(15);
pads = [];
assert(p.speed < speed);
assert(app.snapshot.shots.length > 0);
events.blur();
assert.equal(app.snapshot.state, "paused");
node("start").emit("click");
assert.equal(app.snapshot.state, "playing");
app.snapshot.state = "crashing";
app.snapshot.deathTime = 1.2;
app.pause();
frames(30);
assert.equal(app.snapshot.deathTime, 1.2);
app.pause();
assert.equal(app.snapshot.state, "crashing");
app.snapshot.score = 1250;
app.snapshot.state = "over";
frames(1);
assert(!node("overlay").hidden);
assert(!node("result").hidden);
assert.equal(saved.get("moon-patrol-best"), "1250");
node("start").emit("click");
assert.equal(app.snapshot.state, "playing");
assert.equal(app.snapshot.score, 0);
assert.equal(saved.get("moon-patrol-best"), "1250");
assert.equal(depth, 0);
console.log(
  "PASS: Moon Patrol title, start, keyboard speed/jump/paired fire, touch, gamepad, pause/blur/crash transition, results, restart, high scores, Canvas balance.",
);
