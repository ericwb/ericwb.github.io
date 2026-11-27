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
    if (e === "scrape") {
      if (this.ctx && this.ctx.currentTime - (this.scraped || 0) > 0.12) {
        this.scraped = this.ctx.currentTime;
        this.noise(0.1, 0.05, 3800);
      }
    }
    if (e === "mine") this.tone(1200, 900, 0.06, 0.02, "square");
    if (e === "blowout") {
      this.noise(0.35, 0.16, 2400);
      this.tone(180, 60, 0.3, 0.06, "sawtooth");
    }
    if (e === "boss") {
      [110, 104, 98, 92].forEach((f, i) =>
        this.tone(f, f * 0.98, 0.32, 0.07, "sawtooth", i * 0.34),
      );
    }
    if (e === "bossDown") {
      this.noise(1.6, 0.26, 900);
      [330, 392, 494, 659].forEach((f, i) =>
        this.tone(f, f, 0.3, 0.05, "triangle", 0.5 + i * 0.13),
      );
    }
    if (e === "sector") {
      this.tone(523, 523, 0.12, 0.03, "triangle");
      this.tone(784, 784, 0.2, 0.03, "triangle", 0.12);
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
    this.music(g, audible);
  }

  // ---- Original spy-surf score (composed for this game; not based on any existing theme).
  // 150 bpm sixteenth-note sequencer scheduled slightly ahead on the audio clock.
  music(g, audible) {
    const c = this.ctx;
    if (!audible) {
      this.next = 0;
      return;
    }
    if (!this.bus) {
      this.bus = c.createGain();
      this.bus.gain.value = 0.55;
      this.bus.connect(c.destination);
      this.step = 0;
    }
    const SIXTEENTH = 60 / 150 / 4;
    if (!this.next || this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.12) {
      this.playStep(this.step, this.next, g);
      this.step++;
      this.next += SIXTEENTH;
    }
  }
  voice(type, freq, at, dur, vol, cutoff = 1800, glide = 1) {
    const c = this.ctx,
      o = c.createOscillator(),
      f = c.createBiquadFilter(),
      v = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, at);
    if (glide !== 1) o.frequency.exponentialRampToValueAtTime(freq * glide, at + dur);
    f.type = "lowpass";
    f.frequency.setValueAtTime(cutoff, at);
    f.frequency.exponentialRampToValueAtTime(Math.max(120, cutoff * 0.35), at + dur);
    v.gain.setValueAtTime(0, at);
    v.gain.linearRampToValueAtTime(vol, at + 0.006);
    v.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    o.connect(f);
    f.connect(v);
    v.connect(this.bus);
    o.start(at);
    o.stop(at + dur + 0.03);
    o.onended = () => {
      o.disconnect();
      f.disconnect();
      v.disconnect();
    };
    return o;
  }
  hit(at, dur, vol, type, freq) {
    const c = this.ctx;
    if (!this.noiseBuf) {
      const b = c.createBuffer(1, c.sampleRate * 0.5, c.sampleRate),
        d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      this.noiseBuf = b;
    }
    const s = c.createBufferSource(),
      f = c.createBiquadFilter(),
      v = c.createGain();
    s.buffer = this.noiseBuf;
    f.type = type;
    f.frequency.value = freq;
    v.gain.setValueAtTime(vol, at);
    v.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    s.connect(f);
    f.connect(v);
    v.connect(this.bus);
    s.start(at);
    s.stop(at + dur + 0.02);
    s.onended = () => {
      s.disconnect();
      f.disconnect();
      v.disconnect();
    };
  }
  playStep(step, at, g) {
    const n = (name) => 440 * 2 ** (({ C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 }[name[0]] + (name[1] === "#" ? 1 : name[1] === "b" ? -1 : 0)) / 12 + (Number(name.at(-1)) - 4));
    const bar = Math.floor(step / 16) % 8,
      s16 = step % 16,
      section = Math.floor(step / 128) % 2,
      boss = !!g.boss,
      water = g.route === "water";
    // Bass: 3+3+2 syncopation walking down from the fifth, a turn to C and a
    // dominant B lift every fourth bar. Rests are null.
    const BASS = [
      ["E2", null, null, "E2", null, null, "D3", null, "B2", null, "A2", null, "G2", null, "A2", "B2"],
      ["E2", null, null, "E2", null, null, "G2", null, "A2", null, "Bb2", null, "B2", null, "D3", "B2"],
      ["C3", null, null, "C3", null, null, "B2", null, "A2", null, "G2", null, "F#2", null, "G2", "A2"],
      ["B1", null, null, "B1", null, null, "D#2", null, "F#2", null, "A2", null, "B2", "A2", "F#2", "D#2"],
    ];
    const note = BASS[bar % 4][s16];
    if (note && !(water && s16 % 2)) {
      this.voice("sawtooth", n(note), at, 0.16, 0.085, 900);
      this.voice("square", n(note) / 2, at, 0.14, 0.04, 400);
    }
    // Drums
    if (s16 === 0 || s16 === 6 || (s16 === 10 && bar % 2) || (boss && s16 === 8)) {
      const k = this.voice("sine", 150, at, 0.22, 0.32, 600, 0.3);
      void k;
    }
    if (s16 === 4 || s16 === 12) this.hit(at, 0.16, 0.16, "bandpass", 1800);
    if (s16 === 15 && bar % 4 === 3) this.hit(at, 0.08, 0.1, "bandpass", 2200);
    if (s16 % 2 === 0 || boss) this.hit(at, s16 % 4 === 2 ? 0.07 : 0.03, s16 % 4 === 2 ? 0.05 : 0.025, "highpass", 7000);
    // Surf guitar: twangy tremolo melody in the second section, chord stabs in the first.
    if (section === 1) {
      const MELODY = [
        ["B4", 6], ["A4", 2], ["G4", 4], ["E4", 4],
        ["D5", 6], ["B4", 2], ["A4", 8],
        ["C5", 6], ["B4", 2], ["A4", 4], ["F#4", 4],
        ["D#5", 4], ["F#5", 4], ["E5", 8],
      ];
      let pos = (bar % 4) * 16 + s16,
        acc = 0;
      for (const [m, len] of MELODY) {
        if (pos === acc) {
          const dur = (len * 60) / 150 / 4;
          for (let t = 0; t < dur; t += 0.045)
            this.voice("square", n(m) * (1 + Math.sin(t * 40) * 0.004), at + t, 0.04, 0.022, 2600);
        }
        acc += len;
      }
    } else if (s16 === 2 || s16 === 7) {
      const chord = [["E3", "G3", "B3"], ["E3", "G3", "B3"], ["C3", "E3", "G3"], ["B2", "D#3", "F#3"]][bar % 4];
      for (const m of chord) this.voice("square", n(m), at, 0.09, 0.012, 2400);
    }
    // Boss: rising minor-second alarm stabs over everything.
    if (boss && (s16 === 0 || s16 === 8)) {
      this.voice("sawtooth", n("E5"), at, 0.1, 0.02, 3000);
      this.voice("sawtooth", n("F5"), at + 0.05, 0.1, 0.02, 3000);
    }
  }
}