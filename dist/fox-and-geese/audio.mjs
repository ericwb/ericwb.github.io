import {cues} from './sounds.mjs';

let enabled = true;
try { enabled = localStorage.getItem('fox-and-geese-sound') !== 'off'; } catch {}
let context, output, bank, generation = 0;
const previous = new Map(), active = new Set();
export const soundEnabled = () => enabled;

export function enableAudio() {
  if (!enabled) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  if (!context) {
    context = new Audio();
    output = context.createGain();
    output.gain.value = .8;
    output.connect(context.destination);
  }
  if (context.state !== 'running') context.resume().catch(() => {});
  if (!bank) {
    bank = fetch(new URL('./sounds.wav', import.meta.url))
      .then(response => {
        if (!response.ok) throw new Error('Sound bank unavailable');
        return response.arrayBuffer();
      })
      .then(bytes => context.decodeAudioData(bytes))
      .catch(() => { bank = undefined; return null; });
  }
}

export function toggleSound() {
  enabled = !enabled;
  generation++;
  if (enabled) enableAudio();
  else for (const source of active) source.stop();
  try { localStorage.setItem('fox-and-geese-sound', enabled ? 'on' : 'off'); } catch {}
}

export async function soundEffect(cue, point = 24) {
  if (!enabled || !bank) return;
  const session = generation, requested = performance.now();
  const buffer = await bank;
  if (!buffer || session !== generation || performance.now()-requested > 1400) return;
  const variants = cues[cue];
  const last = previous.get(cue);
  const choice = last === undefined || variants.length === 1
    ? Math.floor(Math.random()*variants.length)
    : (last + 1 + Math.floor(Math.random()*(variants.length-1))) % variants.length;
  previous.set(cue,choice);
  const [offset,duration] = variants[choice];
  const source = context.createBufferSource();
  const pan = context.createStereoPanner?.();
  source.buffer = buffer;
  if (pan) {
    pan.pan.value = (point%7-3)*.13;
    source.connect(pan).connect(output);
  } else source.connect(output);
  active.add(source);
  source.onended = () => {
    active.delete(source);
    source.disconnect();
    pan?.disconnect();
  };
  const ending = cue === 'foxWin' || cue === 'flockWin';
  source.start(context.currentTime + (ending ? .46 : 0),offset,duration);
}
