export class FlightAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.engineGain = null;
    this.engine = null;
  }
  unlock() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!this.enabled || !AC) return;
    this.ctx ??= new AC();
    this.ctx.resume();
  }
  tone(f, end, duration, type = "triangle", volume = 0.08, delay = 0) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(volume, t + 0.008);
    a.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(a);
    a.connect(c.destination);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  noise(duration = 0.5, volume = 0.2) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    const c = this.ctx,
      b = c.createBuffer(1, c.sampleRate * duration, c.sampleRate),
      d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++)
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 2);
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    filter.type = "lowpass";
    filter.frequency.value = 900;
    source.buffer = b;
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    source.start();
  }
  play(e) {
    if (e === "alarm")
      for (let i = 0; i < 3; i++)
        this.tone(480, 290, 0.2, "triangle", 0.09, i * 0.26);
    if (e === "shot") {
      this.noise(0.07, 0.13);
      this.tone(120, 40, 0.07, "triangle", 0.1);
    }
    if (e === "enemyShot") this.tone(100, 50, 0.09, "triangle", 0.04);
    if (e === "explosion" || e === "factory") {
      this.noise(0.85, 0.32);
      this.tone(85, 25, 0.6, "sine", 0.16);
    }
    if (e === "crash") this.tone(160, 42, 1.6, "sawtooth", 0.065);
    if (e === "engage") this.tone(360, 180, 0.3, "sine", 0.06);
    if (e === "dock" || e === "resupply")
      for (let i = 0; i < 3; i++)
        this.tone(330 + i * 110, 330 + i * 110, 0.25, "sine", 0.06, i * 0.13);
    if (e === "wave" || e === "victory")
      for (let i = 0; i < 5; i++)
        this.tone(
          [220, 277, 330, 440, 554][i],
          [220, 277, 330, 440, 554][i],
          0.5,
          "triangle",
          0.08,
          i * 0.15,
        );
    if (e === "over") this.tone(180, 35, 1.6, "triangle", 0.09);
  }
  update(g, active) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    const c = this.ctx;
    if (!this.engine) {
      this.engine = c.createOscillator();
      this.engineGain = c.createGain();
      const filter = c.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.value = 180;
      this.engine.type = "sawtooth";
      this.engineGain.gain.value = 0;
      this.engine.connect(filter);
      filter.connect(this.engineGain);
      this.engineGain.connect(c.destination);
      this.engine.start();
    }
    let fly = active && ["combat", "map"].includes(g.phase);
    this.engineGain.gain.setTargetAtTime(
      fly ? (g.phase === "map" ? 0.009 : 0.019) : 0,
      c.currentTime,
      0.12,
    );
    this.engine.frequency.setTargetAtTime(
      48 + Math.abs(g.player.vx) * 0.08 + g.player.vh * 0.05,
      c.currentTime,
      0.1,
    );
  }
  pause() {
    if (this.engineGain) this.engineGain.gain.value = 0;
    this.ctx?.suspend();
  }
}
