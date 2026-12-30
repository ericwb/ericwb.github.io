import * as M from "./model.mjs?v=dig";
import { createRenderer } from "./render.mjs?v=dig";
import { createAudio } from "./audio.mjs?v=dig";

const $ = (id) => document.getElementById(id);
const canvas = $("game"), stage = $("stage");
const read = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };
const query = new URLSearchParams(location.search);
const audio = createAudio();
audio.set(read("grumpy-worm-sound", "on") === "on");

// ---------- what he has to say about it ----------
const LINES = {
  berry: ["Too sweet.", "Everyone is always giving me fruit.", "Seeds. Lovely. In my teeth. I have no teeth."],
  acorn: ["An acorn. Somebody will want that back.", "Mine now.", "This stays between us."],
  ant: ["Excuse YOU.", "One down. Nine thousand to go.", "Busy, busy. Not any more."],
  beetle: ["Shiny. Now upside down.", "See how YOU like it."],
  hurt: ["OW.", "I felt that in all five hearts.", "Rude."],
  water: ["Wet. Absolutely not.", "This is how it started, you know.", "I will go under it. Not in it."],
  rock: ["Rock. Of course it is.", "I am soft. That is not."],
  mole: ["A MOLE. In MY mud.", "I am not a snack."],
  rumble: ["That is not my stomach.", "Something large is digging. It is not me."],
  robin: ["Not THIS guy.", "I am not breakfast."],
  shadow: ["Something is above me. It is never good news.", "Why did it get dark?"],
  missed: ["Missed. Ha.", "Try the snail next door.", "Slow bird."],
  dig: ["Finally. Peace and quiet.", "Down here nobody asks me anything.", "Roots everywhere. Lovely."],
  splat: ["Every. Single. Drop.", "Directly on my head. Of course."],
  checkpoint: ["Don't look at that.", "I was here. Unfortunately.", "Nature calls."],
  idle: ["We are standing still. Good.", "I could stay here. Forever, even.", "No, take your time. I only live eight years."],
};
const HINTS = {
  move: "← → crawl", dig: "Hold ↓ to dig. In the soil, ← ↑ ↓ → go anywhere.", puddle: "He hates water. Dig under it.", pop: "Ants! Dig beneath one and come up with ↑.",
};
const OUTRO = [
  "This one smells of feet. He moves on.",
  "Occupied. By a mole. With opinions. He moves on.",
  "Dry. Dark. Quiet. Perfect.\nHe gives it two days before he complains.",
];

let levels, terrains, renderer, g, index = 0, mode = "loading", viewW = 1067, last = 0, acc = 0, clock = 0, fade = 1, fadeTo = 0, shake = 0;
let best = Number(read("grumpy-worm-best", 0)) || 0, unlocked = Number(read("grumpy-worm-level", 0)) || 0;
const cam = { x: 0, y: 0 };
let particles = [], bubbleT = 0, bubbleRest = 0, hinted = new Set();
const mood = { lid: 0.4, brow: 0.5, mouth: 1, open: 0, gx: 0.3, gy: 0, blink: 0, anger: 0, flash: 0, puff: 1, raise: 0 };
let nextBlink = 2, close = 1; // close: how far the lens has moved in for a menu
const keys = new Set(), pad = { left: false, right: false, down: false, up: false };
const touch = { left: false, right: false, down: false, up: false };

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function say(kind, force = false) {
  if (!LINES[kind] || (!force && (bubbleRest > 0 || Math.random() < 0.45))) return;
  $("bubble").textContent = pick(LINES[kind]);
  $("bubble").classList.add("on");
  bubbleT = 2.6;
  bubbleRest = 6.5;
  if (kind !== "hurt") audio.play("mutter");
}

