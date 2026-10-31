// Continuous two-leg gait. A support foot moves backward relative to the body
// at exactly the body's travel speed, then swings forward with low clearance.
import { MOTION } from "./motion.mjs?v=planted-gait";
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
function rawPoint(f, [x, y]) {
  return [f.x + (x - 250) * 0.4 + f.ax, f.y + (y - 465) * 0.4 + f.ay];
}
function bone(c, image, f, polygon, from, to, a, b) {
  const s = rawPoint(f, from),
    e = rawPoint(f, to),
    sx = e[0] - s[0],
    sy = e[1] - s[1],
    sl = Math.hypot(sx, sy),
    dx = b[0] - a[0],
    dy = b[1] - a[1],
    dl = Math.hypot(dx, dy),
    along = dl / sl;
  const ux = sx / sl,
    uy = sy / sl,
    vx = dx / dl,
    vy = dy / dl;
  const m = [
    along * vx * ux + vy * uy,
    along * vy * ux - vx * uy,
    along * vx * uy - vy * ux,
    along * vy * uy + vx * ux,
  ];
  const tx = a[0] - m[0] * s[0] - m[2] * s[1],
    ty = a[1] - m[1] * s[0] - m[3] * s[1];
  c.save();
  c.beginPath();
  polygon.forEach((p, i) => {
    const q = rawPoint(f, p),
      x = m[0] * q[0] + m[2] * q[1] + tx,
      y = m[1] * q[0] + m[3] * q[1] + ty;
    i ? c.lineTo(x, y) : c.moveTo(x, y);
  });
  c.closePath();
  c.clip();
  c.transform(...m, tx, ty);
  c.drawImage(image, f.x, f.y, f.w, f.h, f.x, f.y, f.w, f.h);
  c.restore();
}
export function drawWalkingLegs(c, image, row, distance, blend, scale) {
  const f = MOTION.frames[row][0],
    boot = MOTION.frames[row][2],
    pose = gaitPose(distance, blend);
  c.save();
  c.scale(scale, scale);
  for (let i = 0; i < 2; i++) {
    const l = pose.legs[i];
    c.save();
    c.lineCap = "round";
    c.lineJoin = "round";
    c.strokeStyle = row ? "#8d2028" : "#154e7a";
    c.lineWidth = 18;
    c.beginPath();
    c.moveTo(...l.hip);
    c.lineTo(...l.knee);
    c.lineTo(...l.ankle);
    c.stroke();
    c.restore();
    // A registered, flat-soled boot moves as a rigid piece, independent of shin rotation.
    const ox = boot.x + (1012 - 1047) * 0.4 + boot.ax,
      oy = boot.y + (390 - 465) * 0.4 + boot.ay;
    c.save();
    c.translate(l.ankle[0] - ox, l.ankle[1] - oy);
    c.beginPath();
    c.rect(
      boot.x + (976 - 1047) * 0.4 + boot.ax,
      boot.y + (378 - 465) * 0.4 + boot.ay,
      43,
      36,
    );
    c.clip();
    c.drawImage(
      image,
      boot.x,
      boot.y,
      boot.w,
      boot.h,
      boot.x,
      boot.y,
      boot.w,
      boot.h,
    );
    c.restore();
    if (!i) {
      bone(
        c,
        image,
        f,
        [
          [128, 308],
          [178, 338],
          [132, 381],
          [100, 397],
          [78, 370],
        ],
        [150, 330],
        [109, 383],
        l.knee,
        l.ankle,
      );
      bone(
        c,
        image,
        f,
        [
          [190, 235],
          [235, 245],
          [190, 315],
          [164, 353],
          [117, 324],
          [174, 280],
        ],
        [215, 252],
        [150, 330],
        l.hip,
        l.knee,
      );
    } else {
      bone(
        c,
        image,
        f,
        [
          [273, 309],
          [325, 308],
          [350, 381],
          [305, 400],
          [288, 357],
        ],
        [298, 324],
        [329, 382],
        l.knee,
        l.ankle,
      );
      bone(
        c,
        image,
        f,
        [
          [218, 230],
          [273, 240],
          [324, 302],
          [330, 340],
          [278, 344],
          [245, 298],
        ],
        [249, 252],
        [298, 324],
        l.hip,
        l.knee,
      );
    }
  }
  c.restore();
  return pose.bob * scale;
}
