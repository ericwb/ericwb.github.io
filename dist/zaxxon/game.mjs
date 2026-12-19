import { drawFrame } from "../immersive-view.mjs?v=1";
import { createGame, step, W, H } from "./model.mjs";
import { render } from "./art.mjs";
import { FlightAudio } from "./audio.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  held = new Set(),
  touch = new Set(),
  audio = new FlightAudio();
let game = createGame(),
  started = false,
  last = 0,
  accumulator = 0,
  seen = "title",
  best = 0;
try {
  best = +localStorage.getItem("zaxxon-best") || 0;
} catch {}
$("best").textContent = "BEST " + String(best).padStart(6, "0");
function resize() {
  const d = Math.min(2, window.devicePixelRatio || 1),
    box = canvas.getBoundingClientRect();
  canvas.width = Math.round(box.width * d);
  canvas.height = Math.round(box.height * d);
}
new ResizeObserver(resize).observe(canvas);
resize();
function menu(kind) {
  $("pause").disabled = kind === "over";
  $("overlay").hidden = false;
  $("setup").hidden = kind === "pause";
  $("result").hidden = kind !== "over";
  $("title").textContent =
    kind === "pause"
      ? "Holding position"
      : kind === "over"
        ? "Sortie complete"
        : "Zaxxon";
  $("eyebrow").textContent =
    kind === "over"
      ? "THE FORTRESS REMEMBERS"
      : kind === "pause"
        ? "FLIGHT PAUSED"
        : "A DIFFERENT ANGLE ON DANGER";
  $("description").textContent =
    kind === "pause"
      ? "Your ship and the fortress are paused."
      : kind === "over"
        ? "One more angle. One more run."
        : "Watch your shadow. Thread the fortress. Take down the robot.";
  $("start").textContent =
    kind === "pause"
      ? "Resume sortie ↗"
      : kind === "over"
        ? "Fly again ↗"
        : "Launch sortie ↗";
  if (kind === "over")
    $("result").textContent =
      `${game.score.toLocaleString()} points · Circuit ${game.round} · ${Math.floor(game.time)} seconds`;
  $("pause").textContent = kind === "pause" ? "Resume" : "Pause";
}
function clear() {
  held.clear();
  touch.clear();
  document
    .querySelectorAll("[data-key]")
    .forEach((b) => b.classList.remove("active"));
}
$("pause").disabled = true;
function start() {
  audio.unlock();
  clear();
  if (game.state === "paused") {
    game.state = game.resumeState ?? "playing";
  } else {
    game = createGame({
      difficulty: $("difficulty").value,
      seed: Math.floor(Math.random() * 1e8),
    });
    started = true;
  }
  accumulator = 0;
  $("overlay").hidden = true;
  $("pause").disabled = false;
  $("pause").textContent = "Pause";
  seen = game.state;
  canvas.focus();
}
function pause() {
  if (!started || game.state === "over") return;
  if (game.state === "paused") {
    start();
    return;
  }
  game.resumeState = game.state;
  game.state = "paused";
  clear();
  menu("pause");
}
$("start").onclick = start;
$("pause").onclick = pause;
$("sound").onclick = () => {
  audio.muted = !audio.muted;
  audio.unlock();
  $("sound").textContent = audio.muted ? "Sound off" : "Sound on";
  $("sound").setAttribute("aria-pressed", String(!audio.muted));
};

const accepted = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "KeyA",
  "KeyD",
  "KeyW",
  "KeyS",
  "Space",
  "KeyZ",
]);
window.addEventListener("keydown", (e) => {
  if (
    ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(e.target.tagName) ||
    e.ctrlKey ||
    e.metaKey ||
    e.altKey
  )
    return;
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
    e.preventDefault();
    pause();
    return;
  }
  if (accepted.has(e.code)) {
    e.preventDefault();
    if (started && game.state !== "paused") held.add(e.code);
  }
});
window.addEventListener("keyup", (e) => held.delete(e.code));
window.addEventListener("blur", () => {
  clear();
  if (started && game.state !== "paused") pause();
});
document.addEventListener("visibilitychange", () => {
  if (document.hidden && started && game.state !== "paused") pause();
});
for (const b of document.querySelectorAll("[data-key]")) {
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    touch.add(b.dataset.key);
    b.classList.add("active");
    b.setPointerCapture?.(e.pointerId);
  });
  for (const kind of ["pointerup", "pointercancel", "lostpointercapture"])
    b.addEventListener(kind, () => {
      touch.delete(b.dataset.key);
      b.classList.remove("active");
    });
}
function input() {
  const down = (...k) => k.some((x) => held.has(x)),
    up = down("ArrowUp", "KeyW"),
    below = down("ArrowDown", "KeyS"),
    pitch = $("pitch").value === "direct" ? 1 : -1;
  const a = {
    x:
      Number(down("ArrowRight", "KeyD") || touch.has("right")) -
      Number(down("ArrowLeft", "KeyA") || touch.has("left")),
    altitude:
      (Number(up) - Number(below)) * pitch +
      Number(touch.has("climb")) -
      Number(touch.has("dive")),
    fire: down("Space", "KeyZ") || touch.has("fire"),
  };
  const pad = navigator.getGamepads?.()[0];
  if (pad) {
    const dead = (v) => (Math.abs(v) > 0.18 ? v : 0);
    a.x += dead(pad.axes[0] || 0);
    a.altitude += dead(pad.axes[1] || 0) * -pitch;
    a.fire ||= !!pad.buttons[0]?.pressed;
  }
  return a;
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  if (started) {
    accumulator += dt;
    while (accumulator >= 1 / 120) {
      step(game, 1 / 120, input());
      for (const e of game.events) audio.event(e);
      accumulator -= 1 / 120;
    }
    if (game.state === "over" && seen !== "over") {
      best = Math.max(best, game.score);
      try {
        localStorage.setItem("zaxxon-best", String(best));
      } catch {}
      $("best").textContent = "BEST " + String(best).padStart(6, "0");
      menu("over");
    }
    seen = game.state;
    $("status").textContent =
      game.noticeAge > 0
        ? game.notice
        : game.stage === 3
          ? "Match the missile’s height and land six hits."
          : game.fuel < 20
            ? "Fuel critical. Shoot a fuel tank at low altitude."
            : "Match target height. Watch your shadow and find the wall opening.";
  }
  audio.update(game, started && game.state === "playing");
  drawFrame(ctx, canvas, document.getElementById("stage"), W, H, () => render(ctx, game));
}
requestAnimationFrame(frame);
window.Zaxxon = {
  start,
  pause,
  get snapshot() {
    return game;
  },
};
