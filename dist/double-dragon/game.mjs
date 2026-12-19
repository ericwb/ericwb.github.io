import { drawFrame } from "../immersive-view.mjs?v=1";
import { createGame, step, W, H, MISSIONS } from "./model.mjs?v=immersive";
import { render, loadAssets } from "./art.mjs?v=immersive";
import { FightAudio } from "./audio.mjs";
import { highScore } from "../high-scores.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  held = new Set(),
  touch = [new Set(), new Set()],
  audio = new FightAudio();
const record = highScore(
  "double-dragon-best",
  (n) => ($("best").textContent = "BEST " + n.toLocaleString()),
);
let game = createGame(),
  started = false,
  ready = typeof Image === "undefined",
  last = 0,
  accumulator = 0,
  seen = "title";
function resize() {
  const r = canvas.getBoundingClientRect(),
    d = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.max(1, Math.round(r.width * d));
  canvas.height = Math.max(1, Math.round(r.height * d));
}
new ResizeObserver(resize).observe(canvas);
resize();
function clear() {
  held.clear();
  touch.forEach((t) => t.clear());
  document
    .querySelectorAll("[data-key]")
    .forEach((b) => b.classList.remove("active"));
}
function modeChanged() {
  $("p2-touch").hidden = $("mode").value !== "coop";
  $("classic").disabled = $("mode").value !== "coop";
}
$("mode").addEventListener("change", modeChanged);
modeChanged();
async function prepareArt() {
  $("start").disabled = true;
  $("start").textContent = "Loading artwork…";
  try {
    await loadAssets();
    ready = true;
    $("start").textContent = "Hit the streets ↗";
    $("start").disabled = false;
  } catch {
    $("start").disabled = false;
    $("start").textContent = "Try loading artwork again";
    $("status").textContent =
      "Artwork could not load. Use the button to retry.";
  }
}
if (!ready) prepareArt();
else {
  $("start").disabled = false;
  $("start").textContent = "Hit the streets ↗";
}
function menu(kind) {
  $("pause").disabled = kind !== "pause";
  $("overlay").hidden = false;
  $("setup").hidden = kind === "pause";
  $("result").hidden = kind === "pause";
  $("title").textContent =
    kind === "pause"
      ? "Taking a breather."
      : kind === "won"
        ? "Marian is safe."
        : "One more fight.";
  $("eyebrow").textContent =
    kind === "pause"
      ? "FIGHT PAUSED"
      : kind === "won"
        ? "THE BLACK WARRIORS ARE DEFEATED"
        : "THE STREETS WILL REMEMBER";
  $("description").textContent =
    kind === "pause"
      ? "Your fight is waiting right where you left it."
      : kind === "won"
        ? game.duel
          ? `${game.winner === 0 ? "Billy" : "Jimmy"} wins the final showdown.`
          : "The Lee brothers brought Marian home."
        : "You fought your way into the Black Warriors’ territory.";
  $("start").textContent =
    kind === "pause" ? "Resume fight ↗" : "Fight again ↗";
  if (kind !== "pause")
    $("result").textContent =
      `${game.score.toLocaleString()} points · Mission ${game.mission + 1} of 4 · ${Math.floor(game.time / 60)}:${String(Math.floor(game.time % 60)).padStart(2, "0")}`;
  $("pause").textContent = kind === "pause" ? "Resume" : "Pause";
}
$("pause").disabled = true;
function start() {
  if (!ready) {
    prepareArt();
    return;
  }
  audio.unlock();
  clear();
  if (game.state === "paused") game.state = game.resumeState;
  else {
    game = createGame({
      mode: $("mode").value,
      difficulty: $("difficulty").value,
      classic: $("classic").checked,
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
  if (!started || ["won", "over"].includes(game.state)) return;
  if (game.state === "paused") {
    start();
    return;
  }
  game.resumeState = game.state;
  game.state = "paused";
  clear();
  menu("pause");
}
$("start").addEventListener("click", start);
$("pause").addEventListener("click", pause);
$("sound").addEventListener("click", () => {
  audio.muted = !audio.muted;
  audio.unlock();
  $("sound").textContent = audio.muted ? "Sound off" : "Sound on";
  $("sound").setAttribute("aria-pressed", String(!audio.muted));
  if (started && game.state !== "paused") canvas.focus();
});
const accepted = new Set([
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "KeyJ",
  "KeyK",
  "KeyL",
  "Space",
  "KeyZ",
  "KeyX",
  "KeyC",
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Digit1",
  "Digit2",
  "Digit3",
  "Numpad1",
  "Numpad2",
  "Numpad0",
]);
window.addEventListener("keydown", (e) => {
  if (
    ["SELECT", "INPUT", "TEXTAREA", "BUTTON"].includes(e.target.tagName) ||
    e.altKey ||
    e.ctrlKey ||
    e.metaKey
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
for (const button of document.querySelectorAll("[data-key]")) {
  button.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    audio.unlock();
    touch[Number(button.dataset.player)].add(button.dataset.key);
    button.classList.add("active");
    button.setPointerCapture?.(e.pointerId);
  });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"])
    button.addEventListener(type, () => {
      touch[Number(button.dataset.player)].delete(button.dataset.key);
      button.classList.remove("active");
    });
}
function input(id) {
  const t = touch[id],
    down = (...keys) => keys.some((k) => held.has(k)),
    solo = game.mode === "solo";
  const a = id
    ? {
        x: Number(down("ArrowRight")) - Number(down("ArrowLeft")),
        y: Number(down("ArrowDown")) - Number(down("ArrowUp")),
        punch: down("Digit1", "Numpad1"),
        kick: down("Digit2", "Numpad2"),
        jump: down("Digit3", "Numpad0"),
      }
    : {
        x:
          Number(down("KeyD") || (solo && down("ArrowRight"))) -
          Number(down("KeyA") || (solo && down("ArrowLeft"))),
        y:
          Number(down("KeyS") || (solo && down("ArrowDown"))) -
          Number(down("KeyW") || (solo && down("ArrowUp"))),
        punch: down("KeyJ") || (solo && down("KeyZ")),
        kick: down("KeyK") || (solo && down("KeyX")),
        jump: down("KeyL", "Space") || (solo && down("KeyC")),
      };
  a.x += Number(t.has("right")) - Number(t.has("left"));
  a.y += Number(t.has("down")) - Number(t.has("up"));
  for (const k of ["punch", "kick", "jump"]) a[k] ||= t.has(k);
  const pad = navigator.getGamepads?.()[id];
  if (pad) {
    const dead = (v) => (Math.abs(v || 0) > 0.2 ? v : 0);
    a.x +=
      dead(pad.axes[0]) +
      Number(!!pad.buttons[15]?.pressed) -
      Number(!!pad.buttons[14]?.pressed);
    a.y +=
      dead(pad.axes[1]) +
      Number(!!pad.buttons[13]?.pressed) -
      Number(!!pad.buttons[12]?.pressed);
    a.punch ||= !!pad.buttons[2]?.pressed || !!pad.buttons[3]?.pressed;
    a.kick ||= !!pad.buttons[1]?.pressed;
    a.jump ||= !!pad.buttons[0]?.pressed || !!pad.buttons[3]?.pressed;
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
      step(game, 1 / 120, [input(0), input(1)]);
      for (const e of game.events) audio.event(e);
      accumulator -= 1 / 120;
    }
    record.submit(game.score);
    if (["won", "over"].includes(game.state) && seen !== game.state)
      menu(game.state);
    seen = game.state;
    $("status").textContent =
      game.noticeTime > 0
        ? game.notice
        : game.players[0].grab !== null
          ? "Punch to knee. Kick to throw the grabbed enemy."
          : game.activeWave
            ? "Match your opponent’s depth. Use kicks for reach, elbows for enemies behind, and jumping attacks to close in."
            : `Mission ${game.mission + 1}: ${MISSIONS[game.mission].name}. Follow GO → when the area is clear.`;
  }
  audio.update(
    game,
    started && !["paused", "won", "over", "defeat"].includes(game.state),
  );
  drawFrame(ctx, canvas, document.getElementById("stage"), W, H, () => render(ctx, game, record.value));
}
requestAnimationFrame(frame);
window.DoubleDragon = {
  start,
  pause,
  get snapshot() {
    return game;
  },
};
