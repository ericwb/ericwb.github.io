import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SpaceAudio } from "../dist/cosmic-ark/audio.mjs";
const mp3 = readFileSync(
  new URL("../dist/cosmic-ark/assets/warp-whoosh.mp3", import.meta.url),
);
assert(mp3.length > 10000, "Selected warp MP3 must be bundled");
let loads = 0,
  decodes = 0,
  starts = 0,
  used;
globalThis.fetch = async (url) => {
  assert(url.pathname.endsWith("/assets/warp-whoosh.mp3"));
  loads++;
  return {
    ok: true,
    arrayBuffer: async () =>
      mp3.buffer.slice(mp3.byteOffset, mp3.byteOffset + mp3.byteLength),
  };
};
const buffer = { duration: 3 };
const sound = new SpaceAudio();
sound.ctx = {
  state: "running",
  destination: {},
  decodeAudioData: async (bytes) => {
    assert(bytes.byteLength === mp3.length);
    decodes++;
    return buffer;
  },
  createGain: () => ({ gain: {}, connect() {}, disconnect() {} }),
  createBufferSource: () => ({
    connect() {},
    start() {
      starts++;
      used = this.buffer;
    },
    disconnect() {},
  }),
};
await sound.loadWarp();
await sound.warp();
await sound.warp();
assert.equal(loads, 1);
assert.equal(decodes, 1);
assert.equal(starts, 2);
assert.equal(used, buffer, "Warp must play the recorded asset");
sound.enabled = false;
await sound.warp();
assert.equal(starts, 2);
sound.enabled = true;
sound.ctx.state = "suspended";
await sound.warp();
assert.equal(starts, 2);
console.log(
  "PASS: bundled warp recording, decoding and cache reuse, sample playback, mute and pause guards",
);

// Both laser events play their own bundled recordings without an oscillator fallback.
const sampleBytes = new Map(),
  sampleBuffers = new Map();
for (const name of [
  "ark-laser",
  "surface-laser",
  "meteor-pop",
  "meteor-explosion",
]) {
  const bytes = readFileSync(
    new URL(`../dist/cosmic-ark/assets/${name}.wav`, import.meta.url),
  );
  assert.equal(bytes.toString("ascii", 0, 4), "RIFF");
  assert.equal(bytes.toString("ascii", 8, 12), "WAVE");
  sampleBytes.set(name, bytes);
  sampleBuffers.set(bytes.length, { name });
}
let laserFetches = 0;
const played = [];
globalThis.fetch = async (url) => {
  const name = url.pathname.split("/").at(-1).replace(".wav", "");
  const bytes = sampleBytes.get(name);
  assert(bytes);
  laserFetches++;
  return {
    ok: true,
    arrayBuffer: async () =>
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  };
};
const lasers = new SpaceAudio();
lasers.ctx = {
  state: "running",
  currentTime: 0,
  destination: {},
  decodeAudioData: async (bytes) => sampleBuffers.get(bytes.byteLength),
  createGain: () => ({ gain: {}, connect() {}, disconnect() {} }),
  createBufferSource: () => ({
    connect() {},
    disconnect() {},
    start() {
      played.push(this.buffer.name);
    },
  }),
};
await lasers.loadEffects();
lasers.play("shot");
lasers.play("laser");
lasers.play("break");
lasers.play("arkHit");
assert.deepEqual(played, [
  "ark-laser",
  "surface-laser",
  "meteor-pop",
  "meteor-explosion",
]);
await lasers.loadEffects();
assert.equal(laserFetches, 4, "Laser samples should be cached");
lasers.enabled = false;
await lasers.playEffect("shot");
lasers.enabled = true;
lasers.ctx.state = "suspended";
await lasers.playEffect("laser");
assert.equal(played.length, 4);
console.log(
  "PASS: separate bundled laser and meteor explosion effects, event routing, preload caching and mute/pause guards",
);
