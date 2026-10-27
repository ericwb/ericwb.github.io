export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.lastAim = 0;
  }
  async unlock() {
    try {
      this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      await this.ctx.resume();
    } catch {}
  }
  tone(freq, duration = 0.12, gain = 0.03, end = freq, type = "triangle") {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const o = c.createOscillator(),
      v = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(
      Math.max(20, end),
      c.currentTime + duration,
    );
    v.gain.setValueAtTime(gain, c.currentTime);
    v.gain.exponentialRampToValueAtTime(0.001, c.currentTime + duration);
    o.connect(v);
    v.connect(c.destination);
    o.start();
    o.stop(c.currentTime + duration);
  }
  boom() {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const b = c.createBuffer(1, c.sampleRate * 0.45, c.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const s = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    s.buffer = b;
    filter.type = "lowpass";
    filter.frequency.value = 950;
    gain.gain.value = 0.18;
    s.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    s.start();
  }
  event(e) {
    if (["boom", "crash"].includes(e.type)) this.boom();
    if (e.type === "shot") this.tone(950, 0.08, 0.018, 240, "sawtooth");
    if (e.type === "hit") this.tone(180, 0.16, 0.05, 80, "square");
    if (e.type === "fuel") this.tone(320, 0.35, 0.035, 1000);
    if (e.type === "warning" || e.type === "low")
      this.tone(170, 0.18, 0.025, 270, "square");
    if (e.type === "extra" || e.type === "victory" || e.type === "stage")
      for (let i = 0; i < 4; i++)
        setTimeout(() => this.tone(330 * 2 ** (i / 3), 0.2, 0.025), i * 100);
  }
  update(g, active) {
    const c = this.ctx;
    if (!c) return;
    if (active && !this.muted && c.state === "suspended")
      c.resume().catch(() => {});
    if (!this.engine && c.state === "running") {
      const o = c.createOscillator(),
        v = c.createGain(),
        f = c.createBiquadFilter();
      o.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 125;
      v.gain.value = 0;
      o.connect(f);
      f.connect(v);
      v.connect(c.destination);
      o.start();
      this.engine = { o, v };
    }
    if (this.engine) {
      this.engine.v.gain.setTargetAtTime(
        active && !this.muted ? 0.012 : 0,
        c.currentTime,
        0.08,
      );
      this.engine.o.frequency.setTargetAtTime(
        35 + g.player.h * 0.12,
        c.currentTime,
        0.1,
      );
    }
    if (active && g.aim && c.currentTime - this.lastAim > 0.4) {
      this.lastAim = c.currentTime;
      this.tone(1200, 0.06, 0.012);
    }
  }
}
