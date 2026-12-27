// Input, menus, HUD, saving and the frame loop.
import * as M from "./model.mjs?v=launch";
import { MISSIONS, ENDLESS, findMission, progress } from "./levels.mjs?v=launch";
import { Renderer } from "./render.mjs?v=launch";
import { Sound } from "./audio.mjs?v=launch";
import { highScore } from "../high-scores.mjs";

const $ = (id) => document.getElementById(id), stage = $("stage"), canvas = $("game"), studio = new URLSearchParams(location.search).has("studio");
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem("dead-of-night-" + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem("dead-of-night-" + k, JSON.stringify(v)); } catch {} } };
const best = highScore("dead-of-night-best", (n) => ($("best").textContent = n ? n.toLocaleString() : "—")), sound = new Sound(), calm = matchMedia("(prefers-reduced-motion: reduce)");
const opts = { players: 1, difficulty: "normal", mission: "wharf", ...store.get("options", {}) }; let unlocked = store.get("unlocked", 0);
let said = 0, R, g, mode = "title", save = null, acc = 0, last = 0, shopFor = 0, demo = true, dying = 0, touching = false, device = "keys";
const money = (n) => "$" + Math.round(n).toLocaleString();
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => "&#" + c.charCodeAt(0) + ";");

// ---- input ------------------------------------------------------------------------------------
const keys = new Set(), tapped = new Set(), mouse = { u: 0.6, v: 0.5, fire: false }, wheel = { n: 0 }, sticks = { move: null, aim: null }, pads = [{}, {}];
const GAME_KEYS = /^(Key[WASDEFGQRXV]|Arrow|Space|Digit[1-6]|Shift|Enter|Slash|Period|Comma|Tab)/;
addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if ((e.code === "KeyP" || e.code === "Escape") && !e.repeat) { if (mode === "play") pause(); else if (mode === "pause") resume(); else if (mode === "missions") title(); return; }
  if (e.code === "KeyM" && !e.repeat) $("sound").click();
  if (mode !== "play" || !GAME_KEYS.test(e.code)) return;
  e.preventDefault(); if (!keys.has(e.code)) tapped.add(e.code); keys.add(e.code); device = "keys";
});
addEventListener("keyup", (e) => keys.delete(e.code));
addEventListener("blur", () => { keys.clear(); mouse.fire = false; if (mode === "play" && !studio) pause(); });
document.addEventListener("visibilitychange", () => { if (document.hidden && mode === "play" && !studio) pause(); });
const where = (e) => { const b = canvas.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
stage.addEventListener("pointermove", (e) => { if (e.pointerType === "touch") return moveStick(e); [mouse.u, mouse.v] = where(e); device = "keys"; });
stage.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button, .card")) return; sound.start();
  if (e.pointerType === "touch") return startStick(e);
  if (mode !== "play") return; e.preventDefault(); canvas.focus({ preventScroll: true }); [mouse.u, mouse.v] = where(e);
  if (e.button === 0) { mouse.fire = true; mouse.tap = true; } if (e.button === 2) mouse.melee = true; if (e.button === 1) tapped.add("KeyG");
});
addEventListener("pointerup", (e) => { if (e.pointerType === "touch") return endStick(e); if (e.button === 0) mouse.fire = false; });
addEventListener("pointercancel", endStick);
stage.addEventListener("contextmenu", (e) => e.preventDefault());
stage.addEventListener("wheel", (e) => { if (mode !== "play") return; e.preventDefault(); wheel.n = Math.sign(e.deltaY || e.deltaX); }, { passive: false });
// Touch: the left half of the screen walks, the right half aims and fires.
function startStick(e) { if (mode !== "play") return; e.preventDefault(); touching = true; device = "touch"; stage.classList.add("touch-on"); const [u] = where(e), k = u < 0.5 ? "move" : "aim"; if (sticks[k]) return; sticks[k] = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 }; }
function moveStick(e) { for (const k of ["move", "aim"]) { const s = sticks[k]; if (s?.id === e.pointerId) { const d = Math.hypot(e.clientX - s.x, e.clientY - s.y), m = Math.min(1, d / 46); s.dx = ((e.clientX - s.x) / (d || 1)) * m; s.dy = ((e.clientY - s.y) / (d || 1)) * m; } } }
function endStick(e) { for (const k of ["move", "aim"]) if (sticks[k]?.id === e.pointerId) sticks[k] = null; }
for (const b of document.querySelectorAll("[data-tap]")) b.addEventListener("pointerdown", (e) => { e.preventDefault(); e.stopPropagation(); touching = true; device = "touch"; const k = b.dataset.tap; tapped.add(k); keys.add(k); const up = () => { keys.delete(k); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); }; addEventListener("pointerup", up); addEventListener("pointercancel", up); });

