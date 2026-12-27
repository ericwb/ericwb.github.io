import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const script = fs.readFileSync("dist/arcade.js", "utf8");
const html = fs.readFileSync("dist/index.html", "utf8");
const markup = [...html.matchAll(/<a class="game-card\b[^\n]+<\/a>/g)].map(
  (m) => m[0],
);
assert.equal(markup.length, 27);
assert.match(html, /arcade-preview\.js\?v=[a-z0-9-]+/);
for (const card of markup) {
  const path = card.match(/href="([^"?]+)/)[1]
    .replace(/\/$/, "")
    .replace(/\.html$/, "");
  const preview = `dist/previews/${path}.mp4`;
  assert.ok(fs.existsSync(preview), `${path} needs a gameplay preview`);
  assert.ok(fs.statSync(preview).size > 10_000, `${path} preview is empty`);
}
const key = "little-arcade-selected-game";
function page(
  saved = new Map(),
  { blocked = false, reorder = false, version = "original" } = {},
) {
  const events = {},
    docEvents = {},
    frames = [];
  function element() {
    const handlers = {},
      classes = new Set(),
      attributes = {};
    return {
      handlers,
      attributes,
      textContent: "",
      classList: {
        toggle: (name, on) => (on ? classes.add(name) : classes.delete(name)),
        contains: (name) => classes.has(name),
      },
      addEventListener: (name, fn) => (handlers[name] = fn),
      setAttribute: (name, value) => (attributes[name] = value),
      emit: (name, event = {}) => handlers[name]?.(event),
    };
  }
  let shelf;
  const cards = (reorder ? [...markup].reverse() : markup).map(
    (source, index) => {
      const c = element(),
        title = source.match(/<h2>(.*?)<\/h2>/)[1].replace(/<[^>]+>/g, ""),
        best = element();
      best.textContent = source.match(/class="card-record"[^>]*>.*?<strong>(.*?)<\/strong>/)?.[1] ?? "";
      const record = {
        dataset: {
          scoreKeys: source.match(/data-score-keys="([^"]+)"/)?.[1],
          scoreUnit: source.match(/data-score-unit="([^"]*)"/)?.[1] ?? "",
          scorePrefix: source.match(/data-score-prefix="([^"]*)"/)?.[1],
        },
        querySelector: () => best,
      };
      const href =
        source.match(/href="([^"]+)"/)[1].split("?")[0] + "?v=" + version;
      Object.assign(c, {
        title,
        href,
        record,
        best,
        offsetLeft: 32 + index * 664,
        offsetWidth: 640,
        focusCount: 0,
        getAttribute: (name) => (name === "href" ? href : c.attributes[name]),
        querySelector: (selector) =>
          selector === "h2" ? { textContent: title } : record,
        focus() {
          this.focusCount++;
        },
      });
      return c;
    },
  );
  shelf = element();
  Object.assign(shelf, {
    clientWidth: 1100,
    scrollWidth: cards.at(-1).offsetLeft + 672,
    scrollLeft: 0,
    querySelectorAll: () => cards,
    scrollTo(options) {
      this.lastScroll = options;
      this.scrollLeft = options.left;
    },
  });
  const dots = element();
  dots.children = [];
  dots.append = (b) => dots.children.push(b);
  const position = element(),
    controls = element(),
    previous = element(),
    next = element();
  const parts = {
    ".games": shelf,
    ".carousel-controls": controls,
    ".carousel-dots": dots,
    ".carousel-position": position,
    "#previous-game": previous,
    "#next-game": next,
  };
  const carousel = { querySelector: (selector) => parts[selector] };
  vm.runInNewContext(script, {
    document: {
      activeElement: shelf,
      querySelector: () => carousel,
      createElement: element,
      addEventListener: (name, fn) => (docEvents[name] = fn),
    },
    window: { addEventListener: (name, fn) => (events[name] = fn) },
    matchMedia: () => ({ matches: false }),
    localStorage: {
      getItem: (name) => {
        if (blocked) throw Error("Storage denied");
        return saved.get(name) ?? null;
      },
      setItem: (name, value) => {
        if (blocked) throw Error("Storage denied");
        saved.set(name, value);
      },
    },
    requestAnimationFrame: (fn) => {
      frames.push(fn);
      return frames.length;
    },
  });
  return {
    cards,
    shelf,
    dots,
    position,
    controls,
    events,
    previous,
    next,
    selected: () => cards.find((c) => c.classList.contains("is-selected")),
    flush() {
      while (frames.length) frames.shift()();
    },
    key(name) {
      docEvents.keydown({
        key: name,
        target: { closest: () => null },
        preventDefault() {},
      });
    },
    target(index) {
      return Math.max(
        0,
        Math.min(
          shelf.scrollWidth - shelf.clientWidth,
          cards[index].offsetLeft -
            (shelf.clientWidth - cards[index].offsetWidth) / 2,
        ),
      );
    },
  };
}
const saved = new Map();
let view = page(saved);
assert.equal(view.selected().title, "Airwolf");
assert.equal(view.controls.hidden, false);
view.cards[18].emit("click");
assert.equal(saved.get(key), "moon-patrol/");
// Clicking LITTLE ARCADE creates a new page; it must center the game just opened.
view = page(saved);
assert.equal(view.selected().title, "Moon Patrol");
assert.equal(view.shelf.scrollLeft, view.target(18));
assert.equal(view.shelf.lastScroll.behavior, "instant");
assert.equal(view.position.textContent, "19 / 27");
assert(
  view.cards.every((c) => c.focusCount === 0),
  "Restoring selection must not steal keyboard focus",
);
view.key("ArrowRight");
assert.equal(view.selected().title, "Scorched Earth");
view.key("ArrowRight");
assert.equal(view.selected().title, "Seaquest");
view.key("ArrowRight");
assert.equal(view.selected().title, "Solitaire");
view.key("ArrowRight");
assert.equal(view.selected().title, "Sopwith");
view.key("ArrowRight");
assert.equal(view.selected().title, "Spy Hunter");
view.key("ArrowRight");
assert.equal(view.selected().title, "Sudoku");
assert.equal(saved.get(key), "sudoku/");
saved.set("sudoku-solved", "4");
view.events.pageshow();
assert.equal(view.cards[24].best.textContent, "4");
saved.set("last-battery-best-regular", "8800");
saved.set("last-battery-best-veteran", "12450");
view.events.pageshow();
assert.equal(view.cards[14].best.textContent, "12,450");
assert.equal(view.cards[14].title, "Last Battery");
saved.set("blackjack-best-bank", "1240");
view.events.pageshow();
assert.equal(view.cards[2].best.textContent, "$1,240");
saved.set("chinese-checkers-wins", "2");
view.events.pageshow();
assert.equal(view.cards[3].title, "Chinese Checkers");
assert.equal(view.cards[3].best.textContent, "2 vs CPU");
saved.set("craps-best-bank", "2500");
view.events.pageshow();
assert.equal(view.cards[5].best.textContent, "$2,500");
view.key("ArrowRight");
assert.equal(view.selected().title, "Understory");
saved.set("understory-best", "9");
view.events.pageshow();
assert.equal(view.cards[25].best.textContent, "9 of 24 stars");
view.key("ArrowRight");
assert.equal(view.selected().title, "Zaxxon");
view.next.emit("click");
assert.equal(view.selected().title, "Airwolf");
view.dots.children[15].emit("click");
assert.equal(saved.get(key), "demolition-derby/");
view = page(saved);
assert.equal(view.selected().title, "Last Car Standing");
view.key("ArrowRight");
assert.equal(view.selected().title, "Mahjong");
assert.equal(saved.get(key), "mahjong/");
saved.set("mahjong-wins", "3");
view.key("ArrowRight");
assert.equal(view.selected().title, "Mahjongg 1998");
assert.equal(saved.get(key), "mahjongg-1998/");
saved.set("mahjongg-1998-best-time", "245");
view.events.pageshow();
assert.equal(view.cards[16].best.textContent, "3");
assert.equal(view.cards[17].best.textContent, "245 sec");
view.key("ArrowLeft");
view.key("ArrowLeft");
view.dots.children[9].emit("click");
assert.equal(view.selected().title, "Fox and Geese");
assert.equal(saved.get(key), "fox-and-geese/");
// Swipes update the saved selection as well.
view.shelf.emit("wheel");
view.shelf.scrollLeft = view.target(10);
view.shelf.emit("scroll");
view.flush();
assert.equal(view.selected().title, "Frogs & Flies");
assert.equal(saved.get(key), "frogs-and-flies.html");
// The browser's back/forward cache may restore a document with a stale scroll offset.
view.shelf.scrollLeft = 0;
view.events.pageshow();
assert.equal(view.shelf.scrollLeft, view.target(10));
assert.equal(view.shelf.lastScroll.behavior, "instant");
saved.set("fishing-derby-wins", "7");
view.events.pageshow();
assert.equal(view.cards[8].best.textContent, "7 vs CPU");
assert.equal(view.cards[13].best.textContent, "5 built-in books");
saved.set("dead-of-night-best", "61200");
view.events.pageshow();
assert.equal(view.cards[6].title, "Dead of Night");
assert.equal(view.cards[6].best.textContent, "61,200");
saved.set("gem-burrow-best", "12500");
view.events.pageshow();
assert.equal(view.cards[11].title, "Gem Burrow");
assert.equal(view.cards[11].best.textContent, "12,500");
saved.set("grumpy-worm-best", "9400");
view.events.pageshow();
assert.equal(view.cards[12].title, "Grumpy Worm");
assert.equal(view.cards[12].best.textContent, "9,400");
view.events.resize();
assert.equal(view.shelf.scrollLeft, view.target(10));
view.cards[18].emit("auxclick");
assert.equal(saved.get(key), "moon-patrol/");
view = page(saved, { reorder: true, version: "new-cache-tag" });
assert.equal(view.selected().title, "Moon Patrol");
assert.equal(view.shelf.scrollLeft, view.target(markup.length - 1 - 18));
view = page(new Map([[key, "removed-game/"]]));
assert.equal(view.selected().title, "Airwolf");
view = page(new Map(), { blocked: true });
view.cards[8].emit("click");
view.events.pageshow();
assert.equal(view.selected().title, "Fishing Derby");
console.log(
  "PASS: game-click return, instant centering, keyboard/dots/arrows, swipes, back/forward cache, resize, stable identities across reorder/version changes, unavailable storage and score refresh.",
);