// ---------- bits that fly about ----------
const spawn = (o) => particles.push({ age: 0, life: 1, fade: 0.3, vx: 0, vy: 0, g: 0, r: rnd(0, 6), vr: rnd(-5, 5), s: 1, grow: 0, f: Math.floor(rnd(0, 6)), flut: 0, ...o });
function dirt(x, y, n, force = 1) {
  for (let i = 0; i < n; i++) spawn({ kind: "clod", x: x + rnd(-22, 22), y: y + rnd(0, 8), vx: rnd(-150, 150) * force, vy: rnd(120, 360) * force, g: 1300, life: rnd(0.4, 0.8), s: rnd(0.25, 0.75) });
  spawn({ kind: "puff", x, y: y + 6, s: 90 * force, grow: 1.4, flat: 0.5, life: 0.6, fade: 0.6, alpha: 0.35, c: [0.22, 0.15, 0.1] });
}
function drops(x, y, n, force = 1) {
  for (let i = 0; i < n; i++) spawn({ kind: "water", x: x + rnd(-10, 10), y, vx: rnd(-170, 170) * force, vy: rnd(120, 420) * force, g: 1300, life: rnd(0.3, 0.6) * (0.5 + force / 2), s: rnd(0.5, 1.3) });
}
const leafy = () => g.level.theme !== "pine" || Math.random() < 0.5;
function leaves(x, y, n, force = 1) {
  for (let i = 0; i < n; i++) spawn({ kind: "leaf", x: x + rnd(-30, 30), y: y + rnd(0, 20), vx: rnd(-260, 260) * force, vy: rnd(160, 520) * force, g: 520, drag: 1.7, life: rnd(1.4, 2.6), fade: 0.6, s: rnd(0.3, 0.6), flut: rnd(3, 8) });
}
function points(x, y, text) {
  const e = document.createElement("span");
  e.className = "points";
  e.textContent = text;
  e.style.left = `${((x - cam.x) / viewW) * 100}%`;
  e.style.top = `${(1 - (y - cam.y) / M.VIEW_H) * 100}%`;
  $("floats").append(e);
  setTimeout(() => e.remove(), 900);
}

function handle(e) {
  switch (e.type) {
    case "berry": audio.play("berry"); if (Math.random() < 0.12) say("berry"); for (let i = 0; i < 5; i++) spawn({ kind: "mote", x: e.x, y: e.y, vx: rnd(-90, 90), vy: rnd(-40, 130), g: 300, s: rnd(5, 10), life: 0.45, fade: 0.4, c: [0.85, 0.06, 0.04] }); break;
    case "acorn": audio.play("acorn"); say("acorn", true); points(e.x, e.y, `+${e.points}`); break;
    case "knock": audio.play(e.kind); say(e.kind); points(e.x, e.y + 50, `+${e.points}`); dirt(e.x, e.y, 5, 0.6); break;
    case "hurt": audio.play("hurt"); say(["mole", "robin"].includes(e.why) ? e.why : "hurt", true); shake = 9; mood.flash = 1; break;
    case "splat": audio.play("splat"); say("splat"); drops(e.x, e.y, 9, 0.7); break;
    case "drip": if (Math.abs(e.x - cam.x - viewW / 2) < viewW * 0.6) { drops(e.x, e.y + 4, 4, 0.45); if (Math.random() < 0.4) audio.play("drip"); } break;
    case "dig": audio.play("dig"); dirt(e.x, e.y, 9, 0.7); if (Math.random() < 0.4) say("dig"); break;
    case "surface": audio.play("surface"); dirt(e.x, e.y, 14, 1); if (leafy()) leaves(e.x, e.y, 3, 0.6); break;
    case "blocked": audio.play("blocked"); say(e.why, !hinted.has(e.why)); hinted.add(e.why); break;
    case "rumble": audio.play("rumble"); say("rumble", !hinted.has("mole")); if (!hinted.has("mole")) { hinted.add("mole"); hint("Mole! It comes straight at you. Dig up or down, out of its way."); } break;
    case "shadow": audio.play("shadow"); say("shadow", !hinted.has("robin")); if (!hinted.has("robin")) { hinted.add("robin"); hint("Bird! Dig in with ↓, or shelter under a toadstool."); } break;
    case "peck": audio.play("peck"); shake = 13; dirt(e.x, e.y, 16, 1.1); leaves(e.x, e.y, 5, 0.8); break;
    case "missed": say("missed"); points(e.x, e.y + 70, "+50"); break;
    case "checkpoint": audio.play("checkpoint"); say("checkpoint", true); points(e.x, M.groundAt(g.terrain, e.x) + 80, "SAVED"); break;
    case "faint": audio.play("faint"); break;
    case "home": audio.play("home"); dirt(g.level.goal, M.groundAt(g.terrain, g.level.goal) + 20, 16, 0.8); break;
  }
}
function hint(text) {
  $("hint").textContent = text;
  $("hint").classList.add("on");
  clearTimeout(hint.t);
  hint.t = setTimeout(() => $("hint").classList.remove("on"), 5200);
}