const tap = (k) => tapped.has(k), held = (...k) => k.some((c) => keys.has(c));
function readPad(i) {
  const list = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected), p = list[i]; if (!p) return null;
  const m = pads[i], b = (n) => (p.buttons[n]?.value || 0) > 0.35, edge = (n) => { const on = b(n), was = m[n]; m[n] = on; return on && !was; }, ax = (x, y) => { const d = Math.hypot(x || 0, y || 0); return d < 0.2 ? [0, 0, 0] : [x / d * Math.min(1, (d - 0.2) / 0.75), y / d * Math.min(1, (d - 0.2) / 0.75), d]; };
  const l = ax(p.axes[0], p.axes[1]), r = ax(p.axes[2], p.axes[3]), q = { mx: l[0], my: l[1], fire: b(7), throw: b(6), dash: edge(4) || edge(0), melee: edge(5) || edge(1), reload: edge(2), use: b(2), weapon: edge(3) ? 1 : 0, item: edge(15) ? 1 : edge(14) ? -1 : 0, start: edge(9), up: edge(12), down: edge(13) };
  if (r[2] > 0.3) { q.aim = Math.atan2(r[1], r[0]); q.reach = 4 + r[2] * 8; } q.live = l[2] > 0 || r[2] > 0 || p.buttons.some((x) => x.pressed); return q;
}
// Points a pad, a thumb or a second keyboard player at whoever is nearest to where they face.
function assist(p, a, cone) { let b = null, s = cone; for (const z of g.dead) { const dx = z.x - p.x, dy = z.y - p.y, d = Math.hypot(dx, dy); if (d > 15 || d < 0.3) continue; const e = Math.abs(((Math.atan2(dy, dx) - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI), k = e + d * (cone > 2 ? 0.25 : 0.01); if (e < cone && k < s + (cone > 2 ? 4 : 0) && (!b || k < b.k) && M.sees(g, p, z)) b = { z, k, d, a: Math.atan2(dy, dx) }; } return b; }
function inputs() {
  const two = g.players.length > 1, n = [...(navigator.getGamepads?.() || [])].filter((p) => p?.connected).length, padFor = two ? (n > 1 ? [0, 1] : [-1, 0]) : [0, -1], out = [];
  for (const p of g.players) {
    let q = { mx: 0, my: 0 };
    if (p.i === 0) {
      const arrows = !two || n > 0; q.mx = (held("KeyD") || (arrows && held("ArrowRight"))) - (held("KeyA") || (arrows && held("ArrowLeft"))); q.my = (held("KeyS") || (arrows && held("ArrowDown"))) - (held("KeyW") || (arrows && held("ArrowUp")));
      if (device === "touch") { const m = sticks.move, a = sticks.aim; if (m) { q.mx = m.dx; q.my = m.dy; } if (a && Math.hypot(a.dx, a.dy) > 0.25) { const f = Math.atan2(a.dy, a.dx), t = assist(p, f, 0.3); q.aim = t ? t.a : f; q.reach = t ? t.d : 9; q.fire = M.WEAPONS[p.kit.gun].auto || g.tick % 13 < 7; } }
      else if (device === "keys") { const w = R.ground(mouse.u, mouse.v, 1.15), dx = w[0] - p.x, dy = w[1] - p.y; if (Math.hypot(dx, dy) > 0.35) { q.aim = Math.atan2(dy, dx); q.reach = Math.hypot(dx, dy); } q.fire = mouse.fire || mouse.tap || held("KeyV"); }
      q.melee = mouse.melee || tap("KeyF"); q.dash = tap("Space") || tap("ShiftLeft"); q.throw = held("KeyG"); q.reload = tap("KeyR"); q.use = held("KeyE"); q.weapon = tap("KeyQ") ? 1 : wheel.n; q.item = tap("KeyX") || tap("Tab") ? 1 : 0;
      Object.keys(M.WEAPONS).forEach((id, i) => { if (tap("Digit" + (i + 1))) q.weapon = id; });
    } else if (padFor[1] < 0 || n === 0) {
      // No second pad: arrows walk, the gun finds its own target.
      q.mx = held("ArrowRight") - held("ArrowLeft"); q.my = held("ArrowDown") - held("ArrowUp"); const t = assist(p, p.a, 3.2); if (t) { q.aim = t.a; q.reach = t.d; } q.fire = held("Enter", "ShiftRight") && (M.WEAPONS[p.kit.gun].auto || g.tick % 14 < 7); q.dash = tap("Slash"); q.throw = held("Period"); q.use = held("Comma"); q.melee = t && t.d < 1.6 && held("Enter"); q.weapon = tap("Digit0") ? 1 : 0;
    }
    const pad = padFor[p.i] >= 0 && readPad(padFor[p.i]);
    if (pad) { if (pad.start) return pause(); if (p.i > 0 || device === "pad" || pad.live) { if (p.i === 0 && pad.live) device = "pad"; if (p.i > 0 || device === "pad") { if (pad.aim !== undefined) { const t = assist(p, pad.aim, 0.2); if (t) { pad.aim = t.a; pad.reach = t.d; } } else if (pad.fire) pad.aim = p.a; q = pad; } } }
    out.push(q);
  }
  return out;
}

// ---- runs, saves and menus ----------------------------------------------------------------------
function begin(o, isDemo = false) {
  demo = isDemo; g = M.newGame(o); R.setLevel(g.L); g.opts = o; acc = 0; dying = 0; shopFor = 0; $("floats").textContent = ""; said = 0; hint.classList.remove("on");
  R.frame(g, 0, { snap: true, dark: isDemo && false });
}
function startMission(id, carry) {
  sound.start(); store.set("options", opts); const kits = carry?.kits || Array.from({ length: opts.players }, () => M.newKit(Math.round((M.STIPEND[id] || 0) / opts.players)));
  save = { mission: id, players: kits.length, difficulty: carry?.difficulty || opts.difficulty, kits, from: -1, score: carry?.score || 0, stats: carry?.stats, seed: (Math.random() * 1e6) | 0 };
  store.set("save", save); begin(save); const d = findMission(id), n = MISSIONS.findIndex((m) => m.id === id);
  show({ kind: "intro", kicker: d.endless ? "Endless" : `Mission ${n + 1} of ${MISSIONS.length}`, title: d.name, text: d.brief, go: kits.some((k) => k.cash >= 120) ? "Gear up" : "Move out", act: () => { if (g.players.some((p) => p.kit.cash >= 120)) { g.safe = { start: true }; openShop(); } else play(); }, second: "Back", back: title });
}
function retry() { begin({ ...save, seed: (Math.random() * 1e6) | 0 }); play(); }
function play() { mode = "play"; hide(); keys.clear(); tapped.clear(); mouse.fire = false; canvas.focus({ preventScroll: true }); sound.start(); sound.hush(false); }
function pause() { if (mode !== "play") return; mode = "pause"; sound.hush(true); show({ kind: "pause", kicker: g.def.name, title: "Paused", text: "", go: "Resume", act: resume, second: "Leave for the menu", back: title, help: true }); }
function resume() { if (mode === "pause") play(); }
function title() {
  mode = "title"; save = store.get("save", null); if (save && !(findMission(save.mission) && save.kits?.length)) save = null; for (const k of save?.kits || []) k.guns.rifle.reserve = Infinity;
  if (!demo || !g) attract(); sound.hush(true); const s = save, d = s && findMission(s.mission);
  show({ kind: "title", kicker: "", title: "Dead of Night", text: "The power went first. Four streets, one torch, and a city that walks toward noise.", go: s ? "Continue" : "Play", act: () => (s ? resumeRun(s) : missions()), second: s ? "New run" : "", back: missions, note: s ? `${d.name}${s.from >= 0 ? ", from the safehouse" : ""} · ${money(s.kits[0].cash)}` : "", help: true });
}
function resumeRun(s) { save = s; begin({ ...s, seed: (Math.random() * 1e6) | 0 }); play(); }
function attract() { const m = MISSIONS[Math.min(unlocked, 3)], k = M.newKit(); Object.assign(k.guns, { smg: { lvl: 1, clip: 56, reserve: 900 }, shotgun: { lvl: 1, clip: 10, reserve: 200 } }); k.items.grenade = 6; begin({ mission: m.id, difficulty: "normal", kits: [k], seed: 4 }, true); }
function missions() {
  mode = "missions"; const seg = (key, list) => `<div class="seg" role="group" aria-label="${key}">${list.map(([v, n]) => `<button type="button" data-opt="${key}" data-val="${v}" aria-pressed="${String(opts[key]) === String(v)}">${n}</button>`).join("")}</div>`;
  const rows = [...MISSIONS, ENDLESS].map((m, i) => { const open = i === 4 || i <= unlocked; return `<button type="button" class="mission ${m.sky}" data-mission="${m.id}" ${open ? "" : "disabled"}><b>${m.name}</b><span>${open ? (i === 4 ? "Endless waves" : `Mission ${i + 1}`) : "Finish the one before"}</span></button>`; }).join("");
  show({ kind: "missions", kicker: "", title: "Choose a street", html: `<div class="opts">${seg("players", [[1, "One player"], [2, "Two players"]])}${seg("difficulty", Object.entries(M.LEVELS).map(([k, v]) => [k, v.name]))}</div><div class="list">${rows}</div><p class="fine" id="twohelp"></p>`, second: "Back", back: title });
  const help = () => ($("twohelp").textContent = +opts.players === 2 ? "Player two: a gamepad, or arrows to walk, Enter to fire (it aims itself), / to rush, . to throw. Stand by a fallen partner to get them up." : ""); help();
  $("body").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.opt) { opts[b.dataset.opt] = b.dataset.opt === "players" ? +b.dataset.val : b.dataset.val; store.set("options", opts); for (const q of $("body").querySelectorAll(`[data-opt=${b.dataset.opt}]`)) q.setAttribute("aria-pressed", String(q === b)); help(); } else if (b.dataset.mission) startMission(b.dataset.mission); };
}
function show(c) {
  const card = $("card"); card.hidden = false; card.dataset.kind = c.kind; stage.classList.remove("playing"); $("kicker").textContent = c.kicker || ""; $("title").textContent = c.title; $("text").textContent = c.text || ""; $("note").textContent = c.note || ""; $("body").innerHTML = c.html || ""; $("body").onclick = null; $("keys").hidden = !c.help;
  const go = $("go"), two = $("second"); go.hidden = !c.go; go.textContent = c.go || ""; go.onclick = c.act; two.hidden = !c.second; two.textContent = c.second || ""; two.onclick = c.back; (c.go ? go : $("body").querySelector("button:not(:disabled)") || two).focus({ preventScroll: true }); card.scrollTop = 0;
}
function hide() { $("card").hidden = true; stage.classList.add("playing"); }

