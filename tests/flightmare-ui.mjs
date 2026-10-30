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
    disabled: false,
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
    addEventListener: (t, f) => (handlers[t] = fnSafe(f)),
    emit(t, e = {}) {
      handlers[t]?.({ target: n, preventDefault() {}, pointerId: 1, ...e });
    },
    getContext: () => context,
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: 1200,
      height: 840,
    }),
    setAttribute() {},
    setPointerCapture() {},
    focus() {},
    requestFullscreen: () => Promise.resolve(),
  };
  nodes.set(id, n);
  return n;
}
function fnSafe(f) {
  return f;
}
for (const code of [
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "ArrowUp",
  "ArrowDown",
  "Space",
  "KeyR",
]) {
  const n = node(`touch-${code}`);
  n.dataset.key = code;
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
const records=new Map([["flightmare-best","37"]]);globalThis.localStorage={getItem:k=>records.get(k)??null,setItem:(k,v)=>records.set(k,v)};
await import("../dist/flightmare/game.mjs");
const app = window.Flightmare;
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
assert.equal(app.snapshot.phase, "map");
const x = app.snapshot.player.x;
key("ArrowRight");
frames(8);
key("ArrowRight", "keyup");
assert(app.snapshot.player.x > x);
key("Digit5");
frames(2);
key("Digit5", "keyup");
const stopped = app.snapshot.player.x;
frames(10);
assert.equal(app.snapshot.player.x, stopped);
const enemy = app.snapshot.enemies[0];
app.snapshot.player.x = enemy.x + 250;
app.snapshot.player.z = enemy.z;
app.snapshot.selected = enemy.id;
key("Space");
frames(10);
assert.equal(app.snapshot.phase, "combat");
assert.equal(app.snapshot.player.ammo, 20, "engage press must not waste ammo");
key("Space", "keyup");
key("Space");
frames(15);
key("Space", "keyup");
assert(app.snapshot.player.ammo < 20);
const h = app.snapshot.player.h,
  z = app.snapshot.player.z;
key("ArrowDown");
key("KeyW");
frames(12);
key("ArrowDown", "keyup");
key("KeyW", "keyup");
assert(app.snapshot.player.h < h);
assert(app.snapshot.player.z < z);
key("KeyP");
let time = app.snapshot.time;
frames(30);
assert.equal(app.snapshot.time, time);
assert(!node("overlay").hidden);
node("start").emit("click");
assert(node("overlay").hidden);
key("Tab");
assert.equal(app.snapshot.phase, "map");
node("game").emit("pointerdown", { clientX: 712.5, clientY: 405.3 });
assert.equal(app.snapshot.auto, "blimp", "clicking blimp plots course");
node("target").emit("click");
assert.notEqual(app.snapshot.selected, "blimp");
node("touch-KeyD").emit("pointerdown");
frames(8);
node("touch-KeyD").emit("pointerup");
assert.equal(app.snapshot.player.heading, 1);
events.blur();
time = app.snapshot.time;
frames(20);
assert.equal(app.snapshot.time, time);
node("restart").emit("click");
assert.equal(app.snapshot.planes, 3);
assert.equal(app.snapshot.wave, 1);
app.snapshot.phase = "over";
app.snapshot.deadReason = "Test campaign end";
frames(130);
assert(!node("overlay").hidden);
assert(node("description").textContent.includes("Test campaign end"));
assert(node("phase").disabled);
node("difficulty").value = "hard";
node("start").emit("click");
assert.equal(app.snapshot.player.ammo, 12);
assert.equal(app.snapshot.phase, "map");
assert.equal(depth, 0, "Canvas state must balance");
console.log(
  "Flightmare UI passed: map click/steering, engagement latch, independent flight axes, keyboard/touch, pause/blur, results/restart",
);

assert(node('best').textContent.includes('37'),'Saved record appears on load');
app.start();
app.snapshot.score=60;frames(1);assert.equal(records.get('flightmare-best'),'60');
app.start();frames(1);assert.equal(records.get('flightmare-best'),'60','Restart keeps saved high score');