// ---------- his face ----------
function feel(dt) {
  const w = g.worm, near = 1 - Math.exp(-dt * 9);
  const to = (k, v, r = near) => (mood[k] += (v - mood[k]) * r);
  const angry = g.grump / 100, hurtNow = w.hurtT > 1.1, bird = g.robin.phase === "warn" && w.burrow < 0.5, beast = g.mole.phase !== "away" && w.burrow > 0, scared = bird || beast;
  mood.flash = Math.max(0, mood.flash - dt * 3);
  to("anger", angry * 0.7);
  to("lid", hurtNow || scared ? 0.05 : 0.5 + angry * 0.12);
  to("brow", hurtNow ? -0.25 : scared ? 0.1 : 0.72 + angry * 0.45);
  to("mouth", 1 + angry * 0.35);
  to("open", hurtNow ? 0.9 : bubbleT > 1.2 ? Math.max(0, Math.sin(clock * 17)) * 0.5 : 0, 1 - Math.exp(-dt * 22));
  to("puff", 1 + 0.05 * angry);
  let gx = 0.5, gy = 0;
  if (beast) { gx = Math.max(-0.75, Math.min(0.75, ((g.mole.x - w.x) * w.face) / 300)); gy = 0; }
  else if (bird) { gx = Math.max(-0.7, Math.min(0.7, ((g.robin.x - w.x) * w.face) / 200)); gy = 0.75; }
  else if (w.on === "soil") gy = Math.max(-0.5, Math.min(0.5, w.vy / 300));
  else if (w.idle > 2) { gx = Math.sin(clock * 0.7) > 0.2 ? 0.7 : -0.35; gy = 0.1; }
  to("gx", gx); to("gy", gy);
  to("raise", w.on === "ground" ? (w.idle > 0.15 ? 1 + 0.18 * Math.sin(clock * 1.7) : 0.35 + 0.14 * Math.sin(w.crawl * 0.075)) : 0.1);
  nextBlink -= dt;
  if (nextBlink < 0) nextBlink = rnd(1.6, 4.5);
  to("blink", nextBlink < 0.09 || (w.burrow > 0.15 && w.burrow < 0.7) ? 1 : 0, 1 - Math.exp(-dt * 40));
}

function camera(dt, snap = false) {
  const w = g.worm, L = g.level.length;
  const look = w.face * 70 + w.vx * 0.32;
  const wy = g.status === "home" ? Math.max(w.y, M.groundAt(g.terrain, w.x)) : w.y;
  const tx = Math.max(0, Math.min(L - viewW, w.x + look - viewW * 0.45));
  const floor = M.groundAt(g.terrain, w.x);
  // Underground the view sinks with him, but keeps the surface in sight when it can.
  const ty = Math.max(0, Math.min(1000 - M.VIEW_H, Math.min(floor - 205, wy - 130)));
  const k = snap ? 1 : 1 - Math.exp(-dt * 3.6);
  cam.x += (tx - cam.x) * k;
  cam.y += (ty - cam.y) * (snap ? 1 : 1 - Math.exp(-dt * 3));
}

