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
