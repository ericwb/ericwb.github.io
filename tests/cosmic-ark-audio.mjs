import assert from "node:assert/strict";
import { warpWave, SpaceAudio } from "../dist/cosmic-ark/audio.mjs";
for (const rate of [44100, 48000]) {
  const [left, right] = warpWave(rate);
  assert.equal(left.length, Math.ceil(rate * 2.8));
  assert.equal(right.length, left.length);
  assert(left.every(Number.isFinite));
  assert(right.every(Number.isFinite));
  assert(left.every((v) => Math.abs(v) <= 0.48001));
  assert(right.every((v) => Math.abs(v) <= 0.48001));
  const rms = (a, b) =>
    Math.sqrt(
      left.slice(a * rate, b * rate).reduce((sum, v) => sum + v * v, 0) /
        ((b - a) * rate),
    );
  assert(
    rms(0.47, 0.72) > rms(0.1, 0.35) * 3,
    "Jump impact must stand out from the charge",
  );
  assert.equal(left.at(-1), 0);
  assert.equal(right.at(-1), 0);
  assert(
    left.some((v, i) => v !== right[i]),
    "Echo should spread across stereo channels",
  );
}
const sound = new SpaceAudio();
sound.enabled = false;
sound.warp();
sound.enabled = true;
sound.warp();
sound.ctx = { state: "suspended" };
sound.warp();
console.log(
  "PASS: stereo warp waveform, bounded output, distinct jump transient, trailing silence and mute/suspend guards",
);
