import { drawFrame } from "../immersive-view.mjs?v=1";
import { createGame, step, W, H } from "./model.mjs?v=immersive";
import { render } from "./art.mjs?v=immersive";
import { RoadAudio } from "./audio.mjs?v=immersive";
import { highScore } from "../high-scores.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  held = new Set(),
  touch = new Set(),
  audio = new RoadAudio();
const record = highScore(
  "spy-hunter-best",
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
      ? "Pursuit paused"
      : kind === "over"
        ? "Signal lost."
        : "Spy Hunter";
  $("eyebrow").textContent =
    kind === "pause"
      ? "HOLDING POSITION"
      : kind === "over"
        ? "THE ROAD ALWAYS WANTS ANOTHER RUN"
        : "ONE CAR. A LOT OF BAD COMPANY.";
  $("description").textContent =
    kind === "pause"
      ? "Your interceptor and the traffic are paused."
      : "Keep the engine running. Keep the road clear.";
  $("start").textContent =
    kind === "pause"
      ? "Resume pursuit ↗"
      : kind === "over"
        ? "Drive again ↗"
        : "Begin pursuit ↗";
  if (kind === "over")
    $("result").textContent =
      `${game.score.toLocaleString()} points · mission ${game.mission} · ${(game.distance / 1000).toFixed(1)} km · ${game.kills} hostiles stopped · ${game.civilians} civilian incidents`;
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
  "ArrowDown",
  "KeyA",
  "KeyD",
  "KeyW",
  "KeyS",
  "Space",
  "KeyZ",
  "KeyX",
  "KeyC",
  "KeyV",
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
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    b.addEventListener(type, () => {
      touch.delete(b.dataset.key);
      b.classList.remove("active");
    });
}
function input() {
  const down = (...keys) => keys.some((k) => held.has(k));
  const a = {
    steer:
      Number(down("ArrowRight", "KeyD") || touch.has("right")) -
      Number(down("ArrowLeft", "KeyA") || touch.has("left")),
    throttle:
      Number(down("ArrowUp", "KeyW") || touch.has("accelerate")) -
      Number(down("ArrowDown", "KeyS") || touch.has("brake")),
    fire: down("Space") || touch.has("fire"),
    oil: down("KeyZ") || touch.has("oil"),
    smoke: down("KeyX") || touch.has("smoke"),
    missile: down("KeyC") || touch.has("missile"),
    call: down("KeyV") || touch.has("call"),
  };
  const pad = navigator.getGamepads?.()[0];
  if (pad) {
    const dead = (v) => (Math.abs(v || 0) > 0.2 ? v : 0);
    a.steer +=
      dead(pad.axes[0]) +
      Number(!!pad.buttons[15]?.pressed) -
      Number(!!pad.buttons[14]?.pressed);
    a.throttle +=
      -dead(pad.axes[1]) +
      (pad.buttons[7]?.value || 0) -
      (pad.buttons[6]?.value || 0);
    a.fire ||= !!pad.buttons[0]?.pressed;
    a.oil ||= !!pad.buttons[2]?.pressed;
    a.smoke ||= !!pad.buttons[1]?.pressed;
    a.missile ||= !!pad.buttons[3]?.pressed;
    a.call ||= !!pad.buttons[4]?.pressed;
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
    record.submit(game.score);
    if (game.state === "over" && seen !== "over") menu("over");
    seen = game.state;
    $("status").textContent =
      game.noticeTime > 0
        ? game.notice
        : game.state === "crashing"
          ? "Deploying another interceptor."
          : game.state === "servicing"
            ? "Repairing and rearming inside the weapons truck."
            : game.route === "water"
              ? "Speedboat mode. Z uses the rear flame jet. Avoid barrels and torpedoes."
              : game.boss
                ? "Command rig engaged. Missiles hit hardest; dodge its mines and braking lunges."
                : "Blue vehicles are hostile. Brake for traffic, ram armored cars, and watch for helicopter bombs.";
  }
  audio.update(
    game,
    started && !["paused", "over", "crashing"].includes(game.state),
  );
  drawFrame(ctx, canvas, document.getElementById("stage"), W, H, () => render(ctx, game, record.value));
}
requestAnimationFrame(frame);
window.SpyHunter = {
  start,
  pause,
  get snapshot() {
    return game;
  },
};
