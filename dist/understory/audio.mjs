// Synthesized forest sounds: wood, water, chimes, wind and birds. No audio files.
const KEY = 'understory-sound';
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch {}
let context, output, noise, nextBird = 0;
export const soundEnabled = () => enabled;

export function enableAudio() {
  if (!enabled) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    context = new Audio();
    output = context.createGain();
    output.gain.value = .55;
    output.connect(context.createDynamicsCompressor()).connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state !== 'running') context.resume().catch(() => {});
}
export function toggleSound() {
  enabled = !enabled;
  if (enabled) enableAudio(); else context?.suspend().catch(() => {});
  try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch {}
}

function tone(from, to, at, length, gain, type = 'sine') {
  const osc = context.createOscillator(), amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, at);
  osc.frequency.exponentialRampToValueAtTime(to, at + length);
  amp.gain.setValueAtTime(.0001, at);
  amp.gain.linearRampToValueAtTime(gain, at + Math.min(.02, length / 4));
  amp.gain.exponentialRampToValueAtTime(.0001, at + length);
  osc.connect(amp).connect(output);
  osc.start(at); osc.stop(at + length + .02);
}
function hiss(at, length, gain, from, to, q = 1.4, swell = .01) {
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), amp = context.createGain();
  source.buffer = noise; source.loop = true;
  filter.type = 'bandpass'; filter.Q.value = q;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + length);
  amp.gain.setValueAtTime(.0001, at);
  amp.gain.linearRampToValueAtTime(gain, at + swell);
  amp.gain.exponentialRampToValueAtTime(.0001, at + length);
  source.connect(filter).connect(amp).connect(output);
  source.start(at, Math.random()); source.stop(at + length + .02);
}
const SCALE = [392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5];

// cue: branch | leaf | root | trunk | prune | undo | harvest | season | storm | snap | fall | wither | win | lose
export function sound(cue, amount = 0) {
  if (!enabled || !context || context.state !== 'running') return;
  const t = context.currentTime + .005;
  if (cue === 'branch') { hiss(t, .13, .16, 700, 1700, 5); tone(300, 520, t + .02, .2, .1, 'triangle'); hiss(t + .1, .22, .1, 3400, 5200, 1); }
  else if (cue === 'leaf') { hiss(t, .25, .13, 3000, 5400, 1); tone(660, 780, t, .16, .05); }
  else if (cue === 'root') { hiss(t, .24, .3, 260, 130, 2); tone(130, 88, t, .26, .2, 'triangle'); }
  else if (cue === 'trunk') { for (let k = 0; k < 4; k++) hiss(t + k * .07, .1, .24, 420 + k * 90, 300, 7); tone(98, 147, t, .6, .26, 'triangle'); tone(196, 294, t + .15, .6, .1); }
  else if (cue === 'prune') { hiss(t, .05, .4, 2600, 1500, 3); hiss(t + .06, .28, .1, 4200, 2200, 1); }
  else if (cue === 'undo') tone(480, 330, t, .14, .07, 'triangle');
  else if (cue === 'harvest') { const n = Math.max(1, Math.min(8, Math.ceil(amount / 3))); for (let k = 0; k < n; k++) tone(SCALE[k], SCALE[k], t + k * .085, .6, .055, 'triangle'); }
  else if (cue === 'season') { hiss(t, 1.1, .07, 500, 1300, .8, .5); }
  else if (cue === 'storm') { hiss(t, 2.4, .28, 240, 620, .8, .9); hiss(t + .4, 1.9, .12, 900, 1500, 3, .7); }
  else if (cue === 'snap') { hiss(t, .06, .8, 1900, 700, 1.5); hiss(t + .07, .3, .4, 700, 200, 1.5); }
  else if (cue === 'fall') { for (let k = 0; k < 6; k++) hiss(t + k * .12, .1, .3, 900 - k * 90, 400, 4); hiss(t + .95, .8, .8, 240, 60, .8); tone(70, 38, t + .95, .7, .5); }
  else if (cue === 'wither') hiss(t, .5, .07, 2600, 1100, 1.2, .1);
  else if (cue === 'win') [392, 523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, k) => tone(f, f, t + k * .13, 1.1, .1, 'triangle'));
  else if (cue === 'lose') [440, 392, 329.6, 261.6].forEach((f, k) => tone(f, f * .99, t + k * .2, .8, .08));
}
// Now and then a bird calls. Call this every frame.
export function birds(now, quiet) {
  if (!enabled || !context || context.state !== 'running' || now < nextBird) return;
  if (nextBird && !quiet) {
    const t = context.currentTime + .02, f = 2100 + Math.random() * 1700, n = 2 + (Math.random() * 4 | 0);
    for (let k = 0; k < n; k++) tone(f * (1 + (k % 2) * .16), f * (1.12 - (k % 2) * .2), t + k * .13, .09, .014);
  }
  nextBird = now + 5000 + Math.random() * 9000;
}
