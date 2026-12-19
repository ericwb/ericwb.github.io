import { drawFrame } from "../immersive-view.mjs?v=1";
import {
  createGame,
  step,
  W,
  H,
  player,
  EVENTS,
  VEHICLES,
  vehicleTuning,
  selectVehicle,
  beginRound,
} from "./model.mjs?v=rounded-figure-eight";
import { render, renderVehiclePreview } from "./art.mjs?v=immersive";
import { DerbyAudio } from "./audio.mjs";
const $ = (id) => document.getElementById(id),
  canvas = $("game"),
  ctx = canvas.getContext("2d"),
  held = new Set(),
  touch = new Set(),
  audio = new DerbyAudio();
let game = createGame(),
  started = false,
  last = 0,
  accumulator = 0,
  seen = "title",
  best = 0;
let testOpen = false,
  pausedForTest = false,
  testRun = false;
const reduceMotion =
  window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
try {
  best = +localStorage.getItem("derby-best") || 0;
} catch {}
$("best").textContent = "BEST " + String(best).padStart(5, "0");
function resize() {
  const box = canvas.getBoundingClientRect(),
    d = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(box.width * d);
  canvas.height = Math.round(box.height * d);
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
  $("pause").disabled = kind === "over" || kind === "complete";
  $("overlay").hidden = false;
  $("setup").hidden = kind === "pause";
  $("result").hidden = !["over", "complete"].includes(kind);
  $("title").innerHTML =
    kind === "pause"
      ? "Pit <em>stop.</em>"
      : kind === "over"
        ? game.qualified
          ? "Still <em>standing.</em>"
          : "Down, not <em>done.</em>"
        : "Last Car<br><em>Standing.</em>";
  $("eyebrow").textContent =
    kind === "pause"
      ? "ENGINES ON HOLD"
      : kind === "over"
        ? game.qualified
          ? "YOU OWN THE ARENA"
          : "THERE’S ALWAYS ANOTHER ROUND"
        : "BEND. DON’T BREAK.";
  $("description").textContent =
    kind === "pause"
      ? "The derby is paused. Your car is right where you left it."
      : kind === "over"
        ? game.qualified
          ? "Every other engine has gone quiet."
          : game.towing && !player(game).rv.attached
            ? "Your camper broke free. Keep it attached to finish this event."
            : player(game).alive
              ? "The podium places are taken. Line up for another run."
              : "The gold car has run its last lap. Time for a fresh set of wheels."
        : "A dirt arena. A full tank. No clean exits. Be the last engine running.";
  $("start").textContent =
    kind === "pause"
      ? "Back to the derby ↗"
      : kind === "over"
        ? "One more round ↗"
        : "Enter the arena ↗";
  $("pause").textContent = kind === "pause" ? "Resume" : "Pause";
  if (kind === "over" || kind === "complete")
    $("result").textContent =
      `Round ${game.round} · ${game.score.toLocaleString()} points · ${game.hits} impacts · ${game.kos} knockouts · ${Math.floor(game.elapsed)} seconds`;
  if (kind === "complete") {
    $("title").innerHTML = "Tour <em>complete.</em>";
    $("eyebrow").textContent = "ALL EIGHT EVENTS CONQUERED";
    $("description").textContent =
      "From the full-size bowl to the moving trailer. You finished on the podium in all eight events.";
    $("start").textContent = "Start a new tour ↗";
  }
}
function updateVehicleChoice() {
  if (!selectVehicle(game, $("vehicle-choice").value)) return;
  const stats = vehicleTuning(player(game));
  $("vehicle-stats").innerHTML = Object.entries(stats)
    .map(
      ([name, value]) =>
        `<div class="vehicle-stat"><span>${name[0].toUpperCase() + name.slice(1)}</span><meter min="0" max="100" value="${Math.round(Math.max(10, Math.min(95, 50 + (value - 1) * 180)))}" aria-label="${name}: ${Math.round(value * 100)} percent of standard sedan">${Math.round(value * 100)}%</meter></div>`,
    )
    .join("");
  $("vehicle-preview").setAttribute?.(
    "aria-label",
    VEHICLES[player(game).vehicle].label + " in gold",
  );
}
function showGarage() {
  $("pause").disabled = true;
  clear();
  $("overlay").hidden = true;
  $("garage").hidden = false;
  $("garage-event").textContent = `ROUND ${game.round}/8 · ${game.eventName}`;
  $("garage-grid").textContent =
    game.mode === "derby"
      ? "Fresh bodywork. Fresh tires. Pick your driving style."
      : `STARTING POSITION ${player(game).gridPosition} / ${game.cars.length}${game.round > 1 ? " · EARNED IN THE PREVIOUS ROUND" : ""}`;
  $("vehicle-choice").innerHTML = EVENTS[game.round - 1].roster
    .map((v) => `<option value="${v}">${VEHICLES[v].label}</option>`)
    .join("");
  $("vehicle-choice").value = player(game).vehicle;
  updateVehicleChoice();
  $("vehicle-choice").focus();
  $("vehicle-go").textContent =
    game.mode === "derby" ? "Enter the arena ↗" : "Take it to the track ↗";
}
function launchVehicle() {
  if (!beginRound(game, $("vehicle-choice").value)) return false;
  $("pause").disabled = false;
  clear();
  $("garage").hidden = true;
  accumulator = 0;
  seen = game.state;
  canvas.focus();
  return true;
}
$("vehicle-choice").onchange = updateVehicleChoice;
$("vehicle-go").onclick = launchVehicle;
function openTester() {
  if (testOpen) {
    closeTester();
    return;
  }
  clear();
  testOpen = true;
  pausedForTest =
    started && !["paused", "over", "complete"].includes(game.state);
  if (pausedForTest) {
    game.resumeState = game.state;
    game.state = "paused";
  }
  $("test-round").value = String(game.round);
  $("test-overlay").hidden = false;
  $("test-round").focus();
}
function closeTester() {
  if (!testOpen) return;
  testOpen = false;
  $("test-overlay").hidden = true;
  clear();
  if (pausedForTest) game.state = game.resumeState;
  pausedForTest = false;
  accumulator = 0;
  canvas.focus();
}
function testRound(round) {
  round = Number(round);
  if (!Number.isInteger(round) || round < 1 || round > 8) return false;
  audio.unlock();
  clear();
  $("garage").hidden = true;
  testOpen = false;
  pausedForTest = false;
  testRun = true;
  $("test-overlay").hidden = true;
  game = createGame({
    difficulty: $("difficulty").value,
    round,
    seed: Math.floor(Math.random() * 1e8),
  });
  started = true;
  accumulator = 0;
  seen = game.state;
  $("overlay").hidden = true;
  $("pause").disabled = false;
  $("pause").textContent = "Pause";
  canvas.focus();
  return true;
}
$("test-launch").onclick = () => testRound($("test-round").value);
$("test-close").onclick = closeTester;
$("pause").disabled = true;
function start() {
  if (testOpen) closeTester();
  audio.unlock();
  clear();
  if (game.state === "paused") game.state = game.resumeState;
  else {
    testRun = false;
    game = createGame({
      difficulty: $("difficulty").value,
      seed: Math.floor(Math.random() * 1e8),
      selectionEnabled: true,
    });
    started = true;
  }
  accumulator = 0;
  $("overlay").hidden = true;
  $("pause").disabled = game.state === "selecting";
  $("pause").textContent = "Pause";
  seen = game.state;
  if (game.state === "selecting") showGarage();
  else canvas.focus();
}
function pause() {
  if (
    !started ||
    game.state === "selecting" ||
    game.state === "over" ||
    game.state === "complete"
  )
    return;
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
  "ArrowUp",
  "ArrowDown",
  "ArrowLeft",
  "ArrowRight",
  "KeyW",
  "KeyA",
  "KeyS",
  "KeyD",
  "Space",
  "ShiftLeft",
  "ShiftRight",
]);
window.addEventListener("keydown", (e) => {
  if (
    e.code === "KeyT" &&
    e.shiftKey &&
    !e.ctrlKey &&
    !e.altKey &&
    !e.metaKey &&
    !e.repeat
  ) {
    e.preventDefault();
    openTester();
    return;
  }
  if (testOpen) {
    if (e.repeat) return;
    if (e.code === "Escape") {
      e.preventDefault();
      closeTester();
    } else if (e.code === "Enter") {
      e.preventDefault();
      testRound($("test-round").value);
    } else if (/^(Digit|Numpad)[1-8]$/.test(e.code)) {
      e.preventDefault();
      testRound(Number(e.code.slice(-1)));
    }
    return;
  }

  if (
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(e.target.tagName)
  )
    return;
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
    e.preventDefault();
    pause();
  } else if (accepted.has(e.code)) {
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
    a = {
      throttle:
        Number(down("ArrowUp", "KeyW") || touch.has("gas")) -
        Number(down("ArrowDown", "KeyS") || touch.has("reverse")),
      steer:
        Number(down("ArrowRight", "KeyD") || touch.has("right")) -
        Number(down("ArrowLeft", "KeyA") || touch.has("left")),
      brake: down("Space") || touch.has("handbrake"),
      boost: down("ShiftLeft", "ShiftRight") || touch.has("boost"),
    };
  const p = navigator.getGamepads?.()[0];
  if (p) {
    a.steer += Math.abs(p.axes[0] || 0) > 0.15 ? p.axes[0] : 0;
    a.throttle += (p.buttons[7]?.value || 0) - (p.buttons[6]?.value || 0);
    a.throttle +=
      Number(p.buttons[12]?.pressed || false) -
      Number(p.buttons[13]?.pressed || false);
    a.brake ||= !!p.buttons[0]?.pressed;
    a.boost ||= !!p.buttons[1]?.pressed;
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
    if (
      (game.state === "over" ||
        game.state === "complete" ||
        (game.state === "finishing" && game.qualified)) &&
      seen !== game.state
    ) {
      if (!testRun) {
        best = Math.max(best, game.score);
        try {
          localStorage.setItem("derby-best", String(best));
        } catch {}
        $("best").textContent = "BEST " + String(best).padStart(5, "0");
      }
      if (game.state === "over" || game.state === "complete") menu(game.state);
    }
    if (game.state === "selecting" && seen !== game.state) showGarage();
    seen = game.state;
    $("status").textContent =
      game.mode === "trailer"
        ? "Chase the flatbed. Climb the rear ramp, brake and hold on the deck."
        : game.mode === "team"
          ? "You and ALLY are chained together. Last surviving team wins. Control transfers if your car wrecks."
          : game.towing
            ? "Five figure-eight laps. Keep your RV trailer attached and watch its swing through the crossing."
            : game.mode === "figure8"
              ? "Five full figure-eight laps. Watch the live crossing traffic."
              : game.mode === "race"
                ? "Race clockwise for five laps. Finish in the top three to advance. Protect your engine."
                : player(game).health < 30
                  ? "Body damage critical. Protect your sides and pick your next hit."
                  : player(game).boost < 10
                    ? "Boost recharging. Build speed before your next hit."
                    : "Gold #00 is you. Rear bumper tougher. Reverse to ram; protect your engine.";
  }
  if (testRun)
    $("status").textContent =
      `TEST ROUND ${game.round}/8 · ` + $("status").textContent;
  audio.update(game, started && game.state === "playing");
  drawFrame(ctx, canvas, document.getElementById("stage"), W, H, () =>
    render(ctx, game, { shake: !reduceMotion }),
  );
  if (game.state === "selecting")
    renderVehiclePreview(
      $("vehicle-preview").getContext("2d"),
      game,
      reduceMotion ? -0.3 : now * 0.0002,
    );
}
requestAnimationFrame(frame);
window.DemolitionDerby = {
  testRound,
  launchVehicle,
  openTester,
  start,
  pause,
  get snapshot() {
    return game;
  },
};
