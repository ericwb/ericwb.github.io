// Synthesized marble sounds: glassy clacks on wood and small chimes. No audio files.
const KEY = 'chinese-checkers-sound';
let enabled = true;
try { enabled = localStorage.getItem(KEY) !== 'off'; } catch {}
let context, output, noise;
export const soundEnabled = () => enabled;

export function enableAudio() {
  if (!enabled) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    context = new Audio();
    output = context.createDynamicsCompressor();
    const level = context.createGain();
    level.gain.value = .6;
    output.connect(level).connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * .2, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (context.state !== 'running') context.resume().catch(() => {});
}

export function toggleSound() {
  enabled = !enabled;
  if (enabled) enableAudio();
  try { localStorage.setItem(KEY, enabled ? 'on' : 'off'); } catch {}
}

function route(node, pan) {
  const panner = context.createStereoPanner?.();
  if (panner) { panner.pan.value = Math.max(-1, Math.min(1, pan)); node.connect(panner).connect(output); }
  else node.connect(output);
}
function tone(freq, start, length, gain, type = 'sine', pan = 0) {
  const osc = context.createOscillator(), amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + .004);
  amp.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(amp);
  route(amp, pan);
  osc.start(start);
  osc.stop(start + length + .02);
}
function knock(start, gain, frequency, length, pan) {
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), amp = context.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 2.2;
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(.0001, start + length);
  source.connect(filter).connect(amp);
  route(amp, pan);
  source.start(start);
  source.stop(start + length + .02);
}
// A glass marble settling into a wooden hole: a bright tick over a dull knock.
function clack(start, pitch, pan, gain = 1) {
  knock(start, .5 * gain, 900, .07, pan);
  tone(pitch, start, .09, .16 * gain, 'triangle', pan);
  tone(pitch * 2.76, start, .045, .06 * gain, 'sine', pan);
}

// cue: select | step | hop | win | lose; step and hop take hop count and pan (-1..1).
export function sound(cue, {hop = 0, pan = 0} = {}) {
  if (!enabled || !context || context.state !== 'running') return;
  const t = context.currentTime + .005;
  if (cue === 'select') tone(1320, t, .05, .05, 'sine', pan);
  else if (cue === 'step') clack(t, 1900, pan);
  else if (cue === 'hop') clack(t, 1700 * Math.pow(2, Math.min(hop, 8) / 12), pan, .9);
  else if (cue === 'win') [523.3, 659.3, 784, 1046.5, 1318.5].forEach((f, k) => tone(f, t + k * .11, .7, .1, 'triangle', (k - 2) * .2));
  else if (cue === 'lose') [659.3, 523.3, 440, 349.2].forEach((f, k) => tone(f, t + k * .16, .55, .08, 'sine'));
  else if (cue === 'undo') knock(t, .3, 500, .12, pan);
}
