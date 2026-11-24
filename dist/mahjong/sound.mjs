// Synthesized tile sounds; nothing to download.
let ctx = null, master = null;
export const sound = { on: true };

function audio() {
  if (!sound.on) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.55;
    master.connect(ctx.destination);
  }
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

let noiseBuffer = null;
function noise(a) {
  if (!noiseBuffer) {
    noiseBuffer = a.createBuffer(1, a.sampleRate * 0.25, a.sampleRate);
    const d = noiseBuffer.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const src = a.createBufferSource();
  src.buffer = noiseBuffer;
  return src;
}

// A hard tile knocking another: filtered noise plus a short resonant ping.
function clack(at = 0, pitch = 1, level = 1) {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at;
  const n = noise(a), bp = a.createBiquadFilter(), g = a.createGain();
  bp.type = "bandpass";
  bp.frequency.value = 2400 * pitch;
  bp.Q.value = 2.2;
  g.gain.setValueAtTime(0.9 * level, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  n.connect(bp).connect(g).connect(master);
  n.start(t, Math.random() * 0.1, 0.06);
  const o = a.createOscillator(), og = a.createGain();
  o.type = "triangle";
  o.frequency.setValueAtTime(1650 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(1150 * pitch, t + 0.04);
  og.gain.setValueAtTime(0.18 * level, t);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.07);
  o.connect(og).connect(master);
  o.start(t);
  o.stop(t + 0.08);
}

function tone(freq, at, dur, level = 0.15, type = "sine") {
  const a = audio();
  if (!a) return;
  const t = a.currentTime + at, o = a.createOscillator(), g = a.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(level, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  select: () => clack(0, 1 + Math.random() * 0.08),
  deselect: () => clack(0, 0.85, 0.6),
  match() {
    clack(0, 1.05);
    clack(0.32, 1.25, 1.1);
    tone(1046.5, 0.36, 0.7, 0.09);
    tone(1568, 0.38, 0.8, 0.06);
  },
  deny() {
    const a = audio();
    if (!a) return;
    const t = a.currentTime, o = a.createOscillator(), g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(85, t + 0.14);
    g.gain.setValueAtTime(0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(master);
    o.start(t);
    o.stop(t + 0.2);
    clack(0, 0.55, 0.5);
  },
  hint() {
    tone(1318.5, 0, 0.5, 0.08);
    tone(1975.5, 0.09, 0.6, 0.05);
  },
  shuffle() {
    for (let k = 0; k < 16; k++) clack(k * 0.035 + Math.random() * 0.02, 0.8 + Math.random() * 0.5, 0.45);
  },
  deal() {
    for (let k = 0; k < 22; k++) clack(k * 0.055 + Math.random() * 0.03, 0.85 + Math.random() * 0.4, 0.35);
  },
  undo: () => clack(0, 0.9, 0.7),
  win() {
    [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1318.5].forEach((f, k) => tone(f, k * 0.09, 0.9, 0.09, "triangle"));
    tone(261.63, 0.6, 1.4, 0.07, "sine");
  },
};
