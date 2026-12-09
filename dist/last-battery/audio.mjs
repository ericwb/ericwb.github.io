// Last Battery: synthesized Web Audio. No recorded samples.
export class BatteryAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.rotor = null;
    this.engine = null;
    this.whistle = null;
    this.alarmAt = 0;
  }
  unlock() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!this.enabled || !AC) return;
    this.ctx ??= new AC();
    this.ctx.resume?.();
  }
  get live() {
    return this.enabled && this.ctx?.state === "running";
  }
  tone(freq, end, duration, type = "triangle", volume = 0.08, delay = 0) {
    if (!this.live) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(volume, t + 0.006);
    a.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(a);
    a.connect(c.destination);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  // Optional shape: the filter can sweep to `to` over most of the sound, with
  // its own resonance `q` and decay `curve`.
  noise(duration = 0.3, volume = 0.12, cutoff = 900, delay = 0, type = "lowpass", { to = cutoff, q = 1, curve = 2.2 } = {}) {
    if (!this.live) return;
    const c = this.ctx,
      b = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, curve);
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain(),
      t = c.currentTime + delay;
    source.buffer = b;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(cutoff, t);
    if (to !== cutoff) filter.frequency.exponentialRampToValueAtTime(to, t + duration * 0.7);
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    source.start(t);
  }
  play(e) {
    if (!this.live) return;
    switch (e) {
      case "shot":
        // A cannon: a dull mid-range report over a dark boom that closes down
        // as it fades, a short low thump, and a soft echo off the hills.
        this.noise(0.05, 0.08, 1000, 0, "bandpass", { to: 650, q: 1.2, curve: 1.5 });
        this.noise(0.38, 0.15, 850, 0, "lowpass", { to: 170, q: 0.7 });
        this.tone(80, 34, 0.18, "sine", 0.07);
        this.noise(0.35, 0.05, 420, 0.11, "lowpass", { to: 160, q: 0.7 });
        break;
      case "flak":
        // The flak round: the same voice, bigger and longer, with a later echo.
        this.noise(0.06, 0.09, 850, 0, "bandpass", { to: 550, q: 1.2, curve: 1.5 });
        this.noise(0.55, 0.17, 700, 0, "lowpass", { to: 120, q: 0.7 });
        this.tone(60, 28, 0.25, "sine", 0.08);
        this.noise(0.5, 0.06, 360, 0.14, "lowpass", { to: 130, q: 0.7 });
        break;
      case "flakBurst":
        this.noise(0.5, 0.2, 500);
        this.tone(90, 30, 0.45, "triangle", 0.1);
        break;
      case "aircraftDown":
        this.noise(0.8, 0.22, 600);
        this.tone(120, 28, 0.8, "triangle", 0.13);
        break;
      case "breakup":
        this.noise(0.35, 0.12, 900);
        this.tone(300, 80, 0.3, "sawtooth", 0.03);
        break;
      case "crash":
        this.noise(0.6, 0.18, 380);
        break;
      case "clang":
        this.tone(1250, 900, 0.12, "square", 0.03);
        break;
      case "trooperDown":
        this.noise(0.08, 0.06, 2500, 0, "bandpass");
        break;
      case "chuteCut":
        this.noise(0.22, 0.08, 3200, 0, "highpass");
        this.tone(900, 300, 0.22, "sine", 0.03);
        break;
      case "chuteOpen":
        this.noise(0.1, 0.035, 1500, 0, "bandpass");
        break;
      case "jump":
        this.tone(520, 380, 0.08, "sine", 0.015);
        break;
      case "land":
        this.noise(0.07, 0.04, 400);
        break;
      case "splat":
        this.noise(0.14, 0.1, 300);
        this.tone(90, 40, 0.15, "sine", 0.08);
        break;
      case "crush":
        this.tone(330, 330, 0.08, "square", 0.03, 0.05);
        this.tone(495, 495, 0.12, "square", 0.03, 0.13);
        break;
      case "bombAway":
        break;
      case "supplyInbound":
        this.tone(660, 660, 0.12, "sine", 0.05);
        this.tone(880, 880, 0.18, "sine", 0.05, 0.14);
        break;
      case "crateDrop":
        this.noise(0.1, 0.04, 1500, 0, "bandpass");
        break;
      case "friendlyFire":
        this.tone(180, 120, 0.5, "square", 0.06);
        this.tone(170, 110, 0.5, "square", 0.06, 0.05);
        break;
      case "bombDown":
        this.noise(0.25, 0.12, 900);
        this.tone(600, 200, 0.2, "triangle", 0.05);
        break;
      case "bombGround":
        this.noise(0.6, 0.2, 450);
        this.tone(70, 30, 0.5, "sine", 0.12);
        break;
      case "gunHit":
        this.noise(0.9, 0.28, 520);
        this.tone(160, 40, 0.7, "sawtooth", 0.08);
        break;
      case "overheat":
        this.noise(0.9, 0.07, 4000, 0, "highpass");
        this.tone(300, 140, 0.4, "square", 0.03);
        break;
      case "cooled":
        this.tone(660, 990, 0.12, "sine", 0.04);
        break;
      case "powerup":
        [523, 659, 784, 1047].forEach((f, i) => this.tone(f, f, 0.12, "triangle", 0.06, i * 0.07));
        break;
      case "alarm":
        this.alarmAt = 0;
        break;
      case "breachStopped":
        this.tone(440, 660, 0.25, "triangle", 0.06);
        break;
      case "waveClear":
        [392, 523, 659, 784].forEach((f, i) => this.tone(f, f, 0.22, "triangle", 0.07, i * 0.12));
        this.tone(1047, 1047, 0.6, "triangle", 0.07, 0.5);
        break;
      case "wave":
        this.tone(220, 220, 0.15, "square", 0.025);
        this.tone(220, 220, 0.15, "square", 0.025, 0.25);
        break;
      case "over":
        this.noise(1.6, 0.32, 380);
        this.tone(110, 25, 1.8, "triangle", 0.16);
        break;
    }
  }
  loop(type, freq, cutoff) {
    const c = this.ctx,
      o = c.createOscillator(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.value = 0;
    o.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    o.start();
    return { o, gain };
  }
  update(g, active) {
    if (!this.live) return;
    this.rotor ??= this.loop("sawtooth", 46, 220);
    this.engine ??= this.loop("sawtooth", 88, 320);
    this.whistle ??= this.loop("sine", 1400, 4000);
    const t = this.ctx.currentTime,
      on = active && g.phase !== "over",
      helis = on ? g.aircraft.filter((a) => a.kind === "heli").length : 0,
      planes = on ? g.aircraft.length - helis : 0,
      bomb = on ? g.bombs[0] : null;
    // Rotor chop: a low buzz pulsed at blade rate.
    const chop = 0.5 + 0.5 * Math.sin(g.time * 2 * Math.PI * 11);
    this.rotor.gain.gain.setTargetAtTime(Math.min(0.05, helis * 0.016) * chop, t, 0.01);
    this.engine.gain.gain.setTargetAtTime(Math.min(0.035, planes * 0.018), t, 0.1);
    this.engine.o.frequency.setTargetAtTime(82 + Math.sin(g.time * 3) * 4, t, 0.05);
    this.whistle.gain.gain.setTargetAtTime(bomb ? 0.018 : 0, t, 0.05);
    if (bomb) this.whistle.o.frequency.setTargetAtTime(Math.max(300, 1500 - bomb.y * 1.6), t, 0.03);
    if (on && g.breach) {
      if (t >= this.alarmAt) {
        this.tone(880, 660, 0.22, "square", 0.04);
        this.alarmAt = t + 0.45;
      }
    }
  }
  pause() {
    for (const l of [this.rotor, this.engine, this.whistle]) if (l) l.gain.gain.value = 0;
    this.ctx?.suspend?.();
  }
}
