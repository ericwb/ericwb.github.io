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
    value: id === "mode" ? "solo" : id === "difficulty" ? "normal" : "",
    dataset: {},
    clientWidth: 1200,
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
      handlers[t]?.({ target: n, preventDefault() {}, pointerId: 1, ...e });
    },
    getContext: () => context,
    setAttribute() {},
    setPointerCapture() {},
    focus() {},
    requestFullscreen: () => Promise.resolve(),
  };
  nodes.set(id, n);
  return n;
}
for (const post of ["left", "center", "right"]) {
  const b = node(post === "center" ? "center-fire" : `fire-${post}`);
  b.dataset.post = post;
  buttons.push(b);
}
globalThis.document = {
  getElementById: node,
  querySelectorAll: () => buttons,
  addEventListener: (t, f) => (events[t] = f),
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
  getItem: (key) => saved.get(key) || null,
  setItem: (key, value) => saved.set(key, value),
};
Object.defineProperty(globalThis, "navigator", {
  value: { getGamepads: () => gamepads },
  configurable: true,
});
await import("../dist/atlantis/game.mjs");
const app = window.Atlantis;
const frames = (n) => {
  for (let i = 0; i < n; i++) {
    now += 1000 / 60;
    raf(now);
  }
};
function key(code, type = "keydown") {
  events[type]({ code, target: { tagName: "CANVAS" }, preventDefault() {} });
}
assert(!node("overlay").hidden);
assert.equal(node("pause").disabled,true,"Pause must be disabled on the title screen");
node("start").emit("click");
assert.equal(node("pause").disabled,false,"Starting must enable Pause");
assert(node("overlay").hidden);
assert.equal(app.snapshot.phase, "playing");
app.snapshot.spawnTimer = 999;
key("KeyA");
frames(1);
key("KeyA", "keyup");
assert.equal(app.snapshot.shots[0].post, "left");
key("KeyP");
const time = app.snapshot.time;
frames(20);
assert.equal(app.snapshot.time, time);
assert(!node("overlay").hidden);
node("start").emit("click");
assert(node("overlay").hidden);
node("fire-right").emit("pointerdown");
frames(12);
assert(app.snapshot.shots.some((s) => s.post === "right"));
assert(node("fire-right").classList.contains("pressed"));
node("fire-right").emit("pointerup");
assert(!node("fire-right").classList.contains("pressed"));
events.blur();
let paused = app.snapshot.time;
frames(10);
assert.equal(app.snapshot.time, paused);
node("pause").emit("click");
app.snapshot.score = 4321;
app.snapshot.phase = "over";
frames(1);
assert(!node("overlay").hidden);
assert(node("pause").disabled);
assert(node("description").textContent.includes("4,321"));
assert.equal(saved.get("little-arcade-atlantis-solo-normal"), "4321");
node("mode").value = "coop";
node("mode").emit("change");
assert(node("center-fire").disabled);
node("start").emit("click");
assert.equal(app.snapshot.mode, "coop");
app.snapshot.spawnTimer = 999;
key("Space");
key("Enter");
frames(1);
assert.deepEqual(
  new Set(app.snapshot.shots.map((s) => s.post)),
  new Set(["left", "right"]),
);
key("Space", "keyup");
key("Enter", "keyup");
key("Escape");
paused = app.snapshot.time;
frames(10);
assert.equal(app.snapshot.time, paused);
node("restart").emit("click");
assert.equal(app.snapshot.shotsFired, 0);
app.snapshot.phase = "over";
frames(1);
node("mode").value = "sentries";
node("mode").emit("change");
node("start").emit("click");
key("KeyS");
frames(2);
key("KeyS", "keyup");
assert.equal(app.snapshot.shots.length, 0);
assert(app.snapshot.city[0].alive);
assert(node("center-fire").disabled);
key("ArrowLeft");
key("Space");
frames(2);
key("ArrowLeft", "keyup");
key("Space", "keyup");
assert.equal(app.snapshot.shots[0].post, "left");
app.start();
gamepads = [{ buttons: [{ pressed: true }], axes: [1] }];
frames(1);
assert.equal(app.snapshot.shots[0].post, "right");
gamepads = [];
assert.equal(depth, 0, "Canvas save/restore must remain balanced");
console.log(
  "Atlantis UI passed: keyboard/touch/gamepad firing, pause/blur, shared co-op controls, center-disabled mode, results/restart and best score",
);
