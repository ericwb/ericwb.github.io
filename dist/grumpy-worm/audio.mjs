// Every sound is synthesized: squelches, mutters, birdsong, rain and a bassoon in a bad mood.
export function createAudio() {
  let ctx = null, out, fx, music, amb, noiseBuf, on = true, theme = null, beat = 0, nextBeat = 0, timer = 0, ambNodes = [], playing = false;
  const rnd = (a, b) => a + Math.random() * (b - a);
  function start() {
    if (ctx) { if (ctx.state === "suspended" && playing) ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    out = ctx.createGain(); out.gain.value = on ? 0.9 : 0;
    const comp = ctx.createDynamicsCompressor();
    out.connect(comp).connect(ctx.destination);
    fx = ctx.createGain(); fx.gain.value = 0.8; fx.connect(out);
    music = ctx.createGain(); music.gain.value = 0.2; music.connect(out);
    amb = ctx.createGain(); amb.gain.value = 0.5; amb.connect(out);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    timer = setInterval(tick, 60);
    if (theme) ambience(theme);
  }
  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function hiss(t, dur, freq, q, peak, type = "bandpass", to = freq, dest = fx) {
    const s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf; s.loop = true; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(freq, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, to), t + dur);
    env(g, t, 0.006, peak, dur);
    s.connect(f).connect(g).connect(dest); s.start(t, Math.random()); s.stop(t + dur + 0.05);
  }
  function tone(t, dur, f0, f1, peak, type = "sine", dest = fx, a = 0.005) {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, a, peak, dur); o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05);
  }
  // A small gruff voice: a buzzing throat through two moving mouth shapes.
  function voice(t, dur, pitch, vowels, peak) {
    const o = ctx.createOscillator(), rough = ctx.createOscillator(), rg = ctx.createGain(), g = ctx.createGain();
    o.type = "sawtooth"; rough.type = "square"; rough.frequency.value = 27; rg.gain.value = pitch[0] * 0.09; rough.connect(rg).connect(o.frequency);
    pitch.forEach((p, i) => (i ? o.frequency.linearRampToValueAtTime(p, t + (dur * i) / (pitch.length - 1)) : o.frequency.setValueAtTime(p, t)));
    for (const k of [0, 1]) {
      const f = ctx.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 6;
      vowels.forEach((v, i) => (i ? f.frequency.linearRampToValueAtTime(v[k], t + (dur * i) / (vowels.length - 1)) : f.frequency.setValueAtTime(v[k], t)));
      o.connect(f).connect(g);
    }
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.03); g.gain.setValueAtTime(peak, t + dur * 0.65); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(fx); for (const x of [o, rough]) { x.start(t); x.stop(t + dur + 0.05); }
  }
  const S = {
    jump: (t) => { hiss(t, 0.09, 500, 2, 0.35, "bandpass", 1500); voice(t, 0.13, [135, 190], [[420, 900], [500, 1100]], 0.5); },
    land: (t) => { hiss(t, 0.1, 380, 1.5, 0.5, "lowpass", 90); tone(t, 0.09, 120, 55, 0.35); },
    bounce: (t) => { tone(t, 0.32, 130, 420, 0.4, "triangle"); tone(t + 0.02, 0.25, 260, 800, 0.12); hiss(t, 0.08, 900, 3, 0.25); },
    berry: (t) => { hiss(t, 0.04, 2200, 4, 0.4); tone(t, 0.07, 620, 940, 0.2); tone(t + 0.05, 0.1, 930, 1240, 0.13); },
    acorn: (t) => { tone(t, 0.05, 900, 500, 0.3, "square"); [523, 659, 784].forEach((f, i) => tone(t + 0.06 + i * 0.09, 0.3, f, f, 0.16, "triangle")); },
    ant: (t) => { hiss(t, 0.05, 3000, 2, 0.5); tone(t, 0.12, 700, 170, 0.22, "triangle"); },
    beetle: (t) => { hiss(t, 0.06, 1800, 3, 0.4); tone(t, 0.25, 240, 90, 0.35, "triangle"); },
    clank: (t) => { tone(t, 0.12, 1250, 1180, 0.16, "square"); tone(t, 0.2, 480, 460, 0.25, "triangle"); },
    hurt: (t) => { hiss(t, 0.14, 900, 1.5, 0.6, "bandpass", 250); voice(t, 0.34, [260, 300, 150], [[700, 1200], [600, 1000], [400, 800]], 0.8); },
    splash: (t) => { hiss(t, 0.5, 1400, 0.8, 0.8, "bandpass", 300); for (let i = 0; i < 6; i++) tone(t + 0.1 + i * 0.05, 0.07, rnd(300, 600), rnd(700, 1200), 0.1); },
    splat: (t) => { hiss(t, 0.12, 1700, 1, 0.45, "bandpass", 500); tone(t, 0.06, 500, 1000, 0.15); },
    drip: (t) => tone(t, 0.05, rnd(700, 1100), rnd(1300, 1900), 0.035),
    dig: (t) => { for (let i = 0; i < 5; i++) hiss(t + i * 0.035, 0.06, rnd(300, 900), 2, 0.4); },
    surface: (t) => { hiss(t, 0.13, 300, 1.5, 0.6, "bandpass", 1300); tone(t, 0.09, 90, 190, 0.35); },
    stuffy: (t) => voice(t, 0.3, [170, 120], [[500, 1500], [350, 800]], 0.5),
    shadow: (t) => { for (let i = 0; i < 7; i++) hiss(t + i * 0.12, 0.09, 420, 1, 0.22 + i * 0.03, "bandpass", 200); tone(t, 0.09, 2600, 3300, 0.1); tone(t + 0.12, 0.09, 2900, 3500, 0.1); },
    peck: (t) => { hiss(t, 0.05, 1800, 1, 0.9); tone(t, 0.18, 170, 45, 0.9); hiss(t + 0.03, 0.2, 500, 1, 0.5, "lowpass", 100); },
    scared: (t) => { for (let i = 0; i < 6; i++) tone(t + i * 0.07, 0.06, 3200 + (i % 2) * 500, 2500, 0.16, "triangle"); },
    furious: (t) => voice(t, 0.55, [95, 120, 150], [[350, 800], [450, 900], [650, 1100]], 0.6),
    tantrum: (t) => { voice(t, 0.95, [130, 320, 280, 110], [[400, 800], [850, 1300], [800, 1250], [450, 800]], 1.5); hiss(t, 0.9, 200, 0.7, 1, "lowpass", 60); tone(t, 0.7, 75, 30, 0.9); },
    checkpoint: (t) => { hiss(t, 0.16, 260, 4, 0.5, "bandpass", 520); [294, 370, 440].forEach((f, i) => tone(t + 0.15 + i * 0.08, 0.25, f, f, 0.12, "triangle")); },
    faint: (t) => { voice(t, 0.9, [190, 150, 80], [[600, 1000], [450, 850], [300, 700]], 0.7); [294, 277, 262, 220].forEach((f, i) => reed(t + 0.3 + i * 0.22, 0.26, f / 2, 0.7)); },
    home: (t) => { voice(t, 0.5, [120, 145, 95], [[320, 800], [380, 900], [300, 750]], 0.5); [147, 185, 220, 294].forEach((f, i) => reed(t + 0.35 + i * 0.16, i === 3 ? 0.7 : 0.18, f, 0.8)); },
    mutter: (t) => { let k = t; const n = 2 + Math.floor(rnd(0, 3)); for (let i = 0; i < n; i++) { const d = rnd(0.09, 0.18), p = rnd(85, 125); voice(k, d, [p, p * rnd(0.8, 1.15)], [[rnd(300, 600), rnd(750, 1300)], [rnd(300, 500), rnd(750, 1100)]], 0.32); k += d + 0.03; } },
    click: (t) => tone(t, 0.04, 500, 380, 0.12, "triangle"),
  };
  function reed(t, dur, f, peak, dest = music) {
    const o = ctx.createOscillator(), o2 = ctx.createOscillator(), lp = ctx.createBiquadFilter(), g = ctx.createGain(), pk = ctx.createBiquadFilter();
    o.type = "sawtooth"; o2.type = "square"; o.frequency.value = f; o2.frequency.value = f * 1.003;
    lp.type = "lowpass"; lp.frequency.setValueAtTime(f * 9, t); lp.frequency.exponentialRampToValueAtTime(f * 3.2, t + dur); pk.type = "peaking"; pk.frequency.value = 480; pk.gain.value = 9; pk.Q.value = 2;
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.018); g.gain.setValueAtTime(peak * 0.8, t + dur * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(lp); o2.connect(lp); lp.connect(pk).connect(g).connect(dest);
    for (const x of [o, o2]) { x.start(t); x.stop(t + dur + 0.03); }
  }
  function pluck(t, f, peak) { tone(t, 0.22, f, f * 0.995, peak, "triangle", music, 0.003); hiss(t, 0.02, 1800, 1, peak * 0.3, "bandpass", 1500, music); }
  // Notes are semitones above low D. A trudge, with complaints.
  const TUNES = {
    pine: { bpm: 104, bass: [0, , 7, , 3, , 7, , 0, , 7, , 5, 3, 2, , 0, , 7, , 3, , 7, , 8, , 7, , 2, , 7, ,], lead: [, , , , , , , , , , 12, 15, 14, , 12, , , , , , , , , , , 20, 19, , 14, 11, 12, ,], leadEvery: 2 },
    autumn: { bpm: 112, bass: [0, , 3, , 7, , 3, , 5, , 8, , 7, , 2, , 0, , 3, , 7, , 10, , 8, 7, 5, 3, 2, , -5, ,], lead: [12, , , 14, 15, , 12, , 17, , , 15, 14, , , , 12, , , 14, 15, , 19, , 20, , 17, , 14, , 11, ,], leadEvery: 2 },
    rain: { bpm: 92, bass: [0, , , 0, 7, , , , -2, , , -2, 5, , , , -4, , , -4, 3, , , , -5, , 2, , 6, , 2, ,], lead: [, , 12, , , 10, , , , , 14, , , 10, , , , , 12, , 15, , , , 14, , , 18, 14, , 11, ,], leadEvery: 1 },
  };
  function tick() {
    if (!ctx || !playing || !on || !theme) return;
    const u = TUNES[theme], len = 60 / u.bpm / 2;
    if (nextBeat < ctx.currentTime - 0.3) nextBeat = ctx.currentTime + 0.1;
    while (nextBeat < ctx.currentTime + 0.18) {
      const i = beat % 32, bar = Math.floor(beat / 32), b = u.bass[i], l = u.lead[i], n = (s) => 73.42 * 2 ** (s / 12);
      const swing = i % 2 ? len * 0.16 : 0;
      if (b !== undefined) reed(nextBeat + swing, len * 0.8, n(b), 0.55);
      if (i % 4 === 2) for (const s of [15, 19]) pluck(nextBeat, n(s + (Math.floor(i / 8) === 2 ? 1 : 0)), 0.16);
      if (l !== undefined && bar % u.leadEvery === u.leadEvery - 1) reed(nextBeat + swing, len * 1.2, n(l + 12), 0.26);
      nextBeat += len; beat++;
    }
    if (theme !== "rain" && Math.random() < 0.016) chirp(ctx.currentTime + 0.05);
  }
  function chirp(t) {
    const base = rnd(2300, 4200), n = 2 + Math.floor(rnd(0, 5)), g = ctx.createGain(), p = ctx.createStereoPanner?.();
    g.gain.value = rnd(0.05, 0.16);
    if (p) { p.pan.value = rnd(-0.8, 0.8); g.connect(p).connect(amb); } else g.connect(amb);
    for (let i = 0; i < n; i++) tone(t + i * rnd(0.09, 0.14), 0.08, base * rnd(0.9, 1.15), base * rnd(0.8, 1.3), 0.5, "sine", g, 0.012);
  }
  function ambience(name) {
    for (const s of ambNodes) s.stop();
    ambNodes = [];
    const layer = (type, f, q, v) => {
      const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
      s.buffer = noiseBuf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = v;
      s.connect(b).connect(g).connect(amb); s.start(0, Math.random()); ambNodes.push(s);
    };
    if (name === "rain") { layer("highpass", 2600, 0.3, 0.075); layer("bandpass", 700, 0.5, 0.12); layer("lowpass", 180, 0.5, 0.2); }
    else { layer("bandpass", 420, 0.4, 0.05); layer("highpass", 5200, 0.4, 0.007); }
  }
  return {
    start,
    play(name) { if (ctx && on && ctx.state === "running" && S[name]) S[name](ctx.currentTime + 0.002); },
    theme(name) { if (theme === name) return; theme = name; beat = 0; if (ctx) ambience(name); },
    running(v) { playing = v; if (!ctx) return; if (v) ctx.resume(); else ctx.suspend(); },
    set(v) { on = v; if (out) out.gain.setTargetAtTime(v ? 0.9 : 0, ctx.currentTime, 0.02); },
    get on() { return on; },
    stop() { clearInterval(timer); },
  };
}
