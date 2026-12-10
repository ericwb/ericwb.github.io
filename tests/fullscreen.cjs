const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const script = fs.readFileSync("dist/fullscreen.js", "utf8");
function environment({
  native = false,
  reject = false,
  coarse = false,
  loading = false,
  immersive = false,
} = {}) {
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
    parent = node(),
    tools = node(),
    header = node(),
    root = node();
  canvas.getAttribute = (k) => (k === "width" ? "1200" : "800");
  if (immersive) stage.dataset.arcadeImmersive = "";
  touch.parentNode = parent;
  touch.nextSibling = null;
  tools.parentNode = header;
  tools.nextSibling = null;
  button.closest = () => tools;
  header.insertBefore = (n) => {
    n.parentNode = header;
  };
  parent.insertBefore = (n) => {
    n.parentNode = parent;
  };
  stage.append = (n) => {
    n.parentNode = stage;
  };
  stage.querySelector = () => canvas;
  stage.querySelectorAll = () => (touch.parentNode === stage ? [touch] : []);
  let domAvailable = !loading;
  const doc = {
    body,
    documentElement: root,
    readyState: loading ? "loading" : "complete",
    getElementById: (id) =>
      !domAvailable
        ? null
        : id === "fullscreen"
          ? button
          : id === "stage"
            ? stage
            : null,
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
    root.requestFullscreen = async () => {
      if (reject) throw Error("not allowed");
      doc.fullscreenElement = root;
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
    tools,
    header,
    root,
    ready() {
      domAvailable = true;
      doc.readyState = "interactive";
      events.DOMContentLoaded();
    },
    events,
    winEvents,
    doc,
  };
}
(async () => {
  // Immersive: the buttons stay out of the game and no room is kept for
  // them, so the canvas takes the whole height of the screen.
  {
    const im = environment({ native: true, immersive: true });
    await im.button.handlers.click();
    assert(im.stage.classList.contains("arcade-is-fullscreen"));
    assert.equal(im.tools.parentNode, im.header, "immersive: the buttons are not brought over the game");
    assert.equal(im.stage.style["--arcade-tools-height"], "0px");
    assert.equal(im.stage.style["--arcade-canvas-width"], "1350px", "immersive: 900 px tall at 3:2 is 1350 px wide");
    await im.doc.exitFullscreen();
    assert(!im.stage.classList.contains("arcade-is-fullscreen"), "leaving native full screen restores the page");
  }
  let e = environment({ native: true, coarse: true });
  await e.button.handlers.click();
  assert.equal(e.doc.fullscreenElement, e.root);
  assert.equal(e.button["aria-pressed"], "true");
  assert.equal(e.tools.parentNode, e.stage);
  assert(e.canvas.focused);
  assert.equal(e.touch.parentNode, e.stage);
  assert.equal(e.stage.style["--arcade-canvas-width"], "1158px");
  await e.button.handlers.click();
  assert.equal(e.doc.fullscreenElement, null);
  assert.equal(e.tools.parentNode, e.header);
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
  e = environment({ native: true, loading: true });
  assert.equal(
    e.button.handlers.click,
    undefined,
    "Handler must wait for DOM readiness",
  );
  e.ready();
  await e.button.handlers.click();
  assert.equal(e.doc.fullscreenElement, e.root);
  assert.equal(e.tools.parentNode, e.stage);
  e.doc.fullscreenElement = null;
  e.events.fullscreenchange();
  assert.equal(e.tools.parentNode, e.header);
  assert(
    !e.body.classList.contains("arcade-fullscreen-open"),
    "Browser Escape must restore page",
  );
  const files = [
    "frogs-and-flies.html",
    ...[
      "airwolf",
      "sopwith",
      "fishing-derby",
      "cosmic-ark",
      "atlantis",
      "zaxxon",
      "demolition-derby",
      "moon-patrol",
      "spy-hunter",
      "double-dragon",
    "scorched-earth",
    "solitaire",
    "craps",
    "seaquest",
    "mahjongg-1998",
    "mahjong",
    ].map((g) => g + "/index.html"),
  ];
  for (const file of files) {
    const s = fs.readFileSync("dist/" + file, "utf8");
    assert(s.includes('id="fullscreen"'), file);
    // Solitaire and Mahjongg 1998 have no pause and keep sound in the game toolbar;
    // Craps has neither. Their headers keep only Full screen.
    // Mahjong has no pause: its clock stops on its own while the tab is hidden.
    const controls = /^(solitaire|mahjongg-1998|craps)\//.test(file)
      ? ["fullscreen"]
      : file.startsWith("mahjong/")
        ? ["sound", "fullscreen"]
        : ["sound", "pause", "fullscreen"];
    const pauseTag = s.match(/<button\b[^>]*id="pause"[^>]*>/)?.[0];
    if (controls.includes("pause"))
      assert(
        /\bdisabled\b/.test(pauseTag),
        "Pause must initially be disabled: " + file,
      );
    const header = s.match(
      /<header class="arcade-header">([\s\S]*?)<\/header>/,
    )?.[1];
    assert(header, "Missing common header: " + file);
    assert.deepEqual(
      [...header.matchAll(/<button\b[^>]*id="([^"]+)"/g)].map((m) => m[1]),
      controls,
      "Control order differs: " + file,
    );
    for (const id of controls)
      assert.equal(
        [...s.matchAll(new RegExp('id="' + id + '"', "g"))].length,
        1,
        "Duplicate control " + id + ": " + file,
      );
    assert(
      /id="fullscreen"[^>]*>\s*Full screen\s*<\/button\s*>/.test(header),
      "Fullscreen must have a text label: " + file,
    );
    assert(
      !controls.includes("pause") ||
        /id="pause"[^>]*>\s*Pause\s*<\/button\s*>/.test(header),
      "Pause must have the same label: " + file,
    );

    assert(
      !/<script\b[^>]*src="[^"\s]*fullscreen\.js/.test(s),
      "Must not depend on the failed external download: " + file,
    );
    const embedded = s.match(
      /<script id="arcade-screen-controls">\n([\s\S]*?)\n<\/script>/,
    );
    assert(embedded, "Missing in-page fullscreen controller: " + file);
    assert.equal(
      embedded[1],
      script.trim(),
      "Outdated embedded controller; run node scripts/sync-fullscreen.mjs: " +
        file,
    );
    const styles = s.match(
      /<style id="arcade-screen-styles">\n([\s\S]*?)\n<\/style>/,
    );
    assert.equal(
      styles?.[1],
      fs.readFileSync("dist/fullscreen.css", "utf8").trim(),
      "In-page styles out of sync: " + file,
    );
  }
  console.log(
    "PASS: all seventeen self-contained game fullscreen controls, no external control downloads, consistent header placement/order/text, control group retained in fullscreen and restored on exit, DOM-ready bootstrap, document-level native entry/exit, browser Escape, touch controls, canvas aspect sizing, unavailable/rejected native fallback, Escape, labels and focus.",
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
