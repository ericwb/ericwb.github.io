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
    const c = this.ctx;
    if (!this.warpBuffer) {
      const channels = warpWave(c.sampleRate);
      this.warpBuffer = c.createBuffer(2, channels[0].length, c.sampleRate);
      for (let i = 0; i < 2; i++)
        this.warpBuffer.getChannelData(i).set(channels[i]);
    }
    const source = c.createBufferSource();
    source.buffer = this.warpBuffer;
    source.connect(c.destination);
    source.start();
    source.onended = () => source.disconnect();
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

// A brief charge, a bass-heavy jump, and a pitched rush receding into stereo echoes.
export function warpWave(rate) {
  const duration = 2.8,
    n = Math.ceil(rate * duration),
    dry = new Float32Array(n),
    left = new Float32Array(n),
    right = new Float32Array(n);
  let seed = 0x51a7,
    phase = 0,
    sub = 0,
    low = 0,
    slow = 0;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 4294967296) * 2 - 1;
  };
  for (let i = 0; i < n; i++) {
    const t = i / rate,
      noise = random(),
      u = t - 0.46;
    let sample = 0;
    if (t < 0.48) {
      const e = Math.pow(Math.sin((Math.PI * t) / 0.48), 2),
        f = 220 + 950 * Math.pow(t / 0.48, 3);
      phase += (2 * Math.PI * f) / rate;
      sample +=
        e *
        (Math.sin(phase) * 0.025 +
          Math.sin(phase * 1.414) * 0.012 +
          noise * 0.012);
    }
    if (u >= 0) {
      // The jump is a single pressure pulse, with a descending bass body.
      sub += (2 * Math.PI * (32 + 120 * Math.exp(-u * 17))) / rate;
      sample +=
        Math.sin(sub) * Math.exp(-u * 7) * 0.65 * (1 - Math.exp(-u * 600));
      sample += noise * 0.19 * Math.exp(-u * 65);
      // Swept, non-periodic air rush: opens sharply, then drops past the listener.
      const sweep =
        u < 0.11
          ? 380 + 6500 * Math.pow(u / 0.11, 2)
          : 120 + 6900 * Math.exp(-(u - 0.11) * 7);
      const k = 1 - Math.exp((-2 * Math.PI * sweep) / rate);
      low += k * (noise - low);
      slow += (1 - Math.exp((-2 * Math.PI * 100) / rate)) * (noise - slow);
      const envelope = (1 - Math.exp(-u * 55)) * Math.exp(-u * 3.6);
      phase += (2 * Math.PI * (90 + 1100 * Math.exp(-u * 7))) / rate;
      sample +=
        envelope *
        ((low - slow) * 0.62 +
          Math.sin(phase + low * 2) * 0.055 +
          Math.sin(phase * 1.27) * 0.025);
    }
    dry[i] = sample;
  }
  let peak = 0;
  for (let i = 0; i < n; i++) {
    const echo = (delay) =>
      i >= Math.floor(delay * rate) ? dry[i - Math.floor(delay * rate)] : 0;
    const fade = Math.min(1, (n - 1 - i) / (rate * 0.15));
    left[i] =
      (dry[i] + echo(0.17) * 0.25 + echo(0.39) * 0.1 + echo(0.66) * 0.045) *
      fade;
    right[i] =
      (dry[i] + echo(0.21) * 0.25 + echo(0.46) * 0.1 + echo(0.73) * 0.045) *
      fade;
    peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  }
  const scale = 0.48 / Math.max(0.48, peak);
  for (let i = 0; i < n; i++) {
    left[i] *= scale;
    right[i] *= scale;
  }
  return [left, right];
}
