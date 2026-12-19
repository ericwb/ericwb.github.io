import { drawFrame, immersiveActive } from "../immersive-view.mjs?v=1";
import { highScore } from "../high-scores.mjs?v=browser-records";
import { createGame, step, W, H } from "./model.mjs?v=distinct-explosion-sizes";
import { render, loadArtAssets } from "./art.mjs?v=distinct-explosion-sizes";
import { SpaceAudio } from "./audio.mjs?v=distinct-explosion-sizes";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  audio = new SpaceAudio(),
  keys = new Set();
let g = createGame(),
  started = false,
  paused = false,
  last = 0,
  acc = 0,
  overShown = false;
const record = highScore(
  "cosmic-ark-best",
  (score) => ($("best").textContent = "BEST " + score.toLocaleString()),
);
// Load local textured sprites before the player can launch.
if (typeof Image !== "undefined") {
  $("start").disabled = true;
  $("start").textContent = "Loading artwork…";
  loadArtAssets()
    .then(() => {
      $("start").disabled = false;
      $("start").textContent = "Launch mission ↗";
    })
    .catch(() => {
      $("start").disabled = false;
      $("start").textContent = "Launch mission ↗";
      $("status").textContent =
        "Some artwork could not load. Refresh to try again.";
    });
}
const bindings = {
  KeyW: "ArrowUp",
  KeyS: "ArrowDown",
  KeyA: "ArrowLeft",
  KeyD: "ArrowRight",
  ArrowUp: "ArrowUp",
  ArrowDown: "ArrowDown",
  ArrowLeft: "ArrowLeft",
  ArrowRight: "ArrowRight",
  Space: "Space",
};
function clear() {
  keys.clear();
}
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, 2),
    width = canvas.clientWidth || 1200;
  canvas.width = Math.round(width * d);
  // In immersive full screen the canvas fills the screen; otherwise it keeps the world's shape.
  canvas.height = Math.round((immersiveActive($("stage")) ? canvas.clientHeight || (width * H) / W : (width * H) / W) * d);
}
new ResizeObserver(resize).observe(canvas);
resize();
function overlay(show) {
  $("overlay").hidden = !show;
  $("stage").classList.toggle("menu-open", show);
}
$("pause").disabled = true;
function start() {
  g = createGame($("difficulty").value, Date.now() >>> 0);
  started = true;
  paused = false;
  overShown = false;
  acc = 0;
  clear();
  overlay(false);
  audio.unlock();
  canvas.focus();
  $("pause").disabled = false;
  $("pause").textContent = "Pause";
  $("status").textContent =
    "Meteor defense: tap a direction to fire. Release between shots.";
}
function pause() {
  if (!started || g.phase === "over") return;
  paused = !paused;
  clear();
  $("pause").textContent = paused ? "Resume" : "Pause";
  if (paused) {
    audio.pause();
    $("eyebrow").textContent = "MISSION ON HOLD";
    $("title").textContent = "Paused";
    $("description").textContent = "Your crew is waiting. Ready when you are.";
    $("setup").hidden = true;
    $("start").textContent = "Resume mission";
    $("restart").hidden = false;
    overlay(true);
  } else {
    overlay(false);
    audio.unlock();
    canvas.focus();
  }
}
$("start").addEventListener("click", () => (paused ? pause() : start()));
$("restart").addEventListener("click", start);
$("pause").addEventListener("click", pause);
$("sound").addEventListener("click", () => {
  audio.enabled = !audio.enabled;
  $("sound").textContent = audio.enabled ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(audio.enabled));
  if (audio.enabled) audio.unlock();
  else audio.pause();
  canvas.focus();
});

window.addEventListener("keydown", (e) => {
  if (e.target?.tagName === "SELECT") return;
  if (bindings[e.code]) {
    e.preventDefault();
    if (!paused && started) keys.add(bindings[e.code]);
  }
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) pause();
});
window.addEventListener("keyup", (e) => {
  if (bindings[e.code]) {
    e.preventDefault();
    keys.delete(bindings[e.code]);
  }
});
window.addEventListener("blur", () => {
  clear();
  if (started && !paused && g.phase !== "over") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started && !paused) pause();
});
for (const button of document.querySelectorAll("[data-key]")) {
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    button.setPointerCapture(e.pointerId);
    if (!paused) keys.add(button.dataset.key);
    audio.unlock();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    button.addEventListener(type, () => keys.delete(button.dataset.key));
}
function input() {
  return {
    x: (keys.has("ArrowRight") ? 1 : 0) - (keys.has("ArrowLeft") ? 1 : 0),
    y: (keys.has("ArrowDown") ? 1 : 0) - (keys.has("ArrowUp") ? 1 : 0),
    beam: keys.has("Space"),
  };
}
function result() {
  $("pause").disabled = true;
  record.submit(g.score);
  overShown = true;
  clear();
  $("eyebrow").textContent = "SIGNAL LOST · MISSION COMPLETE";
  $("title").textContent = g.arkDestroyed
    ? "The Ark is lost."
    : "A little life, saved.";
  $("description").textContent =
    `${g.arkDestroyed ? "A meteor destroyed the mothership. " : ""}${g.rescued} creatures rescued · ${g.level} sectors reached · ${g.score.toLocaleString()} points`;
  $("setup").hidden = false;
  $("start").textContent = "Launch another mission ↗";
  $("restart").hidden = true;
  overlay(true);
}
function frame(now) {
  let dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (started && !paused) {
    acc += dt;
    while (acc >= 1 / 120) {
      const before = g.phase;
      step(g, input(), 1 / 120);
      for (const event of g.events) audio.play(event);
      if (before !== g.phase)
        $("status").textContent =
          g.phase === "rescue"
            ? "Launch downwards. Hold Space to lift creatures, then dock at the Ark above."
            : g.phase === "warp"
              ? "Both creatures safe. Heading to the next sector."
              : g.phase === "planetDefense"
                ? "Docked: tap toward the visible asteroid to fire. The Ark stays over the planet."
                : g.phase === "defense"
                  ? "Meteor defense: tap a direction to fire. Release between shots."
                  : g.arkDestroyed
                    ? "A meteor destroyed the mothership. Mission over."
                    : "Energy depleted. Your rescued creatures live on.";
      if (g.events.includes("allClear"))
        $("status").textContent = g.shuttle.docked
          ? "Asteroid threat over. Launch downwards to continue rescuing."
          : "Continue rescuing. Watch for the flashing emitters.";
      if (g.warning && g.phase === "rescue")
        $("status").textContent =
          "Asteroid inbound! Release Space and return to the Ark immediately. Weapons remain locked until you dock.";
      acc -= 1 / 120;
    }
  } else if (!started) {
    g.time += dt;
  }
  audio.beam(started && !paused && g.phase === "rescue" && g.shuttle.beam);
  if (started) record.submit(g.score);
  drawFrame(ctx, canvas, $("stage"), W, H, () => render(ctx, g));
  if (g.phase === "over" && !overShown && !paused) {
    if (g.phaseTime > 1.8) result();
  }
  requestAnimationFrame(frame);
}
overlay(true);
requestAnimationFrame(frame);
window.CosmicArk = {
  get snapshot() {
    return g;
  },
  start,
  pause,
};