// ---------- the loop ----------
function input() {
  const k = (...c) => c.some((x) => keys.has(x));
  return {
    left: k("ArrowLeft", "KeyA") || pad.left || touch.left, right: k("ArrowRight", "KeyD") || pad.right || touch.right,
    down: k("ArrowDown", "KeyS") || pad.down || touch.down, up: k("ArrowUp", "KeyW") || pad.up || touch.up,
  };
}
let padWas = [];
function pollPad() {
  const p = [...(navigator.getGamepads?.() ?? [])].find(Boolean);
  if (!p) { pad.left = pad.right = pad.down = pad.up = false; return; }
  const b = p.buttons.map((x) => x.pressed), hit = (i) => b[i] && !padWas[i];
  pad.left = p.axes[0] < -0.35 || b[14]; pad.right = p.axes[0] > 0.35 || b[15]; pad.down = p.axes[1] > 0.45 || b[13]; pad.up = p.axes[1] < -0.45 || b[12];
  if (hit(9)) mode === "play" || mode === "paused" ? togglePause() : primary();
  else if (hit(0) && mode !== "play") primary();
  padWas = b;
}

export function update(dt) {
  clock += dt;
  if (mode === "play" || mode === "home" || mode === "fainted" || mode === "title" || mode === "finished" || mode === "intro") {
    acc = Math.min(acc + dt, 0.1);
    const keysNow = mode === "play" ? input() : {};
    while (acc >= M.DT - 1e-9) { M.step(g, keysNow); acc -= M.DT; }
    for (const e of g.events.splice(0)) if (mode !== "title" && mode !== "intro") handle(e);
    bubbleT -= dt; bubbleRest -= dt;
    if (bubbleT < 0) $("bubble").classList.remove("on");
    if (mode === "play") {
      if (g.worm.idle > 7) { g.worm.idle = 0.5; say("idle", true); }
      for (const [x, name] of g.level.signs) if (g.worm.x > x - 120 && !hinted.has(name)) { hinted.add(name); hint(HINTS[name]); }
      const w = g.worm, m = g.mole, going = Math.hypot(w.vx, w.vy);
      if (w.on === "soil" && going > 40) {
        if (Math.random() < dt * 11) spawn({ kind: "clod", x: w.x + (w.vx / going) * 20 + rnd(-10, 10), y: w.y + (w.vy / going) * 20 + rnd(-10, 14), vx: rnd(-50, 50), vy: rnd(0, 70), g: 700, life: 0.4, s: rnd(0.15, 0.38), loose: true });
        if (Math.random() < dt * 7) audio.play("scrape");
      }
      if (m.phase !== "away") {
        // Loose earth shakes out where the mole is, or at the edge of view nearest to it.
        const x = Math.max(cam.x + 12, Math.min(cam.x + viewW - 12, m.x + (m.phase === "charge" ? m.dir * 110 : 0)));
        shake = Math.max(shake, m.phase === "warn" ? 1.5 + m.t * 2 : 4);
        if (Math.random() < dt * 60) spawn({ kind: "clod", x: x + rnd(-26, 26), y: m.y + rnd(-46, 50), vx: rnd(20, 190) * m.dir, vy: rnd(-20, 160), g: 800, life: rnd(0.3, 0.6), s: rnd(0.3, 0.9), loose: true });
      }
      if (g.level.theme === "autumn" && Math.random() < dt * 1.1) spawn({ kind: "leaf", x: cam.x + rnd(0, viewW * 1.2), y: cam.y + 640, vx: rnd(-60, -10), vy: -60, g: 90, drag: 1, life: 7, fade: 1, s: rnd(0.3, 0.55), flut: rnd(1.5, 3.5), vr: rnd(-1.4, 1.4) });
      if (g.status === "fainted" && mode === "play") { mode = "fainted"; setTimeout(() => show("fainted"), 1100); }
      if (g.status === "home") { mode = "home"; setTimeout(finish, 3400); }
    }
    for (const p of particles) {
      p.age += dt; p.life -= dt; p.vy -= p.g * dt;
      if (p.drag) { const k = Math.exp(-p.drag * dt); p.vx *= k; p.vy *= k; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.r += p.vr * dt;
      const y = (p.kind === "clod" && !p.loose) || p.kind === "leaf" ? M.groundAt(g.terrain, p.x) + 3 : -1e9;
      if (p.y < y) { p.y = y; p.vx *= 0.8; p.vr *= 0.8; p.vy *= -0.2; }
    }
    particles = particles.filter((p) => p.life > 0).slice(-420);
    feel(dt);
    camera(dt);
    hud();
  }
  fade += (fadeTo - fade) * (1 - Math.exp(-dt * 4));
  close += ((mode === "play" || mode === "home" || mode === "fainted" ? 0 : 1) - close) * (1 - Math.exp(-dt * 3.5));
  shake *= Math.exp(-dt * 7);
}
export function render() {
  // Menus sit on the left, so the lens closes in with him on the right.
  const e = close * close * (3 - 2 * close), w0 = g?.worm;
  const c = { x: Math.max(0, cam.x + Math.sin(clock * 91) * shake), y: Math.max(0, cam.y + Math.sin(clock * 77 + 1) * shake) };
  const flicker = g && g.worm.hurtT > 0 && mode === "play" && Math.sin(clock * 38) < -0.35;
  if (g) renderer.draw(g, { w: viewW, cam: c, time: clock, particles, mood: flicker ? null : mood, fade, ...lens(e, c, w0) });
  if (g && bubbleT > 0) {
    const w = g.worm, b = $("bubble");
    b.style.left = `${Math.max(13, Math.min(87, ((w.x - cam.x) / viewW) * 100))}%`;
    b.style.top = `${Math.max(16, (1 - (w.y + 62 - cam.y) / M.VIEW_H) * 100)}%`;
  }
}
function lens(e, c, w) {
  if (e < 0.004) return {};
  const zoom = 1 + 1.7 * e, sx = (w.x - c.x) / viewW, sy = ((g.status === "home" ? Math.max(w.y, M.groundAt(g.terrain, w.x)) : w.y) - c.y) / M.VIEW_H;
  // Choose the zoom centre that puts his face right of the text, then keep inside the picture.
  const aim = (at, to) => Math.max(0, Math.min(1, (at * zoom - to) / (zoom - 1)));
  return { zoom, zx: aim(sx, sx + (0.8 - sx) * e), zy: aim(sy, sy + (0.5 - sy) * e) };
}
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000 || 0);
  last = now;
  pollPad();
  if (window.__hold) return;
  update(dt);
  render();
}
const shown = {};
function put(id, v) { if (shown[id] !== v) { shown[id] = v; $(id).textContent = v; } }
function hud() {
  put("score", g.score.toLocaleString("en-US"));
  put("berries", `${g.berriesEaten}/${g.berries.length}`);
  put("acorns", `${g.acornsFound}/${g.acorns.length}`);
  const h = `${g.hearts}`;
  if (shown.hearts !== h) { shown.hearts = h; [...$("hearts").children].forEach((e, i) => e.classList.toggle("lost", i >= g.hearts)); $("hearts").setAttribute("aria-label", `${g.hearts} of ${M.MAX_HEARTS} hearts`); }
}
function resize() {
  const r = canvas.getBoundingClientRect();
  if (!r.width || !r.height) return;
  viewW = Math.max(800, Math.min(1440, M.VIEW_H * (r.width / r.height)));
  const k = Math.min(devicePixelRatio || 1, 2, 2560 / r.width);
  const w = Math.round(r.width * k), h = Math.round(r.height * k);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
}

