// Every sound is synthesized: gunfire, the dead, weather, engines and a low score that follows the danger.
export class Sound {
  constructor() { this.on = true; this.voices = 0; this.last = {}; this.x = this.y = 0; }
  start() {
    if (this.ac) { if (this.ac.state === "suspended") this.ac.resume(); return; }
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return;
    const ac = (this.ac = new AC()), rate = ac.sampleRate;
    this.out = ac.createGain(); this.out.gain.value = this.on ? 0.8 : 0;
    const comp = ac.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 6; comp.attack.value = 0.002; comp.release.value = 0.18; this.out.connect(comp).connect(ac.destination);
    const n = (this.noise = ac.createBuffer(1, rate * 2, rate)), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Street echo: a second and a half of decaying noise between the buildings.
    const ir = ac.createBuffer(2, rate * 1.6, rate); for (let c = 0; c < 2; c++) { const q = ir.getChannelData(c); let lp = 0; for (let i = 0; i < q.length; i++) { const t = i / q.length; lp += ((Math.random() * 2 - 1) - lp) * (0.5 - t * 0.42); q[i] = lp * (1 - t) ** 3.2 * (i < rate * 0.02 ? 0 : 1); } }
    this.echo = ac.createConvolver(); this.echo.buffer = ir; const eg = ac.createGain(); eg.gain.value = 0.9; this.echo.connect(eg).connect(this.out);
    this.bed = ac.createGain(); this.bed.gain.value = 0; this.bed.connect(this.out);
    this.rain = this.loop(1500, "bandpass", 0.4, this.bed); this.low = this.loop(220, "lowpass", 0.7, this.bed);
    // Score: two detuned drones under a slow pulse.
    this.score = ac.createGain(); this.score.gain.value = 0; const f = (this.scoreF = ac.createBiquadFilter()); f.type = "lowpass"; f.frequency.value = 240; f.Q.value = 3; this.score.connect(this.out); f.connect(this.score);
    for (const [hz, type, g] of [[41.2, "sawtooth", 0.16], [41.45, "sawtooth", 0.16], [61.7, "triangle", 0.12], [82.6, "sawtooth", 0.05]]) { const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.value = hz; a.gain.value = g; o.connect(a).connect(f); o.start(); }
    this.nextBeat = 0;
  }
  mute(on) { this.on = on; if (this.ac) this.out.gain.setTargetAtTime(on ? 0.8 : 0, this.ac.currentTime, 0.03); }
  hush(q) { if (this.ac) this.out.gain.setTargetAtTime(this.on ? (q ? 0.16 : 0.8) : 0, this.ac.currentTime, 0.15); }
  loop(hz, type, gain, to) { const ac = this.ac, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = hz; g.gain.value = gain; s.connect(f).connect(g).connect(to); s.start(); return g; }
  // Where a sound sits: quieter and to one side with distance.
  place(x, y, gain, wet = 0.25) {
    const ac = this.ac, dx = (x ?? this.x) - this.x, dy = (y ?? this.y) - this.y, k = 1 / (1 + (Math.hypot(dx, dy) / 9) ** 1.6), g = ac.createGain(), p = ac.createStereoPanner ? ac.createStereoPanner() : ac.createGain(); if (p.pan) p.pan.value = Math.max(-0.8, Math.min(0.8, dx / 18));
    g.gain.value = gain * k; g.connect(p); p.connect(this.out); if (wet) { const w = ac.createGain(); w.gain.value = wet; p.connect(w).connect(this.echo); } return g;
  }
  burst(to, { t = 0, len = 0.15, hz = 1200, end = hz, type = "lowpass", q = 0.7, a = 1, attack = 0.001 }) { const ac = this.ac, n = ac.currentTime + t, s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain(); s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(hz, n); f.frequency.exponentialRampToValueAtTime(Math.max(20, end), n + len); g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(a, n + attack); g.gain.exponentialRampToValueAtTime(0.0005, n + len); s.connect(f).connect(g).connect(to); s.start(n, Math.random() * 1.2, len + 0.05); }
  tone(to, { t = 0, len = 0.2, hz = 200, end = hz, type = "sine", a = 0.5, attack = 0.002 }) { const ac = this.ac, n = ac.currentTime + t, o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(hz, n); o.frequency.exponentialRampToValueAtTime(Math.max(10, end), n + len); g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(a, n + attack); g.gain.exponentialRampToValueAtTime(0.0005, n + len); o.connect(g).connect(to); o.start(n); o.stop(n + len + 0.03); }
  // A throat: buzzing cords through two formants, with the pitch wandering.
  throat(to, { hz = 85, len = 0.9, f1 = 480, f2 = 1050, a = 0.6, rough = 0.5, rise = 1, t = 0 }) {
    const ac = this.ac, n = ac.currentTime + t, o = ac.createOscillator(), m = ac.createOscillator(), mg = ac.createGain(), g = ac.createGain(); o.type = "sawtooth"; o.frequency.setValueAtTime(hz, n); o.frequency.linearRampToValueAtTime(hz * rise, n + len * 0.4); o.frequency.linearRampToValueAtTime(hz * 0.7, n + len);
    m.type = "square"; m.frequency.value = 23 + Math.random() * 14; mg.gain.value = hz * rough * 0.4; m.connect(mg).connect(o.frequency); g.gain.setValueAtTime(0.0001, n); g.gain.linearRampToValueAtTime(a, n + len * 0.22); g.gain.exponentialRampToValueAtTime(0.0006, n + len);
    for (const [f, q, k] of [[f1, 5, 1], [f2, 7, 0.55], [2500, 4, 0.12]]) { const b = ac.createBiquadFilter(), bg = ac.createGain(); b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(f, n); b.frequency.linearRampToValueAtTime(f * (0.7 + Math.random() * 0.4), n + len); bg.gain.value = k * 1.8; o.connect(b).connect(bg).connect(g); } g.connect(to); this.burst(to, { t, len, hz: 900, end: 500, type: "bandpass", a: a * 0.22, attack: len * 0.2 }); o.start(n); m.start(n); o.stop(n + len + 0.05); m.stop(n + len + 0.05);
  }
  gate(key, gap) { const n = this.ac.currentTime; if (n - (this.last[key] ?? -9) < gap) return false; this.last[key] = n; return true; }
  event(e) {
    if (!this.ac || !this.on) return; const r = Math.random;
    switch (e.type) {
      case "shot": {
        const g = this.gate("dry" + e.gun, 0.03) && this.place(e.x, e.y, 0.9, 0.5); if (!g) return;
        const [hz, len, thump, a] = { rifle: [5200, 0.13, 150, 0.75], smg: [6500, 0.075, 190, 0.5], shotgun: [3200, 0.26, 95, 1], launcher: [900, 0.2, 120, 0.8] }[e.gun] || [4000, 0.1, 150, 0.6], k = e.heavy ? 1.5 : 1;
        this.burst(g, { len: len * k, hz: hz * (0.9 + r() * 0.2), end: 260, a: a * k }); this.burst(g, { len: 0.02, hz: 7000, type: "highpass", a: a * 0.5 }); this.tone(g, { len: 0.11 * k, hz: thump * (0.95 + r() * 0.1), end: 42, a: 0.8 * k }); if (e.heavy) this.tone(g, { len: 0.35, hz: 900, end: 90, type: "sawtooth", a: 0.18 }); break; }
      case "flame": if (this.gate("flame", 0.09)) this.burst(this.place(e.x, e.y, 0.5, 0.1), { len: 0.22, hz: 700 + r() * 300, end: 300, type: "bandpass", q: 0.4, a: 0.8, attack: 0.05 }); break;
      case "arc": { const g = this.place(...e.pts[0], 0.6, 0.4); for (let i = 0; i < 6; i++) this.burst(g, { t: i * 0.018, len: 0.03, hz: 2500 + r() * 4000, type: "bandpass", q: 6, a: 1.2 }); this.tone(g, { len: 0.2, hz: 1400, end: 110, type: "square", a: 0.16 }); break; }
      case "hit": if (this.gate("hit", 0.035)) { const g = this.place(e.x, e.y, 0.5, 0.05); if (e.armour) this.tone(g, { len: 0.12, hz: 1900 + r() * 900, end: 1300, type: "triangle", a: 0.4 }); else this.burst(g, { len: 0.07, hz: 900 + r() * 500, end: 200, a: 0.8 }); } break;
      case "die": if (this.gate("die", 0.05)) { const g = this.place(e.x, e.y, 0.55, 0.15); this.burst(g, { len: e.gib ? 0.28 : 0.13, hz: e.gib ? 1300 : 600, end: 120, a: 0.9 }); if (e.gib) for (let i = 0; i < 4; i++) this.burst(g, { t: 0.05 + r() * 0.3, len: 0.05, hz: 500 + r() * 700, a: 0.4 }); else if (r() < 0.5) this.throat(g, { hz: 90 + r() * 60, len: 0.4, rise: 1.3, a: 0.4 }); } break;
      case "boom": { const g = this.place(e.x, e.y, e.kind === "bile" ? 0.7 : 1.5, 0.8); this.burst(g, { len: 0.9, hz: e.kind === "bile" ? 1100 : 2600, end: 60, a: 1.2 }); this.tone(g, { len: 0.8, hz: 92, end: 24, a: 1.3 }); this.burst(g, { t: 0.05, len: 1.7, hz: 420, end: 60, a: 0.5 }); if (e.kind === "car") for (let i = 0; i < 6; i++) this.tone(g, { t: 0.15 + r() * 0.8, len: 0.16, hz: 700 + r() * 2600, end: 500, type: "triangle", a: 0.1 }); break; }
      case "groan": if (this.gate("groan", 0.35)) this.groan(e); break;
      case "swipe": if (this.gate("swipe", 0.16)) this.throat(this.place(e.x, e.y, 0.5), e.kind === "brute" ? { hz: 46, len: 0.8, a: 0.9, rise: 1.4 } : { hz: 110 + r() * 80, len: 0.36, rise: 1.5, f1: 650, a: 0.55 }); break;
      case "roar": this.throat(this.place(e.x, e.y, 1.3, 0.6), { hz: 52, len: 1.5, rise: 1.6, f1: 380, f2: 800, a: 1, rough: 1 }); break;
      case "breath": this.burst(this.place(e.x, e.y, 0.9), { len: 1.1, hz: 700, end: 2600, type: "bandpass", q: 2, a: 0.5, attack: 0.9 }); break;
      case "scream": { const g = this.place(e.x, e.y, 1.1, 0.9); for (const h of [620, 655, 940]) this.throat(g, { hz: h, len: 1.5, rise: 1.7, f1: 1500, f2: 2900, a: 0.5, rough: 0.35 }); break; }
      case "crouch": this.throat(this.place(e.x, e.y, 0.7), { hz: 210, len: 0.35, rise: 1.9, f1: 900, f2: 1900, a: 0.6 }); break;
      case "slam": { const g = this.place(e.x, e.y, 1); this.tone(g, { len: 0.4, hz: 80, end: 28, a: 1.2 }); this.burst(g, { len: 0.25, hz: 800, end: 90, a: 0.8 }); break; }
      case "ouch": if (e.dmg > 1 && this.gate("ouch", 0.12)) { const g = this.place(e.x, e.y, 0.8, 0.1); this.burst(g, { len: 0.12, hz: 500, end: 90, a: 1 }); this.tone(g, { len: 0.18, hz: 130, end: 60, type: "triangle", a: 0.6 }); } break;
      case "swing": this.burst(this.place(e.x, e.y, 0.5, 0.05), { len: 0.18, hz: 600, end: 2400, type: "bandpass", q: 1.2, a: 0.7, attack: 0.06 }); break;
      case "dash": this.burst(this.place(e.x, e.y, 0.5, 0.05), { len: 0.24, hz: 1500, end: 300, type: "bandpass", a: 0.7, attack: 0.03 }); break;
      case "step": this.burst(this.place(e.x, e.y, 0.16, 0.05), { len: 0.06, hz: 420 + r() * 260, end: 150, a: 0.8 }); break;
      case "reload": { const g = this.place(undefined, undefined, 0.35, 0.05); for (const [t, f] of [[0, 1500], [e.t * 0.45, 900], [e.t * 0.55, 1900], [e.t * 0.9, 1200]]) this.burst(g, { t, len: 0.045, hz: f, type: "bandpass", q: 3, a: 1.4 }); break; }
      case "empty": this.burst(this.place(undefined, undefined, 0.4, 0), { len: 0.03, hz: 2600, type: "bandpass", q: 4, a: 1 }); break;
      case "charged": this.tone(this.place(undefined, undefined, 0.2, 0), { len: 0.16, hz: 880, end: 1320, type: "triangle", a: 0.5 }); break;
      case "swap": this.burst(this.place(undefined, undefined, 0.3, 0), { len: 0.05, hz: 1400, type: "bandpass", q: 3, a: 1 }); break;
      case "take": { if (!this.gate("take" + e.kind, 0.05)) return; const g = this.place(e.x, e.y, 0.22, 0.05); for (const [i, f] of (e.kind === "cash" ? [1250] : e.kind === "orb" ? [784, 1175] : [440, 660, 880]).entries()) this.tone(g, { t: i * 0.055, len: 0.12, hz: f, type: "triangle", a: 0.5 }); break; }
      case "open": this.burst(this.place(e.x, e.y, 0.6), { len: 0.2, hz: 900, end: 300, type: "bandpass", q: 2, a: 1 }); break;
      case "clink": if (this.gate("clink", 0.06)) this.tone(this.place(e.x, e.y, 0.3), { len: 0.08, hz: 2300, end: 1900, type: "triangle", a: 0.5 }); break;
      case "smash": { const g = this.place(e.x, e.y, 0.8); this.burst(g, { len: 0.3, hz: 5000, type: "highpass", a: 0.6 }); this.burst(g, { len: 0.8, hz: 900, end: 250, a: 0.8, attack: 0.05 }); break; }
      case "alarm": { const g = this.place(e.x, e.y, 0.5, 0.5); for (let i = 0; i < 18; i++) { this.tone(g, { t: i * 0.5, len: 0.24, hz: 760, end: 1050, type: "square", a: 0.16 }); this.tone(g, { t: i * 0.5 + 0.25, len: 0.24, hz: 1050, end: 760, type: "square", a: 0.16 }); } break; }
      case "winch": { const g = this.place(undefined, undefined, 0.45, 0.6); for (let i = 0; i < 5; i++) this.tone(g, { t: i * 0.7, len: 0.6, hz: 330, end: 350, type: "sawtooth", a: 0.24, attack: 0.05 }); break; }
      case "gate": this.burst(this.place(e.x, e.y, 0.9), { len: 1.3, hz: 500, end: 260, type: "bandpass", q: 1, a: 0.9, attack: 0.1 }); break;
      case "pack": if (e.big) this.throat(this.place(this.x + 14, this.y, 1.6, 1), { hz: 60, len: 1.8, rise: 1.4, a: 0.7 }); break;
      case "down": case "lost": this.tone(this.place(undefined, undefined, 0.7, 0.6), { len: 1.6, hz: 110, end: 38, type: "sawtooth", a: 0.4 }); break;
      case "up": case "safe": for (const [i, f] of [220, 277, 330].entries()) this.tone(this.place(undefined, undefined, 0.3, 0.5), { t: i * 0.08, len: 0.8, hz: f, type: "triangle", a: 0.4 }); break;
      case "won": for (const [i, f] of [147, 220, 294, 370, 440].entries()) this.tone(this.place(undefined, undefined, 0.35, 0.7), { t: i * 0.16, len: 2.2, hz: f, type: "triangle", a: 0.4 }); break;
      case "buy": for (const [i, f] of [660, 990].entries()) this.tone(this.place(undefined, undefined, 0.25, 0), { t: i * 0.06, len: 0.14, hz: f, type: "triangle", a: 0.5 }); break;
      case "chopper": { const s = this.place(undefined, undefined, 0.9, 0.2); for (let i = 0; i < 260; i++) this.burst(s, { t: 1 + i * 0.085, len: 0.07, hz: 240, end: 80, a: Math.min(1, i / 60) }); break; }
    }
  }
  groan(z) { const r = Math.random, big = z.kind === "brute"; this.throat(this.place(z.x, z.y, big ? 1 : 0.42, 0.4), { hz: big ? 44 : z.kind === "screamer" ? 260 : 68 + r() * 55, len: 0.7 + r() * 1.1, rise: 0.9 + r() * 0.5, f1: 350 + r() * 300, f2: 850 + r() * 500, a: 0.7 }); }
  // Beds and score, once a frame.
  update(g, playing) {
    if (!this.ac) return; const n = this.ac.currentTime, set = (p, v, k = 0.4) => p.setTargetAtTime(v, n, k); this.x = g.cam.x; this.y = g.cam.y;
    set(this.bed.gain, 0.05); set(this.rain.gain, { rain: 1, drizzle: 0.45, fog: 0.06, embers: 0.1 }[g.L.weather]); set(this.low.gain, { rain: 0.6, drizzle: 0.6, fog: 0.9, embers: 1.6 }[g.L.weather]);
    const close = g.dead.filter((z) => z.awake && Math.hypot(z.x - this.x, z.y - this.y) < 16), heat = Math.min(1, close.length / 26 + (g.siege ? 0.35 : 0) + (close.some((z) => z.kind === "brute") ? 0.4 : 0)); this.heat = (this.heat || 0) + (heat - (this.heat || 0)) * 0.02;
    set(this.score.gain, playing ? 0.10 + this.heat * 0.22 : 0.12, 1); set(this.scoreF.frequency, 170 + this.heat * 900, 1);
    if (!playing || !this.on) return;
    if (this.heat > 0.12 && n >= this.nextBeat) { const g1 = this.place(undefined, undefined, 0.25 + this.heat * 0.5, 0.15); this.tone(g1, { len: 0.22, hz: 74, end: 36, a: 0.9 }); if (this.heat > 0.45) this.burst(g1, { t: 0.24, len: 0.05, hz: 6000, type: "highpass", a: 0.14 }); this.nextBeat = n + (this.heat > 0.6 ? 0.36 : 0.62); }
    const p = g.players.find((q) => !q.down && q.hp < 32); if (p && this.gate("heart", 0.85)) { const h = this.place(undefined, undefined, 0.8, 0); this.tone(h, { len: 0.13, hz: 62, end: 40, a: 1 }); this.tone(h, { t: 0.2, len: 0.13, hz: 54, end: 36, a: 0.8 }); }
    if (close.length && Math.random() < 0.012 + close.length * 0.0012 && this.gate("groan", 0.3)) this.groan(close[Math.floor(Math.random() * close.length)]);
  }
}
