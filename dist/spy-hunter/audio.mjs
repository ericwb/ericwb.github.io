export class RoadAudio {
  constructor() {
    this.muted = false;
    this.ctx = null;
    this.beat = -1;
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
    if (e === "shot") {
      this.noise(0.045, 0.045, 2600);
      this.tone(180, 80, 0.04, 0.025, "square");
    }
    if (e === "hit" || e === "ram") {
      this.noise(0.18, 0.12, 650);
      this.tone(95, 40, 0.16, 0.08);
    }
    if (e === "explosion" || e === "crash") {
      this.noise(e === "crash" ? 0.9 : 0.5, 0.23, 1200);
      this.tone(100, 28, 0.45, 0.12);
    }
    if (e === "oil") this.noise(0.24, 0.06, 500);
    if (e === "smoke" || e === "flame") this.noise(0.65, 0.1, 1000);
    if (e === "missile") {
      this.noise(0.5, 0.11, 2300);
      this.tone(200, 650, 0.3, 0.04, "sawtooth");
    }
    if (e === "enemyShot") this.noise(0.12, 0.06, 1600);
    if (e === "bomb") this.tone(420, 160, 0.3, 0.035, "triangle");
    if (e === "truck" || e === "warning" || e === "civilian") {
      this.tone(440, 440, 0.13, 0.045);
      this.tone(
        e === "civilian" ? 220 : 660,
        e === "civilian" ? 220 : 660,
        0.17,
        0.04,
        "sine",
        0.18,
      );
    }
    if (e === "dock" || e === "rearmed" || e === "extra" || e === "transform") {
      [220, 330, 440, 550].forEach((f, i) =>
        this.tone(f, f, 0.22, 0.045, "triangle", i * 0.11),
      );
    }
  }
  update(g, active) {
    const c = this.ctx;
    if (!c) return;
    if (!this.engine) {
      const o = c.createOscillator(),
        f = c.createBiquadFilter(),
        gain = c.createGain();
      o.type = "sawtooth";
      f.type = "lowpass";
      f.frequency.value = 220;
      gain.gain.value = 0;
      o.connect(f);
      f.connect(gain);
      gain.connect(c.destination);
      o.start();
      this.engine = { o, f, gain };
    }
    const audible = active && !this.muted && c.state === "running";
    this.engine.gain.gain.setTargetAtTime(
      audible ? 0.017 : 0,
      c.currentTime,
      0.08,
    );
    this.engine.o.frequency.setTargetAtTime(
      38 + g.player.speed * 0.16,
      c.currentTime,
      0.08,
    );
    this.engine.f.frequency.setTargetAtTime(
      g.route === "water" ? 200 : 320,
      c.currentTime,
      0.1,
    );
    // An original, quiet action bass pulse; no recording or classic theme melody.
    const beat = Math.floor(g.time / 0.24);
    if (audible && beat !== this.beat) {
      this.beat = beat;
      const notes = [
          82.41, 0, 110, 98, 0, 123.47, 110, 73.42, 82.41, 98, 0, 146.83,
          123.47, 0, 98, 73.42,
        ],
        note = notes[beat % notes.length];
      if (note) this.tone(note, note * 0.99, 0.16, 0.025, "triangle");
    }
  }
}
