// The paratroopers of Last Battery: one soldier modeled on a small skeleton and posed
// for every state. Poses use game units with y down and the hips near the origin (angles:
// 0 straight down, PI straight up, positive leans forward, +x); the model is built three
// times larger with y up. The camouflage is fixed to each limb, so it moves with him.
import { Model, lin, mix, ss, noise, fbm } from "./render.mjs";

const K = 3;
export const FRAMES = { walk: 12, fall: 8, hang: 8, cut: 6, throw: 6, prone: 1 };

// Frames sit in a grid of COLUMNS, in the order of FRAMES.
export const COLUMNS = 8;

export function pose(kind, i) {
  const n = FRAMES[kind],
    q = (i / n) * 2 * Math.PI;
  if (kind === "hang") {
    const s = Math.sin(q);
    return {
      hip: [0, 0],
      lean: -0.04,
      legs: [
        [0.24 + 0.07 * s, 0.02 - 0.05 * s],
        [0.08 - 0.07 * s, -0.16 + 0.09 * s],
      ],
      arms: [
        [-2.3, -3.45],
        [2.2, 3.5],
      ],
      gear: "jump",
    };
  }
  if (kind === "fall") {
    const f = Math.sin(q),
      h = Math.cos(q);
    return {
      hip: [0, 0],
      lean: 0.12,
      legs: [
        [-0.35 + f * 0.25, -1.0 + h * 0.15],
        [0.6 - f * 0.3, -0.25 - h * 0.2],
      ],
      arms: [
        [-2.1 - f * 0.3, -2.6 + h * 0.2],
        [2.2 + f * 0.35, 2.7 - h * 0.25],
      ],
      gear: "jump",
    };
  }
  if (kind === "prone")
    return {
      hip: [0, 8.9],
      lean: 1.42,
      legs: [
        [-1.46, -1.62],
        [-1.36, -1.7],
      ],
      arms: [
        [0.62, 1.72],
        [0.12, 1.75],
      ],
      head: 0.12,
      gear: "aim",
    };
  if (kind === "cut") {
    const snip = Math.sin(q) * 0.18;
    return {
      hip: [0, 5.2],
      lean: 0.55,
      legs: [
        [0.25, -1.45],
        [1.5, 0.05],
      ],
      arms: [
        [1.35 + snip, 1.75 - snip],
        [1.2 - snip, 1.6 + snip],
      ],
      gear: "sling",
      cutters: true,
    };
  }
  if (kind === "throw") {
    const w = i / (n - 1);
    return {
      hip: [0, 1.5 - 1.5 * w],
      lean: -0.12 * w,
      legs: [
        [-0.35, -0.2],
        [0.45, 0.2 - 0.5 * (1 - w)],
      ],
      arms: [
        [1.95, 1.75],
        [Math.PI + 0.35 + 0.45 * w, Math.PI + 0.1 + 0.6 * w],
      ],
      gear: "sling",
      grenade: true,
    };
  }
  const step = (a) => {
    const thigh = 0.42 * Math.sin(a),
      swing = Math.cos(a) > 0 ? 0.75 * Math.cos(a) : 0.08;
    return [thigh, thigh - swing];
  };
  return {
    hip: [0, -0.4 * Math.abs(Math.cos(q))],
    lean: 0.14,
    legs: [step(q + Math.PI), step(q)],
    arms: [
      [0.95, 1.95],
      [0.15, 1.75],
    ],
    gear: "carry",
  };
}

// Vectors, and a frame: origin plus three axes that a part is built in.
const add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k),
  dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  unit = (v) => v.map((c) => c / (Math.hypot(...v) || 1)),
  cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  at = (F, p) => [0, 1, 2].map((i) => F.o[i] + F.x[i] * p[0] + F.y[i] * p[1] + F.z[i] * p[2]);
