export class AtlantisAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.drone = null;
    this.bandit = null;
  }
  unlock() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!this.enabled || !AC) return;
    this.ctx ??= new AC();
    this.ctx.resume();
  }
  tone(freq, end, duration, type = "triangle", volume = 0.08, delay = 0) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(volume, t + 0.008);
    a.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(a);
    a.connect(c.destination);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  noise(duration = 0.4, volume = 0.15) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    const c = this.ctx,
      b = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++)
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2);
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    source.buffer = b;
    filter.type = "lowpass";
    filter.frequency.value = 700;
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    source.start();
  }
  play(e) {
    if (e === "shot") this.tone(740, 100, 0.15, "sawtooth", 0.055);
    if (e === "enemyDown") {
      this.noise(0.18, 0.1);
      this.tone(170, 50, 0.2, "triangle", 0.08);
    }
    if (e === "banditDown") {
      this.noise(0.75, 0.23);
      this.tone(100, 25, 0.7, "triangle", 0.15);
    }
    if (e === "cityHit" || e === "shieldBreak") {
      this.noise(0.65, 0.2);
      this.tone(e === "shieldBreak" ? 380 : 130, 40, 0.6, "sawtooth", 0.07);
    }
    if (e === "charging") this.tone(150, 390, 0.25, "sine", 0.035);
    if (e === "deathray") this.tone(1200, 180, 0.25, "sawtooth", 0.055);
    if (e === "credit") {
      this.tone(620, 620, 0.13, "sine", 0.06);
      this.tone(930, 930, 0.18, "sine", 0.06, 0.14);
    }
    if (e === "wave") {
      for (let i = 0; i < 5; i++)
        this.tone(660, 660, 0.07, "sine", 0.07, i * 0.15);
      for (let i = 0; i < 4; i++)
        this.tone(440, 440, 0.22, "sine", 0.07, 0.87 + i * 0.34);
    }
    if (e === "collapse") {
      this.noise(1.2, 0.28);
      this.tone(85, 24, 1.6, "triangle", 0.16);
    }
    if (e === "escape") {
      for (let i = 0; i < 4; i++)
        this.tone(
          220 * Math.pow(1.25, i),
          330 * Math.pow(1.25, i),
          0.5,
          "sine",
          0.05,
          i * 0.18,
        );
    }
    if (e === "over") this.tone(220, 110, 0.9, "triangle", 0.05);
    if (e === "armor") this.tone(520, 260, 0.08, "square", 0.05);
    if (e === "motherHit") this.tone(240, 120, 0.12, "square", 0.06);
    if (e === "drop") this.tone(300, 120, 0.3, "sine", 0.04);
    if (e === "splash") this.noise(0.25, 0.06);
    if (e === "depthBlast") {
      this.noise(0.6, 0.18);
      this.tone(70, 30, 0.6, "sine", 0.14);
    }
    if (e === "fieldHit") {
      this.tone(880, 330, 0.25, "triangle", 0.05);
      this.noise(0.2, 0.06);
    }
    if (e === "fieldDown") {
      this.tone(440, 60, 0.9, "sawtooth", 0.07);
      this.noise(0.8, 0.12);
    }
    if (e === "fieldUp") [330, 494, 660].forEach((f, i) => this.tone(f, f, 0.18, "sine", 0.05, i * 0.1));
    if (e === "dive") this.tone(1400, 300, 0.7, "sine", 0.035);
    if (e === "chainLost") this.tone(300, 200, 0.12, "triangle", 0.025);
    if (e === "pulse") {
      this.tone(90, 900, 0.5, "sawtooth", 0.08);
      this.noise(0.7, 0.18);
    }
    if (e === "mother") [0, 0.5, 1].forEach((d) => this.tone(160, 120, 0.4, "sawtooth", 0.06, d));
    if (e === "motherDown") {
      this.noise(1.6, 0.3);
      this.tone(120, 20, 1.3, "triangle", 0.18);
      [440, 554, 660, 880].forEach((f, i) => this.tone(f, f, 0.3, "sine", 0.06, 0.6 + i * 0.12));
    }
    if (e === "thunder") {
      this.noise(1.8, 0.22);
      this.tone(60, 28, 1.4, "sine", 0.12, 0.15);
    }
  }
  loop(freq, type, volume) {
    const o = this.ctx.createOscillator(),
      gain = this.ctx.createGain(),
      filter = this.ctx.createBiquadFilter();
    o.type = type;
    o.frequency.value = freq;
    gain.gain.value = 0;
    filter.type = "lowpass";
    filter.frequency.value = volume;
    o.connect(filter);
    filter.connect(gain);
    gain.connect(this.ctx.destination);
    o.start();
    return { o, gain };
  }
  update(g, active) {
    if (!this.enabled || this.ctx?.state !== "running") return;
    this.drone ??= this.loop(52, "sawtooth", 160);
    this.bandit ??= this.loop(125, "triangle", 460);
    const t = this.ctx.currentTime,
      on = active && g.phase === "playing";
    this.drone.gain.gain.setTargetAtTime(
      on && g.enemies.length ? 0.013 : 0,
      t,
      0.15,
    );
    const bandit =
      on && (g.banditWarning > 0 || g.enemies.some((e) => e.kind === "bandit"));
    this.bandit.gain.gain.setTargetAtTime(bandit ? 0.055 : 0, t, 0.08);
    this.bandit.o.frequency.setTargetAtTime(
      125 + Math.sin(g.time * 13) * 8,
      t,
      0.04,
    );
  }
  pause() {
    if (this.drone) this.drone.gain.gain.value = 0;
    if (this.bandit) this.bandit.gain.gain.value = 0;
    this.ctx?.suspend();
  }
}
