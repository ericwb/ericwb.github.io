import { createGame, step, autopilot, PIVOT, MAX_ANGLE, W, H } from "./model.mjs";
import { render } from "./art.mjs";
import { BatteryAudio } from "./audio.mjs";
import { highScore } from "../high-scores.mjs";

// Open the page with ?laser to try laser guidance: it is on from the first
// shot, and comes back three seconds after a hit knocks it out.
const laserTest = new URLSearchParams(globalThis.location?.search ?? "").has("laser");
let laserLostAt = null;

const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  audio = new BatteryAudio(),
  keys = new Set(),
  touch = new Set(),
  buttons = [...document.querySelectorAll("[data-control]")],
  DT = 1 / 120;
let g = createGame({ seed: 20261209 }),
  started = false,
  paused = false,
  last = 0,
  acc = 0,
  resultShown = false,
  lastNotice = "",
  aim = null,
  pointerFire = false,
  pointerFlak = false,
  tapFire = false,
  tapFlak = false,
  best = null;
const FIRE_KEYS = new Set(["Space", "ArrowUp", "KeyW"]),
  FLAK_KEYS = new Set(["ArrowDown", "KeyS", "KeyX", "ShiftLeft", "ShiftRight"]);
const controls = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS", "KeyX", "Space", "ShiftLeft", "ShiftRight"]);

function clear() {
  keys.clear();
  touch.clear();
  pointerFire = pointerFlak = tapFire = tapFlak = false;
  for (const b of buttons) b.classList.remove("pressed");
}
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, 2),
    w = canvas.clientWidth || W;
  canvas.width = Math.round(w * d);
  canvas.height = Math.round(((w * H) / W) * d);
  ctx.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
}
new ResizeObserver(resize).observe(canvas);
resize();

function overlay(show) {
  $("overlay").hidden = !show;
  $("stage").classList.toggle("menu-open", show);
}
function bestKey(difficulty) {
  return `last-battery-best-${difficulty}`;
}
function showBest(value) {
  $("best").textContent = value ? `Best on ${$("difficulty").selectedOptions?.[0]?.textContent ?? $("difficulty").value}: ${value.toLocaleString("en-US")}` : "No score yet on this difficulty";
}
function loadBest() {
  best = highScore(bestKey($("difficulty").value), showBest);
}

function start() {
  g = createGame({ difficulty: $("difficulty").value, seed: Date.now() >>> 0 });
  if (laserTest) g.gun.laser = true;
  laserLostAt = null;
  loadBest();
  started = true;
  paused = false;
  resultShown = false;
  acc = 0;
  aim = null;
  lastNotice = "";
  clear();
  $("pause").disabled = false;
  $("pause").textContent = "Pause";
  overlay(false);
  audio.unlock();
  canvas.focus();
}
function pause() {
  if (!started || g.phase === "over") return;
  paused = !paused;
  clear();
  $("pause").textContent = paused ? "Resume" : "Pause";
  if (paused) {
    audio.pause();
    $("eyebrow").textContent = "CEASE FIRE";
    $("title").textContent = "Paused";
    $("description").textContent = "The sky holds still until you return to the gun.";
    $("setup").hidden = true;
    $("start").textContent = "Back to the gun";
    $("restart").hidden = false;
    overlay(true);
  } else {
    overlay(false);
    audio.unlock();
    canvas.focus();
  }
}
$("start").addEventListener("click", () => (paused ? pause() : start()));
$("restart").addEventListener("click", () => {
  paused = false;
  $("setup").hidden = false;
  start();
});
$("pause").addEventListener("click", pause);
$("difficulty").addEventListener("change", loadBest);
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
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
    pause();
    return;
  }
  if (!controls.has(e.code) || !started) return;
  e.preventDefault();
  if (paused) return;
  keys.add(e.code);
  // Remember taps, so a press released before the next frame still fires.
  if (!e.repeat && FIRE_KEYS.has(e.code)) tapFire = true;
  if (!e.repeat && FLAK_KEYS.has(e.code)) tapFlak = true;
  if (e.code === "ArrowLeft" || e.code === "ArrowRight" || e.code === "KeyA" || e.code === "KeyD") aim = null;
});
window.addEventListener("keyup", (e) => {
  if (!controls.has(e.code)) return;
  if (started) e.preventDefault();
  keys.delete(e.code);
});
window.addEventListener("blur", () => {
  clear();
  if (started && !paused && g.phase !== "over") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started && !paused && g.phase !== "over") pause();
});

