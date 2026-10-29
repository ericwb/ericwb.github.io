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
    this.loadWarp();
    this.loadEffects();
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
  loadWarp() {
    if (!this.ctx) return Promise.resolve(null);
    this.warpLoading ??= fetch(
      new URL("./assets/warp-whoosh.mp3", import.meta.url),
    )
      .then((response) => {
        if (!response.ok) throw new Error("Warp audio unavailable");
        return response.arrayBuffer();
      })
      .then((bytes) => this.ctx.decodeAudioData(bytes))
      .then((buffer) => {
        this.warpBuffer = buffer;
        return buffer;
      })
      .catch(() => null);
    return this.warpLoading;
  }
  async warp() {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const buffer = this.warpBuffer ?? (await this.loadWarp());
    if (!buffer || !this.enabled || this.ctx.state !== "running") return;
    const source = this.ctx.createBufferSource(),
      gain = this.ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = 0.7;
    source.connect(gain);
    gain.connect(this.ctx.destination);
    source.start();
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
  }
  loadEffects() {
    if (!this.ctx) return Promise.resolve({});
    this.effectLoading ??= Promise.all(
      ["ark-laser", "surface-laser", "meteor-explosion", "meteor-pop"].map(
        async (name) => {
          try {
            const response = await fetch(
              new URL(`./assets/${name}.wav`, import.meta.url),
            );
            if (!response.ok) return null;
            return [
              name,
              await this.ctx.decodeAudioData(await response.arrayBuffer()),
            ];
          } catch {
            return null;
          }
        },
      ),
    ).then(
      (entries) =>
        (this.effectBuffers = Object.fromEntries(entries.filter(Boolean))),
    );
    return this.effectLoading;
  }
  async playEffect(event) {
    if (!this.enabled || !this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx,
      time = c.currentTime ?? 0,
      buffers = this.effectBuffers ?? (await this.loadEffects());
    if (
      !this.enabled ||
      c.state !== "running" ||
      (c.currentTime ?? 0) - time > 0.2
    )
      return;
    const buffer =
      buffers[
        {
          shot: "ark-laser",
          laser: "surface-laser",
          break: "meteor-pop",
          arkHit: "meteor-explosion",
        }[event]
      ];
    if (!buffer) return;
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = buffer;
    gain.gain.value =
      event === "shot"
        ? 0.22
        : event === "break"
          ? 0.18
          : event === "arkHit"
            ? 0.34
            : 0.32;
    source.connect(gain);
    gain.connect(c.destination);
    source.start();
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
    };
  }
  play(event) {
    if (event === "shot") this.playEffect("shot");
    if (event === "break") this.playEffect("break");
    if (event === "laser") this.playEffect("laser");
    if (event === "arkHit") this.playEffect("arkHit");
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
