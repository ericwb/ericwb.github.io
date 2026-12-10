// Last Battery: synthesized Web Audio. No recorded samples.
export class BatteryAudio {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.rotor = null;
    this.engine = null;
    this.whistle = null;
  }
  unlock() {
    const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!this.enabled || !AC) return;
    this.ctx ??= new AC();
    this.ctx.resume?.();
  }
  get live() {
    return this.enabled && this.ctx?.state === "running";
  }
  tone(freq, end, duration, type = "triangle", volume = 0.08, delay = 0) {
    if (!this.live) return;
    const c = this.ctx,
      t = c.currentTime + delay,
      o = c.createOscillator(),
      a = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, end), t + duration);
    a.gain.setValueAtTime(0, t);
    a.gain.linearRampToValueAtTime(volume, t + 0.006);
    a.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.connect(a);
    a.connect(c.destination);
    o.start(t);
    o.stop(t + duration + 0.02);
  }
  // Optional shape: the filter can sweep to `to` over most of the sound, with
  // its own resonance `q` and decay `curve`.
  noise(duration = 0.3, volume = 0.12, cutoff = 900, delay = 0, type = "lowpass", { to = cutoff, q = 1, curve = 2.2 } = {}) {
    if (!this.live) return;
    const c = this.ctx,
      b = c.createBuffer(1, Math.ceil(c.sampleRate * duration), c.sampleRate),
      data = b.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, curve);
    const source = c.createBufferSource(),
      filter = c.createBiquadFilter(),
      gain = c.createGain(),
      t = c.currentTime + delay;
    source.buffer = b;
    filter.type = type;
    filter.Q.value = q;
    filter.frequency.setValueAtTime(cutoff, t);
    if (to !== cutoff) filter.frequency.exponentialRampToValueAtTime(to, t + duration * 0.7);
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    source.start(t);
  }
  play(e) {
    if (!this.live) return;
    switch (e) {
      case "shot":
        // A cannon: a dull mid-range report over a dark boom that closes down
        // as it fades, a short low thump, and a soft echo off the hills.
        this.noise(0.05, 0.08, 1000, 0, "bandpass", { to: 650, q: 1.2, curve: 1.5 });
        this.noise(0.38, 0.15, 850, 0, "lowpass", { to: 170, q: 0.7 });
        this.tone(80, 34, 0.18, "sine", 0.07);
        this.noise(0.35, 0.05, 420, 0.11, "lowpass", { to: 160, q: 0.7 });
        break;
      case "flak":
        // The flak round: the same voice, bigger and longer, with a later echo.
        this.noise(0.06, 0.09, 850, 0, "bandpass", { to: 550, q: 1.2, curve: 1.5 });
        this.noise(0.55, 0.17, 700, 0, "lowpass", { to: 120, q: 0.7 });
        this.tone(60, 28, 0.25, "sine", 0.08);
        this.noise(0.5, 0.06, 360, 0.14, "lowpass", { to: 130, q: 0.7 });
        break;
      case "flakBurst":
        this.noise(0.5, 0.2, 500);
        this.tone(90, 30, 0.45, "triangle", 0.1);
        break;
      case "aircraftDown":
        this.noise(0.8, 0.22, 600);
        this.tone(120, 28, 0.8, "triangle", 0.13);
        break;
      case "breakup":
        // The airframe tearing apart: a ragged crack, no tone.
        this.noise(0.45, 0.14, 900, 0, "lowpass", { to: 250, q: 0.8, curve: 1.8 });
        break;
      case "crash":
        this.noise(0.6, 0.18, 380);
        break;
      case "clang":
        // A round glancing off armor plate: a short metallic tick.
        this.noise(0.05, 0.06, 3800, 0, "bandpass", { q: 6, curve: 3 });
        break;
      case "trooperDown":
        this.noise(0.08, 0.06, 2500, 0, "bandpass");
        break;
      case "chuteCut":
        // Canopy cloth tearing.
        this.noise(0.22, 0.08, 3200, 0, "highpass");
        break;
      case "chuteOpen":
        this.noise(0.1, 0.035, 1500, 0, "bandpass");
        break;
      case "jump":
        break;
      case "land":
        this.noise(0.07, 0.04, 400);
        break;
      case "splat":
        this.noise(0.14, 0.1, 300);
        this.tone(90, 40, 0.15, "sine", 0.08);
        break;
      case "crush":
        // A heavy thud.
        this.noise(0.18, 0.12, 260, 0, "lowpass", { curve: 2.5 });
        break;
      case "bombAway":
        break;
      case "supplyInbound":
        break;
      case "crateDrop":
        this.noise(0.1, 0.04, 1500, 0, "bandpass");
        break;
      case "friendlyFire":
        break;
      case "bombDown":
        // A bomb going off in the air: a sharp report over a dark rolling
        // boom, a low thump and an echo off the hills.
        this.noise(0.07, 0.1, 1200, 0, "bandpass", { to: 600, q: 1.1, curve: 1.5 });
        this.noise(0.9, 0.2, 1300, 0, "lowpass", { to: 110, q: 0.7, curve: 1.6 });
        this.tone(70, 28, 0.5, "sine", 0.12);
        this.noise(0.7, 0.07, 400, 0.18, "lowpass", { to: 120, q: 0.7 });
        break;
      case "bombGround":
        // A bomb going off in the dirt: the same blast, a little further off.
        this.noise(0.07, 0.1, 1000, 0, "bandpass", { to: 520, q: 1.1, curve: 1.5 });
        this.noise(1.1, 0.22, 1200, 0, "lowpass", { to: 95, q: 0.7, curve: 1.6 });
        this.tone(58, 26, 0.6, "sine", 0.12);
        this.noise(0.8, 0.06, 360, 0.2, "lowpass", { to: 110, q: 0.7 });
        break;
      case "gunHit":
        // A bomb bursting on the bunker: a hard report, a heavy dark boom,
        // a deep thump, debris rattling down and an echo off the hills.
        this.noise(0.08, 0.14, 1100, 0, "bandpass", { to: 550, q: 1.1, curve: 1.5 });
        this.noise(1.3, 0.28, 1500, 0, "lowpass", { to: 90, q: 0.7, curve: 1.6 });
        this.tone(55, 24, 0.7, "sine", 0.16);
        this.noise(0.6, 0.04, 2600, 0.22, "bandpass", { q: 0.8, curve: 2.5 });
        this.noise(0.9, 0.08, 380, 0.2, "lowpass", { to: 110, q: 0.7 });
        break;
      case "overheat":
        // Steam hissing off the locked barrels.
        this.noise(0.9, 0.07, 4000, 0, "highpass");
        break;
      case "cooled":
        break;
      case "snip":
        // Wire cutters biting through a strand: a tiny metallic click.
        this.noise(0.03, 0.035, 4200, 0, "bandpass", { q: 5, curve: 3 });
        break;
      case "wireCut":
        // The last strand parting with a twang of released tension, as noise.
        this.noise(0.18, 0.06, 2800, 0, "bandpass", { to: 900, q: 2, curve: 2 });
        break;
      case "medal":
        // A short snare roll: soft brushed noise, rising, then a tap.
        for (let i = 0; i < 6; i++) this.noise(0.04, 0.012 + i * 0.004, 3000, i * 0.045, "bandpass", { q: 0.8, curve: 2 });
        this.noise(0.12, 0.05, 2400, 0.3, "bandpass", { q: 0.7, curve: 2.5 });
        break;
      case "tracerSwitch":
        // The loader swapping the belt: a short metallic clack.
        this.noise(0.05, 0.05, 2200, 0, "bandpass", { q: 3, curve: 3 });
        this.noise(0.04, 0.04, 1600, 0.07, "bandpass", { q: 3, curve: 3 });
        break;
      case "rifle":
        // A distant rifle crack: short, dry and quiet.
        this.noise(0.05, 0.035, 2400, 0, "bandpass", { q: 1.4, curve: 3 });
        break;
      case "crewShot":
        this.noise(0.04, 0.05, 2000, 0, "bandpass", { q: 1.2, curve: 3 });
        this.noise(0.04, 0.05, 2000, 0.09, "bandpass", { q: 1.2, curve: 3 });
        break;
      case "grenadeThrow":
        break;
      case "grenadeBlast":
        this.noise(0.07, 0.12, 1200, 0, "bandpass", { to: 600, q: 1.1, curve: 1.5 });
        this.noise(1.1, 0.24, 1400, 0, "lowpass", { to: 100, q: 0.7, curve: 1.6 });
        this.tone(60, 26, 0.6, "sine", 0.14);
        break;
      case "crateLost":
        // Splintering wood.
        this.noise(0.25, 0.1, 1600, 0, "bandpass", { q: 0.9 });
        break;
      case "laserOn":
      case "laserOff":
        break;
      case "powerup":
        // The crate thumping down by the crew.
        this.noise(0.12, 0.1, 500, 0, "lowpass", { curve: 2.5 });
        break;
      case "alarm":
        break;
      case "breachStopped":
        break;
      case "waveClear":
      case "wave":
        break;
      case "over":
        // The bunker going up: the biggest, longest blast in the game.
        this.noise(0.1, 0.16, 1000, 0, "bandpass", { to: 500, q: 1.1, curve: 1.5 });
        this.noise(2.2, 0.32, 1400, 0, "lowpass", { to: 70, q: 0.7, curve: 1.4 });
        this.tone(48, 22, 1.2, "sine", 0.18);
        this.noise(1.4, 0.1, 340, 0.3, "lowpass", { to: 90, q: 0.7 });
        break;
    }
  }
  loop(type, freq, cutoff) {
    const c = this.ctx,
      o = c.createOscillator(),
      filter = c.createBiquadFilter(),
      gain = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    filter.type = "lowpass";
    filter.frequency.value = cutoff;
    gain.gain.value = 0;
    o.connect(filter);
    filter.connect(gain);
    gain.connect(c.destination);
    o.start();
    return { o, gain };
  }
  update(g, active) {
    if (!this.live) return;
    this.rotor ??= this.loop("sawtooth", 46, 220);
    this.engine ??= this.loop("sawtooth", 88, 320);
    this.whistle ??= this.loop("sine", 1400, 4000);
    const t = this.ctx.currentTime,
      on = active && g.phase !== "over",
      helis = on ? g.aircraft.filter((a) => a.kind === "heli").length : 0,
      planes = on ? g.aircraft.length - helis : 0,
      bomb = on ? g.bombs[0] : null;
    // Rotor chop: a low buzz pulsed at blade rate.
    const chop = 0.5 + 0.5 * Math.sin(g.time * 2 * Math.PI * 11);
    this.rotor.gain.gain.setTargetAtTime(Math.min(0.05, helis * 0.016) * chop, t, 0.01);
    this.engine.gain.gain.setTargetAtTime(Math.min(0.035, planes * 0.018), t, 0.1);
    this.engine.o.frequency.setTargetAtTime(82 + Math.sin(g.time * 3) * 4, t, 0.05);
    this.whistle.gain.gain.setTargetAtTime(bomb ? 0.018 : 0, t, 0.05);
    if (bomb) this.whistle.o.frequency.setTargetAtTime(Math.max(300, 1500 - bomb.y * 1.6), t, 0.03);
  }
  pause() {
    for (const l of [this.rotor, this.engine, this.whistle]) if (l) l.gain.gain.value = 0;
    this.ctx?.suspend?.();
  }
}