// Mouse and touch on the battlefield: point to aim, hold to fire.
function pointAt(e) {
  const box = canvas.getBoundingClientRect?.();
  if (!box?.width) return;
  const x = ((e.clientX - box.left) / box.width) * W,
    y = ((e.clientY - box.top) / box.height) * H;
  aim = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, Math.atan2(x - PIVOT.x, Math.max(4, PIVOT.y - y))));
}
canvas.addEventListener("pointermove", (e) => {
  if (!started || paused) return;
  if (e.pointerType === "mouse" || pointerFire) pointAt(e);
});
canvas.addEventListener("pointerdown", (e) => {
  if (!started || paused || g.phase === "over") return;
  e.preventDefault();
  canvas.setPointerCapture?.(e.pointerId);
  pointAt(e);
  if (e.button === 2) pointerFlak = true;
  else pointerFire = true;
  audio.unlock();
  canvas.focus();
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  canvas.addEventListener(type, () => {
    pointerFire = pointerFlak = false;
  });
canvas.addEventListener("contextmenu", (e) => e.preventDefault());

for (const b of buttons) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!started || paused || g.phase === "over") return;
    b.setPointerCapture?.(e.pointerId);
    touch.add(b.dataset.control);
    if (b.dataset.control === "left" || b.dataset.control === "right") aim = null;
    b.classList.add("pressed");
    audio.unlock();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    b.addEventListener(type, () => {
      touch.delete(b.dataset.control);
      b.classList.remove("pressed");
    });
}

function input() {
  const pad = (globalThis.navigator?.getGamepads?.() || []).find((p) => p?.connected !== false && p),
    axis = pad?.axes?.[0] || 0,
    rx = pad?.axes?.[2] || 0,
    ry = pad?.axes?.[3] || 0;
  let turn =
    (keys.has("ArrowRight") || keys.has("KeyD") || touch.has("right") ? 1 : 0) -
    (keys.has("ArrowLeft") || keys.has("KeyA") || touch.has("left") ? 1 : 0);
  if (Math.abs(axis) > 0.2) {
    turn = axis;
    aim = null;
  }
  let padAim = null;
  if (Math.hypot(rx, ry) > 0.5) padAim = Math.atan2(rx, Math.max(0.05, -ry));
  if (turn) aim = null;
  const tapped = { fire: tapFire, flak: tapFlak };
  tapFire = tapFlak = false;
  return {
    turn,
    aim: padAim ?? aim,
    fire: tapped.fire || keys.has("Space") || keys.has("ArrowUp") || keys.has("KeyW") || touch.has("fire") || pointerFire || !!pad?.buttons?.[0]?.pressed || !!pad?.buttons?.[7]?.pressed,
    flak: tapped.flak || keys.has("ArrowDown") || keys.has("KeyS") || keys.has("KeyX") || keys.has("ShiftLeft") || keys.has("ShiftRight") || touch.has("flak") || pointerFlak || !!pad?.buttons?.[1]?.pressed || !!pad?.buttons?.[2]?.pressed,
  };
}

function showResult() {
  resultShown = true;
  clear();
  const record = best.submit(g.score),
    accuracy = g.stats.shots ? Math.round((g.stats.hits / g.stats.shots) * 100) : 0;
  $("eyebrow").textContent = record ? "NEW BEST ON THIS HILL" : g.cause === "overrun" ? "THE WALL GAVE WAY" : "THE GUN FELL SILENT";
  $("title").textContent = g.cause === "overrun" ? "Overrun." : "Knocked out.";
  $("description").textContent = `You held to wave ${g.wave} for ${g.score.toLocaleString("en-US")} points. ${g.stats.aircraft} aircraft down, ${g.stats.troopers} soldiers stopped (${g.stats.crushed} crushed), ${accuracy}% accuracy.`;
  $("setup").hidden = false;
  $("start").textContent = "Man the gun again ↗";
  $("restart").hidden = true;
  $("pause").disabled = true;
  overlay(true);
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05) || 0;
  last = now;
  acc += dt;
  while (acc >= DT) {
    if (started && !paused) {
      if (laserTest && !g.gun.laser && g.phase !== "over") {
        laserLostAt ??= g.time;
        if (g.time - laserLostAt > 3) {
          g.gun.laser = true;
          g.events.push("laserOn");
          laserLostAt = null;
        }
      }
      step(g, input(), DT);
      for (const event of g.events) audio.play(event);
    } else if (!started) {
      // Attract demo behind the briefing.
      step(g, autopilot(g, 0.7), DT);
      if (g.phase === "over" && g.overClock > 3) g = createGame({ seed: (now | 0) + 1 });
    }
    acc -= DT;
  }
  audio.update(g, started && !paused);
  render(ctx, g, { hud: started });
  if (started && g.notice !== lastNotice) {
    lastNotice = g.notice;
    $("status").textContent = g.notice;
  }
  if (started && g.phase === "over" && !resultShown && g.overClock > 1.6) showResult();
  requestAnimationFrame(frame);
}

loadBest();
$("pause").disabled = true;
overlay(true);
requestAnimationFrame(frame);
window.LastBattery = {
  get snapshot() {
    return g;
  },
  start,
  pause,
};