function openShop() {
  mode = "shop"; checkpoint(); const p = g.players[shopFor], two = g.players.length > 1, dot = (n) => `<i class="lvl" aria-label="level ${n} of 3">${[0, 1, 2].map((i) => `<u class="${i < n ? "on" : ""}"></u>`).join("")}</i>`, at = document.activeElement?.dataset?.buy;
  const btn = (o, grp, id, label, price) => `<button type="button" data-buy="${grp}:${id}" ${p.kit.cash >= price ? "" : "disabled"}><span>${label}</span><b>${money(price)}</b></button>`;
  const row = (o) => `<li class="${o.lvl === -1 ? "new" : ""}"><div><h3>${esc(o.name)}${o.lvl >= 0 ? dot(o.lvl) : ""}${o.max ? `<em>${o.have}/${o.max}</em>` : ""}</h3><p>${esc(o.blurb)}</p></div><div class="buys">${o.action ? btn(o, o.group, o.id, o.action, o.price) : `<span class="done">${o.max ? "Full" : "Maxed"}</span>`}${o.ammo && o.ammo.have < o.ammo.full ? btn(o, "ammo", o.id, `Ammo ${o.ammo.have}/${o.ammo.full}`, o.ammo.price) : ""}</div></li>`;
  const all = M.offers(p), part = (k) => all.filter((o) => o.group === k).map(row).join(""), wave = g.safe?.wave;
  show({ kind: "shop", kicker: wave ? `Wave ${wave} survived` : g.safe?.start ? "Before you go" : "Safehouse. Progress saved.", title: money(p.kit.cash), html: `${two ? `<div class="seg">${g.players.map((q) => `<button type="button" data-who="${q.i}" aria-pressed="${q.i === shopFor}">Player ${q.i + 1}</button>`).join("")}</div>` : ""}<div class="shop"><ul>${part("gun")}</ul><ul>${part("gear")}${part("item")}</ul></div>`, go: "Open the shutter", act: closeShop });
  if (g.def.endless) $("go").textContent = "Next wave"; else if (g.safe?.start) $("go").textContent = "Move out";
  const keep = at && $("body").querySelector(`[data-buy="${at}"]:not(:disabled)`); keep?.focus({ preventScroll: true });
  $("body").onclick = (e) => { const b = e.target.closest("button"); if (!b) return; if (b.dataset.who) { shopFor = +b.dataset.who; openShop(); } else if (b.dataset.buy) { const [grp, id] = b.dataset.buy.split(":"), y = $("card").scrollTop; if (M.buy(p, grp, id)) sound.event({ type: "buy" }); openShop(); $("card").scrollTop = y; } };
}
function closeShop() { checkpoint(); M.leaveSafe(g); play(); }
function checkpoint() {
  if (demo) return; const from = g.passed; if (g.def.endless && !g.safe?.start) { best.submit(g.score); return; }
  save = { ...save, from, kits: g.players.map((p) => M.copyKit(p.kit)), score: g.score, stats: { ...g.stats } }; store.set("save", save);
}
function finish(won) {
  const s = g.stats, rows = [["Killed", s.kills.toLocaleString()], ["Accuracy", s.shots ? Math.min(100, Math.round((100 * s.hits) / s.shots)) + "%" : "—"], ["Time", `${Math.floor(s.time / 60)}:${String(Math.floor(s.time % 60)).padStart(2, "0")}`], ["Score", g.score.toLocaleString()]]; if (g.def.endless) rows.unshift(["Waves", g.wave]);
  const record = best.submit(g.score), html = `<dl>${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join("")}</dl>${record ? "<p class=fine>A new best.</p>" : ""}`; mode = "over"; sound.hush(true);
  if (won) {
    const n = MISSIONS.findIndex((m) => m.id === g.def.id), next = MISSIONS[n + 1]; unlocked = Math.max(unlocked, Math.min(3, n + 1)); store.set("unlocked", unlocked); const carry = { kits: g.players.map((p) => M.copyKit(p.kit)), score: g.score, stats: { ...g.stats }, difficulty: g.difficulty };
    if (next) store.set("save", { ...save, ...carry, mission: next.id, from: -1 }); else store.set("save", null);
    show({ kind: "won", kicker: g.def.name, title: next ? "Still breathing" : "Out of the city", text: next ? "" : "The bridge gets smaller, then the fires do. Nobody on board says anything until the sun is up.", html, go: next ? `On to ${next.name}` : "Back to the start", act: () => (next ? startMission(next.id, carry) : title()), second: next ? "Menu" : "", back: title });
  } else if (g.def.endless) { store.set("save", null); show({ kind: "lost", kicker: g.def.name, title: "The light went out", html, go: "Again", act: () => startMission(g.def.id), second: "Menu", back: title }); }
  else show({ kind: "lost", kicker: g.def.name, title: "They got you", text: save.from >= 0 ? "The last safehouse still has your things." : "", html, go: save.from >= 0 ? "Back to the safehouse" : "Try again", act: retry, second: "Menu", back: title });
}

