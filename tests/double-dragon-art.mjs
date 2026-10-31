import { gaitPose, walkingMesh } from "../dist/double-dragon/gait.mjs";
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
  drawItem,
  pose,
  setAssets,
} from "../dist/double-dragon/art.mjs";
import { MOTION } from "../dist/double-dragon/motion.mjs";
import { ATLAS } from "../dist/double-dragon/atlas.mjs";
const assets = Object.fromEntries(
  ["fighters", "companions", "stages", "motion"].map((name) => [
    name,
    { name },
  ]),
);
setAssets(assets);
function canvas() {
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [],
    images = [],
    segments = [],
    clips = [],
    boxes = [];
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
      transform(a, b, c, d, e, f) {
        const [aa, bb, cc, dd, ee, ff] = m;
        m = [
          aa * a + cc * b,
          bb * a + dd * b,
          aa * c + cc * d,
          bb * c + dd * d,
          aa * e + cc * f + ee,
          bb * e + dd * f + ff,
        ];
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
      roundRect(x, y, w, h) {
        boxes.push([point(x, y), point(x + w, y + h)]);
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
    boxes,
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
      const image = c.images.findLast((i) => i.args[4] < 0 && i.args[2] !== 46),
        s = kind === "jimmy" ? "companions" : "fighters",
        row =
          kind === "jimmy" ? 0 : kind === "linda" ? 2 : kind === "punk" ? 1 : 0,
        f =
          image.image === assets.motion
            ? MOTION.frames
                .flat()
                .find((f) => f.x === image.args[0] && f.y === image.args[1])
            : ATLAS[s].frames[row].find(
                (f) => f.x === image.args[0] && f.y === image.args[1],
              ),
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

{
  const g = createGame(),
    p = g.players[0],
    x = p.x,
    itemX = g.items[0].x;
  for (let n = 0; n < 30; n++) step(g, 1 / 120, [{ x: 1 }]);
  assert(p.x > x);
  assert.equal(g.camera, p.x - x, "Camera must follow from the first step");
  assert.equal(
    g.items[0].x,
    itemX,
    "Ground objects must keep their world position",
  );
}
for (const row of MOTION.frames) {
  assert.equal(row.length, 8);
  assert.equal(
    new Set(row.map((f) => f.x + ":" + f.y)).size,
    8,
    "Walk/carry cycles require eight distinct source frames",
  );
}

for (const kind of ["billy", "jimmy"])
  for (const dir of [-1, 1])
    for (let phase = 0; phase < 8; phase++) {
      const g = createGame({ mode: "coop" }),
        p = g.players[kind === "jimmy" ? 1 : 0];
      Object.assign(p, {
        x: 400,
        y: 635,
        dir,
        invuln: 0,
        carry: 500,
        moving: true,
        walk: phase / 12 + 0.001,
      });
      g.items = [
        { id: 500, kind: "barrel", carriedBy: p.id, x: p.x, y: p.y, h: 90 },
      ];
      const c = canvas();
      drawFighter(c.ctx, p, g);
      assert.equal(
        c.images.at(-1).args[2],
        46,
        "Draw the carrier, then the hands overlapping the object",
      );
      assert(
        c.boxes.length > 0,
        "Carried barrel must be drawn with the carrier",
      );
      const headTop = c.images.findLast(
          (i) => i.args[4] < 0 && i.args[2] !== 46,
        ).origin[1],
        barrelTop = Math.min(...c.boxes.map((b) => Math.min(b[0][1], b[1][1])));
      assert(
        barrelTop > headTop + 30,
        "A carried object must stay below the face",
      );
      c.balanced();
    }
console.log(
  "PASS: immediate camera following, eight registered hero movement frames, waist-height two-hand carrying and clear faces across both players/facings.",
);

// Pickups must preserve the same geometry as their ground versions.
for (const kind of ["barrel", "crate", "rock"])
  for (const dir of [-1, 1]) {
    const g = createGame(),
      p = g.players[0];
    Object.assign(p, { carry: 500, dir, invuln: 0, h: 10 });
    const item = { id: 500, kind, x: 0, y: 0, h: 0, carriedBy: p.id };
    g.items = [item];
    const ground = canvas(),
      held = canvas();
    drawItem(ground.ctx, item, g);
    drawFighter(held.ctx, p, g);
    const lengths = (c) =>
      c.segments.map(([a, b]) => Math.hypot(a[0] - b[0], a[1] - b[1]));
    const a = lengths(ground),
      b = lengths(held);
    assert.equal(a.length, b.length);
    a.forEach((v, i) =>
      assert(
        Math.abs(v - b[i]) < 0.0001,
        kind + " must not shrink when picked up",
      ),
    );
    ground.boxes.forEach((box, i) => {
      for (let axis = 0; axis < 2; axis++)
        assert(
          Math.abs(
            Math.abs(box[1][axis] - box[0][axis]) -
              Math.abs(held.boxes[i][1][axis] - held.boxes[i][0][axis]),
          ) < 0.0001,
        );
    });
  }
console.log(
  "PASS: pickup geometry retains its full ground size in both facing directions.",
);

for (let leg = 0; leg < 2; leg++) {
  const offset = leg * 0.5,
    dist = (0.2 - offset + 1) * 140;
  const a = gaitPose(dist).legs[leg],
    b = gaitPose(dist + 1).legs[leg];
  assert(a.stance && b.stance);
  assert(
    Math.abs(a.foot[0] + dist - b.foot[0] - (dist + 1)) < 1e-8,
    "Planted feet must stay still in world coordinates",
  );
  assert(Math.abs(a.foot[1]) < 1e-8);
}
for (let d = 0; d < 140; d += 0.05) {
  const a = gaitPose(d),
    b = gaitPose(d + 0.05);
  a.legs.forEach((l, i) => {
    assert(l.foot[1] >= -11 && l.foot[1] <= 0);
    assert(
      Math.hypot(l.foot[0] - b.legs[i].foot[0], l.foot[1] - b.legs[i].foot[1]) <
        0.3,
      "Gait must stay continuous through toe-off, landing and the cycle seam",
    );
    assert(l.knee.every(Number.isFinite));
  });
}
console.log(
  "PASS: alternating planted feet, low swing clearance and continuous joint motion across complete gait cycles.",
);

// The torso and thighs share fixed pelvis vertices in every frame; starting,
// stopping, carrying and the crossing step must never pull those roots apart.
for (const carrying of [false, true])
  for (const blend of [0, 0.25, 0.5, 0.75, 1])
    for (let distance = 0; distance < 140; distance += 0.5) {
      const mesh = walkingMesh(distance, blend, carrying);
      assert.deepEqual(
        mesh[0].target[0][1],
        mesh[1].target[0][0],
        "Both thighs must share the same crotch attachment",
      );
      for (const leg of mesh) {
        assert.deepEqual(
          leg.target[0],
          leg.source[0],
          "Thigh roots must stay attached to the original pelvis",
        );
        assert(leg.target.flat(2).every(Number.isFinite));
        if (!blend)
          assert.deepEqual(
            leg.target,
            leg.source,
            "Standing must preserve the complete original body geometry",
          );
        const bootShift = leg.target[2][0].map(
          (v, i) => v - leg.source[2][0][i],
        );
        for (const row of [2, 3])
          for (const side of [0, 1])
            for (let axis = 0; axis < 2; axis++)
              assert(
                Math.abs(
                  leg.target[row][side][axis] -
                    leg.source[row][side][axis] -
                    bootShift[axis],
                ) < 1e-8,
                "Boots must move rigidly without separating from the ankle",
              );
      }
    }
console.log(
  "PASS: fixed shared pelvis, continuous thigh attachment, intact standing body and rigid boots.",
);