// y runs along the bone from a to b, z stays toward the viewer.
function boneFrame(a, b) {
  const y = unit(add(b, a, -1)),
    z = unit(add([0, 0, 1], y, -y[2]));
  return { o: a, x: cross(y, z), y, z, length: Math.hypot(...add(b, a, -1)) };
}
const turned = (o, tilt) => ({ o, x: [Math.cos(tilt), -Math.sin(tilt), 0], y: [Math.sin(tilt), Math.cos(tilt), 0], z: [0, 0, 1] });
// Builds a grid in a frame; its material sees frame coordinates.
function part(m, F, P, mat, wrap = true) {
  m.grid(
    P.map((row) => row.map((p) => at(F, p))),
    (p, n) => {
      const d = add(p, F.o, -1);
      return mat([dot(d, F.x), dot(d, F.y), dot(d, F.z)], [dot(n, F.x), dot(n, F.y), dot(n, F.z)]);
    },
    wrap,
  );
}
const SEG = 28,
  ring = (y, rx, rz, cx = 0, cz = 0, sq = 2) =>
    Array.from({ length: SEG }, (_, j) => {
      const a = (j / SEG) * 2 * Math.PI,
        f = (v) => Math.sign(v) * Math.abs(v) ** (2 / sq);
      return [cx + rx * f(Math.cos(a)), y, cz + rz * f(Math.sin(a))];
    });
// A limb: radii [t, rx, rz] along a bone, with rounded ends.
function limb(m, a, b, radii, mat) {
  const F = boneFrame(a, b),
    rows = [],
    L = F.length,
    [, r0, s0] = radii[0],
    [, r1, s1] = radii.at(-1);
  for (let k = 0; k < 5; k++) rows.push(ring(-Math.cos((k / 5) * (Math.PI / 2)) * r0, Math.max(0.02, r0 * Math.sin((k / 5) * (Math.PI / 2))), Math.max(0.02, s0 * Math.sin((k / 5) * (Math.PI / 2)))));
  for (let i = 0; i < radii.length - 1; i++)
    for (let k = 0; k < 5; k++) {
      const e = ss(0, 1, k / 5),
        v = radii[i].map((q, j) => q + (radii[i + 1][j] - q) * (j ? e : k / 5));
      rows.push(ring(v[0] * L, v[1], v[2]));
    }
  for (let k = 0; k <= 5; k++)
    rows.push(ring(L + Math.sin((k / 5) * (Math.PI / 2)) * r1, Math.max(0.02, r1 * Math.cos((k / 5) * (Math.PI / 2))), Math.max(0.02, s1 * Math.cos((k / 5) * (Math.PI / 2)))));
  part(m, F, rows, mat);
}
// A rounded block; higher `sq` is boxier.
function block(m, F, [cx, cy, cz], [rx, ry, rz], mat, sq = 4) {
  const f = (v) => Math.sign(v) * Math.abs(v) ** (2 / sq),
    rows = [];
  for (let k = 0; k <= 12; k++) {
    const t = (k / 12) * Math.PI,
      r = Math.max(0.01, f(Math.sin(t)));
    rows.push(ring(cy - ry * f(Math.cos(t)), rx * r, rz * r, cx, cz, sq));
  }
  part(m, F, rows, mat);
}

const cloth = (hexes, seed, k = 1) => {
  const [a, b, c] = hexes.map(lin);
  return (p) => {
    const f = fbm(p[0] * 0.16 + seed, p[1] * 0.13, p[2] * 0.16),
      g = fbm(p[0] * 0.17 + 9, p[1] * 0.15 + seed, p[2] * 0.17),
      fold = 0.8 + 0.4 * noise(p[0] * 0.2, p[1] * 0.55 + seed, p[2] * 0.2);
    let q = mix(a, b, ss(0.47, 0.53, f));
    q = mix(q, c, ss(0.57, 0.62, g));
    return { c: q.map((v) => v * fold * k), refl: 0.02, gloss: 0.1, bump: 0.14 };
  };
};
const plain = (hex, o = {}) => {
  const c = lin(hex);
  return (p) => ({ c: c.map((v) => v * (0.85 + 0.3 * fbm(p[0] * 0.4, p[1] * 0.4, p[2] * 0.4))), refl: 0.03, gloss: 0.2, bump: 0.05, ...o });
};
const CAMO = ["#707a48", "#8a7c52", "#434e2d"],
  WEB = plain("#5a5636"),
  STRAP = plain("#3d3c28"),
  PACK = plain("#66603d", { bump: 0.12 }),
  BOOT = plain("#231d18", { refl: 0.06, gloss: 0.45 }),
  SKIN = plain("#c08c68", { refl: 0.03, gloss: 0.3, bump: 0.03 }),
  STEEL = plain("#2b2d2e", { refl: 0.16, gloss: 0.6 }),
  WOOD = plain("#7a4a28", { refl: 0.05, gloss: 0.45 });

