// Small synthesized sounds: pencil taps, soft chimes. No audio files.
const KEY = 'sudoku-sound';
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
    level.gain.value = .55;
    output.connect(level).connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate * .25, context.sampleRate);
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

function tone(freq, start, length, gain, type = 'sine', pan = 0) {
  const osc = context.createOscillator(), amp = context.createGain(), panner = context.createStereoPanner?.();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + .006);
  amp.gain.exponentialRampToValueAtTime(.0001, start + length);
  osc.connect(amp);
  if (panner) { panner.pan.value = pan; amp.connect(panner).connect(output); } else amp.connect(output);
  osc.start(start);
  osc.stop(start + length + .02);
}
function tap(start, gain, frequency, length = .05) {
  const source = context.createBufferSource(), filter = context.createBiquadFilter(), amp = context.createGain();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = 1.4;
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(.0001, start + length);
  source.connect(filter).connect(amp).connect(output);
  source.start(start, Math.random() * .15, length + .02);
}
const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.51];

// `column` (0–8) pans the sound slightly toward where it happened on the board.
export function soundEffect(cue, column = 4) {
  if (!enabled || !context || context.state !== 'running') return;
  const now = context.currentTime + .005, pan = (column - 4) / 10;
  if (cue === 'place') { tap(now, .5, 2600); tone(880, now, .07, .05, 'triangle', pan); }
  else if (cue === 'note') tap(now, .25, 4200, .03);
  else if (cue === 'erase') { tap(now, .3, 1400, .09); tap(now + .04, .2, 1100, .08); }
  else if (cue === 'conflict') { tone(196, now, .18, .12, 'triangle', pan); tone(185, now + .09, .22, .1, 'triangle', pan); }
  else if (cue === 'unit') PENTATONIC.slice(2, 5).forEach((f, k) => tone(f, now + k * .07, .5, .07, 'sine', pan));
  else if (cue === 'hint') { tone(659.25, now, .25, .07); tone(987.77, now + .1, .4, .06); }
  else if (cue === 'win') {
    PENTATONIC.forEach((f, k) => {
      tone(f, now + k * .09, 1.1, .07);
      tone(f * 2, now + k * .09, .5, .02);
    });
  }
}
