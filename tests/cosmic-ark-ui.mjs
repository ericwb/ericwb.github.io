import assert from "node:assert/strict";
const events = {},
  nodes = new Map(),
  touch = [];
let raf,
  now = 0,
  depth = 0;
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
    value: id === "difficulty" ? "normal" : "",
    dataset: {},
    clientWidth: 1200,
    classList: {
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
for (const key of [
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
]) {
  const n = node(key);
  n.dataset.key = key;
  touch.push(n);
}
globalThis.document = {
  getElementById: node,
  querySelectorAll: () => touch,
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
let pendingImage;
globalThis.Image = class {
  constructor() {
    pendingImage = this;
  }
  set src(value) {
    this.url = value;
  }
};
const records=new Map([["cosmic-ark-best","37"]]);globalThis.localStorage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
await import("../dist/cosmic-ark/game.mjs");
assert.equal(
  node("start").disabled,
  true,
  "launch waits for the local asteroid artwork",
);
assert(pendingImage.url.endsWith("/cosmic-ark/assets/asteroids.png"));
pendingImage.onload();
await Promise.resolve();
await Promise.resolve();
assert.equal(node("start").disabled, false, "launch enables once sprites load");
const app = window.CosmicArk;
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
key("ArrowRight");
frames(10);
assert.equal(app.snapshot.fuel, 39);
key("ArrowRight", "keyup");
key("KeyP");
let time = app.snapshot.time;
frames(30);
assert.equal(app.snapshot.time, time);
assert(!node("overlay").hidden);
node("start").emit("click");
assert(node("overlay").hidden);
frames(10);
assert.equal(app.snapshot.fuel, 39, "pause clears held keys");
node("ArrowLeft").emit("pointerdown");
frames(1);
node("ArrowLeft").emit("pointerup");
assert.equal(app.snapshot.fuel, 38);
app.snapshot.phase = "rescue";
app.snapshot.shuttle.docked = false;
let x = app.snapshot.shuttle.x;
key("KeyA");
frames(10);
key("KeyA", "keyup");
assert(app.snapshot.shuttle.x < x);
key("Space");
frames(1);
assert.equal(app.snapshot.shuttle.beam, true);
const beamX = app.snapshot.shuttle.x,
  beamY = app.snapshot.shuttle.y;
key("ArrowRight");
key("ArrowDown");
frames(10);
assert.equal(app.snapshot.shuttle.x, beamX);
assert.equal(app.snapshot.shuttle.y, beamY);
key("Space", "keyup");
frames(5);
assert(app.snapshot.shuttle.x > beamX && app.snapshot.shuttle.y > beamY);
key("ArrowRight", "keyup");
key("ArrowDown", "keyup");
events.blur();
time = app.snapshot.time;
frames(10);
assert.equal(app.snapshot.time, time);
node("restart").emit("click");
assert.equal(app.snapshot.phase, "defense");
assert.equal(app.snapshot.fuel, 40);
app.snapshot.fuel = 1;
key("ArrowDown");
frames(1);
key("ArrowDown", "keyup");
assert.equal(app.snapshot.phase, "over");
frames(120);
assert(!node("overlay").hidden);
assert(node("description").textContent.includes("creatures rescued"));
node("start").emit("click");
assert.equal(app.snapshot.fuel, 40);
const { arkPose } = await import("../dist/cosmic-ark/model.mjs");
app.snapshot.meteors = [
  { x: 600, y: arkPose(app.snapshot).y, vx: 1, vy: 0, age: 0 },
];
frames(1);
assert(app.snapshot.arkDestroyed);
frames(120);
assert(node("title").textContent.includes("Ark is lost"));
assert(node("description").textContent.includes("meteor destroyed"));
assert.equal(depth, 0);
console.log(
  "Cosmic Ark UI passed: keyboard/touch, beam, pause, blur, results, restart and Canvas state",
);

assert(node('best').textContent.includes('37'),'Saved record appears on load');
app.start();
app.snapshot.score=60;frames(1);assert.equal(records.get('cosmic-ark-best'),'60');
app.start();frames(1);assert.equal(records.get('cosmic-ark-best'),'60','Restart keeps saved high score');
