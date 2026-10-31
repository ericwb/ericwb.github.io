// Continuous two-leg gait. A support foot moves backward relative to the body
// at exactly the body's travel speed, then swings forward with low clearance.
const TAU = Math.PI * 2;
export function gaitPose(distance, blend = 1) {
  const phase = (((distance / 140) % 1) + 1) % 1,
    bob = Math.cos(phase * TAU * 2) * 1.2 * blend;
  const legs = [0, 0.5].map((offset, i) => {
    const t = (phase + offset) % 1,
      stance = t < 0.6,
      u = stance ? t / 0.6 : (t - 0.6) / 0.4;
    const travel = stance
      ? 42 - 84 * u
      : -42 + 84 * (u * u * (3 - 2 * u)) - 56 * (2 * u * u * u - 3 * u * u + u);
    const lift = stance ? 0 : Math.sin(Math.PI * u) ** 2 * 11;
    const foot = [travel * blend + (i ? 12 : -12) * (1 - blend), -lift * blend];
    const hip = [i ? 4 : -5, -100 + bob],
      ankle = [foot[0], foot[1] - 25],
      dx = ankle[0] - hip[0],
      dy = ankle[1] - hip[1],
      d = Math.hypot(dx, dy);
    const bend = 6 + (stance ? 0 : Math.sin(Math.PI * u) ** 2 * 8);
    const knee = [
      (hip[0] + ankle[0]) / 2 + (dy / d) * bend,
      (hip[1] + ankle[1]) / 2 - (dx / d) * bend,
    ];
    return { hip, knee, ankle, foot, stance };
  });
  return { legs, bob };
}
// Deform the lower half of the SAME sprite used for the torso. The pelvis
// remains one rigid piece; separate leg motion begins below the crotch.
// No independent thigh cutouts or artwork from a different pose are composited.
export function walkingMesh(distance, blend = 1, carrying = false) {
  const pose = gaitPose(distance, 1);
  const roots = carrying
    ? [
        [
          [-33, -82],
          [-1, -74],
        ],
        [
          [-1, -74],
          [18, -82],
        ],
      ]
    : [
        [
          [-36, -84],
          [-2, -74],
        ],
        [
          [-2, -74],
          [18, -84],
        ],
      ];
  const knees = [
    [
      [-51, -49],
      [-20, -40],
    ],
    [
      [12, -58],
      [43, -52],
    ],
  ];
  const ankles = [
    [
      [-61, -31],
      [-27, -23],
    ],
    [
      [12, -31],
      [46, -29],
    ],
  ];
  const soles = [
    [
      [-80, 10],
      [0, 10],
    ],
    [
      [0, 10],
      [80, 10],
    ],
  ];
  return roots.map((root, i) => {
    const source = [root, knees[i], ankles[i], soles[i]],
      hip = [(root[0][0] + root[1][0]) / 2, (root[0][1] + root[1][1]) / 2],
      ankle = [
        (ankles[i][0][0] + ankles[i][1][0]) / 2,
        (ankles[i][0][1] + ankles[i][1][1]) / 2,
      ],
      dx = (pose.legs[i].foot[0] - ankle[0]) * blend,
      dy = pose.legs[i].foot[1] * blend,
      targetAnkle = [ankle[0] + dx, ankle[1] + dy],
      originalKnee = [
        (knees[i][0][0] + knees[i][1][0]) / 2,
        (knees[i][0][1] + knees[i][1][1]) / 2,
      ],
      knee = [
        originalKnee[0] * (1 - blend) +
          ((hip[0] + targetAnkle[0]) / 2 + 5) * blend,
        originalKnee[1] * (1 - blend) + ((hip[1] + targetAnkle[1]) / 2) * blend,
      ],
      angle =
        Math.atan2(targetAnkle[1] - hip[1], targetAnkle[0] - hip[0]) -
        Math.atan2(ankle[1] - hip[1], ankle[0] - hip[0]);
    return {
      source,
      target: [
        root,
        knees[i].map(([x, y]) => [
          knee[0] +
            (x - originalKnee[0]) * Math.cos(angle) -
            (y - originalKnee[1]) * Math.sin(angle),
          knee[1] +
            (x - originalKnee[0]) * Math.sin(angle) +
            (y - originalKnee[1]) * Math.cos(angle),
        ]),
        ankles[i].map(([x, y]) => [x + dx, y + dy]),
        soles[i].map(([x, y]) => [x + dx, y + dy]),
      ],
    };
  });
}
function triangle(c, image, f, scale, source, target) {
  const [a, b, d] = source,
    [u, v, w] = target,
    sx = b[0] - a[0],
    sy = b[1] - a[1],
    tx = d[0] - a[0],
    ty = d[1] - a[1],
    det = sx * ty - tx * sy,
    vx = v[0] - u[0],
    vy = v[1] - u[1],
    wx = w[0] - u[0],
    wy = w[1] - u[1],
    aa = (vx * ty - wx * sy) / det,
    bb = (vy * ty - wy * sy) / det,
    cc = (wx * sx - vx * tx) / det,
    dd = (wy * sx - vy * tx) / det;
  c.save();
  c.beginPath();
  // Small overlap avoids antialiasing cracks along shared triangle edges.
  const cx = (u[0] + v[0] + w[0]) / 3,
    cy = (u[1] + v[1] + w[1]) / 3;
  target.forEach(([x, y], i) => {
    const length = Math.hypot(x - cx, y - cy),
      px = x + ((x - cx) / length) * 0.35,
      py = y + ((y - cy) / length) * 0.35;
    i ? c.lineTo(px, py) : c.moveTo(px, py);
  });
  c.closePath();
  c.clip();
  c.transform(
    aa,
    bb,
    cc,
    dd,
    u[0] - aa * a[0] - cc * a[1],
    u[1] - bb * a[0] - dd * a[1],
  );
  c.drawImage(
    image,
    f.x,
    f.y,
    f.w,
    f.h,
    -f.ax * scale,
    -f.ay * scale,
    f.w * scale,
    f.h * scale,
  );
  c.restore();
}
export function drawWalkingBody(
  c,
  image,
  f,
  spriteScale,
  depth,
  distance,
  blend,
  carrying,
) {
  const mesh = walkingMesh(distance, blend, carrying),
    // All points are in the same 174px character coordinate space.
    localScale = spriteScale / depth;
  c.save();
  c.scale(depth, depth);
  for (let leg = 0; leg < 2; leg++) {
    for (let row = 0; row < 3; row++) {
      const { source: ss, target: tt } = mesh[leg],
        source = [ss[row][0], ss[row][1], ss[row + 1][1], ss[row + 1][0]],
        target = [tt[row][0], tt[row][1], tt[row + 1][1], tt[row + 1][0]];
      for (const indices of [
        [0, 1, 2],
        [0, 2, 3],
      ])
        triangle(
          c,
          image,
          f,
          localScale,
          indices.map((i) => source[i]),
          indices.map((i) => target[i]),
        );
    }
  }
  // Shared boundary with both thighs: the pelvis is never cut off horizontally.
  const left = mesh[0].source[0],
    right = mesh[1].source[0];
  c.save();
  c.beginPath();
  c.moveTo(-150, -250);
  c.lineTo(150, -250);
  c.lineTo(150, right[1][1]);
  c.lineTo(...right[1]);
  c.lineTo(...right[0]);
  c.lineTo(...left[0]);
  c.lineTo(-150, left[0][1]);
  c.closePath();
  c.clip();
  c.drawImage(
    image,
    f.x,
    f.y,
    f.w,
    f.h,
    -f.ax * localScale,
    -f.ay * localScale,
    f.w * localScale,
    f.h * localScale,
  );
  c.restore();
  c.restore();
}