// ---------- screens ----------
const CARDS = {
  title: () => ({ kicker: "", title: "Grumpy Worm", text: "It rained. His burrow flooded. He would like it noted that he is not happy about any of this.", go: unlocked ? "Carry on" : "Fine. Let’s go.", chips: true }),
  intro: () => ({ kicker: `Part ${index + 1} of ${levels.length}`, title: levels[index].name, text: levels[index].intro, go: "Crawl" }),
  paused: () => ({ kicker: "Paused", title: "Good. A rest.", text: "← → to crawl. Hold ↓ to dig, then steer through the soil with all four arrows. ↑ brings him up again.", go: "Must we?", second: "Start this part again" }),
  fainted: () => ({ kicker: "Flattened", title: "Unacceptable.", text: "He will be writing a letter. Back to the last pile, less 300 points.", go: "Try again" }),
  finished: () => {
    const b = g.bonus, end = index === levels.length - 1;
    return { kicker: end ? "Home at last" : "A burrow!", title: end ? "Hmph. It’ll do." : "Not this one.", text: OUTRO[index], stats: [["Berries", `${g.berriesEaten} of ${g.berries.length}`], ["Acorns", `${g.acornsFound} of ${g.acorns.length}`], ["Speed", `+${b.time}`], ["Hearts", `+${b.hearts}`], ...(b.tidy ? [["Never flattened", `+${b.tidy}`]] : []), ["Score", g.score.toLocaleString("en-US")]], go: end ? "Do it all again" : "Onward, grudgingly" };
  },
};
function show(name) {
  const c = CARDS[name]();
  mode = name;
  $("kicker").textContent = c.kicker; $("title").textContent = c.title; $("text").textContent = c.text;
  $("go").textContent = c.go; $("second").hidden = !c.second; $("second").textContent = c.second ?? "";
  $("stats").replaceChildren(...(c.stats ?? []).flatMap(([k, v]) => { const a = document.createElement("dt"), b = document.createElement("dd"); a.textContent = k; b.textContent = v; return [a, b]; }));
  $("chips").replaceChildren(...(c.chips ? levels.map((l, i) => { const b = document.createElement("button"); b.type = "button"; b.textContent = `${i + 1}. ${l.name}`; b.disabled = i > unlocked; b.addEventListener("click", () => begin(i)); return b; }) : []));
  $("card").dataset.kind = name;
  $("card").hidden = false;
  stage.classList.toggle("playing", false);
  $("bubble").classList.remove("on");
  if (name === "paused") audio.running(false);
  $("go").focus({ preventScroll: true });
}
function hide() {
  $("card").hidden = true;
  stage.classList.add("playing");
  mode = "play";
  audio.running(true);
  canvas.focus({ preventScroll: true });
}
async function open(i, score = 0) {
  index = i;
  mode = "loading";
  fadeTo = 1;
  $("loading").hidden = false;
  $("card").hidden = true;
  await renderer.loadLevel(i, levels[i], terrains[i], (p) => ($("bar").style.width = `${p * 100}%`));
  g = M.newGame(levels[i], terrains[i], { seed: (Math.random() * 1e9) | 0, score });
  particles = [];
  for (const k of Object.keys(shown)) delete shown[k];
  audio.theme(levels[i].theme);
  close = 1;
  camera(0, true);
  hud();
  $("loading").hidden = true;
  fadeTo = 0;
}
async function begin(i, score = 0) {
  audio.start();
  audio.play("click");
  try { await open(i, score); } catch (e) { return fail(e); }
  show("intro");
}
function primary() {
  if ($("card").hidden) return;
  audio.start();
  audio.play("click");
  if (mode === "title") begin(Math.min(unlocked, levels.length - 1));
  else if (mode === "intro") { g.time = 0; hide(); audio.play("mutter"); }
  else if (mode === "paused") hide();
  else if (mode === "fainted") { M.revive(g); camera(0, true); hide(); }
  else if (mode === "finished") index === levels.length - 1 ? begin(0) : begin(index + 1, g.score);
}
function finish() {
  if (g.score > best) { best = g.score; write("grumpy-worm-best", best); showBest(); }
  if (index + 1 < levels.length && index + 1 > unlocked) { unlocked = index + 1; write("grumpy-worm-level", unlocked); }
  show("finished");
}
const showBest = () => ($("best").textContent = best ? best.toLocaleString("en-US") : "—");
function togglePause() { if (mode === "play") show("paused"); else if (mode === "paused") primary(); }
function fail(e) {
  console.error(e);
  $("loading").hidden = true;
  $("trouble").hidden = false;
  $("trouble").textContent = renderer ? "The forest would not load. Check your connection and reload the page." : "Grumpy Worm needs WebGL 2, and this browser has it switched off or missing.";
}

