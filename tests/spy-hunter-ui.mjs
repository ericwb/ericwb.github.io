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
    classList: {
      add: (k) => classes.add(k),
      remove: (k) => classes.delete(k),
      contains: (k) => classes.has(k),
    },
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
for (const k of [
  "left",
  "right",
  "accelerate",
  "brake",
  "fire",
  "oil",
  "smoke",
  "missile",
  "call",
]) {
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
const saved = new Map([["spy-hunter-best", "800"]]);
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
};
await import("../dist/spy-hunter/game.mjs");
const app = window.SpyHunter;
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
assert(node("pause").disabled);
node("start").emit("click");
assert(node("overlay").hidden);
assert.equal(node("pause").disabled, false);
const q = app.snapshot;
q.spawnIn = 9999;
q.heliIn = 9999;
q.vanAuto = 9999;
q.player.invulnerable = 999;
const x = q.player.x;
key("ArrowRight");
frames(12);
key("ArrowRight", "keyup");
assert(q.player.x > x + 30);
key("ArrowUp");
frames(30);
key("ArrowUp", "keyup");
assert(q.player.speed > 430);
key("Space");
frames(3);
key("Space", "keyup");
assert(q.shots.length >= 2);
key("KeyZ");
frames(2);
key("KeyZ", "keyup");
assert.equal(q.player.oil, 2);
assert(q.hazards.some((h) => h.kind === "oil"));
key("KeyP");
const time = q.time;
frames(20);
assert.equal(q.time, time);
assert.equal(q.state, "paused");
assert.equal(node("pause").textContent, "Resume");
key("Escape");
assert.equal(q.state, "playing");
frames(30);
node("touch-smoke").emit("pointerdown");
frames(2);
node("touch-smoke").emit("pointerup");
assert.equal(q.player.smoke, 2);
node("touch-call").emit("pointerdown");
frames(2);
node("touch-call").emit("pointercancel");
assert(q.van);
assert(
  !touch.find((b) => b.dataset.key === "call").classList.contains("active"),
);
pads = [{ axes: [-1, -1], buttons: [{ pressed: true }] }];
const before = q.player.x;
frames(10);
pads = [];
assert(q.player.x < before);
assert(q.shots.length > 0);
events.blur();
assert.equal(q.state, "paused");
node("start").emit("click");
assert.equal(q.state, "playing");
q.state = "servicing";
q.serviceTime = 2;
q.van = {
  x: q.player.x,
  z: q.distance + 100,
  speed: 260,
  status: "approach",
  age: 0,
};
app.pause();
frames(30);
assert.equal(q.serviceTime, 2);
app.pause();
assert.equal(q.state, "servicing");
q.score = 1250;
q.state = "over";
frames(1);
assert(!node("overlay").hidden);
assert(!node("result").hidden);
assert(node("pause").disabled);
assert.equal(saved.get("spy-hunter-best"), "1250");
node("start").emit("click");
assert.equal(app.snapshot.score, 0);
assert.equal(app.snapshot.state, "playing");
assert.equal(node("pause").disabled, false);
assert.equal(saved.get("spy-hunter-best"), "1250");
assert.equal(depth, 0, "Unbalanced Canvas state");
console.log(
  "PASS: Spy Hunter title/pause availability, keyboard driving and weapons, touch release/cancel, gamepad, blur, service pause/resume, results/restart, scores and Canvas state.",
);
