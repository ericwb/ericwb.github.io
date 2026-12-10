import { createGame, step, autopilot, setTracers, PIVOT, MAX_ANGLE, W, H, MEDALS } from "./model.mjs";
import { render, drawMedal } from "./art.mjs";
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
// The view: normally the 3:2 battlefield. In immersive full screen the
// canvas fills the screen, and the view widens (or heightens) to the screen's
// shape so the game shows more of the world instead of leaving bars.
let view = { w: W, h: H };
function resize() {
  const d = Math.min(window.devicePixelRatio || 1, 2),
    w = canvas.clientWidth || W,
    h = canvas.clientHeight || (w * H) / W,
    stage = $("stage"),
    immersive = !!stage?.classList?.contains("arcade-is-fullscreen") && stage.dataset?.arcadeImmersive !== undefined,
    aspect = immersive && h > 0 ? w / h : W / H;
  view = { w: Math.max(W, H * aspect), h: Math.max(H, W / aspect) };
  canvas.width = Math.round(w * d);
  canvas.height = Math.round((w / aspect) * d);
  const k = canvas.width / view.w;
  ctx.setTransform(k, 0, 0, k, 0, 0);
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

// Medals are kept across battles and difficulties in this browser.
const MEDAL_KEY = "last-battery-medals";
let medals = loadMedals(),
  newMedals = new Set();
function loadMedals() {
  try {
    const saved = JSON.parse(localStorage.getItem(MEDAL_KEY) ?? "[]");
    return new Set(Array.isArray(saved) ? saved.filter((id) => MEDALS.some((m) => m.id === id)) : []);
  } catch {
    return new Set();
  }
}
function saveMedals(earned) {
  let changed = false;
  for (const id of earned)
    if (!medals.has(id)) {
      medals.add(id);
      newMedals.add(id);
      changed = true;
    }
  if (!changed) return;
  try {
    // Merge with what another tab may have saved meanwhile.
    for (const id of loadMedals()) medals.add(id);
    localStorage.setItem(MEDAL_KEY, JSON.stringify([...medals]));
  } catch {}
}
function showMedals() {
  $("medal-count").textContent = `MEDALS ${medals.size} OF ${MEDALS.length}`;
  const box = $("medal-case");
  if (!box.replaceChildren || !document.createElement) return;
  box.replaceChildren(
    ...MEDALS.map((m) => {
      const c = document.createElement("canvas"),
        earned = medals.has(m.id),
        scale = 2;
      c.width = 26 * scale;
      c.height = 44 * scale;
      c.title = `${m.name}${earned ? "" : " (not yet earned)"}: ${m.how}`;
      c.setAttribute("role", "img");
      c.setAttribute("aria-label", c.title);
      if (newMedals.has(m.id)) c.classList.add("new");
      const x = c.getContext("2d");
      x.scale(scale, scale);
      drawMedal(x, m.id, 13, 0, 44, earned);
      return c;
    }),
  );
}

function start() {
  // Medals already earned in earlier battles are not awarded again.
  medals = new Set([...medals, ...loadMedals()]);
  g = createGame({ difficulty: $("difficulty").value, seed: Date.now() >>> 0, owned: [...medals] });
  if (laserTest) g.gun.laser = true;
  laserLostAt = null;
  loadBest();
  started = true;
  paused = false;
  resultShown = false;
  newMedals = new Set();
  $("tracer").setAttribute("aria-pressed", "false");
  $("tracer").classList.remove("on");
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
$("sound").addEventListener("click", toggleSound);
// M toggles sound too, for full screen, where the buttons are hidden.
function toggleSound() {
  audio.enabled = !audio.enabled;
  $("sound").textContent = audio.enabled ? "Sound on" : "Sound off";
  $("sound").setAttribute("aria-pressed", String(audio.enabled));
  if (audio.enabled) audio.unlock();
  else audio.pause();
  canvas.focus();
}

// Tracers: T, the gamepad's top face button, or the Tracer button.
function toggleTracers() {
  if (!started || paused || g.phase === "over") return;
  setTracers(g);
  $("tracer").setAttribute("aria-pressed", String(g.gun.tracers));
  $("tracer").classList.toggle("on", g.gun.tracers);
}
$("tracer").addEventListener("click", () => {
  toggleTracers();
  canvas.focus();
});
let padTracer = false;

window.addEventListener("keydown", (e) => {
  if (e.target?.tagName === "SELECT") return;
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) {
    pause();
    return;
  }
  if (e.code === "KeyM" && !e.repeat) {
    e.preventDefault();
    toggleSound();
    return;
  }
  if (e.code === "KeyT" && started) {
    e.preventDefault();
    if (!e.repeat) toggleTracers();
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
  const x = ((e.clientX - box.left) / box.width) * view.w - (view.w - W) / 2,
    y = ((e.clientY - box.top) / box.height) * view.h - (view.h - H);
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
  const tracerButton = !!pad?.buttons?.[3]?.pressed;
  if (tracerButton && !padTracer) toggleTracers();
  padTracer = tracerButton;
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
  const fresh = MEDALS.filter((m) => newMedals.has(m.id)).map((m) => m.name);
  $("description").textContent = `You held to wave ${g.wave} for ${g.score.toLocaleString("en-US")} points. ${g.stats.aircraft} aircraft down, ${g.stats.troopers} soldiers stopped (${g.stats.crushed} crushed), ${accuracy}% accuracy.${fresh.length ? ` New medal${fresh.length > 1 ? "s" : ""}: ${fresh.join(", ")}.` : ""}`;
  showMedals();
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
  // Aircraft enter and leave beyond whatever the view shows.
  g.pad = (view.w - W) / 2;
  g.padTop = view.h - H;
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
      if (g.medals.length) saveMedals(g.medals);
    } else if (!started) {
      // Attract demo behind the briefing.
      step(g, autopilot(g, 0.7), DT);
      if (g.phase === "over" && g.overClock > 3) g = createGame({ seed: (now | 0) + 1 });
    }
    acc -= DT;
  }
  audio.update(g, started && !paused);
  render(ctx, g, { hud: started, view });
  if (started && g.notice !== lastNotice) {
    lastNotice = g.notice;
    $("status").textContent = g.notice;
  }
  if (started && g.phase === "over" && !resultShown && g.overClock > 1.6) showResult();
  requestAnimationFrame(frame);
}

loadBest();
showMedals();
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
