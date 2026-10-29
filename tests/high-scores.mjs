import assert from "node:assert/strict";
import { highScore } from "../dist/high-scores.mjs";
const data = new Map(),
  writes = [];
globalThis.localStorage = {
  getItem: (key) => data.get(key) ?? null,
  setItem(key, value) {
    data.set(key, value);
    writes.push([key, value]);
  },
};
for (const key of [
  "fishing-derby-best",
  "cosmic-ark-best",
  "flightmare-best",
]) {
  let shown;
  const score = highScore(key, (value) => (shown = value));
  assert.equal(shown, 0);
  assert(score.submit(42));
  assert.equal(data.get(key), "42");
  assert.equal(
    highScore(key).value,
    42,
    "Record survives a new game/page instance",
  );
  const count = writes.length;
  assert(!score.submit(12));
  assert.equal(
    writes.length,
    count,
    "Lower scores must not trigger storage writes",
  );
  assert.equal(shown, 42);
  const stale = highScore(key);
  data.set(key, "100");
  stale.submit(60);
  assert.equal(
    data.get(key),
    "100",
    "Older tabs must not lower a newer record",
  );
}
data.set("invalid", "Infinity");
assert.equal(highScore("invalid").value, 0);
assert(!highScore("invalid").submit(NaN));
assert(!highScore("invalid").submit(-5));
const preserved = new Map([
  ["pond-best", "15"],
  ["sopwith-best", "900"],
  ["zaxxon-best", "4000"],
  ["derby-best", "2500"],
]);
for (const [k, v] of preserved) data.set(k, v);
highScore("cosmic-ark-best").submit(1000);
for (const [k, v] of preserved) assert.equal(data.get(k), v);
globalThis.localStorage = {
  getItem() {
    throw new Error("Storage blocked");
  },
  setItem() {
    throw new Error("Storage full");
  },
};
const blocked = highScore("blocked");
assert(blocked.submit(20));
assert.equal(blocked.value, 20, "Storage failures must not stop gameplay");
console.log(
  "PASS: persistent game records, monotonic saves, isolation, stale tabs, invalid data and unavailable storage",
);