// ---- HUD ------------------------------------------------------------------------------------------
const hint = $("hint"), put = (id, v) => { const e = $(id); if (e.textContent !== v) e.textContent = v; };
function tell(t, s = 3) { hint.textContent = t; hint.classList.add("on"); said = s; }
function hud(dt) {
  put("score", g.score.toLocaleString()); put("mult", "×" + g.mult); put("cash", money(g.players[0].kit.cash));
  for (const p of g.players) {
    const e = $("p" + p.i), k = p.kit.guns[p.kit.gun], w = M.WEAPONS[p.kit.gun], hp = Math.max(0, p.hp / M.maxHp(p)); e.hidden = false; e.classList.toggle("low", hp < 0.33); e.classList.toggle("down", !!p.down);
    e.querySelector(".hp i").style.width = hp * 100 + "%"; e.querySelector(".rush i").style.width = (1 - p.dashCool / 1.7) * 100 + "%";
    const t = [p.kit.gun, k.clip, k.reserve, p.kit.item, p.kit.items[p.kit.item], p.reload > 0, Object.keys(p.kit.guns).length].join(); if (e.dataset.t !== t) { e.dataset.t = t; e.querySelector(".gun").innerHTML = `<b>${w.name}</b><span>${p.reload > 0 ? "…" : k.clip}<small>${k.reserve === Infinity ? "" : " / " + k.reserve}</small></span>`; e.querySelector(".item").innerHTML = `<b>${M.ITEMS[p.kit.item].name}</b><span>${p.kit.items[p.kit.item]}</span>`; }
  }
  $("p1").hidden = g.players.length < 2;
  const p = g.players[0], r = !p.down && M.reachable(g, p), key = device === "pad" ? "X" : device === "touch" ? "Use" : "E", siege = g.siege, bar = $("siege");
  let t = ""; if (r) t = r.winch ? (g.L.beats.find((b) => b.winch === r.prop.id).evac ? `Hold ${key} to light the beacon` : `Hold ${key} to start the winch. It is loud.`) : `Hold ${key} to search`; else { const d = g.players.find((q) => q.down); if (d && g.players.length > 1) t = `Player ${d.i + 1} is down. Stand close to help.`; }
  const pr = $("prompt"); if (pr.textContent !== t) pr.textContent = t; pr.classList.toggle("on", !!t);
  bar.hidden = !(siege || (g.def.endless && g.wave)); if (siege) { const k = Math.min(1, siege.t / siege.b.hold); put("siegename", siege.b.evac ? "Helicopter inbound" : "Shutter rising"); $("siegebar").style.width = k * 100 + "%"; } else if (g.def.endless) { put("siegename", g.lull > 0 ? "Quiet, for now" : `Wave ${g.wave}: ${g.dead.length + (g.due?.length || 0) * 12} left`); $("siegebar").style.width = (g.lull > 0 ? 100 : 0) + "%"; }
  if (said > 0 && (said -= dt) <= 0) hint.classList.remove("on");
  // Which way: an arrow at the edge when the street turns away.
  if (!g.def.endless) { const s = progress(g.L, p.x, p.y), route = g.L.segs.find((q) => s < q.s1 - 0.5) || g.L.segs.at(-1), a = Math.atan2(route.dy, route.dx), show = g.dead.every((z) => !z.awake || Math.hypot(z.x - p.x, z.y - p.y) > 13); $("way").style.opacity = show ? 0.8 : 0; $("way").style.transform = `translate(-50%,-50%) rotate(${a}rad) translateX(min(34cqh,34cqw))`; }
  const cross = $("cross"); if (device === "keys") { cross.style.transform = `translate(${mouse.u * canvas.clientWidth}px, ${mouse.v * canvas.clientHeight}px)`; cross.style.setProperty("--c", p.charge); cross.classList.toggle("ready", p.charge >= 1); } cross.hidden = device !== "keys";
}
function float(x, y, text, cls = "") { const box = $("floats"); if (box.childElementCount > 14) return; const [u, v] = R.screen(x, y, 1.6), e = document.createElement("span"); e.className = cls; e.textContent = text; e.style.left = u * 100 + "%"; e.style.top = v * 100 + "%"; box.append(e); setTimeout(() => e.remove(), 900); }
let taught = store.get("taught", {}); const teach = (k, t, s = 5) => { if (taught[k] || demo) return; taught[k] = 1; store.set("taught", taught); tell(t, s); };
function react(e) {
  if (demo) { R.onEvent(e, g); return; }
  R.onEvent(e, g); sound.event(e);
  if (e.type === "die" && e.pts >= 400) float(e.x, e.y, "+" + e.pts.toLocaleString());
  if (e.type === "take" && e.kind === "orb") float(e.x, e.y, "×" + g.mult, "gold"); if (e.type === "take" && M.ITEMS[e.kind]) float(e.x, e.y, M.ITEMS[e.kind].name);
  if (e.type === "winch") tell(e.evac ? "They heard that. So did everyone else. Hold on." : "Hold the street until the shutter is up", 4.5); if (e.type === "gate" && !g.def.endless) tell("Go", 1.6);
  if (e.type === "alarm") teach("alarm", "Car alarms draw them in. Shoot the car when it is crowded."); if (e.type === "chopper") tell("Get to the helicopter", 6); if (e.type === "wave") tell(`Wave ${e.n}`, 2.4);
  if (e.type === "down" && g.players.length > 1) tell(`Player ${e.i + 1} is down`, 3); if (e.type === "safe") { setTimeout(() => { if (g.safe && mode === "play") openShop(); }, 650); }
  if (e.type === "won" || e.type === "lost") dying = e.type === "won" ? 1.6 : 2.4;
}

