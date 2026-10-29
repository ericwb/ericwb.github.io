import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SpaceAudio } from "../dist/cosmic-ark/audio.mjs";
const wav = readFileSync(
  new URL("../dist/cosmic-ark/assets/warp-engage.wav", import.meta.url),
);
assert.equal(wav.toString("ascii", 0, 4), "RIFF");
assert.equal(wav.toString("ascii", 8, 12), "WAVE");
assert(wav.length > 100000, "Recorded warp audio must be bundled");
let loads = 0,
  decodes = 0,
  starts = 0,
  used;
globalThis.fetch = async (url) => {
  assert(url.pathname.endsWith("/assets/warp-engage.wav"));
  loads++;
  return {
    ok: true,
    arrayBuffer: async () =>
      wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength),
  };
};
const buffer = { duration: 3 };
const sound = new SpaceAudio();
sound.ctx = {
  state: "running",
  destination: {},
  decodeAudioData: async (bytes) => {
    assert(bytes.byteLength === wav.length);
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
