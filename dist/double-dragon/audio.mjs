export class FightAudio {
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
    if (e === "swing" || e === "jumpKick") this.noise(0.12, 0.045, 1800);
    if (e === "hit") {
      this.noise(0.1, 0.11, 1300);
      this.tone(130, 65, 0.1, 0.075, "triangle");
    }
    if (e === "heavyHit") {
      this.noise(0.18, 0.15, 1000);
      this.tone(95, 40, 0.18, 0.12, "triangle");
    }
    if (e === "knockdown" || e === "land") {
      this.noise(0.2, 0.11, 600);
      this.tone(80, 35, 0.16, 0.07);
    }
    if (e === "break") {
      this.noise(0.26, 0.12, 2500);
      this.tone(150, 50, 0.16, 0.035);
    }
    if (e === "throw" || e === "jump") this.noise(0.22, 0.07, 1100);
    if (e === "gun") {
      this.noise(0.12, 0.11, 2300);
      this.tone(110, 35, 0.08, 0.05, "square");
    }
    if (e === "gunReady") {
      this.tone(580, 580, 0.08, 0.045);
      this.tone(720, 720, 0.08, 0.045, "sine", 0.15);
    }
    if (e === "pickup" || e === "food") {
      this.tone(440, 660, 0.12, 0.05, "triangle");
      this.tone(660, 880, 0.15, 0.04, "triangle", 0.12);
    }
    if (e === "fall") this.tone(390, 80, 0.4, 0.07, "triangle");
    if (e === "lifeLost") {
      this.noise(0.5, 0.14, 700);
      this.tone(160, 45, 0.45, 0.09);
    }
    if (e === "clear" || e === "wave")
      this.tone(
        e === "clear" ? 660 : 220,
        e === "clear" ? 880 : 330,
        0.2,
        0.04,
        "triangle",
      );
    if (e === "mission")
      [220, 330, 440, 550, 660].forEach((f, i) =>
        this.tone(f, f, 0.28, 0.07, "triangle", i * 0.13),
      );
  }
  update(g, active) {
    if (!this.ctx || this.muted || !active) return;
    const beat = Math.floor(g.time / 0.19);
    if (beat === this.beat) return;
    this.beat = beat;
    // Original action accompaniment; no melody or recording from the arcade game.
    const bass = [
      110, 0, 110, 146.83, 130.81, 0, 164.81, 146.83, 98, 0, 130.81, 146.83,
      164.81, 0, 146.83, 123.47,
    ];
    const note = bass[beat % 16];
    if (note) this.tone(note, note, 0.15, 0.028, "triangle");
    if (beat % 4 === 0) this.tone(65, 38, 0.08, 0.025, "sine");
    if (beat % 2 === 1) this.noise(0.025, 0.018, 6000);
  }
}