// A plain automatic rifle: stock, receiver, magazine, wooden fore-end, barrel, sight.
// Held at [x, y] (y up), pointing along `angle` (0 forward, positive up).
function rifle(m, [x, y, z], angle, k = 1) {
  const F = { o: [x, y, z], x: [Math.cos(angle), Math.sin(angle), 0], y: [-Math.sin(angle), Math.cos(angle), 0], z: [0, 0, 1] },
    s = (v) => v.map((q) => q * k);
  block(m, F, s([-15, -1.4, 0]), s([7, 2.2, 1.1]), WOOD, 5);
  block(m, F, s([-3, 0.2, 0]), s([7.5, 1.8, 1.2]), STEEL, 7);
  block(m, F, s([-7, -3.6, 0]), s([1.1, 2.6, 0.9]), WOOD, 4);
  block(m, F, s([1.4, -4.4, 0]), s([1.4, 3.6, 0.9]), STEEL, 6);
  block(m, F, s([9.5, 0.2, 0]), s([5.6, 1.5, 1.2]), WOOD, 5);
  m.tube(at(F, s([14, 0.4, 0])), at(F, s([27, 0.4, 0])), 0.72 * k, STEEL);
  m.tube(at(F, s([25, 0.4, 0])), at(F, s([25, 2.6, 0])), 0.4 * k, STEEL);
  return at(F, s([27, 0.4, 0]));
}

