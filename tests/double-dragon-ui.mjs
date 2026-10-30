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
    value: id === "difficulty" ? "normal" : id === "mode" ? "solo" : "",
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
for (let player = 0; player < 2; player++)
  for (const k of ["up", "left", "down", "right", "punch", "kick", "jump"]) {
    const n = node("touch-" + player + "-" + k);
    n.dataset = { key: k, player: String(player) };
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
const saved = new Map([["double-dragon-best", "800"]]);
globalThis.localStorage = {
  getItem: (k) => saved.get(k) ?? null,
  setItem: (k, v) => saved.set(k, v),
};
await import("../dist/double-dragon/game.mjs");
const app = window.DoubleDragon;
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
assert(node("pause").disabled);
assert.equal(node("best").textContent, "BEST 800");
assert(node("classic").disabled);
node("start").emit("click");
assert(node("overlay").hidden);
assert(!node("pause").disabled);
let g = app.snapshot,
  p = g.players[0];
const initial = p.x;
key("ArrowRight");
frames(12);
key("ArrowRight", "keyup");
assert(p.x > initial + 25, "Solo arrow controls");
key("KeyJ");
frames(3);
key("KeyJ", "keyup");
assert.equal(p.action.kind, "punch");
frames(30);
key("KeyP");
const time = g.time;
frames(20);
assert.equal(g.time, time);
assert.equal(g.state, "paused");
key("Escape");
assert.equal(g.state, "playing");
node("touch-0-jump").emit("pointerdown");
frames(10);
node("touch-0-jump").emit("pointercancel");
assert(p.h > 20);
assert(!node("touch-0-jump").classList.contains("active"));
frames(60);
pads = [{ axes: [-1, 0], buttons: [] }];
const before = p.x;
frames(10);
pads = [];
assert(p.x < before);
events.blur();
assert.equal(g.state, "paused");
node("start").emit("click");
assert.equal(g.state, "playing");
g.state = "stageclear";
g.stateTime = 1;
app.pause();
frames(20);
assert.equal(g.stateTime, 1);
app.pause();
assert.equal(g.state, "stageclear");
g.score = 1500;
g.state = "won";
frames(1);
assert(!node("overlay").hidden);
assert(!node("result").hidden);
assert(node("pause").disabled);
assert.equal(saved.get("double-dragon-best"), "1500");
node("mode").value = "coop";
node("mode").emit("change");
assert(!node("p2-touch").hidden);
assert(!node("classic").disabled);
node("start").emit("click");
g = app.snapshot;
assert.equal(g.players.length, 2);
assert(!g.classic);
assert.equal(g.score, 0);
assert(!node("pause").disabled);
const x0 = g.players[0].x,
  x1 = g.players[1].x;
key("ArrowRight");
frames(10);
key("ArrowRight", "keyup");
assert.equal(g.players[0].x, x0);
assert(g.players[1].x > x1);
key("Digit2");
frames(3);
key("Digit2", "keyup");
assert.equal(g.players[1].action.kind, "kick");
key("KeyD");
frames(10);
key("KeyD", "keyup");
assert(g.players[0].x > x0);
node("touch-1-up").emit("pointerdown");
const y1 = g.players[1].y;
frames(15);
node("touch-1-up").emit("pointerup");
assert(g.players[1].y < y1);
pads = [null, { axes: [0, 1], buttons: [] }];
const y = g.players[1].y;
frames(12);
pads = [];
assert(g.players[1].y > y);
assert.equal(saved.get("double-dragon-best"), "1500");
assert.equal(depth, 0, "Canvas state must balance");
console.log(
  "PASS: Double Dragon title/pause, solo keyboard alternatives, co-op input isolation, touch cancellation, both gamepad slots, blur, transition pause/resume, victory/restart, scores and Canvas state.",
);
