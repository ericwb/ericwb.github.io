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
} from "./model.mjs?v=rounded-figure-eight";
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
  c.save();
  c.beginPath();
  stadium(c, TRACK.outerY, false);
  stadium(c, TRACK.innerY, false);
  c.clip("evenodd");
  dirtSurface(c);
  drawSkids(c, g);
  c.restore();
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
  arenaBoundary(c, g);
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
  text(c, "LIVE CROSSING", 600, 155, 11, "#edc789", "center");
  const start = figurePoint(0);
  c.save();
  c.translate(start.x, start.y);
  c.rotate(start.a);
  for (
    let across = -TRACK.figureHalfWidth + 6;
    across < TRACK.figureHalfWidth - 6;
    across += 10
  )
    for (let row = 0; row < 2; row++)
      rounded(
        c,
        -8 + row * 8,
        across,
        8,
        Math.min(10, TRACK.figureHalfWidth - 6 - across),
        0,
        (Math.floor((across + TRACK.figureHalfWidth) / 10) + row) % 2
          ? "#e3d5b0"
          : "#263e33",
      );
  c.restore();
  arenaBoundary(c, g);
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
let tireBoundaryImage,
  tireBoundaryGame,
  tireBoundaryRevision = -1;
function arenaBoundary(c, g) {
  if (typeof OffscreenCanvas === "function") {
    tireBoundaryImage ??= new OffscreenCanvas(W, H);
    if (tireBoundaryGame !== g || tireBoundaryRevision !== g.wallRevision) {
      const ctx = tireBoundaryImage.getContext("2d");
      ctx.clearRect(0, 0, W, H);
      drawArenaBoundary(ctx, g);
      tireBoundaryGame = g;
      tireBoundaryRevision = g.wallRevision;
    }
    c.drawImage(tireBoundaryImage, 0, 0);
  } else drawArenaBoundary(c, g);
}
function drawArenaBoundary(c, g) {
  for (const t of g.tireWall ?? [])
    tireStack(c, t.x + t.dx, t.y + t.dy, t.index, t.a + t.turn);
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
  // The surface extends underneath the full tire piles; physics keeps the same play area.
  const ground = {
    left: ARENA.left - 26,
    right: ARENA.right + 26,
    top: ARENA.top - 26,
    bottom: ARENA.bottom + 26,
  };
  const muddy = g.round === 5;
  const fill = c.createLinearGradient(0, ground.top, 0, ground.bottom);
  fill.addColorStop(0, muddy ? "#51402d" : "#947c59");
  fill.addColorStop(0.55, muddy ? "#705437" : "#ac9166");
  fill.addColorStop(1, muddy ? "#493a2b" : "#93764f");
  rounded(
    c,
    ground.left,
    ground.top,
    ground.right - ground.left,
    ground.bottom - ground.top,
    7,
    fill,
  );
  c.save();
  c.beginPath();
  c.rect(
    ground.left,
    ground.top,
    ground.right - ground.left,
    ground.bottom - ground.top,
  );
  c.clip();
  // Angular grit and fine sediment streaks break up the field without repeated blobs.
  let seed = 0x51d3;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < 1900; i++) {
    const x = ground.left + rand() * (ground.right - ground.left),
      y = ground.top + rand() * (ground.bottom - ground.top);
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
    const x = ground.left + 35 + rand() * (ground.right - ground.left - 70),
      y = ground.top + 25 + rand() * (ground.bottom - ground.top - 50),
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
    const x = ground.left + rand() * (ground.right - ground.left),
      y = ground.top + rand() * (ground.bottom - ground.top),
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
    ground.left,
    ground.top,
    ground.right - ground.left,
    ground.bottom - ground.top,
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
  arenaBoundary(c, g);
}
function bodyTone(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  return `rgb(${[16, 8, 0].map((shift) => clamp(((n >> shift) & 255) + amount, 0, 255)).join(",")})`;
}
function toneAlpha(hex, amount, alpha) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${[16, 8, 0].map((shift) => clamp(((n >> shift) & 255) + amount, 0, 255)).join(",")},${alpha})`;
}
function luminance(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (
    (((n >> 16) & 255) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11) / 255
  );
}
// Sun sits to the upper left, matching the tire-stack shadows.
const SUN = { x: -0.55, y: -0.83 };
// Greenhouse layout in body units (rear -30 … front +30, sides ±15):
// ws = windshield [roof edge, cowl], roof span, rg = rear glass [deck, roof edge].
const SEDAN = {
  ws: [5, 12],
  roof: [-11, 5],
  rg: [-17, -11],
  nose: 4,
  tail: 4,
  doors: [-12, -1, 10],
  chrome: true,
};
const CAR_STYLES = {
  sedan: SEDAN,
  midsize: { ...SEDAN, chrome: false, nose: 5 },
  fullsedan: { ...SEDAN, quad: true, nose: 3, tail: 3 },
  boxsedan: { ...SEDAN, quad: true, nose: 1.5, tail: 1.5, crease: true },
  coupe: {
    ws: [3, 12],
    roof: [-8, 3],
    rg: [-19, -8],
    nose: 5,
    tail: 5,
    doors: [-8, 9],
    chrome: true,
  },
  muscle: {
    ws: [4, 12],
    roof: [-8, 4],
    rg: [-16, -8],
    nose: 3,
    tail: 3,
    doors: [-8, 9],
    chrome: true,
    stripes: true,
    scoop: true,
  },
  hatchback: {
    ws: [6, 13],
    roof: [-16, 6],
    rg: [-25, -16],
    nose: 5,
    tail: 3,
    doors: [-13, -2, 10],
  },
  wagon: {
    ws: [7, 14],
    roof: [-24, 7],
    rg: [-28, -24],
    nose: 4,
    tail: 2,
    doors: [-14, -2, 10],
    chrome: true,
    rails: true,
  },
  suv: {
    ws: [8, 15],
    roof: [-24, 8],
    rg: [-28, -24],
    nose: 3,
    tail: 2,
    doors: [-14, -2, 11],
    rails: true,
    rack: true,
  },
  shortsuv: {
    ws: [7, 14],
    roof: [-21, 7],
    rg: [-25, -21],
    nose: 3,
    tail: 2,
    doors: [-7, 11],
    rails: true,
    spare: true,
  },
  minivan: {
    ws: [11, 20],
    roof: [-25, 11],
    rg: [-28, -25],
    nose: 7,
    tail: 2.5,
    doors: [-14, -1, 11],
    rails: true,
  },
  van: {
    ws: [15, 22],
    roof: [-29, 15],
    rg: null,
    nose: 4,
    tail: 1,
    doors: [-4, 15],
    vents: true,
  },
  pickup: {
    ws: [10, 15],
    roof: [-3, 10],
    rg: [-5, -3],
    nose: 3,
    tail: 1,
    doors: [0, 11],
    chrome: true,
    bed: -7,
  },
  boxtruck: {
    ws: [21, 26],
    roof: [15, 21],
    rg: null,
    nose: 3,
    tail: 0.5,
    doors: [15, 22],
    box: 13,
  },
  schoolbus: {
    ws: [18, 23],
    roof: [-29, 18],
    rg: null,
    nose: 2,
    tail: 1,
    doors: [],
    bus: true,
  },
};
Object.assign(CAR_STYLES, {
  fullwagon: { ...CAR_STYLES.wagon, quad: true },
  woodwagon: { ...CAR_STYLES.wagon, quad: true, wood: true },
  longpickup: { ...CAR_STYLES.pickup, bed: -6 },
  minivanlong: { ...CAR_STYLES.minivan, doors: [-16, -2, 11] },
});
function bodyPath(c, front, rear, top, bottom, s, skew) {
  const fr = 2 + s.nose,
    rr = 2 + s.tail,
    fTop = front - skew[0],
    fBottom = front - skew[1];
  c.beginPath();
  c.moveTo(rear + rr, top + 0.6);
  // A faint coke-bottle bulge over the wheel arches.
  c.bezierCurveTo(
    rear * 0.4,
    top - 0.5,
    front * 0.4,
    top - 0.5,
    fTop - fr,
    top + 0.6,
  );
  c.quadraticCurveTo(fTop, top + 0.9, fTop, top + fr + 0.8);
  c.quadraticCurveTo(
    (fTop + fBottom) / 2 + s.nose * 0.22,
    (top + bottom) / 2,
    fBottom,
    bottom - fr - 0.8,
  );
  c.quadraticCurveTo(fBottom, bottom - 0.9, fBottom - fr, bottom - 0.6);
  c.bezierCurveTo(
    front * 0.4,
    bottom + 0.5,
    rear * 0.4,
    bottom + 0.5,
    rear + rr,
    bottom - 0.6,
  );
  c.quadraticCurveTo(rear, bottom - 0.9, rear, bottom - rr - 0.8);
  c.quadraticCurveTo(
    rear - s.tail * 0.15,
    (top + bottom) / 2,
    rear,
    top + rr + 0.8,
  );
  c.quadraticCurveTo(rear, top + 0.9, rear + rr, top + 0.6);
  c.closePath();
}
function carGlass(c, x0, x1, w0, w1, curve) {
  // Trapezoid of glass between x0 (half-width w0) and x1 (half-width w1).
  c.beginPath();
  c.moveTo(x0, -w0);
  c.lineTo(x1, -w1);
  c.quadraticCurveTo(x1 + curve, 0, x1, w1);
  c.lineTo(x0, w0);
  c.quadraticCurveTo(x0 + curve * 0.6, 0, x0, -w0);
  c.closePath();
}
function glassFill(c, x0, x1, light) {
  const glass = c.createLinearGradient(x0, -12, x1, 12);
  glass.addColorStop(0, light ? "#9fb5b6" : "#7f9799");
  glass.addColorStop(0.3, "#4c6266");
  glass.addColorStop(0.7, "#2a3a3e");
  glass.addColorStop(1, "#4f6569");
  return glass;
}
function tire(c, steer) {
  const rubber = c.createLinearGradient(0, -3.2, 0, 3.2);
  rubber.addColorStop(0, "#0d100f");
  rubber.addColorStop(0.3, "#2c302d");
  rubber.addColorStop(0.55, "#353935");
  rubber.addColorStop(1, "#0e1110");
  c.save();
  if (steer) c.rotate(steer);
  rounded(c, -6.6, -3.2, 13.2, 6.4, 2.4, rubber);
  c.strokeStyle = "rgba(92,98,90,0.55)";
  c.lineWidth = 0.4;
  c.beginPath();
  for (let t = -5.2; t <= 5.2; t += 1.3) {
    c.moveTo(t, -2.9);
    c.lineTo(t + 0.3, 2.9);
  }
  c.stroke();
  c.restore();
}
function car(c, g, o) {
  if (o.retired) return;
  const d = o.dents,
    shape = dimensions(o),
    sx = shape.length / 30,
    sy = shape.width / 16,
    s = CAR_STYLES[o.vehicle] ?? SEDAN,
    rnd = (n) => {
      const v = Math.sin((o.id + 1) * 91.73 + n * 12.9898) * 43758.5453;
      return v - Math.floor(v);
    },
    damage = d[0] + d[1] + d[2] + d[3],
    alive = o.alive,
    base = s.bus
      ? alive
        ? "#e0b444"
        : "#7f7a5c"
      : alive
        ? o.color
        : "#5c5c50",
    front = 30 - d[0] * 13,
    rear = -30 + d[2] * 10,
    top = -15 + d[3] * 6,
    bottom = 15 - d[1] * 6,
    skew = [d[0] * 4 * rnd(1), d[0] * 4 * (1 - rnd(1))],
    cos = Math.cos(o.a),
    sin = Math.sin(o.a),
    // Sun direction in the car's own frame, so highlights stay put as it turns.
    lx = SUN.x * cos + SUN.y * sin,
    ly = -SUN.x * sin + SUN.y * cos,
    ws = s.ws && [Math.min(s.ws[0], front - 6), Math.min(s.ws[1], front - 3)],
    roof0 = s.roof[0] < rear + 2 ? rear + 1.5 : s.roof[0],
    roof1 = Math.min(s.roof[1], ws[0]);
  c.save();
  c.translate(o.x, o.y);
  // Soft shadow cast down-right in world space.
  for (const [k, alpha] of [
    [5.5, 0.16],
    [3.5, 0.24],
  ]) {
    c.save();
    c.translate(k * 0.7, k);
    c.rotate(o.a);
    c.scale(sx, sy);
    c.fillStyle = `rgba(22,15,8,${alpha})`;
    bodyPath(c, front + 2, rear - 2, top - 2, bottom + 2, s, skew);
    c.fill();
    c.restore();
  }
  c.rotate(o.a);
  c.scale(sx, sy);
  if (o.boosting) {
    const flicker = 8 + Math.sin(g.time * 70 + o.id) * 5;
    ellipse(c, -40, 0, 13 + flicker, 7, "#e4c47c77");
    ellipse(c, -36, 0, 10 + flicker, 4, "#f4ddb4");
  }
  for (const x of o.vehicle === "boxtruck" ? [-22, -10, 20] : [-19, 18])
    for (const y of [-13.4, 13.4]) {
      if (o.wheels?.[(x > 0 ? 0 : 2) + (y > 0 ? 1 : 0)] <= 0) {
        // A bare hub where the wheel tore off.
        ellipse(c, x, y * 0.9, 3, 2.4, "#3a3c37");
        continue;
      }
      c.save();
      c.translate(x, y);
      tire(c, x > 0 ? o.steer * 0.4 : 0);
      c.restore();
    }
  // Paint: rounded crown across the body, falling away at both ends.
  bodyPath(c, front, rear, top, bottom, s, skew);
  const paint = c.createLinearGradient(0, top, 0, bottom);
  paint.addColorStop(0, bodyTone(base, -50));
  paint.addColorStop(0.1, bodyTone(base, -6));
  paint.addColorStop(0.3, bodyTone(base, 16));
  paint.addColorStop(0.5, bodyTone(base, 8));
  paint.addColorStop(0.75, bodyTone(base, -6));
  paint.addColorStop(0.92, bodyTone(base, -22));
  paint.addColorStop(1, bodyTone(base, -58));
  c.fillStyle = paint;
  c.fill();
  c.save();
  c.clip();
  const ends = c.createLinearGradient(rear, 0, front, 0);
  ends.addColorStop(0, "rgba(12,10,8,0.35)");
  ends.addColorStop(0.1, "rgba(12,10,8,0)");
  ends.addColorStop(0.9, "rgba(12,10,8,0)");
  ends.addColorStop(1, "rgba(12,10,8,0.3)");
  c.fillStyle = ends;
  c.fillRect(-40, -20, 80, 40);
  const sun = c.createLinearGradient(lx * 30, ly * 15, -lx * 30, -ly * 15);
  sun.addColorStop(0, "rgba(255,246,222,0.2)");
  sun.addColorStop(0.5, "rgba(255,246,222,0)");
  sun.addColorStop(1, "rgba(14,10,6,0.24)");
  c.fillStyle = sun;
  c.fillRect(-40, -20, 80, 40);
  // Type-specific panels that sit on the body shell.
  if (s.wood)
    for (const side of [-1, 1]) {
      const y0 = side < 0 ? top + 0.8 : bottom - 3.6,
        wood = c.createLinearGradient(0, y0, 0, y0 + 2.8);
      wood.addColorStop(0, "#5a3a20");
      wood.addColorStop(0.5, "#8b5e36");
      wood.addColorStop(1, "#5d3c22");
      rounded(c, rear + 3, y0, ws[1] - rear - 4, 2.8, 0.8, wood);
      c.strokeStyle = "#3c26144d";
      c.lineWidth = 0.35;
      c.beginPath();
      for (let k = 0; k < 3; k++) {
        const yy = y0 + 0.7 + k * 0.7;
        c.moveTo(rear + 4, yy);
        c.bezierCurveTo(-10, yy + 0.3, 0, yy - 0.3, ws[1] - 2, yy + 0.1);
      }
      c.stroke();
      line(
        c,
        rear + 3,
        side < 0 ? y0 + 2.9 : y0 - 0.1,
        ws[1] - 1,
        side < 0 ? y0 + 2.9 : y0 - 0.1,
        "#e2d8bccc",
        0.45,
      );
    }
  if (s.bed !== undefined) {
    const x0 = rear + 2.6,
      x1 = s.bed,
      floor = c.createLinearGradient(x0, 0, x1, 0);
    floor.addColorStop(0, "#2c2f2b");
    floor.addColorStop(1, "#1d201e");
    rounded(c, x0, -11.6, x1 - x0, 23.2, 1, floor);
    for (let y = -9; y <= 9; y += 3)
      line(c, x0 + 0.5, y, x1 - 0.5, y, "#4c4f48", 0.7);
    for (const y of [-11.6, 11.6]) ellipse(c, -19, y, 5, 2.4, "#373b36");
    line(c, x0, -11.6, x0, 11.6, bodyTone(base, -40), 1);
    line(c, rear + 1.1, -4, rear + 1.1, 4, "#c4c1ab", 0.8);
    line(c, x1 + 0.4, -12, x1 + 0.4, 12, "#0e100f88", 0.9);
  }
  if (s.box !== undefined) {
    const box = c.createLinearGradient(0, -16, 0, 16);
    box.addColorStop(0, "#8c8a7d");
    box.addColorStop(0.15, "#dcd8c8");
    box.addColorStop(0.55, "#cfcbbb");
    box.addColorStop(1, "#7b796e");
    rounded(
      c,
      rear - 0.5,
      top - 1,
      s.box - rear + 0.5,
      bottom - top + 2,
      1,
      alive ? box : "#6d6f66",
    );
    for (let x = rear + 3; x < s.box - 1; x += 3.4) {
      line(c, x, top + 0.2, x, bottom - 0.2, "#ffffff40", 0.6);
      line(c, x + 0.6, top + 0.2, x + 0.6, bottom - 0.2, "#30302a33", 0.6);
    }
    for (const y of [top - 0.2, bottom + 0.2])
      for (let x = rear + 1; x < s.box; x += 2.4)
        ellipse(c, x, y, 0.35, 0.35, "#5c5b52");
    line(c, s.box + 0.4, -14, s.box + 0.4, 14, "#141716", 1.4);
  }
  if (s.bus) {
    for (const y of [-13.6, 13.6])
      line(c, rear + 1, y, ws[1], y, "#1d1f1c", 1.1);
    // Hood stub is narrower than the body.
    rounded(
      c,
      ws[1] + 1,
      -9,
      front - ws[1] - 2,
      18,
      2.5,
      toneAlpha(base, 10, 0.9),
    );
    for (const y of [-12.8, 12.8])
      rounded(c, ws[1] + 1, y - 2, front - ws[1] - 3, 4, 1.5, "#1b1d1a");
  }
  if (s.stripes) {
    const stripe = luminance(base) > 0.55 ? "#1e2422c8" : "#efe9d6cc";
    for (const y of [-4.2, 1.6]) {
      c.fillStyle = stripe;
      c.fillRect(rear, y, front - rear, 2.6);
    }
  }
  // Hood: centre crease, cowl vent and a specular glint on the sun side.
  if (!s.bus && !s.box) {
    const h0 = ws[1] + 1.2;
    if (front - h0 > 4) {
      line(c, h0 + 1, -0.6, front - 2, -0.6, toneAlpha(base, 40, 0.55), 0.6);
      line(c, h0 + 1, 0.6, front - 2, 0.6, "rgba(10,10,8,0.22)", 0.6);
      if (s.crease)
        for (const y of [-7, 7])
          line(c, h0 + 1, y, front - 2, y, "rgba(10,10,8,0.18)", 0.5);
      line(c, h0 - 0.2, -11, h0 - 0.2, 11, "rgba(8,10,10,0.55)", 0.9);
    }
    if (s.scoop && front - h0 > 9) {
      const sc = (h0 + front) / 2;
      rounded(c, sc - 3.5, -3.6, 7, 7.2, 1.8, bodyTone(base, 18));
      rounded(c, sc + 2.2, -2.8, 1.2, 5.6, 0.5, "#111413");
    }
  }
  if (s.rg && s.rg[0] - rear > 5) {
    // Trunk lid seam.
    line(c, s.rg[0] - 1.2, -11, s.rg[0] - 1.2, 11, "rgba(8,10,10,0.4)", 0.7);
    line(c, rear + 2.5, -10, rear + 2.5, 10, "rgba(8,10,10,0.3)", 0.6);
  }
  // Door seams and handles on the shoulder between glass and body edge.
  for (const x of s.doors)
    for (const y of [top, bottom]) {
      const inner = y < 0 ? -11.8 : 11.8;
      line(
        c,
        x,
        y + (y < 0 ? 0.5 : -0.5),
        x - 0.4,
        inner,
        "rgba(8,10,10,0.5)",
        0.6,
      );
      line(
        c,
        x - 3.5,
        (y + inner) / 2,
        x - 1.8,
        (y + inner) / 2,
        "#d8d6c4aa",
        0.7,
      );
    }
  c.restore();
  c.strokeStyle = bodyTone(base, -70);
  c.lineWidth = 0.7;
  bodyPath(c, front, rear, top, bottom, s, skew);
  c.stroke();
  // Greenhouse: glass footprint, then the roof panel on top.
  const gw = s.bus || s.box || s.vents ? 12.6 : 11.4,
    rw = s.bus || s.box || s.vents ? 12.6 : 9.2,
    glassRear = s.rg ? Math.max(s.rg[0], rear + 1) : roof0;
  carGlass(
    c,
    glassRear,
    ws[1],
    s.rg ? 10.6 : gw,
    gw,
    s.bus || s.box ? 0.3 : 1.6,
  );
  c.fillStyle = glassFill(c, glassRear, ws[1], false);
  c.fill();
  c.save();
  c.clip();
  // Dashboard band and sky reflections on the windshield.
  line(c, ws[1] - 1.1, -11, ws[1] - 1.1, 11, "#0b1214", 1.4);
  c.fillStyle = "rgba(220,235,232,0.22)";
  c.beginPath();
  c.moveTo(ws[0] + 1.5, -12);
  c.lineTo(ws[0] + 4.5, -12);
  c.lineTo(ws[1] - 1.5, 4);
  c.lineTo(ws[1] - 3.5, 4);
  c.closePath();
  c.fill();
  c.fillStyle = "rgba(220,235,232,0.12)";
  c.fillRect(
    ws[0],
    -12.5 * Math.sign(ly || 1) - (ly < 0 ? 0 : -2),
    ws[1] - ws[0],
    2,
  );
  if (s.rg) {
    c.fillStyle = "rgba(220,235,232,0.14)";
    c.beginPath();
    c.moveTo(s.rg[0] + 1, 2);
    c.lineTo(s.rg[0] + 2.5, 2);
    c.lineTo(s.rg[1], -9);
    c.lineTo(s.rg[1] - 1.2, -9);
    c.closePath();
    c.fill();
  }
  if (d[0] > 0.25) {
    // Spiderwebbed windshield from a hard frontal hit.
    const cx = (ws[0] + ws[1]) / 2,
      cy = (rnd(3) - 0.5) * 12,
      spokes = 6 + Math.floor(rnd(4) * 4);
    c.strokeStyle = "rgba(225,236,230,0.7)";
    c.lineWidth = 0.35;
    c.beginPath();
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * TAU + rnd(10 + i),
        r = 4 + rnd(20 + i) * 6 * d[0];
      c.moveTo(cx, cy);
      c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.moveTo(cx + 2.2, cy);
    c.ellipse(cx, cy, 2.2, 2.2, 0, 0, TAU);
    c.stroke();
  }
  c.restore();
  const roofPaint = c.createLinearGradient(0, -rw, 0, rw);
  roofPaint.addColorStop(0, bodyTone(base, -30));
  roofPaint.addColorStop(0.18, bodyTone(base, 16));
  roofPaint.addColorStop(0.5, bodyTone(base, 26));
  roofPaint.addColorStop(0.85, bodyTone(base, 0));
  roofPaint.addColorStop(1, bodyTone(base, -36));
  rounded(
    c,
    roof0,
    -rw,
    roof1 - roof0,
    rw * 2,
    s.bus || s.vents || s.box ? 1.5 : 3.2,
    s.box ? bodyTone(base, 10) : roofPaint,
  );
  const glint = c.createRadialGradient(
    (roof0 + roof1) / 2 + lx * 5,
    ly * 5,
    0,
    (roof0 + roof1) / 2 + lx * 5,
    ly * 5,
    Math.min(9, (roof1 - roof0) * 0.6),
  );
  glint.addColorStop(0, "rgba(255,250,236,0.32)");
  glint.addColorStop(1, "rgba(255,250,236,0)");
  rounded(c, roof0, -rw, roof1 - roof0, rw * 2, 3, glint);
  line(
    c,
    roof1 - 0.2,
    -rw + 1,
    roof1 - 0.2,
    rw - 1,
    "rgba(255,248,230,0.35)",
    0.5,
  );
  // B-pillars cross the side glass.
  if (!s.bus && !s.vents && !s.box)
    for (const x of s.doors.slice(1, -1).length
      ? s.doors.slice(1, -1)
      : [(roof0 + roof1) / 2])
      for (const y of [-1, 1])
        rounded(
          c,
          x - 1.4,
          y > 0 ? rw - 0.4 : -gw,
          1.8,
          gw - rw + 0.4,
          0.3,
          bodyTone(base, -20),
        );
  if (s.rails)
    for (const y of [-rw + 1, rw - 1]) {
      line(c, roof0 + 1.5, y, roof1 - 1.5, y, "#1c201e", 1.1);
      line(c, roof0 + 1.5, y - 0.4, roof1 - 1.5, y - 0.4, "#8d918599", 0.4);
    }
  if (s.rack)
    for (const x of [roof0 + 4, roof1 - 6])
      line(c, x, -rw + 1, x, rw - 1, "#20231f", 1.1);
  if (s.vents) {
    for (let x = roof0 + 3; x < roof1 - 2; x += 4.5) {
      line(c, x, -rw + 1.5, x, rw - 1.5, toneAlpha(base, 30, 0.5), 0.6);
      line(c, x + 0.7, -rw + 1.5, x + 0.7, rw - 1.5, "rgba(8,10,10,0.25)", 0.6);
    }
    rounded(c, -10, -3.5, 7, 7, 1, "#4a4e48");
    line(c, -9, -2, -4, -2, "#8c8f84", 0.6);
  }
  if (s.bus) {
    for (const x of [-20, 4]) {
      rounded(c, x, -3.5, 7, 7, 0.8, "#c9c4a8");
      rounded(c, x + 0.8, -2.7, 5.4, 5.4, 0.5, "#9a9478");
    }
    // Side window row along the roof edge.
    for (let x = rear + 3; x < ws[0] - 2; x += 5.2)
      for (const y of [-13.1, 11.5]) rounded(c, x, y, 3.8, 1.6, 0.4, "#1d2e31");
    for (const [x, y, col] of [
      [roof1 - 1.5, -11, "#e2a33a"],
      [roof1 - 1.5, 11, "#e2a33a"],
      [roof1 - 4.5, -11, "#c53d2c"],
      [roof1 - 4.5, 11, "#c53d2c"],
      [roof0 + 1.5, -11, "#c53d2c"],
      [roof0 + 1.5, 11, "#c53d2c"],
    ])
      ellipse(c, x, y, 1, 1, col);
    c.save();
    c.translate(roof1 - 7, 0);
    c.scale(1 / sx, 1 / sy);
    c.rotate(Math.PI / 2);
    text(c, "SCHOOL BUS", 0, 2, 4.2, "#1d1f1c", "center");
    c.restore();
    // Folding stop arm on the driver's side.
    c.save();
    c.translate(12, -18.2);
    c.fillStyle = "#f0ebe0";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      c.lineTo(Math.cos(a) * 3.4, Math.sin(a) * 3.4);
    }
    c.fill();
    c.fillStyle = "#b8352a";
    c.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4 + Math.PI / 8;
      c.lineTo(Math.cos(a) * 2.8, Math.sin(a) * 2.8);
    }
    c.fill();
    c.restore();
  }
  if (s.spare) {
    ellipse(c, rear - 1.5, 0, 2.6, 6.5, "#171a19");
    ellipse(c, rear - 1.5, 0, 1.6, 4, "#3a3d39");
  }
  // Side mirrors at the base of the A-pillars.
  for (const y of [-1, 1]) {
    const mx = ws[1] - 3,
      my = y * (s.bus || s.box ? 16.5 : 16);
    rounded(
      c,
      mx - 1.6,
      my - 1.3,
      3.4,
      2.6,
      0.8,
      s.bus || s.box ? "#1c1e1b" : bodyTone(base, -10),
    );
    line(c, mx - 1.4, my + y * 0.9, mx + 1.4, my + y * 0.9, "#0d1213", 0.6);
  }
  // Grille, headlamps and taillamps.
  const fx = Math.min(front - skew[0], front - skew[1]),
    headBroken = d[0] > 0.55;
  if (!s.bus) {
    rounded(c, fx - 1.8, -6.5, 1.8, 13, 0.6, "#121615");
    for (let y = -5.5; y <= 5.5; y += 1.6)
      line(c, fx - 1.7, y, fx - 0.2, y, s.chrome ? "#b9b8a9" : "#3d423f", 0.5);
  }
  const lamp = (x, y, w, h) => {
    const lens = c.createRadialGradient(x + w * 0.6, y, 0, x + w / 2, y, h);
    lens.addColorStop(0, headBroken ? "#3a3c35" : "#fffbe8");
    lens.addColorStop(0.5, headBroken ? "#2d2f2a" : "#e9e0b6");
    lens.addColorStop(1, headBroken ? "#1c1e1b" : "#8f8b74");
    rounded(c, x, y - h / 2, w, h, Math.min(w, h) * 0.4, lens);
    if (headBroken) line(c, x, y - h / 2, x + w, y + h / 2, "#b9bba899", 0.4);
  };
  for (const y of [-1, 1]) {
    if (s.quad) {
      lamp(front - skew[y < 0 ? 0 : 1] - 2.6, y * 8.2, 2.4, 2.6);
      lamp(front - skew[y < 0 ? 0 : 1] - 2.6, y * 11.2, 2.4, 2.6);
    } else lamp(front - skew[y < 0 ? 0 : 1] - 2.8, y * 9.6, 2.6, s.bus ? 3 : 5);
    const tail = c.createLinearGradient(rear, 0, rear + 2.6, 0);
    tail.addColorStop(0, o.brake ? "#ff7a5c" : "#c4473a");
    tail.addColorStop(1, o.brake ? "#d23d2b" : "#6e1f19");
    rounded(c, rear + 0.3, y * 10 - 3, 2.4, 6, 0.8, tail);
    if (o.brake) ellipse(c, rear - 1, y * 10, 3.2, 3.6, "rgba(255,84,60,0.22)");
  }
  // Bumpers: chrome on the older cars, black plastic on modern ones.
  for (let i = 0; i < 2; i++) {
    const bx = i ? rear - 1.4 : fx + 1.4;
    if (o.bumpers?.[i] === false) {
      for (const y of [-7, 7])
        rounded(c, bx - 1, y - 0.8, 2, 1.6, 0.3, "#3f423d");
      continue;
    }
    c.save();
    c.translate(bx, 0);
    c.rotate((o.bumperWear?.[i] ?? 0) * (i ? -0.3 : 0.3));
    const bump = c.createLinearGradient(-1.7, 0, 1.7, 0);
    if (s.chrome) {
      bump.addColorStop(0, "#5d5f58");
      bump.addColorStop(0.35, "#f4f2e6");
      bump.addColorStop(0.6, "#b6b5a8");
      bump.addColorStop(1, "#45473f");
    } else {
      bump.addColorStop(0, "#151817");
      bump.addColorStop(0.45, "#3d413d");
      bump.addColorStop(1, "#141716");
    }
    rounded(c, -1.6, -13.2, 3.2, 26.4, 1.5, bump);
    c.restore();
  }
  // Damage: crumple creases, scraped primer and rust, buckled hood.
  c.save();
  bodyPath(c, front, rear, top, bottom, s, skew);
  c.clip();
  const crease = (x0, y0, x1, y1, k) => {
    // Short zig-zag fold, lit on one side and shadowed on the other.
    c.lineWidth = 0.6;
    for (const [dx, col] of [
      [0, "rgba(10,9,7,0.32)"],
      [0.6, toneAlpha(base, 40, 0.4)],
    ]) {
      c.strokeStyle = col;
      c.beginPath();
      for (let t = 0; t <= 4; t++) {
        const f = t / 4,
          j = (rnd(k + t) - 0.5) * 1.3;
        c.lineTo(
          x0 + (x1 - x0) * f + (y1 === y0 ? 0 : j) + dx,
          y0 + (y1 - y0) * f + (y1 === y0 ? j : 0) + dx,
        );
      }
      c.stroke();
    }
  };
  if (d[0] > 0.08) {
    const depth = 3 + d[0] * 9;
    const zone = c.createLinearGradient(fx - depth, 0, fx, 0);
    zone.addColorStop(0, "rgba(14,12,9,0)");
    zone.addColorStop(1, `rgba(14,12,9,${0.15 + d[0] * 0.3})`);
    c.fillStyle = zone;
    c.fillRect(fx - depth, -16, depth + 2, 32);
    for (let k = 0; k < 1 + d[0] * 3; k++) {
      const x = fx - 1.5 - rnd(30 + k) * depth;
      crease(x, -13, x + (rnd(40 + k) - 0.5) * 3, 13, 50 + k * 7);
    }
  }
  if (d[2] > 0.08) {
    const depth = 3 + d[2] * 7;
    for (let k = 0; k < 1 + d[2] * 3; k++) {
      const x = rear + 1.5 + rnd(60 + k) * depth;
      crease(x, -13, x + (rnd(70 + k) - 0.5) * 3, 13, 80 + k * 7);
    }
  }
  for (const [i, edge, dir] of [
    [1, bottom, -1],
    [3, top, 1],
  ])
    if (d[i] > 0.08) {
      const center = (rnd(90 + i) - 0.5) * 24,
        span = 10 + d[i] * 18,
        depth = 2 + d[i] * 5;
      const dent = c.createRadialGradient(
        center,
        edge,
        0,
        center,
        edge,
        span * 0.7,
      );
      dent.addColorStop(0, `rgba(14,12,9,${0.2 + d[i] * 0.3})`);
      dent.addColorStop(1, "rgba(14,12,9,0)");
      c.fillStyle = dent;
      c.fillRect(center - span, edge - 8, span * 2, 16);
      for (let k = 0; k < 1 + d[i] * 2; k++) {
        const y = edge + dir * (0.8 + rnd(100 + i * 10 + k) * depth);
        crease(
          center - span / 2 + rnd(120 + k) * 3,
          y,
          center + span / 2 - rnd(130 + k) * 3,
          y,
          140 + i * 20 + k * 5,
        );
      }
    }
  // Scrapes through the paint to grey primer and bare steel, with rust spots.
  const scrapes = Math.floor(damage * 5 + (100 - o.health) / 18);
  for (let k = 0; k < scrapes; k++) {
    const x = (rnd(200 + k) - 0.5) * 56,
      y = (rnd(300 + k) - 0.5) * 26,
      len = 3 + rnd(400 + k) * 7,
      a = (rnd(500 + k) - 0.5) * 0.7;
    line(
      c,
      x,
      y,
      x + Math.cos(a) * len,
      y + Math.sin(a) * len,
      k % 3 ? "rgba(196,194,180,0.55)" : "rgba(128,126,116,0.6)",
      0.45 + rnd(600 + k) * 0.5,
    );
    if (k % 4 === 3)
      ellipse(
        c,
        x,
        y,
        1 + rnd(700 + k),
        0.8 + rnd(800 + k) * 0.6,
        "rgba(122,62,30,0.55)",
      );
  }
  if (d[0] > 0.55) {
    // Hood tented up along its centre with a gap at the cowl.
    const h0 = Math.min(ws[1] + 1.5, fx - 4),
      peak = (rnd(5) - 0.5) * 6;
    c.fillStyle = "rgba(255,248,230,0.18)";
    c.beginPath();
    c.moveTo(h0, -10);
    c.lineTo((h0 + fx) / 2, peak);
    c.lineTo(fx, -11);
    c.closePath();
    c.fill();
    c.fillStyle = "rgba(10,9,7,0.3)";
    c.beginPath();
    c.moveTo(h0, 10);
    c.lineTo((h0 + fx) / 2, peak);
    c.lineTo(fx, 11);
    c.closePath();
    c.fill();
    line(c, h0 + 0.3, -10, h0 + 0.3, 10, "#090b0a", 1.2);
  }
  if (!alive) {
    // Scorched paint spreading from the engine bay.
    const char = c.createRadialGradient(20, 0, 0, 20, 0, 34);
    char.addColorStop(0, "rgba(16,12,9,0.75)");
    char.addColorStop(0.5, "rgba(26,20,14,0.4)");
    char.addColorStop(1, "rgba(26,20,14,0)");
    c.fillStyle = char;
    c.fillRect(-40, -20, 80, 40);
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
  c.restore();
  if (o.damageFlash > 0) {
    c.globalAlpha = (o.damageFlash / 0.16) * 0.5;
    bodyPath(c, front, rear, top, bottom, s, skew);
    c.fillStyle = "#fff1c2";
    c.fill();
    c.globalAlpha = 1;
  }
  // Spray-painted derby number on the roof, kept upright against the scale.
  const label = o.preview
      ? "00"
      : o.isRig
        ? "TOW"
        : o.id === 0
          ? "00"
          : String(o.id).padStart(2, "0"),
    nx =
      s.box !== undefined
        ? (rear + s.box) / 2
        : s.bus
          ? -6
          : (roof0 + roof1) / 2,
    size = clamp((s.box !== undefined ? 20 : roof1 - roof0) * sx * 0.72, 7, 11);
  c.save();
  c.translate(nx, 0);
  c.scale(1 / sx, 1 / sy);
  c.rotate(Math.PI / 2);
  c.font = `800 ${size}px sans-serif`;
  c.textAlign = "center";
  c.lineJoin = "round";
  c.lineWidth = 2;
  c.strokeStyle = alive ? "rgba(18,22,21,0.85)" : "rgba(18,22,21,0.5)";
  c.strokeText(label, 0, size * 0.36);
  c.fillStyle = alive ? "#f6f1e2" : "#a9a593";
  c.fillText(label, 0, size * 0.36);
  c.restore();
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
export function drawHud(c, g) {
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
