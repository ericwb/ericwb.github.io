import assert from "node:assert/strict";
const events = {},
  nodes = new Map(),
  touch = [];
let raf,
  now = 0,
  depth = 0,
  pads = [];
const saved = [];
const gradient = { addColorStop() {} };
const ctx = new Proxy(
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
    classList: { add: (k) => classes.add(k), remove: (k) => classes.delete(k) },
    addEventListener: (t, f) => (handlers[t] = f),
    emit(t, e = {}) {
      (handlers[t] ?? n["on" + t])?.({
        target: n,
        preventDefault() {},
        pointerId: 1,
        ...e,
      });
    },
    getContext: () => ctx,
    getBoundingClientRect: () => ({ width: 1200, height: 800 }),
    setAttribute() {},
    setPointerCapture() {},
    focus() {},
    requestFullscreen: () => Promise.resolve(),
  };
  nodes.set(id, n);
  return n;
}
for (const k of ["left", "right", "gas", "reverse", "handbrake", "boost"]) {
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
globalThis.localStorage = {
  getItem: () => null,
  setItem(k, v) {
    saved.push([k, v]);
  },
};
await import("../dist/demolition-derby/game.mjs");
const app = window.DemolitionDerby;
function frames(n) {
  for (let i = 0; i < n; i++) {
    now += 1000 / 60;
    raf(now);
  }
}
function key(code, type = "keydown") {
  events[type]({ code, target: { tagName: "CANVAS" }, preventDefault() {} });
}
function startFromMenu() {
  node("start").emit("click");
  if (app.snapshot.state === "selecting") {
    assert(!node("garage").hidden);
    assert(app.launchVehicle());
    assert.equal(node("pause").disabled,false,"Starting the round must enable Pause");
  }
}
assert.equal(node("pause").disabled,true,"Pause must be disabled before starting");
// Initial garage stays frozen, offers only legal vehicles and applies a choice.
node("start").emit("click");
assert.equal(app.snapshot.state, "selecting");
assert.equal(node("pause").disabled,true,"Pause must stay disabled while choosing a car");
assert(!node("garage").hidden);
const selectionTime = app.snapshot.time;
frames(15);
assert.equal(app.snapshot.time, selectionTime);
node("vehicle-choice").value = "woodwagon";
node("vehicle-choice").emit("change");
assert.equal(app.snapshot.cars[0].vehicle, "woodwagon");
assert(node("vehicle-stats").innerHTML.includes("Durability"));
node("vehicle-choice").value = "fullsedan";
node("vehicle-choice").emit("change");
assert(app.launchVehicle());
    assert.equal(node("pause").disabled,false,"Starting the round must enable Pause");
// Return to title flow for the existing control checks.
app.snapshot.state = "over";
frames(1);
frames(10);
assert.equal(app.snapshot.time, 0, "Title screen advanced the derby");
startFromMenu();
assert(node("overlay").hidden);
assert.equal(app.snapshot.state, "countdown");
frames(30);
key("KeyP");
const count = app.snapshot.countdown;
frames(20);
assert.equal(app.snapshot.countdown, count);
key("Escape");
frames(170);
assert.equal(app.snapshot.state, "playing");
let p = app.snapshot.cars[0];
const y = p.y;
key("ArrowUp");
frames(18);
key("ArrowUp", "keyup");
assert(p.y < y - 6, "Throttle key failed");
const a = p.a;
key("ArrowRight");
frames(14);
key("ArrowRight", "keyup");
assert(p.a > a, "Steering key failed");
key("Space");
key("ShiftLeft");
key("KeyW");
frames(2);
assert(p.brake && p.boosting, "Handbrake or boost keys failed");
key("Space", "keyup");
key("ShiftLeft", "keyup");
key("KeyW", "keyup");
node("touch-gas").emit("pointerdown");
node("touch-boost").emit("pointerdown");
frames(2);
assert(p.boosting);
node("touch-gas").emit("pointerup");
node("touch-boost").emit("pointercancel");
frames(2);
assert(!p.boosting, "Touch boost stuck after cancellation");
key("KeyP");
const frozen = JSON.stringify(app.snapshot.cars);
frames(10);
assert.equal(JSON.stringify(app.snapshot.cars), frozen);
startFromMenu();
assert.equal(app.snapshot.state, "playing");
pads = [
  {
    axes: [-1],
    buttons: Array.from({ length: 16 }, (_, i) => ({
      value: i === 7 ? 1 : 0,
      pressed: false,
    })),
  },
];
frames(3);
pads = [];
assert(p.steer < 0, "Gamepad steering failed");
events.blur();
assert.equal(app.snapshot.state, "paused");
startFromMenu();
app.snapshot.state = "finishing";
app.snapshot.finishAge = 0.7;
app.pause();
frames(10);
assert.equal(app.snapshot.finishAge, 0.7);
app.pause();
assert.equal(app.snapshot.state, "finishing");
app.snapshot.winner = 0;
app.snapshot.qualified = true;
app.snapshot.placement = 1;
app.snapshot.score = 1250;
frames(150);
assert.equal(app.snapshot.round, 2, "Winning did not advance to a new round");
assert.equal(app.snapshot.mode, "race", "Round two should be a survival race");
assert.equal(app.snapshot.state, "selecting");
assert(!node("garage").hidden);
assert(node("garage-grid").textContent.includes("POSITION 1"));
assert(app.launchVehicle());
    assert.equal(node("pause").disabled,false,"Starting the round must enable Pause");
assert.equal(app.snapshot.state, "countdown");
assert(node("overlay").hidden, "Winning reopened the menu");
assert.equal(app.snapshot.score, 1250);
assert.equal(app.snapshot.cars[0].health, 100);
app.pause();
const nextCountdown = app.snapshot.countdown;
frames(15);
assert.equal(app.snapshot.countdown, nextCountdown);
app.pause();
app.snapshot.state = "over";
frames(1);
assert(!node("overlay").hidden && !node("result").hidden);
node("difficulty").value = "rookie";
startFromMenu();
assert.equal(app.snapshot.cars.length, 5);
assert.equal(app.snapshot.score, 0);
assert.equal(app.snapshot.state, "countdown");
assert.equal(depth, 0, "Unbalanced Canvas state");
console.log(
  "PASS: title/start/countdown, keyboard driving, handbrake/boost, touch cancellation, gamepad, pause/blur/finale, results/restart and Canvas state",
);

const { createGame } = await import("../dist/demolition-derby/model.mjs");
Object.assign(app.snapshot, createGame({ round: 6 }));
app.snapshot.state = "playing";
assert(app.snapshot.towing);
key("ArrowUp");
frames(6);
key("ArrowUp", "keyup");
assert.equal(app.snapshot.playerId, 0);
assert(app.snapshot.cars[0].rv.attached);
Object.assign(app.snapshot, createGame({ round: 8 }));
app.snapshot.state = "finishing";
app.snapshot.winner = 0;
app.snapshot.qualified = true;
app.snapshot.placement = 1;
app.snapshot.finishAge = 2.5;
frames(12);
assert.equal(app.snapshot.state, "complete");
assert(!node("overlay").hidden && !node("result").hidden);
assert(node("title").innerHTML.includes("complete"));
startFromMenu();
assert.equal(app.snapshot.round, 1);
assert.equal(app.snapshot.score, 0);
assert.equal(app.snapshot.state, "countdown");
assert.equal(depth, 0);
console.log(
  "PASS: RV event controls, final champion screen and starting a fresh eight-event tour",
);

events.keydown({
  code: "KeyT",
  shiftKey: true,
  target: { tagName: "CANVAS" },
  preventDefault() {},
});
assert(!node("test-overlay").hidden);
assert.equal(app.snapshot.state, "paused");
const testFreeze = app.snapshot.countdown;
frames(10);
assert.equal(app.snapshot.countdown, testFreeze);
key("Escape");
assert(node("test-overlay").hidden);
assert.equal(app.snapshot.state, "countdown");
app.pause();
app.openTester();
key("Escape");
assert.equal(
  app.snapshot.state,
  "paused",
  "Tester resumed an already-paused game",
);
app.pause();
app.openTester();
key("Digit4");
assert.equal(app.snapshot.round, 4);
assert.equal(app.snapshot.mode, "figure8");
assert(node("test-overlay").hidden && node("overlay").hidden);
for (let round = 1; round <= 8; round++) {
  assert(app.testRound(round));
  assert.equal(app.snapshot.round, round);
  assert.equal(app.snapshot.state, "countdown");
}
const unchanged = app.snapshot;
assert.equal(app.testRound(9), false);
assert.equal(app.snapshot, unchanged);
const savesBefore = saved.length;
app.snapshot.state = "over";
app.snapshot.score = 999999;
frames(1);
assert.equal(saved.length, savesBefore, "Test run changed saved best score");
assert(node("status").textContent.startsWith("TEST ROUND 8/8"));
startFromMenu();
assert.equal(app.snapshot.round, 1);
app.snapshot.state = "over";
frames(1);
assert(saved.length > savesBefore, "Normal play remained in test mode");
assert.equal(depth, 0);
console.log(
  "PASS: hidden hotkey, pause/cancel, number-key event jump, all eight rounds, invalid round rejection and test-score isolation",
);