// ---- frame loop -------------------------------------------------------------------------------------
let slow = 0;
function fit() { const b = canvas.getBoundingClientRect(), k = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2.9e6 / Math.max(1, b.width * b.height))); R.resize(b.width * k, b.height * k); }
function advance(dt) {
  if (mode === "play" || demo) {
    acc = Math.min(acc + dt * (g.state === "lost" ? 0.35 : 1), 0.09);
    while (acc >= M.DT) {
      acc -= M.DT; let q; if (demo) { q = [M.bot(g, g.players[0])]; if (g.safe) M.leaveSafe(g); g.players[0].hp = Math.max(g.players[0].hp, 60); } else { q = window.__pilot ? g.players.map((p) => M.bot(g, p)) : inputs(); if (!q) return; tapped.clear(); wheel.n = 0; mouse.tap = mouse.melee = false; }
      M.step(g, q); for (const p of g.players) p.sight = M.castRay(g, p.x, p.y, Math.cos(p.a), Math.sin(p.a), 18).d; const ev = g.events; g.events = []; ev.forEach(react); if (g.state !== "play" || g.safe) break;
    }
    if (demo && g.state !== "play") attract();
    if (dying > 0 && !demo && (dying -= dt) <= 0) finish(g.state === "won");
  }
}
function draw(dt) { const p = g.players[0], still = mode === "pause" || mode === "shop" || mode === "over"; R.frame(g, still ? 0 : dt, { calm: calm.matches, low: g.players.length === 1 && !demo ? Math.max(0, 0.32 - p.hp / M.maxHp(p)) * 0.9 : 0 }); if (mode === "play") hud(dt); if (!demo) sound.update(g, mode === "play"); }
function menuPad() { if (mode === "play") return; const q = readPad(0) || {}; if (q.dash || q.start) { if (mode === "pause" && q.start) resume(); else (document.activeElement?.closest?.("#card") ? document.activeElement : $("go")).click(); return; } const d = q.up || q.item < 0 ? -1 : q.down || q.item > 0 ? 1 : 0; if (d) { const l = [...$("card").querySelectorAll("button:not(:disabled):not([hidden])")], i = l.indexOf(document.activeElement); l[(i + d + l.length) % l.length]?.focus(); } }
function loop(now) {
  requestAnimationFrame(loop); if (window.__hold) return; const dt = Math.min(0.1, (now - last) / 1000 || 0); last = now; fit(); menuPad(); advance(dt); draw(dt);
  // Trade sharpness for speed on slower machines, once it is clearly needed.
  if (dt > 0.024 && dt < 0.1) slow++; else slow = Math.max(0, slow - 0.5); if (slow > 70 && R.quality > 0.5) { R.quality = Math.max(0.5, R.quality - 0.15); slow = 0; }
}
$("pause").onclick = () => (mode === "play" ? pause() : resume());
$("sound").onclick = () => { const on = $("sound").getAttribute("aria-pressed") !== "true"; $("sound").setAttribute("aria-pressed", on); $("sound").textContent = on ? "Sound on" : "Sound off"; sound.mute(on); store.set("sound", on); };
if (store.get("sound", true) === false) $("sound").click();
canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); trouble("The graphics driver reset. Reload the page to carry on from the last safehouse."); });
function trouble(t) { $("trouble").hidden = false; $("trouble").textContent = t; }
try {
  R = new Renderer(canvas); fit(); title(); $("loading").hidden = true; requestAnimationFrame(loop);
  if (studio) window.studio = { M, R, get g() { return g; }, set g(v) { g = v; }, get mode() { return mode; }, begin, play, startMission, advance, draw, fit, openShop, hide, sound, opts };
} catch (e) { console.error(e); $("loading").hidden = true; trouble(/WebGL/.test(e.message) ? "This game needs WebGL 2. Try a current version of Firefox, Chrome or Safari with hardware acceleration on." : "Something failed to start: " + e.message); if (studio) throw e; }
