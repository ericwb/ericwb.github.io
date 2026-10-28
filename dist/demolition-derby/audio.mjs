export class DerbyAudio {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.squeal = null;
  }
  async unlock() {
    try {
      this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      await this.ctx.resume();
    } catch {}
  }
  tone(f, d = 0.2, v = 0.03, to = f, type = "triangle") {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(
      Math.max(20, to),
      c.currentTime + d,
    );
    a.gain.setValueAtTime(v, c.currentTime);
    a.gain.exponentialRampToValueAtTime(0.001, c.currentTime + d);
    o.connect(a);
    a.connect(c.destination);
    o.start();
    o.stop(c.currentTime + d);
  }
  crash(power = 1) {
    const c = this.ctx;
    if (!c || this.muted || c.state !== "running") return;
    const length = 0.16 + power * 0.15,
      b = c.createBuffer(1, Math.ceil(c.sampleRate * length), c.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 2;
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      a = c.createGain();
    s.buffer = b;
    f.type = "bandpass";
    f.frequency.value = 450 + power * 500;
    f.Q.value = 0.6;
    a.gain.value = Math.min(0.2, 0.04 + power * 0.09);
    s.connect(f);
    f.connect(a);
    a.connect(c.destination);
    s.start();
    this.tone(100, 0.15, 0.025 * power, 35);
  }
  event(e) {
    if (e.type === "impact") this.crash(e.power);
    if (e.type === "wreck") this.crash(1.4);
    if (e.type === "beep") this.tone(430, 0.16, 0.035);
    if (e.type === "go") this.tone(860, 0.4, 0.04);
    if (e.type === "win" || e.type === "champion")
      for (let i = 0; i < 4; i++)
        setTimeout(() => this.tone(440 * 2 ** (i / 4), 0.25, 0.04), i * 140);
  }
  update(g, active) {
    const c = this.ctx;
    if (!c) return;
    const p = g.cars[g.playerId ?? 0];
    if (!this.engine && c.state === "running") {
      const o = c.createOscillator(),
        f = c.createBiquadFilter(),
        a = c.createGain();
      o.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 200;
      a.gain.value = 0;
      o.connect(f);
      f.connect(a);
      a.connect(c.destination);
      o.start();
      this.engine = { o, a };
      const s = c.createOscillator(),
        v = c.createGain();
      s.type = "triangle";
      v.gain.value = 0;
      s.connect(v);
      v.connect(c.destination);
      s.start();
      this.squeal = { o: s, a: v };
    }
    if (this.engine) {
      const speed = Math.hypot(p.vx, p.vy);
      this.engine.o.frequency.setTargetAtTime(
        32 + speed * 0.19 + (p.boosting ? 20 : 0),
        c.currentTime,
        0.07,
      );
      this.engine.a.gain.setTargetAtTime(
        active && !this.muted && p.alive ? 0.02 : 0,
        c.currentTime,
        0.08,
      );
      this.squeal.o.frequency.setTargetAtTime(
        520 + Math.sin(g.time * 25) * 80,
        c.currentTime,
        0.05,
      );
      this.squeal.a.gain.setTargetAtTime(
        active && !this.muted && p.alive && p.brake && speed > 80 ? 0.012 : 0,
        c.currentTime,
        0.06,
      );
    }
  }
}
