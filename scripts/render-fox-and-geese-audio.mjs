// Rebuild the mono PCM sound bank from the repository root with Node:
//   node scripts/render-fox-and-geese-audio.mjs
// Mixes the recorded excerpts in scripts/audio-sources/fox-and-geese/ (sources and
// licenses in dist/audio-credits.txt) with a little synthesis for swishes and chimes.
import {readFileSync, writeFileSync} from 'node:fs';

const rate = 32000;
let seed = 94351;
function noise() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 2147483648 - 1;
}

// Read a 16-bit mono WAV excerpt (32 kHz) into floats, walking the RIFF chunks.
function readWav(name) {
  const bytes = readFileSync(new URL(`./audio-sources/fox-and-geese/${name}`, import.meta.url));
  let at = 12;
  while (at < bytes.length) {
    const id = bytes.toString('ascii', at, at+4), size = bytes.readUInt32LE(at+4);
    if (id === 'fmt ') {
      if (bytes.readUInt16LE(at+10) !== 1 || bytes.readUInt32LE(at+12) !== rate || bytes.readUInt16LE(at+22) !== 16)
        throw new Error(`${name}: expected mono 16-bit ${rate} Hz`);
    }
    if (id === 'data') {
      const out = new Float32Array(size/2);
      for (let i=0;i<out.length;i++) out[i] = bytes.readInt16LE(at+8+i*2)/32768;
      return out;
    }
    at += 8 + size + (size & 1);
  }
  throw new Error(`${name}: no data chunk`);
}
const source = {
  honks: readWav('goose-honks.wav'),
  flock: readWav('flock.wav'),
  knocks: readWav('wood-knocks.wav'),
  barks: [1,2,3].map(n => readWav(`fox-bark-${n}.wav`)),
  winBarks: [1,2].map(n => readWav(`fox-bark-win-${n}.wav`)),
};

function layer(track, start, length, sample) {
  const offset = Math.round(start * rate);
  for (let i = 0; i < Math.round(rate * length) && offset+i < track.length; i++) {
    track[offset+i] += sample(i/rate, i);
  }
}

// Place a slice of a recording. speed > 1 plays it faster and higher, which makes a
// door knock read as a small wooden piece. The fades keep the cut edges silent.
function clip(track, start, recording, from, to, {gain=1, speed=1, fadeIn=.004, fadeOut=.03, highpass=0}={}) {
  const length = (to-from)/speed;
  // gain is the slice's peak level, so quiet and loud takes mix evenly.
  let peak = 1e-6;
  for (let i=Math.floor(from*rate); i<to*rate && i<recording.length; i++) peak = Math.max(peak, Math.abs(recording[i]));
  gain /= peak;
  const hp = highpass ? Math.exp(-2*Math.PI*highpass/rate) : 0;
  let lowOut = 0;
  layer(track, start, length, t => {
    const position = (from + t*speed)*rate, i = Math.floor(position), f = position-i;
    let value = (recording[i] ?? 0)*(1-f) + (recording[i+1] ?? 0)*f;
    if (hp) { lowOut = hp*lowOut + (1-hp)*value; value -= lowOut; }
    return gain*value*Math.min(1, t/fadeIn, (length-t)/fadeOut);
  });
}

// Quiet the hiss between calls: an expander that ducks anything far below the peak.
function expand(track, rangeDb = 26) {
  let envelope = 0, peak = 0;
  for (const n of track) peak = Math.max(peak, Math.abs(n));
  const threshold = peak*10**(-rangeDb/20);
  for (let i=0;i<track.length;i++) {
    const level = Math.abs(track[i]);
    envelope = level > envelope ? .7*envelope + .3*level : .9993*envelope + .0007*level;
    const ratio = Math.min(1, envelope/threshold);
    track[i] *= ratio*ratio;
  }
}

