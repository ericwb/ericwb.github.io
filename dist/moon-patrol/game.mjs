import { drawFrame } from "../immersive-view.mjs?v=1";
import { createGame, step, W, H } from "./model.mjs?v=lunar-2";
import { render } from "./art.mjs?v=lunar-2";
import { PatrolAudio } from "./audio.mjs?v=lunar-2";
import { highScore } from "../high-scores.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  held = new Set(),
  touch = new Set(),
  audio = new PatrolAudio();
const record = highScore(
  "moon-patrol-best",
  (score) => ($("best").textContent = "BEST " + score.toLocaleString()),
);
let game = createGame(),
  started = false,
  last = 0,
  accumulator = 0,
  seen = "title";
function resize() {
  const d = Math.min(2, window.devicePixelRatio || 1),
    box = canvas.getBoundingClientRect();
  canvas.width = Math.max(1, Math.round(box.width * d));
  canvas.height = Math.max(1, Math.round(box.height * d));
}
new ResizeObserver(resize).observe(canvas);
resize();
function clear() {
  held.clear();
  touch.clear();
  document
    .querySelectorAll("[data-key]")
    .forEach((b) => b.classList.remove("active"));
}
function menu(kind) {
  $("pause").disabled = kind === "over";
  $("overlay").hidden = false;
  $("setup").hidden = kind === "pause";
  $("result").hidden = kind !== "over";
  $("title").textContent =
    kind === "pause"
      ? "Patrol paused"
      : kind === "over"
        ? "End of the road."
        : "Moon Patrol";
  $("eyebrow").textContent =
    kind === "pause"
      ? "HOLDING IN SECTOR NINE"
      : kind === "over"
        ? "THE MOON GETS THE LAST WORD"
        : "SMALL BUGGY. BIG MOON.";
  $("description").textContent =
    kind === "pause"
      ? "Your patrol is waiting right where you left it."
      : "Six wheels. Two cannons. One very bumpy beat.";
  $("start").textContent =
    kind === "pause"
      ? "Resume patrol ↗"
      : kind === "over"
        ? "Patrol again ↗"
        : "Start your patrol ↗";
  if (kind === "over")
    $("result").textContent =
      `${game.score.toLocaleString()} points · Sector ${String.fromCharCode(65 + game.checkpoint)} · Circuit ${game.round}`;
  $("pause").textContent = kind === "pause" ? "Resume" : "Pause";
}
$("pause").disabled = true;
function start() {
  audio.unlock();
  clear();
  if (game.state === "paused") game.state = game.resumeState;
  else {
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
  if (started && game.state !== "paused") canvas.focus();
};
const accepted = new Set([
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "KeyA",
  "KeyD",
  "KeyW",
  "KeyX",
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
  const down = (...codes) => codes.some((c) => held.has(c));
  const a = {
    x:
      Number(down("ArrowRight", "KeyD") || touch.has("right")) -
      Number(down("ArrowLeft", "KeyA") || touch.has("left")),
    jump: down("ArrowUp", "KeyW", "KeyX") || touch.has("jump"),
    fire: down("Space", "KeyZ") || touch.has("fire"),
  };
  const pad = navigator.getGamepads?.()[0];
  if (pad) {
    a.x += Math.abs(pad.axes[0] || 0) > 0.2 ? pad.axes[0] : 0;
    a.x +=
      Number(!!pad.buttons[15]?.pressed) - Number(!!pad.buttons[14]?.pressed);
    a.jump ||= !!pad.buttons[0]?.pressed || !!pad.buttons[12]?.pressed;
    a.fire ||= !!pad.buttons[1]?.pressed || !!pad.buttons[2]?.pressed;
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
      for (const event of game.events) audio.event(event);
      accumulator -= 1 / 120;
    }
    audio.engine(game.player.speed, game.state === "playing" || game.state === "complete");
    record.submit(game.score);
    if (game.state === "over" && seen !== "over") menu("over");
    seen = game.state;
    $("status").textContent =
      game.state === "complete"
        ? "Patrol complete! The next circuit starts shortly."
        : game.state === "crashing"
          ? "Patrol car lost. Returning to your last lettered checkpoint."
          : game.noticeTime > 0
            ? game.notice
            : game.overheated
              ? "Cannons overheated. Let go of fire to cool them."
              : "Fire in bursts to keep the cannons cool. Hold jump for height, tap it for a hop.";
  }
  drawFrame(ctx, canvas, document.getElementById("stage"), W, H, () => render(ctx, game, record.value));
}
requestAnimationFrame(frame);
window.MoonPatrol = {
  start,
  pause,
  get snapshot() {
    return game;
  },
};
