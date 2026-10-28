import {
  W,
  H,
  ARENA,
  TRACK,
  clamp,
  dimensions,
  trackPoint,
  figurePoint,
  player,
  isRace,
  EVENTS,
} from "./model.mjs?v=uneven-tire-wall";
const TAU = Math.PI * 2;
// Animated heat field, viewed straight down into the engine fire.
const fireFrames = new Map();
function fireNoise(x, y) {
  const hash = (a, b) => {
    let n = Math.imul(a, 374761393) ^ Math.imul(b, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const ix = Math.floor(x),
    iy = Math.floor(y),
    u = x - ix,
    v = y - iy,
    s = u * u * (3 - 2 * u),
    t = v * v * (3 - 2 * v);
  return (
    (hash(ix, iy) * (1 - s) + hash(ix + 1, iy) * s) * (1 - t) +
    (hash(ix, iy + 1) * (1 - s) + hash(ix + 1, iy + 1) * s) * t
  );
}
function engineFire(c, time, id) {
  const frame = Math.floor(time * 24 + id * 17) % 96;
  if (!fireFrames.has(frame)) {
    const cells = [],
      phase = (frame * TAU) / 96,
      dx = Math.cos(phase) * 3,
      dy = Math.sin(phase) * 3;
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 48; x++) {
        const px = (x - 24) * 0.75,
          py = (y - 24) * 0.75,
          large = fireNoise(px * 0.2 + dx, py * 0.2 + dy),
          fine = fireNoise(px * 0.43 - dy, py * 0.43 + dx),
          envelope = 1 - ((px * px) / 175 + (py * py) / 145),
          heat = envelope * 0.62 + (large - 0.5) * 1.02 + (fine - 0.5) * 0.36;
        if (heat < 0.12) continue;
        const a = clamp((heat - 0.12) * 4.7, 0, 1),
          h = clamp((heat - 0.14) * 1.6, 0, 1);
        const r = Math.round(170 + 85 * Math.min(1, h * 3)),
          g = Math.round(35 + 215 * Math.pow(h, 1.2)),
          b = Math.round(5 + 160 * Math.pow(h, 3));
        cells.push([px, py, `rgba(${r},${g},${b},${a.toFixed(2)})`]);
      }
    let sprite = null;
    if (typeof OffscreenCanvas === "function")
      sprite = new OffscreenCanvas(48, 48);
    else if (
      typeof document !== "undefined" &&
      typeof document.createElement === "function"
    ) {
      sprite = document.createElement("canvas");
      sprite.width = 48;
      sprite.height = 48;
    }
    if (sprite) {
      const ctx = sprite.getContext("2d");
      for (const [x, y, color] of cells) {
        ctx.fillStyle = color;
        ctx.fillRect(x / 0.75 + 24, y / 0.75 + 24, 1, 1);
      }
    }
    fireFrames.set(frame, { sprite, cells });
  }
  const f = fireFrames.get(frame);
  c.save();
  const glow = c.createRadialGradient(0, 0, 1, 0, 0, 16);
  glow.addColorStop(0, "#ffb02a22");
  glow.addColorStop(1, "#fc591000");
  ellipse(c, 0, 0, 16, 16, glow);
  if (f.sprite) {
    c.imageSmoothingEnabled = true;
    c.drawImage(f.sprite, -18, -18, 36, 36);
  } else
    for (const [x, y, color] of f.cells) {
      c.fillStyle = color;
      c.fillRect(x, y, 0.85, 0.85);
    }
  c.restore();
}
function rounded(c, x, y, w, h, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
}
function line(c, x, y, X, Y, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(X, Y);
  c.stroke();
}
function ellipse(c, x, y, rx, ry, color) {
  c.fillStyle = color;
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, TAU);
  c.fill();
}
function text(c, t, x, y, size, color = "#e6ddc4", align = "left") {
  c.fillStyle = color;
  c.font = `600 ${size}px sans-serif`;
  c.textAlign = align;
  c.fillText(t, x, y);
}
function drawSkids(c, g) {
  for (const s of g.skids) {
    const fade = clamp(1 - s.age / 45, 0, 1),
      alpha = fade * (s.strength ?? 0.35);
    const wheel = (x, y, a, side) => ({
      x:
        x - Math.cos(a) * (s.axle ?? 20) - Math.sin(a) * side * (s.track ?? 15),
      y:
        y - Math.sin(a) * (s.axle ?? 20) + Math.cos(a) * side * (s.track ?? 15),
    });
    for (const side of [-1, 1]) {
      const to = wheel(s.x, s.y, s.a, side),
        from =
          s.fromX !== undefined
            ? wheel(s.fromX, s.fromY, s.fromA, side)
            : { x: to.x - Math.cos(s.a) * 5, y: to.y - Math.sin(s.a) * 5 };
      if (Math.hypot(to.x - from.x, to.y - from.y) < 45)
        line(
          c,
          from.x,
          from.y,
          to.x,
          to.y,
          `rgba(42,35,27,${alpha})`,
          s.width ?? 6,
        );
    }
  }
}
function stadium(c, r, begin = true) {
  if (begin) c.beginPath();
  const l = TRACK.x - TRACK.halfStraight,
    t = TRACK.x + TRACK.halfStraight;
  c.moveTo(l, TRACK.y - r);
  c.lineTo(t, TRACK.y - r);
  c.arc(t, TRACK.y, r, -Math.PI / 2, Math.PI / 2);
  c.lineTo(l, TRACK.y + r);
  c.arc(l, TRACK.y, r, Math.PI / 2, Math.PI * 1.5);
  c.closePath();
}
// Packed earth, shallow ruts and scattered gravel follow the racing surface.
function dirtSurface(c, figure = false) {
  const point = figure ? figurePoint : trackPoint,
    half = figure ? TRACK.figureHalfWidth : (TRACK.outerY - TRACK.innerY) / 2,
    center = figure ? 0 : (TRACK.outerY + TRACK.innerY) / 2 - TRACK.lineY;
  c.save();
  c.lineJoin = "round";
  for (let j = -4; j <= 4; j++) {
    c.beginPath();
    for (let i = 0; i <= 240; i++) {
      const a = (i * TAU) / 240,
        p = point(a, center + j * half * 0.18 + Math.sin(a * 5 + j) * 2);
      if (i) c.lineTo(p.x, p.y);
      else c.moveTo(p.x, p.y);
    }
    c.closePath();
    c.strokeStyle = j % 2 ? "#6e4d3025" : "#e0bd7b22";
    c.lineWidth = j % 2 ? 3 : 12;
    c.stroke();
  }
  for (let i = 0; i < 1100; i++) {
    const a = (((i * 137.508) % 360) * Math.PI) / 180,
      lane = center + (((i * 73.31) % 1) * 2 - 1) * (half - 15),
      p = point(a, lane);
    c.fillStyle = i % 3 ? "#50382030" : "#ecd29b45";
    c.fillRect(p.x, p.y, i % 5 ? 1.5 : 3, 1.3);
  }
  c.restore();
}
function raceArena(c, g) {
  c.fillStyle = "#172a2b";
  c.fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const x = 15 + i * 18;
    rounded(c, x, 92, 12, 7, 1, i % 3 ? "#6c7765" : "#a9926f");
    rounded(c, x, 727, 12, 6, 1, "#647565");
  }
  stadium(c, TRACK.outerY + 14);
  c.fillStyle = "#624a30";
  c.fill();
  stadium(c, TRACK.outerY);
  c.fillStyle = "#ae8854";
  c.fill();
  stadium(c, TRACK.innerY);
  c.fillStyle = "#657252";
  c.fill();
  for (let angle = 0; angle < TAU; angle += 0.08)
    for (const radius of [TRACK.innerY, TRACK.outerY]) {
      const pts = [
        [angle, -5],
        [angle + 0.08, -5],
        [angle + 0.08, 5],
        [angle, 5],
      ].map(([a, edge]) => trackPoint(a, radius + edge - TRACK.lineY));
      c.beginPath();
      pts.forEach((p, i) => (i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)));
      c.closePath();
      c.fillStyle = Math.round(angle / 0.08) % 2 ? "#c5a06b" : "#8d673e";
      c.fill();
    }
  c.save();
  c.beginPath();
  stadium(c, TRACK.outerY, false);
  stadium(c, TRACK.innerY, false);
  c.clip("evenodd");
  dirtSurface(c);
  drawSkids(c, g);
  c.restore();
  text(
    c,
    g.mode === "trailer" ? "KING OF THE HILL" : "FIVE LAPS",
    600,
    409,
    23,
    "#d7d1a9",
    "center",
  );
  text(
    c,
    g.mode === "trailer" ? "CLIMB ON · PARK · HOLD" : "KEEP IT RUNNING",
    600,
    432,
    13,
    "#c2c9a2",
    "center",
  );
  for (const x of [400, 800]) {
    rounded(c, x - 20, 400, 40, 22, 4, "#40533f");
    for (let i = 0; i < 4; i++)
      ellipse(c, x - 14 + i * 9, 412, 6, 7, "#273c34");
  }
  for (
    let y = TRACK.y + TRACK.innerY + 8;
    y < TRACK.y + TRACK.outerY - 6;
    y += 12
  )
    for (let col = 0; col < 2; col++)
      rounded(
        c,
        594 + col * 8,
        y,
        8,
        12,
        0,
        (Math.floor(y / 12) + col) % 2 ? "#e6debd" : "#2a3933",
      );
  text(c, "START / FINISH", 665, 687, 10, "#c9d1b4", "center");
  for (const angle of [0.2, 1.1, 2.1, 3.2, 4.2, 5.3]) {
    const { x, y, a: heading } = trackPoint(angle);
    c.save();
    c.translate(x, y);
    c.rotate(heading);
    c.strokeStyle = "#e0d6b25c";
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(-8, -7);
    c.lineTo(2, 0);
    c.lineTo(-8, 7);
    c.stroke();
    c.restore();
  }
}
function figureArena(c, g) {
  c.fillStyle = "#243d34";
  c.fillRect(0, 0, W, H);
  const trace = () => {
    c.beginPath();
    for (let i = 0; i <= 240; i++) {
      const p = figurePoint((i * TAU) / 240);
      if (!i) c.moveTo(p.x, p.y);
      else c.lineTo(p.x, p.y);
    }
    c.closePath();
  };
  trace();
  c.strokeStyle = "#785637";
  c.lineWidth = TRACK.figureHalfWidth * 2 + 8;
  c.lineJoin = "round";
  c.stroke();
  trace();
  c.strokeStyle = "#ae8854";
  c.lineWidth = TRACK.figureHalfWidth * 2 - 8;
  c.stroke();
  dirtSurface(c, true);
  drawSkids(c, g);
  for (const x of [350, 850]) {
    text(
      c,
      g.towing ? "TRUCK & RV" : "FIGURE",
      x,
      410,
      g.towing ? 14 : 18,
      "#b6c9a1",
      "center",
    );
    text(c, "EIGHT", x, 436, 18, "#b6c9a1", "center");
  }
  text(c, "LIVE CROSSING", 600, 155, 11, "#edc789", "center");
  for (let i = 0; i < 8; i++)
    rounded(c, 515 + i * 9, 305, 8, 9, 0, i % 2 ? "#e3d5b0" : "#263e33");
}
function drawChains(c, g) {
  for (let i = 0; i < g.cars.length; i += 2) {
    const a = g.cars[i],
      b = g.cars[i + 1];
    if (!b) continue;
    const ax = a.x - Math.cos(a.a) * dimensions(a).length,
      ay = a.y - Math.sin(a.a) * dimensions(a).length,
      bx = b.x - Math.cos(b.a) * dimensions(b).length,
      by = b.y - Math.sin(b.a) * dimensions(b).length,
      d = Math.hypot(bx - ax, by - ay),
      angle = Math.atan2(by - ay, bx - ax);
    line(c, ax, ay, bx, by, "#152827", 4);
    for (let t = 0; t <= 1; t += 8 / Math.max(8, d)) {
      c.save();
      c.translate(
        ax + (bx - ax) * t,
        ay +
          (by - ay) * t +
          Math.sin(t * Math.PI) * Math.max(0, (92 - d) * 0.2),
      );
      c.rotate(angle);
      c.strokeStyle = "#bfc0a3";
      c.lineWidth = 1.5;
      c.beginPath();
      c.ellipse(0, 0, 4, 2, 0, 0, TAU);
      c.stroke();
      c.restore();
    }
  }
}
function drawRig(c, g) {
  const r = g.rig,
    b = r.bed;
  c.save();
  c.translate(b.x, b.y);
  c.rotate(b.a);
  rounded(
    c,
    -b.length - 3,
    -b.width - 3,
    b.length * 2 + 6,
    b.width * 2 + 6,
    3,
    "#192b2a",
  );
  rounded(c, -b.length, -b.width, b.length * 2, b.width * 2, 2, "#9c8861");
  for (let x = -b.length + 5; x < b.length; x += 10)
    line(c, x, -b.width + 3, x, b.width - 3, "#594e3c88", 1);
  for (const y of [-b.width, b.width]) {
    line(c, -b.length, y, b.length, y, "#e2c78c", 4);
    rounded(c, -20, y - 4, 30, 8, 2, "#1c2928");
  }
  rounded(c, -b.length - 20, -b.width + 2, 20, b.width * 2 - 4, 1, "#b19d70");
  for (let x = -b.length - 18; x < -b.length; x += 5)
    line(c, x, -b.width + 4, x, b.width - 4, "#725c42", 1);
  text(c, "PARK HERE", 0, 4, 10, "#f2dfac", "center");
  text(c, "REAR ENTRY", -b.length - 13, 3, 6, "#f2dfac", "center");
  c.restore();
  line(
    c,
    b.x + Math.cos(b.a) * b.length,
    b.y + Math.sin(b.a) * b.length,
    r.truck.x,
    r.truck.y,
    "#78816b",
    4,
  );
  car(c, g, r.truck);
}
function drawRVs(c, g) {
  for (const owner of g.cars) {
    const r = owner.rv;
    if (!r || owner.retired) continue;
    const L = r.collider.length,
      B = r.collider.width;
    if (r.attached)
      line(
        c,
        owner.x - Math.cos(owner.a) * dimensions(owner).length,
        owner.y - Math.sin(owner.a) * dimensions(owner).length,
        r.x + Math.cos(r.a) * L,
        r.y + Math.sin(r.a) * L,
        "#35463d",
        3,
      );
    c.save();
    c.translate(r.x, r.y);
    c.rotate(r.a);
    ellipse(c, 3, 5, L + 5, B + 4, "#1e2b2544");
    for (const x of [-12, 0])
      for (const y of [-B - 2, B + 2])
        rounded(c, x - 6, y - 3, 12, 6, 2, "#1f2c29");
    const damage = 1 - r.health / 100;
    // Crumple the camper's actual outline as its structure fails.
    const crush = damage * 9,
      nose = L - 2 - crush * 0.75,
      tail = -L + 2 + crush * 0.5,
      shoulder = B - crush * 0.55;
    c.beginPath();
    c.moveTo(tail + 5, -shoulder);
    c.lineTo(-L + crush * 0.3, -B + 5);
    c.lineTo(-L + crush, -B + 2);
    c.lineTo(-L + crush * 0.35, -B - 2);
    c.lineTo(tail + 13, -B + 1);
    c.lineTo(-4 - crush * 0.2, -B + 1);
    c.lineTo(4, -shoulder);
    c.lineTo(nose - 5, -B + 2 + crush * 0.3);
    c.lineTo(nose, -B + 7);
    c.lineTo(nose + 2, 0);
    c.lineTo(nose, B - 7);
    c.lineTo(nose - 6, B - 2);
    c.lineTo(4 + crush * 0.2, shoulder);
    c.lineTo(-5, B - 1);
    c.lineTo(tail + 12, B - 1);
    c.lineTo(-L + crush * 0.4, B - 3);
    c.lineTo(-L + crush, B - 8);
    c.lineTo(tail + 4, shoulder);
    c.closePath();
    c.fillStyle = r.attached ? "#d4cbb0" : "#737768";
    c.fill();
    c.strokeStyle = "#635a47";
    c.lineWidth = 1.5;
    c.stroke();
    c.beginPath();
    c.moveTo(tail + 4, -B + 4);
    c.lineTo(nose - 7, -B + 4);
    c.lineTo(nose - 3, -B + 8 + crush * 0.2);
    c.lineTo(nose - 5, B - 8 - crush * 0.2);
    c.lineTo(nose - 9, B - 4);
    c.lineTo(tail + 4, B - 4);
    c.closePath();
    c.fillStyle = r.attached ? "#e4dcc3" : "#8c8c78";
    c.fill();
    if (damage > 0.2) {
      c.fillStyle = "#594936";
      c.beginPath();
      c.moveTo(-L + crush, -B + 2);
      c.lineTo(-L + crush + 7, -B + 4);
      c.lineTo(-L + crush + 2, -B + 10);
      c.lineTo(-L + crush + 10, -B + 14);
      c.lineTo(-L + crush + 1, -B + 15);
      c.closePath();
      c.fill();
    }
    if (damage > 0.4) {
      c.fillStyle = "#243b39";
      rounded(c, -L + 9, -B + 6, 13, 7, 1, "#263b39");
      line(c, -L + 9, -B + 6, -L + 1, -B + 1, "#d2d0b8", 1.5);
      line(c, -L + 20, -B + 12, -L + 26, -B + 5, "#d2d0b8", 1.5);
    }
    if (damage > 0.65) {
      c.fillStyle = "#39352d";
      c.beginPath();
      c.moveTo(nose - 15, -B + 4);
      c.lineTo(nose - 2, -B + 1);
      c.lineTo(nose + 3, -B + 9);
      c.lineTo(nose - 4, -B + 12);
      c.closePath();
      c.fill();
      line(c, nose - 16, -B + 2, nose - 4, -B + 10, "#e4d6b5", 2);
    }
    for (const y of [-B + 3, B - 6]) {
      rounded(c, -L + 7, y, L * 2 - 14, 3, 0, owner.color);
      for (const x of [-L + 9, -5, L - 18])
        rounded(c, x, y > 0 ? B - 5 : -B + 1, 11, 4, 1, "#294442");
    }
    rounded(c, -7, -8, 15, 16, 3, "#a4ad9b");
    for (let y = -5; y <= 5; y += 3) line(c, -4, y, 5, y, "#dfe3c7", 1);
    rounded(c, 15, -6, 9, 12, 2, "#a9b5a4");
    line(c, -L + 2, -B + 2, -L + 2, B - 2, "#7a8974", 2);
    for (const y of [-B + 5, B - 5])
      rounded(c, -L - 1, y - 2, 2, 4, 1, "#a86c54");
    // Bent side rails and missing siding remain visible from above.
    for (let i = 0; i < Math.ceil(damage * 7); i++) {
      const x = -L + 7 + i * 11,
        side = i % 2 ? -1 : 1,
        y = side * (B - 2);
      c.fillStyle = i % 2 ? "#554638" : "#3e4038";
      c.beginPath();
      c.moveTo(x - 5, y - side * 3);
      c.lineTo(x - 2, y + side * 2);
      c.lineTo(x + 1, y - side * 1);
      c.lineTo(x + 5, y + side * 4);
      c.lineTo(x + 4, y - side * 4);
      c.closePath();
      c.fill();
      line(c, x - 4, y - side * 5, x + 4, y + side * 5, "#48443a", 2);
      if (i < Math.ceil(damage * 4)) {
        rounded(c, x - 3, side < 0 ? -B + 5 : B - 9, 7, 4, 1, "#263b39");
        line(
          c,
          x - 2,
          side < 0 ? -B + 5 : B - 5,
          x + 2,
          side < 0 ? -B + 2 : B - 2,
          "#bac0a5",
          1,
        );
      }
    }
    if (damage > 0.22) {
      const x = damage > 0.58 ? L - 6 : -L + 6;
      for (const side of [-1, 1]) {
        c.fillStyle = "#423b31";
        c.beginPath();
        c.moveTo(x - 5, side * (B - 4));
        c.lineTo(x - 1, side * (B + 2));
        c.lineTo(x + 3, side * (B - 5));
        c.lineTo(x + 6, side * (B + 3));
        c.lineTo(x + 8, side * (B - 3));
        c.closePath();
        c.fill();
      }
    }
    if (damage > 0.42) {
      line(c, -L + 4, -B + 2, L - 4, -B + 2, "#4b4134", 2);
      line(c, -L + 7, B - 3, L - 6, B - 3, "#403a31", 2);
    }

    c.rotate(Math.PI / 2);
    text(c, String(owner.id).padStart(2, "0"), 0, -17, 8, "#53675a", "center");
    c.restore();
    if (r.health < 40) {
      ellipse(c, r.x, r.y - 8, 12, 9, "#35413755");
    }
    if (r.attached && r.health < 95) {
      rounded(c, r.x - 18, r.y + 28, 36, 3, 1, "#33483b");
      rounded(
        c,
        r.x - 18,
        r.y + 28,
        (36 * r.health) / 100,
        3,
        1,
        r.health < 30 ? "#d9a478" : "#d4d6ad",
      );
    }
  }
}
function safetyFence(c, x, y, a, length) {
  c.save();
  c.translate(x, y);
  c.rotate(a);
  rounded(c, 0, -6, length, 15, 0, "#0d191b44");
  for (let u = 0; u < length - 8; u += 8) {
    line(c, u, -5, u + 8, 5, "#9ba99a46", 0.6);
    line(c, u, 5, u + 8, -5, "#9ba99a46", 0.6);
  }
  for (const v of [-6, 6]) {
    line(c, 0, v, length, v, "#46574f", 2);
    line(c, 0, v - 1, length, v - 1, "#a3ad9677", 0.7);
  }
  for (let u = 0; u <= length; u += 64) {
    rounded(c, u - 2, -9, 4, 18, 1, "#35483f");
    line(c, u - 1, -8, u - 1, 7, "#b8bf9e", 1);
  }
  c.restore();
}
function tireStack(c, x, y, index, angle = 0) {
  const noise = (n) => {
    const v = Math.sin(index * 127.1 + n * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };
  const layers = 2 + Math.floor(noise(1) * 3),
    radius = 7.6 + noise(2) * 2.4;
  ellipse(c, x + 3, y + 4, radius + 3, radius + 2, "#09131299");
  for (let layer = 0; layer < layers; layer++) {
    // Every layer is displaced independently, so the pile reveals uneven rims.
    const ox = (noise(layer + 4) - 0.5) * 4,
      oy = (noise(layer + 12) - 0.5) * 4 - layer * 0.9;
    c.save();
    c.translate(x + ox, y + oy);
    c.rotate(angle + (noise(layer + 25) - 0.5) * 0.7);
    c.scale(1, 0.85 + noise(layer + 30) * 0.15);
    const r = radius + (noise(layer + 50) - 0.5) * 1.2;
    ellipse(c, 1, 1.4, r, r, "#111716");
    const rubber = c.createRadialGradient(
      -r * 0.3,
      -r * 0.35,
      r * 0.1,
      0,
      0,
      r,
    );
    rubber.addColorStop(0, "#51524b");
    rubber.addColorStop(0.53, "#343933");
    rubber.addColorStop(0.78, "#262d29");
    rubber.addColorStop(1, "#111a17");
    ellipse(c, 0, 0, r, r, rubber);
    c.beginPath();
    c.arc(0, 0, r * 0.79, 0.95, 4.8);
    c.strokeStyle = "#6c6c5b55";
    c.lineWidth = 0.65;
    c.stroke();
    ellipse(c, 0, 0, r * 0.48, r * 0.48, "#111a16");
    ellipse(
      c,
      0.5,
      0.9,
      r * 0.32,
      r * 0.32,
      layer === 0 ? "#323a2c" : "#242c25",
    );
    c.beginPath();
    c.arc(0, 0, r * 0.48, 3.3, 5.9);
    c.strokeStyle = "#77786a66";
    c.lineWidth = 0.7;
    c.stroke();
    for (let j = 0; j < 15; j++) {
      const a = (j * TAU) / 15 + noise(63),
        inner = r * 0.87;
      line(
        c,
        Math.cos(a) * inner,
        Math.sin(a) * inner,
        Math.cos(a + 0.06) * r,
        Math.sin(a + 0.06) * r,
        "#76807344",
        0.55,
      );
    }
    if (layer === layers - 1 && index % 5 === 0)
      line(c, -r * 0.65, r * 0.4, r * 0.15, r * 0.69, "#b49b6840", 1);
    c.restore();
  }
}
let tireBoundaryImage;
function arenaBoundary(c) {
  if (typeof OffscreenCanvas === "function") {
    if (!tireBoundaryImage) {
      tireBoundaryImage = new OffscreenCanvas(W, H);
      drawArenaBoundary(tireBoundaryImage.getContext("2d"));
    }
    c.drawImage(tireBoundaryImage, 0, 0);
  } else drawArenaBoundary(c);
}
function drawArenaBoundary(c) {
  safetyFence(c, 48, 119, 0, 1104);
  safetyFence(c, 48, 715, 0, 1104);
  safetyFence(c, 48, 119, Math.PI / 2, 596);
  safetyFence(c, 1152, 119, Math.PI / 2, 596);
  let index = 0;
  for (const y of [ARENA.top - 12, ARENA.bottom + 14]) {
    for (let x = ARENA.left - 11; x <= ARENA.right + 12; x += 16.4) {
      const jitter = Math.sin(index * 4.7) * 2.2;
      tireStack(c, x + Math.sin(index * 2.1) * 1.4, y + jitter, index++);
    }
  }
  for (const x of [ARENA.left - 13, ARENA.right + 13]) {
    for (let y = ARENA.top + 6; y < ARENA.bottom; y += 16.1) {
      tireStack(
        c,
        x + Math.sin(index * 4.9) * 2,
        y + Math.sin(index * 3.1) * 2,
        index++,
        Math.PI / 2,
      );
    }
  }
}
function arena(c, g) {
  if (g.mode === "figure8") {
    figureArena(c, g);
    return;
  }
  if (g.mode === "race" || g.mode === "trailer") {
    raceArena(c, g);
    return;
  }
  c.fillStyle = "#172427";
  c.fillRect(0, 0, W, H);
  for (let row = 0; row < 3; row++) {
    for (let i = 0; i < 64; i++) {
      const x = 24 + i * 19,
        y = 85 + row * 13;
      c.fillStyle = (i * 7 + row) % 5 ? "#546160" : "#967f61";
      c.fillRect(x, y, 12, 6);
      c.fillRect(x, H - 38 + row * 10, 12, 5);
    }
  }
  const muddy = g.round === 5;
  const fill = c.createLinearGradient(0, ARENA.top, 0, ARENA.bottom);
  fill.addColorStop(0, muddy ? "#51402d" : "#947c59");
  fill.addColorStop(0.55, muddy ? "#705437" : "#ac9166");
  fill.addColorStop(1, muddy ? "#493a2b" : "#93764f");
  rounded(
    c,
    ARENA.left,
    ARENA.top,
    ARENA.right - ARENA.left,
    ARENA.bottom - ARENA.top,
    7,
    fill,
  );
  c.save();
  c.beginPath();
  c.rect(
    ARENA.left,
    ARENA.top,
    ARENA.right - ARENA.left,
    ARENA.bottom - ARENA.top,
  );
  c.clip();
  // Angular grit and fine sediment streaks break up the field without repeated blobs.
  let seed = 0x51d3;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1900; i++) {
    const x = ARENA.left + rand() * (ARENA.right - ARENA.left),
      y = ARENA.top + rand() * (ARENA.bottom - ARENA.top);
    const len = 1 + rand() * (muddy ? 7 : 5),
      dy = (rand() - 0.5) * 2;
    line(
      c,
      x,
      y,
      x + len,
      y + dy,
      muddy
        ? i % 3
          ? "#211a1470"
          : "#c4a27655"
        : i % 3
          ? "#392d2150"
          : "#edd39b66",
      0.5 + rand() * 1.4,
    );
  }
  // Uneven clay shelves and shallow channels have jagged, blended edges.
  for (let i = 0; i < 22; i++) {
    const x = ARENA.left + 35 + rand() * (ARENA.right - ARENA.left - 70),
      y = ARENA.top + 25 + rand() * (ARENA.bottom - ARENA.top - 50),
      w = 30 + rand() * 90,
      h = 7 + rand() * 14,
      phase = rand() * TAU;
    c.beginPath();
    for (let j = 0; j < 13; j++) {
      const t = phase + (j * TAU) / 13,
        r = 0.72 + rand() * 0.5,
        px = x + Math.cos(t) * w * r,
        py = y + Math.sin(t) * h * r;
      if (j) c.lineTo(px, py);
      else c.moveTo(px, py);
    }
    c.closePath();
    c.fillStyle = muddy ? "#29221b35" : "#46372224";
    c.fill();
  }
  for (let i = 0; i < 360; i++) {
    const x = ARENA.left + rand() * (ARENA.right - ARENA.left),
      y = ARENA.top + rand() * (ARENA.bottom - ARENA.top),
      w = 1 + rand() * 3,
      h = 0.7 + rand() * 1.5;
    c.fillStyle = i % 2 ? "#30251b77" : "#f0d29a99";
    c.beginPath();
    c.moveTo(x - w, y);
    c.lineTo(x - w * 0.2, y - h);
    c.lineTo(x + w, y - h * 0.3);
    c.lineTo(x + w * 0.45, y + h);
    c.closePath();
    c.fill();
  }
  c.restore();
  c.save();
  c.beginPath();
  c.rect(
    ARENA.left,
    ARENA.top,
    ARENA.right - ARENA.left,
    ARENA.bottom - ARENA.top,
  );
  c.clip();
  for (let i = 0; i < 1700; i++) {
    const x = 88 + ((i * 177.431) % 1024),
      y = 142 + ((i * 91.79) % 548);
    c.fillStyle = i % 3 ? "#6b573717" : "#ead3a51c";
    c.fillRect(x, y, 1 + (i % 3), 1 + (i % 2));
  }
  for (let i = 0; i < 14; i++) {
    const x = 150 + ((i * 173) % 920),
      y = 200 + ((i * 113) % 430);
    ellipse(c, x, y, 20 + (i % 4) * 9, 10 + (i % 3) * 10, "#5a4a3311");
  }
  drawSkids(c, g);
  c.restore();
  arenaBoundary(c);
}
function bodyTone(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((shift) => clamp(((n >> shift) & 255) + amount, 0, 255)).join(",")})`;
}
function carGlass(c, x, y, w, h, front = true) {
  const bevel = Math.min(3, w * 0.3),
    glass = c.createLinearGradient(x, y, x + w, y + h);
  glass.addColorStop(0, "#627b80");
  glass.addColorStop(0.28, "#30494e");
  glass.addColorStop(0.65, "#192a30");
  glass.addColorStop(1, "#263b40");
  c.beginPath();
  c.moveTo(x + (front ? 0 : bevel), y);
  c.lineTo(x + w - (front ? bevel : 0), y + 1);
  c.lineTo(x + w - (front ? bevel : 0), y + h - 1);
  c.lineTo(x + (front ? 0 : bevel), y + h);
  c.closePath();
  c.fillStyle = glass;
  c.fill();
  c.strokeStyle = "#182b2d";
  c.lineWidth = 0.8;
  c.stroke();
  line(c, x + 1, y + 2, x + w - 2, y + 3, "#c4d2c647", 0.7);
}
function car(c, g, o) {
  if (o.retired) return;
  const speed = Math.hypot(o.vx, o.vy),
    d = o.dents;
  c.save();
  c.translate(o.x, o.y);
  c.rotate(o.a);
  const shape = dimensions(o);
  c.scale(shape.length / 30, shape.width / 16);
  rounded(c, -30, -14, 64, 33, 6, "#1f211b55");
  if (o.boosting) {
    const flicker = 8 + Math.sin(g.time * 70 + o.id) * 5;
    ellipse(c, -40, 0, 13 + flicker, 7, "#e4c47c77");
    ellipse(c, -36, 0, 10 + flicker, 4, "#f4ddb4");
  }
  for (const x of o.vehicle === "boxtruck" ? [-22, -10, 20] : [-19, 18])
    for (const y of [-14.8, 14.8]) {
      if (o.wheels?.[(x > 0 ? 0 : 2) + (y > 0 ? 1 : 0)] <= 0) continue;
      c.save();
      c.translate(x, y);
      if (x > 0) c.rotate(o.steer * 0.4);
      rounded(c, -6.5, -3, 13, 6, 1.8, "#141a19");
      for (let tread = -4; tread <= 4; tread += 2)
        line(c, tread, -2.5, tread + 1, 2.5, "#363b35", 0.6);
      line(c, -4, -2, 4, -2, "#77786a", 0.7);
      c.restore();
    }
  const front = 30 - d[0] * 13,
    rear = -30 + d[2] * 10,
    top = -15 + d[3] * 6,
    bottom = 15 - d[1] * 6;
  rounded(c, rear - 3, -14, front - rear + 6, 28, 3, "#3c4844");
  const paint = c.createLinearGradient(0, top, 0, bottom),
    base = o.alive ? o.color : "#5c5c50";
  paint.addColorStop(0, bodyTone(base, -12));
  paint.addColorStop(0.12, bodyTone(base, 22));
  paint.addColorStop(0.35, base);
  paint.addColorStop(0.72, bodyTone(base, -9));
  paint.addColorStop(1, bodyTone(base, -48));
  // Tapered corners and pinched wheel arches give the shell a stamped-metal outline.
  c.beginPath();
  c.moveTo(rear + 6, top);
  c.lineTo(-23 + d[2] * 5, top);
  c.quadraticCurveTo(-19, top + 1.5, -14, top);
  c.lineTo(13, top);
  c.quadraticCurveTo(18, top + 1.3, 23 - d[0] * 5, top);
  c.lineTo(front - 5, top + 1);
  c.quadraticCurveTo(front, top + 2, front, top + 6);
  c.lineTo(front, bottom - 6);
  c.quadraticCurveTo(front, bottom - 1, front - 5, bottom);
  c.lineTo(23 - d[0] * 5, bottom);
  c.quadraticCurveTo(18, bottom - 1.5, 13, bottom);
  c.lineTo(-14, bottom);
  c.quadraticCurveTo(-19, bottom - 1.5, -24 + d[2] * 5, bottom);
  c.lineTo(rear + 5, bottom);
  c.quadraticCurveTo(rear, bottom - 1, rear, bottom - 6);
  c.lineTo(rear, top + 6);
  c.quadraticCurveTo(rear, top + 1, rear + 6, top);
  c.closePath();
  c.fillStyle = paint;
  c.fill();
  c.strokeStyle = bodyTone(base, -45);
  c.lineWidth = 0.8;
  c.stroke();
  line(c, rear + 6, top + 2, front - 6, top + 2, bodyTone(base, 43), 0.8);
  line(c, rear + 6, bottom - 1, front - 6, bottom - 1, "#14211e80", 1);
  // Long hood creases and a shallow crown catch light without a racing stripe.
  const hoodShade = c.createLinearGradient(14, 0, front, 0);
  hoodShade.addColorStop(0, bodyTone(base, -13));
  hoodShade.addColorStop(0.35, bodyTone(base, 14));
  hoodShade.addColorStop(1, bodyTone(base, -6));
  if (front > 17) {
    rounded(
      c,
      16,
      top + 3,
      Math.max(1, front - 19),
      bottom - top - 6,
      2,
      hoodShade,
    );
    line(c, 17, top + 3, front - 4, top + 4, "#f5edcc33", 0.7);
    line(c, 17, bottom - 3, front - 4, bottom - 4, "#14211e55", 0.7);
  }
  // Each body style has its own roofline, cabin and cargo details.
  const type =
      {
        fullsedan: "sedan",
        boxsedan: "sedan",
        fullwagon: "wagon",
        woodwagon: "wagon",
        longpickup: "pickup",
        shortsuv: "suv",
        minivanlong: "minivan",
      }[o.vehicle] ??
      o.vehicle ??
      "sedan",
    roof = c.createLinearGradient(0, -12, 0, 12);
  roof.addColorStop(0, bodyTone(base, -14));
  roof.addColorStop(0.2, bodyTone(base, 28));
  roof.addColorStop(0.5, bodyTone(base, 8));
  roof.addColorStop(1, bodyTone(base, -25));
  if (type === "minivan") {
    rounded(c, -25, -13, 43, 26, 6, roof);
    carGlass(c, 9, -12, 10, 24);
    carGlass(c, -26, -11, 9, 22, false);
    for (const y of [-12, 9])
      for (const x of [-15, -3]) rounded(c, x, y, 10, 3, 1, "#243f40");
    line(c, -10, -14, 7, -14, "#d9e2b977", 1);
    line(c, -10, 14, 7, 14, "#d9e2b977", 1);
    line(c, -7, -13, -7, 13, "#243b3b55", 1);
    rounded(c, -13, -8, 18, 16, 4, roof);
  } else if (type === "schoolbus") {
    rounded(
      c,
      rear + 2,
      top + 1,
      front - rear - 7,
      bottom - top - 2,
      4,
      o.alive ? "#e1bb62" : "#8d8765",
    );
    for (const y of [-13, 13]) {
      line(c, rear + 4, y, 17, y, "#4a4931", 2);
      for (let x = rear + 5; x < 16; x += 6)
        rounded(c, x, y > 0 ? 10 : -14, 4, 4, 1, "#243f41");
    }
    for (const x of [-23, -13, -3, 7]) line(c, x, -8, x, 8, "#a68a4955", 1);
    rounded(c, 18, -12, 7, 24, 2, "#243f41");
    line(c, 26, -11, 26, 11, "#6b613c", 1);
    rounded(c, -6, -5, 7, 10, 1, "#c8b77f");
    text(c, "SCHOOL", 7, 2, 5, "#534b2f", "center");
    rounded(c, -27, -5, 5, 10, 1, "#6b6042");
    c.fillStyle = "#b9634a";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      c.lineTo(-3 + Math.cos(a) * 4, 19 + Math.sin(a) * 4);
    }
    c.closePath();
    c.fill();
    for (const y of [-10, 10]) {
      ellipse(c, front - 3, y, 1.7, 1.7, "#f3e2aa");
      ellipse(c, rear + 3, y, 1.7, 1.7, "#ad5b43");
    }
  } else if (type === "pickup") {
    rounded(c, rear + 3, -12, 23 - d[2] * 4, 24, 2, "#35483e");
    for (const y of [-8, -4, 0, 4, 8])
      line(c, rear + 5, y, -6, y, "#88917b55", 1);
    for (const side of [-1, 1]) {
      rounded(c, -24, side < 0 ? -11 : 6, 11, 5, 2, "#526054");
      line(
        c,
        -23,
        side < 0 ? -10 : 7,
        -15,
        side < 0 ? -10 : 7,
        "#abb29c55",
        0.7,
      );
    }
    line(c, rear + 5, -10, rear + 5, 10, "#b2b69e66", 1);
    rounded(c, -3, -13, 20, 26, 3, roof);
    carGlass(c, 12, -11, 7, 22);
    rounded(c, -5, -9, 4, 18, 1, "#263b3b");
    line(c, 20, -12, 20, 12, "#30413a99", 1);
    line(c, rear + 2, -13, -5, -13, "#d8dfb977", 2);
    line(c, rear + 2, 13, -5, 13, "#d8dfb977", 2);
  } else if (type === "van") {
    rounded(c, rear + 2, top + 1, front - rear - 7, bottom - top - 2, 3, roof);
    rounded(c, 15, -12, 8, 24, 2, "#244249");
    line(c, 24, -11, 24, 11, "#20383288", 1);
    for (const y of [-9, 9]) line(c, rear + 6, y, 10, y, "#ecdfb650", 1);
    rounded(c, -10, -6, 9, 12, 2, "#52675b");
    line(c, rear + 3, -12, rear + 3, 12, "#263d3588", 1);
  } else if (type === "boxtruck") {
    rounded(
      c,
      rear + 1,
      top - 1,
      43 - d[2] * 4,
      bottom - top + 2,
      1,
      "#d0c6a3",
    );
    rounded(
      c,
      rear + 3,
      top + 1,
      39 - d[2] * 4,
      bottom - top - 2,
      1,
      o.alive ? "#bcb79b" : "#71776b",
    );
    for (const x of [-24, -17, -10, -3, 4])
      line(c, x, top + 3, x, bottom - 3, "#e9dfc144", 1);
    rounded(c, 15, -13, front - 15, 26, 3, roof);
    rounded(c, 22, -11, 5, 22, 1, "#244249");
    line(c, 13, -15, 13, 15, "#263b3399", 2);
    line(c, rear + 2, top, rear + 2, bottom, "#526254", 2);
  } else if (type === "wagon" || type === "suv") {
    rounded(c, -22, -12, 37, 24, 4, roof);
    carGlass(c, 8, -11, 8, 22);
    carGlass(c, -24, -11, 8, 22, false);
    for (const y of [-13, 13]) {
      line(c, -15, y, 6, y, "#222f2e", 2);
      line(c, -12, y - 1, 3, y - 1, "#c7ceb266", 1);
    }
    for (const x of [-9, 1]) line(c, x, -11, x, 11, "#ecdfb633", 1);
    if (type === "suv") {
      rounded(c, -13, -9, 13, 18, 2, "#384f4b");
      for (const y of [-9, 9]) line(c, -19, y, 5, y, "#d1d5bd", 1.5);
    }
  } else if (type === "hatchback") {
    rounded(c, -18, -12, 30, 24, 5, roof);
    carGlass(c, 8, -11, 8, 22);
    carGlass(c, -23, -11, 13, 22, false);
    line(c, -25, -13, -25, 13, "#d2d7b4", 2);
    rounded(c, -6, -7, 11, 14, 3, "#344f4b");
  } else {
    const sporty = type === "coupe" || type === "muscle";
    carGlass(c, sporty ? 0 : 3, -12, sporty ? 15 : 12, 24);
    carGlass(c, sporty ? -19 : -17, -11, 9, 22, false);
    rounded(c, sporty ? -11 : -8, -12, sporty ? 13 : 13, 24, 3, roof);
    if (type === "muscle") {
      for (const y of [-6, 3]) {
        c.fillStyle = "#233c38aa";
        c.fillRect(17, y, front - 18, 3);
        c.fillRect(rear + 3, y, 8, 3);
      }
      rounded(c, 19, -5, 7, 10, 2, "#465649");
    }
    if (type === "coupe") {
      rounded(c, 13, -10, front - 16, 20, 3, roof);
      line(c, 14, -8, front - 4, -7, "#efdfb655", 1);
      for (const y of [-13, 13]) line(c, -3, y, 7, y, "#e4d9af77", 1.4);
      line(c, -22, -15, -22, 15, "#203b3b", 3);
      rounded(c, -9, -8, 9, 16, 3, "#344f4b");
    }
    line(c, 5, -10, 12, -9, "#b6d1c2aa", 2);
    line(c, -16, -9, -11, -8, "#b6d1c255", 1);
    line(c, 16, -12, 16, 12, "#30413a88", 1);
    line(c, -20, -13, -20, 13, "#25383188", 1);
  }
  if (["fullsedan", "boxsedan", "fullwagon", "woodwagon"].includes(o.vehicle)) {
    line(c, front - 3, -7, front - 3, 7, "#233b36", 2);
    for (const y of [-10, -6, 6, 10])
      rounded(c, front - 3, y - 1, 2, 2, 1, "#f5e2ae");
    if (o.vehicle === "woodwagon")
      for (const y of [-14, 12])
        rounded(c, rear + 5, y, front - rear - 17, 2, 0, "#815d3c");
    if (o.vehicle === "boxsedan") {
      line(c, 17, -10, front - 3, -10, "#eee2b499", 1);
      line(c, 17, 10, front - 3, 10, "#eee2b499", 1);
    }
  }
  for (let i = 0; i < 2; i++)
    if (o.bumpers?.[i] !== false) {
      c.save();
      c.translate(i ? rear - 2 : front + 2, 0);
      c.rotate((o.bumperWear?.[i] ?? 0) * (i ? -0.3 : 0.3));
      line(c, 0, -13, 0, 13, "#c9c7ae", 3);
      c.restore();
    }
  if (d[0] > 0.25) {
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7;
      line(c, 8, -3, 8 + Math.cos(a) * 8, -3 + Math.sin(a) * 8, "#c1d3c2", 0.7);
    }
  }
  if (d[0] > 0.55) {
    rounded(c, front - 9, -8, 9, 16, 2, "#273733");
    for (let y = -6; y < 8; y += 4)
      line(c, front - 8, y, front - 2, y, "#837b60", 1.5);
  }
  for (const side of [-1, 1]) {
    line(c, -4, side * 13, 0, side * 13, "#d6d7c28c", 0.8);
    if (type === "sedan" || type === "wagon" || type === "suv")
      line(c, -15, side * 13, -11, side * 13, "#d6d7c27a", 0.8);
  }
  // Mirrors and door seams remain visible at gameplay scale.
  for (const y of [-1, 1]) {
    rounded(c, 6, y > 0 ? 15 : -18, 5, 3, 1, "#354d46");
    line(c, -5, y * 14, 6, y * 14, "#243c3766", 1);
  }
  for (const y of [-9, 9]) {
    rounded(c, front - 2, y - 3, 3, 6, 1, d[0] > 0.55 ? "#55584b" : "#ece2b0");
    rounded(c, rear - 2, y - 3, 3, 6, 1, o.brake ? "#ff8667" : "#9b5848");
  }
  for (let i = 0; i < 4; i++)
    if (d[i] > 0.1) {
      c.save();
      c.rotate((i * Math.PI) / 2);
      for (let j = 0; j < 3; j++)
        line(
          c,
          18 - j * 4,
          -8 + j * 4,
          26 - d[i] * 6,
          0 + j * 3,
          "#21312f77",
          1.3,
        );
      c.restore();
    }
  for (const m of o.mudSpots ?? []) {
    c.fillStyle = "#35281d";
    c.beginPath();
    c.moveTo(m.x - m.r * 1.8, m.y - m.r * 0.3);
    c.lineTo(m.x - m.r * 0.5, m.y - m.r * 0.8);
    c.lineTo(m.x + m.r * 0.3, m.y - m.r * 0.25);
    c.lineTo(m.x + m.r * 1.7, m.y - m.r * 0.55);
    c.lineTo(m.x + m.r * 0.8, m.y + m.r * 0.15);
    c.lineTo(m.x + m.r * 0.2, m.y + m.r * 0.7);
    c.lineTo(m.x - m.r * 0.7, m.y + m.r * 0.35);
    c.closePath();
    c.fill();
    line(
      c,
      m.x - m.r * 0.7,
      m.y - m.r * 0.05,
      m.x + m.r * 0.8,
      m.y + m.r * 0.15,
      "#80603b",
      1,
    );
  }
  if (o.damageFlash > 0) {
    c.globalAlpha = (o.damageFlash / 0.16) * 0.5;
    rounded(c, rear, -15, front - rear, 30, 5, "#fff1c2");
    c.globalAlpha = 1;
  }
  if (type === "schoolbus") c.translate(-17, 0);
  c.rotate(Math.PI / 2);
  text(
    c,
    o.preview
      ? "00"
      : o.isRig
        ? "TOW"
        : o.id === 0
          ? "00"
          : String(o.id).padStart(2, "0"),
    0,
    4,
    11,
    o.alive ? "#243c3d" : "#b7b29b",
    "center",
  );
  c.restore();
  if (
    o.alive &&
    !o.isRig &&
    (o.id === (g.playerId ?? 0) || (g.mode === "team" && o.team === 0))
  ) {
    const y = o.y - 43 - Math.sin(g.time * 4) * 2;
    text(
      c,
      o.id === (g.playerId ?? 0) ? "YOU" : "ALLY",
      o.x,
      y,
      10,
      "#fff0bd",
      "center",
    );
    c.fillStyle = "#fff0bd";
    c.beginPath();
    c.moveTo(o.x - 4, y + 4);
    c.lineTo(o.x + 4, y + 4);
    c.lineTo(o.x, y + 9);
    c.fill();
  }
  if (o.alive && o.health < 95) {
    rounded(c, o.x - 20, o.y + 30, 40, 4, 2, "#253a37");
    rounded(
      c,
      o.x - 20,
      o.y + 30,
      (40 * o.health) / 100,
      4,
      2,
      o.health < 30 ? "#d3926c" : "#c7d39d",
    );
  }
  if (o.health < 65) {
    const engineX = o.x + Math.cos(o.a) * dimensions(o).length * 0.62,
      engineY = o.y + Math.sin(o.a) * dimensions(o).length * 0.62;
    c.save();
    c.translate(engineX, engineY);
    // Height is foreshortened from overhead: smoke swells around the engine.
    for (let i = 0; i < 5; i++) {
      const phase = (g.time * 0.6 + i * 0.2 + o.id * 0.13) % 1,
        angle = i * 2.4 + o.id,
        radius = 3 + phase * 13;
      ellipse(
        c,
        Math.cos(angle) * phase * 8,
        Math.sin(angle) * phase * 8,
        radius,
        radius * 0.88,
        `rgba(31,33,30,${(1 - phase) * (o.alive ? 0.16 : 0.26)})`,
      );
    }
    if (!o.alive || o.health < 24) engineFire(c, g.time, o.id);
    c.restore();
  }
}

export function render(c, g, { hud = true, shake = true } = {}) {
  c.save();
  if (shake && g.shake > 0)
    c.translate(
      Math.sin(g.time * 79) * g.shake,
      Math.cos(g.time * 93) * g.shake,
    );
  arena(c, g);
  for (const d of g.debris ?? []) {
    c.save();
    c.translate(d.x, d.y);
    c.rotate(d.a);
    ellipse(c, 2, 3, 10, 5, "#251e1955");
    if (d.kind === "wheel") {
      rounded(c, -8, -4, 16, 8, 2, "#222a29");
      line(c, -5, -2, 5, -2, "#7c8275", 2);
    } else {
      line(c, -14, 0, 14, 0, "#b8b8a1", 4);
      line(c, -14, 0, -10, 4, "#737c6c", 2);
    }
    c.restore();
  }
  if (g.mode === "team") drawChains(c, g);
  if (g.rig) drawRig(c, g);
  if (g.towing) drawRVs(c, g);
  c.save();
  c.beginPath();
  c.rect(
    ARENA.left,
    ARENA.top,
    ARENA.right - ARENA.left,
    ARENA.bottom - ARENA.top,
  );
  c.clip();
  for (const e of g.effects)
    if (e.kind === "dust") {
      const a = clamp(e.life / e.duration, 0, 1),
        r = e.r + (1 - a) * 16;
      ellipse(c, e.x, e.y, r, r * 0.65, `rgba(208,176,122,${a * 0.17})`);
    }
  c.restore();
  for (const o of [...g.cars].sort((a, b) => a.alive - b.alive || a.y - b.y)) {
    c.save();
    c.globalAlpha = o.finished ? Math.max(0, 1 - o.finishAge / 0.85) : 1;
    car(c, g, o);
    c.restore();
  }
  for (const e of g.effects) {
    const a = clamp(e.life / 0.7, 0, 1);
    if (e.kind === "dust") continue;
    if (e.kind === "dirt") {
      ellipse(c, e.x, e.y, 2, 1, "#45392122");
      rounded(c, e.x, e.y - e.z, 2.5, 2, 1, `rgba(99,73,43,${a})`);
    } else if (e.kind === "mud") {
      const vx = e.vx,
        vy = e.vy,
        angle = Math.atan2(vy, vx),
        len = 5 + Math.min(13, Math.hypot(vx, vy) * 0.025),
        wid = 2 + e.r * 0.7;
      c.save();
      c.translate(e.x, e.y - e.z * 0.28);
      c.rotate(angle);
      c.fillStyle = e.z < 2 ? "#372619" : "#50351f";
      c.beginPath();
      c.moveTo(-len, 0);
      c.lineTo(-len * 0.45, -wid * 0.45);
      c.lineTo(-wid * 0.4, -wid);
      c.lineTo(wid * 0.35, -wid * 0.65);
      c.lineTo(len * 0.48, -wid * 0.25);
      c.lineTo(len, 0);
      c.lineTo(len * 0.4, wid * 0.6);
      c.lineTo(-wid * 0.3, wid);
      c.lineTo(-len * 0.55, wid * 0.4);
      c.closePath();
      c.fill();
      c.strokeStyle = "#90693d88";
      c.lineWidth = 1;
      c.beginPath();
      c.moveTo(-len * 0.6, -wid * 0.05);
      c.lineTo(len * 0.25, wid * 0.08);
      c.stroke();
      for (let k = -1; k <= 1; k += 2) {
        c.beginPath();
        c.moveTo(len * 0.45, k * wid * 0.25);
        c.lineTo(len * 0.95, k * wid * 1.1);
        c.lineTo(len * 0.36, k * wid * 0.65);
        c.closePath();
        c.fill();
      }
      c.restore();
    } else if (e.kind === "spark") {
      line(
        c,
        e.x,
        e.y,
        e.x - e.vx * 0.035,
        e.y - e.vy * 0.035,
        `rgba(255,222,155,${a})`,
        2,
      );
    } else if (e.kind === "smoke")
      ellipse(
        c,
        e.x,
        e.y,
        12 * (1 - a) + 3,
        12 * (1 - a) + 3,
        `rgba(44,48,43,${a * 0.5})`,
      );
    else {
      c.globalAlpha = a;
      rounded(c, e.x, e.y, 4, 3, 1, e.color);
      c.globalAlpha = 1;
    }
  }
  c.restore();
  if (hud) drawHud(c, g);
}
function drawHud(c, g) {
  const p = player(g),
    alive = g.cars.filter((o) => o.alive).length;
  rounded(c, 0, 0, W, 75, 0, "#152629");
  text(c, "LAST CAR STANDING", 26, 31, 20, "#ecdbad");
  text(c, g.eventName ?? "DEMOLITION DERBY", 26, 52, 9, "#95ada9");
  text(
    c,
    g.mode === "trailer"
      ? `${Math.round(Math.min(1, p.parked ?? 0) * 100)}% PARKED`
      : g.mode === "team"
        ? `${new Set(g.cars.filter((c) => c.alive).map((c) => c.team)).size} TEAMS`
        : isRace(g)
          ? `LAP ${Math.min(5, (p.laps ?? 0) + 1)} / 5`
          : `${alive} / ${g.cars.length} RUNNING`,
    600,
    34,
    17,
    "#d8e1cb",
    "center",
  );
  text(
    c,
    `${isRace(g) && g.mode !== "trailer" ? "P" + (g.cars.filter((c) => c.alive && c.raceProgress > p.raceProgress).length + 1) + " / " + g.cars.length + " · " : ""}ROUND ${g.round}/8 · ${Math.floor(g.elapsed / 60)}:${String(Math.floor(g.elapsed % 60)).padStart(2, "0")}  ·  ${g.difficulty.toUpperCase()}`,
    600,
    54,
    10,
    "#9eb4ad",
    "center",
  );
  text(c, String(g.score).padStart(5, "0"), 1174, 34, 25, "#ecdbad", "right");
  text(
    c,
    g.towing
      ? `CAMPER ${Math.ceil(p.rv.health)}% · ${p.rv.attached ? "ATTACHED" : "LOST"}`
      : `${g.hits} HITS  ·  ${g.kos} KOs`,
    1174,
    54,
    10,
    "#a5b8ac",
    "right",
  );
  rounded(c, 0, 745, W, 55, 0, "#152629");
  text(c, "BODY", 27, 777, 11, "#c6d2c2");
  rounded(c, 80, 763, 220, 12, 3, "#344c48");
  rounded(
    c,
    80,
    763,
    (220 * p.health) / 100,
    12,
    3,
    p.health < 30 ? "#df9a77" : "#b7ce9b",
  );
  text(c, Math.ceil(p.health) + "%", 314, 775, 13, "#e9dfbe");
  text(c, "BOOST", 405, 777, 11, "#c6d2c2");
  rounded(c, 465, 763, 140, 12, 3, "#344c48");
  rounded(c, 465, 763, (140 * p.boost) / 100, 12, 3, "#d1b87d");
  text(
    c,
    Math.round(Math.hypot(p.vx, p.vy) * 0.27) + " MPH",
    665,
    777,
    14,
    "#e7dab5",
  );
  text(
    c,
    "WASD / ARROWS · DRIVE     SPACE · HANDBRAKE     SHIFT · BOOST",
    1174,
    777,
    10,
    "#b1c1b4",
    "right",
  );
  if (g.state === "countdown") {
    rounded(c, 465, 292, 270, 170, 14, "#152629e8");
    text(
      c,
      `ROUND ${g.round}/8 · ${isRace(g) ? (g.mode === "trailer" ? "PARK ON THE TRAILER" : "FIVE LAPS") : g.mode === "team" ? "CHAIN GANG" : "DERBY"}`,
      600,
      335,
      12,
      "#c2cda9",
      "center",
    );
    text(
      c,
      String(Math.max(1, Math.ceil(g.countdown))),
      600,
      415,
      70,
      "#f2dab0",
      "center",
    );
  }
  if (g.state === "finishing") {
    rounded(c, 345, 309, 510, 115, 12, "#152629ec");
    text(
      c,
      g.qualified
        ? `${["", "1ST", "2ND", "3RD"][g.placement]} PLACE · QUALIFIED`
        : g.towing && !player(g).rv.attached
          ? "CAMPER LOST"
          : player(g).alive
            ? "OUTPACED"
            : "YOU’RE WRECKED",
      600,
      358,
      30,
      "#f1d4a2",
      "center",
    );
    text(
      c,
      g.qualified
        ? g.round === 8
          ? "EIGHT EVENTS · TOUR COMPLETE"
          : `REPAIRS COMPLETE · ROUND ${g.round + 1} UP NEXT`
        : "THE NEXT ROUND IS ANOTHER CHANCE.",
      600,
      392,
      11,
      "#adc5b8",
      "center",
    );
  }
}

export function renderVehiclePreview(c, g, angle = 0) {
  c.clearRect(0, 0, 320, 210);
  c.save();
  c.translate(160, 105);
  c.scale(2.4, 2.4);
  const o = {
    ...player(g),
    x: 0,
    y: 0,
    a: angle,
    damageFlash: 0,
    boosting: false,
    dents: [0, 0, 0, 0],
    health: 100,
    alive: true,
    retired: false,
    isRig: true,
    preview: true,
  };
  car(c, g, o);
  c.restore();
}
