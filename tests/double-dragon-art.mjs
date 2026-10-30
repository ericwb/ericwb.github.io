import assert from "node:assert/strict";
import {
  createGame,
  spawnEnemy,
  step,
  MISSIONS,
} from "../dist/double-dragon/model.mjs";
import {
  render,
  drawFighter,
  pose,
  setAssets,
} from "../dist/double-dragon/art.mjs";
import { ATLAS } from "../dist/double-dragon/atlas.mjs";
const assets = Object.fromEntries(
  ["fighters", "companions", "stages"].map((name) => [name, { name }]),
);
setAssets(assets);
function canvas() {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [],
    images = [],
    segments = [],
    clips = [];
  let start;
  const point = (x, y) => [
    m[0] * x + m[2] * y + m[4],
    m[1] * x + m[3] * y + m[5],
  ];
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      save() {
        stack.push([...m]);
      },
      restore() {
        assert(stack.length);
        m = stack.pop();
      },
      translate(x, y) {
        m[4] += m[0] * x + m[2] * y;
        m[5] += m[1] * x + m[3] * y;
      },
      scale(x, y) {
        m[0] *= x;
        m[1] *= x;
        m[2] *= y;
        m[3] *= y;
      },
      rotate(a) {
        const [aa, b, c, d] = m,
          co = Math.cos(a),
          si = Math.sin(a);
        m[0] = aa * co + c * si;
        m[1] = b * co + d * si;
        m[2] = c * co - aa * si;
        m[3] = d * co - b * si;
      },
      drawImage(image, ...args) {
        images.push({
          image,
          args,
          m: [...m],
          origin: point(args[4], args[5]),
        });
      },
      beginPath() {
        start = null;
      },
      moveTo(x, y) {
        start = point(x, y);
      },
      lineTo(x, y) {
        const end = point(x, y);
        if (start) segments.push([start, end]);
        start = end;
      },
      rect(...args) {
        clips.push(args);
      },
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
    },
    { get: (o, k) => o[k] ?? (() => {}) },
  );
  return {
    ctx,
    images,
    segments,
    clips,
    balanced: () => assert.equal(stack.length, 0),
  };
}
function scene(camera) {
  const g = createGame();
  g.camera = camera;
  g.noticeTime = 0;
  const c = canvas();
  render(c.ctx, g);
  c.balanced();
  return c.images.filter((i) => i.image === assets.stages);
}
const before = scene(0)[0],
  after = scene(320)[0];
assert.equal(
  after.origin[0] - before.origin[0],
  -320,
  "Pavement must scroll exactly with world objects",
);
for (let camera = 0; camera <= 2400; camera += 120) {
  const panels = scene(camera)
    .map((i) => {
      const x = i.origin[0],
        width = i.args[6] * i.m[0];
      return [Math.min(x, x + width), Math.max(x, x + width)];
    })
    .sort((a, b) => a[0] - b[0]);
  let end = 0;
  for (const [left, right] of panels) {
    assert(left <= end, "Backdrop must have no gaps");
    end = Math.max(end, right);
  }
  assert(end >= 1200, "Backdrop must cover the right edge");
}
function distance(p, [a, b]) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    t = Math.max(
      0,
      Math.min(
        1,
        ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1),
      ),
    );
  return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dy * t);
}
for (const kind of ["billy", "jimmy", "punk", "linda"])
  for (const dir of [-1, 1])
    for (let frame = 0; frame < 9; frame++) {
      const g = createGame({ mode: "coop" }),
        a =
          kind === "billy"
            ? g.players[0]
            : kind === "jimmy"
              ? g.players[1]
              : spawnEnemy(g, kind, 400, 635);
      Object.assign(a, {
        x: 400,
        y: 635,
        invuln: 0,
        dir,
        weapon: { kind: kind === "linda" ? "whip" : "bat", uses: 3 },
      });
      if (frame === 1 || frame === 2) {
        a.moving = true;
        a.walk = frame === 1 ? 0.01 : 0.15;
      }
      if (frame === 3 || frame === 4)
        a.action = {
          kind: "bat",
          age: frame === 3 ? 0.06 : 0.3,
          duration: 0.58,
        };
      if (frame === 5 || frame === 6)
        a.action = {
          kind: "kick",
          age: frame === 5 ? 0.06 : 0.3,
          duration: 0.55,
        };
      if (frame === 7) a.h = 40;
      if (frame === 8) a.stun = 0.2;
      assert.equal(pose(a), frame);
      const c = canvas();
      drawFighter(c.ctx, a, g);
      c.balanced();
      const image = c.images[0],
        s = kind === "jimmy" ? "companions" : "fighters",
        row =
          kind === "jimmy" ? 0 : kind === "linda" ? 2 : kind === "punk" ? 1 : 0,
        f = ATLAS[s].frames[row][frame],
        scale = image.args[6] / f.w;
      const hand = [
        image.origin[0] + dir * f.hx * scale,
        image.origin[1] + f.hy * scale,
      ];
      assert(
        c.segments.some((segment) => distance(hand, segment) < 1),
        `${kind} ${dir} frame ${frame}: weapon grip must meet the illustrated hand`,
      );
    }
for (const row of ATLAS.fighters.frames)
  assert(
    row[9].h < 65,
    "Knockdown crop must exclude fragments from the adjacent standing pose",
  );
{
  const g = createGame(),
    p = g.players[0];
  g.mission = 1;
  g.wave = 2;
  g.camera = 1500;
  const pit = { x: 1980, y: 675, w: 150, d: 68 };
  g.hazards = [pit];
  Object.assign(p, { x: 1980, y: 675, invuln: 0 });
  step(g, 1 / 120);
  assert(p.fallPit);
  assert.equal(p.health, 0);
  assert.equal(
    pose(p),
    7,
    "A hole fall must use an airborne pose, not the collapsed sprite",
  );
  const x = p.x;
  const c = canvas();
  drawFighter(c.ctx, p, g);
  assert(
    c.clips.some((r) => r[3] === pit.y - pit.d / 2),
    "Pit rim must clip the sinking body",
  );
  for (let t = 0; t < 1.2; t += 1 / 120) step(g, 1 / 120);
  assert.equal(p.x, x, "Falling body must stay over the hole");
  const hidden = canvas();
  drawFighter(hidden.ctx, p, g);
  assert.equal(
    hidden.images.length,
    0,
    "Fighter must stay below the hole until respawn",
  );
  for (let t = 0; t < 1.8; t += 1 / 120) step(g, 1 / 120);
  assert.equal(p.fallPit, null);
  assert.equal(p.health, 100);
  assert.equal(p.lives, 2);
}
console.log(
  "PASS: world-speed scenery and continuous coverage, attached weapons across animation/facing, clean knockdown crops, airborne clipped hole falls, hidden body and respawn.",
);
