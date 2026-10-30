const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const script = fs.readFileSync("dist/fullscreen.js", "utf8");
function environment({ native = false, reject = false, coarse = false } = {}) {
  const events = {},
    winEvents = {};
  function node() {
    const handlers = {},
      classes = new Set();
    return {
      handlers,
      hidden: false,
      style: {
        setProperty(k, v) {
          this[k] = v;
        },
      },
      dataset: {},
      classList: {
        toggle(k, on) {
          on ? classes.add(k) : classes.delete(k);
        },
        contains: (k) => classes.has(k),
      },
      setAttribute(k, v) {
        this[k] = v;
      },
      addEventListener(k, fn) {
        handlers[k] = fn;
      },
      getBoundingClientRect: () => ({ height: 50 }),
      focus() {
        this.focused = true;
      },
    };
  }
  const button = node(),
    canvas = node(),
    stage = node(),
    body = node(),
    touch = node(),
    parent = node();
  canvas.getAttribute = (k) => (k === "width" ? "1200" : "800");
  touch.parentNode = parent;
  touch.nextSibling = null;
  let exit;
  parent.insertBefore = (n) => {
    n.parentNode = parent;
  };
  stage.append = (n) => {
    n.parentNode = stage;
    if (n !== touch) exit = n;
  };
  stage.querySelector = () => canvas;
  stage.querySelectorAll = () => (touch.parentNode === stage ? [touch] : []);
  const doc = {
    body,
    getElementById: (id) =>
      id === "fullscreen" ? button : id === "stage" ? stage : null,
    querySelector: () => touch,
    createElement: node,
    addEventListener: (k, fn) => (events[k] = fn),
  };
  const win = {
    innerWidth: 1600,
    innerHeight: 900,
    addEventListener: (k, fn) => (winEvents[k] = fn),
    dispatchEvent: (e) => winEvents[e.type]?.(e),
  };
  if (native) {
    stage.requestFullscreen = async () => {
      if (reject) throw Error("not allowed");
      doc.fullscreenElement = stage;
      events.fullscreenchange();
    };
    doc.exitFullscreen = async () => {
      doc.fullscreenElement = null;
      events.fullscreenchange();
    };
  }
  vm.runInNewContext(script, {
    document: doc,
    window: win,
    matchMedia: () => ({ matches: coarse }),
    Event: class {
      constructor(type) {
        this.type = type;
      }
    },
  });
  return {
    button,
    canvas,
    stage,
    body,
    touch,
    parent,
    exit,
    events,
    winEvents,
    doc,
  };
}
(async () => {
  let e = environment({ native: true, coarse: true });
  await e.button.handlers.click();
  assert.equal(e.doc.fullscreenElement, e.stage);
  assert.equal(e.button["aria-pressed"], "true");
  assert(!e.exit.hidden);
  assert(e.canvas.focused);
  assert.equal(e.touch.parentNode, e.stage);
  assert.equal(e.stage.style["--arcade-canvas-width"], "1257px");
  await e.exit.handlers.click();
  assert.equal(e.doc.fullscreenElement, null);
  assert(e.exit.hidden);
  assert.equal(e.touch.parentNode, e.parent);
  for (const config of [{}, { native: true, reject: true }]) {
    e = environment(config);
    await e.button.handlers.click();
    assert(e.stage.classList.contains("arcade-is-fullscreen"));
    assert(e.body.classList.contains("arcade-fullscreen-open"));
    e.events.keydown({
      code: "Escape",
      preventDefault() {},
      stopImmediatePropagation() {},
    });
    assert(!e.stage.classList.contains("arcade-is-fullscreen"));
    assert.equal(e.button["aria-pressed"], "false");
  }
  const files = [
    "frogs-and-flies.html",
    ...[
      "sopwith",
      "fishing-derby",
      "cosmic-ark",
      "flightmare",
      "atlantis",
      "zaxxon",
      "demolition-derby",
      "moon-patrol",
    ].map((g) => g + "/index.html"),
  ];
  for (const file of files) {
    const s = fs.readFileSync("dist/" + file, "utf8");
    assert(s.includes('id="fullscreen"'), file);
    assert(s.includes("fullscreen.js"), file);
    assert(s.includes("fullscreen.css"), file);
  }
  console.log(
    "PASS: all nine game fullscreen controls, native entry/exit, touch controls, canvas aspect sizing, unavailable/rejected native fallback, Escape, labels and focus.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
