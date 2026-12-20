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
  // A low motor drone that rises with speed, silent off the road.
  engine(speed, running) {
    const c = this.ctx;
    if (!c || c.state !== "running") return;
    if (!this.motor) {
      const o = c.createOscillator(),
        f = c.createBiquadFilter(),
        v = c.createGain(),
        wob = c.createOscillator(),
        depth = c.createGain();
      o.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 260;
      v.gain.value = 0;
      wob.frequency.value = 11;
      depth.gain.value = 6;
      wob.connect(depth);
      depth.connect(o.frequency);
      o.connect(f);
      f.connect(v);
      v.connect(c.destination);
      o.start();
      wob.start();
      this.motor = { o, f, v, wob };
    }
    const m = this.motor,
      at = c.currentTime;
    m.o.frequency.setTargetAtTime(38 + speed * 0.11, at, 0.08);
    m.wob.frequency.setTargetAtTime(7 + speed * 0.025, at, 0.1);
    m.f.frequency.setTargetAtTime(180 + speed * 0.7, at, 0.1);
    m.v.gain.setTargetAtTime(running && !this.muted ? 0.022 : 0, at, 0.12);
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
    if (e === "chip") this.tone(420, 180, 0.07, 0.04, "square");
    if (e === "intercept") {
      this.tone(1400, 600, 0.12, 0.04, "triangle");
      this.noise(0.12, 0.08, 2400);
    }
    if (e === "tank") {
      this.noise(0.18, 0.12, 700);
      this.tone(160, 60, 0.18, 0.07, "square");
    }
    if (e === "overheat") {
      this.tone(220, 110, 0.35, 0.05, "sawtooth");
      this.noise(0.5, 0.05, 3000);
    }
    if (e === "cool") this.tone(520, 780, 0.12, 0.035, "triangle");
    if (e === "arm") this.tone(1500, 1500, 0.06, 0.04, "square");
    if (e === "dive") this.tone(1200, 260, 0.9, 0.035, "sine");
    if (e === "fill") {
      this.noise(0.5, 0.15, 500);
      this.tone(80, 35, 0.4, 0.1);
    }
    if (e === "shield") {
      this.tone(300, 900, 0.3, 0.07, "triangle");
      this.noise(0.25, 0.08, 4000);
    }
    if (e === "power")
      [520, 660, 880, 1040].forEach((v, i) =>
        this.tone(v, v * 1.02, 0.12, 0.05, "square", i * 0.05),
      );
    if (e === "boss") {
      [0, 0.45, 0.9].forEach((d) => {
        this.tone(180, 140, 0.35, 0.07, "sawtooth", d);
      });
    }
    if (e === "boss-hit") this.tone(260, 120, 0.1, 0.06, "square");
    if (e === "boss-down") {
      this.noise(1.6, 0.3, 1200);
      this.tone(140, 20, 1.2, 0.18);
      [440, 554, 660, 880].forEach((v, i) =>
        this.tone(v, v, 0.3, 0.06, "triangle", 0.6 + i * 0.12),
      );
    }
    if (e === "checkpoint" || e === "extra" || e === "complete") {
      [330, 440, 550, 660].forEach((v, i) =>
        this.tone(v, v, 0.24, 0.065, "triangle", i * 0.1),
      );
    }
  }
}
