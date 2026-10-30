export class PatrolAudio {
  constructor() {
    this.muted = false;
    this.ctx = null;
  }
  unlock() {
    if (!this.ctx) {
      const A = globalThis.AudioContext || globalThis.webkitAudioContext;
      if (!A) return;
      this.ctx = new A();
    }
    this.ctx.resume?.();
  }
  tone(from, to, duration, volume = 0.08, type = "sine", delay = 0) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const at = c.currentTime + delay,
      o = c.createOscillator(),
      v = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, at);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, to), at + duration);
    v.gain.setValueAtTime(0, at);
    v.gain.linearRampToValueAtTime(volume, at + 0.008);
    v.gain.exponentialRampToValueAtTime(0.001, at + duration);
    o.connect(v);
    v.connect(c.destination);
    o.start(at);
    o.stop(at + duration + 0.02);
    o.onended = () => {
      o.disconnect();
      v.disconnect();
    };
  }
  noise(duration, volume = 0.12, cutoff = 900) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const b = c.createBuffer(
        1,
        Math.ceil(c.sampleRate * duration),
        c.sampleRate,
      ),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++)
      d[i] = (Math.random() * 2 - 1) * (1 - i / d.length) ** 2;
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer = b;
    f.type = "lowpass";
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
    if (e === "shot") this.tone(1050, 340, 0.09, 0.035, "square");
    if (e === "jump") this.tone(130, 390, 0.22, 0.08, "triangle");
    if (e === "land") this.noise(0.16, 0.08, 480);
    if (e === "rock" || e === "impact") {
      this.noise(0.22, 0.13, 1500);
      this.tone(95, 30, 0.19, 0.08);
    }
    if (e === "ufo") {
      this.noise(0.45, 0.18, 1700);
      this.tone(230, 45, 0.3, 0.11, "sawtooth");
    }
    if (e === "crash") {
      this.noise(1.1, 0.28, 1400);
      this.tone(100, 25, 0.6, 0.17);
    }
    if (e === "bomb") this.tone(650, 320, 0.22, 0.02, "triangle");
    if (e === "warning") {
      this.tone(440, 440, 0.12, 0.05);
      this.tone(660, 660, 0.12, 0.05, "sine", 0.18);
    }
    if (e === "checkpoint" || e === "extra" || e === "complete") {
      [330, 440, 550, 660].forEach((v, i) =>
        this.tone(v, v, 0.24, 0.065, "triangle", i * 0.1),
      );
    }
  }
}