// The posed soldier. Returns the model and, when he aims, his rifle's muzzle.
export function soldier(kind, frame = 0) {
  const s = pose(kind, frame),
    m = new Model(),
    P = (x, y, z = 0) => [x * K, -y * K, z * K],
    along = ([x, y], a, l) => [x + Math.sin(a) * l, y + Math.cos(a) * l],
    up = Math.PI - s.lean,
    hip = s.hip,
    chest = along(hip, up, 8.6),
    neck = along(chest, up, 1.5),
    head = along(neck, Math.PI - (s.head ?? s.lean * 0.6), 2.3);

  // Legs, far then near: trousers bloused over laced boots.
  s.legs.forEach(([thigh, shin], i) => {
    const z = i ? 1.55 : -1.55,
      top = [hip[0], hip[1]],
      knee = along(top, thigh, 5.6),
      ankle = along(knee, shin, 4.6),
      pants = cloth(CAMO, 3 + i * 11, 0.95);
    limb(
      m,
      P(...top, z),
      P(...knee, z * 1.1),
      [
        [0, 5.6, 5.2],
        [0.5, 5, 4.8],
        [1, 4, 4],
      ],
      pants,
    );
    limb(
      m,
      P(...knee, z * 1.1),
      P(...ankle, z * 1.1),
      [
        [0, 4, 4],
        [0.35, 4.3, 4.1],
        [0.72, 3.7, 3.7],
        [0.8, 3, 3],
        [1, 2.9, 2.9],
      ],
      (p, n) => (p[1] > 10.6 ? BOOT(p, n) : pants(p, n)),
    );
    // The boot points forward from the ankle, square to the shin.
    const a = P(...ankle, z * 1.1),
      F = boneFrame(P(...knee, z * 1.1), a),
      foot = { o: a, x: F.x.map((v) => -v), y: F.y.map((v) => -v), z: F.z };
    block(m, foot, [2.2, -1.6, 0], [5.4, 2.1, 2.5], BOOT, 2.8);
    block(m, foot, [2.4, -3.4, 0], [5.6, 0.7, 2.7], plain("#120f0d"), 3.5);
    // Cargo pocket on the thigh.
    const T = boneFrame(P(...top, z), P(...knee, z * 1.1));
    block(m, T, [0, 10, i ? 4.4 : -4.4], [3, 3.4, 1.2], cloth(CAMO, 20 + i, 0.85), 5);
  });

  // Torso, straps and belt.
  const body = boneFrame(P(...hip), P(...chest)),
    shirt = cloth(CAMO, 1);
  limb(
    m,
    P(...hip),
    P(...chest),
    [
      [0, 5.6, 7.4],
      [0.25, 5.4, 7.2],
      [0.65, 6.6, 8.6],
      [0.92, 6, 9],
      [1, 5, 7],
    ],
    (p, n) => {
      const y = p[1],
        strap = Math.abs(Math.abs(p[2]) - (3.6 + (y - 12) * 0.09)) < 1 && y > 3,
        belt = y > 1.2 && y < 4;
      return belt || strap ? STRAP(p, n) : shirt(p, n);
    },
  );
  for (const z of [-5.4, 5.4]) block(m, body, [4.6, 1.6, z], [2.1, 3.1, 2.3], WEB, 5);
  // Canteen and cutters pouch on the near hip.
  block(m, body, [-1.6, 0.2, 7.6], [2.7, 3.4, 1.8], WEB, 3);
  // Pack with a rolled blanket over it.
  block(m, body, [-8.6, 14, 0], [3.8, 8, 6.6], PACK, 5);
  block(m, body, [-9.4, 9.6, 0], [4.4, 3, 5], plain("#57522f", { bump: 0.12 }), 5);
  m.tube(at(body, [-8.4, 23.4, -7.4]), at(body, [-8.4, 23.4, 7.4]), 2.6, plain("#7a7350"));
  if (s.gear === "jump") {
    // The reserve parachute across his chest and the harness to the risers.
    block(m, body, [8, 10.5, 0], [2.9, 4, 6], plain("#737a4b", { bump: 0.1 }), 5);
    block(m, body, [10.6, 10.5, 0], [0.5, 1, 1.6], plain("#b63b2a"), 4);
  }
  if (s.gear !== "aim" && s.gear !== "carry") rifle(m, at(body, [-13, 12, 3]), Math.PI / 2 - s.lean - 0.32, 0.92);

  // Head: neck, face, ear, nose, then the netted helmet and its strap.
  limb(
    m,
    P(...chest),
    P(...neck),
    [
      [0, 2.7, 2.7],
      [1, 2.5, 2.5],
    ],
    SKIN,
  );
  const H = turned(P(...head), s.head ?? s.lean * 0.6);
  block(
    m,
    H,
    [0.6, -1.2, 0],
    [4.4, 5.6, 3.8],
    (p, n) => {
      const r = SKIN(p, n);
      if (Math.abs(p[1] - 0.2) < 0.75 && p[0] > 2.6 && Math.abs(Math.abs(p[2]) - 1.8) < 0.9) r.c = lin("#1c1512");
      if (Math.abs(p[1] + 4) < 0.35 && p[0] > 3 && Math.abs(p[2]) < 1.4) r.c = r.c.map((v) => v * 0.45);
      // Strap down the cheek and round the chin.
      if ((Math.abs(p[0] - 0.4) < 0.6 && p[1] > -6) || (p[1] < -5.6 && p[0] < 3)) return STRAP(p, n);
      return r;
    },
    2.3,
  );
  block(m, H, [5, -1.6, 0], [0.9, 1.2, 0.8], SKIN, 2);
  const shell = Array.from({ length: 13 }, (_, k) => {
    const t = (k / 12) * 1.72,
      flare = ss(1.45, 1.72, t) * 0.9;
    return ring(1.2 + 6.1 * Math.cos(t), Math.max(0.02, 6.4 * Math.sin(t) + flare * 1.3), Math.max(0.02, 5.7 * Math.sin(t) + flare * 0.9), 0.1);
  });
  const paint = cloth(["#59613c", "#6d6443", "#3c4529"], 30);
  part(m, H, shell, (p, n) => {
    const r = paint(p, n),
      net = Math.min(Math.abs(((((p[0] + p[1]) % 2.4) + 2.4) % 2.4) - 1.2), Math.abs(((((p[0] - p[1] + p[2]) % 2.4) + 2.4) % 2.4) - 1.2));
    if (net < 0.22) r.c = r.c.map((v) => v * 0.55);
    if (p[1] > 0.7 && p[1] < 1.9) r.c = r.c.map((v) => v * 0.6);
    return r;
  });

  // Arms. Both hands close on the rifle when he carries or aims it.
  const twoHanded = s.gear === "carry" || s.gear === "aim",
    hands = s.arms.map(([upper, fore], i) => {
      const z = i ? 3.1 : -3.1,
        top = along(chest, s.lean, 0.7),
        elbow = along(top, upper, 4.4),
        hand = along(elbow, fore, 4),
        zh = s.gear === "jump" ? z * 0.8 : z * (twoHanded || s.cutters ? 0.35 : 1),
        sleeve = cloth(CAMO, 40 + i * 9);
      limb(
        m,
        P(...top, z),
        P(...elbow, z * 1.12),
        [
          [0, 4.1, 3.8],
          [0.5, 3.6, 3.5],
          [1, 3.1, 3.1],
        ],
        sleeve,
      );
      limb(
        m,
        P(...elbow, z * 1.12),
        P(...hand, zh),
        [
          [0, 3.1, 3.1],
          [0.45, 3, 3],
          [0.8, 2.4, 2.4],
          [0.84, 1.8, 1.8],
          [1, 1.7, 1.7],
        ],
        (p, n) => (p[1] > 9.6 ? SKIN(p, n) : sleeve(p, n)),
      );
      const F = boneFrame(P(...elbow, z * 1.12), P(...hand, zh));
      block(m, F, [0, 12.6, 0], [2.1, 2.3, 1.7], SKIN, 2.6);
      return P(...hand, zh);
    }),
    [far, near] = hands;
  let muzzle = null;
  if (s.gear === "aim") muzzle = rifle(m, [near[0] + 5, near[1] + 2.4, 0.6], 0.03);
  if (s.gear === "carry") {
    const angle = Math.atan2(far[1] - near[1], far[0] - near[0]);
    rifle(m, [near[0] + 6.5 * Math.cos(angle), near[1] + 6.5 * Math.sin(angle) + 1.6, (far[2] + near[2]) / 2], angle);
  }
  if (s.grenade) {
    const G = turned(near, 0);
    block(m, G, [0, 4.4, 0], [2.4, 3.1, 2.4], plain("#46512f", { refl: 0.08, gloss: 0.4 }), 2.3);
    m.tube(at(G, [0, 7, 0]), at(G, [0, 9, 0]), 1, STEEL);
    m.tube(at(G, [0.6, 9, 0]), at(G, [2.8, 4.6, 0]), 0.4, STEEL);
  }
  if (s.cutters) {
    // Long-handled wire cutters, a handle in each hand.
    const joint = [Math.max(far[0], near[0]) + 8, (far[1] + near[1]) / 2, 0];
    for (const h of hands) {
      m.tube([h[0], h[1], h[2]], joint, 0.75, plain("#8f2f24"));
      m.tube(joint, [joint[0] + 5, joint[1] - (h[1] - joint[1]) * 0.6 + (h === near ? 0.6 : -0.6), 0], 0.8, STEEL, 0.3);
    }
  }
  return { model: m, muzzle };
}
