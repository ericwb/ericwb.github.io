import { highScore } from "../high-scores.mjs?v=browser-records";
import {
  createGame,
  step,
  W,
  H,
  WAVES,
  engage,
  leaveCombat,
  selectTarget,
  distance,
} from "./model.mjs";
import { render, mapPoint } from "./art.mjs";
import { FlightAudio } from "./audio.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  audio = new FlightAudio(),
  keys = new Set();
let g = createGame(),
  started = false,
  paused = false,
  last = 0,
  acc = 0,
  overShown = false,
  engageQueued = false,
  blockFire = false,
  lastNotice = "",
  hudClock = 0;
const record = highScore(
  "flightmare-best",
  (score) => ($("best").textContent = "BEST " + score.toLocaleString()),
);
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, 2),
    w = canvas.clientWidth || W;
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(((w * H) / W) * d);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
}
new ResizeObserver(resize).observe(canvas);
resize();
function clear() {
  keys.clear();
  engageQueued = false;
  blockFire = false;
}
function overlay(show) {
  $("overlay").hidden = !show;
  $("stage").classList.toggle("menu-open", show);
}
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
  $("pause").textContent = "Pause";
  $("pause").disabled = false;
  $("phase").disabled = false;
  $("target").disabled = false;
  lastNotice = "";
}
function pause() {
  if (!started || ["over", "won"].includes(g.phase)) return;
  paused = !paused;
  clear();
  $("pause").textContent = paused ? "Resume" : "Pause";
  if (paused) {
    audio.pause();
    $("eyebrow").textContent = "AIR OPERATIONS ON HOLD";
    $("title").textContent = "Paused";
    $("description").textContent = "The front line will wait for you.";
    $("setup").hidden = true;
    $("start").textContent = "Resume campaign";
    $("restart").hidden = false;
    overlay(true);
  } else {
    overlay(false);
    audio.unlock();
    canvas.focus();
  }
}
function nextTarget() {
  if (!started || paused) return;
  const list = [...g.enemies.filter((e) => e.alive), g.blimp],
    idx = list.findIndex((e) => e.id === g.selected);
  selectTarget(g, list[(idx + 1) % list.length].id);
  canvas.focus();
}
function changePhase() {
  if (!started || paused) return;
  if (g.phase === "map") {
    engage(g);
    for (const e of g.events) audio.play(e);
  } else if (g.phase === "combat") leaveCombat(g);
  clear();
  canvas.focus();
}
$("start").addEventListener("click", () => (paused ? pause() : start()));
$("restart").addEventListener("click", start);
$("pause").addEventListener("click", pause);
$("phase").addEventListener("click", changePhase);
$("target").addEventListener("click", nextTarget);
$("sound").addEventListener("click", () => {
  audio.enabled = !audio.enabled;
  $("sound").textContent = audio.enabled ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(audio.enabled));
  if (audio.enabled) audio.unlock();
  else audio.pause();
  canvas.focus();
});
$("fullscreen").addEventListener("click", async () => {
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else await $("stage").requestFullscreen();
  } catch {}
  canvas.focus();
});
const controlled = new Set([
  "KeyR",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyQ",
  "KeyE",
  "KeyZ",
  "KeyX",
  "KeyC",
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "Space",
  "ShiftLeft",
  "ShiftRight",
  ...Array.from({ length: 9 }, (_, i) => `Numpad${i + 1}`),
  ...Array.from({ length: 9 }, (_, i) => `Digit${i + 1}`),
]);
function down(code) {
  if (!started || paused) return;
  keys.add(code);
  if (code === "Space" && g.phase === "map") {
    engageQueued = true;
    blockFire = true;
  }
}
function up(code) {
  keys.delete(code);
  if (code === "Space") blockFire = false;
}
window.addEventListener("keydown", (e) => {
  if (e.target?.tagName === "SELECT") return;
  if (controlled.has(e.code)) {
    e.preventDefault();
    if (!e.repeat) down(e.code);
  }
  if (e.code === "Tab" && started && !paused && g.phase === "combat") {
    e.preventDefault();
    leaveCombat(g);
    clear();
  }
  if (e.code === "KeyT" && !e.repeat) {
    e.preventDefault();
    nextTarget();
  }
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) pause();
});
window.addEventListener("keyup", (e) => {
  if (controlled.has(e.code)) {
    e.preventDefault();
    up(e.code);
  }
});
window.addEventListener("blur", () => {
  clear();
  if (started && !paused) pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started && !paused) pause();
});
for (const b of document.querySelectorAll("[data-key]")) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    b.setPointerCapture(e.pointerId);
    down(b.dataset.key);
    audio.unlock();
  });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"])
    b.addEventListener(t, () => up(b.dataset.key));
}
canvas.addEventListener("pointerdown", (e) => {
  if (!started || paused || g.phase !== "map") return;
  const r = canvas.getBoundingClientRect(),
    x = ((e.clientX - r.left) / r.width) * W,
    y = ((e.clientY - r.top) / r.height) * H;
  const items = [g.blimp, ...g.enemies.filter((e) => e.alive)]
    .map((t) => ({ t, p: mapPoint(t.x, t.z) }))
    .sort(
      (a, b) =>
        Math.hypot(a.p.x - x, a.p.y - y) - Math.hypot(b.p.x - x, b.p.y - y),
    );
  if (items[0] && Math.hypot(items[0].p.x - x, items[0].p.y - y) < 45)
    selectTarget(g, items[0].t.id);
  canvas.focus();
});
function held(...codes) {
  return codes.some((c) => keys.has(c)) ? 1 : 0;
}
function input() {
  const map = g.phase === "map";
  const left = held(
      "KeyA",
      "KeyQ",
      "KeyZ",
      "ArrowLeft",
      "Numpad4",
      "Numpad7",
      "Numpad1",
      "Digit4",
      "Digit7",
      "Digit1",
    ),
    right = held(
      "KeyD",
      "KeyE",
      "KeyC",
      "ArrowRight",
      "Numpad6",
      "Numpad9",
      "Numpad3",
      "Digit6",
      "Digit9",
      "Digit3",
    ),
    north = held("KeyW", "KeyQ", "KeyE"),
    south = held("KeyS", "KeyZ", "KeyX", "KeyC"),
    upKey = held(
      "ArrowUp",
      "Numpad8",
      "Numpad7",
      "Numpad9",
      "Digit8",
      "Digit7",
      "Digit9",
    ),
    downKey = held(
      "ArrowDown",
      "Numpad2",
      "Numpad1",
      "Numpad3",
      "Digit2",
      "Digit1",
      "Digit3",
    );
  const engage = engageQueued;
  engageQueued = false;
  return {
    x: right - left,
    z: south - north + (map ? downKey - upKey : 0),
    alt: map ? 0 : upKey - downKey,
    fire: !blockFire && !!held("Space"),
    engage,
    stop: !!held("Digit5", "Numpad5"),
    slow: !!held("ShiftLeft", "ShiftRight"),
    dock: !!held("KeyR"),
  };
}
function result() {
  record.submit(g.score);
  overShown = true;
  $("pause").disabled = true;
  clear();
  $("eyebrow").textContent =
    g.phase === "won" ? "OMEGA WAVE COMPLETE" : "AIR OPERATIONS ENDED";
  $("title").textContent =
    g.phase === "won" ? "The Omegans endure." : "The sky falls quiet.";
  $("description").textContent =
    `${g.deadReason || "All 24 attacks repelled."} ${WAVES[g.wave - 1]} wave · ${g.kills} threats stopped · ${g.score.toLocaleString()} points.`;
  $("setup").hidden = false;
  $("start").textContent = "Fly another campaign ↗";
  $("restart").hidden = true;
  $("phase").disabled = true;
  $("target").disabled = true;
  overlay(true);
  audio.pause();
}
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (started && !paused) {
    acc += dt;
    while (acc >= 1 / 120) {
      step(g, input(), 1 / 120);
      for (const event of g.events) audio.play(event);
      acc -= 1 / 120;
    }
  } else if (!started) g.time += dt;
  audio.update(g, started && !paused);
  if (started) record.submit(g.score);
  render(ctx, g);
  hudClock += dt;
  if (hudClock > 0.2) {
    hudClock = 0;
    $("phase").textContent =
      g.phase === "map"
        ? "Engage / Space"
        : g.phase === "combat"
          ? "Tactical map / Tab"
          : g.phase === "docked"
            ? "Resupplying…"
            : "Sortie in progress";
    $("touch-fire").textContent = g.phase === "map" ? "ENGAGE" : "FIRE";
    const target =
      g.selected === "blimp"
        ? g.blimp
        : g.enemies.find((e) => e.id === g.selected && e.alive);
    $("contact").textContent = target
      ? `${target.kind.toUpperCase()} · ${Math.round(distance(target, g.player))} m${g.auto ? " · Intercept course" : ""}`
      : "Click a contact or press T to select a target.";
    if (g.notice !== lastNotice) {
      lastNotice = g.notice;
      $("status").textContent = g.notice;
    }
  }
  if (["over", "won"].includes(g.phase) && g.phaseTime > 2 && !overShown)
    result();
  requestAnimationFrame(frame);
}
overlay(true);
requestAnimationFrame(frame);
window.Flightmare = {
  get snapshot() {
    return g;
  },
  start,
  pause,
};
