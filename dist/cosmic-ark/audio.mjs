export class SpaceAudio {
  constructor() {
    this.enabled = true;
    this.ctx = null;
  }
  unlock() {
    if (!this.enabled) return;
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!AC) return;
    this.ctx ??= new AC();
    this.ctx.resume();
  }
  tone(freq, end, duration, type = "sine", volume = 0.1, delay = 0) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(volume, t + 0.012);
    a.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(a);
    a.connect(c.destination);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  warp() {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx,
      t = c.currentTime,
      duration = 2.9,
      master = c.createGain();
    master.gain.value = 0.65;
    master.connect(c.destination);
    // Detuned engine harmonics wind up together before the warp discharge.
    for (const offset of [-1.7, 1.7]) {
      const o = c.createOscillator(),
        filter = c.createBiquadFilter(),
        gain = c.createGain();
      o.type = "sawtooth";
      o.frequency.setValueAtTime(48 + offset, t);
      o.frequency.exponentialRampToValueAtTime(125 + offset, t + 0.9);
      o.frequency.exponentialRampToValueAtTime(650 + offset, t + 1.9);
      o.frequency.exponentialRampToValueAtTime(170 + offset, t + 2.7);
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(150, t);
      filter.frequency.exponentialRampToValueAtTime(1800, t + 1.85);
      filter.frequency.exponentialRampToValueAtTime(200, t + 2.75);
      filter.Q.value = 0.6;
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.04, t + 0.65);
      gain.gain.linearRampToValueAtTime(0.065, t + 1.7);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 2.8);
      o.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      o.start(t);
      o.stop(t + duration);
      o.onended = () => {
        o.disconnect();
        filter.disconnect();
        gain.disconnect();
      };
    }
    // A filtered broadband rush supplies the accelerating spaceship whoosh.
    const buffer = c.createBuffer(
        1,
        Math.ceil(c.sampleRate * duration),
        c.sampleRate,
      ),
      samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    source.buffer = buffer;
    filter.type = "bandpass";
    filter.Q.value = 0.65;
    filter.frequency.setValueAtTime(110, t);
    filter.frequency.exponentialRampToValueAtTime(550, t + 1.25);
    filter.frequency.exponentialRampToValueAtTime(4200, t + 2);
    filter.frequency.exponentialRampToValueAtTime(450, t + 2.85);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(0.025, t + 0.7);
    gain.gain.linearRampToValueAtTime(0.27, t + 1.9);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t);
    source.stop(t + duration);
    source.onended = () => {
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      master.disconnect();
    };
    this.tone(75, 25, 0.85, "sine", 0.15, 1.8);
  }
  play(event) {
    if (event === "shot") this.tone(700, 110, 0.16, "sawtooth", 0.055);
    if (event === "break") this.tone(135, 30, 0.3, "triangle", 0.14);
    if (event === "laser") this.tone(1400, 140, 0.09, "sawtooth", 0.06);
    if (event === "hit") {
      this.tone(100, 25, 0.6, "sawtooth", 0.12);
      this.tone(63, 22, 0.7, "triangle", 0.14);
    }
    if (event === "allClear") this.tone(560, 840, 0.18, "sine", 0.07);
    if (event === "capture")
      for (let i = 0; i < 3; i++)
        this.tone(460 + i * 230, 600 + i * 230, 0.16, "sine", 0.1, i * 0.08);
    if (event === "alarm")
      for (let i = 0; i < 4; i++)
        this.tone(
          i % 2 ? 660 : 440,
          i % 2 ? 660 : 440,
          0.17,
          "triangle",
          0.2,
          i * 0.24,
        );
    if (event === "launch" || event === "arrival")
      this.tone(90, 380, 0.6, "sine", 0.08);
    if (event === "complete") this.warp();
    if (event === "over") this.tone(160, 30, 1.5, "triangle", 0.12);
  }
  beam(active) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    if (!this.beamGain && active) {
      const oscillator = this.ctx.createOscillator();
      this.beamGain = this.ctx.createGain();
      oscillator.type = "sine";
      oscillator.frequency.value = 115;
      this.beamGain.gain.value = 0;
      oscillator.connect(this.beamGain);
      this.beamGain.connect(this.ctx.destination);
      oscillator.start();
    }
    this.beamGain?.gain.setTargetAtTime(
      active ? 0.055 : 0,
      this.ctx.currentTime,
      0.05,
    );
  }
  pause() {
    if (this.beamGain) this.beamGain.gain.value = 0;
    this.ctx?.suspend();
  }
}
