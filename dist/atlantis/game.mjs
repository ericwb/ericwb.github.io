import { drawFrame, immersiveActive } from "../immersive-view.mjs?v=1";
import { createGame, step } from "./model.mjs?v=deep-2";
import { render } from "./art.mjs?v=deep-2";
import { AtlantisAudio } from "./audio.mjs?v=deep-2";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  audio = new AtlantisAudio(),
  keys = new Set(),
  touch = new Set(),
  buttons = [...document.querySelectorAll("[data-post]")];
let g = createGame(),
  started = false,
  paused = false,
  last = 0,
  acc = 0,
  resultShown = false,
  lastDirect = "center",
  lastTouch = "center",
  lastNotice = "",
  best = 0;
const direct = {
    KeyA: "left",
    KeyS: "center",
    KeyD: "right",
    KeyJ: "left",
    KeyK: "center",
    KeyL: "right",
  },
  pulseKeys = ["KeyE", "KeyW", "KeyI", "ArrowUp"],
  controls = new Set([
    ...Object.keys(direct),
    ...pulseKeys,
    "Space",
    "ArrowLeft",
    "ArrowRight",
    "Enter",
  ]);
let pulseTouch = false;
function clear() {
  keys.clear();
  touch.clear();
  for (const b of buttons) b.classList.remove("pressed");
}
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, 2),
    w = canvas.clientWidth || 1200;
  canvas.width = Math.round(w * d);
  // In immersive full screen the canvas fills the screen; otherwise it keeps the world's 3:2 shape.
  canvas.height = Math.round((immersiveActive($("stage")) ? canvas.clientHeight || (w * 800) / 1200 : (w * 800) / 1200) * d);
}
new ResizeObserver(resize).observe(canvas);
resize();
function overlay(show) {
  $("overlay").hidden = !show;
  $("stage").classList.toggle("menu-open", show);
}
function bestKey() {
  return `little-arcade-atlantis-${g.mode}-${g.difficulty}`;
}
function readBest() {
  try {
    return Number(localStorage.getItem(bestKey())) || 0;
  } catch {
    return 0;
  }
}
function updateControls() {
  const mode = $("mode").value;
  const coop = mode === "coop";
  $("center-fire").disabled = mode !== "solo";
  $("left-key").textContent = coop ? "P1 · A or Space" : "A · ← + Space";
  $("pulse-key").textContent = coop ? "E or I" : "E · ↑";
  $("right-key").textContent = coop ? "P2 · L or Enter" : "D · → + Space";
  $("controls-hint").textContent = coop
    ? "P1: A / Space · P2: L / Enter · E / I: Trident pulse · Shared city & score"
    : "A / S / D: left / center / right fire · E / ↑: Trident pulse · P / Esc: pause";
}
$("pause").disabled = true;
function start() {
  g = createGame({
    mode: $("mode").value,
    difficulty: $("difficulty").value,
    seed: Date.now() >>> 0,
  });
  best = readBest();
  started = true;
  paused = false;
  resultShown = false;
  acc = 0;
  lastNotice = "";
  clear();
  updateControls();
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
    $("eyebrow").textContent = "CITY DEFENSE ON HOLD";
    $("title").textContent = "Paused";
    $("description").textContent = "The fleet and the city will wait for you.";
    $("setup").hidden = true;
    $("start").textContent = "Resume defense";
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
$("mode").addEventListener("change", updateControls);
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
  if (controls.has(e.code) && started) {
    e.preventDefault();
    if (!paused) {
      keys.add(e.code);
      if (direct[e.code]) lastDirect = direct[e.code];
    }
  }
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) pause();
});
window.addEventListener("keyup", (e) => {
  if (controls.has(e.code)) {
    if (started) e.preventDefault();
    keys.delete(e.code);
  }
});
window.addEventListener("blur", () => {
  clear();
  if (started && !paused && g.phase !== "over") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started && !paused && g.phase !== "over") pause();
});
for (const b of buttons) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!started || paused || g.phase !== "playing" || b.disabled) return;
    b.setPointerCapture(e.pointerId);
    touch.add(b.dataset.post);
    lastTouch = b.dataset.post;
    b.classList.add("pressed");
    audio.unlock();
    canvas.focus();
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    b.addEventListener(type, () => {
      touch.delete(b.dataset.post);
      b.classList.remove("pressed");
    });
}
const pulseButton = $("pulse");
pulseButton.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (!started || paused || g.phase !== "playing" || pulseButton.disabled) return;
  pulseTouch = true;
  pulseButton.classList.add("pressed");
  audio.unlock();
  canvas.focus();
});
for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
  pulseButton.addEventListener(type, () => {
    pulseTouch = false;
    pulseButton.classList.remove("pressed");
  });
function pads() {
  return globalThis.navigator?.getGamepads?.() || [];
}
function input() {
  const gamepads = pads(),
    p0 = gamepads[0],
    p1 = gamepads[1],
    padFire = p0?.buttons?.[0]?.pressed,
    pulse =
      pulseKeys.some((k) => keys.has(k)) ||
      pulseTouch ||
      [p0, p1].some((p) => p?.buttons?.[1]?.pressed || p?.buttons?.[3]?.pressed);
  if (g.mode === "coop")
    return {
      pulse,
      left:
        keys.has("KeyA") || keys.has("Space") || touch.has("left") || padFire,
      right:
        keys.has("KeyL") ||
        keys.has("KeyD") ||
        keys.has("Enter") ||
        touch.has("right") ||
        p1?.buttons?.[0]?.pressed,
    };
  let post = "center",
    firing = keys.has("Space");
  const directKeys = [...keys].filter((k) => direct[k]);
  if (directKeys.length) {
    post = directKeys.some((k) => direct[k] === lastDirect)
      ? lastDirect
      : direct[directKeys[0]];
    firing = true;
  } else if (keys.has("ArrowLeft")) post = "left";
  else if (keys.has("ArrowRight")) post = "right";
  if (touch.size) {
    post = touch.has(lastTouch) ? lastTouch : [...touch][0];
    firing = true;
  }
  if (padFire) {
    firing = true;
    const axis = p0.axes?.[0] || 0;
    post = axis < -0.25 ? "left" : axis > 0.25 ? "right" : "center";
  }
  return { post, fire: firing, pulse };
}
function showResult() {
  resultShown = true;
  clear();
  best = Math.max(best, g.score);
  try {
    localStorage.setItem(bestKey(), String(best));
  } catch {}
  $("eyebrow").textContent = "THE SAGA CONTINUES";
  $("title").textContent = "One last light.";
  $("description").textContent =
    `Atlantis fell in wave ${g.wave}. ${g.score.toLocaleString()} points · ${g.kills} vessels destroyed · Best ${best.toLocaleString()}.`;
  $("setup").hidden = false;
  $("start").textContent = "Defend another city ↗";
  $("restart").hidden = true;
  $("pause").disabled = true;
  overlay(true);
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
  drawFrame(ctx, canvas, $("stage"), 1200, 800, () => render(ctx, g));
  if (started && g.phase === "playing" && !paused)
    $("center-fire").disabled = g.mode !== "solo" || !g.city[0].alive;
  pulseButton.disabled = !(started && g.phase === "playing" && g.pulse >= 1 && g.city[0].alive);
  if (g.notice !== lastNotice) {
    lastNotice = g.notice;
    $("status").textContent = g.notice;
  }
  if (g.phase === "over" && !resultShown) showResult();
  requestAnimationFrame(frame);
}
updateControls();
overlay(true);
requestAnimationFrame(frame);
window.Atlantis = {
  get snapshot() {
    return g;
  },
  start,
  pause,
};