// Low air swish for a sliding or leaping piece.
function resonator(hz, bandwidth) {
  const radius = Math.exp(-Math.PI * bandwidth / rate);
  const a = 2 * radius * Math.cos(2*Math.PI * hz / rate), b = radius * radius;
  let prev = 0, older = 0;
  return input => {
    const value = input * (1-radius) + a * prev - b * older;
    older = prev; prev = value;
    return value;
  };
}
function brush(track, start, length, weight, hz) {
  const texture = resonator(hz, hz*.65);
  layer(track,start,length,t => weight*texture(noise())*Math.sin(Math.PI*t/length)**1.5);
}
// Plucked strings for the closing flourish.
function pluck(track, start, hz, weight) {
  const delay = new Float32Array(Math.round(rate/hz-.5));
  for (let i=0;i<delay.length;i++) delay[i]=noise();
  layer(track,start,1.45,(t,i) => {
    const j=i%delay.length, current=delay[j];
    delay[j]=.996*(current+delay[(j+1)%delay.length])*.5;
    return weight*current*Math.min(1,t/.005)*Math.exp(-2.5*t);
  });
}

// Excerpt timings, in seconds from the start of each file.
const knock = [.034, .309, .579];                  // three knuckle raps on wood
const honk = [[.04,.70], [1.22,1.52], [2.11,2.72]]; // close Canada goose "ha-ronk" calls
const alarm = [[.43,.64], [5.31,5.53], [6.46,6.66]]; // distant, startled flock calls
function tap(track, start, variant, gain, speed) {
  clip(track, start, source.knocks, knock[variant], knock[variant]+.15, {gain, speed, fadeOut:.05, highpass:220});
}

const groups = {}, samples = [];
let offset = 0;
function record(name, duration, gain, compose, gate) {
  const track = new Float32Array(Math.round(rate*duration));
  compose(track);
  if (gate) expand(track, gate);
  let peak=0;
  for (const n of track) peak=Math.max(peak,Math.abs(n));
  for(let i=0;i<track.length;i++) track[i]=track[i]*gain/peak*Math.min(1,(track.length-i)/320);
  (groups[name] ??= []).push([offset/rate,track.length/rate]);
  samples.push(track);
  offset+=track.length;
}
for (let i=0;i<3;i++) {
  // A goose waddles forward: a wooden tap, then an honk from the bird itself.
  record('geese',.84,.6,track=>{
    tap(track,0,i,1,1.85+.12*i);
    clip(track,.045,source.honks,...honk[i],{gain:.75,fadeOut:.06});
  }, 34);
  // The fox moves: one short, punchy bark.
  record('fox',.3,.5,track=>{
    const bark = source.barks[i];
    clip(track,0,bark,0,bark.length/rate,{gain:1,fadeIn:.006,fadeOut:.08});
  }, 30);
  // A capture: lunge, thump, and the flock calls out in alarm.
  record('capture',.86,.66,track=>{
    brush(track,0,.14,.9,700);
    tap(track,.11,i,1,1.15+.08*i);
    clip(track,.17,source.flock,...alarm[i],{gain:1.4,fadeOut:.05});
    tap(track,.27,(i+1)%3,.35,2.1);
    brush(track,.3,.2,.25,1500);
  });
}
// The flock wins: a full chorus of geese over a rising major arpeggio.
record('flockWin',3.2,.6,track=>{
  clip(track,0,source.flock,.08,3.2,{gain:.9,fadeIn:.25,fadeOut:.9});
  [392,494,587,784].forEach((hz,i)=>pluck(track,.35+.12*i,hz,.32));
  pluck(track,.71,196,.38);
});
// The fox wins: two barks, answered by a falling minor figure.
record('foxWin',2.6,.58,track=>{
  source.winBarks.forEach((bark,k)=>clip(track,.42*k,bark,0,bark.length/rate,{gain:1,fadeOut:.08}));
  [659,494,392,330].forEach((hz,i)=>pluck(track,.8+.13*i,hz,.24));
  pluck(track,1.19,165,.3);
});

const wav=Buffer.alloc(44+offset*2);
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8);
wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);
wav.writeUInt32LE(rate,24);wav.writeUInt32LE(rate*2,28);
wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write('data',36);
wav.writeUInt32LE(offset*2,40);
let index=44;
for (const track of samples) for (const sample of track) {
  wav.writeInt16LE(Math.round(32767*Math.max(-1,Math.min(1,sample))),index);index+=2;
}
writeFileSync('dist/fox-and-geese/sounds.wav',wav);
writeFileSync('dist/fox-and-geese/sounds.mjs','// Generated by scripts/render-fox-and-geese-audio.mjs\nexport const cues = '+JSON.stringify(groups,null,2)+';\n');