// ---------- controls ----------
const OURS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space", "KeyA", "KeyD", "KeyW", "KeyS"]);
addEventListener("keydown", (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.code === "KeyP" || (e.code === "Escape" && mode === "play")) { togglePause(); return; }
  if (e.code === "KeyM") { $("sound").click(); return; }
  if (mode !== "play") {
    if ((e.code === "Space" || e.code === "Enter") && !e.repeat && e.target.tagName !== "BUTTON" && !$("card").hidden) { e.preventDefault(); primary(); }
    return;
  }
  if (!OURS.has(e.code) || (e.target.tagName === "BUTTON" && e.code === "Space")) return;
  e.preventDefault();
  keys.add(e.code);
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); if (mode === "play") show("paused"); });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "play") show("paused"); });
for (const b of document.querySelectorAll(".touch-controls button")) {
  const k = b.dataset.key;
  b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); touch[k] = true; });
  for (const t of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(t, () => { touch[k] = false; });
  b.addEventListener("contextmenu", (e) => e.preventDefault());
}
$("go").addEventListener("click", primary);
$("second").addEventListener("click", () => begin(index, g.startScore));
$("pause").addEventListener("click", () => { togglePause(); });
const soundLabel = () => { $("sound").textContent = audio.on ? "Sound on" : "Sound off"; $("sound").setAttribute("aria-pressed", String(audio.on)); };
$("sound").addEventListener("click", () => { audio.start(); audio.set(!audio.on); write("grumpy-worm-sound", audio.on ? "on" : "off"); soundLabel(); if (mode === "play") canvas.focus({ preventScroll: true }); });
soundLabel();
showBest();
new ResizeObserver(resize).observe(canvas);
addEventListener("resize", resize);

async function main() {
  try { renderer = createRenderer(canvas); } catch (e) { return fail(e); }
  if (!renderer) return fail(new Error("no WebGL 2"));
  const get = async (f) => { const r = await fetch(new URL(`${f}?v=dig`, import.meta.url)); if (!r.ok) throw new Error(f); return r.json(); };
  try {
    levels = await get("levels.json");
    terrains = await Promise.all(levels.map((_, i) => get(`terrain-${i}.json`)));
    await renderer.loadCommon();
    resize();
    await open(Math.min(unlocked, levels.length - 1));
  } catch (e) { return fail(e); }
  show("title");
  requestAnimationFrame(frame);
}
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); location.reload(); });
// Used by the tests and the preview recorder.
if (query.has("studio")) window.studio = { M, mood, levels: () => levels, terrains: () => terrains, set close(v) { close = v; }, cam, open, begin, primary, show, hide, update, render, resize, get g() { return g; }, set g(v) { g = v; }, get mode() { return mode; }, set fade(v) { fade = fadeTo = v; }, get viewW() { return viewW; }, camera };
main();
