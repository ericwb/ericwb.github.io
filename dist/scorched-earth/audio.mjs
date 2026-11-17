export class ArtilleryAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.lastExplosion = -10;
  }
  unlock() {
    if (!this.ctx) {
      const Audio = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (Audio) this.ctx = new Audio();
    }
    this.ctx?.resume?.();
  }
  tone(from, to, duration, volume = 0.1, type = "sine", delay = 0) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const now = c.currentTime + delay,
      o = c.createOscillator(),
      v = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, now);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), now + duration);
    v.gain.setValueAtTime(0.001, now);
    v.gain.linearRampToValueAtTime(volume, now + 0.008);
    v.gain.exponentialRampToValueAtTime(0.001, now + duration);
    o.connect(v);
    v.connect(c.destination);
    o.start(now);
    o.stop(now + duration + 0.03);
    o.onended = () => {
      o.disconnect();
      v.disconnect();
    };
  }
  noise(duration, volume, cutoff, band = false) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const buffer = c.createBuffer(
        1,
        Math.ceil(c.sampleRate * duration),
        c.sampleRate,
      ),
      data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i++) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.03 * white) / 1.03;
      data[i] = (white * 0.55 + brown * 3) * (1 - i / data.length) ** 1.8;
    }
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer = buffer;
    f.type = band ? "bandpass" : "lowpass";
    f.frequency.value = cutoff;
    v.gain.value = volume;
    s.connect(f);
    f.connect(v);
    v.connect(c.destination);
    s.start();
    s.onended = () => {
      s.disconnect();
      f.disconnect();
      v.disconnect();
    };
  }
  event(e) {
    if (this.muted) return;
    const type = e.type;
    if (type === "shot") {
      this.noise(0.19, 0.25, 1800);
      this.tone(105, 37, 0.25, 0.15);
      this.tone(800, 260, 0.7, 0.012, "sine", 0.1);
    } else if (type === "explosion" || type === "death") {
      const now = this.ctx?.currentTime || 0;
      if (now - this.lastExplosion < 0.06) return;
      this.lastExplosion = now;
      const big = Math.min(1, (e.r || 35) / 100);
      this.noise(0.5 + big * 0.8, 0.25, 700 + big * 300);
      this.tone(75, 24, 0.5 + big * 0.5, 0.15);
    } else if (type === "dirt") {
      this.noise(0.4, 0.1, 1600);
    } else if (type === "shield" || type === "shieldHit") {
      this.tone(type === "shield" ? 220 : 590, 180, 0.25, 0.05, "triangle");
    } else if (type === "laser") {
      this.tone(900, 80, 0.45, 0.07, "sawtooth");
      this.noise(0.2, 0.05, 2800, true);
    } else if (type === "buy" || type === "battery") {
      this.tone(580, 850, 0.1, 0.04, "triangle");
    } else if (type === "split") {
      this.noise(0.12, 0.08, 2300);
    } else if (type === "round") {
      for (const [i, n] of [261.6, 329.6, 392, 523.2].entries())
        this.tone(n, n, 0.35, 0.05, "triangle", i * 0.13);
    } else if (type === "talk") {
      // Two quick square-wave syllables, pitched down for a dying tank.
      const base = e.kind === "death" ? 260 : 420;
      this.tone(base, base * 1.25, 0.06, 0.018, "square", 0.05);
      this.tone(base * 1.1, base * 0.85, 0.07, 0.018, "square", 0.13);
    } else if (type === "napalm") {
      this.noise(1.2, 0.15, 1800);
    }
  }
}
